import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Sprout, CheckCircle2, PiggyBank, Calendar, X, Undo2 } from 'lucide-react';
import { Transaction } from '../types';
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

function parseIsoToUtcMs(iso: string): number | null {
  const normalized = normalizeDate(iso);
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

export function isSavingsCategoryName(cat?: string): boolean {
  if (!cat) return false;
  const lower = cleanCategoryName(cat, 'en').toLowerCase().trim();
  return (
    lower.includes('saving') ||
    lower.includes('সঞ্চয়') ||
    lower.includes('সঞ্চয়') ||
    lower === 'dps' ||
    lower.includes('money plant')
  );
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
  currentTab: string;
  expenseCategories: string[];
  onPayDay: (day: number, amount: number, date: string) => void;
  onUndoPaidDay?: (day: number, txId?: string) => void;
  startDate?: string;
  isReadOnly?: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const MoneyPlant365Tab: React.FC<MoneyPlant365TabProps> = React.memo(({
  transactions,
  currentTab,
  expenseCategories,
  onPayDay,
  onUndoPaidDay,
  startDate = DEFAULT_CHALLENGE_START_DATE,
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
  const { paidMap, totalSavingsCategoryAmount, stats } = useMemo(() => {
    const byDay: (PaidRecord | undefined)[] = new Array(TOTAL_DAYS + 1);
    const catCache = new Map<string, boolean>();
    let savingsSum = 0;
    let paidCount = 0;
    let paidAmount = 0;

    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (tx.isAutoArrear) continue;

      const val = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
      const absVal = Math.abs(val || 0);

      const cat = tx.category;
      if (cat) {
        let isSav = catCache.get(cat);
        if (isSav === undefined) {
          isSav = isSavingsCategoryName(cat);
          catCache.set(cat, isSav);
        }
        if (isSav) {
          savingsSum += absVal;
        }
      }

      const note = tx.note;
      if (note && note.indexOf('365') !== -1) {
        const match = note.match(MONEY_PLANT_NOTE_REGEX);
        if (match) {
          const dayNum = parseInt(match[1], 10);
          if (dayNum >= 1 && dayNum <= TOTAL_DAYS) {
            const txDate = normalizeDate(tx.date) || getTodayIsoDate();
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
              if (txDate > existing.date) {
                existing.date = txDate;
                existing.amount = absVal || dayNum;
                existing.txId = tx.id;
              }
            }
          }
        }
      }
    }

    const pendingCount = TOTAL_DAYS - paidCount;
    const pendingAmount = TOTAL_TARGET_AMOUNT - paidAmount;
    const progressPct = Math.min(100, (paidAmount / TOTAL_TARGET_AMOUNT) * 100);

    return {
      paidMap: byDay,
      totalSavingsCategoryAmount: savingsSum,
      stats: { paidCount, paidAmount, pendingCount, pendingAmount, progressPct }
    };
  }, [transactions]);

  const savingsCategoryLabel = useMemo(
    () => cleanCategoryName(resolveSavingsCategoryName(expenseCategories), lang),
    [expenseCategories, lang]
  );

  const challengeSummary = useMemo(() => {
    const expectedDays = calculateExpectedDays(startDate, todayIso);
    const completedDays = stats.paidCount;
    const dueDays = Math.max(0, expectedDays - completedDays);
    return {
      startDateLabel: formatChallengeDate(startDate, lang),
      expectedDays,
      completedDays,
      dueDays
    };
  }, [startDate, todayIso, stats.paidCount, lang]);

  const paidLabel = t('Paid', 'পরিশোধিত');
  const pendingLabel = t('Pending', 'বাকি');

  const handleOpenDay = useCallback((day: number) => {
    setSelectedDay(day);
    setPayDate(paidMap[day]?.date || getTodayIsoDate());
  }, [paidMap]);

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
          <div className="text-center min-w-0">
            <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-zinc-400 block leading-none truncate">
              {t('Start Date', 'শুরুর তারিখ')}
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold text-zinc-100 tabular-nums block mt-0.5 leading-tight truncate">
              {challengeSummary.startDateLabel}
            </span>
          </div>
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
          <div className="text-center min-w-0 border-l border-white/[0.08] pl-1">
            <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-zinc-400 block leading-none truncate">
              {t('Due Days', 'বাকি দিন')}
            </span>
            <span
              className={`text-[11px] sm:text-xs font-extrabold tabular-nums block mt-0.5 leading-tight ${
                challengeSummary.dueDays > 0 ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {formatNumberLocale(challengeSummary.dueDays, lang)}
            </span>
          </div>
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

          <div className="rounded-lg bg-sky-500/12 border border-sky-500/20 px-2 py-1.5 text-center">
            <span className="text-[9.5px] font-semibold text-sky-300/90 block leading-none">
              {t('Total Savings', 'মোট সঞ্চয়')}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-sky-300 tabular-nums block mt-0.5 leading-tight">
              ৳{formatNumberLocale(totalSavingsCategoryAmount, lang)}
            </span>
          </div>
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
    </div>
  );
});
