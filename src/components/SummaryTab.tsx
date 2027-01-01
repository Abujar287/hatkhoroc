import React, { Suspense, useState, useMemo, useRef, useLayoutEffect, useEffect } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  Globe,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  RotateCcw,
  BarChart2,
  PieChart,
  ArrowDown,
  ArrowUp,
  SlidersHorizontal,
  ShoppingBasket,
  PiggyBank,
  Sprout,
  Wallet
} from 'lucide-react';
import { Transaction, DaySummary, TransactionType } from '../types';
import {
  normalizeDate,
  formatNumberLocale,
  findMonthMapping,
  getMonthKeyFromLabel,
  formatDateShortDemo,
  getTodayIsoDate,
  isMonthMappingArrived
} from '../utils/dateUtils';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import {
  getSavingsDelta,
  isSavingsCategoryName,
  isSavingsLoanNote,
  isSavingsLoanRepayNote
} from '../utils/savingsUtils';

const CategoryDetailsModal = React.lazy(() =>
  import('./CategoryDetailsModal').then(m => ({ default: m.CategoryDetailsModal }))
);

const DONUT_PALETTE = ['#FF0000', '#CF16C9', '#3D7FD4', '#18C250', '#8730BD', '#F472B6', '#E4E4E7', '#38BDF8', '#94A3B8'];

interface FitSingleLineValueProps {
  value: string;
  maxPx: number;
  minPx?: number;
  className?: string;
  align?: 'left' | 'center' | 'right';
}

const FitSingleLineValue: React.FC<FitSingleLineValueProps> = React.memo(({
  value,
  maxPx,
  minPx = 11,
  className = '',
  align = 'left'
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(maxPx);

  const recalc = React.useCallback(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;

    const avail = container.clientWidth;
    if (avail <= 0) return;

    textEl.style.fontSize = `${maxPx}px`;
    const fullWidth = textEl.scrollWidth;
    if (fullWidth <= avail) {
      setFontSize(maxPx);
      return;
    }

    let nextSize = Math.max(minPx, Math.floor((maxPx * (avail - 2)) / fullWidth));
    textEl.style.fontSize = `${nextSize}px`;
    if (textEl.scrollWidth > avail && nextSize > minPx) {
      nextSize = Math.max(minPx, nextSize - 1);
      textEl.style.fontSize = `${nextSize}px`;
    }
    setFontSize(nextSize);
  }, [maxPx, minPx]);

  useLayoutEffect(() => {
    recalc();
  }, [value, recalc]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => recalc());
    ro.observe(container);

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) recalc();
      });
    }

    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [recalc]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden flex ${
        align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start'
      }`}
    >
      <span
        ref={textRef}
        style={{ fontSize: `${fontSize}px` }}
        className={`whitespace-nowrap leading-none tabular-nums inline-block ${className}`}
      >
        {value}
      </span>
    </div>
  );
});

interface SummaryTabProps {
  transactions: Transaction[];
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  globalFilterMode: 'month' | 'all';
  setGlobalFilterMode: (mode: 'month' | 'all') => void;
  onSelectDate: (dateStr: string) => void;
  onQuickEntry?: (type: TransactionType) => void;
  onOpenBudget?: () => void;
  onOpenBajarList?: () => void;
  onOpenMoneyPlant?: () => void;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
  isReadOnly?: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  monthMappings: import('../types').MonthMapping[];
  currentTab?: string;
  budgetVersion?: number;
}

export const SummaryTab: React.FC<SummaryTabProps> = React.memo(({
  transactions,
  selectedMonth,
  setSelectedMonth,
  globalFilterMode,
  setGlobalFilterMode,
  onSelectDate,
  onQuickEntry,
  onOpenBudget,
  onOpenBajarList,
  onOpenMoneyPlant,
  onEdit,
  onDelete,
  isReadOnly,
  lang,
  t,
  monthMappings,
  currentTab = 'abujar287',
  budgetVersion = 0
}) => {
  const [showCalendarGrid, setShowCalendarGrid] = useState<boolean>(true);
  const [dayFilterMode] = useState<'active' | 'all'>('active');
  const [chartType, setChartType] = useState<'Expense' | 'Income'>('Expense');
  const [categoryBreakdownType, setCategoryBreakdownType] = useState<'Expense' | 'Income'>('Expense');
  const [selectedCategoryModal, setSelectedCategoryModal] = useState<string | null>(null);


  // Month shift helper (clamped to arrived months up to today)
  const handleShiftMonth = (delta: number) => {
    const todayStr = getTodayIsoDate();
    const currentMonthKey = todayStr.slice(0, 7);
    const arrivedMappings = monthMappings.filter(m => isMonthMappingArrived(m, todayStr));

    // 1. Check if current matches an arrived mapping
    const mapping = findMonthMapping(arrivedMappings, selectedMonth);
    if (mapping) {
      const mappingIdx = arrivedMappings.findIndex(m => m.id === mapping.id || m.label === mapping.label);
      if (mappingIdx !== -1) {
        const nextIdx = mappingIdx + delta;
        if (nextIdx >= 0 && nextIdx < arrivedMappings.length) {
          setSelectedMonth(arrivedMappings[nextIdx].label);
          return;
        }
        if (delta > 0) return;
      }
    }

    // 2. Standard YYYY-MM logic (never advance beyond current month)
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
        setSelectedMonth(targetMap ? targetMap.label : nextVal);
        return;
      }
    }
  };

  // Month display label
  const monthLabel = useMemo(() => {
    const mapping = findMonthMapping(monthMappings, selectedMonth);
    if (mapping) {
      return mapping.label;
    }

    try {
      const monthKey = getMonthKeyFromLabel(selectedMonth) || selectedMonth;
      const [y, m] = monthKey.split('-').map(Number);
      const d = new Date(y, m - 1, 1);
      return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', {
        month: 'long',
        year: 'numeric'
      });
    } catch {
      return selectedMonth;
    }
  }, [selectedMonth, lang, monthMappings]);

  useEffect(() => {
    if (!selectedMonth || selectedMonth.includes('2025')) {
      const now = new Date();
      const currentVal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      setSelectedMonth(currentVal);
    }
  }, [selectedMonth, setSelectedMonth]);

  // Month dropdown options (only months whose date has arrived, excluding 2025)
  const monthOptions = useMemo(() => {
    const opts: { val: string; label: string }[] = [];
    const mappedMonthKeys = new Set<string>();
    const todayStr = getTodayIsoDate();

    // Add arrived custom mappings first (ignoring 2025)
    monthMappings.forEach(m => {
      if (m.label.includes('2025') || m.startDate.startsWith('2025')) return;
      if (!isMonthMappingArrived(m, todayStr)) return;
      opts.push({
        val: m.label,
        label: m.label
      });
      const mKey = getMonthKeyFromLabel(m.label);
      if (mKey) mappedMonthKeys.add(mKey);
    });

    const now = new Date();
    for (let i = -12; i <= 0; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      if (d.getFullYear() < 2026) continue;
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

      // If this month already has a custom mapping, do NOT duplicate with a bare standard month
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

    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    if (!opts.find(o => o.val === currentYm || getMonthKeyFromLabel(o.val) === currentYm)) {
      const label = now.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', {
        month: 'short',
        year: 'numeric'
      });
      opts.unshift({ val: currentYm, label });
    }

    return opts;
  }, [lang, monthMappings, setSelectedMonth]);

  // COMPUTE DATE RANGE FOR SELECTED/DEFAULT MONTH
  const dateRange = useMemo(() => {
    if (globalFilterMode === 'all') {
      return { start: '', end: '', label: t('All Time', 'সর্বমোট সময়') };
    }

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
        label: monthLabel
      };
    }

    return { start: '', end: '', label: t('All Time', 'সর্বমোট সময়') };
  }, [globalFilterMode, selectedMonth, monthLabel, t, monthMappings]);

  // Exact inclusive day count for the active date range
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

  // 3. FILTER TRANSACTIONS & PRE-COMPUTE NORMALIZED ENTRIES
  const { displayTransactions, normalizedEntries } = useMemo(() => {
    const txs: Transaction[] = [];
    const entries: Array<{ tx: Transaction; normDate: string; val: number }> = [];
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (globalFilterMode === 'all' && tx.isAutoArrear) continue;
      const clean = normalizeDate(tx.date);
      if (dateRange.start && clean < dateRange.start) continue;
      if (dateRange.end && clean > dateRange.end) continue;
      const val = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
      txs.push(tx);
      entries.push({ tx, normDate: clean, val });
    }
    return { displayTransactions: txs, normalizedEntries: entries };
  }, [transactions, dateRange, globalFilterMode]);

  // 4. COMPUTE UNIFIED STATS
  const stats = useMemo(() => {
    let inc = 0;
    let exp = 0;
    let savingsPeriod = 0;
    const dailyMap: Record<string, { inc: number; exp: number; count: number }> = {};

    for (let i = 0; i < normalizedEntries.length; i++) {
      const { tx, normDate: cleanDate, val } = normalizedEntries[i];
      if (!dailyMap[cleanDate]) dailyMap[cleanDate] = { inc: 0, exp: 0, count: 0 };
      dailyMap[cleanDate].count += 1;

      if (tx.type === 'Expense') {
        exp += val;
        dailyMap[cleanDate].exp += val;
      } else {
        inc += val;
        dailyMap[cleanDate].inc += val;
      }

      const savDelta = getSavingsDelta(tx, Math.abs(val));
      if (savDelta !== 0) {
        savingsPeriod += savDelta;
      }
    }

    let savingsLifetime = 0;
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (tx.isAutoArrear) continue;
      if (!isSavingsCategoryName(tx.category) && !isSavingsLoanRepayNote(tx.note) && !isSavingsLoanNote(tx.note)) continue;
      const v = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
      const delta = getSavingsDelta(tx, Math.abs(v || 0));
      if (delta !== 0) savingsLifetime += delta;
    }

    const net = inc - exp;
    const rawRate = inc > 0 ? (net / inc) * 100 : 0;
    const roundedRate = Number(rawRate.toFixed(1));
    const savingsRate = inc > 0 ? (roundedRate === 0 ? '0' : rawRate.toFixed(1)) : '0';

    return { inc, exp, net, savingsPeriod, savingsLifetime, savingsRate, dailyMap };
  }, [normalizedEntries, transactions]);

  const filteredDayWiseList = useMemo(() => {
    // 1. Reuse already-computed dailyMap from stats
    const allDateMap = stats.dailyMap;

    // 2. Sort dates chronologically ascending (Day 1 -> Day 2 -> Day 3)
    const sortedDates = Object.keys(allDateMap).sort();
    
    // Strict Running Balance Formula:
    // Month 1st day: Balance = Day 1 Income - Day 1 Expense
    // 2nd day onwards: Balance = (Previous Day Balance + Current Day Income) - Current Day Expense
    let runningBalance = 0;
    const allSummaries: DaySummary[] = sortedDates.map(dateStr => {
      const d = allDateMap[dateStr];
      const net = d.inc - d.exp;
      runningBalance += net;
      
      const [y, m, dayNum] = dateStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, dayNum);
      const dayOfWeek = isNaN(dateObj.getTime())
        ? ''
        : dateObj.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', { weekday: 'short' });

      return {
        day: dayNum,
        dateStr,
        dayOfWeek,
        inc: d.inc,
        exp: d.exp,
        net: runningBalance,
        count: d.count,
        hasActivity: d.inc > 0 || d.exp > 0
      };
    });

    // 3. Return sorted descending for display (most recent first)
    return allSummaries.filter(item => {
      if (dayFilterMode === 'active') return item.hasActivity;
      return true;
    }).sort((a, b) => {
      return b.dateStr.localeCompare(a.dateStr);
    });
  }, [stats.dailyMap, dayFilterMode, lang]);

  // 7-day Sun-Sat week aligned calendar grid
  const calendarGrid = useMemo(() => {
    const now = new Date();
    const todayStr = normalizeDate(now);

    // If dateRange has a bounded start and end date (e.g. within 65 days), use it
    if (dateRange.start && dateRange.end) {
      const [sy, sm, sd] = dateRange.start.split('-').map(Number);
      const [ey, em, ed] = dateRange.end.split('-').map(Number);
      if (sy && sm && sd && ey && em && ed) {
        const start = new Date(sy, sm - 1, sd, 12, 0, 0);
        const end = new Date(ey, em - 1, ed, 12, 0, 0);
        const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        
        // If range is between 1 and 65 days, render the week-aligned range
        if (diffDays > 0 && diffDays <= 65) {
          const firstDayOfWeek = start.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
          const emptySlots = Array.from({ length: firstDayOfWeek });
          const rawDays: { dateStr: string; isToday: boolean; dayNum: number; currMonth: number }[] = [];
          
          let curr = new Date(start);
          const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          
          while (curr <= end) {
            const dateStr = normalizeDate(curr);
            const isToday = dateStr === todayStr;
            const dayNum = curr.getDate();
            const currMonth = curr.getMonth();

            rawDays.push({
              dateStr,
              isToday,
              dayNum,
              currMonth
            });
            curr.setDate(curr.getDate() + 1);
          }

          const days = rawDays.map((d, idx) => {
            const isStart = idx === 0;
            const isEnd = idx === rawDays.length - 1;
            const isMonthStart = d.dayNum === 1;

            let displayLabel = String(d.dayNum);
            if (isStart || isEnd || isMonthStart) {
              displayLabel = `${d.dayNum}-${monthsShort[d.currMonth]}`;
            }

            return {
              dateStr: d.dateStr,
              isToday: d.isToday,
              displayLabel
            };
          });

          return { emptySlots, days };
        }
      }
    }

    // Fallback: Standard month view (1st to last day of selectedMonth)
    const mapping = findMonthMapping(monthMappings, selectedMonth);
    let ym = mapping ? (getMonthKeyFromLabel(mapping.label) || mapping.startDate.slice(0, 7)) : getMonthKeyFromLabel(selectedMonth);

    if (!ym || !ym.includes('-')) {
      ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    const [year, month] = ym.split('-').map(Number);
    const firstDayIndex = new Date(year, month - 1, 1).getDay();
    const totalDays = new Date(year, month, 0).getDate();
    const emptySlots = Array.from({ length: firstDayIndex });
    const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const days: { dateStr: string; isToday: boolean; displayLabel: string }[] = [];

    for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const isToday = dateStr === todayStr;
      const isStart = dayNum === 1;
      const isEnd = dayNum === totalDays;
      const displayLabel = (isStart || isEnd)
        ? `${dayNum}-${monthsShort[month - 1]}`
        : String(dayNum);
      days.push({
        dateStr,
        isToday,
        displayLabel
      });
    }

    return { emptySlots, days };
  }, [dateRange, selectedMonth, monthMappings]);

  const renderDayCell = (dateStr: string, isToday: boolean, customLabel?: string) => {
    const dayData = stats.dailyMap[dateStr];
    const hasExp = dayData && dayData.exp > 0;
    const hasInc = dayData && dayData.inc > 0;
    
    // Check if within active date range
    const isWithinRange = (!dateRange.start || dateStr >= dateRange.start) && (!dateRange.end || dateStr <= dateRange.end);

    return (
      <button
        key={dateStr}
        type="button"
        onClick={() => onSelectDate(dateStr)}
        className={`relative min-h-[58px] sm:min-h-[64px] px-0.5 py-1 sm:p-1.5 rounded-xl border transition-colors duration-150 cursor-pointer flex flex-col items-center justify-center gap-0.5 active:scale-95 text-center min-w-0 ${
          isToday
            ? 'border-2 border-white bg-white/15 text-white shadow-sm'
            : isWithinRange
            ? 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/25 text-zinc-200'
            : 'border-white/[0.04] bg-white/[0.01] text-zinc-600'
        }`}
        style={isToday ? { borderColor: 'var(--theme-active-pill-bg, #FFFFFF)' } : undefined}
      >
        {isToday && (
          <span
            className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white"
            style={{ backgroundColor: 'var(--theme-active-pill-bg, #FFFFFF)' }}
          />
        )}

        <span
          data-theme-active-pill={isToday ? 'true' : undefined}
          className={`text-[8px] min-[380px]:text-[9px] sm:text-[11px] font-bold leading-none mb-0.5 shrink-0 whitespace-nowrap tracking-tighter sm:tracking-tight ${
            isToday ? 'text-zinc-950 bg-white px-1 sm:px-1.5 py-0.5 rounded-md' : isWithinRange ? 'text-zinc-300' : 'text-zinc-600'
          }`}
        >
          {customLabel || dateStr.split('-')[2]}
        </span>

        {hasExp && (
          <span
            className="w-full text-center text-[8px] min-[380px]:text-[9px] sm:text-[10px] font-extrabold tabular-nums leading-tight tracking-tighter sm:tracking-normal whitespace-nowrap overflow-hidden text-ellipsis"
            style={{ color: 'var(--theme-expense-text, #FF6B4A)' }}
          >
            -{formatNumberLocale(dayData!.exp, lang)}
          </span>
        )}
        {hasInc && (
          <span
            className="w-full text-center text-[8px] min-[380px]:text-[9px] sm:text-[10px] font-extrabold tabular-nums leading-tight tracking-tighter sm:tracking-normal whitespace-nowrap overflow-hidden text-ellipsis"
            style={{ color: 'var(--theme-income-text, #38BDF8)' }}
          >
            +{formatNumberLocale(dayData!.inc, lang)}
          </span>
        )}
        {!hasExp && !hasInc && (
          <span className="text-[8px] text-zinc-600 font-bold">—</span>
        )}
      </button>
    );
  };

  // Filtered Chart Categories: strictly Top 5 for active chartType (reuses pre-normalized entries)
  const filteredChartCategories = useMemo(() => {
    const catMap: Record<string, { val: number; rawCat: string }> = {};

    for (let i = 0; i < normalizedEntries.length; i++) {
      const { tx, val } = normalizedEntries[i];
      if (tx.type !== chartType) continue;
      const rawCat = tx.category || '';
      const c = cleanCategoryName(rawCat, lang);
      let entry = catMap[c];
      if (!entry) {
        entry = { val: 0, rawCat: rawCat || c };
        catMap[c] = entry;
      }
      entry.val += Math.abs(val);
    }

    const top5 = Object.entries(catMap)
      .map(([cat, info]) => ({
        cat,
        rawCat: info.rawCat,
        val: info.val,
        percent: '0',
        isOthers: false
      }))
      .sort((a, b) => b.val - a.val)
      .slice(0, 5);

    const baseTotal = top5.reduce((sum, item) => sum + item.val, 0) || 1;

    return top5.map(item => ({
      ...item,
      percent: ((item.val / baseTotal) * 100).toFixed(1),
      isOthers: false
    }));
  }, [normalizedEntries, chartType, lang]);

  const donutSegments = useMemo(() => {
    const circumference = 326.72; // 2 * pi * 52
    let offset = 0;
    return filteredChartCategories.map((item, idx) => {
      const pct = Math.max(0, Math.min(100, Number(item.percent) || 0));
      const arcLength = (pct / 100) * circumference;
      const seg = {
        cat: item.cat,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
        strokeDasharray: `${arcLength} ${circumference}`,
        strokeDashoffset: -offset
      };
      offset += arcLength;
      return seg;
    });
  }, [filteredChartCategories]);

  const chartDisplayedTotal = useMemo(() => {
    return filteredChartCategories.reduce((sum, item) => sum + item.val, 0);
  }, [filteredChartCategories]);

  const top5Ratio = useMemo(() => {
    const overallTotal = (chartType === 'Expense' ? stats.exp : stats.inc) || 0;
    if (overallTotal <= 0) return 0;
    return Math.min(100, Math.round((chartDisplayedTotal / overallTotal) * 100));
  }, [chartType, stats.exp, stats.inc, chartDisplayedTotal]);

  // Load category budgets for the active month from localStorage
  const activeCategoryBudgets = useMemo<Record<string, number>>(() => {
    if (globalFilterMode !== 'month') return {};
    const mapping = findMonthMapping(monthMappings, selectedMonth);
    const candidateKeys = [
      selectedMonth,
      mapping?.label,
      getMonthKeyFromLabel(selectedMonth)
    ].filter((k): k is string => Boolean(k));

    for (const key of candidateKeys) {
      try {
        const saved = localStorage.getItem(`app_category_budgets_${currentTab}_${key}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
            return parsed;
          }
        }
      } catch {}
    }
    return {};
  }, [currentTab, selectedMonth, globalFilterMode, monthMappings, budgetVersion]);

  const getCategoryBudgetVal = (cat: string): number => {
    const en = cleanCategoryName(cat, 'en');
    const bn = cleanCategoryName(cat, 'bn');
    const raw = String(cat).trim();
    const alpha = en.toLowerCase().replace(/[^a-z0-9]/g, '');

    const candidates = [
      en,
      en.toLowerCase(),
      alpha,
      bn,
      bn.toLowerCase(),
      raw,
      raw.toLowerCase()
    ];

    for (const k of candidates) {
      if (k && activeCategoryBudgets[k] !== undefined && Number(activeCategoryBudgets[k]) > 0) {
        return Number(activeCategoryBudgets[k]);
      }
    }
    return 0;
  };

  // All Categories Breakdown (Expense & Income) for filtered range (reuses pre-normalized entries)
  const filteredAllCategoryBreakdown = useMemo(() => {
    const catMap: Record<string, { total: number; count: number; rawCat: string }> = {};

    for (let i = 0; i < normalizedEntries.length; i++) {
      const { tx, val } = normalizedEntries[i];
      if (tx.type !== categoryBreakdownType) continue;
      const rawCat = tx.category || '';
      const c = cleanCategoryName(rawCat, lang);
      let entry = catMap[c];
      if (!entry) {
        entry = { total: 0, count: 0, rawCat: rawCat || c };
        catMap[c] = entry;
      }
      entry.total += Math.abs(val);
      entry.count += 1;
    }

    const targetTotal = categoryBreakdownType === 'Expense' ? stats.exp : stats.inc;
    const baseTotal = targetTotal || 1;

    return Object.entries(catMap)
      .map(([cat, info]) => {
        const budget = categoryBreakdownType === 'Expense' ? getCategoryBudgetVal(info.rawCat || cat) : 0;
        const hasBudget = budget > 0;
        const remain = hasBudget ? budget - info.total : 0;
        const isOverBudget = hasBudget && info.total > budget;
        return {
          cat,
          rawCat: info.rawCat,
          total: info.total,
          count: info.count,
          percent: ((info.total / baseTotal) * 100).toFixed(1),
          budget,
          hasBudget,
          remain,
          isOverBudget
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [normalizedEntries, categoryBreakdownType, stats.exp, stats.inc, lang, activeCategoryBudgets]);

  // Monthly History Comparison
  const monthlyHistory = useMemo(() => {
    if (globalFilterMode !== 'all') return [];
    const map: Record<string, { inc: number; exp: number; topCat: string; topCatVal: number }> = {};
    const catByMonth: Record<string, Record<string, number>> = {};

    transactions.forEach(tx => {
      if (tx.isAutoArrear) return;
      const clean = normalizeDate(tx.date);
      const [y, m] = clean.split('-');
      const monthKey = `${y}-${m}`;
      if (!map[monthKey]) {
        map[monthKey] = { inc: 0, exp: 0, topCat: '', topCatVal: 0 };
        catByMonth[monthKey] = {};
      }
      const val = evaluateExpression(tx.value);
      if (tx.type === 'Expense') {
        map[monthKey].exp += val;
        const c = cleanCategoryName(tx.category || '', lang);
        catByMonth[monthKey][c] = (catByMonth[monthKey][c] || 0) + val;
      } else {
        map[monthKey].inc += val;
      }
    });

    return Object.keys(map)
      .sort()
      .reverse()
      .slice(0, 12)
      .map(mk => {
        const data = map[mk];
        const [y, m] = mk.split('-').map(Number);
        const d = new Date(y, m - 1, 1);
        const label = d.toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', {
          month: 'short',
          year: 'numeric'
        });

        const cats = catByMonth[mk] || {};
        let topCat = 'None';
        let topCatVal = 0;
        Object.entries(cats).forEach(([c, v]) => {
          if (v > topCatVal) {
            topCat = c;
            topCatVal = v;
          }
        });

        const net = data.inc - data.exp;
        return {
          monthKey: mk,
          label,
          inc: data.inc,
          exp: data.exp,
          net,
          topCat,
          topCatVal
        };
      });
  }, [transactions, lang, globalFilterMode]);

  const categoryModalTransactions = useMemo(() => {
    if (!selectedCategoryModal) return [];
    const sNorm = cleanCategoryName(selectedCategoryModal, 'en').toLowerCase();
    const inRange = displayTransactions.filter(tx =>
      cleanCategoryName(tx.category, 'en').toLowerCase() === sNorm
    );
    return inRange.length > 0 ? inRange : transactions;
  }, [selectedCategoryModal, displayTransactions, transactions]);

  return (
    <div className="space-y-3 sm:space-y-4 pb-12 animate-fadeIn">
      {/* ON-SCREEN DASHBOARD VIEW (HIDDEN IN PRINT) */}
      <div className="print:hidden space-y-3 sm:space-y-4">

      {/* ABOVE-THE-FOLD CONTAINER: BALANCED 3-SECTION FRONT PAGE (HERO + ACTIONS + TOP 5 BREAKDOWN) */}
      <div className="max-sm:min-h-[min(calc(var(--main-h,calc(100dvh-130px))-20px),650px)] flex flex-col max-sm:justify-evenly gap-[clamp(8px,1.2dvh,13px)] sm:gap-4">

      {/* 2. HERO FINANCIAL DASHBOARD CARDS */}
      <div
        data-theme-hero-card="true"
        className="rounded-2xl bg-gradient-to-br from-[#16202A] via-[#18222C] to-[#131A22] text-zinc-100 p-[clamp(12px,1.6dvh,16px)] sm:p-5 border border-white/10 shadow-xl shadow-black/35 relative overflow-hidden"
      >
        {/* Subtle ambient radial highlights matching reference card */}
        <div
          data-theme-hero-glow="true"
          className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full bg-teal-500/10 blur-2xl"
        />
        <div
          data-theme-hero-glow="true"
          className="pointer-events-none absolute -bottom-14 -left-10 w-44 h-44 rounded-full bg-emerald-500/10 blur-2xl"
        />

        {/* Top Header of Hero Card: Month Filter, Day Count & Savings Rate */}
        <div className="relative z-10 flex items-center justify-between pb-2.5 mb-2.5 gap-1.5 border-b border-white/[0.06]">
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {globalFilterMode === 'month' ? (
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
                  onChange={e => setSelectedMonth(e.target.value)}
                  className="h-7 sm:h-8 bg-white/[0.06] border-0 text-zinc-100 text-[11px] sm:text-xs font-bold rounded-xl px-2 sm:px-2.5 py-0.5 min-w-0 max-w-[130px] sm:max-w-none truncate focus:outline-none focus:ring-2 focus:ring-white/15 cursor-pointer transition-all"
                >
                  {monthOptions.map(m => (
                    <option key={m.val} value={m.val}>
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
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-bold text-white shrink-0">
                <Globe className="w-4 h-4 text-white shrink-0" />
                <span>{t('All-Time Overview', 'লাইফটাইম সর্বমোট')}</span>
              </div>
            )}
          </div>

          {/* Day Count & Savings Percentage Badges */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {dayCount > 0 && (
              <span className="text-[10px] text-zinc-300 font-bold px-2 py-0.5 sm:py-1 rounded-lg bg-white/[0.06] tabular-nums whitespace-nowrap">
                {dayCount} {dayCount === 1 ? t('Day', 'দিন') : t('Days', 'দিন')}
              </span>
            )}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 sm:py-1 rounded-lg tabular-nums whitespace-nowrap ${
                Number(stats.savingsRate) < 0
                  ? 'text-[#FF8066] bg-rose-500/15'
                  : 'text-emerald-300 bg-emerald-500/12'
              }`}
              title={t('Savings Rate: (Income - Expense) / Income', 'সঞ্চয়ের হার: (আয় - খরচ) / আয়')}
            >
              {t('Save', 'সঞ্চয়')} {stats.savingsRate}%
            </span>
          </div>
        </div>

        {/* Balance + Inset Income/Expense Card */}
        <div className="relative z-10 space-y-2.5 sm:space-y-3">
          {/* Top: Balance Label + Large Single-Line Value */}
          <div className="px-0.5 space-y-1">
            <div className="flex items-center gap-1.5 text-zinc-300/90">
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-400 shrink-0" />
              <span className="text-[11px] sm:text-xs font-medium tracking-wide leading-none">
                {t('Balance', 'ব্যালেন্স')}
              </span>
            </div>
            <FitSingleLineValue
              value={`${stats.net < 0 ? '-' : ''}৳${formatNumberLocale(Math.abs(stats.net), lang)}`}
              maxPx={36}
              minPx={10}
              align="left"
              className={`font-bold tracking-tight ${
                stats.net >= 0 ? 'text-white' : 'text-[#F87171]'
              }`}
            />
          </div>

          {/* Bottom Inset Card: Income | Divider | Expense */}
          <div className="rounded-xl sm:rounded-2xl bg-white/[0.045] border border-white/[0.09] px-3 py-2.5 sm:px-4 sm:py-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            {/* Income */}
            <div className="min-w-0 flex flex-col items-center justify-center gap-1">
              <div className="flex items-center justify-center gap-1.5">
                <span className="w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <ArrowDown className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[2.5]" />
                </span>
                <span className="text-[11px] sm:text-xs font-medium text-zinc-300 leading-none whitespace-nowrap">
                  {t('Income', 'আয়')}
                </span>
              </div>
              <span style={{ color: 'var(--theme-income-text, #4ADE80)' }} className="w-full block">
                <FitSingleLineValue
                  value={`৳${formatNumberLocale(stats.inc, lang)}`}
                  maxPx={21}
                  minPx={9}
                  align="center"
                  className="font-bold"
                />
              </span>
            </div>

            {/* Vertical Divider */}
            <div className="w-px h-8 sm:h-9 bg-white/10 justify-self-center" />

            {/* Expense */}
            <div className="min-w-0 flex flex-col items-center justify-center gap-1">
              <div className="flex items-center justify-center gap-1.5">
                <span className="w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-rose-500/20 text-[#F87171] flex items-center justify-center shrink-0">
                  <ArrowUp className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[2.5]" />
                </span>
                <span className="text-[11px] sm:text-xs font-medium text-zinc-300 leading-none whitespace-nowrap">
                  {t('Expense', 'খরচ')}
                </span>
              </div>
              <span style={{ color: 'var(--theme-expense-text, #F87171)' }} className="w-full block">
                <FitSingleLineValue
                  value={`৳${formatNumberLocale(stats.exp, lang)}`}
                  maxPx={21}
                  minPx={9}
                  align="center"
                  className="font-bold"
                />
              </span>
            </div>
          </div>
          {/* Savings Summary Strip (Category: Savings / 365 Money Plant) */}
          <button
            type="button"
            onClick={onOpenMoneyPlant}
            disabled={!onOpenMoneyPlant}
            className="w-full rounded-xl bg-emerald-500/[0.08] hover:bg-emerald-500/[0.13] border border-emerald-500/20 px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <PiggyBank className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] sm:text-xs font-bold text-emerald-200 leading-none block truncate">
                  {t('Total Savings', 'মোট সঞ্চয়')}
                </span>
                {globalFilterMode === 'month' && stats.savingsPeriod !== stats.savingsLifetime && (
                  <span className="text-[9.5px] font-medium text-emerald-300/75 tabular-nums block mt-0.5 truncate">
                    {t('This month:', 'এই মাসে:')} ৳{formatNumberLocale(stats.savingsPeriod, lang)}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-sm sm:text-base font-extrabold text-emerald-300 tabular-nums">
                ৳{formatNumberLocale(stats.savingsLifetime, lang)}
              </span>
              {onOpenMoneyPlant && (
                <ChevronRight className="w-3.5 h-3.5 text-emerald-300/70" />
              )}
            </div>
          </button>
        </div>
      </div>

      {/* QUICK ACTION CARDS: INCOME | EXPENSE | BUDGET | BAJAR LIST | 365 MONEY PLANT */}
      {(onQuickEntry || onOpenBudget || onOpenBajarList || onOpenMoneyPlant) && (
        <div className="w-full grid grid-cols-5 gap-1 sm:gap-2.5 shrink-0">
          {onQuickEntry && !isReadOnly && (
            <button
              type="button"
              onClick={() => onQuickEntry('Income')}
              className="flex flex-col items-center justify-center gap-1 sm:gap-1.5 py-[clamp(7px,1dvh,10px)] sm:py-3 px-0.5 sm:px-2 rounded-2xl bg-[#181F28]/90 hover:bg-[#1E2733] shadow-md shadow-black/20 group cursor-pointer active:scale-95 transition-colors duration-100 min-w-0"
            >
              <div className="w-7.5 h-7.5 sm:w-10 sm:h-10 rounded-full bg-sky-500/15 group-hover:bg-sky-500/25 flex items-center justify-center transition-colors shrink-0">
                <ArrowDown className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] text-income stroke-[2.3]" />
              </div>
              <span className="text-[9.5px] sm:text-xs font-bold text-zinc-200 group-hover:text-white tracking-tight leading-[1.15] text-center">
                {t('Income', 'আয়')}
              </span>
            </button>
          )}

          {onQuickEntry && !isReadOnly && (
            <button
              type="button"
              onClick={() => onQuickEntry('Expense')}
              className="flex flex-col items-center justify-center gap-1 sm:gap-1.5 py-[clamp(7px,1dvh,10px)] sm:py-3 px-0.5 sm:px-2 rounded-2xl bg-[#181F28]/90 hover:bg-[#1E2733] shadow-md shadow-black/20 group cursor-pointer active:scale-95 transition-colors duration-100 min-w-0"
            >
              <div className="w-7.5 h-7.5 sm:w-10 sm:h-10 rounded-full bg-rose-500/15 group-hover:bg-rose-500/25 flex items-center justify-center transition-colors shrink-0">
                <ArrowUp className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] text-[#FF6B4A] stroke-[2.3]" />
              </div>
              <span className="text-[9.5px] sm:text-xs font-bold text-zinc-200 group-hover:text-white tracking-tight leading-[1.15] text-center">
                {t('Expense', 'খরচ')}
              </span>
            </button>
          )}

          {onOpenBudget && (
            <button
              type="button"
              onClick={onOpenBudget}
              className="flex flex-col items-center justify-center gap-1 sm:gap-1.5 py-[clamp(7px,1dvh,10px)] sm:py-3 px-0.5 sm:px-2 rounded-2xl bg-[#181F28]/90 hover:bg-[#1E2733] shadow-md shadow-black/20 group cursor-pointer active:scale-95 transition-colors duration-100 min-w-0"
            >
              <div className="w-7.5 h-7.5 sm:w-10 sm:h-10 rounded-full bg-teal-500/15 group-hover:bg-teal-500/25 flex items-center justify-center transition-colors shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] text-teal-300 stroke-[2.3]" />
              </div>
              <span className="text-[9.5px] sm:text-xs font-bold text-zinc-200 group-hover:text-white tracking-tight leading-[1.15] text-center">
                {t('Budget', 'বাজেট')}
              </span>
            </button>
          )}

          {onOpenBajarList && (
            <button
              type="button"
              onClick={onOpenBajarList}
              className="flex flex-col items-center justify-center gap-1 sm:gap-1.5 py-[clamp(7px,1dvh,10px)] sm:py-3 px-0.5 sm:px-2 rounded-2xl bg-[#181F28]/90 hover:bg-[#1E2733] shadow-md shadow-black/20 group cursor-pointer active:scale-95 transition-colors duration-100 min-w-0"
            >
              <div className="w-7.5 h-7.5 sm:w-10 sm:h-10 rounded-full bg-amber-500/15 group-hover:bg-amber-500/25 flex items-center justify-center transition-colors shrink-0">
                <ShoppingBasket className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] text-amber-300 stroke-[2.3]" />
              </div>
              <span className="text-[9.5px] sm:text-xs font-bold text-zinc-200 group-hover:text-white tracking-tight leading-[1.15] text-center">
                {t('Bajar List', 'বাজার লিস্ট')}
              </span>
            </button>
          )}

          {onOpenMoneyPlant && (
            <button
              type="button"
              onClick={onOpenMoneyPlant}
              className="flex flex-col items-center justify-center gap-1 sm:gap-1.5 py-[clamp(7px,1dvh,10px)] sm:py-3 px-0.5 sm:px-2 rounded-2xl bg-[#181F28]/90 hover:bg-[#1E2733] shadow-md shadow-black/20 group cursor-pointer active:scale-95 transition-colors duration-100 min-w-0"
            >
              <div className="w-7.5 h-7.5 sm:w-10 sm:h-10 rounded-full bg-emerald-500/15 group-hover:bg-emerald-500/25 flex items-center justify-center transition-colors shrink-0">
                <Sprout className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] text-emerald-300 stroke-[2.3]" />
              </div>
              <span className="text-[9px] sm:text-[11px] font-bold text-zinc-200 group-hover:text-white tracking-tight leading-[1.1] text-center">
                {t('365 Money Plant', '৩৬৫ মানি প্ল্যান্ট')}
              </span>
            </button>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. CATEGORY DONUT CHART (LEFT CIRCLE, RIGHT TOP 5) */}
      {/* ======================================================== */}
      <div className="flex flex-col gap-2.5 sm:gap-3 bg-[#1A2029]/90 backdrop-blur-md text-zinc-100 rounded-2xl p-[clamp(11px,1.5dvh,16px)] sm:p-5 border border-white/[0.08] shadow-lg shadow-black/25">
        <div className="flex flex-row items-center justify-between gap-2 pb-2 sm:pb-2.5 border-b border-white/[0.06] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 ${
              chartType === 'Expense'
                ? 'bg-rose-500/15 text-[#FF6B4A]'
                : 'bg-sky-500/15 text-income'
            }`}>
              <PieChart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[12.5px] sm:text-sm font-bold text-zinc-100 leading-tight truncate">
                {chartType === 'Expense' ? t('Expense Breakdown', 'ব্যয় বিশ্লেষণ') : t('Income Breakdown', 'আয় বিশ্লেষণ')}
              </h3>
              <span className="text-[10px] sm:text-[11px] text-zinc-400 font-medium block truncate mt-0.5">
                {dateRange.label} · {t('Top 5 Category', 'শীর্ষ ৫টি খাত')}
              </span>
            </div>
          </div>

          {/* Expense vs Income toggle */}
          <div className="flex items-center bg-white/[0.06] p-0.5 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setChartType('Expense')}
              className={`px-2.5 sm:px-3 py-1 rounded-[9px] text-[10.5px] sm:text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                chartType === 'Expense' ? 'bg-[#E04F33] text-white shadow-xs' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t('Expense', 'খরচ')}
            </button>
            <button
              type="button"
              onClick={() => setChartType('Income')}
              className={`px-2.5 sm:px-3 py-1 rounded-[9px] text-[10.5px] sm:text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                chartType === 'Income' ? 'bg-[#0EA5E9] text-white shadow-xs' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t('Income', 'আয়')}
            </button>
          </div>
        </div>

        {filteredChartCategories.length === 0 ? (
          <div className="flex items-center justify-center py-6 text-center text-zinc-400 text-xs">
            {chartType === 'Expense'
              ? t('No expense records found for this period.', 'এই সময়ের জন্য কোনো খরচের রেকর্ড পাওয়া যায়নি।')
              : t('No income records found for this period.', 'এই সময়ের জন্য কোনো আয়ের রেকর্ড পাওয়া যায়নি।')}
          </div>
        ) : (
          <div className="flex flex-row items-center gap-3.5 sm:gap-6 py-0.5">
            {/* Left Side: Circle Donut Chart */}
            <div className="relative flex items-center justify-center shrink-0">
              <svg viewBox="0 0 160 160" className="w-[clamp(108px,14dvh,130px)] h-[clamp(108px,14dvh,130px)] sm:w-40 sm:h-40 -rotate-90">
                <circle
                  data-theme-donut-track="true"
                  cx="80"
                  cy="80"
                  r="52"
                  strokeWidth="22"
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                />
                {donutSegments.map(seg => (
                  <circle
                    key={seg.cat}
                    cx="80"
                    cy="80"
                    r="52"
                    strokeWidth="22"
                    fill="none"
                    stroke={seg.color}
                    strokeDasharray={seg.strokeDasharray}
                    strokeDashoffset={seg.strokeDashoffset}
                    className="transition-all duration-700"
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                <span
                  className="text-[12px] sm:text-sm font-black tabular-nums leading-tight"
                  style={{
                    color: chartType === 'Expense' ? 'var(--theme-expense-text, #FF6B4A)' : 'var(--theme-income-text, #38BDF8)'
                  }}
                >
                  {formatNumberLocale(chartDisplayedTotal, lang)}
                </span>
                <span className="text-[10px] sm:text-[10.5px] font-bold text-zinc-400 tabular-nums leading-tight mt-0.5">
                  {top5Ratio}%
                </span>
              </div>
            </div>

            {/* Right Side: Only Top 5 Categories */}
            <div className="flex-1 min-w-0 space-y-1 sm:space-y-2">
              {filteredChartCategories.map((item, idx) => {
                const color = DONUT_PALETTE[idx % DONUT_PALETTE.length];

                return (
                  <button
                    key={item.cat}
                    type="button"
                    onClick={() => item.rawCat && setSelectedCategoryModal(item.rawCat || item.cat)}
                    className="w-full flex items-center justify-between gap-1.5 text-[11px] sm:text-xs hover:bg-white/[0.05] px-1.5 py-[3.5px] sm:py-1 rounded-lg transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                      <span
                        className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-semibold text-zinc-100 truncate">
                        {item.cat}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 tabular-nums">
                      <span className="text-[10px] sm:text-[10.5px] font-semibold text-zinc-400">
                        {item.percent}%
                      </span>
                      <span
                        className="font-extrabold text-right"
                        style={{
                          color: chartType === 'Expense' ? 'var(--theme-expense-text, #FF6B4A)' : 'var(--theme-income-text, #38BDF8)'
                        }}
                      >
                        {chartType === 'Expense' ? '-' : '+'}{formatNumberLocale(item.val, lang)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      </div>
      {/* END ABOVE-THE-FOLD CONTAINER */}

      {/* 4. DYNAMIC CALENDAR / RANGE GRID */}
      {globalFilterMode === 'month' && (
        <div className="bg-[#1B1F26]/80 backdrop-blur-md text-zinc-100 rounded-2xl p-2.5 sm:p-5 border border-white/[0.09] shadow-lg shadow-black/25 space-y-3.5 [content-visibility:auto] [contain-intrinsic-size:auto_420px]">
          {/* Header */}
          <div className="flex items-center justify-between px-1 sm:px-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white/10 border border-white/20 text-white flex items-center justify-center shrink-0 shadow-xs">
                <CalendarDays className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-zinc-100 tracking-tight">
                  {t('Monthly Calendar', 'মাসিক ক্যালেন্ডার')}
                </h3>
                <p className="text-[11px] text-zinc-400 font-medium">
                  {monthLabel} · {t('Tap day for details', 'বিস্তারিত দেখতে ক্লিক করুন')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCalendarGrid(!showCalendarGrid)}
              className="text-xs font-semibold text-zinc-200 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{showCalendarGrid ? t('Hide Grid', 'গ্রিড লুকান') : t('Show Grid', 'গ্রিড দেখুন')}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showCalendarGrid ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <AnimatePresence initial={false}>
            {showCalendarGrid && (
              <m.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-3 overflow-hidden"
              >
                {/* Standard 7-Column (Sun - Sat) Calendar Grid */}
                <div className="grid grid-cols-7 gap-0.5 sm:gap-2 text-center text-[10px] font-bold text-zinc-400 py-0.5">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                    <span key={d} className="tracking-tight">{d}</span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-0.5 sm:gap-2">
                  {calendarGrid.emptySlots.map((_, idx) => (
                    <div key={`empty-${idx}`} className="min-h-[58px] sm:min-h-[64px]" />
                  ))}
                  {calendarGrid.days.map(d => renderDayCell(d.dateStr, d.isToday, d.displayLabel))}
                </div>

                {/* Bottom Legend */}
                <div className="flex items-center justify-center gap-4 sm:gap-6 pt-2 text-[10px] sm:text-[11px] font-medium text-zinc-400">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B4A] shrink-0" />
                    <span className="text-zinc-200 font-bold">{t('Expense', 'খরচ')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] shrink-0" />
                    <span className="text-zinc-200 font-bold">{t('Income', 'আয়')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-zinc-400 shrink-0" />
                    <span>{t('Today', 'আজ')}</span>
                  </div>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* ======================================================== */}
      {/* 8. CATEGORY BREAKDOWN REPORT (MATCHING DETAILS TAB FONT SIZE) */}
      {/* ======================================================== */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md text-zinc-100 rounded-2xl p-3.5 sm:p-5 border border-white/[0.09] shadow-lg shadow-black/25 space-y-3.5 [content-visibility:auto] [contain-intrinsic-size:auto_520px]">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-white/10 text-white border border-white/20 flex items-center justify-center shrink-0">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-zinc-100">
                {t('Category Breakdown Report', 'ক্যাটাগরিভিত্তিক বিস্তারিত রিপোর্ট')}
              </h3>
              <p className="text-[10px] text-zinc-400">
                {t('Tap any category to view individual transaction list', 'যেকোনো ক্যাটাগরিতে ক্লিক করে বিস্তারিত হিসাব দেখুন')}
              </p>
            </div>
          </div>

          {/* Toggle between Expense and Income */}
          <div className="flex items-center bg-white/[0.05] p-0.5 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setCategoryBreakdownType('Expense')}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                categoryBreakdownType === 'Expense'
                  ? 'bg-[#E04F33] text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t('Expenses', 'খরচ')}
            </button>
            <button
              type="button"
              onClick={() => setCategoryBreakdownType('Income')}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                categoryBreakdownType === 'Income'
                  ? 'bg-[#0EA5E9] text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t('Income', 'আয়')}
            </button>
          </div>
        </div>

        {filteredAllCategoryBreakdown.length === 0 ? (
          <div className="py-6 text-center text-zinc-400 text-xs">
            {t('No categories found for this period.', 'এই সময়ের জন্য কোনো ক্যাটাগরি রেকর্ড নেই।')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
            {filteredAllCategoryBreakdown.map(item => (
              <button
                key={item.cat}
                type="button"
                onClick={() => setSelectedCategoryModal(item.rawCat || item.cat)}
                className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-[11px] cursor-pointer active:scale-98 transition-all text-left group ${
                  item.isOverBudget
                    ? 'bg-rose-500/15 hover:bg-rose-500/20 border-rose-500/35 ring-1 ring-rose-500/30'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08]'
                }`}
                title={t('Click to view details', 'বিস্তারিত দেখতে ক্লিক করুন')}
              >
                {/* Left: Category & record count, ratio */}
                <div className="flex-1 min-w-0 pr-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <span
                      className={`font-bold transition-colors truncate text-[11.5px] ${
                        item.isOverBudget ? 'text-rose-300' : 'text-zinc-100 group-hover:text-white'
                      }`}
                    >
                      {item.cat}
                    </span>
                    {item.isOverBudget && (
                      <span className="text-[8.5px] font-black uppercase tracking-wider text-rose-400 shrink-0 whitespace-nowrap">
                        · Over
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-zinc-400 font-medium mt-0.5 tabular-nums truncate whitespace-nowrap">
                    {item.count} {t('records', 'টি')} · {item.percent}%
                  </div>
                </div>

                {/* Middle: Budget Remain (Centered) */}
                {categoryBreakdownType === 'Expense' && (
                  <div className="shrink-0 text-center px-1.5 min-w-[64px] whitespace-nowrap">
                    {item.hasBudget ? (
                      <div className="flex flex-col items-center justify-center leading-tight tabular-nums whitespace-nowrap">
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider whitespace-nowrap ${
                            item.remain < 0 ? 'text-rose-400' : 'text-amber-300'
                          }`}
                        >
                          {item.remain < 0 ? t('Over', 'বেশি') : t('Remain', 'বাকি')}
                        </span>
                        <span
                          className={`text-[11px] font-extrabold mt-0.5 whitespace-nowrap ${
                            item.remain < 0 ? 'text-rose-300' : 'text-amber-300'
                          }`}
                        >
                          {item.remain >= 0
                            ? formatNumberLocale(item.remain, lang)
                            : `-${formatNumberLocale(Math.abs(item.remain), lang)}`}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center leading-tight tabular-nums whitespace-nowrap">
                        <span className="text-[9px] font-semibold text-zinc-500 uppercase tracking-wider whitespace-nowrap">
                          {t('Remain', 'বাকি')}
                        </span>
                        <span className="text-[11px] text-zinc-500 font-bold mt-0.5">—</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Right: Value */}
                <div
                  className={`flex-1 min-w-0 text-right font-extrabold text-xs tabular-nums whitespace-nowrap truncate ${
                    item.isOverBudget
                      ? 'text-rose-400'
                      : categoryBreakdownType === 'Expense'
                      ? 'text-[#FF6B4A]'
                      : 'text-income'
                  }`}
                >
                  {categoryBreakdownType === 'Expense' ? '-' : '+'}{formatNumberLocale(item.total, lang)}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 6. DAY-WISE BREAKDOWN */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md text-zinc-100 rounded-2xl p-3 sm:p-4 border border-white/[0.09] shadow-lg shadow-black/25 space-y-2">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
          <div className="flex items-center gap-1.5">
            <BarChart2 className="w-4 h-4 text-white" />
            <h3 className="text-[11px] font-bold text-zinc-100 uppercase tracking-tight">
              {t('Day-Wise Breakdown', 'দিনভিত্তিক হিসাব')}
            </h3>
          </div>
        </div>

        <div className="space-y-1">
          {/* Header Row: Date Balance Expense Balance */}
            <div className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-1 px-1.5 py-1 text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider border-b border-white/[0.08] whitespace-nowrap">
            <span className="truncate">{t('Date', 'তারিখ')}</span>
            <span className="text-right truncate">{t('Income', 'আয়')}</span>
            <span className="text-right truncate">{t('Expense', 'ব্যয়')}</span>
            <span className="text-right truncate">{t('Balance', 'ব্যালেন্স')}</span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {filteredDayWiseList.map(item => (
              <div
                key={item.dateStr}
                onClick={() => onSelectDate(item.dateStr)}
                className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-1 items-center py-2 px-1.5 hover:bg-white/[0.05] rounded-xl transition-all cursor-pointer text-[11px] group tabular-nums whitespace-nowrap"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-zinc-100 truncate">
                    {formatDateShortDemo(item.dateStr, lang)}
                  </span>
                  <span className="text-[8px] text-zinc-400 font-bold truncate">
                    ({formatNumberLocale(item.count, lang)} {t('rec', 'টি')})
                  </span>
                </div>
                <div className={`text-right font-bold truncate ${item.inc > 0 ? 'text-income' : 'text-zinc-600'}`}>
                  {item.inc > 0 ? `+${formatNumberLocale(item.inc, lang)}` : '—'}
                </div>
                <div className={`text-right font-bold truncate ${item.exp > 0 ? 'text-[#FF6B4A]' : 'text-zinc-600'}`}>
                  {item.exp > 0 ? `-${formatNumberLocale(item.exp, lang)}` : '—'}
                </div>
                <div className={`text-right font-bold truncate ${item.net >= 0 ? 'text-white' : 'text-[#FF6B4A]'}`}>
                  {formatNumberLocale(item.net, lang)}
                </div>
              </div>
            ))}
          </div>
          {filteredDayWiseList.length === 0 && (
            <div className="py-6 text-center text-zinc-400 text-[10px] italic">
              {t('No activity.', 'কোনো হিসাব নেই।')}
            </div>
          )}
        </div>
      </div>

      {/* 9. MONTHLY HISTORY */}
      {globalFilterMode === 'all' && (
        <div className="bg-[#1B1F26]/80 backdrop-blur-md text-zinc-100 rounded-2xl p-3 sm:p-4 border border-white/[0.09] shadow-lg shadow-black/25 space-y-2">
          <div className="flex items-center gap-1.5 border-b border-white/[0.08] pb-2">
            <RotateCcw className="w-4 h-4 text-white" />
            <h3 className="text-[11px] font-bold text-zinc-100 uppercase tracking-tight">
              {t('Monthly History', 'মাসিক ইতিহাস')}
            </h3>
          </div>
          <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
            <table className="w-full text-left border-collapse min-w-[400px]">
              <thead className="text-[9px] text-zinc-400 font-bold uppercase border-b border-white/[0.08]">
                <tr>
                  <th className="py-1.5 px-1">{t('Month', 'মাস')}</th>
                  <th className="py-1.5 px-1 text-right">{t('Income', 'আয়')}</th>
                  <th className="py-1.5 px-1 text-right">{t('Expense', 'খরচ')}</th>
                  <th className="py-1.5 px-1 text-right">{t('Net', 'ব্যালেন্স')}</th>
                </tr>
              </thead>
              <tbody className="text-[10px] divide-y divide-white/[0.06]">
                {monthlyHistory.map(row => (
                  <tr
                    key={row.monthKey}
                    onClick={() => {
                      setSelectedMonth(row.monthKey);
                      setGlobalFilterMode('month');
                    }}
                    className="hover:bg-white/[0.05] transition-all cursor-pointer"
                  >
                    <td className="py-1.5 px-1 font-bold text-zinc-100">{row.label}</td>
                    <td className="py-1.5 px-1 text-right text-income font-medium">+{formatNumberLocale(row.inc, lang)}</td>
                    <td className="py-1.5 px-1 text-right text-[#FF6B4A] font-medium">-{formatNumberLocale(row.exp, lang)}</td>
                    <td className={`py-1.5 px-1 text-right font-bold ${row.net >= 0 ? 'text-white' : 'text-[#FF6B4A]'}`}>
                      {formatNumberLocale(row.net, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>

      {/* 10. PRINTABLE REPORT VIEW */}
      <div id="printable-report" className="hidden print:block  text-slate-900 bg-white p-4">
        <div className="border-b-2 border-slate-900 pb-3 mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">
              {(() => {
                const [y, m] = selectedMonth.split('-');
                const d = new Date(Number(y), Number(m) - 1, 1);
                const mName = isNaN(d.getTime()) ? 'month' : d.toLocaleDateString('en-US', { month: 'long' }).toLowerCase();
                return `${mName}-${y} হাত খরচ`;
              })()}
            </h1>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Statement Period: {dateRange.label} ({dateRange.start} ~ {dateRange.end})
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-semibold">হাত খরচ Statement</p>
            <p>{new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}</p>
          </div>
        </div>

        <div className="mb-5 print-avoid-break">
          <h2 className="text-sm font-bold uppercase border-b border-slate-400 pb-1 mb-2 text-slate-800">
            1. Financial Summary Overview
          </h2>
          <table className="w-full text-xs border border-slate-300">
            <tbody>
              <tr className="border-b border-slate-200">
                <td className="p-2 font-bold bg-slate-100 w-1/4">Total Income</td>
                <td className="p-2 font-bold text-emerald-700">+{formatNumberLocale(stats.inc, lang)}</td>
                <td className="p-2 font-bold bg-slate-100 w-1/4">Total Expense</td>
                <td className="p-2 font-bold text-rose-700">-{formatNumberLocale(stats.exp, lang)}</td>
              </tr>
              <tr>
                <td className="p-2 font-bold bg-slate-100">Net Balance</td>
                <td className="p-2 font-bold text-slate-900">{stats.net >= 0 ? '+' : ''}{formatNumberLocale(stats.net, lang)}</td>
                <td className="p-2 font-bold bg-slate-100">Total Transactions</td>
                <td className="p-2">{displayTransactions.length} items</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mb-5 print-avoid-break">
          <h2 className="text-sm font-bold uppercase border-b border-slate-400 pb-1 mb-2 text-slate-800">
            2. Day-Wise Breakdown
          </h2>
          <table className="w-full text-xs border border-slate-300">
            <thead>
              <tr className="bg-slate-100 font-bold border-b border-slate-300">
                <th className="p-1.5 text-left">Date</th>
                <th className="p-1.5 text-right">Income</th>
                <th className="p-1.5 text-right">Expense</th>
                <th className="p-1.5 text-right">Balance</th>
                <th className="p-1.5 text-center">Items</th>
              </tr>
            </thead>
            <tbody>
              {filteredDayWiseList.map(item => (
                <tr key={item.dateStr} className="border-b border-slate-200">
                  <td className="p-1.5 text-left font-medium">{formatDateShortDemo(item.dateStr, lang)}</td>
                  <td className="p-1.5 text-right text-emerald-700">{item.inc > 0 ? `+${formatNumberLocale(item.inc, lang)}` : '—'}</td>
                  <td className="p-1.5 text-right text-rose-700">{item.exp > 0 ? `-${formatNumberLocale(item.exp, lang)}` : '—'}</td>
                  <td className="p-1.5 text-right font-bold">{item.hasActivity ? `${item.net >= 0 ? '+' : ''}${formatNumberLocale(item.net, lang)}` : '0'}</td>
                  <td className="p-1.5 text-center">{item.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Details Popup Modal (lazy-loaded on demand) */}
      {selectedCategoryModal && (
        <Suspense fallback={null}>
          <CategoryDetailsModal
            categoryName={selectedCategoryModal}
            transactions={categoryModalTransactions}
            onClose={() => setSelectedCategoryModal(null)}
            onEdit={onEdit}
            onDelete={onDelete}
            lang={lang}
            t={t}
            isReadOnly={isReadOnly}
          />
        </Suspense>
      )}
    </div>
  );
});
