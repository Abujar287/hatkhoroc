import React, { useMemo, useState } from 'react';
import { CalendarRange, ArrowUpRight, ArrowDownLeft, Archive, BarChart3 } from 'lucide-react';
import { Transaction, MonthMapping } from '../types';
import {
  normalizeDate,
  formatNumberLocale,
  cleanMappingLabel,
  getMonthKeyFromLabel,
  formatMonth2DigitYear,
  getTodayIsoDate,
  isMonthMappingArrived
} from '../utils/dateUtils';
import { evaluateExpression } from '../utils/calcUtils';

interface MonthlySummaryTabProps {
  transactions: Transaction[];
  monthMappings: MonthMapping[];
  onSelectMonth?: (monthLabel: string) => void;
  onExportZip?: () => void;
  isExportingZip?: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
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

function formatDateRangeText(startDate: string, endDate: string): string {
  return `${formatShortDayMonth(startDate)} to ${formatShortDayMonth(endDate)}`;
}

export const MonthlySummaryTab: React.FC<MonthlySummaryTabProps> = React.memo(({
  transactions,
  monthMappings,
  onSelectMonth,
  onExportZip,
  isExportingZip,
  lang,
  t
}) => {
  const monthlyRows = useMemo(() => {
    interface RowData {
      key: string;
      monthLabel: string;
      startDate: string;
      endDate: string;
      dateRangeText: string;
      income: number;
      expense: number;
      balance: number;
      txCount: number;
      sortKey: string;
    }

    const rows: RowData[] = [];
    const mappedTxIds = new Set<string>();

    const precomputed = transactions.map((tx, txIdx) => ({
      tx,
      key: tx.id || `idx_${txIdx}`,
      normDate: normalizeDate(tx.date),
      val: Math.abs(typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value))
    }));

    const todayStr = getTodayIsoDate();
    const currentMonthKey = todayStr.slice(0, 7);

    // 1. Compute rows for all configured custom monthMappings whose start date has arrived
    monthMappings.forEach((m, idx) => {
      if (!isMonthMappingArrived(m, todayStr)) return;

      const start = normalizeDate(m.startDate);
      const end = normalizeDate(m.endDate);
      const sDate = start <= end ? start : end;
      const eDate = start <= end ? end : start;

      let income = 0;
      let expense = 0;
      let txCount = 0;

      for (let i = 0; i < precomputed.length; i++) {
        const item = precomputed[i];
        if (item.normDate >= sDate && item.normDate <= eDate) {
          if (item.tx.type === 'Income') income += item.val;
          else expense += item.val;
          txCount += 1;
          mappedTxIds.add(item.key);
        }
      }

      const rawLabel = cleanMappingLabel(m.label) || m.label;
      const label = formatMonth2DigitYear(rawLabel) || rawLabel;
      const sortKey = getMonthKeyFromLabel(label) || sDate.slice(0, 7);

      rows.push({
        key: m.id || `map_${idx}_${label}`,
        monthLabel: label,
        startDate: sDate,
        endDate: eDate,
        dateRangeText: formatDateRangeText(sDate, eDate),
        income,
        expense,
        balance: income - expense,
        txCount,
        sortKey
      });
    });

    // 2. Group any remaining transactions not covered by a mapping into standard calendar months (up to current month)
    const unmappedBuckets: Record<string, { income: number; expense: number; count: number }> = {};
    for (let i = 0; i < precomputed.length; i++) {
      const item = precomputed[i];
      if (mappedTxIds.has(item.key) || item.tx.isAutoArrear) continue;
      const ym = item.normDate.slice(0, 7);
      if (!ym || !ym.includes('-') || ym > currentMonthKey) continue;
      if (!unmappedBuckets[ym]) {
        unmappedBuckets[ym] = { income: 0, expense: 0, count: 0 };
      }
      if (item.tx.type === 'Income') unmappedBuckets[ym].income += item.val;
      else unmappedBuckets[ym].expense += item.val;
      unmappedBuckets[ym].count += 1;
    }

    Object.entries(unmappedBuckets).forEach(([ym, bucket]) => {
      const [y, m] = ym.split('-').map(Number);
      if (isNaN(y) || isNaN(m)) return;
      const lastDay = new Date(y, m, 0).getDate();
      const sDate = `${y}-${String(m).padStart(2, '0')}-01`;
      const eDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      const rawStdLabel = `${MONTHS_SHORT[m - 1] || 'Mon'}-${y}`;
      const label = formatMonth2DigitYear(rawStdLabel) || rawStdLabel;

      rows.push({
        key: `std_${ym}`,
        monthLabel: label,
        startDate: sDate,
        endDate: eDate,
        dateRangeText: formatDateRangeText(sDate, eDate),
        income: bucket.income,
        expense: bucket.expense,
        balance: bucket.income - bucket.expense,
        txCount: bucket.count,
        sortKey: ym
      });
    });

    return rows.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [transactions, monthMappings]);

  const grandTotals = useMemo(() => {
    return transactions.reduce(
      (acc, tx) => {
        if (tx.isAutoArrear) return acc;
        const val = Math.abs(typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value));
        if (tx.type === 'Income') acc.income += val;
        else acc.expense += val;
        return acc;
      },
      { income: 0, expense: 0 }
    );
  }, [transactions]);

  const maxChartVal = useMemo(() => {
    let maxVal = 0;
    monthlyRows.forEach(r => {
      if (r.income > maxVal) maxVal = r.income;
      if (r.expense > maxVal) maxVal = r.expense;
    });
    return maxVal > 0 ? maxVal : 1;
  }, [monthlyRows]);

  const [selectedBarKey, setSelectedBarKey] = useState<string | null>(null);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-3.5 sm:space-y-4 pb-16 animate-fadeIn px-0.5 sm:px-2">
      {/* Header Bar */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl p-3 sm:p-4 border border-white/[0.09] shadow-lg shadow-black/25 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/20 text-white flex items-center justify-center shrink-0">
            <CalendarRange className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-zinc-100 tracking-tight truncate">
              {t('Monthly Summary', 'মাসিক সারসংক্ষেপ')}
            </h2>
            <p className="text-[10.5px] sm:text-xs text-zinc-400 font-medium">
              {monthlyRows.length} {t('months overview', 'টি মাসের হিসাব')}
            </p>
          </div>
        </div>

        {onExportZip && (
          <button
            type="button"
            data-theme-active-pill="true"
            onClick={onExportZip}
            disabled={isExportingZip}
            className="min-h-[36px] py-1.5 px-3 bg-white hover:bg-zinc-200 disabled:opacity-60 text-zinc-950 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-colors shadow-sm shadow-black/20 shrink-0"
            title={t('Download Monthly Report (ZIP: PDF + Excel)', 'মাসিক রিপোর্ট ডাউনলোড (ZIP: PDF + Excel)')}
          >
            {isExportingZip ? (
              <div className="w-3.5 h-3.5 border-2 border-zinc-900/30 border-t-zinc-900 rounded-full animate-spin shrink-0" />
            ) : (
              <Archive className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{t('Export ZIP', 'Export ZIP')}</span>
          </button>
        )}
      </div>

      {/* Income & Expense Summary directly on background (borderless) */}
      <div className="grid grid-cols-2 gap-3 py-1">
        <div className="py-1 px-2 flex flex-col items-center justify-center text-center min-w-0">
          <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-tight">
            <ArrowUpRight className="w-3.5 h-3.5 text-income shrink-0" />
            <span className="truncate">{t('Total Income', 'মোট আয়')}</span>
          </div>
          <span className="text-base sm:text-lg font-black text-income tabular-nums mt-0.5 block truncate w-full">
            {formatNumberLocale(grandTotals.income, lang)}
          </span>
        </div>

        <div className="py-1 px-2 flex flex-col items-center justify-center text-center min-w-0">
          <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-tight">
            <ArrowDownLeft className="w-3.5 h-3.5 text-[#FF6B4A] shrink-0" />
            <span className="truncate">{t('Total Expense', 'মোট খরচ')}</span>
          </div>
          <span className="text-base sm:text-lg font-black text-[#FF6B4A] tabular-nums mt-0.5 block truncate w-full">
            {formatNumberLocale(grandTotals.expense, lang)}
          </span>
        </div>
      </div>

      {/* Monthly Summary Table (Auto-fits mobile screen without horizontal scroll) */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        {monthlyRows.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <CalendarRange className="w-8 h-8 text-zinc-500 mx-auto" />
            <p className="text-xs font-bold text-zinc-300">
              {t('No monthly summary records yet.', 'এখনও কোনো মাসিক হিসাব পাওয়া যায়নি।')}
            </p>
            <p className="text-[11px] text-zinc-500">
              {t('Add transactions or configure Month Mappings to view your monthly breakdown.', 'মাসিক হিসাব দেখতে এন্ট্রি যোগ করুন অথবা মাস ম্যাপিং সেট করুন।')}
            </p>
          </div>
        ) : (
          <div className="w-full overflow-hidden">
            <table className="w-full text-left border-collapse table-fixed sm:table-auto">
              <thead>
                <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
                  <th scope="col" className="py-2.5 px-2 sm:px-4 text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider w-[34%] sm:w-auto">
                    {t('Month', 'মাস')}
                  </th>
                  <th scope="col" className="hidden sm:table-cell py-2.5 px-3 text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                    {t('Date Range', 'সময়সীমা')}
                  </th>
                  <th scope="col" className="py-2.5 px-1.5 sm:px-3 text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider text-right w-[22%] sm:w-auto">
                    {t('Income', 'আয়')}
                  </th>
                  <th scope="col" className="py-2.5 px-1.5 sm:px-3 text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider text-right w-[22%] sm:w-auto">
                    {t('Expense', 'ব্যয়')}
                  </th>
                  <th scope="col" className="py-2.5 px-2 sm:px-4 text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider text-right w-[22%] sm:w-auto">
                    {t('Balance', 'ব্যালেন্স')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07] text-[10.5px] sm:text-xs text-zinc-100">
                {monthlyRows.map(row => (
                  <tr
                    key={row.key}
                    onClick={() => onSelectMonth?.(row.monthLabel)}
                    className={`transition-colors hover:bg-white/[0.04] active:bg-white/[0.08] ${onSelectMonth ? 'cursor-pointer' : ''}`}
                  >
                    <td className="py-2.5 px-2 sm:px-4 align-middle min-w-0">
                      <span className="font-extrabold text-zinc-100 block truncate leading-tight">
                        {row.monthLabel}
                      </span>
                      <span className="block sm:hidden text-[8.5px] text-zinc-400 font-medium truncate leading-tight mt-0.5">
                        {row.dateRangeText}
                      </span>
                    </td>
                    <td className="hidden sm:table-cell py-2.5 px-3 text-[11px] text-zinc-400 font-medium whitespace-nowrap">
                      {row.dateRangeText}
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-3 text-right font-bold text-income tabular-nums align-middle truncate">
                      {formatNumberLocale(row.income, lang)}
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-3 text-right font-bold text-[#FF6B4A] tabular-nums align-middle truncate">
                      {formatNumberLocale(row.expense, lang)}
                    </td>
                    <td
                      className={`py-2.5 px-2 sm:px-4 text-right font-black tabular-nums align-middle truncate ${
                        row.balance >= 0 ? 'text-white' : 'text-rose-400'
                      }`}
                    >
                      {formatNumberLocale(row.balance, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Month Wise Bar Chart (Month Name | Income bar / Expense bar) */}
      {monthlyRows.length > 0 && (
        <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl p-3.5 sm:p-5 border border-white/[0.09] shadow-lg shadow-black/25 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-white/[0.08] pb-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/25 text-income flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-zinc-100 truncate">
                  {t('Month Wise Bar Chart', 'মাসভিত্তিক বার চার্ট')}
                </h3>
                <span className="text-[10px] text-zinc-400 font-medium block">
                  {t('Income vs Expense comparison', 'আয় বনাম খরচ তুলনা')}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[10px] font-bold">
              <div className="flex items-center gap-1.5 text-income">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#38BDF8] inline-block" />
                <span>{t('Income', 'আয়')}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[#FF6B4A]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#FF6B4A] inline-block" />
                <span>{t('Expense', 'ব্যয়')}</span>
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {monthlyRows.map(row => {
              const incPct = row.income > 0 ? Math.max(3, Math.round((row.income / maxChartVal) * 100)) : 0;
              const expPct = row.expense > 0 ? Math.max(3, Math.round((row.expense / maxChartVal) * 100)) : 0;
              const isSelected = selectedBarKey === row.key;

              return (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => setSelectedBarKey(prev => (prev === row.key ? null : row.key))}
                  className={`w-full py-2.5 px-1.5 sm:px-2 flex items-center gap-2.5 sm:gap-3.5 text-left rounded-xl transition-colors cursor-pointer ${
                    isSelected ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  {/* Month Name */}
                  <div className="w-16 sm:w-20 shrink-0">
                    <span className="text-[11px] sm:text-xs font-extrabold text-zinc-100 block truncate">
                      {row.monthLabel}
                    </span>
                  </div>

                  {/* Stacked Income Bar & Expense Bar */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    {/* Income Bar */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex-1 h-2.5 sm:h-3 bg-white/[0.05] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                          style={{ width: `${incPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] sm:text-xs font-bold text-income tabular-nums w-14 sm:w-16 text-right shrink-0">
                        {formatNumberLocale(row.income, lang)}
                      </span>
                    </div>

                    {/* Expense Bar */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex-1 h-2.5 sm:h-3 bg-white/[0.05] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#FF6B4A] transition-all duration-300"
                          style={{ width: `${expPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] sm:text-xs font-bold text-[#FF6B4A] tabular-nums w-14 sm:w-16 text-right shrink-0">
                        {formatNumberLocale(row.expense, lang)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
