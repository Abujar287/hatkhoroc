import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Sprout, CheckCircle2, PiggyBank, Calendar, X, Undo2, ChevronLeft, Lock } from 'lucide-react';
import { Transaction, MoneyPlantDayRecord } from '../types';
import { formatNumberLocale, getTodayIsoDate, normalizeDate } from '../utils/dateUtils';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import { ModalPortal } from './ModalPortal';

const TOTAL_DAYS = 365;
const TOTAL_TARGET_AMOUNT = (TOTAL_DAYS * (TOTAL_DAYS + 1)) / 2; // 66,795
const DAYS_ARRAY = Array.from({ length: TOTAL_DAYS }, (_, i) => i + 1);
const MONEY_PLANT_NOTE_REGEX = /365\s*money\s*plant\s*[-–:]\s*day\s*(\d{1,3})(?:\D|$)/i;
export const DEFAULT_CHALLENGE_START_DATE = '2026-11-17';

const MONTH_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTH_SHORT_BN = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'] as const;

function toValidIsoDate(raw?: string | null): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  const normalized = normalizeDate(str);
  return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : '';
}

function parseIsoToUtcMs(iso: string): number | null {
  const normalized = toValidIsoDate(iso);
  if (!normalized) return null;
  const parts = normalized.split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
}

function calculateExpectedDays(startIso: string, todayIso: string): number {
  const startMs = parseIsoToUtcMs(startIso);
  const todayMs = parseIsoToUtcMs(todayIso);
  if (startMs === null || todayMs === null || todayMs < startMs) return 0;
  const diffDays = Math.floor((todayMs - startMs) / 86_400_000) + 1;
  return Math.min(TOTAL_DAYS, Math.max(0, diffDays));
}

function getIsoFromUtcMs(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatChallengeDate(iso: string, lang: 'en' | 'bn'): string {
  const normalized = normalizeDate(iso);
  const parts = normalized.split('-');
  if (parts.length !== 3) return iso;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (!y || m < 1 || m > 12 || !d) return iso;
  const monthName = lang === 'bn' ? MONTH_SHORT_BN[m - 1] : MONTH_SHORT_EN[m - 1];
  const dayStr = lang === 'bn' ? formatNumberLocale(d, 'bn') : String(d);
  const yearStr = lang === 'bn' ? formatNumberLocale(y, 'bn').replace(/,/g, '') : String(y);
  return `${dayStr} ${monthName} ${yearStr}`;
}

interface PaidRecord {
  date: string;
  amount: number;
  txId: string;
  count: number;
}

const savingsCatCache = new Map<string, boolean>();

export function isSavingsCategoryName(cat?: string): boolean {
  if (!cat) return false;
  const cached = savingsCatCache.get(cat);
  if (cached !== undefined) return cached;
  const lower = cleanCategoryName(cat, 'en').toLowerCase().trim();
  const res =
    lower.includes('saving') ||
    lower.includes('সঞ্চয়') ||
    lower.includes('সঞ্চয়') ||
    lower === 'dps' ||
    lower.includes('money plant');
  if (savingsCatCache.size > 500) {
    savingsCatCache.clear();
  }
  savingsCatCache.set(cat, res);
  return res;
}

const SAVINGS_LOAN_REPAY_REGEX = /savings\s*loan\s*repay/i;
const SAVINGS_LOAN_REGEX = /savings\s*loan/i;

export function isSavingsLoanRepayNote(note?: string): boolean {
  if (!note || note.length < 16) return false;
  return SAVINGS_LOAN_REPAY_REGEX.test(note);
}

export function isSavingsLoanNote(note?: string): boolean {
  if (!note || note.length < 11) return false;
  return SAVINGS_LOAN_REGEX.test(note) && (note.length < 16 || !SAVINGS_LOAN_REPAY_REGEX.test(note));
}

export function getSavingsDelta(
  tx: { type?: string; category?: string; note?: string },
  absVal: number
): number {
  const isSavCat = isSavingsCategoryName(tx.category);
  if (isSavCat) {
    return tx.type === 'Income' ? -absVal : absVal;
  }
  if (isSavingsLoanRepayNote(tx.note) && tx.type === 'Expense') {
    return absVal;
  }
  if (isSavingsLoanNote(tx.note) && tx.type === 'Income') {
    return -absVal;
  }
  return 0;
}

export function resolveSavingsCategoryName(expenseCategories: string[]): string {
  const existing = expenseCategories.find(c => isSavingsCategoryName(c));
  return existing || 'Savings';
}

interface DayCellProps {
  day: number;
  isPaid: boolean;
  isSelected: boolean;
  isDimmed: boolean;
  paidLabel: string;
  pendingLabel: string;
  onSelect: (day: number) => void;
}

const DayCell = React.memo<DayCellProps>(({
  day,
  isPaid,
  isSelected,
  isDimmed,
  paidLabel,
  pendingLabel,
  onSelect
}) => (
  <button
    type="button"
    onClick={() => onSelect(day)}
    title={`Day ${day} (৳${day}) - ${isPaid ? paidLabel : pendingLabel}`}
    className={`aspect-square min-h-[28px] sm:min-h-[40px] rounded-md sm:rounded-lg border flex items-center justify-center text-[10px] min-[380px]:text-[11px] sm:text-xs font-bold tabular-nums leading-none tracking-tight cursor-pointer active:scale-90 transition-colors ${
      isPaid
        ? 'bg-emerald-500 border-emerald-300/80 text-zinc-950 font-extrabold shadow-xs'
        : 'bg-rose-500/18 border-rose-500/35 text-rose-200 hover:bg-rose-500/28'
    } ${isSelected ? 'ring-2 ring-amber-300 z-10' : ''} ${
      isDimmed ? 'opacity-20' : 'opacity-100'
    }`}
  >
    {day}
  </button>
));

interface MoneyPlant365TabProps {
  transactions: Transaction[];
  moneyPlantData?: MoneyPlantDayRecord[];
  currentTab: string;
  expenseCategories: string[];
  onPayDay: (day: number, amount: number, date: string) => void;
  onUndoPaidDay?: (day: number, txId?: string) => void;
  onSavingsLoan?: (mode: 'take' | 'repay', amount: number, dateStr: string, noteText?: string) => void;
  startDate?: string;
  isStartDateFixed?: boolean;
  onStartDateChange?: (newDate: string) => void;
  isReadOnly?: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const MoneyPlant365Tab: React.FC<MoneyPlant365TabProps> = React.memo(({
  transactions,
  moneyPlantData = [],
  currentTab,
  expenseCategories,
  onPayDay,
  onUndoPaidDay,
  onSavingsLoan,
  startDate = DEFAULT_CHALLENGE_START_DATE,
  isStartDateFixed = false,
  onStartDateChange,
  isReadOnly = false,
  lang,
  t
}) => {
  // Clean up any legacy localStorage map so Entry Details stays the single source of truth
  useEffect(() => {
    try {
      localStorage.removeItem(`app_money_plant_365_${currentTab}`);
    } catch {}
  }, [currentTab]);

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [payDate, setPayDate] = useState<string>(() => getTodayIsoDate());
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'paid'>('all');
  const [showDueDatesModal, setShowDueDatesModal] = useState<boolean>(false);
  const [activeDueDate, setActiveDueDate] = useState<string | null>(null);
  const [showLoanModal, setShowLoanModal] = useState<boolean>(false);
  const [loanMode, setLoanMode] = useState<'take' | 'repay'>('take');
  const [loanAmount, setLoanAmount] = useState<string>('');
  const [loanDate, setLoanDate] = useState<string>(() => getTodayIsoDate());
  const [loanNote, setLoanNote] = useState<string>('');
  const [loanError, setLoanError] = useState<string>('');
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIsoDate());

  useEffect(() => {
    const syncToday = () => {
      const next = getTodayIsoDate();
      setTodayIso(prev => (prev === next ? prev : next));
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', syncToday);
    return () => {
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', syncToday);
    };
  }, []);

  // Single-pass derivation from Entry Details (transactions) as single source of truth.
  // Keeps a day paid as long as at least one active matching entry exists for that day.
  // Savings Loan (Income) subtracts from Total Savings; Repayment (Expense) adds back,
  // without ever touching any 365 Money Plant day entry.
  const { paidMap, paidDateSet, totalSavingsCategoryAmount, loanTaken, loanRepaid, outstandingLoan, stats } = useMemo(() => {
    const byDay: (PaidRecord | undefined)[] = new Array(TOTAL_DAYS + 1);
    const dateSet = new Set<string>();
    let savingsSum = 0;
    let totalLoanTaken = 0;
    let totalLoanRepaid = 0;
    let paidCount = 0;
    let paidAmount = 0;

    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (tx.isAutoArrear) continue;

      const val = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
      const absVal = Math.abs(val || 0);

      const isSav = isSavingsCategoryName(tx.category);

      const note = tx.note;
      const isLoanRepay = isSavingsLoanRepayNote(note);
      const isLoanTake = !isLoanRepay && isSavingsLoanNote(note);

      if (isSav) {
        savingsSum += tx.type === 'Income' ? -absVal : absVal;
      } else if (isLoanRepay && tx.type === 'Expense') {
        savingsSum += absVal;
      } else if (isLoanTake && tx.type === 'Income') {
        savingsSum -= absVal;
      }

      if (isLoanTake && tx.type === 'Income') {
        totalLoanTaken += absVal;
      } else if (isLoanRepay && tx.type === 'Expense') {
        totalLoanRepaid += absVal;
      }

      if (note && note.indexOf('365') !== -1) {
        const match = note.match(MONEY_PLANT_NOTE_REGEX);
        if (match) {
          const dayNum = parseInt(match[1], 10);
          if (dayNum >= 1 && dayNum <= TOTAL_DAYS) {
            const txDate = toValidIsoDate(tx.date);
            if (txDate) dateSet.add(txDate);
            const existing = byDay[dayNum];
            if (!existing) {
              byDay[dayNum] = {
                date: txDate,
                amount: absVal || dayNum,
                txId: tx.id,
                count: 1
              };
              paidCount += 1;
              paidAmount += dayNum;
            } else {
              existing.count += 1;
              if (txDate && (!existing.date || txDate > existing.date)) {
                existing.date = txDate;
                existing.amount = absVal || dayNum;
                existing.txId = tx.id;
              }
            }
          }
        }
      }
    }

    // Merge dedicated Google Sheet Money Plant Data (columns BV:BZ) so sheet-stored days are always honored
    if (Array.isArray(moneyPlantData)) {
      for (let i = 0; i < moneyPlantData.length; i++) {
        const rec = moneyPlantData[i];
        if (!rec) continue;
        const dayNum = Number(rec.day);
        if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > TOTAL_DAYS) continue;
        const statusLower = String(rec.status || 'Paid').trim().toLowerCase();
        if (statusLower === 'pending' || statusLower === 'unpaid' || statusLower === 'deleted') continue;
        const recDate = toValidIsoDate(rec.date);
        if (recDate) dateSet.add(recDate);
        const recAmt = Math.abs(Number(rec.amount) || dayNum) || dayNum;
        const existing = byDay[dayNum];
        if (!existing) {
          byDay[dayNum] = {
            date: recDate,
            amount: recAmt,
            txId: String(rec.txId || ''),
            count: 1
          };
          paidCount += 1;
          paidAmount += dayNum;
        } else {
          if (recDate && (!existing.date || recDate > existing.date)) {
            existing.date = recDate;
          }
          if (!existing.txId && rec.txId) {
            existing.txId = String(rec.txId);
          }
        }
      }
    }

    const pendingCount = TOTAL_DAYS - paidCount;
    const pendingAmount = TOTAL_TARGET_AMOUNT - paidAmount;
    const progressPct = Math.min(100, (paidAmount / TOTAL_TARGET_AMOUNT) * 100);
    const activeLoanDue = Math.max(0, totalLoanTaken - totalLoanRepaid);

    return {
      paidMap: byDay,
      paidDateSet: dateSet,
      totalSavingsCategoryAmount: savingsSum,
      loanTaken: totalLoanTaken,
      loanRepaid: totalLoanRepaid,
      outstandingLoan: activeLoanDue,
      stats: { paidCount, paidAmount, pendingCount, pendingAmount, progressPct }
    };
  }, [transactions, moneyPlantData]);

  const savingsCategoryLabel = useMemo(
    () => cleanCategoryName(resolveSavingsCategoryName(expenseCategories), lang),
    [expenseCategories, lang]
  );

  const normalizedStartDate = useMemo(
    () => toValidIsoDate(startDate) || DEFAULT_CHALLENGE_START_DATE,
    [startDate]
  );

  // Check every single date from startDate through todayIso (inclusive, max 365 days).
  // Any date without a Pay Now record is flagged as due, even if other dates have multiple payments.
  const dueDates = useMemo(() => {
    const startMs = parseIsoToUtcMs(normalizedStartDate);
    const todayMs = parseIsoToUtcMs(todayIso);
    if (startMs === null || todayMs === null || todayMs < startMs) return [] as string[];
    const list: string[] = [];
    const maxEndMs = Math.min(todayMs, startMs + (TOTAL_DAYS - 1) * 86_400_000);
    for (let ms = startMs; ms <= maxEndMs; ms += 86_400_000) {
      const iso = getIsoFromUtcMs(ms);
      if (!paidDateSet.has(iso)) {
        list.push(iso);
      }
    }
    return list;
  }, [normalizedStartDate, todayIso, paidDateSet]);

  const challengeSummary = useMemo(() => {
    const expectedDays = calculateExpectedDays(normalizedStartDate, todayIso);
    const completedDays = stats.paidCount;
    const dueDays = dueDates.length;
    return {
      startDateLabel: formatChallengeDate(normalizedStartDate, lang),
      expectedDays,
      completedDays,
      dueDays
    };
  }, [normalizedStartDate, todayIso, stats.paidCount, dueDates.length, lang]);

  const pendingPlantDays = useMemo(() => {
    if (!showDueDatesModal || !activeDueDate) return [] as number[];
    const list: number[] = [];
    for (let d = 1; d <= TOTAL_DAYS; d++) {
      if (!paidMap[d]) list.push(d);
    }
    return list;
  }, [showDueDatesModal, activeDueDate, paidMap]);

  const paidLabel = t('Paid', 'পরিশোধিত');
  const pendingLabel = t('Pending', 'বাকি');

  const handleOpenDay = useCallback((day: number) => {
    setSelectedDay(day);
    setPayDate(paidMap[day]?.date || getTodayIsoDate());
  }, [paidMap]);

  const handleOpenDueDatesModal = useCallback(() => {
    setActiveDueDate(null);
    setShowDueDatesModal(true);
  }, []);

  const handleOpenLoanModal = useCallback(() => {
    setLoanMode(outstandingLoan > 0 ? 'repay' : 'take');
    setLoanAmount('');
    setLoanDate(getTodayIsoDate());
    setLoanNote('');
    setLoanError('');
    setShowLoanModal(true);
  }, [outstandingLoan]);

  const handleSubmitLoan = useCallback(() => {
    if (isReadOnly || !onSavingsLoan) return;
    const parsed = Number(String(loanAmount).replace(/,/g, '').trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setLoanError(t('Enter a valid amount', 'সঠিক পরিমাণ লিখুন'));
      return;
    }
    if (loanMode === 'take' && parsed > totalSavingsCategoryAmount) {
      setLoanError(
        t(
          `Available savings is ৳${formatNumberLocale(Math.max(0, totalSavingsCategoryAmount), 'en')}`,
          `সেভিংসে পর্যাপ্ত টাকা নেই (আছে ৳${formatNumberLocale(Math.max(0, totalSavingsCategoryAmount), 'bn')})`
        )
      );
      return;
    }
    const cleanDate = normalizeDate(loanDate) || getTodayIsoDate();
    onSavingsLoan(loanMode, parsed, cleanDate, loanNote.trim() || undefined);
    setShowLoanModal(false);
    setLoanAmount('');
    setLoanNote('');
    setLoanError('');
  }, [isReadOnly, onSavingsLoan, loanAmount, loanMode, totalSavingsCategoryAmount, loanDate, loanNote, t]);

  const handlePickPendingDayForDueDate = useCallback((day: number) => {
    if (!activeDueDate || isReadOnly) return;
    setPayDate(activeDueDate);
    setSelectedDay(day);
    setShowDueDatesModal(false);
    setActiveDueDate(null);
  }, [activeDueDate, isReadOnly]);

  const handleConfirmPay = useCallback(() => {
    if (selectedDay === null || isReadOnly) return;
    const day = selectedDay;
    const dateStr = normalizeDate(payDate) || getTodayIsoDate();
    onPayDay(day, day, dateStr);
    setSelectedDay(null);
  }, [selectedDay, payDate, isReadOnly, onPayDay]);

  const handleUndoDay = useCallback(() => {
    if (selectedDay === null || isReadOnly) return;
    const day = selectedDay;
    const existing = paidMap[day];
    onUndoPaidDay?.(day, existing?.txId);
    setSelectedDay(null);
  }, [selectedDay, isReadOnly, paidMap, onUndoPaidDay]);

  const selectedIsPaid = selectedDay !== null ? Boolean(paidMap[selectedDay]) : false;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-2.5 sm:space-y-3 pb-16 select-none">
      {/* Compact Simple Summary Card */}
      <div className="rounded-xl bg-[#151E22] border border-emerald-500/20 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-md shadow-black/25 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sprout className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-[13px] sm:text-sm font-bold text-white leading-none truncate">
              {t('365 Money Plant', '৩৬৫ মানি প্ল্যান্ট')}
            </h2>
          </div>
          <span className="text-[10.5px] font-bold text-emerald-300 tabular-nums shrink-0">
            {stats.paidCount}/{TOTAL_DAYS} · {stats.progressPct.toFixed(1)}%
          </span>
        </div>

        {/* Compact Challenge Schedule Summary Bar */}
        <div className="grid grid-cols-4 gap-1 sm:gap-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] px-1.5 py-1.5 sm:px-2.5">
          {!isReadOnly && onStartDateChange ? (
            <label
              className="relative text-center min-w-0 cursor-pointer rounded-md hover:bg-white/[0.06] transition-colors px-0.5 -mx-0.5"
              title={
                isStartDateFixed
                  ? t('Fixed for this user (tap only to change)', 'এই ইউজারের জন্য ফিক্সড (বদলাতে চাইলে ক্লিক করুন)')
                  : t('Tap to set Start Date', 'শুরুর তারিখ সেট করতে ক্লিক করুন')
              }
            >
              <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-zinc-400 flex items-center justify-center gap-0.5 leading-none truncate">
                {isStartDateFixed && <Lock className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
                {t('Start Date', 'শুরুর তারিখ')}
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-zinc-100 underline decoration-white/25 underline-offset-2 tabular-nums block mt-0.5 leading-tight truncate">
                {challengeSummary.startDateLabel}
              </span>
              <input
                type="date"
                value={normalizedStartDate}
                onChange={e => {
                  const next = toValidIsoDate(e.target.value);
                  if (next && next !== normalizedStartDate) {
                    onStartDateChange(next);
                  }
                }}
                aria-label={t('Set challenge start date', 'চ্যালেঞ্জ শুরুর তারিখ সেট করুন')}
                className="full-area-date-input absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
          ) : (
            <div className="text-center min-w-0">
              <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-zinc-400 flex items-center justify-center gap-0.5 leading-none truncate">
                {isStartDateFixed && <Lock className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
                {t('Start Date', 'শুরুর তারিখ')}
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-zinc-100 tabular-nums block mt-0.5 leading-tight truncate">
                {challengeSummary.startDateLabel}
              </span>
            </div>
          )}
          <div className="text-center min-w-0 border-l border-white/[0.08] pl-1">
            <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-zinc-400 block leading-none truncate">
              {t('Expected Days', 'প্রত্যাশিত দিন')}
            </span>
            <span className="text-[11px] sm:text-xs font-extrabold text-sky-300 tabular-nums block mt-0.5 leading-tight">
              {formatNumberLocale(challengeSummary.expectedDays, lang)}
            </span>
          </div>
          <div className="text-center min-w-0 border-l border-white/[0.08] pl-1">
            <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-zinc-400 block leading-none truncate">
              {t('Completed', 'সম্পন্ন দিন')}
            </span>
            <span className="text-[11px] sm:text-xs font-extrabold text-emerald-300 tabular-nums block mt-0.5 leading-tight">
              {formatNumberLocale(challengeSummary.completedDays, lang)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleOpenDueDatesModal}
            title={t('Tap to view due dates', 'বকেয়া তারিখ দেখতে ক্লিক করুন')}
            className="text-center min-w-0 border-l border-white/[0.08] pl-1 cursor-pointer rounded-r-md hover:bg-white/[0.06] transition-colors"
          >
            <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-zinc-400 block leading-none truncate">
              {t('Due Days', 'বাকি দিন')}
            </span>
            <span
              className={`text-[11px] sm:text-xs font-extrabold tabular-nums inline-block mt-0.5 leading-tight ${
                challengeSummary.dueDays > 0
                  ? 'text-rose-300 underline decoration-rose-300/40 underline-offset-2'
                  : 'text-emerald-300'
              }`}
            >
              {formatNumberLocale(challengeSummary.dueDays, lang)}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-lg bg-emerald-500/12 border border-emerald-500/20 px-2 py-1.5 text-center">
            <span className="text-[9.5px] font-semibold text-emerald-300/90 block leading-none">
              {t('Paid', 'পরিশোধিত')}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-emerald-300 tabular-nums block mt-0.5 leading-tight">
              ৳{formatNumberLocale(stats.paidAmount, lang)}
            </span>
          </div>

          <div className="rounded-lg bg-rose-500/12 border border-rose-500/20 px-2 py-1.5 text-center">
            <span className="text-[9.5px] font-semibold text-rose-300/90 block leading-none">
              {t('Pending', 'বাকি')}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-rose-300 tabular-nums block mt-0.5 leading-tight">
              ৳{formatNumberLocale(stats.pendingAmount, lang)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenLoanModal}
            title={t('Tap to take or repay loan from savings', 'সেভিংস থেকে লোন নিতে বা পরিশোধ করতে ক্লিক করুন')}
            className="rounded-lg bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/20 px-2 py-1.5 text-center cursor-pointer transition-colors"
          >
            <span className="text-[9.5px] font-semibold text-sky-300/90 block leading-none">
              {t('Total Savings', 'মোট সঞ্চয়')}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-sky-300 underline decoration-sky-300/35 underline-offset-2 tabular-nums block mt-0.5 leading-tight">
              {totalSavingsCategoryAmount < 0 ? '-' : ''}৳{formatNumberLocale(Math.abs(totalSavingsCategoryAmount), lang)}
            </span>
            {outstandingLoan > 0 && (
              <span className="text-[8.5px] font-bold text-amber-300 tabular-nums block leading-none mt-0.5 truncate">
                {t('Loan:', 'লোন:')} ৳{formatNumberLocale(outstandingLoan, lang)}
              </span>
            )}
          </button>
        </div>

        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-300"
            style={{ width: `${stats.progressPct}%` }}
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center bg-[#181C24] border border-white/[0.08] p-0.5 rounded-xl">
          {([
            { id: 'all', label: t('All', 'সব') },
            { id: 'pending', label: t('Pending', 'বাকি') },
            { id: 'paid', label: t('Paid', 'পরিশোধিত') }
          ] as const).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilterMode(opt.id)}
              className={`px-2.5 sm:px-3.5 py-1 rounded-[9px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === opt.id
                  ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <span className="text-[10.5px] font-semibold text-zinc-400 whitespace-nowrap tabular-nums">
          {t('10 per row · 1–365', 'প্রতি লাইনে ১০টি · ১–৩৬৫')}
        </span>
      </div>

      {/* Single-Page 10-Column Grid (1-10, 11-20, ..., 361-365) */}
      <div className="rounded-2xl bg-[#151921]/95 border border-white/[0.08] p-2 sm:p-3.5 shadow-lg shadow-black/25">
        <div className="grid grid-cols-10 gap-1 min-[360px]:gap-1.5 sm:gap-2">
          {DAYS_ARRAY.map(day => {
            const isPaid = Boolean(paidMap[day]);
            const isSelected = selectedDay === day;
            const isDimmed =
              (filterMode === 'pending' && isPaid) ||
              (filterMode === 'paid' && !isPaid);

            return (
              <DayCell
                key={day}
                day={day}
                isPaid={isPaid}
                isSelected={isSelected}
                isDimmed={isDimmed}
                paidLabel={paidLabel}
                pendingLabel={pendingLabel}
                onSelect={handleOpenDay}
              />
            );
          })}
        </div>
      </div>

      {/* Pay Now / Paid Details Modal */}
      {selectedDay !== null && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4">
            <div
              onClick={() => setSelectedDay(null)}
              className="fixed inset-0 bg-black/70"
            />
            <div className="relative z-10 w-full max-w-[340px] rounded-2xl bg-[#181D26] border border-white/12 p-5 shadow-2xl shadow-black/70 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-base tabular-nums border ${
                      selectedIsPaid
                        ? 'bg-emerald-500 border-emerald-300 text-zinc-950'
                        : 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    {selectedDay}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white leading-tight">
                      {t('Day', 'দিন')} {selectedDay}
                    </h3>
                    <span
                      className={`text-[11px] font-bold ${
                        selectedIsPaid ? 'text-emerald-400' : 'text-rose-300'
                      }`}
                    >
                      {selectedIsPaid ? t('Paid / Saved', 'পরিশোধিত / সঞ্চিত') : t('Pending', 'বাকি')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white cursor-pointer"
                  aria-label={t('Close', 'বন্ধ করুন')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-[10.5px] font-semibold text-zinc-400 block">
                    {t('Amount', 'পরিমাণ')}
                  </span>
                  <span className="text-2xl font-black text-white tabular-nums">
                    ৳{formatNumberLocale(selectedDay, lang)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10.5px] font-semibold text-zinc-400 block">
                    {t('Category', 'ক্যাটাগরি')}
                  </span>
                  <span className="text-xs font-bold text-emerald-300 inline-flex items-center gap-1 mt-0.5">
                    <PiggyBank className="w-3.5 h-3.5" />
                    {savingsCategoryLabel}
                  </span>
                </div>
              </div>

              {selectedIsPaid ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-emerald-200 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      {t('Paid on', 'পরিশোধের তারিখ')}
                    </span>
                    <span className="text-emerald-300 font-bold tabular-nums">
                      {paidMap[selectedDay]?.date}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={handleUndoDay}
                        className="h-10 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        {t('Undo', 'আনডু')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedDay(null)}
                      className={`h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 text-xs font-bold cursor-pointer ${
                        isReadOnly ? 'col-span-2' : ''
                      }`}
                    >
                      {t('Close', 'বন্ধ করুন')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      {t('Payment Date', 'পরিশোধের তারিখ')}
                    </span>
                    <input
                      type="date"
                      value={payDate}
                      onChange={e => setPayDate(e.target.value)}
                      className="w-full h-10 rounded-xl px-3 border border-white/12 text-sm font-semibold text-white"
                    />
                  </label>

                  {!isReadOnly ? (
                    <div className="grid grid-cols-[1fr_1.4fr] gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDay(null)}
                        className="h-10 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-xs font-bold cursor-pointer"
                      >
                        {t('Cancel', 'বাতিল')}
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmPay}
                        className="h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-extrabold shadow-lg shadow-emerald-950/50 cursor-pointer active:scale-95 transition-transform"
                      >
                        {t('Pay Now', 'পে করুন')} · ৳{formatNumberLocale(selectedDay, lang)}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedDay(null)}
                      className="w-full h-10 rounded-xl bg-white/[0.08] text-zinc-200 text-xs font-bold cursor-pointer"
                    >
                      {t('Close', 'বন্ধ করুন')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
      {/* Due Dates -> Pick Pending Day Modal */}
      {showDueDatesModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4">
            <div
              onClick={() => {
                setShowDueDatesModal(false);
                setActiveDueDate(null);
              }}
              className="fixed inset-0 bg-black/70"
            />
            <div className="relative z-10 w-full max-w-[360px] max-h-[82vh] flex flex-col rounded-2xl bg-[#181D26] border border-white/12 p-4 shadow-2xl shadow-black/70 space-y-3">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {activeDueDate && (
                    <button
                      type="button"
                      onClick={() => setActiveDueDate(null)}
                      className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white cursor-pointer shrink-0"
                      aria-label={t('Back to due dates', 'পিছনে যান')}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white leading-tight truncate">
                      {activeDueDate
                        ? t('Select Pending Day', 'পেন্ডিং দিন বেছে নিন')
                        : t('Due Dates', 'বকেয়া তারিখসমূহ')}
                    </h3>
                    <span className="text-[11px] font-medium text-zinc-400 tabular-nums block truncate">
                      {activeDueDate
                        ? `${t('Pay date:', 'তারিখ:')} ${formatChallengeDate(activeDueDate, lang)}`
                        : `${formatNumberLocale(dueDates.length, lang)} ${t('missed dates', 'টি তারিখে এন্ট্রি নেই')}`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowDueDatesModal(false);
                    setActiveDueDate(null);
                  }}
                  className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white cursor-pointer shrink-0"
                  aria-label={t('Close', 'বন্ধ করুন')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!activeDueDate ? (
                dueDates.length > 0 ? (
                  <div className="overflow-y-auto pr-0.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[55vh]">
                    {dueDates.map(iso => {
                      const isToday = iso === todayIso;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => {
                            if (!isReadOnly) setActiveDueDate(iso);
                          }}
                          disabled={isReadOnly}
                          className={`h-9 rounded-lg border text-[11px] font-bold tabular-nums px-2 cursor-pointer disabled:cursor-default transition-colors flex items-center justify-center gap-1 ${
                            isToday
                              ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-200'
                              : 'bg-rose-500/12 hover:bg-rose-500/22 border-rose-500/25 text-rose-200'
                          }`}
                          title={isToday ? t('Due Today', 'আজকের বকেয়া') : t('Missed / Overdue', 'বকেয়া তারিখ')}
                        >
                          <Calendar className={`w-3 h-3 shrink-0 ${isToday ? 'text-amber-300/90' : 'text-rose-300/80'}`} />
                          <span className="truncate">
                            {formatChallengeDate(iso, lang)}
                            {isToday ? ` · ${t('Today', 'আজ')}` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-4 text-center space-y-1">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto" />
                    <p className="text-xs font-bold text-emerald-200">
                      {t('No missed dates!', 'কোনো বকেয়া তারিখ নেই!')}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {challengeSummary.dueDays > 0
                        ? t('All dates have at least one entry, though total paid days are still behind schedule.', 'সব তারিখে অন্তত একটি এন্ট্রি আছে, তবে মোট দিনের সংখ্যা এখনো কম।')
                        : t('You are all caught up through today.', 'আজ পর্যন্ত আপনার সব দিন পরিশোধিত।')}
                    </p>
                    {!isReadOnly && challengeSummary.dueDays > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveDueDate(todayIso)}
                        className="mt-2 h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[11px] font-extrabold cursor-pointer"
                      >
                        {t('Pay Pending Day for Today', 'আজকের জন্য পেন্ডিং দিন পে করুন')}
                      </button>
                    )}
                  </div>
                )
              ) : (
                pendingPlantDays.length > 0 ? (
                  <div className="space-y-2 min-h-0 flex flex-col">
                    <p className="text-[11px] text-zinc-400 shrink-0">
                      {t('Tap any pending number (৳ amount = day number):', 'যেকোনো পেন্ডিং সংখ্যায় ক্লিক করুন (পরিমাণ = দিনের সংখ্যা):')}
                    </p>
                    <div className="overflow-y-auto pr-0.5 grid grid-cols-7 gap-1.5 max-h-[52vh]">
                      {pendingPlantDays.map(day => (
                        <button
                          key={day}
                          type="button"
                          onClick={() => handlePickPendingDayForDueDate(day)}
                          className="aspect-square min-h-[34px] rounded-lg bg-rose-500/15 hover:bg-emerald-500 border border-rose-500/30 hover:border-emerald-300 text-rose-100 hover:text-zinc-950 text-[11px] font-bold tabular-nums flex items-center justify-center cursor-pointer active:scale-95 transition-colors"
                          title={`Day ${day} (৳${day})`}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-4 text-center">
                    <p className="text-xs font-bold text-emerald-200">
                      {t('All 365 days are completed!', '৩৬৫ দিনের সবগুলো সম্পন্ন হয়েছে!')}
                    </p>
                  </div>
                )
              )}
            </div>
          </div>
        </ModalPortal>
      )}
      {/* Savings Loan / Repay Modal */}
      {showLoanModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4">
            <div
              onClick={() => setShowLoanModal(false)}
              className="fixed inset-0 bg-black/70"
            />
            <div className="relative z-10 w-full max-w-[340px] rounded-2xl bg-[#181D26] border border-white/12 p-4 shadow-2xl shadow-black/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white leading-tight">
                    {t('Savings Loan', 'সেভিংস লোন')}
                  </h3>
                  <span className="text-[10.5px] text-zinc-400 block mt-0.5">
                    {t('No 365 Money Plant day will be affected', 'মানি প্ল্যান্টের কোনো দিনে প্রভাব পড়বে না')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLoanModal(false)}
                  className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white cursor-pointer shrink-0"
                  aria-label={t('Close', 'বন্ধ করুন')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-lg bg-sky-500/12 border border-sky-500/20 px-1.5 py-1.5 text-center">
                  <span className="text-[9px] font-semibold text-sky-300/90 block leading-none">
                    {t('Available', 'আছে')}
                  </span>
                  <span className="text-[11px] font-extrabold text-sky-300 tabular-nums block mt-0.5 leading-tight">
                    {totalSavingsCategoryAmount < 0 ? '-' : ''}৳{formatNumberLocale(Math.abs(totalSavingsCategoryAmount), lang)}
                  </span>
                </div>
                <div className="rounded-lg bg-amber-500/12 border border-amber-500/20 px-1.5 py-1.5 text-center">
                  <span className="text-[9px] font-semibold text-amber-300/90 block leading-none">
                    {t('Loan Due', 'বাকি লোন')}
                  </span>
                  <span className="text-[11px] font-extrabold text-amber-300 tabular-nums block mt-0.5 leading-tight">
                    ৳{formatNumberLocale(outstandingLoan, lang)}
                  </span>
                </div>
                <div className="rounded-lg bg-emerald-500/12 border border-emerald-500/20 px-1.5 py-1.5 text-center">
                  <span className="text-[9px] font-semibold text-emerald-300/90 block leading-none">
                    {t('Repaid', 'পরিশোধিত')}
                  </span>
                  <span className="text-[11px] font-extrabold text-emerald-300 tabular-nums block mt-0.5 leading-tight">
                    ৳{formatNumberLocale(loanRepaid, lang)}
                  </span>
                </div>
              </div>

              {loanTaken > 0 && (
                <div className="text-[10px] text-zinc-400 text-center tabular-nums">
                  {t('Total Loan Taken:', 'মোট লোন নেওয়া হয়েছে:')} ৳{formatNumberLocale(loanTaken, lang)}
                </div>
              )}

              {!isReadOnly && onSavingsLoan ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1 bg-white/[0.04] border border-white/[0.08] p-0.5 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setLoanMode('take');
                        setLoanError('');
                      }}
                      className={`h-8 rounded-[9px] text-[11px] font-bold cursor-pointer transition-colors ${
                        loanMode === 'take'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {t('Take Loan', 'লোন নিন')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoanMode('repay');
                        setLoanError('');
                      }}
                      className={`h-8 rounded-[9px] text-[11px] font-bold cursor-pointer transition-colors ${
                        loanMode === 'repay'
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {t('Repay Loan', 'লোন পরিশোধ')}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-zinc-300">
                        {t('Amount (৳)', 'পরিমাণ (৳)')}
                      </label>
                      {loanMode === 'repay' && outstandingLoan > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setLoanAmount(String(outstandingLoan));
                            setLoanError('');
                          }}
                          className="text-[10px] font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                        >
                          {t('Fill full due', 'সম্পূর্ণ বাকি বসান')}
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="1"
                      step="any"
                      value={loanAmount}
                      onChange={e => {
                        setLoanAmount(e.target.value);
                        if (loanError) setLoanError('');
                      }}
                      placeholder="2000"
                      className="w-full h-10 rounded-xl px-3 border border-white/12 text-sm font-bold text-white tabular-nums"
                    />
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      {t('Date', 'তারিখ')}
                    </span>
                    <input
                      type="date"
                      value={loanDate}
                      onChange={e => setLoanDate(e.target.value)}
                      className="w-full h-10 rounded-xl px-3 border border-white/12 text-sm font-semibold text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-zinc-300">
                      {t('Reason (optional)', 'কারণ (ঐচ্ছিক)')}
                    </span>
                    <input
                      type="text"
                      value={loanNote}
                      onChange={e => setLoanNote(e.target.value)}
                      placeholder={loanMode === 'take' ? t('e.g. Emergency need', 'যেমন: জরুরি প্রয়োজন') : t('e.g. Paid back', 'যেমন: ফেরত দেওয়া হলো')}
                      className="w-full h-9 rounded-xl px-3 border border-white/12 text-xs text-white"
                    />
                  </label>

                  {loanError && (
                    <p className="text-[11px] font-semibold text-rose-300 text-center">
                      {loanError}
                    </p>
                  )}

                  <div className="grid grid-cols-[1fr_1.5fr] gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowLoanModal(false)}
                      className="h-10 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-xs font-bold cursor-pointer"
                    >
                      {t('Cancel', 'বাতিল')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmitLoan}
                      className={`h-10 rounded-xl text-zinc-950 text-xs font-extrabold cursor-pointer active:scale-95 transition-transform ${
                        loanMode === 'take'
                          ? 'bg-amber-500 hover:bg-amber-400'
                          : 'bg-emerald-500 hover:bg-emerald-400'
                      }`}
                    >
                      {loanMode === 'take'
                        ? t('Withdraw Loan', 'লোন নিন')
                        : t('Repay Loan', 'পরিশোধ করুন')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowLoanModal(false)}
                  className="w-full h-10 rounded-xl bg-white/[0.08] text-zinc-200 text-xs font-bold cursor-pointer"
                >
                  {t('Close', 'বন্ধ করুন')}
                </button>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
});
