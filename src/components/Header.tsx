import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import {
  Users,
  Calendar,
  CalendarRange,
  CalendarClock,
  Sliders,
  History,
  Check,
  LogOut,
  FileSpreadsheet,
  RefreshCw,
  ShoppingBasket,
  BarChart3,
  ListOrdered,
  PlusCircle,
  Calculator,
  TrendingUp,
  FileText,
  User,
  Sprout,
  Palette,
  X
} from 'lucide-react';
import { AppUser, AppTab, AppNotification, CostTask, MonthMapping } from '../types';
import { APP_TABS_REGISTRY, normalizeUserTabs } from '../constants/tabs';
import { cleanMappingLabel } from '../utils/dateUtils';
import { MenuGridDotsIcon } from './NavIcons';

const TAB_ICON_MAP: Record<AppTab, React.FC<{ className?: string }>> = {
  summary: BarChart3,
  entry: PlusCircle,
  details: ListOrdered,
  bajar_list: ShoppingBasket,
  pocket_audit: Calculator,
  budget: Sliders,
  upcoming_cost: CalendarClock,
  upcoming_3_month: TrendingUp,
  money_plant_365: Sprout,
  monthly_summary: CalendarRange,
  monthly_statement: FileText,
  lifetime_details: History,
  settings: Calendar,
  theme: Palette,
  users: Users,
  automation_scripts: FileSpreadsheet,
};

interface HeaderProps {
  currentUser: AppUser | null;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  allowedTabs?: AppTab[];
  lastSyncTime?: string;
  isSyncing?: boolean;
  onSync?: () => void;
  viewMode: 'mobile' | 'desktop';
  t: (en: string, bn: string) => string;
  lang?: 'en' | 'bn';
  toggleLanguage?: () => void;
  onLogout?: () => void;
  selectedMonth: string;
  monthMappings: MonthMapping[];
  dueTodayTask?: CostTask | null;
  onPayTask?: (task: CostTask) => void;
  onProfileClick?: () => void;
  onOpenScript?: () => void;
  onCheckForUpdates?: () => void;
  isCheckingUpdates?: boolean;
  notifications?: AppNotification[];
  onNotificationAction?: (notification: AppNotification) => void;
  isMenuOpen?: boolean;
  onMenuOpenChange?: (open: boolean) => void;
  onDefaultMonthClick?: (defaultMonth: string) => void;
}

export const Header: React.FC<HeaderProps> = React.memo(({
  currentUser,
  allowedTabs,
  isSyncing = false,
  t,
  lang = 'en',
  selectedMonth,
  monthMappings,
  dueTodayTask,
  onPayTask,
  onLogout,
  onProfileClick,
  onOpenScript,
  onCheckForUpdates,
  isCheckingUpdates = false,
  activeTab,
  setActiveTab,
  isMenuOpen: controlledMenuOpen,
  onMenuOpenChange,
  onDefaultMonthClick
}) => {
  const [internalMenuOpen, setInternalMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const isMenuOpen = controlledMenuOpen !== undefined ? controlledMenuOpen : internalMenuOpen;
  const setIsMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(isMenuOpen) : next;
    if (onMenuOpenChange) {
      onMenuOpenChange(resolved);
    } else {
      setInternalMenuOpen(resolved);
    }
  };
  const drawerTouchStartX = useRef<number | null>(null);
  const drawerTouchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!isMenuOpen && !showLogoutConfirm) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showLogoutConfirm) {
          setShowLogoutConfirm(false);
        } else {
          setIsMenuOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, showLogoutConfirm]);

  const userDisplayName = currentUser?.displayName || currentUser?.username || 'User';
  const isReadOnlyUser = Boolean(currentUser?.isReadOnly || currentUser?.role === 'super_admin_2');

  const effectiveAllowedTabs = React.useMemo(
    () =>
      allowedTabs ??
      normalizeUserTabs(
        currentUser?.role,
        currentUser?.username,
        currentUser?.allowedTabs,
        currentUser?.tabSchemaVersion
      ),
    [allowedTabs, currentUser?.role, currentUser?.username, currentUser?.allowedTabs, currentUser?.tabSchemaVersion]
  );

  const visibleMenuItems = React.useMemo(() => {
    return APP_TABS_REGISTRY.filter(item => {
      if (item.hideIfReadOnly && isReadOnlyUser) return false;
      if (item.isModalAction && !onOpenScript) return false;
      return effectiveAllowedTabs.includes(item.id);
    }).map(item => ({
      id: item.id,
      label: t(item.labelEn, item.labelBn),
      icon: TAB_ICON_MAP[item.id],
      isModalAction: item.isModalAction,
    }));
  }, [t, isReadOnlyUser, onOpenScript, effectiveAllowedTabs]);

  const defaultMonthMapping = React.useMemo(
    () => monthMappings.find(m => m.isDefault && !m.label.includes('2025')) || monthMappings.find(m => !m.label.includes('2025')),
    [monthMappings]
  );
  const rawDefaultMonth = defaultMonthMapping?.label || selectedMonth;
  const displayDefaultMonth = React.useMemo(() => {
    const cleaned = cleanMappingLabel(rawDefaultMonth);
    if (cleaned) return cleaned;
    if (/^\d{4}-\d{2}$/.test(rawDefaultMonth)) {
      const [y, m] = rawDefaultMonth.split('-').map(Number);
      const d = new Date(y, m - 1, 1);
      return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', { month: 'short', year: '2-digit' });
    }
    return rawDefaultMonth;
  }, [rawDefaultMonth, lang]);

  return (
    <header className="shrink-0 z-40 bg-[#0D131E]/95 backdrop-blur-xl text-zinc-100 w-full pt-safe border-b border-white/[0.06] shadow-sm shadow-black/30 sticky top-0 relative overflow-hidden">
      <div
        data-theme-glow="true"
        className="pointer-events-none absolute -top-10 right-2 w-52 h-28 rounded-full bg-teal-500/12 blur-2xl"
      />
      <AnimatePresence>
        {dueTodayTask && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            data-theme-due-banner="true"
            className="relative z-10 bg-[#D95338] text-white px-3.5 py-1.5 flex items-center justify-between border-b border-white/15 overflow-hidden"
          >
            <span className="truncate mr-2 text-[11px] font-semibold tabular-nums">
              {dueTodayTask.title} : {dueTodayTask.amount.toLocaleString()}
            </span>
            <button
              type="button"
              data-theme-due-btn="true"
              onClick={() => onPayTask?.(dueTodayTask)}
              className="bg-white text-[#C24127] px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase shrink-0 active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
            >
              Pay Now
            </button>
          </m.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 w-full max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-5">
        {/* Left Zone: Squircle App Logo & Stacked App Name + User Name */}
        <button
          type="button"
          onClick={() => setActiveTab('summary')}
          className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 shrink text-left cursor-pointer select-none group"
        >
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-[13px] bg-[#1C2027]/95 border border-white/15 p-1 flex items-center justify-center shrink-0 shadow-md shadow-black/35 transition-transform duration-150 group-hover:scale-105">
            <img
              src="/logo-header.png"
              alt="হাত খরচ Logo"
              width={40}
              height={40}
              decoding="async"
              className="w-full h-full object-contain rounded-full"
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] sm:text-[20px] font-bold tracking-tight leading-none text-white whitespace-nowrap group-hover:text-zinc-100 transition-colors">
              হাত খরচ
            </h1>
            <p className="text-[11.5px] sm:text-[12.5px] font-medium text-[#8B97AB] truncate leading-tight mt-0.5 max-w-[140px] sm:max-w-[240px]">
              {userDisplayName}
            </p>
          </div>
        </button>

          {typeof document !== 'undefined' && createPortal(
            <div
              aria-hidden={!isMenuOpen}
              className={`fixed inset-0 z-[99999] flex justify-end ${
                isMenuOpen ? 'pointer-events-auto visible' : 'pointer-events-none invisible'
              }`}
              style={{ transition: isMenuOpen ? 'visibility 0ms linear 0ms' : 'visibility 0ms linear 10ms' }}
            >
              <div
                onClick={() => setIsMenuOpen(false)}
                className={`fixed inset-0 bg-black/65 transition-opacity duration-[10ms] ${
                  isMenuOpen ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <aside
                onTouchStart={e => {
                  if (e.touches.length === 1) {
                    drawerTouchStartX.current = e.touches[0].clientX;
                    drawerTouchStartY.current = e.touches[0].clientY;
                  }
                }}
                onTouchEnd={e => {
                  if (drawerTouchStartX.current !== null && drawerTouchStartY.current !== null && e.changedTouches.length > 0) {
                    const dx = e.changedTouches[0].clientX - drawerTouchStartX.current;
                    const dy = e.changedTouches[0].clientY - drawerTouchStartY.current;
                    if (dx > 45 && Math.abs(dx) > Math.abs(dy) * 1.1) {
                      setIsMenuOpen(false);
                    }
                  }
                  drawerTouchStartX.current = null;
                  drawerTouchStartY.current = null;
                }}
                className={`relative z-10 w-fit min-w-[216px] max-w-[min(82vw,264px)] h-full bg-[#16191E] border-l border-white/10 shadow-2xl shadow-black/70 flex flex-col pt-safe pb-safe overflow-x-hidden will-change-transform transition-transform duration-[10ms] ease-out ${
                  isMenuOpen ? 'translate-x-0' : 'translate-x-full'
                }`}
                style={{ contain: 'layout paint style' }}
              >
                    <div className="px-2.5 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onProfileClick?.();
                        }}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
                        title={t('Profile Details', 'প্রোফাইল বিস্তারিত')}
                      >
                        <div className="w-7.5 h-7.5 rounded-lg border border-white/15 bg-white/[0.06] text-zinc-200 group-hover:text-white group-hover:bg-white/[0.1] flex items-center justify-center shrink-0 transition-colors">
                          <User className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[12px] font-bold text-zinc-100 group-hover:text-white block leading-tight truncate">
                            {userDisplayName}
                          </span>
                          <span className="text-[10px] font-medium text-zinc-400 block truncate mt-0.5">
                            @{currentUser?.username || 'user'} · {t('Profile', 'প্রোফাইল')}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsMenuOpen(false)}
                        className="p-1 text-zinc-400 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] rounded-lg border border-white/10 cursor-pointer transition-colors shrink-0"
                        aria-label={t('Close', 'বন্ধ করুন')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex-1 min-h-0 overflow-hidden px-2 py-1.5 flex flex-col">
                      <div className="flex-1 min-h-0 flex flex-col justify-between gap-0.5 w-full">
                        {visibleMenuItems.map(item => {
                          const Icon = item.icon;
                          if (item.isModalAction) {
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setIsMenuOpen(false);
                                  onOpenScript?.();
                                }}
                                className="w-full flex-1 min-h-[21px] max-h-[36px] px-2.5 text-[12px] font-semibold flex items-center gap-2 transition-colors cursor-pointer rounded-lg text-zinc-200 hover:bg-white/[0.07] hover:text-white"
                              >
                                <Icon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span className="whitespace-nowrap truncate leading-tight">{item.label}</span>
                              </button>
                            );
                          }
                          const isActive = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setActiveTab(item.id);
                                setIsMenuOpen(false);
                              }}
                              data-theme-active-pill={isActive ? 'true' : undefined}
                              className={`w-full flex-1 min-h-[21px] max-h-[36px] px-2.5 text-[12px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer rounded-lg ${
                                isActive
                                  ? 'bg-white text-zinc-950 font-bold shadow-sm'
                                  : 'text-zinc-200 hover:bg-white/[0.07] hover:text-white'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-zinc-950' : 'text-zinc-300'}`} />
                                <span className="whitespace-nowrap truncate leading-tight">{item.label}</span>
                              </div>
                              {isActive && <Check className="w-3.5 h-3.5 text-zinc-950 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {(onCheckForUpdates || onLogout) && (
                      <div className={`border-t border-white/[0.08] p-2 shrink-0 ${onCheckForUpdates && onLogout ? 'grid grid-cols-2 gap-1.5' : ''}`}>
                        {onCheckForUpdates && (
                          <button
                            type="button"
                            disabled={isCheckingUpdates}
                            onClick={() => {
                              setIsMenuOpen(false);
                              onCheckForUpdates();
                            }}
                            className="w-full h-8 px-1.5 text-[10.5px] font-semibold text-zinc-200 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] disabled:opacity-70 flex items-center justify-center gap-1 transition-colors cursor-pointer rounded-lg whitespace-nowrap"
                          >
                            <RefreshCw className={`w-3 h-3 text-zinc-300 shrink-0 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
                            <span className="truncate">
                              {isCheckingUpdates ? t('Checking...', 'চেক হচ্ছে...') : t('Check Update', 'আপডেট চেক')}
                            </span>
                          </button>
                        )}
                        {onLogout && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMenuOpen(false);
                              setShowLogoutConfirm(true);
                            }}
                            className="w-full h-8 px-1.5 text-[10.5px] font-bold text-rose-400 hover:text-rose-300 bg-rose-500/[0.08] hover:bg-rose-500/15 border border-rose-500/20 flex items-center justify-center gap-1 transition-colors cursor-pointer rounded-lg whitespace-nowrap"
                          >
                            <LogOut className="w-3 h-3 text-rose-400 shrink-0" />
                            <span className="truncate">{t('Logout', 'লগআউট')}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </aside>
            </div>,
            document.body
          )}

          {typeof document !== 'undefined' && createPortal(
            <AnimatePresence>
              {showLogoutConfirm && (
                <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4">
                  <m.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    onClick={() => setShowLogoutConfirm(false)}
                    className="fixed inset-0 bg-black/70 backdrop-blur-xs"
                  />
                  <m.div
                    initial={{ opacity: 0, scale: 0.94, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 8 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 w-full max-w-[330px] rounded-2xl bg-[#1A2029] border border-white/12 p-5 shadow-2xl shadow-black/70 text-center space-y-4"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/25 text-rose-400 flex items-center justify-center mx-auto">
                      <LogOut className="w-5.5 h-5.5" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base font-bold text-white leading-snug">
                        {t('Are you sure to log out?', 'আপনি কি নিশ্চিত যে লগআউট করতে চান?')}
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {t('You can sign back in anytime using your account.', 'পরবর্তীতে আপনার অ্যাকাউন্ট দিয়ে আবার লগইন করতে পারবেন।')}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowLogoutConfirm(false)}
                        className="h-10 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-xs font-bold cursor-pointer active:scale-95 transition-all"
                      >
                        {t('Cancel', 'বাতিল')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowLogoutConfirm(false);
                          onLogout?.();
                        }}
                        className="h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-950/50 cursor-pointer active:scale-95 transition-all"
                      >
                        {t('Log Out', 'লগআউট')}
                      </button>
                    </div>
                  </m.div>
                </div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* Center Zone: Temporary Refreshing Indicator (visible only while syncing) */}
        <div className="flex-1 min-w-0 flex items-center justify-center px-0.5 sm:px-2 pointer-events-none select-none">
          <AnimatePresence>
            {isSyncing && (
              <m.div
                key="header-refreshing-indicator"
                initial={{ opacity: 0, scale: 0.92, y: -2 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -2 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-white/[0.08] border border-white/12 text-[10.5px] sm:text-[11px] font-semibold text-zinc-100 whitespace-nowrap"
              >
                <RefreshCw className="w-2.5 h-2.5 sm:w-3 sm:h-3 animate-spin text-zinc-100 shrink-0" />
                <span>{t('Refreshing', 'রিফ্রেশ হচ্ছে')}</span>
              </m.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Zone: Default Month (middle-aligned left of Menu Icon) + 3x5 Grid Menu Icon */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 shrink-0">
          {displayDefaultMonth && (
            <button
              type="button"
              onClick={() => {
                if (onDefaultMonthClick) {
                  onDefaultMonthClick(rawDefaultMonth);
                } else {
                  setActiveTab('summary');
                }
              }}
              title={t('Default Month', 'ডিফল্ট মাস')}
              className="min-h-[38px] px-2 py-1 rounded-lg flex items-center justify-center text-[12.5px] sm:text-[13.5px] font-semibold text-[#DCE5F2] hover:text-white hover:bg-white/[0.06] active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              {displayDefaultMonth}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsMenuOpen(prev => !prev)}
            className={`w-10 h-10 min-w-[44px] min-h-[44px] sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-colors duration-[10ms] ${
              isMenuOpen
                ? 'bg-white/[0.1] text-white'
                : 'bg-transparent text-[#DCE5F2] hover:bg-white/[0.06] hover:text-white'
            }`}
            title={t('Menu', 'মেনু')}
            aria-label={t('Menu', 'মেনু')}
          >
            <MenuGridDotsIcon className="w-[22px] h-[16px] sm:w-[24px] sm:h-[17px]" />
          </button>
        </div>
      </div>
    </header>
  );
});
