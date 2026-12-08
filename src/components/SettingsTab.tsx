import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User,
  FileSpreadsheet,
  Calendar,
  Trash2,
  Plus,
  Edit3,
  ChevronDown,
  ChevronUp,
  EyeOff,
  RefreshCw
} from 'lucide-react';
import { AppUser, Transaction } from '../types';
import { getAppLastUpdateTime, getDisplayAppVersion, getNativeInstalledInfo } from '../utils/updateChecker';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import {
  normalizeDate,
  formatNumberLocale,
  formatCleanDateTime,
  cleanMappingLabel,
  getMonthKeyFromLabel
} from '../utils/dateUtils';
import { AppsScriptModal } from './Modals';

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
  const [showAppsScriptModal, setShowAppsScriptModal] = useState(false);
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
  const [isMonthMappingExpanded, setIsMonthMappingExpanded] = useState(false);
  const [isAddingMapping, setIsAddingMapping] = useState(false);
  const [editingMappingId, setEditingMappingId] = useState<string | null>(null);
  const [newMappingLabel, setNewMappingLabel] = useState('');
  const [newMappingStart, setNewMappingStart] = useState('');
  const [newMappingEnd, setNewMappingEnd] = useState('');
  const [newMappingBudget, setNewMappingBudget] = useState('');
  const [newMappingIsDefault, setNewMappingIsDefault] = useState(false);
  const [mappingError, setMappingError] = useState('');

  const handleStartEditMapping = (m: import('../types').MonthMapping) => {
    setMappingError('');
    setEditingMappingId(m.id);
    setNewMappingLabel(m.label);
    setNewMappingStart(m.startDate);
    setNewMappingEnd(m.endDate);
    setNewMappingBudget(m.budget ? String(m.budget) : '');
    setNewMappingIsDefault(Boolean(m.isDefault));
    setIsAddingMapping(true);
    setIsMonthMappingExpanded(true);
  };

  const handleSaveOrUpdateMapping = () => {
    if (!newMappingLabel.trim() || !newMappingStart || !newMappingEnd) {
      setMappingError(t('Please fill all fields for custom month', 'সবগুলো ঘর পূরণ করুন'));
      return;
    }
    setMappingError('');
    const cleanLabel = cleanMappingLabel(newMappingLabel) || newMappingLabel.trim();
    const budgetNum = parseFloat(newMappingBudget);
    
    onAddMonthMapping({
      id: editingMappingId || Date.now().toString(),
      label: cleanLabel,
      startDate: normalizeDate(newMappingStart),
      endDate: normalizeDate(newMappingEnd),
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

  // Show only 4-month window in Month Mapping UI: [current - 1 month ... current + 2 months]
  // All older/other month mappings remain preserved in Google Sheet & app state
  const { visibleMonthMappings, hiddenMappingsCount } = useMemo(() => {
    const now = new Date();
    const currentTotalMonths = now.getFullYear() * 12 + now.getMonth();
    const minMonth = currentTotalMonths - 1;
    const maxMonth = currentTotalMonths + 2;

    const getMappingMonths = (m: import('../types').MonthMapping): number | null => {
      const key = getMonthKeyFromLabel(m.label) || (m.startDate ? m.startDate.slice(0, 7) : '');
      const match = key.match(/^(\d{4})-(\d{1,2})/);
      if (!match) return null;
      const y = Number(match[1]);
      const mo = Number(match[2]);
      if (isNaN(y) || isNaN(mo) || mo < 1 || mo > 12) return null;
      return y * 12 + (mo - 1);
    };

    const filtered = monthMappings
      .filter(m => {
        const total = getMappingMonths(m);
        if (total === null) return false;
        return total >= minMonth && total <= maxMonth;
      })
      .sort((a, b) => (getMappingMonths(a) ?? 0) - (getMappingMonths(b) ?? 0));

    return {
      visibleMonthMappings: filtered,
      hiddenMappingsCount: Math.max(0, monthMappings.length - filtered.length)
    };
  }, [monthMappings]);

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
          className="p-4 sm:p-5 flex items-center justify-between cursor-pointer hover:bg-white/[0.04] transition-colors select-none"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/10 text-white flex items-center justify-center border border-white/20 shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-zinc-100 tracking-tight">
                  Month Mapping
                </h3>
                {selectedMonth && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-white/10 text-white border border-white/20">
                    {selectedMonth}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400 font-medium mt-0.5">
                {isMonthMappingExpanded
                  ? t('Click to collapse options', 'অপশন হাইড করতে ক্লিক করুন')
                  : t('Click to view month ranges & options', 'মাস রেঞ্জ ও অপশন দেখতে ক্লিক করুন')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsMonthMappingExpanded(!isMonthMappingExpanded);
              }}
              className="p-2 text-zinc-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] rounded-xl transition-all cursor-pointer border border-white/10"
              title={isMonthMappingExpanded ? t('Collapse', 'হাইড করুন') : t('Expand', 'দেখুন')}
            >
              {isMonthMappingExpanded ? (
                <ChevronUp className="w-4 h-4 text-white" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-400" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsable Content Body */}
        <AnimatePresence initial={false}>
        {isMonthMappingExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-white/[0.08]"
          >
          <div className="p-4 sm:p-5 pt-0 space-y-3.5">
            {/* Top Action Bar inside Accordion: Add Range Button */}
            <div className="flex items-center justify-between pt-3 pb-1">
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                {t('Month Mappings List', 'মাস ম্যাপিং তালিকা')}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (isAddingMapping) {
                    setIsAddingMapping(false);
                    setEditingMappingId(null);
                  } else {
                    setEditingMappingId(null);
                    setNewMappingLabel('');
                    setNewMappingStart('');
                    setNewMappingEnd('');
                    setNewMappingIsDefault(false);
                    setIsAddingMapping(true);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-sm ${
                  isAddingMapping
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10'
                    : 'bg-white hover:bg-zinc-200 text-zinc-950'
                }`}
              >
                {isAddingMapping ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-zinc-300" />
                    <span>{t('Hide Form', 'হাইড ফর্ম')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('Add Range', 'রেঞ্জ যুক্ত করুন')}</span>
                  </>
                )}
              </button>
            </div>

            {/* Add / Edit Form */}
            <AnimatePresence initial={false}>
            {isAddingMapping && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="p-3.5 bg-white/[0.04] rounded-xl border border-white/[0.08] space-y-3"
              >
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                  <span className="text-xs font-black text-white uppercase tracking-wide">
                    {editingMappingId ? t('Edit Range Mapping', 'রেঞ্জ ম্যপিং এডিট') : t('New Range Mapping', 'নতুন রেঞ্জ ম্যাপিং')}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setIsAddingMapping(false); setEditingMappingId(null); }}
                    className="text-xs text-zinc-400 hover:text-zinc-100 font-bold cursor-pointer"
                  >
                    {t('Cancel', 'বাতিল')}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase block mb-1">Month Label</label>
                    <input
                      type="text"
                      value={newMappingLabel}
                      onChange={e => setNewMappingLabel(e.target.value)}
                      placeholder="e.g. Oct-2026"
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase block mb-1">Start Date</label>
                    <input
                      type="date"
                      value={newMappingStart}
                      onChange={e => setNewMappingStart(e.target.value)}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs font-bold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase block mb-1">End Date</label>
                    <input
                      type="date"
                      value={newMappingEnd}
                      onChange={e => setNewMappingEnd(e.target.value)}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs font-bold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase block mb-1">{t('Budget', 'বাজেট')}</label>
                    <input
                      type="number"
                      value={newMappingBudget}
                      onChange={e => setNewMappingBudget(e.target.value)}
                      placeholder="e.g. 50000"
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40"
                    />
                  </div>
                </div>

                {mappingError && (
                  <p className="text-[11px] font-semibold text-rose-300 bg-rose-500/15 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
                    {mappingError}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newMappingIsDefault}
                      onChange={e => setNewMappingIsDefault(e.target.checked)}
                      className="rounded border-white/20 bg-black/30 accent-white text-white focus:ring-white/20"
                    />
                    <span>{t('Make Default Month', 'ডিফল্ট মাস করুন')}</span>
                  </label>

                  <button
                    type="button"
                    onClick={handleSaveOrUpdateMapping}
                    className="px-4 py-1.5 bg-white hover:bg-zinc-200 text-zinc-950 rounded-lg text-xs font-bold cursor-pointer active:scale-95 transition-all shadow-sm"
                  >
                    {t('Save Range', 'সংরক্ষণ করুন')}
                  </button>
                </div>
              </motion.div>
            )}
            </AnimatePresence>

            {/* List of Mappings (Filtered to previous 1 + current + next 2 months) */}
            <div className="space-y-2">
              {visibleMonthMappings.length === 0 ? (
                <div className="py-4 text-center text-xs text-zinc-500 italic">
                  {t('No recent or upcoming month mappings found.', 'সাম্প্রতিক বা আসন্ন কোনো মাস রেঞ্জ যোগ করা হয়নি।')}
                </div>
              ) : (
                visibleMonthMappings.map(m => {
                  return (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                        m.isDefault ? 'bg-amber-500/10 border-amber-500/25' : 'bg-white/[0.04] hover:bg-white/[0.07] border-white/[0.08]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-zinc-100">
                            {m.label}
                          </span>
                          {m.isDefault && (
                            <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                              ⭐ Default
                            </span>
                          )}
                          {m.budget !== undefined && Number(m.budget) > 0 && (
                            <span className="text-[9.5px] font-extrabold px-2 py-0.5 rounded-md bg-white/10 text-white border border-white/20 font-mono">
                              {formatNumberLocale(Number(m.budget), lang)}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-zinc-400 font-mono font-medium block mt-0.5">
                          {m.startDate} ~ {m.endDate}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!m.isDefault && onSetDefaultMonth && (
                          <button
                            type="button"
                            onClick={() => onSetDefaultMonth(m.label)}
                            className="px-2.5 py-1 text-[11px] font-bold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 rounded-lg border border-amber-500/25 cursor-pointer transition-all active:scale-95"
                          >
                            {t('Make Default', 'ডিফল্ট করুন')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStartEditMapping(m)}
                          className="p-1.5 text-zinc-300 hover:text-white bg-white/[0.06] border border-white/10 rounded-lg cursor-pointer hover:bg-white/[0.12] transition-colors"
                          title={t('Edit', 'এডিট')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMonthMapping(m.id)}
                          className="p-1.5 text-rose-400 hover:text-white bg-rose-500/15 border border-rose-500/25 rounded-lg cursor-pointer hover:bg-rose-600 transition-colors"
                          title={t('Remove', 'মুছুন')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
              {hiddenMappingsCount > 0 && (
                <p className="text-[10.5px] text-zinc-400 text-center pt-1 font-medium">
                  {t(
                    `${hiddenMappingsCount} older/other month mapping(s) safely stored in Sheet`,
                    `অন্যান্য ${formatNumberLocale(hiddenMappingsCount, lang)}টি মাস শিটে সংরক্ষিত আছে`
                  )}
                </p>
              )}
            </div>
          </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {/* 2. ACTIONS & TOOLS (SCRIPT, UPDATE) */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/[0.09] shadow-lg shadow-black/25 space-y-0">
        <div className={`grid ${(currentUser?.username === 'abujar287' || currentUser?.role === 'super_admin') ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
          {/* 1. Google Apps Script */}
          {(currentUser?.username === 'abujar287' || currentUser?.role === 'super_admin') && (
            <button
              type="button"
              onClick={() => setShowAppsScriptModal(true)}
              className="min-h-[44px] py-2.5 px-2.5 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 rounded-xl text-xs font-bold border border-white/10 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-colors"
              title={t('Apps Script Code', 'গুগল স্ক্রিপ্ট কোড')}
            >
              <FileSpreadsheet className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">{t('Script', 'Script')}</span>
            </button>
          )}

          {/* 2. Check for Updates */}
          <button
            type="button"
            onClick={onCheckForUpdates}
            disabled={isCheckingUpdates}
            className="min-h-[44px] py-2.5 px-2.5 bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-70 text-zinc-200 rounded-xl text-xs font-bold border border-white/10 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-colors"
            title={t('Check for App Updates from GitHub', 'GitHub থেকে অ্যাপ আপডেট চেক করুন')}
          >
            <RefreshCw className={`w-4 h-4 text-white shrink-0 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
            <span className="truncate">
              {isCheckingUpdates ? t('Checking...', 'চেক হচ্ছে...') : t('Check Update', 'আপডেট চেক')}
            </span>
          </button>
        </div>
      </div>



      {/* 3. ACTIVE PROFILE OVERVIEW */}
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
          হাত খরচ - {currentAppVersion} {appLastUpdateTime || currentAppUpdateTime}
        </p>
        <p className="text-[10px] text-zinc-500">
          Smart Personal Expense, Task Reminder & Budget Tracker
        </p>
      </div>

      {/* Apps Script Modal */}
      {showAppsScriptModal && (
        <AppsScriptModal
          isOpen={showAppsScriptModal}
          onClose={() => setShowAppsScriptModal(false)}
          lang={lang}
          t={t}
        />
      )}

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
    </div>
  );
});
