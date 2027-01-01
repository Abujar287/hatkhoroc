import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import {
  User,
  Calendar,
  Trash2,
  Plus,
  Edit3,
  ChevronDown,
  ChevronUp,
  X
} from 'lucide-react';
import { AppUser, Transaction } from '../types';
import { getAppLastUpdateTime, getDisplayAppVersion, getNativeInstalledInfo, getPreviousAppVersion, getLatestPushDateTime } from '../utils/updateChecker';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import {
  normalizeDate,
  formatNumberLocale,
  formatCleanDateTime,
  formatDateShortDemo,
  cleanMappingLabel,
  findMonthMapping,
  addDaysIso,
  getDaysBetweenInclusive,
  getMappingMonthIndex,
  monthLabelFromIndex
} from '../utils/dateUtils';

interface SettingsTabProps {
  currentUser: AppUser | null;
  transactions: Transaction[];
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  selectedMonth: string;
  monthMappings: import('../types').MonthMapping[];
  onAddMonthMapping: (mapping: import('../types').MonthMapping) => void;
  onDeleteMonthMapping: (id: string) => void;
  onSetDefaultMonth?: (monthLabel: string) => void;
  onCheckForUpdates?: () => void;
  isCheckingUpdates?: boolean;
  appLastUpdateTime?: string;
}

const getRoleLabel = (role?: string) => {
  switch (role) {
    case 'super_admin': return 'Super Admin';
    case 'super_admin_2': return 'Super Admin (Viewer)';
    case 'admin': return 'Admin';
    case 'senior_member': return 'Senior Member';
    case 'member': return 'Member';
    default: return 'User';
  }
};

export const SettingsTab: React.FC<SettingsTabProps> = React.memo(({
  currentUser,
  transactions,
  lang,
  t,
  selectedMonth,
  monthMappings,
  onAddMonthMapping,
  onDeleteMonthMapping,
  onSetDefaultMonth,
  onCheckForUpdates,
  isCheckingUpdates = false,
  appLastUpdateTime
}) => {
  const [currentAppUpdateTime, setCurrentAppUpdateTime] = useState<string>(() => getAppLastUpdateTime());
  const [currentAppVersion, setCurrentAppVersion] = useState<string>(() => getDisplayAppVersion());

  useEffect(() => {
    setCurrentAppUpdateTime(getAppLastUpdateTime());
    setCurrentAppVersion(getDisplayAppVersion());
    void getNativeInstalledInfo().then(() => {
      setCurrentAppVersion(getDisplayAppVersion());
    });
  }, [selectedMonth, transactions.length, appLastUpdateTime]);

  // Custom Month Mapping State
  const [isMonthMappingExpanded, setIsMonthMappingExpanded] = useState(true);
  const [isAddingMapping, setIsAddingMapping] = useState(false);
  const [editingMappingId, setEditingMappingId] = useState<string | null>(null);
  const [deletingMapping, setDeletingMapping] = useState<import('../types').MonthMapping | null>(null);
  const [newMappingLabel, setNewMappingLabel] = useState('');
  const [newMappingStart, setNewMappingStart] = useState('');
  const [newMappingEnd, setNewMappingEnd] = useState('');
  const [newMappingBudget, setNewMappingBudget] = useState('');
  const [newMappingIsDefault, setNewMappingIsDefault] = useState(false);
  const [mappingError, setMappingError] = useState('');
  const startDateInputRef = useRef<HTMLInputElement | null>(null);
  const endDateInputRef = useRef<HTMLInputElement | null>(null);

  const handleCloseMappingModal = () => {
    setIsAddingMapping(false);
    setEditingMappingId(null);
    setMappingError('');
  };

  const handleOpenAddMapping = () => {
    setMappingError('');
    setEditingMappingId(null);

    // Auto-continue from the latest existing month mapping (next day start, 30-day cycle)
    const indexed = monthMappings
      .map(item => ({ item, idx: getMappingMonthIndex(item) }))
      .filter((entry): entry is { item: import('../types').MonthMapping; idx: number } => entry.idx !== null)
      .sort((a, b) => a.idx - b.idx);

    const latest = indexed.length > 0 ? indexed[indexed.length - 1] : null;
    if (latest) {
      const autoStart = addDaysIso(latest.item.endDate, 1);
      const autoEnd = addDaysIso(autoStart, 29);
      setNewMappingLabel(monthLabelFromIndex(latest.idx + 1));
      setNewMappingStart(autoStart);
      setNewMappingEnd(autoEnd);
    } else {
      const today = normalizeDate(new Date());
      setNewMappingLabel('');
      setNewMappingStart(today);
      setNewMappingEnd(addDaysIso(today, 29));
    }

    setNewMappingBudget('');
    setNewMappingIsDefault(false);
    setIsAddingMapping(true);
  };

  const handleStartEditMapping = (m: import('../types').MonthMapping) => {
    setMappingError('');
    setEditingMappingId(m.id);
    setNewMappingLabel(m.label);
    setNewMappingStart(normalizeDate(m.startDate));
    setNewMappingEnd(normalizeDate(m.endDate));
    setNewMappingBudget(m.budget ? String(m.budget) : '');
    setNewMappingIsDefault(Boolean(m.isDefault));
    setIsAddingMapping(true);
  };

  const handleStartDateChange = (nextStart: string) => {
    setNewMappingStart(nextStart);
    if (!nextStart) return;
    if (!editingMappingId || !newMappingEnd || newMappingEnd < nextStart) {
      setNewMappingEnd(addDaysIso(nextStart, 29));
    }
  };

  const handleConfirmDeleteMapping = () => {
    if (!deletingMapping) return;
    onDeleteMonthMapping(deletingMapping.id);
    setDeletingMapping(null);
  };

  const handleSaveOrUpdateMapping = () => {
    if (!newMappingLabel.trim() || !newMappingStart || !newMappingEnd) {
      setMappingError(t('Please fill all fields for custom month', 'সবগুলো ঘর পূরণ করুন'));
      return;
    }
    const cleanStart = normalizeDate(newMappingStart);
    const cleanEnd = normalizeDate(newMappingEnd);
    if (cleanEnd < cleanStart) {
      setMappingError(t('End date must be on or after start date', 'শেষের তারিখ শুরুর তারিখের সমান বা পরে হতে হবে'));
      return;
    }
    setMappingError('');
    const cleanLabel = cleanMappingLabel(newMappingLabel) || newMappingLabel.trim();
    const budgetNum = parseFloat(newMappingBudget);
    
    onAddMonthMapping({
      id: editingMappingId || Date.now().toString(),
      label: cleanLabel,
      startDate: cleanStart,
      endDate: cleanEnd,
      isDefault: newMappingIsDefault,
      budget: !isNaN(budgetNum) && budgetNum > 0 ? budgetNum : undefined
    });

    setNewMappingLabel('');
    setNewMappingStart('');
    setNewMappingEnd('');
    setNewMappingBudget('');
    setNewMappingIsDefault(false);
    setIsAddingMapping(false);
    setEditingMappingId(null);
  };

  // Always show Default month & next 2 months (total 3 months) in Month Mapping UI
  // All older/other month mappings remain preserved in Google Sheet & app state
  const { visibleMonthMappings, hiddenMappingsCount } = useMemo(() => {
    const defaultMapping =
      monthMappings.find(m => m.isDefault) ||
      findMonthMapping(monthMappings, selectedMonth);

    const now = new Date();
    const fallbackTotal = now.getFullYear() * 12 + now.getMonth();
    const anchorTotal = getMappingMonthIndex(defaultMapping) ?? fallbackTotal;
    const minMonth = anchorTotal;
    const maxMonth = anchorTotal + 2;

    const filtered = monthMappings
      .filter(m => {
        const total = getMappingMonthIndex(m);
        if (total === null) return false;
        return total >= minMonth && total <= maxMonth;
      })
      .sort((a, b) => (getMappingMonthIndex(a) ?? 0) - (getMappingMonthIndex(b) ?? 0));

    return {
      visibleMonthMappings: filtered,
      hiddenMappingsCount: Math.max(0, monthMappings.length - filtered.length)
    };
  }, [monthMappings, selectedMonth]);

  const mappingDayCount = useMemo(() => {
    if (!newMappingStart || !newMappingEnd) return 0;
    return getDaysBetweenInclusive(newMappingStart, newMappingEnd);
  }, [newMappingStart, newMappingEnd]);

  // Full month stats for printing
  const { currentMonthPrefix, monthTransactions, monthInc, monthExp, monthNet } = useMemo(() => {
    const prefix = normalizeDate(new Date()).slice(0, 7);
    const list = transactions.filter(tx => normalizeDate(tx.date).startsWith(prefix));
    let inc = 0;
    let exp = 0;
    for (let i = 0; i < list.length; i++) {
      const tx = list[i];
      const val = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
      if (tx.type === 'Income') inc += val;
      else if (tx.type === 'Expense') exp += val;
    }
    return {
      currentMonthPrefix: prefix,
      monthTransactions: list,
      monthInc: inc,
      monthExp: exp,
      monthNet: inc - exp
    };
  }, [transactions]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 pb-16 animate-fadeIn px-1 sm:px-3">
      {/* 1. MONTH MAPPING (DROPDOWN ACCORDION) */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden transition-all">
        {/* Accordion Header - Click to expand/collapse */}
        <div
          onClick={() => setIsMonthMappingExpanded(!isMonthMappingExpanded)}
          className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between cursor-pointer hover:bg-white/[0.04] transition-colors select-none"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-white/10 text-white flex items-center justify-center border border-white/20 shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs sm:text-[13px] font-extrabold text-zinc-100 tracking-tight truncate">
                  Month Mapping
                </h3>
                {selectedMonth && (
                  <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-white/10 text-white border border-white/20 shrink-0">
                    {selectedMonth}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-zinc-400 font-medium truncate">
                {isMonthMappingExpanded
                  ? t('Default & next 2 months', 'ডিফল্ট ও পরবর্তী ২ মাস')
                  : t('Click to view month ranges', 'মাস রেঞ্জ দেখতে ক্লিক করুন')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsMonthMappingExpanded(!isMonthMappingExpanded);
              }}
              className="p-1.5 text-zinc-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] rounded-lg transition-all cursor-pointer border border-white/10"
              title={isMonthMappingExpanded ? t('Collapse', 'হাইড করুন') : t('Expand', 'দেখুন')}
            >
              {isMonthMappingExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 text-white" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsable Content Body */}
        <AnimatePresence initial={false}>
        {isMonthMappingExpanded && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-white/[0.08]"
          >
          <div className="px-3 py-2.5 sm:px-4 sm:py-3 space-y-2">
            {/* Top Action Bar inside Accordion: Add Range Button */}
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                {t('Month Mappings List', 'মাস ম্যাপিং তালিকা')}
              </span>
              <button
                type="button"
                onClick={handleOpenAddMapping}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-all shadow-sm bg-white hover:bg-zinc-200 text-zinc-950"
              >
                <Plus className="w-3 h-3" />
                <span>{t('Add Range', 'রেঞ্জ যুক্ত করুন')}</span>
              </button>
            </div>

            {/* Compact List of Mappings (Always Default + Next 2 months) */}
            <div>
              {visibleMonthMappings.length === 0 ? (
                <div className="py-3 text-center text-[11px] text-zinc-500 italic">
                  {t('No month mappings found.', 'কোনো মাস রেঞ্জ যোগ করা হয়নি।')}
                </div>
              ) : (
                <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden divide-y divide-white/[0.06]">
                  {visibleMonthMappings.map(m => (
                    <div
                      key={m.id}
                      className={`px-2.5 py-1.5 transition-colors ${
                        m.isDefault ? 'bg-amber-500/[0.08]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      {/* Row 1: Month Name (+ optional Default / Budget) */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[11.5px] font-extrabold text-zinc-100 leading-tight truncate">
                            {m.label}
                          </span>
                          {m.isDefault && (
                            <span className="text-[8.5px] font-black px-1.5 py-[1px] rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 leading-tight shrink-0">
                              ★ Default
                            </span>
                          )}
                        </div>
                        {m.budget !== undefined && Number(m.budget) > 0 && (
                          <span className="text-[9.5px] font-bold text-zinc-300 font-mono shrink-0">
                            {formatNumberLocale(Number(m.budget), lang)}
                          </span>
                        )}
                      </div>

                      {/* Row 2: Date Range (left) + Make Default / Edit / Remove (right) */}
                      <div className="flex items-center justify-between gap-1.5 mt-0.5">
                        <span className="text-[9.5px] text-zinc-400 font-mono font-medium whitespace-nowrap truncate">
                          {formatDateShortDemo(m.startDate, 'en')} ~ {formatDateShortDemo(m.endDate, 'en')}
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          {!m.isDefault && onSetDefaultMonth && (
                            <button
                              type="button"
                              onClick={() => onSetDefaultMonth(m.label)}
                              className="px-1.5 py-[3px] text-[9px] font-bold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 rounded border border-amber-500/25 cursor-pointer transition-all active:scale-95 whitespace-nowrap leading-none"
                            >
                              {t('Make Default', 'ডিফল্ট')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartEditMapping(m)}
                            className="p-1 text-zinc-300 hover:text-white bg-white/[0.06] border border-white/10 rounded cursor-pointer hover:bg-white/[0.12] transition-colors"
                            title={t('Edit', 'এডিট')}
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingMapping(m)}
                            className="p-1 text-rose-400 hover:text-white bg-rose-500/15 border border-rose-500/25 rounded cursor-pointer hover:bg-rose-600 transition-colors"
                            title={t('Remove', 'মুছুন')}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {hiddenMappingsCount > 0 && (
                <p className="text-[9.5px] text-zinc-500 text-center pt-1.5 font-medium">
                  {t(
                    `${hiddenMappingsCount} other month(s) saved in Sheet`,
                    `অন্যান্য ${formatNumberLocale(hiddenMappingsCount, lang)}টি মাস শিটে সংরক্ষিত আছে`
                  )}
                </p>
              )}
            </div>
          </div>
          </m.div>
        )}
        </AnimatePresence>
      </div>

      {/* 2. ACTIVE PROFILE OVERVIEW */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        {/* Active Profile Info Header */}
        <div className="p-4 sm:p-5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white text-zinc-950 border border-white/20 flex items-center justify-center font-black text-lg shadow-sm shrink-0">
              {currentUser?.displayName ? currentUser.displayName.slice(0, 2).toUpperCase() : <User className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-zinc-100 leading-tight">
                  {currentUser?.displayName || 'User'}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-white border border-white/20 whitespace-nowrap">
                  {getRoleLabel(currentUser?.role)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-0.5">
                <span>@{currentUser?.username || 'user'}</span>
                {currentUser?.sheetTab && (
                  <>
                    <span>·</span>
                    <span className="text-zinc-300 font-mono text-[11px]">Tab: {currentUser.sheetTab}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Small Clean Version Footer */}
      <div className="pt-3 pb-6 text-center select-none space-y-0.5">
        <p className="text-xs font-bold text-zinc-400 tracking-wide font-mono">
          হাত খরচ - {currentAppVersion} (Prev: {getPreviousAppVersion()}) · Push: {getLatestPushDateTime()}
        </p>
        <p className="text-[10px] text-zinc-500">
          Smart Personal Expense, Task Reminder & Budget Tracker
        </p>
      </div>

      {/* Printable Full Month Overall Report (Hidden except in print mode) */}
      <div className="hidden print:block printable-container text-slate-900 bg-white p-4">
        <div className="border-b-2 border-slate-900 pb-3 mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
              হাত খরচ - Full Month Overall Report ({currentMonthPrefix})
            </h1>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              User: @{currentUser?.username || 'user'} ({currentUser?.displayName})
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-semibold">Generated: {new Date().toLocaleDateString()}</p>
            <p>{new Date().toLocaleTimeString()}</p>
          </div>
        </div>

        <div className="mb-4">
          <table className="w-full text-xs border border-slate-300">
            <tbody>
              <tr className="border-b border-slate-200">
                <td className="p-2 font-bold bg-slate-100 w-1/4">Total Income</td>
                <td className="p-2 font-bold text-emerald-700">+{formatNumberLocale(monthInc, lang)}</td>
                <td className="p-2 font-bold bg-slate-100 w-1/4">Total Expense</td>
                <td className="p-2 font-bold text-rose-700">-{formatNumberLocale(monthExp, lang)}</td>
              </tr>
              <tr>
                <td className="p-2 font-bold bg-slate-100">Net Balance</td>
                <td className="p-2 font-bold text-slate-900">{monthNet >= 0 ? '+' : ''}{formatNumberLocale(monthNet, lang)}</td>
                <td className="p-2 font-bold bg-slate-100">Total Transactions</td>
                <td className="p-2">{monthTransactions.length} records</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <table className="w-full text-xs border border-slate-300">
            <thead>
              <tr className="bg-slate-100 font-bold border-b border-slate-300">
                <th className="p-1.5 text-left">Date / Time</th>
                <th className="p-1.5 text-center">Type</th>
                <th className="p-1.5 text-left">Category</th>
                <th className="p-1.5 text-left">Note</th>
                <th className="p-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {monthTransactions.map((tx, idx) => (
                <tr key={tx.id ? `set_tx_${tx.id}_${idx}` : `set_tx_idx_${idx}`} className="border-b border-slate-200">
                  <td className="p-1.5 text-[10.5px] whitespace-nowrap">{formatCleanDateTime(tx.datetime || tx.date, lang)}</td>
                  <td className="p-1.5 text-center font-semibold">{tx.type}</td>
                  <td className="p-1.5 font-semibold">{cleanCategoryName(tx.category, lang)}</td>
                  <td className="p-1.5 text-slate-700">{tx.note || '—'}</td>
                  <td className={`p-1.5 text-right font-bold ${tx.type === 'Expense' ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {tx.type === 'Expense' ? '-' : '+'}{formatNumberLocale(Math.abs(tx.value), lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Month Mapping Popup */}
      {isAddingMapping && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
          onClick={handleCloseMappingModal}
        >
          <div
            className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[350px] sm:max-w-[390px] rounded-2xl p-3.5 sm:p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring space-y-3 my-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-white/10 text-white border border-white/20 flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5" />
                </div>
                <h3 className="text-xs sm:text-sm font-extrabold text-zinc-100 tracking-tight">
                  {editingMappingId
                    ? t('Edit Month Mapping', 'মাস ম্যাপিং এডিট')
                    : t('Add Month Mapping', 'নতুন মাস ম্যাপিং')}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseMappingModal}
                className="p-1 text-zinc-400 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] rounded-lg border border-white/10 cursor-pointer transition-colors"
                aria-label={t('Close', 'বন্ধ করুন')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[9.5px] font-bold text-zinc-400 uppercase block mb-1">
                  {t('Month Label', 'মাসের নাম')}
                </label>
                <input
                  type="text"
                  value={newMappingLabel}
                  onChange={e => setNewMappingLabel(e.target.value)}
                  placeholder="e.g. Oct-2026"
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-[9.5px] font-bold text-zinc-400 uppercase block mb-1">
                  {t('Budget', 'বাজেট')}
                </label>
                <input
                  type="number"
                  value={newMappingBudget}
                  onChange={e => setNewMappingBudget(e.target.value)}
                  placeholder="e.g. 50000"
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40"
                />
              </div>
              <div>
                <label className="text-[9.5px] font-bold text-zinc-400 uppercase block mb-1">
                  {t('Start Date', 'শুরুর তারিখ')}
                </label>
                <div
                  className="relative w-full overflow-hidden bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer hover:bg-black/40 focus-within:bg-black/45 focus-within:border-white/40 transition-colors"
                >
                  <span className={`text-[11.5px] font-bold font-mono select-none pointer-events-none ${newMappingStart ? 'text-zinc-100' : 'text-zinc-500'}`}>
                    {newMappingStart ? formatDateShortDemo(newMappingStart, 'en') : 'dd-mmm-yy'}
                  </span>
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0 pointer-events-none" />
                  <input
                    ref={startDateInputRef}
                    type="date"
                    value={newMappingStart}
                    onChange={e => handleStartDateChange(e.target.value)}
                    onClick={e => {
                      e.stopPropagation();
                      try {
                        (e.currentTarget as HTMLInputElement).showPicker?.();
                      } catch {}
                    }}
                    className="full-area-date-input absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    aria-label={t('Start Date', 'শুরুর তারিখ')}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[9.5px] font-bold text-zinc-400 uppercase block">
                    {t('End Date', 'শেষের তারিখ')}
                  </label>
                  {mappingDayCount > 0 && (
                    <span className="text-[9.5px] font-mono text-zinc-400">
                      {mappingDayCount}d
                    </span>
                  )}
                </div>
                <div
                  className="relative w-full overflow-hidden bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer hover:bg-black/40 focus-within:bg-black/45 focus-within:border-white/40 transition-colors"
                >
                  <span className={`text-[11.5px] font-bold font-mono select-none pointer-events-none ${newMappingEnd ? 'text-zinc-100' : 'text-zinc-500'}`}>
                    {newMappingEnd ? formatDateShortDemo(newMappingEnd, 'en') : 'dd-mmm-yy'}
                  </span>
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0 pointer-events-none" />
                  <input
                    ref={endDateInputRef}
                    type="date"
                    value={newMappingEnd}
                    onChange={e => setNewMappingEnd(e.target.value)}
                    onClick={e => {
                      e.stopPropagation();
                      try {
                        (e.currentTarget as HTMLInputElement).showPicker?.();
                      } catch {}
                    }}
                    className="full-area-date-input absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    aria-label={t('End Date', 'শেষের তারিখ')}
                  />
                </div>
              </div>
            </div>

            {mappingError && (
              <p className="text-[11px] font-semibold text-rose-300 bg-rose-500/15 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
                {mappingError}
              </p>
            )}

            <label className="flex items-center gap-2 text-xs font-bold text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newMappingIsDefault}
                onChange={e => setNewMappingIsDefault(e.target.checked)}
                className="rounded border-white/20 bg-black/30 accent-white text-white focus:ring-white/20"
              />
              <span>{t('Make Default Month', 'ডিফল্ট মাস করুন')}</span>
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleCloseMappingModal}
                className="py-2 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-xl text-xs font-semibold cursor-pointer active:scale-95 transition-colors"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="button"
                onClick={handleSaveOrUpdateMapping}
                className="py-2 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl text-xs font-bold cursor-pointer active:scale-95 transition-all shadow-sm"
              >
                {editingMappingId ? t('Update Range', 'আপডেট করুন') : t('Save Range', 'সংরক্ষণ করুন')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Confirmation Popup */}
      {deletingMapping && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
          onClick={() => setDeletingMapping(null)}
        >
          <div
            className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[320px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring text-center space-y-3 my-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/25 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <div>
              <h3 className="text-xs font-bold text-zinc-100">
                {t('Are you sure to delete?', 'আপনি কি মুছে ফেলতে নিশ্চিত?')}
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5 font-mono">
                {deletingMapping.label} · {deletingMapping.startDate} ~ {deletingMapping.endDate}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingMapping(null)}
                className="py-1.5 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-lg text-xs font-semibold cursor-pointer active:scale-95 transition-colors"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteMapping}
                className="py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer active:scale-95 transition-colors"
              >
                {t('Delete', 'মুছুন')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
});
