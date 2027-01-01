import React, { Suspense, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { LazyMotion, m, AnimatePresence, MotionConfig } from 'framer-motion';

const loadMotionFeatures = () => import('framer-motion').then(mod => mod.domMax);
import {
  Lock,
  Eye,
  EyeOff,
  Plus
} from 'lucide-react';
import { AppUser, Transaction, TransactionType, UserRole, AppTab, MonthMapping, CostTask, Upcoming3MonthPlan, BouGiftEntry, AppNotification, PocketAuditMetrics, BajarListItem, BajarCatalogItem, MoneyPlantDayRecord } from './types';
import {
  normalizeDate,
  normalizeTime,
  formatSyncDateTime,
  formatCleanDateTime,
  cleanMappingLabel,
  getMonthKeyFromLabel,
  findMonthMapping,
  formatTaskCreatedAt,
  addDaysIso,
  getMappingMonthIndex
} from './utils/dateUtils';
import { cleanCategoryName } from './utils/categoryUtils';
import { evaluateExpression } from './utils/calcUtils';
import { fetchSheetApi } from './utils/sheetApi';
import { mergeTransactionsWithAutoArrears } from './utils/arrearUtils';
import {
  processOfflineQueue,
  addToOfflineQueue,
  getOfflineQueue,
  getOfflineQueueCount,
  removeOfflineQueueInsertsById,
  subscribeOfflineQueue,
  hasQueuedActionForTab,
  applyOutboxToTransactions,
  applyOutboxToTasks,
  verifySheetResponseOk
} from './utils/offlineQueue';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from './constants';
import { CURRENT_TAB_SCHEMA_VERSION, getDefaultTabsForRole, normalizeUserTabs } from './constants/tabs';
import { AppThemeId, applyAppTheme, getUserLocalTheme, isValidAppThemeId } from './constants/themes';
import { sanitizeNonAdminUpcoming3MonthPlan } from './utils/forecastUtils';
import {
  getBajarTaskId,
  isBajarTaskId,
  getDateFromBajarTaskId,
  formatBajarListNote,
  resolveBajarExpenseCategory,
  parseBajarAmount
} from './utils/bajarUtils';

// Modular Components
import { Header } from './components/Header';
import {
  SummaryNavIcon,
  EntryDetailsNavIcon,
  UpcomingCostNavIcon,
  PocketAuditNavIcon
} from './components/NavIcons';

const loadSummaryTab = () => import('./components/SummaryTab');
const loadEntryTab = () => import('./components/EntryTab');
const loadDetailsTab = () => import('./components/DetailsTab');
const loadBajarListTab = () => import('./components/BajarListTab');
const loadBudgetTab = () => import('./components/BudgetTab');
const loadUpcomingCostTab = () => import('./components/UpcomingCostTab');
const loadSettingsTab = () => import('./components/SettingsTab');
const loadMonthlySummaryTab = () => import('./components/MonthlySummaryTab');
const loadMonthlyStatementTab = () => import('./components/MonthlyStatementTab');
const loadUpcoming3MonthTab = () => import('./components/Upcoming3MonthTab');
const loadUsersTab = () => import('./components/UsersTab');
const loadPocketAuditTab = () => import('./components/PocketAuditTab');
const loadMoneyPlant365Tab = () => import('./components/MoneyPlant365Tab');
const loadThemeTab = () => import('./components/ThemeTab');

// If returning authenticated user is detected synchronously, start fetching SummaryTab immediately in parallel
try {
  if (
    typeof window !== 'undefined' &&
    localStorage.getItem('app_remember_login') === 'true' &&
    localStorage.getItem('active_user_v2')
  ) {
    void loadSummaryTab();
  }
} catch {}

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      await new Promise(r => setTimeout(r, 350));
      return await factory();
    }
  });
}

class TabErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="py-12 px-4 text-center space-y-3">
          <p className="text-xs font-semibold text-zinc-400">
            Tab could not load due to a recent update or network issue.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold cursor-pointer transition-colors"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const SummaryTab = lazyWithRetry(() => loadSummaryTab().then(m => ({ default: m.SummaryTab })));
const EntryTab = lazyWithRetry(() => loadEntryTab().then(m => ({ default: m.EntryTab })));
const DetailsTab = lazyWithRetry(() => loadDetailsTab().then(m => ({ default: m.DetailsTab })));
const BajarListTab = lazyWithRetry(() => loadBajarListTab().then(m => ({ default: m.BajarListTab })));
const BudgetTab = lazyWithRetry(() => loadBudgetTab().then(m => ({ default: m.BudgetTab })));
const UpcomingCostTab = lazyWithRetry(() => loadUpcomingCostTab().then(m => ({ default: m.UpcomingCostTab })));
const SettingsTab = lazyWithRetry(() => loadSettingsTab().then(m => ({ default: m.SettingsTab })));
const MonthlySummaryTab = lazyWithRetry(() => loadMonthlySummaryTab().then(m => ({ default: m.MonthlySummaryTab })));
const MonthlyStatementTab = lazyWithRetry(() => loadMonthlyStatementTab().then(m => ({ default: m.MonthlyStatementTab })));
const Upcoming3MonthTab = lazyWithRetry(() => loadUpcoming3MonthTab().then(m => ({ default: m.Upcoming3MonthTab })));
const UsersTab = lazyWithRetry(() => loadUsersTab().then(m => ({ default: m.UsersTab })));
const PocketAuditTab = lazyWithRetry(() => loadPocketAuditTab().then(m => ({ default: m.PocketAuditTab })));
const MoneyPlant365Tab = lazyWithRetry(() => loadMoneyPlant365Tab().then(m => ({ default: m.MoneyPlant365Tab })));
const ThemeTab = lazyWithRetry(() => loadThemeTab().then(m => ({ default: m.ThemeTab })));
const loadModals = () => import('./components/Modals');

const preloadedTabs = new Set<AppTab>();
const DEFAULT_MP_START_DATE = '2026-11-17';
const MONEY_PLANT_DAY_RE = /365\s*money\s*plant\s*[-–:]\s*day\s*(\d{1,3})(?:\D|$)/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function readSavedMpStartDate(tab: string): string {
  try {
    const raw = (localStorage.getItem(`app_money_plant_start_date_${tab}`) || '').trim();
    if (!raw) return '';
    if (ISO_DATE_RE.test(raw)) return raw;
    const norm = normalizeDate(raw);
    return ISO_DATE_RE.test(norm) ? norm : '';
  } catch {
    return '';
  }
}

function preloadAppTab(tab: AppTab) {
  if (preloadedTabs.has(tab)) return;
  preloadedTabs.add(tab);
  switch (tab) {
    case 'summary': void loadSummaryTab(); break;
    case 'entry': void loadEntryTab(); break;
    case 'details':
    case 'lifetime_details': void loadDetailsTab(); break;
    case 'bajar_list': void loadBajarListTab(); break;
    case 'budget': void loadBudgetTab(); break;
    case 'upcoming_cost': void loadUpcomingCostTab(); break;
    case 'settings': void loadSettingsTab(); break;
    case 'monthly_summary': void loadMonthlySummaryTab(); break;
    case 'monthly_statement': void loadMonthlyStatementTab(); break;
    case 'upcoming_3_month': void loadUpcoming3MonthTab(); break;
    case 'users': void loadUsersTab(); break;
    case 'pocket_audit': void loadPocketAuditTab(); break;
    case 'money_plant_365': void loadMoneyPlant365Tab(); break;
    case 'theme': void loadThemeTab(); break;
  }
}
const DayDetailsModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.DayDetailsModal })));
const EditTransactionModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.EditTransactionModal })));
const DeleteConfirmModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.DeleteConfirmModal })));
const CreateUserModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.CreateUserModal })));
const DeleteUserModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.DeleteUserModal })));
const AddCategoryModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.AddCategoryModal })));
const CategoryManagerModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.CategoryManagerModal })));
const ExportMonthModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.ExportMonthModal })));
const MobileInstallModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.MobileInstallModal })));
const EditProfileModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.EditProfileModal })));
const ExitConfirmModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.ExitConfirmModal })));
const SelfSignupModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.SelfSignupModal })));
const UserProfileModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.UserProfileModal })));
const AppUpdateModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.AppUpdateModal })));
const AppsScriptModal = lazyWithRetry(() => loadModals().then(m => ({ default: m.AppsScriptModal })));
import { usePWAInstall } from './usePWAInstall';
import type { UpdateInfo } from './utils/updateChecker';

const loadUpdateChecker = () => import('./utils/updateChecker');
const isNativeCapacitorRuntime = (): boolean => {
  if (typeof window === 'undefined') return false;
  return (
    Boolean((window as any).Capacitor?.isNativePlatform?.()) ||
    Boolean((window as any).AndroidNativeUpdater) ||
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:'
  );
};

function resolveUserTheme(user?: AppUser | null): AppThemeId | null {
  if (!user) return null;
  if (user.assignedTheme && isValidAppThemeId(user.assignedTheme)) {
    return user.assignedTheme;
  }
  return getUserLocalTheme(user.username);
}

// Web Audio API feedback (shared singleton context to avoid hitting browser AudioContext limits)
let sharedAudioCtx: AudioContext | null = null;
function playSound(type: 'success' | 'delete' = 'success') {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    const ctx = sharedAudioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.2);
    }
  } catch {}
}

export default function App() {

  // ----------------------------------------------------
  // 1. FUNDAMENTAL STATE
  // ----------------------------------------------------
  const [lang] = useState<'en'>('en');
  const t = useCallback((en: string, _bn?: string) => en, []);
  
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>(() => {
    return typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop';
  });

  useEffect(() => {
    const handleResize = () => {
      setViewMode(window.innerWidth < 768 ? 'mobile' : 'desktop');
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' | 'info' | 'expense' | 'income' }>({
    show: false,
    message: '',
    type: 'success'
  });

  const { isInstallable, install, isInstalled } = usePWAInstall();
  const [hasPromptedInstall, setHasPromptedInstall] = useState(false);
  
  // MODAL STATES (Must be declared before exit guard logic)
  const [showExitModal, setShowExitModal] = useState<boolean>(false);
  const [isAppExited, setIsAppExited] = useState<boolean>(false);
  const [selectedDateModal, setSelectedDateModal] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [showAddCatModal, setShowAddCatModal] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showCategoryManager, setShowCategoryManager] = useState<boolean>(false);
  const [showMobileModal, setShowMobileModal] = useState<boolean>(false);
  const [showCreateUserModal, setShowCreateUserModal] = useState<boolean>(false);
  const [showSelfSignupModal, setShowSelfSignupModal] = useState<boolean>(false);
  const [isExportingZip, setIsExportingZip] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showAppsScriptModal, setShowAppsScriptModal] = useState<boolean>(false);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);

  const handlePerformExportZip = async (params: { month: string; startDate?: string; endDate?: string }) => {
    setShowExportModal(false);
    setIsExportingZip(true);
    try {
      const { exportMonthlyReportZip } = await import('./utils/exportZipReport');
      const exportTransactions =
        !params.month || params.month === 'all'
          ? transactions
          : mergeTransactionsWithAutoArrears(transactions, monthMappings, isSuperAdmin);
      await exportMonthlyReportZip({
        month: params.month,
        startDate: params.startDate,
        endDate: params.endDate,
        transactions: exportTransactions,
        lang,
        userName: currentUser?.displayName || currentUser?.username || 'User',
        monthMappings
      });
      showToast(t('Monthly report ZIP downloaded!', 'মাসিক রিপোর্ট ZIP ডাউনলোড সম্পন্ন!'), 'success');
    } catch (err: any) {
      showToast(err?.message || t('Failed to export ZIP report', 'ZIP রিপোর্ট এক্সপোর্ট করা যায়নি'), 'error');
    } finally {
      setIsExportingZip(false);
    }
  };
  const [rememberLogin, setRememberLogin] = useState<boolean>(() => {
    try {
      return localStorage.getItem('app_remember_login') === 'true';
    } catch {
      return false;
    }
  });
  const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);
  const [updateInfoModal, setUpdateInfoModal] = useState<UpdateInfo | null>(null);
  const [updateAutoStart, setUpdateAutoStart] = useState<boolean>(false);
  const [previewNonAdminForecast, setPreviewNonAdminForecast] = useState<boolean>(false);

  // ----------------------------------------------------
  // 2. BACK BUTTON EXIT LOGIC (Robust Interception)
  // ----------------------------------------------------
  // Moved up so it has access to the above modal states but defined after they exist
  
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const isRemembered = localStorage.getItem('app_remember_login') === 'true';
      if (!isRemembered) return false;
      const saved = localStorage.getItem('active_user_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.username) return true;
      }
    } catch {}
    return false;
  });


  useEffect(() => {
    if (isInstallable && !isInstalled && !hasPromptedInstall) {
      const timer = setTimeout(() => {
        setShowMobileModal(true);
        setHasPromptedInstall(true);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [isInstallable, isInstalled, hasPromptedInstall]);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' | 'expense' | 'income' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ show: true, message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(prev => ({ ...prev, show: false }));
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  const [appLastUpdateTime, setAppLastUpdateTime] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('app_last_update_datetime');
      if (saved && saved !== '2026-11-14 09:30 PM') return saved;
    } catch {}
    return '2026-11-22 01:20 PM';
  });
  const [isCheckingUpdates, setIsCheckingUpdates] = useState<boolean>(false);

  useEffect(() => {
    if (!isNativeCapacitorRuntime()) return;
    const timer = window.setTimeout(() => {
      void loadUpdateChecker().then(async (uc) => {
        setAppLastUpdateTime(uc.getAppLastUpdateTime());
        const nativeInfo = await uc.getNativeInstalledInfo();
        if (nativeInfo.buildNumber > 0) {
          uc.reconcilePendingUpdateInstall(nativeInfo.buildNumber);
          setAppLastUpdateTime(uc.getAppLastUpdateTime());
        }
      }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  // Background staged idle prefetch so initial app render and sync get full bandwidth & CPU
  useEffect(() => {
    const runWhenIdle = (fn: () => void, timeoutMs: number) => {
      if (typeof window !== 'undefined' && typeof (window as any).requestIdleCallback === 'function') {
        return (window as any).requestIdleCallback(fn, { timeout: timeoutMs });
      }
      return setTimeout(fn, timeoutMs);
    };
    const cancelIdle = (handle: any) => {
      if (typeof window !== 'undefined' && typeof (window as any).cancelIdleCallback === 'function') {
        (window as any).cancelIdleCallback(handle);
      } else {
        clearTimeout(handle);
      }
    };

    // Stage 1: Most frequented adjacent tabs
    const id1 = runWhenIdle(() => {
      preloadAppTab('entry');
      preloadAppTab('details');
      preloadAppTab('bajar_list');
    }, 1200);

    // Stage 2: Planning & costing tabs
    const id2 = runWhenIdle(() => {
      preloadAppTab('budget');
      preloadAppTab('upcoming_cost');
      preloadAppTab('pocket_audit');
      preloadAppTab('upcoming_3_month');
    }, 2400);

    // Stage 3: Secondary reports, settings & tools
    const id3 = runWhenIdle(() => {
      preloadAppTab('monthly_summary');
      preloadAppTab('monthly_statement');
      preloadAppTab('money_plant_365');
      preloadAppTab('theme');
      preloadAppTab('settings');
      preloadAppTab('users');
    }, 3800);

    return () => {
      cancelIdle(id1);
      cancelIdle(id2);
      cancelIdle(id3);
    };
  }, []);
  const handleCheckForUpdates = useCallback(async (isManual = false) => {
    if (isManual) setIsCheckingUpdates(true);
    try {
      if (isManual) {
        showToast(lang === 'en' ? 'Checking for updates...' : 'আপডেট চেক করা হচ্ছে...', 'info');
      }
      const uc = await loadUpdateChecker();
      const info = await uc.checkGitHubForUpdates(isManual);
      setAppLastUpdateTime(uc.getAppLastUpdateTime());

      if (isManual) {
        if (!info) {
          const failReason = uc.getLastUpdateCheckError();
          const msg =
            failReason === 'private_repo'
              ? (lang === 'en'
                  ? 'GitHub repo is private. Make the repo public or set GITHUB_TOKEN on the server.'
                  : 'GitHub রিপো প্রাইভেট করা আছে। আপডেট চেক করতে রিপো পাবলিক করুন অথবা সার্ভারে GITHUB_TOKEN দিন।')
              : failReason === 'rate_limited'
                ? (lang === 'en'
                    ? 'GitHub API rate limit reached. Please try again in a few minutes.'
                    : 'GitHub API লিমিট শেষ হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।')
                : (lang === 'en'
                    ? 'Could not reach GitHub to check updates. Check your internet.'
                    : 'GitHub থেকে আপডেট চেক করা যায়নি। ইন্টারনেট সংযোগ দেখুন।');
          showToast(msg, 'error');
          return;
        }
        if (!info.hasUpdate) {
          if (info.apkBuilding) {
            const verSuffix = info.newVersion ? ` (${info.newVersion})` : '';
            showToast(
              lang === 'en'
                ? `New update${verSuffix} pushed to GitHub! APK is building, check again in 2-3 min.`
                : `নতুন আপডেট${verSuffix} GitHub-এ পুশ হয়েছে! APK তৈরি হচ্ছে, ২-৩ মিনিট পর আবার চেক করুন।`,
              'info'
            );
            return;
          }
          // Versions match! Notify user cleanly that they are already on the latest version!
          const activeVer = uc.getDisplayAppVersion();
          showToast(
            lang === 'en'
              ? `Already installed latest version (হাত খরচ ${activeVer})`
              : `অলরেডি লেটেস্ট ভার্সন ইনস্টল করা আছে (হাত খরচ ${activeVer})`,
            'success'
          );
          return;
        }

        // Genuine newer release exists on GitHub! Show version diff modal so user can confirm Update
        setUpdateInfoModal(info);
        setUpdateAutoStart(false);
        setShowUpdateModal(true);
      } else if (info && info.hasUpdate) {
        setUpdateInfoModal(info);
        setUpdateAutoStart(false);
        setShowUpdateModal(true);
      }
    } catch {
      if (isManual) {
        showToast(
          lang === 'en'
            ? 'Could not reach GitHub to check updates. Check your internet.'
            : 'GitHub থেকে আপডেট চেক করা যায়নি। ইন্টারনেট সংযোগ দেখুন।',
          'error'
        );
      }
    } finally {
      if (isManual) setIsCheckingUpdates(false);
    }
  }, [lang, showToast]);

  // Automatic GitHub update check on entry (for APK / Web / PWA)
  useEffect(() => {
    if (!isAuthenticated) return;
    const checkUpdate = async () => {
      try {
        const uc = await loadUpdateChecker();
        const info = await uc.checkGitHubForUpdates(false);
        setAppLastUpdateTime(uc.getAppLastUpdateTime());
        if (info && info.hasUpdate) {
          setUpdateInfoModal(info);
          setUpdateAutoStart(false);
          setShowUpdateModal(true);
        } else {
          setUpdateInfoModal(null);
        }
      } catch (err) {
        console.warn('Auto update check failed', err);
      }
    };

    // Defer update check slightly so primary financial sync completes first on boot
    const startupTimer = window.setTimeout(checkUpdate, 2500);
    const interval = setInterval(checkUpdate, 900000);
    return () => {
      window.clearTimeout(startupTimer);
      clearInterval(interval);
    };
  }, [isAuthenticated]);

  // Staggered idle-prefetch for secondary tabs only when authenticated (never slows login or initial sheet sync)
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const timers: number[] = [];

    const scheduleIdle = (fn: () => void, delayMs: number) => {
      const tId = window.setTimeout(() => {
        if (cancelled) return;
        const ric = (window as any).requestIdleCallback;
        if (typeof ric === 'function') {
          ric(() => { if (!cancelled) fn(); }, { timeout: 1500 });
        } else {
          fn();
        }
      }, delayMs);
      timers.push(tId);
    };

    scheduleIdle(() => {
      preloadAppTab('entry');
      preloadAppTab('details');
    }, 3200);

    scheduleIdle(() => {
      preloadAppTab('upcoming_cost');
      preloadAppTab('pocket_audit');
    }, 5200);

    scheduleIdle(() => {
      void loadModals();
      preloadAppTab('monthly_summary');
      preloadAppTab('bajar_list');
      preloadAppTab('money_plant_365');
    }, 7200);

    return () => {
      cancelled = true;
      timers.forEach(id => window.clearTimeout(id));
    };
  }, [isAuthenticated]);

  // Lightweight wheel scroll forwarding for margins without lag
  useEffect(() => {
    let mainEl: HTMLElement | null = null;
    const handleWheel = (e: WheelEvent) => {
      if (!mainEl || !mainEl.isConnected) {
        mainEl = document.getElementById('main-scroll-container');
      }
      if (!mainEl) return;
      const target = e.target as HTMLElement | null;
      if (!target || mainEl.contains(target)) return;
      mainEl.scrollBy({ top: e.deltaY, behavior: 'auto' });
    };

    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => window.removeEventListener('wheel', handleWheel);
  }, []);

  // ----------------------------------------------------
  // 3. USER MANAGEMENT & AUTHENTICATION STATE
  // ----------------------------------------------------
  const DELETED_USERS_STORAGE_KEY = 'app_deleted_users_v1';

  const getDeletedUsernamesSet = useCallback((): Set<string> => {
    const set = new Set<string>();
    try {
      const raw = localStorage.getItem(DELETED_USERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach(u => {
            const clean = String(u || '').trim().toLowerCase();
            if (clean) set.add(clean);
          });
        }
      }
    } catch {}
    getOfflineQueue().forEach(q => {
      if (q.action === 'deleteuser' && q.payload?.username) {
        set.add(String(q.payload.username).trim().toLowerCase());
      }
    });
    return set;
  }, []);

  const [pendingSheetDeletedUsers, setPendingSheetDeletedUsers] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DELETED_USERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map(u => String(u || '').trim().toLowerCase()).filter(Boolean);
        }
      }
    } catch {}
    return [];
  });

  const markUserDeletedLocally = useCallback((username: string) => {
    const clean = String(username || '').trim().toLowerCase();
    if (!clean || clean === 'abujar287') return;
    setPendingSheetDeletedUsers(prev => {
      const next = prev.includes(clean) ? prev : [...prev, clean];
      try {
        localStorage.setItem(DELETED_USERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const clearUserDeletedLocally = useCallback((username: string) => {
    const clean = String(username || '').trim().toLowerCase();
    if (!clean) return;
    setPendingSheetDeletedUsers(prev => {
      if (!prev.includes(clean)) return prev;
      const next = prev.filter(u => u !== clean);
      try {
        localStorage.setItem(DELETED_USERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

const DEFAULT_SUPERADMIN_USER: AppUser = {
  displayName: 'Abujar',
  username: 'abujar287',
  password: 'abujar',
  sheetTab: 'abujar287',
  initialUsername: 'abujar287',
  createdAt: '2026-01-01',
  role: 'super_admin',
  allowedTabs: getDefaultTabsForRole('super_admin', 'abujar287'),
  tabSchemaVersion: CURRENT_TAB_SCHEMA_VERSION,
  isActive: true,
  isReadOnly: false,
  recordCount: 896
};

  const [users, setUsers] = useState<AppUser[]>(() => {
    try {
      const deletedSet = new Set<string>(pendingSheetDeletedUsers);
      const saved = localStorage.getItem('app_registered_users_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const list: AppUser[] = parsed
            .filter((u: AppUser) => !deletedSet.has(String(u.username || '').trim().toLowerCase()))
            .map((u: AppUser): AppUser => {
              const isSuper = u.username === 'abujar287';
              const role: UserRole = isSuper ? 'super_admin' : (u.role || 'member');
              return {
                ...u,
                password: isSuper ? (String(u.password || '').trim() || 'abujar') : u.password,
                role,
                allowedTabs: normalizeUserTabs(role, u.username, u.allowedTabs as AppTab[], u.tabSchemaVersion),
                tabSchemaVersion: typeof u.tabSchemaVersion === 'number' ? u.tabSchemaVersion : undefined,
                assignedTheme: isValidAppThemeId(u.assignedTheme) ? u.assignedTheme : undefined,
                isReadOnly: isSuper ? false : u.isReadOnly
              };
            });
          if (!list.some(u => u.username === 'abujar287')) {
            list.unshift(DEFAULT_SUPERADMIN_USER);
          }
          return list;
        }
      }
    } catch {}
    return [DEFAULT_SUPERADMIN_USER];
  });

  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const isRemembered = localStorage.getItem('app_remember_login') === 'true';
      if (!isRemembered) return null;
      const saved = localStorage.getItem('active_user_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.username) {
          const isSuper = parsed.username === 'abujar287';
          const role: UserRole = isSuper ? 'super_admin' : (parsed.role || 'member');
          return {
            ...parsed,
            password: isSuper ? (String(parsed.password || '').trim() || 'abujar') : parsed.password,
            role,
            allowedTabs: normalizeUserTabs(role, parsed.username, parsed.allowedTabs as AppTab[], parsed.tabSchemaVersion),
            tabSchemaVersion: typeof parsed.tabSchemaVersion === 'number' ? parsed.tabSchemaVersion : undefined,
            assignedTheme: isValidAppThemeId(parsed.assignedTheme) ? parsed.assignedTheme : undefined,
            isReadOnly: isSuper ? false : parsed.isReadOnly
          };
        }
      }
    } catch {}
    return null;
  });

  const usersRef = React.useRef<AppUser[]>(users);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const currentUserRef = React.useRef<AppUser | null>(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    if (currentUser?.assignedTheme && isValidAppThemeId(currentUser.assignedTheme)) {
      applyAppTheme(currentUser.assignedTheme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRefreshingUserCountsRef = React.useRef(false);
  const fetchedUserTabsRef = React.useRef<Set<string>>(new Set());
  const pendingInsertMapRef = React.useRef<Map<string, Transaction>>(new Map());
  const pendingUpdateMapRef = React.useRef<Map<string, Transaction>>(new Map());
  const pendingDeleteMapRef = React.useRef<Map<string, number>>(new Map());

  const markTxPendingDelete = useCallback((sheetTab: string, txId: string) => {
    const cleanId = String(txId).trim();
    if (!cleanId) return;
    pendingInsertMapRef.current.delete(cleanId);
    pendingUpdateMapRef.current.delete(cleanId);
    pendingDeleteMapRef.current.set(`${sheetTab}::${cleanId}`, Date.now());
    removeOfflineQueueInsertsById(sheetTab, cleanId);
  }, []);

  const mapUserFromSheet = useCallback((
    u: any,
    prevUsers?: AppUser[],
    activeTabName?: string,
    activeTxCount?: number
  ): AppUser => {
    const unameClean = String(u.username || '').trim().toLowerCase();
    const isSuper = unameClean === 'abujar287';
    const role = (isSuper ? 'super_admin' : (u.role || 'member')) as UserRole;
    const userTab = String(u.sheetTab || u.username || 'abujar287').trim().toLowerCase();

    const prevMatch = prevUsers?.find(
      p =>
        (p.username || '').trim().toLowerCase() === unameClean ||
        (p.sheetTab || p.username || '').trim().toLowerCase() === userTab
    );

    const sheetSchemaVer = typeof u.tabSchemaVersion === 'number' && u.tabSchemaVersion > 0
      ? u.tabSchemaVersion
      : undefined;
    const effectiveSchemaVer = sheetSchemaVer ?? (
      prevMatch?.tabSchemaVersion && prevMatch.tabSchemaVersion >= CURRENT_TAB_SCHEMA_VERSION
        ? prevMatch.tabSchemaVersion
        : undefined
    );

    const rawAssigned = u.assignedTheme !== undefined
      ? (isValidAppThemeId(u.assignedTheme) ? u.assignedTheme : undefined)
      : (sheetSchemaVer === undefined && prevMatch?.tabSchemaVersion && prevMatch.tabSchemaVersion >= CURRENT_TAB_SCHEMA_VERSION
          ? prevMatch.assignedTheme
          : undefined);

    const tabs = normalizeUserTabs(role, u.username, u.allowedTabs as AppTab[], effectiveSchemaVer);

    const hasExplicitCount =
      typeof u.recordCount === 'number' ||
      typeof u.recordsCount === 'number' ||
      typeof u.records === 'number' ||
      typeof u.txCount === 'number';

    let recordCount: number = 0;
    if (hasExplicitCount) {
      recordCount = Number(u.recordCount ?? u.recordsCount ?? u.records ?? u.txCount ?? 0);
      fetchedUserTabsRef.current.add(userTab);
    } else if (activeTabName && userTab === activeTabName.toLowerCase() && typeof activeTxCount === 'number') {
      recordCount = activeTxCount;
    } else {
      if (prevMatch && typeof prevMatch.recordCount === 'number' && prevMatch.recordCount > 0) {
        recordCount = prevMatch.recordCount;
      } else {
        try {
          const storedTxs = localStorage.getItem(`app_transactions_${userTab}`);
          if (storedTxs) {
            const parsed = JSON.parse(storedTxs);
            if (Array.isArray(parsed)) recordCount = parsed.length;
          }
        } catch {}
      }
    }

    return {
      username: String(u.username || '').trim(),
      password: isSuper ? (String(u.password || '').trim() || 'abujar') : String(u.password || '').trim(),
      displayName: String(u.displayName || (isSuper ? 'Abujar' : u.username) || 'User').trim(),
      sheetTab: userTab,
      initialUsername: String(u.username || '').trim(),
      createdAt: String(u.createdAt || ''),
      role: role as UserRole,
      isActive: u.isActive !== false && String(u.isActive).toLowerCase() !== 'false',
      allowedTabs: tabs,
      tabSchemaVersion: effectiveSchemaVer,
      assignedTheme: rawAssigned,
      isReadOnly: isSuper ? false : (u.isReadOnly === true || String(u.isReadOnly).toLowerCase() === 'true'),
      viewTargetTab: String(u.viewTargetTab || '').trim() || undefined,
      recordCount
    };
  }, []);

  const refreshMissingUserRecordCounts = useCallback(async (userList: AppUser[], activeTabName: string, activeTxCount: number, forceAll = false) => {
    if (isRefreshingUserCountsRef.current || !Array.isArray(userList) || userList.length === 0) return;

    const targets = userList.filter(u => {
      const tab = (u.sheetTab || u.username || '').trim().toLowerCase();
      if (!tab) return false;
      if (tab === activeTabName.toLowerCase()) return false;
      return forceAll || !fetchedUserTabsRef.current.has(tab);
    });

    if (targets.length === 0) return;
    isRefreshingUserCountsRef.current = true;
    try {
      const countsByTab = new Map<string, number>();
      await Promise.allSettled(
        targets.map(async u => {
          const tab = (u.sheetTab || u.username || '').trim().toLowerCase();
          try {
            const res = await fetchSheetApi(`/api/sheet-proxy?action=getDetails&sheetTab=${encodeURIComponent(tab)}`);
            if (!res.ok) return;
            const txt = await res.text();
            const d = JSON.parse(txt);
            if (d && d.result === 'success') {
              const count = Array.isArray(d.transactions)
                ? d.transactions.length
                : (typeof d.count === 'number' ? d.count : Number(d.count) || 0);
              countsByTab.set(tab, count);
              fetchedUserTabsRef.current.add(tab);
            }
          } catch {}
        })
      );

      setUsers(prevUsers => {
        let changed = false;
        const nextUsers = prevUsers.map(u => {
          const tab = (u.sheetTab || u.username || '').trim().toLowerCase();
          let nextCount = u.recordCount ?? 0;
          if (tab === activeTabName.toLowerCase()) {
            nextCount = activeTxCount;
          } else if (countsByTab.has(tab)) {
            nextCount = countsByTab.get(tab)!;
          }
          if (nextCount !== u.recordCount) {
            changed = true;
            return { ...u, recordCount: nextCount };
          }
          return u;
        });
        if (changed) {
          try {
            localStorage.setItem('app_registered_users_v2', JSON.stringify(nextUsers));
          } catch {}
        }
        return changed ? nextUsers : prevUsers;
      });
    } finally {
      isRefreshingUserCountsRef.current = false;
    }
  }, []);

  const [userSyncStatus, setUserSyncStatus] = useState<{ loading: boolean; error: string | null; lastSuccess: string | null }>({
    loading: false,
    error: null,
    lastSuccess: null
  });

  useEffect(() => {
    const syncUsers = () => {
      // On login screen, only pre-fetch if local user cache is empty (fresh install)
      if (!isAuthenticated && usersRef.current.length > 1) return;
      if (isAuthenticated) {
        setUserSyncStatus(prev => ({ ...prev, loading: true, error: null }));
      }
      const url = `/api/sheet-proxy?action=getusers&fast=1`;
      fetchSheetApi(url, undefined, 8000)
        .then(async res => {
          if (!res.ok) {
            const text = await res.text();
            throw new Error(`HTTP ${res.status}: ${text || 'Unknown Error'}`);
          }
          return res.json();
        })
        .then(data => {
          if (data && Array.isArray(data.users)) {
            if (data.users.length > 0) {
              const activeUserSnapshot = currentUserRef.current;
              const activeTabKey = (activeUserSnapshot?.role === 'super_admin_2'
                ? (activeUserSnapshot?.viewTargetTab || 'abujar287')
                : (activeUserSnapshot?.sheetTab || activeUserSnapshot?.username || 'abujar287')).trim().toLowerCase();
              let activeTxLen: number | undefined;
              try {
                const saved = localStorage.getItem(`app_transactions_${activeTabKey}`);
                if (saved) {
                  const parsed = JSON.parse(saved);
                  if (Array.isArray(parsed)) activeTxLen = parsed.length;
                }
              } catch {}

              const prevSnapshot = usersRef.current;
              const pendingDeleteUsernames = getDeletedUsernamesSet();
              const mappedUsers = data.users
                .map((rawU: any) =>
                  mapUserFromSheet(rawU, prevSnapshot, activeTabKey, activeTxLen)
                )
                .filter((u: AppUser) => !pendingDeleteUsernames.has(u.username.trim().toLowerCase()));
              if (!mappedUsers.some((u: AppUser) => u.username.toLowerCase() === 'abujar287')) {
                const superAdminRecordCount = typeof activeTxLen === 'number' && activeTabKey === 'abujar287' ? activeTxLen : (DEFAULT_SUPERADMIN_USER.recordCount || 0);
                mappedUsers.unshift({ ...DEFAULT_SUPERADMIN_USER, recordCount: superAdminRecordCount });
              }
              const nextUsersJson = JSON.stringify(mappedUsers);
              const prevUsersJson = JSON.stringify(prevSnapshot);
              if (nextUsersJson !== prevUsersJson) {
                setUsers(mappedUsers);
                try {
                  localStorage.setItem('app_registered_users_v2', nextUsersJson);
                } catch {}
              }

              if (isAuthenticated && mappedUsers.length > 0) {
                window.setTimeout(() => {
                  refreshMissingUserRecordCounts(mappedUsers, activeTabKey, activeTxLen ?? 0, false);
                }, 4000);
              }

              // Auto-update active user profile if found in synced list (Case-Insensitive)
              const activeUserForSync = currentUserRef.current;
              if (activeUserForSync && activeUserForSync.username) {
                const myLower = activeUserForSync.username.toLowerCase();
                const updatedMe = mappedUsers.find((u: AppUser) =>
                  u.username && u.username.toLowerCase() === myLower
                );
                if (updatedMe) {
                  if (updatedMe.isActive === false && myLower !== 'abujar287') {
                    setIsAuthenticated(false);
                    setCurrentUser(null);
                    localStorage.removeItem('active_user_v2');
                    localStorage.removeItem('app_remember_login');
                    showToast(lang === 'en' ? 'This account is currently inactive' : 'এই একাউন্টটি বর্তমানে নিষ্ক্রিয় আছে', 'error');
                    return;
                  }
                  const nextMeJson = JSON.stringify(updatedMe);
                  if (JSON.stringify(activeUserForSync) !== nextMeJson) {
                    setCurrentUser(updatedMe);
                    try {
                      localStorage.setItem('active_user_v2', nextMeJson);
                    } catch {}
                    if (
                      updatedMe.assignedTheme &&
                      updatedMe.assignedTheme !== activeUserForSync.assignedTheme &&
                      isValidAppThemeId(updatedMe.assignedTheme)
                    ) {
                      applyAppTheme(updatedMe.assignedTheme);
                    }
                  }
                }
              }
            }

            if (isAuthenticated) {
              if (data.needsDeployUpdate) {
                setUserSyncStatus({
                  loading: false,
                  error: 'Apps Script deployment needs update (Deploy > Manage deployments > Edit > New version)',
                  lastSuccess: null
                });
              } else {
                setUserSyncStatus({ loading: false, error: null, lastSuccess: new Date().toLocaleTimeString() });
              }
            }
          } else if (isAuthenticated) {
            setUserSyncStatus({
              loading: false,
              error: 'Apps Script deployment needs update (Deploy > Manage deployments > Edit > New version)',
              lastSuccess: null
            });
          }
        })
        .catch(err => {
          console.warn('Sync users notice:', err.message);
          if (isAuthenticated) {
            setUserSyncStatus(prev => ({ ...prev, loading: false, error: err.message }));
          }
        });
    };

    syncUsers();
    if (isAuthenticated) {
      const interval = setInterval(syncUsers, 60000); // Sync users every minute for admins
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, currentUser?.username, mapUserFromSheet, refreshMissingUserRecordCounts]);

  // Login form state
  const [loginUsername, setLoginUsername] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string>('');
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  // ----------------------------------------------------
  // 4. STORAGE KEYS PER USER TAB
  // ----------------------------------------------------
  const currentTab = useMemo(() => {
    if (currentUser?.role === 'super_admin_2') {
      return (currentUser?.viewTargetTab || 'abujar287').trim().toLowerCase();
    }
    return (currentUser?.sheetTab || currentUser?.username || 'abujar287').trim().toLowerCase();
  }, [currentUser]);

  const isReadOnly = useMemo(() => {
    return Boolean(currentUser?.isReadOnly || currentUser?.role === 'super_admin_2');
  }, [currentUser]);

  const isSuperAdmin = useMemo(() => {
    return currentUser?.role === 'super_admin' || currentUser?.username?.toLowerCase() === 'abujar287';
  }, [currentUser]);

  const allowedTabs: AppTab[] = useMemo(() => {
    return normalizeUserTabs(
      currentUser?.role,
      currentUser?.username,
      currentUser?.allowedTabs,
      currentUser?.tabSchemaVersion
    );
  }, [currentUser]);

  // ----------------------------------------------------
  // 5. ISOLATED CATEGORIES STATE
  // ----------------------------------------------------
  const deduplicateCategories = (categories: string[]): string[] => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      if (!cat) continue;
      const trimmed = String(cat).trim();
      const cleanKey = cleanCategoryName(trimmed, 'en').toLowerCase();
      if (!map.has(cleanKey)) {
        map.set(cleanKey, trimmed);
      } else {
        const existing = map.get(cleanKey)!;
        const hasEmoji = /^[\p{Extended_Pictographic}\p{Emoji}]/u.test(trimmed);
        const existingHasEmoji = /^[\p{Extended_Pictographic}\p{Emoji}]/u.test(existing);
        if (hasEmoji && !existingHasEmoji) {
          map.set(cleanKey, trimmed);
        }
      }
    }
    return Array.from(map.values());
  };

  const applySavedCategoryOrder = (categories: string[], tab: string, type: TransactionType): string[] => {
    try {
      const savedOrderRaw = localStorage.getItem(`app_category_order_${tab}_${type.toLowerCase()}`);
      if (!savedOrderRaw) return categories;
      const savedOrder = JSON.parse(savedOrderRaw);
      if (!Array.isArray(savedOrder) || savedOrder.length === 0) return categories;
      const orderIndex = new Map<string, number>();
      savedOrder.forEach((key: string, idx: number) => {
        const norm = String(key || '').trim().toLowerCase();
        if (norm && !orderIndex.has(norm)) orderIndex.set(norm, idx);
      });
      return [...categories].sort((a, b) => {
        const ka = cleanCategoryName(a, 'en').toLowerCase();
        const kb = cleanCategoryName(b, 'en').toLowerCase();
        const ia = orderIndex.has(ka) ? orderIndex.get(ka)! : Number.MAX_SAFE_INTEGER;
        const ib = orderIndex.has(kb) ? orderIndex.get(kb)! : Number.MAX_SAFE_INTEGER;
        return ia - ib;
      });
    } catch {
      return categories;
    }
  };

  const [expenseCategories, setExpenseCategories] = useState<string[]>(() => {
    const isEligible = !isSuperAdmin && currentTab.trim().toLowerCase() !== 'abujar287';
    try {
      const saved = localStorage.getItem(`app_expense_categories_${currentTab}`);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return applySavedCategoryOrder(deduplicateCategories(parsed), currentTab, 'Expense');
        }
      }
    } catch {}
    return isEligible ? applySavedCategoryOrder([...DEFAULT_EXPENSE_CATEGORIES], currentTab, 'Expense') : [];
  });

  const [incomeCategories, setIncomeCategories] = useState<string[]>(() => {
    const isEligible = !isSuperAdmin && currentTab.trim().toLowerCase() !== 'abujar287';
    try {
      const saved = localStorage.getItem(`app_income_categories_${currentTab}`);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return applySavedCategoryOrder(deduplicateCategories(parsed), currentTab, 'Income');
        }
      }
    } catch {}
    return isEligible ? applySavedCategoryOrder([...DEFAULT_INCOME_CATEGORIES], currentTab, 'Income') : [];
  });

  const prevCategoriesKeyRef = useRef(`${currentTab}|${isSuperAdmin}`);
  useEffect(() => {
    const nextKey = `${currentTab}|${isSuperAdmin}`;
    if (prevCategoriesKeyRef.current === nextKey) return;
    prevCategoriesKeyRef.current = nextKey;
    const isEligible = !isSuperAdmin && currentTab.trim().toLowerCase() !== 'abujar287';
    try {
      const savedExp = localStorage.getItem(`app_expense_categories_${currentTab}`);
      let nextExp: string[] = [];
      if (savedExp !== null) {
        const parsed = JSON.parse(savedExp);
        if (Array.isArray(parsed) && parsed.length > 0) {
          nextExp = applySavedCategoryOrder(deduplicateCategories(parsed), currentTab, 'Expense');
        }
      }
      if (nextExp.length === 0 && isEligible) {
        nextExp = applySavedCategoryOrder([...DEFAULT_EXPENSE_CATEGORIES], currentTab, 'Expense');
      }
      setExpenseCategories(nextExp);

      const savedInc = localStorage.getItem(`app_income_categories_${currentTab}`);
      let nextInc: string[] = [];
      if (savedInc !== null) {
        const parsed = JSON.parse(savedInc);
        if (Array.isArray(parsed) && parsed.length > 0) {
          nextInc = applySavedCategoryOrder(deduplicateCategories(parsed), currentTab, 'Income');
        }
      }
      if (nextInc.length === 0 && isEligible) {
        nextInc = applySavedCategoryOrder([...DEFAULT_INCOME_CATEGORIES], currentTab, 'Income');
      }
      setIncomeCategories(nextInc);
    } catch {}
  }, [currentTab, isSuperAdmin]);

  // ----------------------------------------------------
  // 6. TRANSACTIONS STATE
  // ----------------------------------------------------
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    try {
      const saved = localStorage.getItem(`app_transactions_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const prevTxTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevTxTabRef.current === currentTab) return;
    prevTxTabRef.current = currentTab;
    try {
      const saved = localStorage.getItem(`app_transactions_${currentTab}`);
      setTransactions(saved ? (JSON.parse(saved) || []) : []);
    } catch {
      setTransactions([]);
    }
  }, [currentTab]);

  const saveTransactionsLocally = useCallback((updated: Transaction[]) => {
    setTransactions(updated);
    try {
      localStorage.setItem(`app_transactions_${currentTab}`, JSON.stringify(updated));
    } catch {}

    // Auto-update record count for active user/tab in users list only if changed
    const targetLower = currentTab.toLowerCase();
    setUsers(prevUsers => {
      let changed = false;
      const next = prevUsers.map(u => {
        const uTab = (u.sheetTab || u.username || '').toLowerCase();
        if (uTab === targetLower && u.recordCount !== updated.length) {
          changed = true;
          return { ...u, recordCount: updated.length };
        }
        return u;
      });
      return changed ? next : prevUsers;
    });
  }, [currentTab]);

  // ----------------------------------------------------
  // 6.5 TASKS & REMINDERS STATE
  // ----------------------------------------------------
  const [tasks, setTasks] = useState<CostTask[]>(() => {
    try {
      const saved = localStorage.getItem(`app_tasks_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    if (!isAuthenticated) return;
    const timer = window.setTimeout(() => {
      // Prefetch core footer tab chunks during idle time for instant 0ms tab switching
      const coreTabs: AppTab[] = ['summary', 'details', 'entry', 'upcoming_cost', 'pocket_audit'];
      coreTabs.forEach(preloadAppTab);
      void import('./utils/taskAlarmManager').then((tam) => {
        tam.initAudioUnlock();
        tam.setupWebPushSubscription().catch(() => {});
      }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated]);

  // Sync scheduled Upcoming Cost reminders via Capacitor Local Notifications (primary on Capacitor Android),
  // falling back to native AlarmManager bridge only if plugin isn't present.
  const hasSyncedNonEmptyTasksRef = useRef(false);
  useEffect(() => {
    if (!isAuthenticated) {
      void import('./utils/localDueNotifications').then((ldn) => {
        if (ldn.isCapacitorLocalNotificationsAvailable()) {
          void ldn.cancelAllUpcomingCostNotifications();
        }
      }).catch(() => {});
      void import('./utils/taskAlarmManager').then((tam) => {
        tam.cancelNativeDueAlarms();
      }).catch(() => {});
      return;
    }
    if (tasks && tasks.length > 0) {
      hasSyncedNonEmptyTasksRef.current = true;
      const runReminderSync = () => {
        void import('./utils/localDueNotifications').then(async (ldn) => {
          if (ldn.isCapacitorLocalNotificationsAvailable()) {
            await ldn.reconcileUpcomingCostNotifications(tasks, lang);
            return;
          }
          const tam = await import('./utils/taskAlarmManager');
          tam.syncNativeDueAlarms(tasks, lang);
          tam.syncTasksToPushServer(tasks).catch(() => {});
          tam.checkAndTriggerDueTaskNotifications(tasks, lang).catch(() => {});
        }).catch(() => {});
      };
      const timer = window.setTimeout(runReminderSync, 450);
      // Re-check every 15 minutes so browser/PWA tabs catch every 2-hour window for pending due-today tasks
      const interval = window.setInterval(() => {
        void import('./utils/localDueNotifications').then(async (ldn) => {
          if (ldn.isCapacitorLocalNotificationsAvailable()) return;
          const tam = await import('./utils/taskAlarmManager');
          tam.checkAndTriggerDueTaskNotifications(tasks, lang).catch(() => {});
        }).catch(() => {});
      }, 15 * 60 * 1000);
      return () => {
        window.clearTimeout(timer);
        window.clearInterval(interval);
      };
    } else if (hasSyncedNonEmptyTasksRef.current) {
      const timer = window.setTimeout(() => {
        void import('./utils/localDueNotifications').then(async (ldn) => {
          if (ldn.isCapacitorLocalNotificationsAvailable()) {
            await ldn.cancelAllUpcomingCostNotifications();
            return;
          }
          const tam = await import('./utils/taskAlarmManager');
          tam.cancelNativeDueAlarms();
          tam.syncTasksToPushServer([]).catch(() => {});
        }).catch(() => {});
      }, 300);
      return () => window.clearTimeout(timer);
    }
  }, [isAuthenticated, tasks, lang]);

  // Reconcile local due reminders when app returns to foreground (e.g., after date/timezone change)
  useEffect(() => {
    if (!isAuthenticated) return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void import('./utils/localDueNotifications').then(async (ldn) => {
          if (ldn.isCapacitorLocalNotificationsAvailable()) {
            await ldn.reconcileUpcomingCostNotifications(tasks, lang);
            return;
          }
          const tam = await import('./utils/taskAlarmManager');
          tam.syncNativeDueAlarms(tasks, lang);
        }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isAuthenticated, tasks, lang]);

  // Deep-link directly to Upcoming Cost when tapping a Capacitor or native Android due notification
  useEffect(() => {
    const onOpenDue = (ev: Event) => {
      const detail = (ev as CustomEvent<{ targetTab?: string }>)?.detail;
      if (detail?.targetTab === 'upcoming_cost') {
        setActiveTab('upcoming_cost');
      }
    };
    window.addEventListener('hatkhoroc-open-due', onOpenDue);
    let cleanupTap: (() => void) | null = null;
    void import('./utils/localDueNotifications').then((ldn) => {
      cleanupTap = ldn.initLocalNotificationTapListener();
    }).catch(() => {});
    return () => {
      window.removeEventListener('hatkhoroc-open-due', onOpenDue);
      if (cleanupTap) cleanupTap();
    };
  }, []);

  const prevTasksTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevTasksTabRef.current === currentTab) return;
    prevTasksTabRef.current = currentTab;
    try {
      const saved = localStorage.getItem(`app_tasks_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setTasks(parsed);
          return;
        }
      }
      setTasks([]);
    } catch {
      setTasks([]);
    }
  }, [currentTab]);

  const saveTasks = useCallback((updated: CostTask[]) => {
    setTasks(updated);
    try {
      localStorage.setItem(`app_tasks_${currentTab}`, JSON.stringify(updated));
    } catch {}
    // Immediately reconcile Capacitor Local Notifications (or fallback native alarms) even offline
    void import('./utils/localDueNotifications').then(async (ldn) => {
      if (ldn.isCapacitorLocalNotificationsAvailable()) {
        await ldn.reconcileUpcomingCostNotifications(updated, lang);
        return;
      }
      const tam = await import('./utils/taskAlarmManager');
      tam.syncNativeDueAlarms(updated, lang);
    }).catch(() => {});
  }, [currentTab, lang]);

  const handleAddTask = async (newTaskData: Omit<CostTask, 'id' | 'createdAt'>) => {
    const newTask: CostTask = {
      ...newTaskData,
      id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: formatTaskCreatedAt()
    };
    const updated = [newTask, ...tasks];
    saveTasks(updated);
    void import('./utils/localDueNotifications').then((ldn) => {
      if (ldn.isCapacitorLocalNotificationsAvailable()) {
        void ldn.scheduleUpcomingCostNotification(newTask, lang);
      }
    }).catch(() => {});
    playSound('success');

    const payload = { action: 'insertTask', sheetTab: currentTab, ...newTask };

    if (!navigator.onLine) {
      addToOfflineQueue({ action: 'insertTask', sheetTab: currentTab, payload });
      showToast(lang === 'en' ? 'Task saved offline! Will sync when online.' : 'টাস্ক অফলাইনে সেভ হয়েছে! ইন্টারনেট আসলে অটো-সিঙ্ক হবে।', 'info');
      return;
    }

    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Task sync failed');
        showToast(lang === 'en' ? 'Task saved & updated in Google Sheet!' : 'টাস্ক সেভ এবং গুগল শিটে যুক্ত হয়েছে!', 'success');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'insertTask', sheetTab: currentTab, payload });
        showToast(lang === 'en' ? 'Task saved offline! Will sync when online.' : 'টাস্ক অফলাইনে সেভ হয়েছে! ইন্টারনেট আসলে অটো-সিঙ্ক হবে।', 'info');
      });
  };

  const handleUpdateTask = async (updatedTask: CostTask) => {
    const updated = tasks.map(t => t.id === updatedTask.id ? updatedTask : t);
    saveTasks(updated);
    void import('./utils/localDueNotifications').then((ldn) => {
      if (ldn.isCapacitorLocalNotificationsAvailable()) {
        if (updatedTask.status !== 'pending' || updatedTask.autoNotify === false) {
          void ldn.cancelUpcomingCostNotification(updatedTask.id);
        } else {
          void ldn.scheduleUpcomingCostNotification(updatedTask, lang);
        }
      }
    }).catch(() => {});

    const payload = { action: 'updateTask', sheetTab: currentTab, ...updatedTask };

    if (!navigator.onLine) {
      addToOfflineQueue({ action: 'updateTask', sheetTab: currentTab, payload });
      return;
    }

    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Task update failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'updateTask', sheetTab: currentTab, payload });
      });
  };

  const handleDeleteTask = async (taskId: string) => {
    const taskToDeleteObj = tasks.find(t => t.id === taskId);
    const updated = tasks.filter(t => t.id !== taskId);
    saveTasks(updated);
    void import('./utils/localDueNotifications').then((ldn) => {
      if (ldn.isCapacitorLocalNotificationsAvailable()) {
        void ldn.cancelUpcomingCostNotification(taskId);
      }
    }).catch(() => {});
    playSound('delete');

    const payload = {
      action: 'deleteTask',
      sheetTab: currentTab,
      id: taskId,
      title: taskToDeleteObj?.title || '',
      amount: taskToDeleteObj?.amount || 0
    };

    if (!navigator.onLine) {
      addToOfflineQueue({ action: 'deleteTask', sheetTab: currentTab, payload });
      showToast(lang === 'en' ? 'Task deleted offline' : 'টাস্ক অফলাইনে ডিলিট হয়েছে', 'info');
      return;
    }

    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Task delete failed');
        showToast(lang === 'en' ? 'Task deleted from Google Sheet' : 'টাস্ক গুগল শিট থেকে ডিলিট হয়েছে', 'info');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'deleteTask', sheetTab: currentTab, payload });
      });
  };

  const taskDueCount = useMemo(() => {
    const todayStr = normalizeDate(new Date());
    return tasks.filter(t => t.status === 'pending' && t.dueDate <= todayStr).length;
  }, [tasks]);

  // ----------------------------------------------------
  // 7. VIEW & FILTER STATE
  // ----------------------------------------------------
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    try {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam === 'task') return 'upcoming_cost';
    } catch {}
    return 'summary';
  });
  const [tabDirection, setTabDirection] = useState<number>(1);
  const [globalFilterMode, setGlobalFilterMode] = useState<'month' | 'all'>('month');

  const handleSelectFooterTab = useCallback((nextTab: AppTab, directionOverride?: number) => {
    const order: AppTab[] = ['summary', 'details', 'entry', 'upcoming_cost', 'pocket_audit'];
    const prevIdx = order.indexOf(activeTab);
    const nextIdx = order.indexOf(nextTab);
    if (typeof directionOverride === 'number') {
      setTabDirection(directionOverride);
    } else if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      setTabDirection(nextIdx > prevIdx ? 1 : -1);
    } else {
      setTabDirection(1);
    }
    setActiveTab(nextTab);
  }, [activeTab]);

  const footerNavConfig = useMemo(() => {
    const showCenterEntry = allowedTabs.includes('entry') && !currentUser?.isReadOnly && currentUser?.role !== 'super_admin_2';
    const footerItems = [
      { id: 'summary' as const, label: t('Summary', 'সারাংশ'), title: t('Summary', 'সারাংশ'), renderIcon: (active: boolean) => <SummaryNavIcon active={active} className="w-[21px] h-[21px] sm:w-[23px] sm:h-[23px]" /> },
      { id: 'details' as const, label: t('Entry Details', 'এন্ট্রি বিস্তারিত'), title: t('Entry Details', 'এন্ট্রি বিস্তারিত'), renderIcon: (active: boolean) => <EntryDetailsNavIcon active={active} className="w-[21px] h-[21px] sm:w-[23px] sm:h-[23px]" /> },
      { id: 'entry' as const, label: t('Entry', 'এন্ট্রি'), title: t('Entry', 'এন্ট্রি'), renderIcon: () => null },
      { id: 'upcoming_cost' as const, label: t('Upcoming Cost', 'আপকামিং'), title: t('Upcoming Cost', 'আপকামিং'), renderIcon: (active: boolean) => <UpcomingCostNavIcon active={active} className="w-[21px] h-[21px] sm:w-[23px] sm:h-[23px]" /> },
      { id: 'pocket_audit' as const, label: t('Pocket Audit', 'পকেট অডিট'), title: t('Pocket Balance Audit', 'পকেট ব্যালেন্স অডিট'), renderIcon: (active: boolean) => <PocketAuditNavIcon active={active} className="w-[21px] h-[21px] sm:w-[23px] sm:h-[23px]" /> }
    ].filter(x => {
      if (x.id === 'entry') return showCenterEntry;
      return allowedTabs.includes(x.id);
    });
    return { showCenterEntry, footerItems };
  }, [allowedTabs, currentUser?.isReadOnly, currentUser?.role, t]);

  const handleQuickEntryFromSummary = useCallback((type: TransactionType) => {
    setEntryType(type);
    setEntryCategory('');
    handleSelectFooterTab('entry');
  }, [handleSelectFooterTab]);

  const handleOpenBudgetFromSummary = useCallback(() => {
    setTabDirection(1);
    setActiveTab('budget');
  }, []);

  const handleOpenBajarListFromSummary = useCallback(() => {
    preloadAppTab('bajar_list');
    setTabDirection(1);
    setActiveTab('bajar_list');
  }, []);

  const handleOpenMoneyPlantFromSummary = useCallback(() => {
    preloadAppTab('money_plant_365');
    setTabDirection(1);
    setActiveTab('money_plant_365');
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const blockedByReadOnly = activeTab === 'entry' && isReadOnly;
    if (blockedByReadOnly || !allowedTabs.includes(activeTab)) {
      const fallback = allowedTabs.find(tId => tId !== 'automation_scripts' && !(tId === 'entry' && isReadOnly)) || 'summary';
      if (activeTab !== fallback) {
        setActiveTab(fallback);
      }
    }
  }, [activeTab, allowedTabs, isAuthenticated, isReadOnly]);

  useEffect(() => {
    if (activeTab !== 'users' && previewNonAdminForecast) {
      setPreviewNonAdminForecast(false);
    }
  }, [activeTab, previewNonAdminForecast]);

  // Keep active user's recordCount synced with live transactions & refresh all user tab counts when opening Users tab
  useEffect(() => {
    if (!isAuthenticated) return;
    setUsers(prevUsers => {
      let changed = false;
      const next = prevUsers.map(u => {
        const uTab = (u.sheetTab || u.username || '').trim().toLowerCase();
        if (uTab === currentTab.toLowerCase() && u.recordCount !== transactions.length) {
          changed = true;
          return { ...u, recordCount: transactions.length };
        }
        return u;
      });
      if (changed) {
        try {
          localStorage.setItem('app_registered_users_v2', JSON.stringify(next));
        } catch {}
      }
      return changed ? next : prevUsers;
    });
  }, [isAuthenticated, currentTab, transactions.length]);

  useEffect(() => {
    if (isAuthenticated && activeTab === 'users' && users.length > 0) {
      refreshMissingUserRecordCounts(users, currentTab, transactions.length, true);
    }
  }, [isAuthenticated, activeTab, users.length, currentTab, transactions.length, refreshMissingUserRecordCounts]);

  // ----------------------------------------------------
  // ROBUST BACK BUTTON & APP EXIT LOGIC (Android APK / Capacitor / PWA / Web)
  // ----------------------------------------------------
  const isAppExitingRef = React.useRef(false);

  const modalStateRef = React.useRef({
    showExitModal,
    selectedDateModal,
    editingTx,
    deletingTx,
    userToDelete,
    editingUser,
    showAddCatModal,
    showCategoryManager,
    showCreateUserModal,
    showMobileModal,
    showProfileModal,
    showExportModal,
    showUpdateModal,
    showSelfSignupModal,
    showAppsScriptModal,
    isMenuOpen,
    activeTab
  });

  useEffect(() => {
    modalStateRef.current = {
      showExitModal,
      selectedDateModal,
      editingTx,
      deletingTx,
      userToDelete,
      editingUser,
      showAddCatModal,
      showCategoryManager,
      showCreateUserModal,
      showMobileModal,
      showProfileModal,
      showExportModal,
      showUpdateModal,
      showSelfSignupModal,
      showAppsScriptModal,
      isMenuOpen,
      activeTab
    };
  }, [
    showExitModal,
    selectedDateModal,
    editingTx,
    deletingTx,
    userToDelete,
    editingUser,
    showAddCatModal,
    showCategoryManager,
    showCreateUserModal,
    showMobileModal,
    showProfileModal,
    showExportModal,
    showUpdateModal,
    showSelfSignupModal,
    showAppsScriptModal,
    isMenuOpen,
    activeTab
  ]);

  const handleBackButtonAction = useCallback(() => {
    if (isAppExitingRef.current) return;

    // 1. Close Entry tab's calculator modal if open
    if (document.querySelector('[data-calc-modal="true"]')) {
      window.dispatchEvent(new CustomEvent('close-calc-modal'));
      return;
    }

    // 2. If exit confirmation modal is already open, pressing back cancels it
    if (modalStateRef.current.showExitModal) {
      setShowExitModal(false);
      return;
    }

    // 3. Close active top-level dialogs/modals
    if (modalStateRef.current.selectedDateModal) {
      setSelectedDateModal(null);
      return;
    }
    if (modalStateRef.current.editingTx) {
      setEditingTx(null);
      return;
    }
    if (modalStateRef.current.deletingTx) {
      setDeletingTx(null);
      return;
    }
    if (modalStateRef.current.userToDelete) {
      setUserToDelete(null);
      return;
    }
    if (modalStateRef.current.editingUser) {
      setEditingUser(null);
      return;
    }
    if (modalStateRef.current.showAddCatModal) {
      setShowAddCatModal(false);
      return;
    }
    if (modalStateRef.current.showCategoryManager) {
      setShowCategoryManager(false);
      return;
    }
    if (modalStateRef.current.isMenuOpen) {
      setIsMenuOpen(false);
      return;
    }
    if (modalStateRef.current.showAppsScriptModal) {
      setShowAppsScriptModal(false);
      return;
    }
    if (modalStateRef.current.showCreateUserModal) {
      setShowCreateUserModal(false);
      return;
    }
    if (modalStateRef.current.showMobileModal) {
      setShowMobileModal(false);
      return;
    }
    if (modalStateRef.current.showProfileModal) {
      setShowProfileModal(false);
      return;
    }
    if (modalStateRef.current.showExportModal) {
      setShowExportModal(false);
      return;
    }
    if (modalStateRef.current.showUpdateModal) {
      setUpdateAutoStart(false);
      setShowUpdateModal(false);
      return;
    }
    if (modalStateRef.current.showSelfSignupModal) {
      setShowSelfSignupModal(false);
      return;
    }



    // 4. If in another tab, return to summary tab first
    if (modalStateRef.current.activeTab !== 'summary') {
      setActiveTab('summary');
      return;
    }

    // 5. If on summary tab and no modals are open, show exit confirmation modal
    setShowExitModal(true);
  }, []);

  const handleCloseExitModal = useCallback(() => {
    setShowExitModal(false);
    if (window.history.state?.exitGuard !== true) {
      window.history.pushState({ exitGuard: true }, '');
    }
  }, []);

  const handleConfirmExit = useCallback(async () => {
    setShowExitModal(false);
    setIsAppExited(true);
    isAppExitingRef.current = true;

    // 1. Capacitor Native Android Exit (Immediately exits Android activity to phone home screen)
    try {
      if (isNativeCapacitorRuntime()) {
        const { App: CapApp } = await import('@capacitor/app');
        await CapApp.exitApp();
        return;
      }
    } catch {}

    // 2. Global Capacitor bridge fallback
    try {
      if ((window as any).Capacitor?.Plugins?.App?.exitApp) {
        await (window as any).Capacitor.Plugins.App.exitApp();
        return;
      }
    } catch {}

    // 3. Android WebView JavascriptInterface or Cordova fallback
    try {
      if ((navigator as any)?.app?.exitApp) {
        (navigator as any).app.exitApp();
        return;
      }
      if ((navigator as any)?.device?.exitApp) {
        (navigator as any).device.exitApp();
        return;
      }
      if ((window as any)?.Android?.exitApp) {
        (window as any).Android.exitApp();
        return;
      }
      if ((window as any)?.android?.exitApp) {
        (window as any).android.exitApp();
        return;
      }
    } catch {}

    // 4. Try window.close() for PWA / popup
    try {
      window.close();
    } catch {}

    // 5. Browser history back fallback
    try {
      if (window.history.length > 1) {
        window.history.back();
      }
    } catch {}
  }, []);

  // Register Capacitor Android hardware back button listener (only on native Capacitor shells)
  useEffect(() => {
    if (!isNativeCapacitorRuntime()) return;
    let removeListener: (() => void) | null = null;
    let cancelled = false;
    import('@capacitor/app')
      .then(({ App: CapApp }) =>
        CapApp.addListener('backButton', () => {
          handleBackButtonAction();
        })
      )
      .then(handle => {
        if (cancelled) {
          handle.remove();
        } else {
          removeListener = () => handle.remove();
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (removeListener) removeListener();
    };
  }, [handleBackButtonAction]);

  // Register Cordova / document backbutton listener
  useEffect(() => {
    const onDocumentBackButton = (e: Event) => {
      e.preventDefault();
      handleBackButtonAction();
    };
    document.addEventListener('backbutton', onDocumentBackButton);
    return () => {
      document.removeEventListener('backbutton', onDocumentBackButton);
    };
  }, [handleBackButtonAction]);

  // Register browser popstate history guard listener (single registration, no history stack explosion)
  useEffect(() => {
    const pushGuardState = () => {
      if (window.history.state?.exitGuard !== true) {
        window.history.pushState({ exitGuard: true }, '');
      }
    };

    pushGuardState();

    const handlePopState = () => {
      if (isAppExitingRef.current) return;
      pushGuardState();
      handleBackButtonAction();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [handleBackButtonAction]);

  useEffect(() => {
    const handleSetTab = (e: any) => {
      if (e.detail && typeof e.detail === 'string') {
        setActiveTab(e.detail as AppTab);
      }
    };
    window.addEventListener('app-set-tab', handleSetTab);
    return () => window.removeEventListener('app-set-tab', handleSetTab);
  }, []);

  const [monthMappings, setMonthMappings] = useState<MonthMapping[]>(() => {
    try {
      const saved = localStorage.getItem(`app_month_mappings_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((m: any, idx: number) => {
            const label = cleanMappingLabel(m.label);
            const is2025 = label.includes('2025');
            return {
              id: String(m.id || `map_${idx}`),
              startDate: normalizeDate(m.startDate),
              endDate: normalizeDate(m.endDate),
              label,
              isDefault: is2025 ? false : Boolean(m.isDefault),
              ...(m.budget !== undefined && m.budget !== null && !isNaN(Number(m.budget)) && Number(m.budget) > 0
                ? { budget: Number(m.budget) }
                : {})
            };
          }).filter(m => m.label && m.startDate && m.endDate);
        }
      }
    } catch {}
    return [];
  });

  const currentMonthValue = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }, []);

  const prevMappingsTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevMappingsTabRef.current === currentTab) return;
    prevMappingsTabRef.current = currentTab;
    try {
      const saved = localStorage.getItem(`app_month_mappings_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const list = parsed.map((m: any, idx: number) => {
            const label = cleanMappingLabel(m.label);
            const is2025 = label.includes('2025');
            return {
              id: String(m.id || `map_${idx}`),
              startDate: normalizeDate(m.startDate),
              endDate: normalizeDate(m.endDate),
              label,
              isDefault: is2025 ? false : Boolean(m.isDefault),
              ...(m.budget !== undefined && m.budget !== null && !isNaN(Number(m.budget)) && Number(m.budget) > 0
                ? { budget: Number(m.budget) }
                : {})
            };
          }).filter(m => m.label && m.startDate && m.endDate);
          setMonthMappings(list);

          // Always set default month across the app when switching user tab
          const def = list.find(m => m.isDefault && !m.label.includes('2025'));
          if (def && def.label) {
            setSelectedMonth(def.label);
          } else {
            setSelectedMonth(currentMonthValue);
          }
          return;
        }
      }
      setMonthMappings([]);
      setSelectedMonth(currentMonthValue);
    } catch {
      setMonthMappings([]);
      setSelectedMonth(currentMonthValue);
    }
  }, [currentTab, currentMonthValue]);

  const saveMonthMappings = useCallback(async (updated: MonthMapping[]) => {
    // Determine target default month label if any entry is explicitly marked default
    let targetDefaultKey = '';
    for (let i = updated.length - 1; i >= 0; i--) {
      if (updated[i].isDefault) {
        targetDefaultKey = cleanMappingLabel(updated[i].label).toLowerCase();
        break;
      }
    }

    // Unique Map by label to prevent duplicate month rows
    const uniqueMap = new Map<string, MonthMapping>();
    updated.forEach((m, idx) => {
      const cleanedLabel = cleanMappingLabel(m.label);
      const key = cleanedLabel.toLowerCase();
      if (key && m.startDate && m.endDate) {
        const isDef = targetDefaultKey ? (key === targetDefaultKey) : Boolean(m.isDefault);
        const bVal = (m.budget !== undefined && m.budget !== null && !isNaN(Number(m.budget)) && Number(m.budget) > 0) ? Number(m.budget) : undefined;
        uniqueMap.set(key, {
          id: String(m.id || `map_${idx}`),
          startDate: normalizeDate(m.startDate),
          endDate: normalizeDate(m.endDate),
          label: cleanedLabel,
          isDefault: isDef,
          defaultMonth: isDef ? 'default' : '',
          budget: bVal
        });
      }
    });

    const cleaned = Array.from(uniqueMap.values());

    setMonthMappings(cleaned);
    try {
      localStorage.setItem(`app_month_mappings_${currentTab}`, JSON.stringify(cleaned));
      const defItem = cleaned.find(x => x.isDefault);
      if (defItem) {
        localStorage.setItem(`app_default_selected_month_${currentTab}`, defItem.label);
      }

      const defMonthLabel = defItem ? defItem.label : '';
      const payload = {
        action: 'savemappings',
        sheetTab: currentTab,
        defaultMonth: defMonthLabel,
        mappings: cleaned,
        replace: true
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        addToOfflineQueue({ action: 'savemappings', sheetTab: currentTab, payload });
        return;
      }

      fetchSheetApi(`?action=setdefaultmonth&sheetTab=${encodeURIComponent(currentTab)}&defaultMonth=${encodeURIComponent(defMonthLabel)}`).catch(() => {});

      try {
        const res = await fetchSheetApi('/api/sheet-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('Mapping sync failed');
      } catch {
        addToOfflineQueue({ action: 'savemappings', sheetTab: currentTab, payload });
      }
    } catch {}
  }, [currentTab]);

  const handleSaveBudget = useCallback(async (
    monthLabel: string, 
    totalBudget: number, 
    categoryBudgets?: Record<string, number>,
    categoryRows?: Array<{ category: string; budget: number; spend: number; remain: number }>,
    removedCategories?: string[]
  ) => {
    const cleanLabel = cleanMappingLabel(monthLabel) || monthLabel;
    const targetKey = cleanLabel.toLowerCase().replace(/[^a-z0-9]/g, '');

    const cleanBudgets = { ...(categoryBudgets || {}) };
    if (removedCategories && removedCategories.length > 0) {
      removedCategories.forEach(r => {
        cleanBudgets[r] = 0;
        const clean = cleanCategoryName(r, 'en') || r;
        cleanBudgets[clean] = 0;
      });
    }

    if (categoryBudgets) {
      try {
        localStorage.setItem(`app_category_budgets_${currentTab}_${cleanLabel}`, JSON.stringify(cleanBudgets));
      } catch {}
      setBudgetVersion(v => v + 1);
    }

    let found = false;
    const updatedMappings = monthMappings.map(m => {
      const rawLabel = cleanMappingLabel(m.label) || m.label;
      const key = rawLabel.toLowerCase().replace(/[^a-z0-9]/g, '');
      const isMatch = key === targetKey || (key.length >= 3 && targetKey.length >= 3 && (key.includes(targetKey) || targetKey.includes(key)));
      if (isMatch) {
        found = true;
        return { ...m, label: rawLabel, budget: totalBudget };
      }
      return m;
    });

    let finalList = updatedMappings;
    if (!found) {
      const monthKey = getMonthKeyFromLabel(cleanLabel) || cleanLabel;
      let startDate = `${monthKey}-01`;
      let endDate = `${monthKey}-31`;
      if (monthKey.includes('-')) {
        const [y, m] = monthKey.split('-').map(Number);
        if (!isNaN(y) && !isNaN(m)) {
          const lastDay = new Date(y, m, 0).getDate();
          startDate = `${y}-${String(m).padStart(2, '0')}-01`;
          endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        }
      }
      finalList = [
        ...updatedMappings,
        {
          id: Date.now().toString(),
          label: cleanLabel,
          startDate,
          endDate,
          isDefault: false,
          budget: totalBudget
        }
      ];
    }

    setMonthMappings(finalList);
    try {
      localStorage.setItem(`app_month_mappings_${currentTab}`, JSON.stringify(finalList));
    } catch {}

    // Multi-Layer Cloud Sync to Google Sheet for Budget:
    const payload = {
      action: 'savebudget',
      sheetTab: currentTab,
      month: cleanLabel,
      budget: totalBudget,
      categoryBudgets: cleanBudgets,
      categoryRows: categoryRows || [],
      mappings: finalList,
      removedCategories: removedCategories || []
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'savebudget', sheetTab: currentTab, payload });
      showToast(lang === 'en' ? 'Offline: Budget queued for Google Sheet refresh' : 'অফলাইন: বাজেট রিফ্রেশ কিউতে রাখা হয়েছে', 'info');
      return;
    }

    try {
      const proxyRes = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!proxyRes.ok) throw new Error('Budget refresh failed');
      showToast(lang === 'en' ? `Budget updated in Google Sheet for ${cleanLabel}` : `${cleanLabel} এর বাজেট গুগল শিটে আপডেট হয়েছে`, 'success');
    } catch (err) {
      console.error('Save budget error:', err);
      addToOfflineQueue({ action: 'savebudget', sheetTab: currentTab, payload });
      showToast(lang === 'en' ? 'Budget saved & queued for Sheet refresh' : 'বাজেট সেভ হয়েছে ও শিট রিফ্রেশ কিউতে আছে', 'info');
    }
  }, [currentTab, monthMappings, showToast, lang]);

  const handleSetDefaultMonth = useCallback((monthLabel: string) => {
    const cleanLabel = cleanMappingLabel(monthLabel) || monthLabel;
    const targetKey = cleanLabel.toLowerCase().replace(/[^a-z0-9]/g, '');

    setSelectedMonth(cleanLabel);
    localStorage.setItem(`app_default_selected_month_${currentTab}`, cleanLabel);

    let found = false;
    const uniqueMap = new Map<string, MonthMapping>();

    monthMappings.forEach(m => {
      const rawLabel = cleanMappingLabel(m.label) || m.label;
      const key = rawLabel.toLowerCase().replace(/[^a-z0-9]/g, '');
      const isMatch = key === targetKey || (key.length >= 3 && targetKey.length >= 3 && (key.includes(targetKey) || targetKey.includes(key)));
      if (isMatch) found = true;
      uniqueMap.set(key, {
        ...m,
        label: rawLabel,
        isDefault: isMatch
      });
    });

    if (!found) {
      const monthKey = getMonthKeyFromLabel(cleanLabel) || cleanLabel;
      let startDate = `${monthKey}-01`;
      let endDate = `${monthKey}-31`;
      if (monthKey.includes('-')) {
        const [y, m] = monthKey.split('-').map(Number);
        if (!isNaN(y) && !isNaN(m)) {
          const lastDay = new Date(y, m, 0).getDate();
          startDate = `${y}-${String(m).padStart(2, '0')}-01`;
          endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        }
      }
      uniqueMap.set(targetKey, {
        id: Date.now().toString(),
        label: cleanLabel,
        startDate,
        endDate,
        isDefault: true
      });
    }

    const updatedList = Array.from(uniqueMap.values());

    // 1. Update React State
    setMonthMappings(updatedList);

    // 2. Synchronous Cloud Push (already pings setdefaultmonth internally)
    saveMonthMappings(updatedList);

    showToast(lang === 'en' ? `'${cleanLabel}' set as default month` : `'${cleanLabel}' ডিফল্ট মাস করা হয়েছে`, 'success');
  }, [currentTab, monthMappings, saveMonthMappings, showToast, lang]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    try {
      const savedMappings = localStorage.getItem(`app_month_mappings_${currentTab}`);
      if (savedMappings) {
        const parsed = JSON.parse(savedMappings);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const defMap = parsed.find((m: any) => (m.isDefault || String(m['default month'] || m.isDefault).toLowerCase() === 'default') && !String(m.label || '').includes('2025'));
          if (defMap && defMap.label) return defMap.label;
        }
      }
      const savedDefMonth = localStorage.getItem(`app_default_selected_month_${currentTab}`);
      if (savedDefMonth && !savedDefMonth.includes('2025')) {
        return savedDefMonth;
      }
    } catch {}

    return currentMonthValue;
  });

  // Default to current month label only if selectedMonth is unset or stale 2025
  useEffect(() => {
    if (!selectedMonth || selectedMonth.includes('2025')) {
      const def = monthMappings.find(m => m.isDefault && !m.label.includes('2025'));
      setSelectedMonth(def?.label || currentMonthValue);
    }
  }, [monthMappings, selectedMonth, currentMonthValue]);

  // ----------------------------------------------------
  // 8. CLOUD SYNC STATE
  // ----------------------------------------------------
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [budgetVersion, setBudgetVersion] = useState<number>(0);
  const [lastSyncDate, setLastSyncDate] = useState<Date>(() => new Date());
  const [lastSyncTime, setLastSyncTime] = useState<string>(() => formatSyncDateTime(new Date(), lang));
  const [upcoming3MonthRemotePlan, setUpcoming3MonthRemotePlan] = useState<Upcoming3MonthPlan | null>(null);
  const [upcoming3MonthVersion, setUpcoming3MonthVersion] = useState<number>(0);
  const [bouGiftRemote, setBouGiftRemote] = useState<BouGiftEntry[]>([]);
  const [bouGiftVersion, setBouGiftVersion] = useState<number>(0);
  const [pocketAuditMap, setPocketAuditMap] = useState<Record<string, PocketAuditMetrics>>(() => {
    try {
      const saved = localStorage.getItem(`app_pocket_audit_map_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });
  const [pocketAuditVersion, setPocketAuditVersion] = useState<number>(0);

  const prevAuditTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevAuditTabRef.current === currentTab) return;
    prevAuditTabRef.current = currentTab;
    setUpcoming3MonthRemotePlan(null);
    setBouGiftRemote([]);
    try {
      const saved = localStorage.getItem(`app_pocket_audit_map_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setPocketAuditMap(parsed);
          return;
        }
      }
    } catch {}
    setPocketAuditMap({});
  }, [currentTab]);

  const handleSavePocketAudit = useCallback(async (month: string, auditMetrics: PocketAuditMetrics) => {
    const cleanMonth = cleanMappingLabel(month) || month || '_default';
    setPocketAuditMap(prev => {
      const next = { ...prev, [cleanMonth]: auditMetrics };
      try {
        localStorage.setItem(`app_pocket_audit_map_${currentTab}`, JSON.stringify(next));
      } catch {}
      return next;
    });

    const payload = {
      action: 'savepocketaudit',
      sheetTab: currentTab,
      month: cleanMonth,
      metrics: auditMetrics
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'savepocketaudit', sheetTab: currentTab, payload });
      return;
    }

    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Pocket audit sync failed');
    } catch {
      addToOfflineQueue({ action: 'savepocketaudit', sheetTab: currentTab, payload });
    }
  }, [currentTab]);

  // ----------------------------------------------------
  // 365 MONEY PLANT PER-USER START DATE (Sheet BS:BT)
  // ----------------------------------------------------
  const currentTabRef = useRef(currentTab);
  currentTabRef.current = currentTab;
  const lastSyncAtMsRef = useRef<number>(0);
  const [moneyPlantStartDate, setMoneyPlantStartDate] = useState<string>(
    () => readSavedMpStartDate(currentTab) || DEFAULT_MP_START_DATE
  );
  const [isMoneyPlantStartDateFixed, setIsMoneyPlantStartDateFixed] = useState<boolean>(
    () => Boolean(readSavedMpStartDate(currentTab))
  );
  const pendingMoneyPlantDateRef = useRef<Map<string, { date: string; updatedAt: number }>>(new Map());
  const [moneyPlantData, setMoneyPlantData] = useState<MoneyPlantDayRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`app_money_plant_data_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const pendingMoneyPlantDataRef = useRef<Map<string, number>>(new Map());

  const saveMoneyPlantDataLocally = useCallback((next: MoneyPlantDayRecord[], tab: string = currentTab) => {
    setMoneyPlantData(next);
    try {
      localStorage.setItem(`app_money_plant_data_${tab}`, JSON.stringify(next));
    } catch {}
  }, [currentTab]);

  const prevMoneyPlantTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevMoneyPlantTabRef.current === currentTab) return;
    prevMoneyPlantTabRef.current = currentTab;
    const saved = readSavedMpStartDate(currentTab);
    setMoneyPlantStartDate(saved || DEFAULT_MP_START_DATE);
    setIsMoneyPlantStartDateFixed(Boolean(saved));
    try {
      const savedData = localStorage.getItem(`app_money_plant_data_${currentTab}`);
      const parsed = savedData ? JSON.parse(savedData) : [];
      setMoneyPlantData(Array.isArray(parsed) ? parsed : []);
    } catch {
      setMoneyPlantData([]);
    }
  }, [currentTab]);

  const handleSaveMoneyPlantStartDate = useCallback(async (newDate: string) => {
    if (isReadOnly) return;
    const trimmed = String(newDate || '').trim();
    if (!trimmed) return;
    const cleanDate = ISO_DATE_RE.test(trimmed) ? trimmed : normalizeDate(trimmed);
    if (!ISO_DATE_RE.test(cleanDate)) return;

    const targetTab = currentTab;
    setMoneyPlantStartDate(cleanDate);
    setIsMoneyPlantStartDateFixed(true);
    pendingMoneyPlantDateRef.current.set(targetTab, { date: cleanDate, updatedAt: Date.now() });
    try {
      localStorage.setItem(`app_money_plant_start_date_${targetTab}`, cleanDate);
    } catch {}

    const payload = {
      action: 'savemoneyplantstartdate',
      sheetTab: targetTab,
      startDate: cleanDate
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'savemoneyplantstartdate', sheetTab: targetTab, payload });
      showToast(
        lang === 'en'
          ? `Start date fixed to ${cleanDate} (offline — queued)`
          : `শুরুর তারিখ ${cleanDate} ফিক্স করা হয়েছে (অফলাইন — কিউতে রাখা হয়েছে)`,
        'info'
      );
      return;
    }

    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const text = await res.text();
      let parsed: any = null;
      try {
        parsed = JSON.parse(text);
      } catch {}
      if (!res.ok || !parsed || parsed.result !== 'success') {
        throw new Error(parsed?.message || parsed?.error || 'Start date save failed');
      }
      const savedDate = typeof parsed.startDate === 'string' && ISO_DATE_RE.test(parsed.startDate.trim())
        ? parsed.startDate.trim()
        : cleanDate;
      pendingMoneyPlantDateRef.current.set(targetTab, { date: savedDate, updatedAt: Date.now() });
      try {
        localStorage.setItem(`app_money_plant_start_date_${targetTab}`, savedDate);
      } catch {}
      if (currentTabRef.current === targetTab) {
        setMoneyPlantStartDate(prev => (prev === savedDate ? prev : savedDate));
        setIsMoneyPlantStartDateFixed(true);
      }
      showToast(
        lang === 'en'
          ? `Start date saved to Sheet: ${savedDate}`
          : `শুরুর তারিখ শিটে সেভ হয়েছে: ${savedDate}`,
        'income'
      );
    } catch {
      addToOfflineQueue({ action: 'savemoneyplantstartdate', sheetTab: targetTab, payload });
      showToast(
        lang === 'en'
          ? `Start date kept locally (${cleanDate}); queued to save to Sheet`
          : `শুরুর তারিখ ডিভাইসে রাখা হয়েছে (${cleanDate}); শিটে সেভ করার জন্য কিউতে আছে`,
        'info'
      );
    }
  }, [isReadOnly, currentTab, lang, showToast]);

  // ----------------------------------------------------
  // BAJAR LIST STATE & GOOGLE SHEET (BI:BM) + TASK SYNC
  // ----------------------------------------------------
  const [bajarItems, setBajarItems] = useState<BajarListItem[]>(() => {
    try {
      const saved = localStorage.getItem(`app_bajar_list_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const prevBajarTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevBajarTabRef.current === currentTab) return;
    prevBajarTabRef.current = currentTab;
    try {
      const saved = localStorage.getItem(`app_bajar_list_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setBajarItems(parsed);
          return;
        }
      }
    } catch {}
    setBajarItems([]);
  }, [currentTab]);

  const [bajarCustomCatalog, setBajarCustomCatalog] = useState<BajarCatalogItem[]>(() => {
    try {
      const saved = localStorage.getItem(`app_bajar_custom_catalog_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const prevBajarCatTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevBajarCatTabRef.current === currentTab) return;
    prevBajarCatTabRef.current = currentTab;
    try {
      const saved = localStorage.getItem(`app_bajar_custom_catalog_${currentTab}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setBajarCustomCatalog(parsed);
          return;
        }
      }
    } catch {}
    setBajarCustomCatalog([]);
  }, [currentTab]);

  const persistBajarCustomCatalogToSheet = useCallback(async (nextCatalog: BajarCatalogItem[]) => {
    try {
      localStorage.setItem(`app_bajar_custom_catalog_${currentTab}`, JSON.stringify(nextCatalog));
    } catch {}

    const payload = {
      action: 'savebajaritems',
      sheetTab: currentTab,
      items: nextCatalog.map(it => ({
        category: it.category,
        product: it.product,
        unit: it.unit
      }))
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'savebajaritems', sheetTab: currentTab, payload });
      return;
    }

    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Bajar catalog sync failed');
      const json = await res.json().catch(() => null);
      if (json?.result === 'unknown_action') {
        showToast(
          t(
            'Update & redeploy Apps Script from Settings to store New Items in Sheet.',
            'নতুন পণ্য শিটে সেভ করতে Settings থেকে Apps Script আপডেট করুন।'
          ),
          'info'
        );
      }
    } catch {
      addToOfflineQueue({ action: 'savebajaritems', sheetTab: currentTab, payload });
    }
  }, [currentTab, showToast, t]);

  const handleChangeBajarCustomCatalog = useCallback((nextCatalog: BajarCatalogItem[]) => {
    setBajarCustomCatalog(nextCatalog);
    void persistBajarCustomCatalogToSheet(nextCatalog);
  }, [persistBajarCustomCatalogToSheet]);

  const persistBajarItemsToSheet = useCallback(async (nextItems: BajarListItem[]) => {
    try {
      localStorage.setItem(`app_bajar_list_${currentTab}`, JSON.stringify(nextItems));
      const boughtMap: Record<string, boolean> = {};
      nextItems.forEach(it => {
        if (it.bought) {
          const sig = `${normalizeDate(it.date) || it.date}|${it.category.toLowerCase()}|${it.product.toLowerCase()}`;
          boughtMap[sig] = true;
        }
      });
      localStorage.setItem(`app_bajar_bought_${currentTab}`, JSON.stringify(boughtMap));
    } catch {}

    const payload = {
      action: 'savebajarlist',
      sheetTab: currentTab,
      items: nextItems.map(it => ({
        date: normalizeDate(it.date) || it.date,
        category: it.category,
        product: it.product,
        quantity: it.quantity,
        amount: parseBajarAmount(it.amount)
      }))
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'savebajarlist', sheetTab: currentTab, payload });
      return;
    }

    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Bajar list sync failed');
    } catch {
      addToOfflineQueue({ action: 'savebajarlist', sheetTab: currentTab, payload });
    }
  }, [currentTab]);

  const handleChangeBajarItems = useCallback((nextItems: BajarListItem[], touchedDates?: string[]) => {
    setBajarItems(nextItems);
    void persistBajarItemsToSheet(nextItems);

    const dateSet = new Set<string>();
    if (touchedDates && touchedDates.length > 0) {
      touchedDates.forEach(d => {
        const n = normalizeDate(d) || d;
        if (n) dateSet.add(n);
      });
    } else {
      bajarItems.forEach(it => dateSet.add(normalizeDate(it.date) || it.date));
      nextItems.forEach(it => dateSet.add(normalizeDate(it.date) || it.date));
    }

    const defaultBazarCat = resolveBajarExpenseCategory(expenseCategories);
    let updatedTasks = [...tasks];
    const tasksToInsert: CostTask[] = [];
    const tasksToUpdate: CostTask[] = [];
    const taskIdsToDelete: string[] = [];

    dateSet.forEach(dateStr => {
      const taskId = getBajarTaskId(dateStr);
      const dayItems = nextItems.filter(it => (normalizeDate(it.date) || it.date) === dateStr);
      const existingIdx = updatedTasks.findIndex(t => t.id === taskId);

      if (dayItems.length === 0) {
        if (existingIdx >= 0) {
          updatedTasks = updatedTasks.filter(t => t.id !== taskId);
          taskIdsToDelete.push(taskId);
        }
        return;
      }

      const totalAmt = dayItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
      const noteText = formatBajarListNote(dateStr, dayItems, totalAmt > 0 ? totalAmt : undefined);

      if (existingIdx >= 0) {
        const existing = updatedTasks[existingIdx];
        const nextTask: CostTask = {
          ...existing,
          title: `Bajar List (${dateStr})`,
          dueDate: dateStr,
          amount: totalAmt,
          category: existing.category || defaultBazarCat,
          notes: noteText,
          status: 'pending'
        };
        updatedTasks[existingIdx] = nextTask;
        tasksToUpdate.push(nextTask);
      } else {
        const newTask: CostTask = {
          id: taskId,
          title: `Bajar List (${dateStr})`,
          dueDate: dateStr,
          dueTime: '09:00',
          amount: totalAmt,
          category: defaultBazarCat,
          priority: 'medium',
          notes: noteText,
          status: 'pending',
          reminderDaysBefore: 0,
          autoNotify: true,
          createdBy: currentUser?.username || currentTab,
          createdAt: formatTaskCreatedAt()
        };
        updatedTasks = [newTask, ...updatedTasks];
        tasksToInsert.push(newTask);
      }
    });

    if (tasksToInsert.length > 0 || tasksToUpdate.length > 0 || taskIdsToDelete.length > 0) {
      saveTasks(updatedTasks);

      tasksToInsert.forEach(tk => {
        const payload = { action: 'insertTask', sheetTab: currentTab, ...tk };
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          addToOfflineQueue({ action: 'insertTask', sheetTab: currentTab, payload });
        } else {
          fetchSheetApi('/api/sheet-proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }).catch(() => addToOfflineQueue({ action: 'insertTask', sheetTab: currentTab, payload }));
        }
      });

      tasksToUpdate.forEach(tk => {
        const payload = { action: 'updateTask', sheetTab: currentTab, ...tk };
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          addToOfflineQueue({ action: 'updateTask', sheetTab: currentTab, payload });
        } else {
          fetchSheetApi('/api/sheet-proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }).catch(() => addToOfflineQueue({ action: 'updateTask', sheetTab: currentTab, payload }));
        }
      });

      taskIdsToDelete.forEach(tid => {
        const payload = { action: 'deleteTask', sheetTab: currentTab, id: tid };
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          addToOfflineQueue({ action: 'deleteTask', sheetTab: currentTab, payload });
        } else {
          fetchSheetApi('/api/sheet-proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }).catch(() => addToOfflineQueue({ action: 'deleteTask', sheetTab: currentTab, payload }));
        }
      });
    }
  }, [bajarItems, currentTab, currentUser?.username, expenseCategories, persistBajarItemsToSheet, saveTasks, tasks]);

  const handleSaveUpcoming3Month = useCallback(async (planPayload: Upcoming3MonthPlan): Promise<boolean> => {
    if (isReadOnly) return false;

    const scopedPlan = isSuperAdmin ? planPayload : sanitizeNonAdminUpcoming3MonthPlan(planPayload);
    const payload = {
      action: 'saveupcoming3month',
      sheetTab: currentTab,
      username: currentUser?.username || currentTab,
      role: currentUser?.role || (isSuperAdmin ? 'super_admin' : 'member'),
      isSimplified: !isSuperAdmin,
      ...scopedPlan
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'saveupcoming3month', sheetTab: currentTab, payload });
      return false;
    }

    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Upcoming 3M sync failed');
      return true;
    } catch {
      addToOfflineQueue({ action: 'saveupcoming3month', sheetTab: currentTab, payload });
      return false;
    }
  }, [currentTab, currentUser?.role, currentUser?.username, isReadOnly, isSuperAdmin]);

  const handleSaveBouGift = useCallback(async (rows: BouGiftEntry[]): Promise<boolean> => {
    if (isReadOnly || !isSuperAdmin) return false;
    const payload = {
      action: 'savebougift',
      sheetTab: currentTab,
      bouGift: rows
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'savebougift', sheetTab: currentTab, payload });
      return false;
    }

    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Bou Gift sync failed');
      return true;
    } catch {
      addToOfflineQueue({ action: 'savebougift', sheetTab: currentTab, payload });
      return false;
    }
  }, [currentTab, isReadOnly, isSuperAdmin]);



  useEffect(() => {
    setLastSyncTime(formatSyncDateTime(lastSyncDate, lang));
  }, [lang, lastSyncDate]);

  const effectiveTransactions = useMemo(() => {
    return mergeTransactionsWithAutoArrears(transactions, monthMappings, isSuperAdmin);
  }, [transactions, monthMappings, isSuperAdmin]);

  const filteredTransactions = useMemo(() => {
    if (globalFilterMode === 'all') return transactions;
    const mapping = findMonthMapping(monthMappings, selectedMonth);
    if (mapping) {
      const rawS = normalizeDate(mapping.startDate);
      const rawE = normalizeDate(mapping.endDate);
      const start = rawS <= rawE ? rawS : rawE;
      const end = rawS <= rawE ? rawE : rawS;
      return effectiveTransactions.filter(tx => {
        const txDate = normalizeDate(tx.date);
        return txDate >= start && txDate <= end;
      });
    }
    const monthKey = getMonthKeyFromLabel(selectedMonth);
    return effectiveTransactions.filter(tx => {
      const txDate = normalizeDate(tx.date);
      return txDate.startsWith(monthKey);
    });
  }, [transactions, effectiveTransactions, globalFilterMode, selectedMonth, monthMappings]);

  // ----------------------------------------------------
  // 9. API & SYNC ACTIONS
  // ----------------------------------------------------
  const transactionsLengthRef = useRef(transactions.length);
  transactionsLengthRef.current = transactions.length;
  const syncSeqRef = useRef(0);
  const activeVisibleSyncSeqRef = useRef(0);
  const isSyncingRef = useRef(false);
  const syncSafetyTimerRef = useRef<number | null>(null);
  const bgRefreshTimerRef = useRef<number | null>(null);

  const clearSyncSafetyTimer = useCallback(() => {
    if (syncSafetyTimerRef.current !== null) {
      window.clearTimeout(syncSafetyTimerRef.current);
      syncSafetyTimerRef.current = null;
    }
  }, []);

  const finishVisibleSync = useCallback((seq?: number) => {
    if (seq !== undefined && activeVisibleSyncSeqRef.current !== seq) return;
    clearSyncSafetyTimer();
    activeVisibleSyncSeqRef.current = 0;
    isSyncingRef.current = false;
    setIsSyncing(false);
  }, [clearSyncSafetyTimer]);

  useEffect(() => {
    return () => {
      if (bgRefreshTimerRef.current !== null) {
        window.clearTimeout(bgRefreshTimerRef.current);
      }
      if (syncSafetyTimerRef.current !== null) {
        window.clearTimeout(syncSafetyTimerRef.current);
      }
    };
  }, []);

  const handleManualSync = useCallback(async (tabToSync = currentTab, isSilent = false, forceFresh = false) => {
    if (!isSilent && isSyncingRef.current) {
      return;
    }
    // Offline fast-path: keep cached data + outbox overlay immediately without waiting for doomed network calls
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLastSyncDate(new Date());
      if (!isSilent) {
        finishVisibleSync();
        showToast(lang === 'en' ? 'Offline mode — showing local cache' : 'অফলাইন মোড — লোকাল ক্যাশ দেখানো হচ্ছে', 'info');
      }
      return;
    }
    const mySeq = ++syncSeqRef.current;
    if (!isSilent) {
      if (bgRefreshTimerRef.current !== null) {
        window.clearTimeout(bgRefreshTimerRef.current);
        bgRefreshTimerRef.current = null;
      }
      activeVisibleSyncSeqRef.current = mySeq;
      isSyncingRef.current = true;
      setIsSyncing(true);
      clearSyncSafetyTimer();
      // Keep the visible spinner bounded so slow Apps Script responses finish silently instead of locking the UI indicator
      syncSafetyTimerRef.current = window.setTimeout(() => {
        finishVisibleSync(mySeq);
      }, 8000);
    }
    try {
      let data: any = null;
      let appsScriptErrorMsg: string | null = null;
      let proxyCacheStatus: string | null = null;
      const freshSuffix = forceFresh ? '&fresh=1' : '';
      try {
        const proxyRes = await fetchSheetApi(`/api/sheet-proxy?action=getDetails&sheetTab=${encodeURIComponent(tabToSync)}${freshSuffix}`, undefined, 12000);
        proxyCacheStatus = proxyRes.headers.get('X-Proxy-Cache');
        const text = await proxyRes.text();
        try {
          const parsed = JSON.parse(text);
          if (parsed?.appsScriptError) {
            appsScriptErrorMsg = String(parsed.appsScriptError);
          }
          if (proxyRes.ok && parsed?.result === 'success') {
            data = parsed;
          }
        } catch {}
      } catch (proxyErr) {
        console.warn('Proxy fetch failed, using direct fetch:', proxyErr);
      }

      if ((!data || data.result !== 'success') && !appsScriptErrorMsg && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const res = await fetchSheetApi(`?action=getDetails&sheetTab=${encodeURIComponent(tabToSync)}${freshSuffix}`, undefined, 10000);
          if (res.ok) {
            const text = await res.text();
            try {
              const parsed = JSON.parse(text);
              if (parsed?.result === 'success') data = parsed;
            } catch {
              const errMatch = text.match(/ReferenceError:[^<\n]+|TypeError:[^<\n]+|Exception:[^<\n]+/);
              if (errMatch) appsScriptErrorMsg = errMatch[0].trim();
            }
          }
        } catch (directErr) {
          console.warn('Direct fetch failed:', directErr);
        }
      }

      if (mySeq !== syncSeqRef.current) {
        return;
      }

      if (data && data.result === 'success') {
        // PHASE 1: Fast critical path (single pass over transactions, apply core state & finish sync immediately)
        let finalTransactions: Transaction[] | null = null;
        const dynamicCatTypeFromTx = new Map<string, 'Income' | 'Expense'>();
        const aggregatedExpFromTx: string[] = [];
        const aggregatedIncFromTx: string[] = [];

        const offlineQueueSnapshot = getOfflineQueue();

        if (Array.isArray(data.transactions)) {
          const seenTxIds = new Set<string>();
          const formatted: Transaction[] = [];
          const nowFallback = Date.now();
          const inFlightDeletes = new Set<string>();
          const tabPrefix = `${tabToSync}::`;

          pendingDeleteMapRef.current.forEach((deletedAt, key) => {
            if (!key.startsWith(tabPrefix)) return;
            const idPart = key.slice(tabPrefix.length);
            if (nowFallback - deletedAt < 60_000) {
              inFlightDeletes.add(idPart);
            } else {
              pendingDeleteMapRef.current.delete(key);
            }
          });

          for (let idx = 0; idx < data.transactions.length; idx++) {
            const t = data.transactions[idx];
            let rawId = String(t.id || `tx_${idx}_${nowFallback}`).trim();
            if (seenTxIds.has(rawId)) {
              rawId = `${rawId}_row${t.rowNumber || t.row || idx}`;
            }
            seenTxIds.add(rawId);
            if (pendingInsertMapRef.current.has(rawId)) {
              pendingInsertMapRef.current.delete(rawId);
            }
            const rawTypeStr = String(t.type || '').toLowerCase();
            const isIncome = rawTypeStr.includes('inc') || rawTypeStr.includes('আয়') || rawTypeStr.includes('আয়');
            const isExp = rawTypeStr.includes('exp') || rawTypeStr.includes('খরচ') || rawTypeStr === 'expense';
            const rawNote = t.note ?? t.Note ?? t.notes ?? t.Notes ?? t.description ?? t.Description ?? t['নোট'] ?? '';
            const rawCat = String(t.category ?? t.Category ?? t['ক্যাটাগরি'] ?? '').trim();
            const cleanVal = Number(String(t.value ?? 0).replace(/,/g, '')) || 0;

            if (rawCat) {
              const catLower = rawCat.toLowerCase();
              if (!dynamicCatTypeFromTx.has(catLower)) {
                if (isIncome) {
                  dynamicCatTypeFromTx.set(catLower, 'Income');
                } else if (isExp) {
                  dynamicCatTypeFromTx.set(catLower, 'Expense');
                }
              }
              if (isExp) {
                aggregatedExpFromTx.push(rawCat);
              } else {
                aggregatedIncFromTx.push(rawCat);
              }
            }

            formatted.push({
              id: rawId,
              rowNumber: t.rowNumber || t.row || t.rowIndex,
              datetime: formatCleanDateTime(t.datetime, 'en') || t.datetime || '',
              type: isIncome ? 'Income' : 'Expense',
              category: rawCat,
              date: normalizeDate(t.date),
              value: Math.abs(cleanVal),
              note: String(rawNote).trim()
            });
          }

          finalTransactions = applyOutboxToTransactions(
            formatted,
            tabToSync,
            offlineQueueSnapshot,
            pendingInsertMapRef.current,
            pendingUpdateMapRef.current,
            inFlightDeletes
          );
          React.startTransition(() => {
            setTransactions(finalTransactions!);
          });
        }

        let cloudTasksToPersist: CostTask[] = [];
        if (Array.isArray(data.tasks)) {
          cloudTasksToPersist = data.tasks.map((t: any, idx: number) => {
            const titleVal = String(
              t.title || t.Title || t.task || t.Task || t.name || t.Name ||
              t['Task Name'] || t['Task Title'] || t.description || t.Details || t['টাস্ক'] || t['নাম'] || ''
            ).trim();

            const dueDateRaw = t.dueDate || t['Due Date'] || t['Target Date'] || t.date || t.Date || t['তারিখ'] || normalizeDate(new Date());
            const dueTimeRaw = t.dueTime || t['Due Time'] || t.time || t.Time || t['সময়'] || '09:00';
            const amountVal = Number(t.amount || t.Amount || t.cost || t.Cost || t.expense || t.Expense || t['পরিমাণ'] || t['খরচ'] || 0);
            const categoryVal = String(t.category || t.Category || t['ক্যাটাগরি'] || 'General');
            const notesVal = String(t.notes || t.Notes || t.note || t.Note || t['নোট'] || '');
            const prioRaw = String(t.priority || t.Priority || t['গুরুত্ব'] || 'medium').toLowerCase();
            const priorityVal = prioRaw.includes('high') ? 'high' : prioRaw.includes('low') ? 'low' : 'medium';
            const statusRaw = String(t.status || t.Status || t.state || t.State || t.action || t['স্ট্যাটাস'] || 'pending').toLowerCase().trim();
            const isCompleted = statusRaw.includes('complete') || statusRaw.includes('paid') || statusRaw.includes('done') || statusRaw.includes('পরিশোধ') || statusRaw.includes('সম্পন্ন');
            const statusVal: 'pending' | 'completed' = isCompleted ? 'completed' : 'pending';

            return {
              id: String(t.id || `task_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`),
              title: titleVal,
              dueDate: normalizeDate(dueDateRaw),
              dueTime: normalizeTime(dueTimeRaw),
              amount: amountVal,
              category: categoryVal,
              priority: priorityVal as any,
              notes: notesVal,
              status: statusVal,
              reminderDaysBefore: Number(t.reminderDaysBefore || t['Reminder Days'] || 1),
              autoNotify: t.autoNotify === false || String(t.autoNotify).toLowerCase() === 'false' || String(t.autoNotify).toLowerCase() === 'no' ? false : true,
              createdBy: String(t.createdBy || t['Created By'] || tabToSync),
              createdAt: formatTaskCreatedAt(String(t.createdAt || t['Created At'] || ''))
            };
          }).filter((t: CostTask) => Boolean(t.title));

          cloudTasksToPersist = applyOutboxToTasks(cloudTasksToPersist, tabToSync, offlineQueueSnapshot);
          React.startTransition(() => {
            setTasks(cloudTasksToPersist);
          });
        } else {
          cloudTasksToPersist = applyOutboxToTasks([], tabToSync, offlineQueueSnapshot);
          React.startTransition(() => {
            setTasks(cloudTasksToPersist);
          });
        }

        const rawMappings = data.monthMappings || data.mappings;
        let normalizedMappings: MonthMapping[] = [];
        let defaultMonthLabelToPersist: string | null = null;
        if (Array.isArray(rawMappings)) {
          const mapDeduplicated = new Map<string, MonthMapping>();
          rawMappings.forEach((m: any, idx: number) => {
            const rawLabel = m.label || m.MappingMonth || m['Mapping Month'] || '';
            const cleanedLabel = cleanMappingLabel(rawLabel) || `Custom-${idx + 1}`;
            const key = cleanedLabel.toLowerCase();
            const sDate = normalizeDate(m.startDate || m.StartDate || m['Start Date']);
            const eDate = normalizeDate(m.endDate || m.EndDate || m['End Date']);
            
            if (key && sDate && eDate) {
              const defaultVal = m.isDefault ?? m.IsDefault ?? m['Is Default'] ?? m['is_default'] ?? m['default month'] ?? m['Default Month'] ?? m['default_month'] ?? m['default'] ?? m['Default'];
              const rawIsDefault = Boolean(
                defaultVal === true ||
                String(defaultVal).toLowerCase() === 'true' ||
                String(defaultVal).toLowerCase() === 'yes' ||
                String(defaultVal).toLowerCase() === 'default'
              );

              const existing = mapDeduplicated.get(key);
              const is2025 = cleanedLabel.includes('2025');
              const finalDef = is2025 ? false : (rawIsDefault || Boolean(existing && existing.isDefault));
              const rawBudget = (m.budget !== undefined && m.budget !== null && m.budget !== '') ? (Number(m.budget) || undefined) : undefined;

              mapDeduplicated.set(key, {
                id: String(m.id || `map_${idx}_${Date.now()}`),
                startDate: sDate,
                endDate: eDate,
                label: cleanedLabel,
                isDefault: finalDef,
                budget: rawBudget
              });
            }
          });

          normalizedMappings = Array.from(mapDeduplicated.values());
          React.startTransition(() => {
            setMonthMappings(normalizedMappings);
          });

          // Auto-sync default month if designated in sheet
          const defMap = normalizedMappings.find(x => x.isDefault && !x.label.includes('2025'));
          if (defMap) {
            React.startTransition(() => {
              setSelectedMonth(defMap.label);
            });
            defaultMonthLabelToPersist = defMap.label;
          } else if (data.defaultMonth || data.default_month) {
            const sheetDefMonth = cleanMappingLabel(data.defaultMonth || data.default_month);
            if (sheetDefMonth && !sheetDefMonth.includes('2025')) {
              React.startTransition(() => {
                setSelectedMonth(sheetDefMonth);
              });
              defaultMonthLabelToPersist = sheetDefMonth;
            }
          }
        } else {
          React.startTransition(() => {
            setMonthMappings([]);
          });
        }

        // Apply Money Plant Start Date immediately in Phase 1 so BS:BT stays authoritative on refresh
        if (typeof data.moneyPlantStartDate === 'string' && data.moneyPlantStartDate.trim().length > 0) {
          const rawRemoteMp = data.moneyPlantStartDate.trim();
          const remoteMpDate = ISO_DATE_RE.test(rawRemoteMp) ? rawRemoteMp : normalizeDate(rawRemoteMp);
          if (ISO_DATE_RE.test(remoteMpDate)) {
            const hasQueuedMpSave = getOfflineQueue().some(
              q => q.action === 'savemoneyplantstartdate' && q.sheetTab === tabToSync
            );
            const pendingLocalMp = pendingMoneyPlantDateRef.current.get(tabToSync);
            const isPendingMatch = pendingLocalMp && pendingLocalMp.date === remoteMpDate;
            const isPendingFresh = pendingLocalMp && !isPendingMatch && (Date.now() - pendingLocalMp.updatedAt < 60_000);
            if (isPendingMatch) {
              pendingMoneyPlantDateRef.current.delete(tabToSync);
            }
            if (!hasQueuedMpSave && !isPendingFresh) {
              if (pendingLocalMp && !isPendingMatch) pendingMoneyPlantDateRef.current.delete(tabToSync);
              const mpDateKey = `app_money_plant_start_date_${tabToSync}`;
              try {
                if (localStorage.getItem(mpDateKey) !== remoteMpDate) {
                  localStorage.setItem(mpDateKey, remoteMpDate);
                }
              } catch {}
              if (currentTabRef.current === tabToSync) {
                setMoneyPlantStartDate(prev => (prev === remoteMpDate ? prev : remoteMpDate));
                setIsMoneyPlantStartDateFixed(true);
              }
            }
          }
        }

        // Stop refresh indicator immediately so UI feels snappy (<5s)
        lastSyncAtMsRef.current = Date.now();
        setLastSyncDate(new Date());
        if (!isSilent) {
          finishVisibleSync(mySeq);
          showToast(lang === 'en' ? 'Refreshed successfully!' : 'সফলভাবে রিফ্রেশ হয়েছে!', 'success');
        }

        // PHASE 2: Defer secondary calculations, category processing, budgets/plans, localStorage writes & user sync
        const syncedTxCount = Array.isArray(data.transactions) ? data.transactions.length : transactionsLengthRef.current;
        const activeUser = currentUserRef.current;
        const txToPersist = finalTransactions;

        window.setTimeout(() => {
          if (mySeq !== syncSeqRef.current) return;

          // Persist core datasets asynchronously off the sync critical path
          if (txToPersist) {
            try {
              localStorage.setItem(`app_transactions_${tabToSync}`, JSON.stringify(txToPersist));
            } catch {}
            const targetLower = tabToSync.toLowerCase();
            setUsers(prevUsers => {
              let changed = false;
              const next = prevUsers.map(u => {
                const uTab = (u.sheetTab || u.username || '').toLowerCase();
                if (uTab === targetLower && u.recordCount !== txToPersist.length) {
                  changed = true;
                  return { ...u, recordCount: txToPersist.length };
                }
                return u;
              });
              return changed ? next : prevUsers;
            });
          }

          try {
            localStorage.setItem(`app_tasks_${tabToSync}`, JSON.stringify(cloudTasksToPersist));
          } catch {}
          try {
            localStorage.setItem(`app_month_mappings_${tabToSync}`, JSON.stringify(normalizedMappings));
          } catch {}
          if (defaultMonthLabelToPersist) {
            try {
              localStorage.setItem(`app_default_selected_month_${tabToSync}`, defaultMonthLabelToPersist);
            } catch {}
          }

          React.startTransition(() => {
            const latestQueueSnapshot = getOfflineQueue();
            const hasQueuedBudgets = hasQueuedActionForTab(tabToSync, ['savebudget', 'setbudget'], latestQueueSnapshot);
            if (!hasQueuedBudgets && data.categoryBudgets && typeof data.categoryBudgets === 'object') {
              try {
                const prefix = `app_category_budgets_${tabToSync}_`;
                Object.keys(localStorage).forEach(k => {
                  if (k.startsWith(prefix)) localStorage.removeItem(k);
                });
              } catch {}
              Object.keys(data.categoryBudgets).forEach(mKey => {
                try {
                  localStorage.setItem(`app_category_budgets_${tabToSync}_${mKey}`, JSON.stringify(data.categoryBudgets[mKey]));
                  const cleanKey = cleanMappingLabel(mKey);
                  if (cleanKey && cleanKey !== mKey) {
                    localStorage.setItem(`app_category_budgets_${tabToSync}_${cleanKey}`, JSON.stringify(data.categoryBudgets[mKey]));
                  }
                } catch {}
              });
              setBudgetVersion(v => v + 1);
            }

            const hasQueuedUpcoming3m = hasQueuedActionForTab(tabToSync, ['saveupcoming3month'], latestQueueSnapshot);
            if (!hasQueuedUpcoming3m && data.upcoming3Month && typeof data.upcoming3Month === 'object' && Array.isArray(data.upcoming3Month.categories)) {
              const hydratedPlan = isSuperAdmin
                ? (data.upcoming3Month as Upcoming3MonthPlan)
                : sanitizeNonAdminUpcoming3MonthPlan(data.upcoming3Month as Upcoming3MonthPlan);
              if (!isReadOnly) {
                try {
                  localStorage.setItem(`app_upcoming_3m_plan_v2_${tabToSync}`, JSON.stringify(hydratedPlan));
                } catch {}
              }
              setUpcoming3MonthRemotePlan(hydratedPlan);
              setUpcoming3MonthVersion(v => v + 1);
            } else if (!hasQueuedUpcoming3m && data.upcoming3Month === null) {
              if (!isReadOnly) {
                try {
                  localStorage.removeItem(`app_upcoming_3m_plan_v2_${tabToSync}`);
                } catch {}
              }
              setUpcoming3MonthRemotePlan(null);
              setUpcoming3MonthVersion(v => v + 1);
            }

            const hasQueuedBouGift = hasQueuedActionForTab(tabToSync, ['savebougift'], latestQueueSnapshot);
            if (!hasQueuedBouGift && isSuperAdmin && Array.isArray(data.bouGift)) {
              try {
                localStorage.setItem(`app_bou_gift_v1_${tabToSync}`, JSON.stringify(data.bouGift));
              } catch {}
              setBouGiftRemote(data.bouGift as BouGiftEntry[]);
              setBouGiftVersion(v => v + 1);
            } else if (!isSuperAdmin) {
              setBouGiftRemote([]);
            }

            const hasQueuedPocketAudit = hasQueuedActionForTab(tabToSync, ['savepocketaudit'], latestQueueSnapshot);
            if (!hasQueuedPocketAudit && data.pocketAudit && typeof data.pocketAudit === 'object') {
              try {
                localStorage.setItem(`app_pocket_audit_map_${tabToSync}`, JSON.stringify(data.pocketAudit));
              } catch {}
              setPocketAuditMap(data.pocketAudit as Record<string, PocketAuditMetrics>);
              setPocketAuditVersion(v => v + 1);
            }

            if (Array.isArray(data.moneyPlantData)) {
              const nowMs = Date.now();
              const hasQueuedMpData = hasQueuedActionForTab(
                tabToSync,
                ['savemoneyplantday', 'deletemoneyplantday', 'savemoneyplantdata'],
                latestQueueSnapshot
              );
              const pendingDataAt = pendingMoneyPlantDataRef.current.get(tabToSync) || 0;
              const isDataPendingFresh = pendingDataAt > 0 && (nowMs - pendingDataAt < 60_000);
              if (!hasQueuedMpData && !isDataPendingFresh) {
                if (pendingDataAt > 0) pendingMoneyPlantDataRef.current.delete(tabToSync);
                const normalizedMpData: MoneyPlantDayRecord[] = [];
                for (let i = 0; i < data.moneyPlantData.length; i++) {
                  const row = data.moneyPlantData[i];
                  if (!row) continue;
                  const dayNum = parseInt(String(row.day ?? row.Day ?? 0), 10);
                  if (dayNum < 1 || dayNum > 365) continue;
                  const rawDate = String(row.date ?? row.Date ?? '').trim();
                  if (!rawDate) continue;
                  const cleanD = ISO_DATE_RE.test(rawDate) ? rawDate : normalizeDate(rawDate);
                  if (!ISO_DATE_RE.test(cleanD)) continue;
                  const amt = Math.abs(Number(String(row.amount ?? row.Amount ?? dayNum).replace(/,/g, ''))) || dayNum;
                  const status = String(row.status ?? row.Status ?? 'Paid').trim() || 'Paid';
                  const txId = String(row.txId ?? row.TxID ?? '').trim();
                  normalizedMpData.push({ day: dayNum, date: cleanD, amount: amt, status, txId });
                }
                const serialized = JSON.stringify(normalizedMpData);
                const mpDataKey = `app_money_plant_data_${tabToSync}`;
                let changed = true;
                try {
                  if (localStorage.getItem(mpDataKey) === serialized) {
                    changed = false;
                  } else {
                    localStorage.setItem(mpDataKey, serialized);
                  }
                } catch {}
                if (changed && currentTabRef.current === tabToSync) {
                  setMoneyPlantData(normalizedMpData);
                }
              }
            }

            const hasQueuedBajarList = hasQueuedActionForTab(tabToSync, ['savebajarlist'], latestQueueSnapshot);
            if (!hasQueuedBajarList && Array.isArray(data.bajarList)) {
              let savedBoughtMap: Record<string, boolean> = {};
              try {
                const rawBought = localStorage.getItem(`app_bajar_bought_${tabToSync}`);
                if (rawBought) savedBoughtMap = JSON.parse(rawBought) || {};
              } catch {}

              const normalizedBajar: BajarListItem[] = data.bajarList
                .filter((row: any) => row && String(row.product || row.Products || '').trim() && String(row.date || row.Date || '').trim().toLowerCase() !== 'total')
                .map((row: any, idx: number) => {
                  const normD = normalizeDate(String(row.date || row.Date || ''));
                  const cat = String(row.category || row.Category || 'Grocery').trim();
                  const prod = String(row.product || row.Products || '').trim();
                  const sig = `${normD}|${cat.toLowerCase()}|${prod.toLowerCase()}`;
                  return {
                    id: String(row.id || `bajar_sheet_${idx}_${Date.now()}`),
                    date: normD,
                    category: cat,
                    product: prod,
                    quantity: String(row.quantity || row.Quantity || '').trim(),
                    amount: parseBajarAmount(row.amount ?? row.Amount ?? 0),
                    bought: Boolean(row.bought || savedBoughtMap[sig])
                  };
                })
                .filter((it: BajarListItem) => Boolean(it.date && it.product));
              try {
                localStorage.setItem(`app_bajar_list_${tabToSync}`, JSON.stringify(normalizedBajar));
              } catch {}
              setBajarItems(normalizedBajar);
            }

            const hasQueuedBajarCatalog = hasQueuedActionForTab(tabToSync, ['savebajaritems'], latestQueueSnapshot);
            if (!hasQueuedBajarCatalog && Array.isArray(data.bajarCatalog)) {
              const normalizedCatalog: BajarCatalogItem[] = data.bajarCatalog
                .filter((row: any) => row && String(row.product || row.Product || '').trim())
                .map((row: any, idx: number) => ({
                  id: String(row.id || `custom_sheet_${idx}_${Date.now()}`),
                  category: String(row.category || row.Category || 'Grocery').trim(),
                  product: String(row.product || row.Product || '').trim(),
                  unit: String(row.unit || row.Unit || 'pcs').trim(),
                  isCustom: true
                }));
              try {
                localStorage.setItem(`app_bajar_custom_catalog_${tabToSync}`, JSON.stringify(normalizedCatalog));
              } catch {}
              setBajarCustomCatalog(normalizedCatalog);
            }

            // Load categories from Google Sheet; non-super-admin accounts fall back to default categories if sheet range is empty
            const isSuperTab = tabToSync.trim().toLowerCase() === 'abujar287' || activeUser?.role === 'super_admin';
            const isTabReadOnly = Boolean(activeUser?.isReadOnly || activeUser?.role === 'super_admin_2');

            const aggregatedExpFromSheet: string[] = [];
            const aggregatedIncFromSheet: string[] = [];

            if (Array.isArray(data.categories) && data.categories.length > 0) {
              data.categories.forEach((c: any) => {
                if (typeof c === 'string' && c.trim()) {
                  const str = c.trim();
                  const lower = str.toLowerCase();
                  const txType = dynamicCatTypeFromTx.get(lower);
                  if (txType === 'Income' || lower.includes('income') || lower.includes('আয়')) {
                    aggregatedIncFromSheet.push(str);
                  } else {
                    aggregatedExpFromSheet.push(str);
                  }
                } else if (typeof c === 'object' && c !== null) {
                  const catName = String(c.category || c.Category || c.name || c.Name || c.cName || '').trim();
                  const rawType = String(c.type || c.Type || c.cType || '').toLowerCase().trim();

                  if (catName) {
                    if (rawType.includes('inc') || rawType.includes('আয়') || rawType === 'income') {
                      aggregatedIncFromSheet.push(catName);
                    } else if (rawType.includes('exp') || rawType.includes('খরচ') || rawType === 'expense') {
                      aggregatedExpFromSheet.push(catName);
                    } else {
                      const txType = dynamicCatTypeFromTx.get(catName.toLowerCase());
                      if (txType === 'Income') {
                        aggregatedIncFromSheet.push(catName);
                      } else {
                        aggregatedExpFromSheet.push(catName);
                      }
                    }
                  }
                }
              });
            }

            let aggregatedExp: string[];
            let aggregatedInc: string[];
            let needExpDefaults = false;
            let needIncDefaults = false;

            if (isSuperTab) {
              if (aggregatedExpFromSheet.length === 0 && aggregatedIncFromSheet.length === 0) {
                aggregatedExp = aggregatedExpFromTx;
                aggregatedInc = aggregatedIncFromTx;
              } else {
                aggregatedExp = aggregatedExpFromSheet;
                aggregatedInc = aggregatedIncFromSheet;
              }
            } else {
              needExpDefaults = aggregatedExpFromSheet.length === 0;
              needIncDefaults = aggregatedIncFromSheet.length === 0;
              aggregatedExp = needExpDefaults
                ? [...DEFAULT_EXPENSE_CATEGORIES, ...aggregatedExpFromTx]
                : aggregatedExpFromSheet;
              aggregatedInc = needIncDefaults
                ? [...DEFAULT_INCOME_CATEGORIES, ...aggregatedIncFromTx]
                : aggregatedIncFromSheet;
            }

            const finalExpList = applySavedCategoryOrder(
              deduplicateCategories(aggregatedExp),
              tabToSync,
              'Expense'
            );

            const finalIncList = applySavedCategoryOrder(
              deduplicateCategories(aggregatedInc),
              tabToSync,
              'Income'
            );

            setExpenseCategories(finalExpList);
            try {
              localStorage.setItem(`app_expense_categories_${tabToSync}`, JSON.stringify(finalExpList));
            } catch {}

            setIncomeCategories(finalIncList);
            try {
              localStorage.setItem(`app_income_categories_${tabToSync}`, JSON.stringify(finalIncList));
            } catch {}

            if ((needExpDefaults || needIncDefaults) && !isSuperTab && !isTabReadOnly) {
              const catsToSeed = [
                ...(needIncDefaults ? finalIncList.map(category => ({ type: 'Income', category })) : []),
                ...(needExpDefaults ? finalExpList.map(category => ({ type: 'Expense', category })) : [])
              ];
              if (catsToSeed.length > 0) {
                const seedPayload = {
                  action: 'savecategories',
                  sheetTab: tabToSync,
                  categories: catsToSeed,
                  replace: false
                };
                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                  addToOfflineQueue({ action: 'savecategories', sheetTab: tabToSync, payload: seedPayload });
                } else {
                  fetchSheetApi('/api/sheet-proxy', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(seedPayload)
                  })
                    .then(res => {
                      if (!res.ok) throw new Error('Default categories sync failed');
                    })
                    .catch(() => {
                      addToOfflineQueue({ action: 'savecategories', sheetTab: tabToSync, payload: seedPayload });
                    });
                }
              }
            }
          });

          const applySyncedUsers = (rawUsersList: any[]) => {
            const prevSnapshot = usersRef.current;
            const pendingDeleteUsernames = getDeletedUsernamesSet();
            const mappedUsers = rawUsersList
              .map((rawU: any) =>
                mapUserFromSheet(rawU, prevSnapshot, tabToSync, syncedTxCount)
              )
              .filter((u: AppUser) => !pendingDeleteUsernames.has(u.username.trim().toLowerCase()));
            if (!mappedUsers.some((u: AppUser) => u.username.toLowerCase() === 'abujar287')) {
              const superAdminRecordCount = typeof syncedTxCount === 'number' && tabToSync === 'abujar287' ? syncedTxCount : (DEFAULT_SUPERADMIN_USER.recordCount || 0);
              mappedUsers.unshift({ ...DEFAULT_SUPERADMIN_USER, recordCount: superAdminRecordCount });
            }
            setUsers(mappedUsers);
            try {
              localStorage.setItem('app_registered_users_v2', JSON.stringify(mappedUsers));
            } catch {}

            if (mappedUsers.length > 0) {
              window.setTimeout(() => {
                refreshMissingUserRecordCounts(mappedUsers, tabToSync, syncedTxCount, false);
              }, 3000);
            }

            if (activeUser && activeUser.username) {
              const myLower = activeUser.username.toLowerCase();
              const updatedMe = mappedUsers.find((u: AppUser) =>
                u.username && u.username.toLowerCase() === myLower
              );
              if (updatedMe) {
                setCurrentUser(updatedMe);
                localStorage.setItem('active_user_v2', JSON.stringify(updatedMe));
                if (
                  updatedMe.assignedTheme &&
                  updatedMe.assignedTheme !== activeUser.assignedTheme &&
                  isValidAppThemeId(updatedMe.assignedTheme)
                ) {
                  applyAppTheme(updatedMe.assignedTheme);
                }
              }
            }
          };

          if (Array.isArray(data.users) && data.users.length > 0) {
            applySyncedUsers(data.users);
          } else {
            fetchSheetApi('/api/sheet-proxy?action=getusers&fast=1', undefined, 8000)
              .then(async uRes => {
                if (!uRes.ok) return;
                const uText = await uRes.text();
                let uData: any = null;
                try { uData = JSON.parse(uText); } catch {}
                if (uData && Array.isArray(uData.users) && uData.users.length > 0) {
                  applySyncedUsers(uData.users);
                }
              })
              .catch(() => {});
          }
        }, 0);

        // If server served stale SWR cache, silently pull fresh data shortly after its background refresh
        if (proxyCacheStatus === 'STALE') {
          bgRefreshTimerRef.current = window.setTimeout(() => {
            bgRefreshTimerRef.current = null;
            if (mySeq === syncSeqRef.current) {
              handleManualSyncRef.current(tabToSync, true, false);
            }
          }, 3500);
        }
      } else if (appsScriptErrorMsg) {
        if (!isSilent) {
          showToast(
            lang === 'en'
              ? `Google Sheet Apps Script error (${appsScriptErrorMsg}). Redeploy Apps Script from Settings.`
              : `গুগল শিট স্ক্রিপ্ট এরর (${appsScriptErrorMsg})। Settings থেকে Apps Script আপডেট করুন।`,
            'error'
          );
        }
      } else {
        setLastSyncDate(new Date());
        if (!isSilent) {
          showToast(lang === 'en' ? 'Refreshed with local device cache' : 'ডিভাইস ডাটা দিয়ে রিফ্রেশ সম্পন্ন', 'info');
        }
      }
    } catch (err) {
      console.error('Refresh Error:', err);
      if (!isSilent) {
        showToast(lang === 'en' ? 'Refresh failed' : 'রিফ্রেশ করা সম্ভব হয়নি', 'error');
      }
    } finally {
      if (!isSilent) {
        finishVisibleSync(mySeq);
      }
    }
  }, [clearSyncSafetyTimer, currentTab, finishVisibleSync, lang, mapUserFromSheet, refreshMissingUserRecordCounts, showToast]);

  const handleManualSyncRef = useRef(handleManualSync);
  useEffect(() => {
    handleManualSyncRef.current = handleManualSync;
  }, [handleManualSync]);

  // Initial refresh on mount or auth / tab switch:
  // Show cached data immediately with zero blocking spinner; use SWR cache on launch for fast ~1s sync.
  useEffect(() => {
    if (!isAuthenticated) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const hasCachedData = transactionsLengthRef.current > 0;
    handleManualSyncRef.current(currentTab, hasCachedData, false);
  }, [isAuthenticated, currentTab]);

  // Auto-refresh silently when opening Money Plant tab so BS:BT Start Date stays in sync with Sheet
  useEffect(() => {
    if (!isAuthenticated || activeTab !== 'money_plant_365') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (Date.now() - lastSyncAtMsRef.current > 15_000) {
      handleManualSyncRef.current(currentTab, true, true);
    }
  }, [isAuthenticated, activeTab, currentTab]);

  // Universal Silent Pull-Down-To-Sync & Horizontal Swipe Between Footer Tabs
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const pullStartYRef = useRef<number | null>(null);
  const pullStartXRef = useRef<number | null>(null);
  const isPullActiveRef = useRef<boolean>(false);
  const pullDistanceRef = useRef<number>(0);

  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const swipeAxisRef = useRef<'x' | 'y' | null>(null);
  const swipeBlockedRef = useRef<boolean>(false);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const syncMainHeight = () => {
      if (el.clientHeight > 0) {
        el.style.setProperty('--main-h', `${el.clientHeight}px`);
      }
    };
    syncMainHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncMainHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncMainHeight);
    return () => window.removeEventListener('resize', syncMainHeight);
  }, [isAuthenticated]);

  const handleMainTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const el = mainScrollRef.current;

    if ((window as any).__isCategoryDragging) {
      swipeBlockedRef.current = true;
      pullStartYRef.current = null;
      isPullActiveRef.current = false;
      return;
    }

    // Horizontal swipe tracking (works at any scroll offset)
    swipeStartXRef.current = touch.clientX;
    swipeStartYRef.current = touch.clientY;
    swipeAxisRef.current = null;

    let blocked = false;
    let pullBlocked = false;
    let node = e.target as HTMLElement | null;
    while (node && node !== el) {
      const tag = node.tagName;
      if (node.hasAttribute('data-no-pull-sync')) {
        pullBlocked = true;
      }
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        node.hasAttribute('data-no-tab-swipe')
      ) {
        blocked = true;
        break;
      }
      if (node.scrollWidth > node.clientWidth + 16) {
        const overflowX = window.getComputedStyle(node).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') {
          blocked = true;
          break;
        }
      }
      node = node.parentElement;
    }
    swipeBlockedRef.current = blocked;

    // Pull-to-sync tracking (only when scrolled to top and not touching drag-reorder elements)
    if (isSyncingRef.current || pullBlocked) {
      pullStartYRef.current = null;
      isPullActiveRef.current = false;
      pullDistanceRef.current = 0;
      return;
    }
    if (el && el.scrollTop > 2) return;
    pullStartYRef.current = touch.clientY;
    pullStartXRef.current = touch.clientX;
    isPullActiveRef.current = false;
    pullDistanceRef.current = 0;
  }, []);

  const handleMainTouchMove = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];

    if ((window as any).__isCategoryDragging) {
      pullStartYRef.current = null;
      swipeStartXRef.current = null;
      swipeStartYRef.current = null;
      isPullActiveRef.current = false;
      pullDistanceRef.current = 0;
      return;
    }

    // Axis lock for horizontal tab swipe
    if (swipeStartXRef.current !== null && swipeStartYRef.current !== null && swipeAxisRef.current === null) {
      const sdx = touch.clientX - swipeStartXRef.current;
      const sdy = touch.clientY - swipeStartYRef.current;
      if (Math.abs(sdx) > 10 || Math.abs(sdy) > 10) {
        swipeAxisRef.current = Math.abs(sdx) > Math.abs(sdy) * 1.05 ? 'x' : 'y';
      }
    }

    if (swipeAxisRef.current === 'x') {
      pullStartYRef.current = null;
      isPullActiveRef.current = false;
      pullDistanceRef.current = 0;
      return;
    }

    if (pullStartYRef.current === null || isSyncingRef.current) return;
    const el = mainScrollRef.current;
    if (el && el.scrollTop > 2) {
      pullStartYRef.current = null;
      isPullActiveRef.current = false;
      pullDistanceRef.current = 0;
      return;
    }

    const dy = touch.clientY - pullStartYRef.current;
    const dx = Math.abs(touch.clientX - (pullStartXRef.current ?? touch.clientX));

    if (!isPullActiveRef.current) {
      if (dy <= 10 || dx > dy) {
        if (dy < -4) pullStartYRef.current = null;
        return;
      }
      isPullActiveRef.current = true;
    }

    if (dy <= 0) {
      pullDistanceRef.current = 0;
      return;
    }

    pullDistanceRef.current = Math.min(72, Math.round(dy * 0.42));
  }, []);

  const handleMainTouchEnd = useCallback((e: React.TouchEvent<HTMLElement>) => {
    const isCatDragging = Boolean((window as any).__isCategoryDragging);
    const isCancelled = e.type === 'touchcancel';
    const startX = swipeStartXRef.current;
    const axis = swipeAxisRef.current;
    const blocked = swipeBlockedRef.current || isCatDragging;

    swipeStartXRef.current = null;
    swipeStartYRef.current = null;
    swipeAxisRef.current = null;
    swipeBlockedRef.current = false;

    if (!isCancelled && !blocked && axis === 'x' && startX !== null && e.changedTouches.length > 0) {
      const dx = e.changedTouches[0].clientX - startX;
      if (typeof window !== 'undefined' && startX >= window.innerWidth - 38 && dx <= -40 && !modalStateRef.current.isMenuOpen) {
        setIsMenuOpen(true);
      } else if (Math.abs(dx) >= 40) {
        const footerTabs: AppTab[] = (
          ['summary', 'details', 'entry', 'upcoming_cost', 'pocket_audit'] as AppTab[]
        ).filter(id => {
          if (id === 'entry') {
            return allowedTabs.includes('entry') && !currentUser?.isReadOnly && currentUser?.role !== 'super_admin_2';
          }
          return allowedTabs.includes(id);
        });
        const curIdx = footerTabs.indexOf(activeTab);
        if (curIdx !== -1 && footerTabs.length > 1) {
          const isNext = dx < 0;
          const nextIdx = isNext
            ? (curIdx + 1) % footerTabs.length
            : (curIdx - 1 + footerTabs.length) % footerTabs.length;
          handleSelectFooterTab(footerTabs[nextIdx], isNext ? 1 : -1);
        }
      }
    }

    const shouldSync = !isCancelled && !isCatDragging && isPullActiveRef.current && pullDistanceRef.current >= 46 && !isSyncingRef.current;
    pullStartYRef.current = null;
    pullStartXRef.current = null;
    isPullActiveRef.current = false;
    pullDistanceRef.current = 0;

    if (shouldSync) {
      handleManualSync(currentTab, false, true);
    }
  }, [activeTab, allowedTabs, currentTab, currentUser?.isReadOnly, currentUser?.role, handleManualSync, handleSelectFooterTab]);

  // Event-driven offline outbox flush & auto-refresh (no perpetual polling when queue is empty)
  useEffect(() => {
    let retryTimer: number | null = null;

    const clearRetryTimer = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const scheduleRetryIfNeeded = () => {
      clearRetryTimer();
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (getOfflineQueueCount() > 0) {
        retryTimer = window.setTimeout(() => {
          void triggerQueueSync(false, false);
        }, 6_000);
      }
    };

    const triggerQueueSync = async (allowFreshRefresh = false, ignoreBackoff = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      if (getOfflineQueueCount() > 0) {
        const count = await processOfflineQueue((syncedCount) => {
          showToast(
            lang === 'en'
              ? `${syncedCount} offline item(s) synced to Sheet!`
              : `${syncedCount}টি অফলাইন ডাটা শিটে সিঙ্ক হয়েছে!`,
            'success'
          );
        }, { ignoreBackoff });
        if (count > 0 && isAuthenticated) {
          handleManualSyncRef.current(currentTab, true, true);
        }
      }

      if (getOfflineQueueCount() > 0) {
        scheduleRetryIfNeeded();
      } else if (allowFreshRefresh && isAuthenticated && Date.now() - lastSyncAtMsRef.current > 20_000) {
        handleManualSyncRef.current(currentTab, true, true);
      }
    };

    const handleOnline = () => void triggerQueueSync(true, true);
    const handleFocus = () => void triggerQueueSync(true, false);
    const handleVisChange = () => {
      if (document.visibilityState === 'visible') void triggerQueueSync(true, false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisChange);

    const unsubscribeQueue = subscribeOfflineQueue((count) => {
      if (count > 0 && navigator.onLine) {
        scheduleRetryIfNeeded();
      } else if (count === 0) {
        clearRetryTimer();
      }
    });

    if (navigator.onLine && getOfflineQueueCount() > 0) {
      void triggerQueueSync(false, false);
    }

    return () => {
      clearRetryTimer();
      unsubscribeQueue();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisChange);
    };
  }, [isAuthenticated, currentTab, lang, showToast]);

  const handleSaveTransaction = async (
    overrideVal?: number,
    options?: { savingsLoanAction?: 'take' | 'repay'; savingsLoanAmount?: number }
  ) => {
    if (isReadOnly) return;
    const val = typeof overrideVal === 'number' ? overrideVal : Math.abs(evaluateExpression(calcDisplay));
    if (isNaN(val) || val <= 0) return;

    const rawNote = entryNote.trim();
    let finalNote = rawNote;
    let savingsLoanToast: string | null = null;
    if (options?.savingsLoanAction === 'take' && entryType === 'Income') {
      finalNote = rawNote ? `Savings Loan - ${rawNote}` : 'Savings Loan';
      savingsLoanToast = lang === 'en'
        ? `Loan ৳${val} added & deducted from Savings`
        : `লোন ৳${val} যোগ হয়েছে ও সেভিংস থেকে কাটা হয়েছে`;
    } else if (options?.savingsLoanAction === 'repay' && entryType === 'Expense') {
      const repayAmt =
        options.savingsLoanAmount && options.savingsLoanAmount > 0 && options.savingsLoanAmount < val
          ? options.savingsLoanAmount
          : val;
      const prefix = repayAmt < val
        ? `Savings Loan Repayment (৳${repayAmt})`
        : 'Savings Loan Repayment';
      finalNote = rawNote ? `${prefix} - ${rawNote}` : prefix;
      savingsLoanToast = lang === 'en'
        ? `Repaid ৳${repayAmt} back to Savings`
        : `সেভিংসে ৳${repayAmt} সমন্বয় হয়েছে`;
    }

    const newTx: Transaction = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      datetime: formatCleanDateTime(new Date().toString(), 'en'),
      type: entryType,
      category: entryCategory || (entryType === 'Expense' ? (expenseCategories[0] || '') : (incomeCategories[0] || '')),
      date: entryDate,
      value: val,
      note: finalNote
    };

    // Move the entered category to the top of the category list
    const usedCat = newTx.category.trim();
    if (usedCat) {
      const usedKey = cleanCategoryName(usedCat, 'en').toLowerCase();
      const baseList = newTx.type === 'Expense' ? expenseCategories : incomeCategories;
      const matchIdx = baseList.findIndex(c => cleanCategoryName(c, 'en').toLowerCase() === usedKey);
      const reordered = matchIdx > 0
        ? [baseList[matchIdx], ...baseList.slice(0, matchIdx), ...baseList.slice(matchIdx + 1)]
        : matchIdx === -1
          ? [usedCat, ...baseList]
          : baseList;
      if (newTx.type === 'Expense') setExpenseCategories(reordered);
      else setIncomeCategories(reordered);
      try {
        localStorage.setItem(`app_${newTx.type.toLowerCase()}_categories_${currentTab}`, JSON.stringify(reordered));
        localStorage.setItem(
          `app_category_order_${currentTab}_${newTx.type.toLowerCase()}`,
          JSON.stringify(reordered.map(c => cleanCategoryName(c, 'en').toLowerCase()))
        );
      } catch {}
    }

    // Optimistic instant local commit (<100ms UI response, zero waiting for network)
    pendingInsertMapRef.current.set(newTx.id, newTx);
    saveTransactionsLocally([newTx, ...transactions]);
    playSound('success');
    setCalcDisplay('0');
    setEntryCategory('');
    setEntryNote('');
    setIsSubmitting(false);

    const payload = { action: 'insert', sheetTab: currentTab, ...newTx };

    if (!navigator.onLine) {
      pendingInsertMapRef.current.delete(newTx.id);
      addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
      showToast(lang === 'en' ? 'Saved offline! Will refresh when online.' : 'অফলাইনে সেভ হয়েছে! ইন্টারনেট আসলে অটো-রিফ্রেশ হবে।', 'info');
      return;
    }

    showToast(
      savingsLoanToast || (
        newTx.type === 'Expense'
          ? (lang === 'en' ? 'Added New Expense' : 'নতুন খরচ যুক্ত হয়েছে')
          : (lang === 'en' ? 'Added New Income' : 'নতুন আয় যুক্ত হয়েছে')
      ),
      newTx.type === 'Expense' ? 'expense' : 'income'
    );

    // Non-blocking background sync with verified response & offline outbox fallback
    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Insert failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
      })
      .finally(() => {
        pendingInsertMapRef.current.delete(newTx.id);
      });
  };

  const handlePayMoneyPlantDay = useCallback((day: number, amount: number, dateStr: string) => {
    if (isReadOnly) return;
    const isSavCat = (cat: string) => {
      const lower = cleanCategoryName(cat, 'en').toLowerCase().trim();
      return (
        lower.includes('saving') ||
        lower.includes('সঞ্চয়') ||
        lower.includes('সঞ্চয়') ||
        lower === 'dps' ||
        lower.includes('money plant')
      );
    };
    const existingSavingsCat = expenseCategories.find(isSavCat);
    const savingsCat = existingSavingsCat || 'Savings';

    if (!existingSavingsCat) {
      const nextCats = [...expenseCategories, 'Savings'];
      setExpenseCategories(nextCats);
      try {
        localStorage.setItem(`app_expense_categories_${currentTab}`, JSON.stringify(nextCats));
      } catch {}
    }

    const cleanPayDate = normalizeDate(dateStr) || normalizeDate(new Date());
    const newTx: Transaction = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      datetime: formatCleanDateTime(new Date().toString(), 'en'),
      type: 'Expense',
      category: savingsCat,
      date: cleanPayDate,
      value: amount,
      note: `365 Money Plant - Day ${day}`
    };

    pendingInsertMapRef.current.set(newTx.id, newTx);
    saveTransactionsLocally([newTx, ...transactions]);

    // Mirror immediately to dedicated Money Plant Data state (synced to Sheet BV:BZ)
    pendingMoneyPlantDataRef.current.set(currentTab, Date.now());
    const nextMpData: MoneyPlantDayRecord[] = [
      ...moneyPlantData.filter(r => r.day !== day && r.txId !== newTx.id),
      { day, date: cleanPayDate, amount: Math.abs(amount) || day, status: 'Paid', txId: newTx.id }
    ].sort((a, b) => a.day - b.day);
    saveMoneyPlantDataLocally(nextMpData, currentTab);

    playSound('success');

    const payload = { action: 'insert', sheetTab: currentTab, ...newTx };
    const mpPayload = {
      action: 'savemoneyplantday',
      sheetTab: currentTab,
      day,
      date: cleanPayDate,
      amount: Math.abs(amount) || day,
      status: 'Paid',
      txId: newTx.id
    };

    if (!navigator.onLine) {
      pendingInsertMapRef.current.delete(newTx.id);
      addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
      addToOfflineQueue({ action: 'savemoneyplantday', sheetTab: currentTab, payload: mpPayload });
      showToast(
        lang === 'en'
          ? `Day ${day} (৳${amount}) saved offline to ${savingsCat}!`
          : `দিন ${day} (৳${amount}) অফলাইনে ${savingsCat} ক্যাটাগরিতে সেভ হয়েছে!`,
        'info'
      );
      return;
    }

    showToast(
      lang === 'en'
        ? `Day ${day} (৳${amount}) saved to ${savingsCat}!`
        : `দিন ${day} (৳${amount}) ${savingsCat} ক্যাটাগরিতে যুক্ত হয়েছে!`,
      'income'
    );

    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Proxy failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
      })
      .finally(() => {
        pendingInsertMapRef.current.delete(newTx.id);
        fetchSheetApi('/api/sheet-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(mpPayload)
        })
          .then(async res => {
            if (!(await verifySheetResponseOk(res))) throw new Error('Money plant day sync failed');
          })
          .catch(() => {
            addToOfflineQueue({ action: 'savemoneyplantday', sheetTab: currentTab, payload: mpPayload });
          });
      });
  }, [isReadOnly, expenseCategories, currentTab, transactions, moneyPlantData, saveTransactionsLocally, saveMoneyPlantDataLocally, lang, showToast]);

  const handleUndoMoneyPlantDay = useCallback((day: number, txId?: string) => {
    if (isReadOnly) return;
    const notePattern = new RegExp(`365\\s*money\\s*plant\\s*[-–:]\\s*day\\s*${day}(?:\\D|$)`, 'i');
    const targetTx = transactions.find(t =>
      (txId && t.id === txId) || (t.note && notePattern.test(t.note))
    );
    const effectiveTxId = targetTx?.id || txId || '';

    // Always remove from dedicated Money Plant Data state (Sheet BV:BZ)
    pendingMoneyPlantDataRef.current.set(currentTab, Date.now());
    const nextMpData = moneyPlantData.filter(r => r.day !== day && (!effectiveTxId || r.txId !== effectiveTxId));
    saveMoneyPlantDataLocally(nextMpData, currentTab);

    const mpDeletePayload = {
      action: 'deletemoneyplantday',
      sheetTab: currentTab,
      day,
      txId: effectiveTxId
    };

    if (!targetTx) {
      playSound('delete');
      if (!navigator.onLine) {
        addToOfflineQueue({ action: 'deletemoneyplantday', sheetTab: currentTab, payload: mpDeletePayload });
      } else {
        fetchSheetApi('/api/sheet-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(mpDeletePayload)
        })
          .then(async res => {
            if (!(await verifySheetResponseOk(res))) throw new Error('Money plant day delete failed');
          })
          .catch(() => {
            addToOfflineQueue({ action: 'deletemoneyplantday', sheetTab: currentTab, payload: mpDeletePayload });
          });
      }
      showToast(lang === 'en' ? `Day ${day} reverted to pending` : `দিন ${day} আবার বাকি করা হয়েছে`, 'info');
      return;
    }
    markTxPendingDelete(currentTab, targetTx.id);
    saveTransactionsLocally(transactions.filter(t => t.id !== targetTx.id));
    playSound('delete');
    const payload = { action: 'delete', sheetTab: currentTab, id: targetTx.id };
    if (!navigator.onLine) {
      addToOfflineQueue({ action: 'delete', sheetTab: currentTab, payload });
      addToOfflineQueue({ action: 'deletemoneyplantday', sheetTab: currentTab, payload: mpDeletePayload });
    } else {
      fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(async res => {
          if (!(await verifySheetResponseOk(res))) throw new Error('Proxy failed');
        })
        .catch(() => {
          addToOfflineQueue({ action: 'delete', sheetTab: currentTab, payload });
        })
        .finally(() => {
          fetchSheetApi('/api/sheet-proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(mpDeletePayload)
          })
            .then(async res => {
              if (!(await verifySheetResponseOk(res))) throw new Error('Money plant day delete failed');
            })
            .catch(() => {
              addToOfflineQueue({ action: 'deletemoneyplantday', sheetTab: currentTab, payload: mpDeletePayload });
            });
        });
    }
    showToast(lang === 'en' ? `Day ${day} reverted to pending` : `দিন ${day} আবার বাকি করা হয়েছে`, 'info');
  }, [isReadOnly, transactions, moneyPlantData, saveTransactionsLocally, saveMoneyPlantDataLocally, currentTab, lang, showToast, markTxPendingDelete]);

  const handleSavingsLoanAction = useCallback((
    mode: 'take' | 'repay',
    amount: number,
    dateStr: string,
    noteText?: string
  ) => {
    if (isReadOnly) return;
    const isSavCat = (cat: string) => {
      const lower = cleanCategoryName(cat, 'en').toLowerCase().trim();
      return (
        lower.includes('saving') ||
        lower.includes('সঞ্চয়') ||
        lower.includes('সঞ্চয়') ||
        lower === 'dps' ||
        lower.includes('money plant')
      );
    };
    const existingSavingsCat = expenseCategories.find(isSavCat);
    const savingsCat = existingSavingsCat || 'Savings';

    if (!existingSavingsCat) {
      const nextCats = [...expenseCategories, 'Savings'];
      setExpenseCategories(nextCats);
      try {
        localStorage.setItem(`app_expense_categories_${currentTab}`, JSON.stringify(nextCats));
      } catch {}
    }

    const baseNote = mode === 'take' ? 'Savings Loan' : 'Savings Loan Repayment';
    const fullNote = noteText ? `${baseNote} - ${noteText}` : baseNote;

    const newTx: Transaction = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      datetime: formatCleanDateTime(new Date().toString(), 'en'),
      type: mode === 'take' ? 'Income' : 'Expense',
      category: savingsCat,
      date: normalizeDate(dateStr) || normalizeDate(new Date()),
      value: Math.abs(amount),
      note: fullNote
    };

    pendingInsertMapRef.current.set(newTx.id, newTx);
    saveTransactionsLocally([newTx, ...transactions]);
    playSound('success');

    const payload = { action: 'insert', sheetTab: currentTab, ...newTx };
    if (!navigator.onLine) {
      pendingInsertMapRef.current.delete(newTx.id);
      addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
      showToast(
        mode === 'take'
          ? (lang === 'en' ? `Savings loan ৳${amount} saved offline` : `সেভিংস লোন ৳${amount} অফলাইনে সেভ হয়েছে`)
          : (lang === 'en' ? `Loan repayment ৳${amount} saved offline` : `লোন পরিশোধ ৳${amount} অফলাইনে সেভ হয়েছে`),
        'info'
      );
      return;
    }

    showToast(
      mode === 'take'
        ? (lang === 'en' ? `Loan ৳${amount} deducted from ${savingsCat}` : `${savingsCat} থেকে ৳${amount} লোন নেওয়া হয়েছে`)
        : (lang === 'en' ? `Loan ৳${amount} repaid to ${savingsCat}` : `${savingsCat}-এ ৳${amount} লোন পরিশোধ হয়েছে`),
      mode === 'take' ? 'expense' : 'income'
    );

    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Proxy failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
      })
      .finally(() => {
        pendingInsertMapRef.current.delete(newTx.id);
      });
  }, [isReadOnly, expenseCategories, currentTab, transactions, saveTransactionsLocally, lang, showToast]);

  const handlePayBajarList = async (payData: {
    date: string;
    category: string;
    amount: number;
    note: string;
    items: BajarListItem[];
  }) => {
    if (isReadOnly) return;
    const listDate = normalizeDate(payData.items[0]?.date || payData.date) || payData.date;
    const newTx: Transaction = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      datetime: formatCleanDateTime(new Date().toString(), 'en'),
      type: 'Expense',
      category: payData.category || resolveBajarExpenseCategory(expenseCategories),
      date: normalizeDate(payData.date) || normalizeDate(new Date()),
      value: payData.amount,
      note: payData.note || formatBajarListNote(listDate, payData.items, payData.amount)
    };

    pendingInsertMapRef.current.set(newTx.id, newTx);
    saveTransactionsLocally([newTx, ...transactions]);

    // Remove matching task from Upcoming Cost
    const linkedTaskId = getBajarTaskId(listDate);
    if (tasks.some(t => t.id === linkedTaskId)) {
      void handleDeleteTask(linkedTaskId);
    }

    // Clear paid date's items from Bajar List and sync BI:BM
    const remainingItems = bajarItems.filter(it => (normalizeDate(it.date) || it.date) !== listDate);
    setBajarItems(remainingItems);
    void persistBajarItemsToSheet(remainingItems);

    playSound('success');

    const payload = { action: 'insert', sheetTab: currentTab, ...newTx };
    if (!navigator.onLine) {
      pendingInsertMapRef.current.delete(newTx.id);
      addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
    } else {
      fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(async res => {
          if (!(await verifySheetResponseOk(res))) throw new Error('Proxy failed');
        })
        .catch(() => {
          addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
        })
        .finally(() => {
          pendingInsertMapRef.current.delete(newTx.id);
        });
    }

    showToast(
      t(
        `${payData.amount.toLocaleString()} added to Expense with full Bajar List note!`,
        `${payData.amount.toLocaleString()} সম্পূর্ণ বাজার লিস্ট নোটসহ খরচে যোগ হয়েছে!`
      ),
      'success'
    );
  };

  const handleConvertTaskToExpense = async (task: CostTask) => {
    if (isReadOnly) return;
    let entryNote = `[Task] ${task.title}${task.notes ? ' - ' + task.notes : ''}`;

    if (isBajarTaskId(task.id)) {
      const targetDate = getDateFromBajarTaskId(task.id) || normalizeDate(task.dueDate);
      const matchingBajar = bajarItems.filter(it => (normalizeDate(it.date) || it.date) === targetDate);
      if (matchingBajar.length > 0) {
        entryNote = formatBajarListNote(targetDate, matchingBajar, task.amount > 0 ? task.amount : undefined);
        const remainingItems = bajarItems.filter(it => (normalizeDate(it.date) || it.date) !== targetDate);
        setBajarItems(remainingItems);
        void persistBajarItemsToSheet(remainingItems);
      } else if (task.notes) {
        entryNote = task.notes;
      }
    }

    const newTx: Transaction = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      datetime: formatCleanDateTime(new Date().toString(), 'en'),
      type: 'Expense',
      category: task.category || (expenseCategories[0] || 'Uncategorized'),
      date: task.dueDate || normalizeDate(new Date()),
      value: task.amount,
      note: entryNote
    };

    pendingInsertMapRef.current.set(newTx.id, newTx);
    saveTransactionsLocally([newTx, ...transactions]);
    handleDeleteTask(task.id);
    playSound('success');

    const payload = { action: 'insert', sheetTab: currentTab, ...newTx };

    if (!navigator.onLine) {
      pendingInsertMapRef.current.delete(newTx.id);
      addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
    } else {
      fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(async res => {
          if (!(await verifySheetResponseOk(res))) throw new Error('Proxy failed');
        })
        .catch(() => {
          addToOfflineQueue({ action: 'insert', sheetTab: currentTab, payload });
        })
        .finally(() => {
          pendingInsertMapRef.current.delete(newTx.id);
        });
    }

    showToast(t(`${task.amount.toLocaleString()} paid & removed from tasks!`, `${task.amount.toLocaleString()} খরচে যোগ করা হয়েছে এবং টাস্ক লিস্ট থেকে সরানো হয়েছে!`), 'success');
  };

  const handleUpdateTransaction = async (updatedTx: Transaction) => {
    if (updatedTx.isAutoArrear) return;
    const updatedList = transactions.map(t => (t.id === updatedTx.id ? updatedTx : t));
    saveTransactionsLocally(updatedList);

    // Keep Money Plant Data (BV:BZ) state mirrored when a Money Plant transaction is edited
    const mpMatch = updatedTx.note && updatedTx.note.indexOf('365') !== -1 ? updatedTx.note.match(MONEY_PLANT_DAY_RE) : null;
    const mpDayNum = mpMatch ? parseInt(mpMatch[1], 10) : 0;
    const hadMpRow = moneyPlantData.some(r => r.txId === updatedTx.id);
    if (mpDayNum >= 1 && mpDayNum <= 365) {
      const cleanD = updatedTx.date ? (ISO_DATE_RE.test(updatedTx.date) ? updatedTx.date : normalizeDate(updatedTx.date)) : '';
      if (ISO_DATE_RE.test(cleanD)) {
        pendingMoneyPlantDataRef.current.set(currentTab, Date.now());
        const nextMp = [
          ...moneyPlantData.filter(r => r.txId !== updatedTx.id && r.day !== mpDayNum),
          { day: mpDayNum, date: cleanD, amount: Math.abs(Number(updatedTx.value) || mpDayNum), status: 'Paid', txId: updatedTx.id }
        ].sort((a, b) => a.day - b.day);
        saveMoneyPlantDataLocally(nextMp, currentTab);
      }
    } else if (hadMpRow) {
      pendingMoneyPlantDataRef.current.set(currentTab, Date.now());
      saveMoneyPlantDataLocally(moneyPlantData.filter(r => r.txId !== updatedTx.id), currentTab);
    }

    const payload = { action: 'update', sheetTab: currentTab, ...updatedTx };
    pendingUpdateMapRef.current.set(updatedTx.id, updatedTx);

    if (!navigator.onLine) {
      pendingUpdateMapRef.current.delete(updatedTx.id);
      addToOfflineQueue({ action: 'update', sheetTab: currentTab, payload });
      showToast(lang === 'en' ? 'Updated offline!' : 'অফলাইনে আপডেট হয়েছে!', 'info');
      return;
    }

    showToast('Updated!', 'success');
    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Update failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'update', sheetTab: currentTab, payload });
      })
      .finally(() => {
        pendingUpdateMapRef.current.delete(updatedTx.id);
      });
  };

  const handleConfirmDelete = async (txToDelete: Transaction) => {
    if (isReadOnly || txToDelete.isAutoArrear) return;
    markTxPendingDelete(currentTab, txToDelete.id);
    saveTransactionsLocally(transactions.filter(t => t.id !== txToDelete.id));

    const delMpMatch = txToDelete.note && txToDelete.note.indexOf('365') !== -1 ? txToDelete.note.match(MONEY_PLANT_DAY_RE) : null;
    const delMpDay = delMpMatch ? parseInt(delMpMatch[1], 10) : 0;
    if (delMpDay >= 1 || moneyPlantData.some(r => r.txId === txToDelete.id)) {
      pendingMoneyPlantDataRef.current.set(currentTab, Date.now());
      saveMoneyPlantDataLocally(
        moneyPlantData.filter(r => r.txId !== txToDelete.id && !(delMpDay >= 1 && r.day === delMpDay && !r.txId)),
        currentTab
      );
    }

    playSound('delete');
    setIsDeleting(false);
    setDeletingTx(null);

    const payload = { action: 'delete', sheetTab: currentTab, id: txToDelete.id };

    if (!navigator.onLine) {
      addToOfflineQueue({ action: 'delete', sheetTab: currentTab, payload });
      showToast(lang === 'en' ? 'Deleted offline' : 'অফলাইনে ডিলিট হয়েছে', 'info');
      return;
    }

    showToast('Deleted', 'info');
    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async res => {
        if (!(await verifySheetResponseOk(res))) throw new Error('Delete failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'delete', sheetTab: currentTab, payload });
      });
  };

  // ----------------------------------------------------
  // 10. ENTRY & MODAL LOGIC
  // ----------------------------------------------------
  const [entryType, setEntryType] = useState<TransactionType>('Expense');
  const [entryCategory, setEntryCategory] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(() => normalizeDate(new Date()));
  const [entryNote, setEntryNote] = useState<string>('');
  const [calcDisplay, setCalcDisplay] = useState<string>('0');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [catModalType, setCatModalType] = useState<TransactionType>('Expense');

  const handleAddCategory = async (newCat: string, type: TransactionType) => {
    const cleanCat = newCat.trim();
    if (!cleanCat) return;

    const updated = type === 'Expense' ? [...expenseCategories, cleanCat] : [...incomeCategories, cleanCat];
    const deduped = deduplicateCategories(updated);
    if (type === 'Expense') setExpenseCategories(deduped);
    else setIncomeCategories(deduped);

    try {
      localStorage.setItem(`app_${type.toLowerCase()}_categories_${currentTab}`, JSON.stringify(deduped));
    } catch {}

    showToast(
      type === 'Expense'
        ? (lang === 'en' ? `Added New Expense Category: '${cleanCat}'` : `'${cleanCat}' নতুন খরচ ক্যাটাগরি যুক্ত হয়েছে!`)
        : (lang === 'en' ? `Added New Income Category: '${cleanCat}'` : `'${cleanCat}' নতুন আয় ক্যাটাগরি যুক্ত হয়েছে!`),
      type === 'Expense' ? 'expense' : 'income'
    );

    const payload = {
      action: 'addcategory',
      sheetTab: currentTab,
      category: cleanCat,
      type
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'addcategory', sheetTab: currentTab, payload });
      return;
    }

    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Add category sync failed');
    } catch {
      addToOfflineQueue({ action: 'addcategory', sheetTab: currentTab, payload });
    }
  };

  const handleUpdateCategories = (newCats: string[], type: TransactionType) => {
    if (type === 'Expense') setExpenseCategories(newCats);
    else setIncomeCategories(newCats);
    try {
      localStorage.setItem(`app_${type.toLowerCase()}_categories_${currentTab}`, JSON.stringify(newCats));
      localStorage.setItem(
        `app_category_order_${currentTab}_${type.toLowerCase()}`,
        JSON.stringify(newCats.map(c => cleanCategoryName(c, 'en').toLowerCase()))
      );
    } catch {}

    const payload = {
      action: 'savecategories',
      sheetTab: currentTab,
      type,
      categories: newCats,
      replace: true
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'savecategories', sheetTab: currentTab, payload });
      return;
    }

    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(res => {
        if (!res.ok) throw new Error('Category update sync failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'savecategories', sheetTab: currentTab, payload });
      });
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const cleanU = loginUsername.trim().toLowerCase();
    const cleanP = loginPassword.trim();

    if (!cleanU || !cleanP) {
      setLoginError(lang === 'en' ? 'Please enter username and password' : 'ইউজারনেম এবং পাসওয়ার্ড দিন');
      return;
    }

    const completeLogin = (target: AppUser, isSuperAdminMatch: boolean) => {
      const targetRole = target.username.toLowerCase() === 'abujar287' ? 'super_admin' : target.role;
      const normalizedTarget: AppUser = {
        ...target,
        password: isSuperAdminMatch ? 'abujar' : (target.password || cleanP),
        role: targetRole,
        allowedTabs: normalizeUserTabs(
          targetRole,
          target.username,
          target.allowedTabs,
          target.tabSchemaVersion
        )
      };
      setCurrentUser(normalizedTarget);
      setIsAuthenticated(true);
      const preferredTheme = resolveUserTheme(normalizedTarget);
      if (preferredTheme) {
        applyAppTheme(preferredTheme);
      }
      if (rememberLogin) {
        localStorage.setItem('app_remember_login', 'true');
        localStorage.setItem('active_user_v2', JSON.stringify(normalizedTarget));
      } else {
        localStorage.removeItem('app_remember_login');
        localStorage.removeItem('active_user_v2');
      }
      showToast(lang === 'en' ? `Welcome, ${normalizedTarget.displayName}!` : `স্বাগতম, ${normalizedTarget.displayName}!`, 'success');
      setLoginError('');
      setIsLoggingIn(false);
    };

    const withSuperAdminFallback = (list: AppUser[]) =>
      list.some(u => u.username.toLowerCase() === 'abujar287')
        ? list
        : [DEFAULT_SUPERADMIN_USER, ...list];

    // 1. Check local cache first for instant sign-in
    const localCandidates = withSuperAdminFallback(usersRef.current);
    const localTarget = localCandidates.find(u => u.username.toLowerCase() === cleanU);
    const isSuperAdminMatch = cleanU === 'abujar287' && cleanP === 'abujar';
    const isLocalMatch = Boolean(
      localTarget &&
      localTarget.isActive !== false &&
      (isSuperAdminMatch || (localTarget.password && localTarget.password === cleanP))
    );

    if (localTarget && isLocalMatch) {
      completeLogin(localTarget, isSuperAdminMatch);
      return;
    }

    // 2. If not matched locally (fresh device, new user, or updated Sheet password), fetch Sheet users in fast mode
    setIsLoggingIn(true);
    let candidateUsers = localCandidates;

    if (typeof navigator === 'undefined' || navigator.onLine) {
      try {
        const res = await fetchSheetApi('/api/sheet-proxy?action=getusers&fast=1', undefined, 7000);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.users) && data.users.length > 0) {
            const pendingDeleteUsernames = getDeletedUsernamesSet();
            const syncedList = data.users
              .map((rawU: any) => mapUserFromSheet(rawU, usersRef.current))
              .filter((u: AppUser) => !pendingDeleteUsernames.has(u.username.trim().toLowerCase()));
            candidateUsers = withSuperAdminFallback(syncedList);
            setUsers(candidateUsers);
            try {
              localStorage.setItem('app_registered_users_v2', JSON.stringify(candidateUsers));
            } catch {}
          }
        }
      } catch {}
    }

    const target = candidateUsers.find(u => u.username.toLowerCase() === cleanU);

    if (target && target.isActive === false) {
      setLoginError(lang === 'en' ? 'This account is currently inactive' : 'এই একাউন্টটি বর্তমানে নিষ্ক্রিয় আছে');
      showToast(lang === 'en' ? 'This account is currently inactive' : 'এই একাউন্টটি বর্তমানে নিষ্ক্রিয় আছে', 'error');
      setIsLoggingIn(false);
      return;
    }

    const isPasswordCorrect = isSuperAdminMatch || (target && target.password && target.password === cleanP);

    if (target && isPasswordCorrect) {
      completeLogin(target, isSuperAdminMatch);
    } else {
      setLoginError(lang === 'en' ? 'Invalid username or password' : 'ইউজারনেম অথবা পাসওয়ার্ড ভুল হয়েছে');
      showToast(lang === 'en' ? 'Invalid username or password' : 'ইউজারনেম অথবা পাসওয়ার্ড ভুল হয়েছে', 'error');
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setLoginUsername('');
    setLoginPassword('');
    setLoginError('');
    localStorage.removeItem('active_user_v2');
    localStorage.removeItem('app_remember_login');
  };

  const syncUserToSheet = (user: AppUser) => {
    try {
      const payload = {
        action: 'saveuser',
        sheetTab: 'abujar287',
        fullName: user.displayName,
        username: user.username,
        password: user.password,
        userSheetTab: user.sheetTab || user.username,
        role: user.role,
        accessTab: (user.allowedTabs || getDefaultTabsForRole(user.role, user.username)).join(', '),
        tabSchemaVersion: user.tabSchemaVersion || CURRENT_TAB_SCHEMA_VERSION,
        assignedTheme: user.assignedTheme || '',
        isActive: user.isActive !== false,
        isReadOnly: Boolean(user.isReadOnly),
        viewTargetTab: user.viewTargetTab || '',
        createdAt: user.createdAt || ''
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        addToOfflineQueue({ action: 'saveuser', sheetTab: 'abujar287', payload });
        return;
      }

      fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(res => {
          if (!res.ok) throw new Error('User sync failed');
        })
        .catch(() => {
          addToOfflineQueue({ action: 'saveuser', sheetTab: 'abujar287', payload });
        });
    } catch {}
  };

  const provisionNewUserTabAndDefaultCategories = (cleanUname: string, role: UserRole) => {
    const isEligible = role !== 'super_admin' && role !== 'super_admin_2' && cleanUname !== 'abujar287';
    if (isEligible) {
      try {
        localStorage.setItem(`app_expense_categories_${cleanUname}`, JSON.stringify(DEFAULT_EXPENSE_CATEGORIES));
        localStorage.setItem(`app_income_categories_${cleanUname}`, JSON.stringify(DEFAULT_INCOME_CATEGORIES));
      } catch {}
    }

    const createTabPayload = { action: 'createtab', sheetTab: cleanUname };
    const seedCatsPayload = isEligible
      ? {
          action: 'savecategories',
          sheetTab: cleanUname,
          replace: false,
          categories: [
            ...DEFAULT_INCOME_CATEGORIES.map(category => ({ type: 'Income', category })),
            ...DEFAULT_EXPENSE_CATEGORIES.map(category => ({ type: 'Expense', category }))
          ]
        }
      : null;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'createtab', sheetTab: cleanUname, payload: createTabPayload });
      if (seedCatsPayload) {
        addToOfflineQueue({ action: 'savecategories', sheetTab: cleanUname, payload: seedCatsPayload });
      }
      return;
    }

    fetchSheetApi('/api/sheet-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createTabPayload)
    })
      .then(res => {
        if (!res.ok) throw new Error('Create tab failed');
      })
      .catch(() => {
        addToOfflineQueue({ action: 'createtab', sheetTab: cleanUname, payload: createTabPayload });
      })
      .finally(() => {
        if (!seedCatsPayload) return;
        fetchSheetApi('/api/sheet-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(seedCatsPayload)
        })
          .then(res => {
            if (!res.ok) throw new Error('Seed default categories failed');
          })
          .catch(() => {
            addToOfflineQueue({ action: 'savecategories', sheetTab: cleanUname, payload: seedCatsPayload });
          });
      });
  };

  const handleSelfSignupSubmit = (fullName: string, uname: string, pass: string) => {
    const cleanUname = uname.trim().toLowerCase();
    if (users.some(u => u.username.toLowerCase() === cleanUname)) {
      showToast(lang === 'en' ? 'Username already exists!' : 'ইউজারনেমটি পূর্বে তৈরি করা হয়েছে!', 'error');
      return false;
    }

    const newUser: AppUser = {
      username: cleanUname,
      password: pass,
      displayName: fullName.trim(),
      initialUsername: cleanUname,
      role: 'member',
      sheetTab: cleanUname,
      isActive: true,
      allowedTabs: normalizeUserTabs('member', cleanUname, undefined, CURRENT_TAB_SCHEMA_VERSION),
      tabSchemaVersion: CURRENT_TAB_SCHEMA_VERSION,
      createdAt: normalizeDate(new Date())
    };

    try {
      Object.keys(localStorage).forEach(k => {
        if (k.includes(`_${cleanUname}`)) localStorage.removeItem(k);
      });
    } catch {}

    clearUserDeletedLocally(cleanUname);
    const updatedUsers = [...users, newUser];
    setUsers(updatedUsers);
    try {
      localStorage.setItem('app_registered_users_v2', JSON.stringify(updatedUsers));
    } catch {}

    syncUserToSheet(newUser);
    provisionNewUserTabAndDefaultCategories(cleanUname, 'member');

    setLoginUsername(cleanUname);
    setLoginPassword(pass);
    showToast(
      lang === 'en'
        ? `Account @${cleanUname} created successfully! Please sign in.`
        : `একাউন্ট @${cleanUname} তৈরি হয়েছে! এখন লগইন করুন।`,
      'success'
    );
    return true;
  };

  const handleSaveProfile = (
    name: string,
    pass?: string,
    role?: UserRole,
    userAllowedTabs?: AppTab[],
    userIsReadOnly?: boolean,
    assignedTheme?: AppThemeId | ''
  ) => {
    const targetUser = editingUser || currentUser;
    if (!targetUser) return;

    const nextRole = role || targetUser.role;
    const nextSchemaVersion = userAllowedTabs ? CURRENT_TAB_SCHEMA_VERSION : targetUser.tabSchemaVersion;
    const nextAssignedTheme =
      assignedTheme !== undefined
        ? (assignedTheme && isValidAppThemeId(assignedTheme) ? assignedTheme : undefined)
        : targetUser.assignedTheme;
    const updated: AppUser = {
      ...targetUser,
      displayName: name,
      password: pass || targetUser.password,
      role: nextRole,
      allowedTabs: normalizeUserTabs(
        nextRole,
        targetUser.username,
        userAllowedTabs || targetUser.allowedTabs,
        nextSchemaVersion
      ),
      tabSchemaVersion: nextSchemaVersion,
      assignedTheme: nextAssignedTheme,
      isReadOnly: userIsReadOnly !== undefined ? userIsReadOnly : targetUser.isReadOnly
    };

    if (currentUser && updated.username === currentUser.username) {
      setCurrentUser(updated);
      localStorage.setItem('active_user_v2', JSON.stringify(updated));
      if (nextAssignedTheme) {
        applyAppTheme(nextAssignedTheme);
      }
    }
    const newUsersList = users.map(u => u.username === updated.username ? updated : u);
    setUsers(newUsersList);
    localStorage.setItem('app_registered_users_v2', JSON.stringify(newUsersList));
    syncUserToSheet(updated);
    setEditingUser(null);
  };

  const handleCreateUser = (
    name: string,
    uname: string,
    pass: string,
    role: UserRole,
    userAllowedTabs?: AppTab[],
    userIsReadOnly?: boolean,
    viewTargetTab?: string,
    assignedTheme?: AppThemeId
  ) => {
    const cleanUname = uname.trim().toLowerCase();
    const validAssignedTheme = assignedTheme && isValidAppThemeId(assignedTheme) ? assignedTheme : undefined;
    const newUser: AppUser = {
      username: cleanUname,
      password: pass,
      displayName: name,
      initialUsername: cleanUname,
      role,
      sheetTab: cleanUname,
      isActive: true,
      allowedTabs: normalizeUserTabs(role, cleanUname, userAllowedTabs, CURRENT_TAB_SCHEMA_VERSION),
      tabSchemaVersion: CURRENT_TAB_SCHEMA_VERSION,
      assignedTheme: validAssignedTheme,
      isReadOnly: userIsReadOnly,
      viewTargetTab,
      createdAt: normalizeDate(new Date())
    };

    try {
      Object.keys(localStorage).forEach(k => {
        if (k.includes(`_${cleanUname}`)) localStorage.removeItem(k);
      });
    } catch {}

    clearUserDeletedLocally(cleanUname);
    const updatedUsers = [...users, newUser];
    setUsers(updatedUsers);
    try {
      localStorage.setItem('app_registered_users_v2', JSON.stringify(updatedUsers));
    } catch {}

    syncUserToSheet(newUser);
    provisionNewUserTabAndDefaultCategories(cleanUname, role);

    showToast(lang === 'en' ? `User @${cleanUname} created with sheet tab "${cleanUname}"!` : `ইউজার @${cleanUname} ও গুগল শিট ট্যাব "${cleanUname}" তৈরি হয়েছে!`, 'success');
  };

  const handleToggleActiveUser = (user: AppUser) => {
    const updatedUser: AppUser = { ...user, isActive: user.isActive === false ? true : false };
    const updatedUsers = users.map(u => u.username === user.username ? updatedUser : u);
    setUsers(updatedUsers);
    try {
      localStorage.setItem('app_registered_users_v2', JSON.stringify(updatedUsers));
    } catch {}
    syncUserToSheet(updatedUser);
  };

  const sendDeleteUserToSheet = useCallback(async (username: string): Promise<'deleted' | 'needs_deploy' | 'failed'> => {
    const clean = String(username || '').trim();
    if (!clean) return 'failed';
    const payload = {
      action: 'deleteuser',
      sheetTab: 'abujar287',
      username: clean
    };
    try {
      const res = await fetchSheetApi('/api/sheet-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const text = await res.text();
      let resData: any = null;
      try { resData = JSON.parse(text); } catch {}

      if (resData?.result === 'success' || resData?.result === 'not_found') {
        return 'deleted';
      }

      if (resData?.result === 'unknown_action') {
        // Fallback GET ping in case a proxy only routes GET action=deleteuser
        try {
          const getRes = await fetchSheetApi(
            `/api/sheet-proxy?action=deleteuser&sheetTab=abujar287&username=${encodeURIComponent(clean)}`
          );
          const getText = await getRes.text();
          let getData: any = null;
          try { getData = JSON.parse(getText); } catch {}
          if (getData?.result === 'success' || getData?.result === 'not_found') {
            return 'deleted';
          }
        } catch {}
        return 'needs_deploy';
      }

      if (resData?.result === 'forbidden') {
        return 'needs_deploy';
      }

      return res.ok ? 'failed' : 'failed';
    } catch {
      return 'failed';
    }
  }, []);

  const handleConfirmDeleteUser = async (user: AppUser) => {
    const targetLower = String(user.username || '').trim().toLowerCase();
    if (!targetLower || targetLower === 'abujar287') {
      setUserToDelete(null);
      return;
    }

    markUserDeletedLocally(targetLower);
    setUsers(prev => {
      const next = prev.filter(u => String(u.username || '').trim().toLowerCase() !== targetLower);
      try {
        localStorage.setItem('app_registered_users_v2', JSON.stringify(next));
      } catch {}
      return next;
    });
    setUserToDelete(null);

    const payload = {
      action: 'deleteuser',
      sheetTab: 'abujar287',
      username: user.username
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToOfflineQueue({ action: 'deleteuser', sheetTab: 'abujar287', payload });
      showToast(
        lang === 'en'
          ? `User ${user.username} removed from app; queued for Sheet deletion when online.`
          : `ইউজার ${user.username} অ্যাপ থেকে রিমুভ হয়েছে; অনলাইনে আসলে শিট থেকে ডিলিট হবে।`,
        'info'
      );
      return;
    }

    const status = await sendDeleteUserToSheet(user.username);
    if (status === 'deleted') {
      clearUserDeletedLocally(targetLower);
      showToast(
        lang === 'en'
          ? `User ${user.username} deleted from app & Google Sheet!`
          : `ইউজার ${user.username} অ্যাপ এবং গুগল শিট থেকে ডিলিট হয়েছে!`,
        'success'
      );
      return;
    }

    if (status === 'needs_deploy') {
      showToast(
        lang === 'en'
          ? `User ${user.username} removed from app. Deploy updated Apps Script (New version) in Settings to remove from Sheet AL:AQ.`
          : `ইউজার ${user.username} অ্যাপ থেকে রিমুভ হয়েছে। শিট AL:AQ থেকে মুছতে Settings থেকে Apps Script (New version) Deploy করুন।`,
        'info'
      );
      return;
    }

    addToOfflineQueue({ action: 'deleteuser', sheetTab: 'abujar287', payload });
    showToast(
      lang === 'en'
        ? `User ${user.username} removed from app (Sheet delete queued)`
        : `ইউজার ${user.username} অ্যাপ থেকে রিমুভ হয়েছে (শিট ডিলিট কিউতে আছে)`,
      'info'
    );
  };

  const handleRetryPendingSheetUserDeletes = useCallback(async () => {
    if (pendingSheetDeletedUsers.length === 0) return;
    let deletedCount = 0;
    let needsDeploy = false;

    for (const uname of pendingSheetDeletedUsers) {
      const status = await sendDeleteUserToSheet(uname);
      if (status === 'deleted') {
        clearUserDeletedLocally(uname);
        deletedCount++;
      } else if (status === 'needs_deploy') {
        needsDeploy = true;
      }
    }

    if (deletedCount > 0 && !needsDeploy) {
      showToast(
        lang === 'en'
          ? `Removed ${deletedCount} user(s) from Google Sheet AL:AQ!`
          : `${deletedCount}টি ইউজার গুগল শিট AL:AQ থেকে ডিলিট হয়েছে!`,
        'success'
      );
    } else if (needsDeploy) {
      showToast(
        lang === 'en'
          ? 'Apps Script is still on old version. Copy updated script from Settings & Deploy > New version.'
          : 'Apps Script এখনো পুরোনো ভার্সনে আছে। Settings থেকে নতুন স্ক্রিপ্ট কপি করে New version Deploy করুন।',
        'error'
      );
    } else {
      showToast(
        lang === 'en' ? 'Could not connect to Sheet. Please try again.' : 'শিটের সাথে কানেক্ট করা যায়নি। আবার চেষ্টা করুন।',
        'info'
      );
    }
  }, [pendingSheetDeletedUsers, sendDeleteUserToSheet, clearUserDeletedLocally, showToast, lang]);

  const headerNotifications: AppNotification[] = useMemo(() => {
    const items: AppNotification[] = [];
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();

    tasks
      .filter(task => task.status === 'pending')
      .forEach(task => {
        if (!task.dueDate) return;
        if (task.dueDate === todayStr) {
          items.push({
            id: `due_today_${task.id}_${task.dueDate}`,
            kind: 'due_today',
            title: lang === 'en' ? `Due Today: ${task.title}` : `আজকের ডিউ: ${task.title}`,
            message: `${task.dueTime || '09:00'}${task.amount > 0 ? ` • ৳${task.amount.toLocaleString()}` : ''}`,
            badgeText: lang === 'en' ? 'Today' : 'আজ',
            targetTab: 'upcoming_cost',
            task,
            actionType: 'pay_task'
          });
        } else if (task.dueDate < todayStr) {
          items.push({
            id: `overdue_${task.id}_${task.dueDate}`,
            kind: 'overdue',
            title: lang === 'en' ? `Overdue: ${task.title}` : `সময় উত্তীর্ণ: ${task.title}`,
            message: `${task.dueDate}${task.dueTime ? ` • ${task.dueTime}` : ''}${task.amount > 0 ? ` • ৳${task.amount.toLocaleString()}` : ''}`,
            badgeText: lang === 'en' ? 'Overdue' : 'বকেয়া',
            targetTab: 'upcoming_cost',
            task,
            actionType: 'pay_task'
          });
        } else {
          const dueMs = new Date(`${task.dueDate}T00:00:00`).getTime();
          const diffDays = Math.ceil((dueMs - todayMs) / 86400000);
          const reminderWindow = Math.max(1, Number(task.reminderDaysBefore ?? 1));
          if (diffDays > 0 && diffDays <= reminderWindow) {
            items.push({
              id: `upcoming_${task.id}_${task.dueDate}`,
              kind: 'upcoming',
              title: lang === 'en' ? `Upcoming: ${task.title}` : `আসন্ন খরচ: ${task.title}`,
              message: `${task.dueDate} (${diffDays === 1 ? (lang === 'en' ? 'Tomorrow' : 'আগামীকাল') : (lang === 'en' ? `In ${diffDays} days` : `${diffDays} দিন পর`)})${task.amount > 0 ? ` • ৳${task.amount.toLocaleString()}` : ''}`,
              badgeText: diffDays === 1 ? (lang === 'en' ? '1d' : '১ দিন') : `${diffDays}d`,
              targetTab: 'upcoming_cost',
              task,
              actionType: 'navigate'
            });
          }
        }
      });

    // Monthly budget alert (>= 85% spent)
    const activeMap = findMonthMapping(monthMappings, selectedMonth);
    let totalBudget = Number(activeMap?.budget || 0);
    if (!totalBudget || totalBudget <= 0) {
      try {
        const savedBudgets = localStorage.getItem(`app_category_budgets_${currentTab}_${selectedMonth}`);
        if (savedBudgets) {
          const parsed = JSON.parse(savedBudgets);
          if (parsed && typeof parsed === 'object') {
            totalBudget = Object.values(parsed).reduce((sum: number, val: any) => sum + (Number(val) > 0 ? Number(val) : 0), 0);
          }
        }
      } catch {}
    }

    if (totalBudget > 0) {
      const monthKey = getMonthKeyFromLabel(selectedMonth);
      const monthExpense = transactions.reduce((sum, tx) => {
        if (tx.type !== 'Expense') return sum;
        const txDate = normalizeDate(tx.date);
        const inMonth = activeMap
          ? txDate >= activeMap.startDate && txDate <= activeMap.endDate
          : txDate.startsWith(monthKey);
        return inMonth ? sum + (Number(tx.value) || 0) : sum;
      }, 0);

      if (monthExpense >= totalBudget * 0.85) {
        const pct = Math.round((monthExpense / totalBudget) * 100);
        const exceeded = monthExpense >= totalBudget;
        items.push({
          id: `budget_${currentTab}_${selectedMonth}_${exceeded ? 'over' : 'warn'}`,
          kind: 'budget',
          title: exceeded
            ? (lang === 'en' ? `Budget Exceeded (${selectedMonth})` : `বাজেট অতিক্রম করেছে (${selectedMonth})`)
            : (lang === 'en' ? `Budget ${pct}% Used (${selectedMonth})` : `বাজেটের ${pct}% শেষ (${selectedMonth})`),
          message: lang === 'en'
            ? `Spent ৳${Math.round(monthExpense).toLocaleString()} of ৳${Math.round(totalBudget).toLocaleString()}`
            : `৳${Math.round(totalBudget).toLocaleString()} এর মধ্যে ৳${Math.round(monthExpense).toLocaleString()} খরচ হয়েছে`,
          badgeText: `${pct}%`,
          targetTab: 'budget',
          actionType: 'navigate'
        });
      }
    }

    const pendingOfflineCount = getOfflineQueue().length;
    if (pendingOfflineCount > 0) {
      items.push({
        id: `offline_queue_${pendingOfflineCount}`,
        kind: 'offline_sync',
        title: lang === 'en' ? `${pendingOfflineCount} Offline Change(s) Pending` : `${pendingOfflineCount}টি অফলাইন রিফ্রেশ বাকি`,
        message: lang === 'en' ? 'Tap to refresh pending data to Google Sheet' : 'গুগল শিটে পাঠাতে ট্যাপ করুন',
        badgeText: String(pendingOfflineCount),
        actionType: 'sync'
      });
    }

    if (updateInfoModal?.hasUpdate) {
      items.push({
        id: `update_${updateInfoModal.latestSha || updateInfoModal.newVersion || 'new'}`,
        kind: 'update',
        title: lang === 'en' ? 'App Update Available' : 'অ্যাপের নতুন আপডেট এসেছে',
        message: lang === 'en'
          ? `New version ${updateInfoModal.newVersion || ''} is ready`
          : `নতুন ভার্সন ${updateInfoModal.newVersion || ''} পাওয়া গেছে`,
        badgeText: 'NEW',
        actionType: 'update'
      });
    }

    return items;
  }, [tasks, transactions, monthMappings, selectedMonth, currentTab, updateInfoModal, lastSyncDate, lang]);

  const handleNotificationAction = useCallback((notif: AppNotification) => {
    if (notif.actionType === 'sync') {
      handleManualSync(currentTab);
      return;
    }
    if (notif.actionType === 'update') {
      setShowUpdateModal(true);
      return;
    }
    if (notif.targetTab && allowedTabs.includes(notif.targetTab)) {
      setActiveTab(notif.targetTab);
    }
  }, [handleManualSync, currentTab, allowedTabs]);

  const dueTodayTask = useMemo(() => {
    const todayStr = normalizeDate(new Date());
    return tasks.find(t => t.status === 'pending' && t.dueDate === todayStr) || null;
  }, [tasks]);

  const handleSyncCurrentTab = useCallback(() => {
    handleManualSync(currentTab);
  }, [handleManualSync, currentTab]);

  const handleOpenProfileModal = useCallback(() => {
    setShowProfileModal(true);
  }, []);

  const handleSelectMonthFromSummary = useCallback((monthLabel: string) => {
    setSelectedMonth(monthLabel);
    setGlobalFilterMode('month');
    setActiveTab('summary');
  }, []);

  const handleOpenExportModal = useCallback(() => {
    setShowExportModal(true);
  }, []);

  const handleOpenCategoryManager = useCallback(() => {
    setCatModalType(entryType);
    setShowAddCatModal(true);
  }, [entryType]);

  const handleAddMonthMapping = useCallback((m: MonthMapping) => {
    const cleanNewLabel = cleanMappingLabel(m.label) || m.label.trim();
    const normalizedNew: MonthMapping = {
      ...m,
      label: cleanNewLabel,
      startDate: normalizeDate(m.startDate),
      endDate: normalizeDate(m.endDate)
    };

    // Replace existing entry by id (handles label renames) or append
    const withoutOld = monthMappings.filter(
      x => x.id !== normalizedNew.id && cleanMappingLabel(x.label).toLowerCase() !== cleanNewLabel.toLowerCase()
    );
    const merged: MonthMapping[] = [...withoutOld, normalizedNew];

    // Auto-chain subsequent month mappings: next start = prev end + 1 day (30-day cycle)
    const indexed = merged
      .map(item => ({ item: { ...item }, idx: getMappingMonthIndex(item) }))
      .filter((entry): entry is { item: MonthMapping; idx: number } => entry.idx !== null)
      .sort((a, b) => a.idx - b.idx);

    const savedPos = indexed.findIndex(entry => entry.item.id === normalizedNew.id);
    if (savedPos !== -1) {
      for (let i = savedPos; i < indexed.length - 1; i++) {
        const curr = indexed[i];
        const next = indexed[i + 1];
        if (next.idx !== curr.idx + 1) break;
        const expectedNextStart = addDaysIso(curr.item.endDate, 1);
        if (next.item.startDate !== expectedNextStart) {
          next.item.startDate = expectedNextStart;
          next.item.endDate = addDaysIso(expectedNextStart, 29);
        } else {
          break;
        }
      }
      const updatedById = new Map(indexed.map(e => [e.item.id, e.item]));
      saveMonthMappings(merged.map(item => updatedById.get(item.id) || item));
      return;
    }

    saveMonthMappings(merged);
  }, [monthMappings, saveMonthMappings]);

  const handleDeleteMonthMapping = useCallback((id: string) => {
    saveMonthMappings(monthMappings.filter(x => x.id !== id));
  }, [monthMappings, saveMonthMappings]);

  const handleManualCheckUpdates = useCallback(() => {
    void handleCheckForUpdates(true);
  }, [handleCheckForUpdates]);

  const handleOpenCreateUserModal = useCallback(() => {
    setShowCreateUserModal(true);
  }, []);

  const handleOpenSettingsTab = useCallback(() => {
    setActiveTab('settings');
  }, []);

  const handleManualSyncUsers = useCallback(() => {
    setUserSyncStatus(prev => ({ ...prev, loading: true, error: null }));
    fetchSheetApi(`/api/sheet-proxy?action=getusers&fast=1&fresh=1`, undefined, 8000)
      .then(async res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (data && Array.isArray(data.users) && data.users.length > 0) {
          const prevSnapshot = usersRef.current;
          const pendingDeleteUsernames = getDeletedUsernamesSet();
          const mapped = data.users
            .map((rawU: any) =>
              mapUserFromSheet(rawU, prevSnapshot, currentTab, transactions.length)
            )
            .filter((u: AppUser) => !pendingDeleteUsernames.has(u.username.trim().toLowerCase()));
          if (!mapped.some((u: AppUser) => u.username.toLowerCase() === 'abujar287')) {
            const superAdminRecordCount = currentTab === 'abujar287' ? transactions.length : (DEFAULT_SUPERADMIN_USER.recordCount || 0);
            mapped.unshift({ ...DEFAULT_SUPERADMIN_USER, recordCount: superAdminRecordCount });
          }
          setUsers(mapped);
          try {
            localStorage.setItem('app_registered_users_v2', JSON.stringify(mapped));
          } catch {}
          if (mapped.length > 0) {
            refreshMissingUserRecordCounts(mapped, currentTab, transactions.length, true);
          }
          setUserSyncStatus({ loading: false, error: null, lastSuccess: new Date().toLocaleTimeString() });
          showToast(t('User list refreshed from Sheet AL:AQ!', 'শিট AL:AQ থেকে ইউজার রিফ্রেশ সম্পন্ন!'), 'success');
        } else if (data && data.needsDeployUpdate) {
          setUserSyncStatus({
            loading: false,
            error: 'Apps Script deployment needs update (Deploy > Manage deployments > Edit > New version)',
            lastSuccess: null
          });
          showToast(t('Deploy new version in Apps Script to refresh users', 'ইউজার পেতে Apps Script এ New version দিয়ে Deploy করুন'), 'info');
        } else {
          setUserSyncStatus({ loading: false, error: null, lastSuccess: new Date().toLocaleTimeString() });
          showToast(t('No additional users found in AL:AQ', 'AL:AQ তে অতিরিক্ত ইউজার পাওয়া যায়নি'), 'info');
        }
      })
      .catch(err => {
        console.warn('Manual refresh error:', err);
        setUserSyncStatus(prev => ({ ...prev, loading: false, error: err.message }));
        showToast(t('Refresh failed', 'রিফ্রেশ ব্যর্থ হয়েছে'), 'error');
      });
  }, [currentTab, getDeletedUsernamesSet, mapUserFromSheet, refreshMissingUserRecordCounts, showToast, t, transactions.length]);

  const handleOpenAppsScriptModal = useCallback(() => {
    setShowAppsScriptModal(true);
  }, []);

  const handleDefaultMonthClick = useCallback((defMonth: string) => {
    if (selectedMonth !== defMonth) {
      setSelectedMonth(defMonth);
      setGlobalFilterMode('month');
      setActiveTab('summary');
    } else if (activeTab !== 'summary') {
      setActiveTab('summary');
    } else if (allowedTabs.includes('settings')) {
      setActiveTab('settings');
    }
  }, [activeTab, allowedTabs, selectedMonth]);

  // ----------------------------------------------------
  // RENDER: LOGIN
  // ----------------------------------------------------
  if (!isAuthenticated || !currentUser) {
    return (
      <div className="min-h-screen bg-[#121417] bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.05),transparent_65%)] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#1B1F26]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-8 shadow-2xl shadow-black/50 text-zinc-100 animate-scaleUp">
          <div className="text-center mb-6">
            <img src="/logo-header.png" alt="হাত খরচ Logo" width={96} height={96} decoding="async" className="w-24 h-24 mx-auto mb-3 object-contain rounded-2xl shadow-md border border-white/10 bg-white/[0.04]" />
            <h1 className="text-2xl font-extrabold text-zinc-100">হাত খরচ</h1>
            <p className="text-xs text-zinc-400 mt-1">Smart Expense, Task Reminder & Budget Manager</p>
          </div>
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <input
              type="text"
              value={loginUsername}
              onChange={e => setLoginUsername(e.target.value)}
              placeholder="Enter your username"
              className="w-full p-3 bg-white/[0.04] border border-white/10 text-zinc-100 rounded-xl focus:outline-none focus:bg-white/[0.07] focus:border-white/40 focus:ring-2 focus:ring-white/15 placeholder:text-zinc-500 font-medium"
              required
            />
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={loginPassword}
                onChange={e => setLoginPassword(e.target.value)}
                placeholder="Password"
                className="w-full p-3 bg-white/[0.04] border border-white/10 text-zinc-100 rounded-xl focus:outline-none focus:bg-white/[0.07] focus:border-white/40 focus:ring-2 focus:ring-white/15 placeholder:text-zinc-500 font-medium pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Remember Me / Save Login Info Checkbox */}
            <div className="flex items-center justify-between text-xs px-1 text-zinc-400">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberLogin}
                  onChange={e => setRememberLogin(e.target.checked)}
                  className="w-4 h-4 rounded border-white/20 bg-white/5 text-white focus:ring-white/30 accent-white cursor-pointer"
                />
                <span>{lang === 'en' ? 'Save Login Info (Remember Me)' : 'লগইন সেভ রাখুন (Remember Me)'}</span>
              </label>
            </div>

            {loginError && <p className="text-rose-400 text-xs font-semibold">{loginError}</p>}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSelfSignupModal(true)}
                className="flex-1 py-3 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-xl font-bold cursor-pointer transition-colors text-xs text-center"
              >
                {lang === 'en' ? 'Create Account' : 'একাউন্ট তৈরি করুন'}
              </button>
              <button
                type="submit"
                disabled={isLoggingIn}
                className="flex-1 py-3 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl font-bold cursor-pointer transition-colors shadow-md text-sm text-center"
              >
                {isLoggingIn ? (lang === 'en' ? 'Logging in...' : 'লগইন হচ্ছে...') : (lang === 'en' ? 'Sign In' : 'লগইন')}
              </button>
            </div>
          </form>
        </div>

        {/* Self Signup Modal (lazy-loaded on demand) */}
        {showSelfSignupModal && (
          <Suspense fallback={null}>
            <SelfSignupModal
              isOpen={showSelfSignupModal}
              onClose={() => setShowSelfSignupModal(false)}
              onSignup={handleSelfSignupSubmit}
              lang={lang}
              t={t}
            />
          </Suspense>
        )}
      </div>
    );
  }

  // ----------------------------------------------------
  // RENDER: APP
  // ----------------------------------------------------
  return (
    <LazyMotion features={loadMotionFeatures}>
    <MotionConfig reducedMotion="user">
    <div className="fixed inset-0 h-full w-full overflow-hidden bg-[#121417] bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.04),transparent_65%)] flex flex-col items-center">
      <div className="w-full flex flex-col h-full bg-transparent relative overflow-hidden">
        
        <AnimatePresence>
          {toast.show && (
            <m.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              data-theme-toast={
                toast.type === 'expense'
                  ? 'expense'
                  : toast.type === 'income'
                  ? 'income'
                  : 'default'
              }
              className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 backdrop-blur-xl rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 max-w-[90vw] ${
                toast.type === 'expense'
                  ? 'bg-[#2A1416]/95 border-rose-500/45 text-[#FF7B61] shadow-rose-950/50'
                  : toast.type === 'income'
                  ? 'bg-[#0F2720]/95 border-emerald-500/45 text-emerald-300 shadow-emerald-950/50'
                  : 'bg-[#1E222A]/95 border-white/10 text-zinc-100 shadow-black/50'
              }`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${
                toast.type === 'expense'
                  ? 'bg-[#E04F33]'
                  : toast.type === 'income'
                  ? 'bg-emerald-400'
                  : toast.type === 'error'
                  ? 'bg-rose-400'
                  : toast.type === 'info'
                  ? 'bg-amber-400'
                  : 'bg-current'
              }`} />
              <span className="leading-snug text-center">{toast.message}</span>
            </m.div>
          )}
        </AnimatePresence>

        <Header
          currentUser={currentUser}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          lastSyncTime={lastSyncTime}
          isSyncing={isSyncing}
          onSync={handleSyncCurrentTab}
          viewMode={viewMode}
          t={t}
          lang={lang}
          allowedTabs={allowedTabs}
          selectedMonth={selectedMonth}
          monthMappings={monthMappings}
          dueTodayTask={dueTodayTask}
          onPayTask={handleConvertTaskToExpense}
          onProfileClick={handleOpenProfileModal}
          onOpenScript={(isSuperAdmin || allowedTabs.includes('automation_scripts')) ? handleOpenAppsScriptModal : undefined}
          onCheckForUpdates={handleManualCheckUpdates}
          isCheckingUpdates={isCheckingUpdates}
          onLogout={handleLogout}
          notifications={headerNotifications}
          onNotificationAction={handleNotificationAction}
          isMenuOpen={isMenuOpen}
          onMenuOpenChange={setIsMenuOpen}
          onDefaultMonthClick={handleDefaultMonthClick}
        />

        <main
          id="main-scroll-container"
          ref={mainScrollRef}
          onTouchStart={handleMainTouchStart}
          onTouchMove={handleMainTouchMove}
          onTouchEnd={handleMainTouchEnd}
          onTouchCancel={handleMainTouchEnd}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2.5 pt-2.5 pb-2.5 sm:p-5 md:p-6 bg-transparent w-full [overscroll-behavior-y:contain] [overscroll-behavior-x:none] [touch-action:pan-y] [-webkit-overflow-scrolling:touch] relative"
        >
          <div className="w-full max-w-7xl mx-auto space-y-4">
            <TabErrorBoundary>
            <Suspense
              fallback={
                <div className="py-16 flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-white/15 border-t-white rounded-full animate-spin" />
                </div>
              }
            >
            <m.div
              key={activeTab}
              initial={{ opacity: 0, x: tabDirection * 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              {activeTab === 'summary' && (
                <SummaryTab
                  transactions={effectiveTransactions}
                  selectedMonth={selectedMonth}
                  setSelectedMonth={setSelectedMonth}
                  globalFilterMode={globalFilterMode}
                  setGlobalFilterMode={setGlobalFilterMode}
                  onSelectDate={setSelectedDateModal}
                  onQuickEntry={!isReadOnly && allowedTabs.includes('entry') ? handleQuickEntryFromSummary : undefined}
                  onOpenBudget={allowedTabs.includes('budget') ? handleOpenBudgetFromSummary : undefined}
                  onOpenBajarList={allowedTabs.includes('bajar_list') ? handleOpenBajarListFromSummary : undefined}
                  onOpenMoneyPlant={allowedTabs.includes('money_plant_365') ? handleOpenMoneyPlantFromSummary : undefined}
                  onEdit={setEditingTx}
                  onDelete={setDeletingTx}
                  isReadOnly={isReadOnly}
                  lang={lang}
                  t={t}
                  monthMappings={monthMappings}
                  currentTab={currentTab}
                  budgetVersion={budgetVersion}
                />
              )}

              {activeTab === 'monthly_summary' && (
                <MonthlySummaryTab
                  transactions={effectiveTransactions}
                  monthMappings={monthMappings}
                  onSelectMonth={handleSelectMonthFromSummary}
                  onExportZip={handleOpenExportModal}
                  isExportingZip={isExportingZip}
                  lang={lang}
                  t={t}
                />
              )}

              {activeTab === 'monthly_statement' && (
                <MonthlyStatementTab
                  transactions={effectiveTransactions}
                  monthMappings={monthMappings}
                  selectedMonth={selectedMonth}
                  onSelectMonth={setSelectedMonth}
                  lang={lang}
                  t={t}
                  showToast={showToast}
                />
              )}

              {activeTab === 'entry' && !isReadOnly && (
                <EntryTab
                  entryType={entryType} setEntryType={setEntryType}
                  entryCategory={entryCategory} setEntryCategory={setEntryCategory}
                  entryDate={entryDate} setEntryDate={setEntryDate}
                  entryNote={entryNote} setEntryNote={setEntryNote}
                  calcDisplay={calcDisplay} setCalcDisplay={setCalcDisplay}
                  expenseCategories={expenseCategories} incomeCategories={incomeCategories}
                  transactions={effectiveTransactions}
                  onReorderCategories={handleUpdateCategories}
                  onOpenCategoryManager={handleOpenCategoryManager}
                  onSubmit={handleSaveTransaction} isSubmitting={isSubmitting}
                  lang={lang} t={t}
                />
              )}

              {activeTab === 'details' && (
                <DetailsTab
                  transactions={filteredTransactions} currentUser={currentUser}
                  onEdit={setEditingTx} onDelete={setDeletingTx}
                  isReadOnly={isReadOnly} lang={lang} t={t}
                />
              )}

              {activeTab === 'lifetime_details' && (
                <DetailsTab
                  transactions={effectiveTransactions} currentUser={currentUser}
                  onEdit={setEditingTx} onDelete={setDeletingTx}
                  isReadOnly={isReadOnly} isLifetime lang={lang} t={t}
                />
              )}

              {activeTab === 'bajar_list' && (
                <BajarListTab
                  items={bajarItems}
                  onChangeItems={handleChangeBajarItems}
                  customCatalog={bajarCustomCatalog}
                  onChangeCustomCatalog={handleChangeBajarCustomCatalog}
                  onPayBajarList={handlePayBajarList}
                  expenseCategories={expenseCategories}
                  currentTab={currentTab}
                  isReadOnly={isReadOnly}
                  lang={lang}
                  t={t}
                  showToast={showToast}
                />
              )}

              {activeTab === 'budget' && (
                <BudgetTab
                  expenseCategories={expenseCategories}
                  incomeCategories={incomeCategories}
                  transactions={transactions}
                  selectedMonth={selectedMonth} setSelectedMonth={setSelectedMonth}
                  lang={lang} t={t} currentTab={currentTab} monthMappings={monthMappings}
                  onSaveBudget={handleSaveBudget}
                />
              )}

              {activeTab === 'upcoming_cost' && (
                <UpcomingCostTab
                  tasks={tasks}
                  onAddTask={handleAddTask}
                  onUpdateTask={handleUpdateTask}
                  onDeleteTask={handleDeleteTask}
                  onConvertTaskToExpense={handleConvertTaskToExpense}
                  t={t}
                  showToast={showToast}
                  currentUser={currentUser}
                  categories={expenseCategories}
                  lang={lang}
                />
              )}

              {activeTab === 'upcoming_3_month' && (isSuperAdmin || allowedTabs.includes('upcoming_3_month')) && (
                <Upcoming3MonthTab
                  expenseCategories={expenseCategories}
                  monthMappings={monthMappings}
                  transactions={effectiveTransactions}
                  selectedMonth={selectedMonth}
                  currentTab={currentTab}
                  remotePlan={upcoming3MonthRemotePlan}
                  remotePlanVersion={upcoming3MonthVersion}
                  onSyncPlan={handleSaveUpcoming3Month}
                  remoteBouGift={bouGiftRemote}
                  remoteBouGiftVersion={bouGiftVersion}
                  onSaveBouGift={handleSaveBouGift}
                  isSimplified={!isSuperAdmin}
                  isReadOnly={isReadOnly}
                  lang={lang}
                  t={t}
                />
              )}



              {activeTab === 'users' && (isSuperAdmin || allowedTabs.includes('users')) && (
                previewNonAdminForecast ? (
                  <Upcoming3MonthTab
                    key="non-admin-forecast-preview"
                    expenseCategories={expenseCategories}
                    monthMappings={monthMappings}
                    transactions={effectiveTransactions}
                    selectedMonth={selectedMonth}
                    currentTab={currentTab}
                    remotePlan={upcoming3MonthRemotePlan}
                    remotePlanVersion={upcoming3MonthVersion}
                    onSyncPlan={async () => true}
                    remoteBouGift={bouGiftRemote}
                    remoteBouGiftVersion={bouGiftVersion}
                    onSaveBouGift={async () => true}
                    isSimplified
                    isPreview
                    onClosePreview={() => setPreviewNonAdminForecast(false)}
                    lang={lang}
                    t={t}
                  />
                ) : (
                  <UsersTab
                    currentUser={currentUser}
                    users={users}
                    onOpenCreateUserModal={handleOpenCreateUserModal}
                    onOpenEditUserModal={setEditingUser}
                    onRequestDeleteUser={setUserToDelete}
                    onToggleActiveUser={handleToggleActiveUser}
                    syncStatus={userSyncStatus}
                    pendingSheetDeletesCount={pendingSheetDeletedUsers.length}
                    onRetrySheetDeletes={handleRetryPendingSheetUserDeletes}
                    onOpenSettings={handleOpenSettingsTab}
                    onManualSync={handleManualSyncUsers}
                    onPreviewNonAdminForecast={() => setPreviewNonAdminForecast(true)}
                    t={t}
                  />
                )
              )}

              {activeTab === 'settings' && (
                <SettingsTab
                  currentUser={currentUser}
                  transactions={transactions}
                  lang={lang}
                  t={t}
                  selectedMonth={selectedMonth}
                  monthMappings={monthMappings}
                  onAddMonthMapping={handleAddMonthMapping}
                  onDeleteMonthMapping={handleDeleteMonthMapping}
                  onSetDefaultMonth={handleSetDefaultMonth}
                  onCheckForUpdates={handleManualCheckUpdates}
                  isCheckingUpdates={isCheckingUpdates}
                  appLastUpdateTime={appLastUpdateTime}
                />
              )}

              {activeTab === 'pocket_audit' && (
                <PocketAuditTab
                  currentUser={currentUser}
                  transactions={effectiveTransactions}
                  selectedMonth={selectedMonth}
                  monthMappings={monthMappings}
                  lang={lang}
                  t={t}
                  pocketAuditMap={pocketAuditMap}
                  pocketAuditVersion={pocketAuditVersion}
                  onSavePocketAudit={handleSavePocketAudit}
                />
              )}

              {activeTab === 'money_plant_365' && (
                <MoneyPlant365Tab
                  transactions={effectiveTransactions}
                  moneyPlantData={moneyPlantData}
                  currentTab={currentTab}
                  expenseCategories={expenseCategories}
                  onPayDay={handlePayMoneyPlantDay}
                  onUndoPaidDay={handleUndoMoneyPlantDay}
                  onSavingsLoan={isReadOnly ? undefined : handleSavingsLoanAction}
                  startDate={moneyPlantStartDate}
                  isStartDateFixed={isMoneyPlantStartDateFixed}
                  onStartDateChange={isReadOnly ? undefined : handleSaveMoneyPlantStartDate}
                  isReadOnly={isReadOnly}
                  lang={lang}
                  t={t}
                />
              )}

              {activeTab === 'theme' && allowedTabs.includes('theme') && (
                <ThemeTab
                  lang={lang}
                  t={t}
                />
              )}
            </m.div>
            </Suspense>
            </TabErrorBoundary>
          </div>
        </main>

        <nav className="shrink-0 relative z-40 w-full overflow-x-clip bg-transparent select-none">
          <div className="relative w-full h-[54px] sm:h-[58px]">
            {/* Compact seamless curved U-notch dock background */}
            {footerNavConfig.showCenterEntry ? (
              <div className="pointer-events-none absolute inset-0 flex items-stretch overflow-hidden rounded-t-[20px]">
                <div className="flex-1 bg-[#131926] border-t border-l border-white/[0.11] rounded-tl-[20px] -mr-[1px]" />
                <svg
                  width="96"
                  height="56"
                  viewBox="0 0 96 56"
                  preserveAspectRatio="none"
                  fill="none"
                  className="w-[88px] sm:w-[96px] h-[54px] sm:h-[58px] shrink-0 block"
                  aria-hidden="true"
                >
                  <path
                    data-theme-dock-notch="true"
                    d="M 0 0.5 C 12 0.5, 16 11, 22 19.5 C 29 29.5, 38 33, 48 33 C 58 33, 67 29.5, 74 19.5 C 80 11, 84 0.5, 96 0.5 L 96 56 L 0 56 Z"
                    fill="#131926"
                  />
                  <path
                    data-theme-dock-stroke="true"
                    d="M 0 0.5 C 12 0.5, 16 11, 22 19.5 C 29 29.5, 38 33, 48 33 C 58 33, 67 29.5, 74 19.5 C 80 11, 84 0.5, 96 0.5"
                    stroke="rgba(255, 255, 255, 0.11)"
                    strokeWidth="1"
                  />
                </svg>
                <div className="flex-1 bg-[#131926] border-t border-r border-white/[0.11] rounded-tr-[20px] -ml-[1px]" />
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-0 bg-[#131926] border-t border-white/[0.11] rounded-t-[20px]" />
            )}

            <div
              className={`w-full max-w-3xl lg:max-w-4xl mx-auto px-1 sm:px-4 h-[54px] sm:h-[58px] relative z-10 ${
                footerNavConfig.showCenterEntry
                  ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_52px_minmax(0,1fr)_minmax(0,1fr)] min-[400px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_58px_minmax(0,1fr)_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_88px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-0 sm:gap-0.5'
                  : 'flex items-center justify-around gap-1'
              }`}
            >
              {footerNavConfig.footerItems.map(item => {
                const isActive = activeTab === item.id;
                const isEntry = item.id === 'entry';

                if (isEntry) {
                  return (
                    <div key={item.id} className="flex items-center justify-center relative h-full">
                      <m.button
                        type="button"
                        data-theme-fab="true"
                        whileTap={{ scale: 0.92 }}
                        title={item.title}
                        aria-label={item.title}
                        onPointerDown={() => preloadAppTab(item.id)}
                        onMouseEnter={() => preloadAppTab(item.id)}
                        onFocus={() => preloadAppTab(item.id)}
                        onClick={() => handleSelectFooterTab(item.id)}
                        className={`relative -top-[17px] sm:-top-[19px] w-[44px] h-[44px] sm:w-[48px] sm:h-[48px] rounded-full bg-gradient-to-br from-[#4FA8FF] via-[#4D79FF] to-[#5F4DFF] text-white flex items-center justify-center cursor-pointer transition-all duration-150 ${
                          isActive
                            ? 'ring-[3px] ring-sky-200/85 scale-[1.06] shadow-[0_0_24px_rgba(56,189,248,0.65),0_6px_20px_rgba(79,130,255,0.6)] brightness-110'
                            : 'ring-1 ring-white/25 shadow-[0_4px_16px_rgba(79,130,255,0.4)] hover:brightness-110'
                        }`}
                      >
                        <Plus className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.4] shrink-0" />
                      </m.button>
                    </div>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    data-theme-dock-tab={isActive ? 'active' : 'inactive'}
                    title={item.title}
                    aria-label={item.title}
                    aria-current={isActive ? 'page' : undefined}
                    onPointerDown={() => preloadAppTab(item.id)}
                    onMouseEnter={() => preloadAppTab(item.id)}
                    onFocus={() => preloadAppTab(item.id)}
                    onClick={() => handleSelectFooterTab(item.id)}
                    className={`relative w-full min-w-0 max-w-full flex flex-col items-center justify-center h-[44px] sm:h-[46px] py-1 px-0.5 sm:px-2.5 rounded-xl cursor-pointer active:scale-95 transition-all duration-150 border ${
                      isActive
                        ? 'bg-gradient-to-b from-sky-400/32 via-blue-500/26 to-indigo-600/22 border-sky-300/55 shadow-[0_2px_10px_rgba(56,189,248,0.24),inset_0_1px_0_rgba(255,255,255,0.28)]'
                        : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                    }`}
                  >
                    {isActive && (
                      <span
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-full bg-gradient-to-r from-cyan-300 via-sky-200 to-blue-400 shadow-[0_0_8px_rgba(125,211,252,0.85)]"
                        style={{
                          background: 'var(--theme-accent, linear-gradient(to right, #67E8F9, #BAE6FD, #60A5FA))',
                          boxShadow: '0 0 8px var(--theme-accent-soft, rgba(125, 211, 252, 0.85))'
                        }}
                      />
                    )}
                    <div
                      className={`relative flex items-center justify-center transition-all duration-150 ${
                        isActive
                          ? 'opacity-100 scale-110 -translate-y-[1px] drop-shadow-[0_2px_8px_rgba(56,189,248,0.55)]'
                          : 'opacity-50 scale-95 hover:opacity-85'
                      }`}
                    >
                      {item.renderIcon(isActive)}
                      {item.id === 'upcoming_cost' && taskDueCount > 0 && (
                        <span
                          className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full z-20"
                          style={{
                            backgroundColor: 'var(--theme-expense, #FF6B4A)',
                            boxShadow: '0 0 0 2px var(--theme-dock-bg, #131926)'
                          }}
                        />
                      )}
                    </div>

                    <span className={`whitespace-nowrap text-[8px] min-[355px]:text-[8.8px] min-[390px]:text-[9.5px] min-[430px]:text-[10.5px] sm:text-[11.5px] mt-[3px] tracking-[-0.03em] sm:tracking-tight leading-none transition-colors duration-150 ${
                      isActive
                        ? 'text-sky-50 font-bold drop-shadow-[0_1px_4px_rgba(56,189,248,0.45)]'
                        : 'text-[#7A8AA6] font-medium'
                    }`}>
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="pb-safe-edge bg-[#131926] w-full" />
        </nav>
      </div>

      {/* MODALS (lazy-loaded on demand & prefetched in idle time) */}
      <Suspense fallback={null}>
        {selectedDateModal && (
          <DayDetailsModal dateStr={selectedDateModal} transactions={effectiveTransactions} onClose={() => setSelectedDateModal(null)} onEdit={setEditingTx} onDelete={setDeletingTx} isReadOnly={isReadOnly} lang={lang} t={t} />
        )}
        {editingTx && (
          <EditTransactionModal tx={editingTx} onClose={() => setEditingTx(null)} onSave={handleUpdateTransaction} expenseCategories={expenseCategories} incomeCategories={incomeCategories} lang={lang} t={t} />
        )}
        {deletingTx && (
          <DeleteConfirmModal tx={deletingTx} onClose={() => setDeletingTx(null)} onConfirm={handleConfirmDelete} isDeleting={isDeleting} lang={lang} t={t} />
        )}
        {showCreateUserModal && (
          <CreateUserModal isOpen={showCreateUserModal} onClose={() => setShowCreateUserModal(false)} onCreate={handleCreateUser} lang={lang} t={t} />
        )}
        {userToDelete && (
          <DeleteUserModal user={userToDelete} onClose={() => setUserToDelete(null)} onConfirm={handleConfirmDeleteUser} lang={lang} t={t} />
        )}
        {showAddCatModal && (
          <AddCategoryModal isOpen={showAddCatModal} type={catModalType} onClose={() => setShowAddCatModal(false)} onAdd={handleAddCategory} lang={lang} t={t} />
        )}
        {showCategoryManager && (
          <CategoryManagerModal isOpen={showCategoryManager} onClose={() => setShowCategoryManager(false)} expenseCategories={expenseCategories} incomeCategories={incomeCategories} onUpdateCategories={handleUpdateCategories} onOpenAddModal={t => { setCatModalType(t); setShowAddCatModal(true); }} lang={lang} t={t} />
        )}
        {showExportModal && (
          <ExportMonthModal isOpen={showExportModal} onClose={() => setShowExportModal(false)} onExport={handlePerformExportZip} currentMonth={selectedMonth} monthMappings={monthMappings} lang={lang} t={t} />
        )}
        {showMobileModal && (
          <MobileInstallModal isOpen={showMobileModal} onClose={() => setShowMobileModal(false)} isInstallable={isInstallable} onInstall={install} lang={lang} t={t} />
        )}
        {editingUser !== null && (
          <EditProfileModal user={editingUser} isOpen={editingUser !== null} onClose={() => setEditingUser(null)} onSave={handleSaveProfile} isAdmin={isSuperAdmin || currentUser?.role === 'admin'} lang={lang} t={t} />
        )}
        {showExitModal && (
          <ExitConfirmModal isOpen={showExitModal} onClose={handleCloseExitModal} onConfirm={handleConfirmExit} lang={lang} t={t} />
        )}
        {showProfileModal && (
          <UserProfileModal user={currentUser} isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} lang={lang} t={t} onLogout={handleLogout} />
        )}
        {(isSuperAdmin || allowedTabs.includes('automation_scripts')) && showAppsScriptModal && (
          <AppsScriptModal
            isOpen={showAppsScriptModal}
            onClose={() => setShowAppsScriptModal(false)}
            lang={lang}
            t={t}
          />
        )}
        {showUpdateModal && (
          <AppUpdateModal
            isOpen={showUpdateModal}
            onClose={() => {
              if (updateInfoModal?.latestSha || updateInfoModal?.releaseUpdatedAt) {
                const sha = updateInfoModal.latestSha;
                const relAt = updateInfoModal.releaseUpdatedAt;
                void loadUpdateChecker().then(uc => uc.recordUpdateDismissed(sha, relAt)).catch(() => {});
              }
              setUpdateAutoStart(false);
              setShowUpdateModal(false);
            }}
            updateInfo={updateInfoModal}
            autoStartDownload={updateAutoStart}
            t={t}
          />
        )}
      </Suspense>

      {isAppExited && (
        <div className="fixed inset-0 z-[9999999] bg-[#121417]/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center animate-fadeIn text-zinc-100">
          <div className="w-16 h-16 rounded-full bg-[#1C2027] border border-white/10 flex items-center justify-center mb-4 shadow-xl">
            <Lock className="w-8 h-8 text-rose-400" />
          </div>
          <h2 className="text-xl font-bold text-zinc-100 mb-1">
            {t('হাত খরচ Closed', 'অ্যাপস বন্ধ করা হয়েছে')}
          </h2>
          <p className="text-xs text-zinc-400 mb-6 max-w-xs leading-relaxed">
            {t('You have exited the application. You can close this tab or tap below to reopen.', 'আপনি নিশ্চিতভাবে অ্যাপস থেকে বের হয়ে গেছেন। এই ব্রাউজার ট্যাবটি বন্ধ করতে পারেন অথবা পুনরায় অ্যাপে প্রবেশ করতে পারেন।')}
          </p>
          <button
            onClick={() => {
              setIsAppExited(false);
              window.location.reload();
            }}
            className="px-6 py-2.5 bg-white hover:bg-zinc-200 text-zinc-950 font-bold rounded-xl shadow-md cursor-pointer transition-all active:scale-95 text-xs"
          >
            {t('Reopen হাত খরচ', 'পুনরায় অ্যাপে প্রবেশ করুন')}
          </button>
        </div>
      )}
    </div>
    </MotionConfig>
    </LazyMotion>
  );
}
