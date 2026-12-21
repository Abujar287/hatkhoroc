import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Menu,
  Calendar,
  CalendarRange,
  CalendarClock,
  Sliders,
  History,
  Check,
  LogOut,
  FileSpreadsheet,
  RefreshCw
} from 'lucide-react';
import { AppUser, AppTab, AppNotification, CostTask, MonthMapping } from '../types';
import { findMonthMapping, getMonthKeyFromLabel, formatMonth2DigitYear } from '../utils/dateUtils';

interface HeaderProps {
  currentUser: AppUser | null;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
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
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  t,
  lang = 'en',
  selectedMonth,
  monthMappings,
  dueTodayTask,
  onPayTask,
  onLogout,
  onOpenScript,
  onCheckForUpdates,
  isCheckingUpdates = false,
  activeTab,
  setActiveTab
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (isMenuOpen && menuRef.current && !menuRef.current.contains(target)) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const activeMonthLabel = React.useMemo(() => {
    const mapping = findMonthMapping(monthMappings, selectedMonth);
    if (mapping && mapping.label) {
      return mapping.label;
    }

    try {
      const monthKey = getMonthKeyFromLabel(selectedMonth) || selectedMonth;
      if (monthKey.includes('-')) {
        const parts = monthKey.split('-');
        if (parts.length === 2) {
          const y = Number(parts[0]);
          const m = Number(parts[1]);
          if (!isNaN(y) && !isNaN(m)) {
            const d = new Date(y, m - 1, 1);
            return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', {
              month: 'short',
              year: 'numeric'
            });
          }
        }
      }
      return selectedMonth;
    } catch {
      return selectedMonth;
    }
  }, [selectedMonth, lang, monthMappings]);

  const userDisplayName = currentUser?.displayName || currentUser?.username || 'User';
  const isSuperAdmin = currentUser?.role === 'super_admin' || currentUser?.username?.toLowerCase() === 'abujar287';

  const menuItems: { id: AppTab; label: string; icon: React.FC<{ className?: string }>; superAdminOnly?: boolean }[] = [
    { id: 'budget', label: t('Budget Planner', 'বাজেট প্ল্যানার'), icon: Sliders },
    { id: 'monthly_summary', label: t('Monthly Overview', 'মাসিক ওভারভিউ'), icon: CalendarRange },
    { id: 'lifetime_details', label: t('Lifetime Entry Details', 'লাইফটাইম এন্ট্রি বিস্তারিত'), icon: History },
    { id: 'settings', label: t('Month Mapping', 'মাস ম্যাপিং'), icon: Calendar },
    { id: 'upcoming_3_month', label: t('Next 3 Month Forecast', 'আগামী ৩ মাসের পূর্বাভাস'), icon: CalendarClock, superAdminOnly: true },
    { id: 'users', label: t('User Management', 'ইউজার ম্যানেজমেন্ট'), icon: Users, superAdminOnly: true },
  ];

  const visibleMenuItems = menuItems.filter(item => !item.superAdminOnly || isSuperAdmin);

  return (
    <header className="shrink-0 z-40 bg-[#16191E]/85 backdrop-blur-xl text-zinc-100 w-full pt-safe border-b border-white/[0.08] shadow-sm shadow-black/25 sticky top-0">
      <AnimatePresence>
        {dueTodayTask && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="bg-[#D95338] text-white px-3.5 py-1.5 flex items-center justify-between border-b border-white/15 overflow-hidden"
          >
            <span className="truncate mr-2 text-[11px] font-semibold tabular-nums">
              {dueTodayTask.title} : {dueTodayTask.amount.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={() => onPayTask?.(dueTodayTask)}
              className="bg-white text-[#C24127] px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase shrink-0 active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
            >
              Pay Now
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-6 py-1.5 sm:py-2 flex items-center justify-between gap-2 sm:gap-6">
        {/* Left Zone: Flat 3-line Menu, Logo & Stacked App Name + User Name */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
          <div className="relative shrink-0" ref={menuRef}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                setIsMenuOpen(prev => !prev);
              }}
              className={`p-1 sm:p-1.5 bg-transparent border-0 transition-colors cursor-pointer flex items-center justify-center shrink-0 ${
                isMenuOpen
                  ? 'text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
              title={t('Menu', 'মেনু')}
              aria-label={t('Menu', 'মেনু')}
            >
              <Menu className="w-5 h-5" />
            </motion.button>

            <AnimatePresence>
              {isMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-0 top-full mt-2 w-64 bg-[#1B1F26]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl shadow-black/60 z-50 p-1.5 origin-top-left"
                >
                  <div className="px-3 py-1.5 border-b border-white/[0.08] mb-1 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                      {t('Menu', 'মেনু')}
                    </span>
                    <span className="text-[10px] font-medium text-zinc-400 truncate max-w-[120px]">
                      {userDisplayName}
                    </span>
                  </div>
                  <div className="space-y-0.5 max-h-[70vh] overflow-y-auto">
                    {visibleMenuItems.map(item => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(item.id);
                            setIsMenuOpen(false);
                          }}
                          className={`w-full min-h-[40px] px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer rounded-xl ${
                            isActive
                              ? 'bg-white text-zinc-950 font-bold shadow-sm'
                              : 'text-zinc-200 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-zinc-950' : 'text-zinc-300'}`} />
                            <span className="truncate">{item.label}</span>
                          </div>
                          {isActive && <Check className="w-3.5 h-3.5 text-zinc-950 shrink-0" />}
                        </button>
                      );
                    })}
                    {isSuperAdmin && onOpenScript && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenScript();
                        }}
                        className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer rounded-xl text-zinc-200 hover:bg-white/[0.06] hover:text-white"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="truncate">{t('Automation Scripts', 'অটোমেশন স্ক্রিপ্ট')}</span>
                      </button>
                    )}
                  </div>

                  {(onCheckForUpdates || onLogout) && (
                    <div className="border-t border-white/[0.08] mt-1.5 pt-1.5 space-y-0.5">
                      {onCheckForUpdates && (
                        <button
                          type="button"
                          disabled={isCheckingUpdates}
                          onClick={() => {
                            setIsMenuOpen(false);
                            onCheckForUpdates();
                          }}
                          className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.06] disabled:opacity-70 flex items-center gap-2.5 transition-colors cursor-pointer rounded-xl"
                        >
                          <RefreshCw className={`w-4 h-4 text-zinc-300 shrink-0 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
                          <span>
                            {isCheckingUpdates ? t('Checking...', 'চেক হচ্ছে...') : t('Check Update', 'আপডেট চেক')}
                          </span>
                        </button>
                      )}
                      {onLogout && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onLogout();
                          }}
                          className="w-full min-h-[40px] px-3 py-2 text-xs font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 flex items-center gap-2.5 transition-colors cursor-pointer rounded-xl"
                        >
                          <LogOut className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>{t('Logout', 'লগআউট')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className="flex items-center gap-1.5 sm:gap-2 min-w-0 text-left cursor-pointer select-none group"
          >
            <img
              src="/logo.png"
              alt="হাত খরচ Logo"
              className="w-7 h-7 sm:w-8 sm:h-8 object-contain rounded-lg shrink-0 border border-white/10 bg-white/[0.05] p-0.5 transition-transform duration-150 group-hover:scale-105"
            />
            <div className="min-w-0">
              <h1 className="text-[12.5px] sm:text-sm font-bold tracking-tight leading-tight text-zinc-100 whitespace-nowrap">
                হাত খরচ
              </h1>
              <p className="text-[9.5px] sm:text-[11px] font-medium text-zinc-400 truncate leading-tight mt-0.5 max-w-[115px] sm:max-w-[180px]">
                {userDisplayName}
              </p>
            </div>
          </button>
        </div>

        {/* Center Breathing Space */}
        <div className="flex-1 min-w-[16px] sm:min-w-[32px]" aria-hidden="true" />

        {/* Right Zone: Month Name */}
        <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
          <span className="h-7 sm:h-8 inline-flex items-center text-[10.5px] sm:text-xs font-bold text-zinc-200 px-2 sm:px-2.5 rounded-lg sm:rounded-xl bg-white/[0.06] border border-white/10 whitespace-nowrap tabular-nums">
            {activeTab === 'lifetime_details'
              ? t('Lifetime', 'লাইফটাইম')
              : (formatMonth2DigitYear(activeMonthLabel) || activeMonthLabel)}
          </span>
        </div>
      </div>
    </header>
  );
};
