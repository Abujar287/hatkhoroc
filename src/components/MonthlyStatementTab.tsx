import React, { useState, useMemo } from 'react';
import { m } from 'framer-motion';
import {
  FileText,
  ChevronLeft,
  ChevronRight,
  Wallet,
  ArrowDown,
  Copy,
  Camera,
  Check
} from 'lucide-react';
import { Transaction, MonthMapping } from '../types';
import {
  normalizeDate,
  formatNumberLocale,
  getMonthKeyFromLabel,
  findMonthMapping,
  isMonthMappingArrived,
  getTodayIsoDate
} from '../utils/dateUtils';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import {
  copyMonthlyStatementAsImage,
  downloadMonthlyStatementAsImage
} from '../utils/monthlyStatementImageCopy';

interface MonthlyStatementTabProps {
  transactions: Transaction[];
  monthMappings: MonthMapping[];
  selectedMonth: string;
  onSelectMonth: (monthLabel: string) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDayMonth(isoDate: string): string {
  const clean = normalizeDate(isoDate);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[1]) || isNaN(parts[2])) return clean;
  const day = String(parts[2]).padStart(2, '0');
  const mon = MONTHS_SHORT[parts[1] - 1] || '';
  return `${day}-${mon}`;
}

export const MonthlyStatementTab: React.FC<MonthlyStatementTabProps> = React.memo(({
  transactions,
  monthMappings,
  selectedMonth,
  onSelectMonth,
  lang,
  t,
  showToast
}) => {
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  // Month dropdown options: identical to SummaryTab
  const monthOptions = useMemo(() => {
    const opts: { val: string; label: string }[] = [];
    const mappedMonthKeys = new Set<string>();
    const todayStr = getTodayIsoDate();

    monthMappings.forEach(m => {
      if (!isMonthMappingArrived(m, todayStr)) return;
      opts.push({ val: m.label, label: m.label });
      const mKey = getMonthKeyFromLabel(m.label);
      if (mKey) mappedMonthKeys.add(mKey);
    });

    const now = new Date();
    for (let i = -12; i <= 0; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!mappedMonthKeys.has(val)) {
        const label = d.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', {
          month: 'short',
          year: 'numeric'
        });
        if (!opts.find(o => o.val === val)) {
          opts.push({ val, label });
        }
      }
    }
    return opts;
  }, [lang, monthMappings]);

  // Month shift helper: identical to SummaryTab
  const handleShiftMonth = (delta: number) => {
    const todayStr = getTodayIsoDate();
    const currentMonthKey = todayStr.slice(0, 7);
    const arrivedMappings = monthMappings.filter(m => isMonthMappingArrived(m, todayStr));

    const mapping = findMonthMapping(arrivedMappings, selectedMonth);
    if (mapping) {
      const mappingIdx = arrivedMappings.findIndex(m => m.id === mapping.id || m.label === mapping.label);
      if (mappingIdx !== -1) {
        const nextIdx = mappingIdx + delta;
        if (nextIdx >= 0 && nextIdx < arrivedMappings.length) {
          onSelectMonth(arrivedMappings[nextIdx].label);
          return;
        }
        if (delta > 0) return;
      }
    }

    const monthKey = getMonthKeyFromLabel(selectedMonth) || selectedMonth;
    if (monthKey.includes('-')) {
      const [y, m] = monthKey.split('-').map(Number);
      if (!isNaN(y) && !isNaN(m)) {
        const d = new Date(y, m - 1 + delta, 1);
        const ny = d.getFullYear();
        const nm = String(d.getMonth() + 1).padStart(2, '0');
        const nextVal = `${ny}-${nm}`;
        if (nextVal > currentMonthKey) return;

        const targetMap = findMonthMapping(arrivedMappings, nextVal);
        onSelectMonth(targetMap ? targetMap.label : nextVal);
        return;
      }
    }
  };

  // Compute active month mapping and date range: identical to SummaryTab
  const dateRange = useMemo(() => {
    const mapping = findMonthMapping(monthMappings, selectedMonth);
    if (mapping) {
      return {
        start: mapping.startDate,
        end: mapping.endDate,
        label: mapping.label
      };
    }

    const monthKey = getMonthKeyFromLabel(selectedMonth) || selectedMonth;
    if (monthKey.includes('-')) {
      const [y, m] = monthKey.split('-');
      const yearNum = Number(y);
      const monthNum = Number(m);
      const lastDay = (!isNaN(yearNum) && !isNaN(monthNum))
        ? new Date(yearNum, monthNum, 0).getDate()
        : 31;
      return {
        start: `${y}-${m}-01`,
        end: `${y}-${m}-${String(lastDay).padStart(2, '0')}`,
        label: selectedMonth
      };
    }

    return { start: '', end: '', label: selectedMonth };
  }, [selectedMonth, monthMappings]);

  // Exact inclusive day count for the active date range: identical to SummaryTab
  const dayCount = useMemo(() => {
    if (!dateRange.start || !dateRange.end) return 0;
    const [sy, sm, sd] = dateRange.start.split('-').map(Number);
    const [ey, em, ed] = dateRange.end.split('-').map(Number);
    if (!sy || !sm || !sd || !ey || !em || !ed) return 0;
    const startDt = new Date(sy, sm - 1, sd, 12, 0, 0);
    const endDt = new Date(ey, em - 1, ed, 12, 0, 0);
    const diff = Math.round((endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(0, diff);
  }, [dateRange]);

  const dateRangeText = useMemo(() => {
    if (!dateRange.start || !dateRange.end) return '';
    return `${formatShortDayMonth(dateRange.start)} to ${formatShortDayMonth(dateRange.end)}`;
  }, [dateRange]);

  // Normalize entries: identical to SummaryTab (includes auto-arrears for active month)
  const normalizedEntries = useMemo(() => {
    const entries: Array<{ tx: Transaction; normDate: string; val: number }> = [];
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      const clean = normalizeDate(tx.date);
      if (dateRange.start && clean < dateRange.start) continue;
      if (dateRange.end && clean > dateRange.end) continue;
      const val = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
      entries.push({ tx, normDate: clean, val });
    }
    return entries;
  }, [transactions, dateRange]);

  // Unified stats: identical to SummaryTab
  const stats = useMemo(() => {
    let inc = 0;
    let exp = 0;

    for (let i = 0; i < normalizedEntries.length; i++) {
      const { tx, val } = normalizedEntries[i];
      if (tx.type === 'Expense') {
        exp += val;
      } else {
        inc += val;
      }
    }

    const net = inc - exp;
    const rawRate = inc > 0 ? (net / inc) * 100 : 0;
    const roundedRate = Number(rawRate.toFixed(1));
    const savingsRate = inc > 0 ? (roundedRate === 0 ? '0' : rawRate.toFixed(1)) : '0';

    return { inc, exp, net, savingsRate };
  }, [normalizedEntries]);

  // 2-Column Category Breakdowns using cleanCategoryName (identical to SummaryTab)
  const { incomeCategories, expenseCategories } = useMemo(() => {
    const incMap: Record<string, { total: number; rawCat: string }> = {};
    const expMap: Record<string, { total: number; rawCat: string }> = {};

    for (let i = 0; i < normalizedEntries.length; i++) {
      const { tx, val } = normalizedEntries[i];
      const rawCat = tx.category || '';
      const c = cleanCategoryName(rawCat, lang);
      const amount = Math.abs(val);

      if (tx.type === 'Income') {
        if (!incMap[c]) incMap[c] = { total: 0, rawCat: rawCat || c };
        incMap[c].total += amount;
      } else {
        if (!expMap[c]) expMap[c] = { total: 0, rawCat: rawCat || c };
        expMap[c].total += amount;
      }
    }

    const baseInc = stats.inc || 1;
    const baseExp = stats.exp || 1;

    const incList = Object.entries(incMap)
      .map(([cat, info]) => ({
        category: cat,
        rawCat: info.rawCat,
        amount: info.total,
        ratio: stats.inc > 0 ? ((info.total / baseInc) * 100).toFixed(1) : '0'
      }))
      .sort((a, b) => b.amount - a.amount);

    const expList = Object.entries(expMap)
      .map(([cat, info]) => ({
        category: cat,
        rawCat: info.rawCat,
        amount: info.total,
        ratio: stats.exp > 0 ? ((info.total / baseExp) * 100).toFixed(1) : '0'
      }))
      .sort((a, b) => b.amount - a.amount);

    return { incomeCategories: incList, expenseCategories: expList };
  }, [normalizedEntries, stats.inc, stats.exp, lang]);

  const handleCopy = async () => {
    if (copying) return;
    setCopying(true);
    try {
      await copyMonthlyStatementAsImage({
        monthLabel: selectedMonth,
        dateRangeText,
        dayCount,
        savingsRate: stats.savingsRate,
        incomeTotal: stats.inc,
        expenseTotal: stats.exp,
        balance: stats.net,
        incomeCategories,
        expenseCategories,
        lang
      });
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      showToast(t('Monthly Statement copied!', 'মাসিক স্টেটমেন্ট কপি হয়েছে!'), 'success');
    } catch (err) {
      console.error(err);
      showToast(t('Could not copy statement image', 'স্টেটমেন্ট কপি করা যায়নি'), 'error');
    } finally {
      setCopying(false);
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadMonthlyStatementAsImage({
        monthLabel: selectedMonth,
        dateRangeText,
        dayCount,
        savingsRate: stats.savingsRate,
        incomeTotal: stats.inc,
        expenseTotal: stats.exp,
        balance: stats.net,
        incomeCategories,
        expenseCategories,
        lang
      });
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2200);
      showToast(t('Monthly Statement saved successfully!', 'মাসিক স্টেটমেন্ট সফলভাবে সেভ হয়েছে!'), 'success');
    } catch (err) {
      console.error(err);
      showToast(t('Could not save statement image', 'স্টেটমেন্ট সেভ করা যায়নি'), 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-3 sm:space-y-4 pb-20 px-1 sm:px-3 animate-fadeIn">
      {/* Month Selector Bar with Prev/Next buttons identical to SummaryTab */}
      <div className="bg-[#1B1F26]/90 backdrop-blur-md rounded-2xl p-2.5 sm:p-3.5 border border-white/[0.09] shadow-lg flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => handleShiftMonth(-1)}
            className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] active:scale-95 text-zinc-300 transition-colors cursor-pointer shrink-0"
            title={t('Previous Month', 'পূর্ববর্তী মাস')}
          >
            <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <select
            value={selectedMonth}
            onChange={e => onSelectMonth(e.target.value)}
            className="h-7 sm:h-8 bg-white/[0.06] border-0 text-zinc-100 text-[11px] sm:text-xs font-bold rounded-xl px-2 sm:px-2.5 py-0.5 min-w-0 max-w-[140px] sm:max-w-none truncate focus:outline-none focus:ring-2 focus:ring-white/15 cursor-pointer transition-all"
            aria-label={t('Select Month', 'মাস নির্বাচন')}
          >
            {monthOptions.map(m => (
              <option key={m.val} value={m.val} className="bg-[#1C1F26] text-zinc-100">
                {m.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => handleShiftMonth(1)}
            className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] active:scale-95 text-zinc-300 transition-colors cursor-pointer shrink-0"
            title={t('Next Month', 'পরবর্তী মাস')}
          >
            <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>

        {/* Action Buttons: Screenshot & Copy */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
              downloaded
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-emerald-600/25 hover:bg-emerald-600/35 border-emerald-500/35 text-emerald-300'
            }`}
          >
            {downloaded ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>{t('Saved!', 'সেভ হয়েছে!')}</span>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5" />
                <span>{downloading ? t('Saving...', 'সেভ হচ্ছে...') : t('Screenshot', 'স্ক্রিনশট')}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={copying}
            onClick={handleCopy}
            className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
              copied
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-white/[0.07] hover:bg-white/[0.15] border-white/15 text-zinc-100'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>{t('Copied!', 'কপি হয়েছে!')}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{copying ? t('Copying...', 'কপি হচ্ছে...') : t('Copy', 'Copy')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* FULL MONTH STATEMENT MEMO CARD */}
      <m.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="bg-[#171A21] rounded-2xl border border-white/[0.12] overflow-hidden shadow-xl shadow-black/40"
      >
        {/* Accent Strip */}
        <div className="h-1 w-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-300" />

        {/* 1st ROW: Month Name, Range, Day, Save */}
        <div className="px-3 sm:px-4 py-2.5 bg-white/[0.03] border-b border-dashed border-white/[0.12] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs sm:text-sm font-black text-white whitespace-nowrap">
              {selectedMonth}
            </span>
            {dateRangeText && (
              <span className="text-[10px] sm:text-xs font-semibold text-sky-400 whitespace-nowrap">
                ({dateRangeText})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {dayCount > 0 && (
              <span className="text-[10px] text-zinc-300 font-bold px-2 py-0.5 rounded-lg bg-white/[0.06] tabular-nums whitespace-nowrap">
                {dayCount} {dayCount === 1 ? t('Day', 'দিন') : t('Days', 'দিন')}
              </span>
            )}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg tabular-nums whitespace-nowrap ${
                Number(stats.savingsRate) < 0
                  ? 'text-[#FF8066] bg-rose-500/15'
                  : 'text-emerald-300 bg-emerald-500/12'
              }`}
            >
              {t('Save', 'সঞ্চয়')} {stats.savingsRate}%
            </span>
          </div>
        </div>

        {/* 2nd & 3rd ROW: Financial Summary Card (Hero Balance + Income + Expense exactly like Summary Tab) */}
        <div className="p-3 sm:p-4 bg-white/[0.015] space-y-2.5">
          {/* Balance */}
          <div className="px-1 space-y-0.5">
            <div className="flex items-center gap-1 text-zinc-400">
              <Wallet className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="text-[10.5px] sm:text-xs font-semibold tracking-wide leading-none">
                {t('Balance', 'ব্যালেন্স')}
              </span>
            </div>
            <div className={`text-xl sm:text-2xl font-black tabular-nums tracking-tight ${
              stats.net < 0 ? 'text-[#FF8066]' : 'text-white'
            }`}>
              {stats.net < 0 ? '-' : ''}৳{formatNumberLocale(Math.abs(stats.net), lang)}
            </div>
          </div>

          {/* Inset Sub-card: Income (Left) vs Expense (Right) */}
          <div className="grid grid-cols-2 rounded-xl bg-white/[0.04] p-2 border border-white/[0.06] divide-x divide-white/[0.08]">
            <div className="flex items-center gap-2 px-2 py-1 min-w-0">
              <div className="w-6 h-6 rounded-md bg-sky-500/15 flex items-center justify-center shrink-0">
                <ArrowDown className="w-3.5 h-3.5 text-sky-400 rotate-180" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[9.5px] sm:text-[10px] text-zinc-400 font-medium leading-none">
                  {t('Income', 'আয়')}
                </span>
                <span className="text-xs sm:text-sm font-black text-sky-400 tabular-nums leading-snug truncate">
                  +৳{formatNumberLocale(stats.inc, lang)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 px-2 py-1 min-w-0">
              <div className="w-6 h-6 rounded-md bg-[#FF6B4A]/15 flex items-center justify-center shrink-0">
                <ArrowDown className="w-3.5 h-3.5 text-[#FF6B4A]" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[9.5px] sm:text-[10px] text-zinc-400 font-medium leading-none">
                  {t('Expense', 'খরচ')}
                </span>
                <span className="text-xs sm:text-sm font-black text-[#FF6B4A] tabular-nums leading-snug truncate">
                  -৳{formatNumberLocale(stats.exp, lang)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 2 COLUMNS BELOW: Left Side Income Breakdown | Right Side Expense Breakdown */}
        <div className="p-3 sm:p-4 pt-0 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Left Column: Income */}
          <div className="bg-black/35 rounded-xl border border-white/10 overflow-hidden flex flex-col">
            <div className="px-3 py-2 bg-sky-500/10 border-b border-sky-400/20 text-sky-300 text-xs font-black flex items-center justify-between">
              <span>{t('Income Breakdown', 'আয়ের বিবরণ')}</span>
              <span className="text-[10px] text-sky-300/80 font-bold">
                ৳{formatNumberLocale(stats.inc, lang)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-fixed text-[10.5px]">
                <thead>
                  <tr className="bg-white/[0.02] text-zinc-400 border-b border-white/[0.06] text-[8.5px] font-black uppercase">
                    <th scope="col" className="py-1 px-2.5 w-[50%]">Category</th>
                    <th scope="col" className="py-1 px-1.5 text-right w-[30%]">Amount</th>
                    <th scope="col" className="py-1 px-2 text-right w-[20%]">Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {incomeCategories.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-zinc-500 font-medium">
                        {t('No income records', 'কোনো আয়ের রেকর্ড নেই')}
                      </td>
                    </tr>
                  ) : (
                    incomeCategories.map(it => (
                      <tr key={it.category} className="hover:bg-white/[0.02]">
                        <td className="py-1.5 px-2.5 font-semibold text-zinc-200 truncate">
                          {it.category}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-bold text-sky-400 tabular-nums truncate">
                          {formatNumberLocale(it.amount, lang)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-bold text-zinc-400 tabular-nums">
                          {it.ratio}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Column: Expense */}
          <div className="bg-black/35 rounded-xl border border-white/10 overflow-hidden flex flex-col">
            <div className="px-3 py-2 bg-rose-500/10 border-b border-rose-400/20 text-rose-300 text-xs font-black flex items-center justify-between">
              <span>{t('Expense Breakdown', 'খরচের বিবরণ')}</span>
              <span className="text-[10px] text-rose-300/80 font-bold">
                ৳{formatNumberLocale(stats.exp, lang)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-fixed text-[10.5px]">
                <thead>
                  <tr className="bg-white/[0.02] text-zinc-400 border-b border-white/[0.06] text-[8.5px] font-black uppercase">
                    <th scope="col" className="py-1 px-2.5 w-[50%]">Category</th>
                    <th scope="col" className="py-1 px-1.5 text-right w-[30%]">Amount</th>
                    <th scope="col" className="py-1 px-2 text-right w-[20%]">Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {expenseCategories.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-zinc-500 font-medium">
                        {t('No expense records', 'কোনো খরচের রেকর্ড নেই')}
                      </td>
                    </tr>
                  ) : (
                    expenseCategories.map(it => (
                      <tr key={it.category} className="hover:bg-white/[0.02]">
                        <td className="py-1.5 px-2.5 font-semibold text-zinc-200 truncate">
                          {it.category}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-bold text-[#FF6B4A] tabular-nums truncate">
                          {formatNumberLocale(it.amount, lang)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-bold text-zinc-400 tabular-nums">
                          {it.ratio}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </m.div>
    </div>
  );
});
