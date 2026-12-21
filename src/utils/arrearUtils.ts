import { MonthMapping, Transaction } from '../types';
import {
  cleanMappingLabel,
  getTodayIsoDate,
  isMonthMappingArrived,
  normalizeDate
} from './dateUtils';
import { evaluateExpression } from './calcUtils';

export const AUTO_ARREAR_CATEGORY = 'Previous Month Arrear';

export function isPreviousMonthArrearCategory(category?: string | null): boolean {
  if (!category) return false;
  const c = String(category).toLowerCase().trim();
  return (
    c.includes('previous month arrear') ||
    c.includes('prev month arrear') ||
    c.includes('আগের মাসের বকেয়া') ||
    c.includes('আগের মাসের বকেয়া')
  );
}

interface NormalizedRange {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
}

/**
 * Computes virtual "Previous Month Arrear" transactions for sequential month ranges.
 * Strictly enabled ONLY for Super Admin accounts.
 *
 * For each consecutive pair of arrived month ranges (prev -> curr):
 *   - Computes prev's ending balance (all real transactions in prev + prev's auto arrear if no manual arrear exists in prev)
 *   - If curr does not already contain a manual "Previous Month Arrear" entry and |endingBalance| >= 0.01:
 *       - Generates a virtual Transaction dated on curr.startDate
 *       - Positive balance -> Income ("Previous Month Arrear")
 *       - Negative balance -> Expense ("Previous Month Arrear")
 */
export function computeAutoArrearTransactions(
  transactions: Transaction[],
  monthMappings: MonthMapping[],
  isSuperAdmin: boolean,
  todayStr: string = getTodayIsoDate()
): Transaction[] {
  if (!isSuperAdmin || !Array.isArray(monthMappings) || monthMappings.length < 2) {
    return [];
  }

  // Normalize, deduplicate by exact start/end range, and sort chronologically
  const rangeMap = new Map<string, NormalizedRange>();
  monthMappings.forEach((m, idx) => {
    if (!m || !m.startDate || !m.endDate) return;
    const rawS = normalizeDate(m.startDate);
    const rawE = normalizeDate(m.endDate);
    const startDate = rawS <= rawE ? rawS : rawE;
    const endDate = rawS <= rawE ? rawE : rawS;
    if (!startDate || !endDate) return;
    const label = cleanMappingLabel(m.label) || String(m.label || `Month-${idx + 1}`).trim();
    const key = `${startDate}|${endDate}`;
    rangeMap.set(key, {
      id: String(m.id || key),
      label,
      startDate,
      endDate
    });
  });

  const sortedRanges = Array.from(rangeMap.values()).sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    if (a.endDate !== b.endDate) return a.endDate.localeCompare(b.endDate);
    return a.label.localeCompare(b.label);
  });

  if (sortedRanges.length < 2) return [];

  // Pre-normalize real (non-auto) transactions once
  const realTxs = transactions
    .filter(tx => !tx.isAutoArrear)
    .map(tx => ({
      tx,
      normDate: normalizeDate(tx.date),
      amount: Math.abs(typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value)),
      isManualArrear: isPreviousMonthArrearCategory(tx.category)
    }));

  const autoArrears: Transaction[] = [];
  let prevEndingBalance: number | null = null;
  let prevRange: NormalizedRange | null = null;

  for (let i = 0; i < sortedRanges.length; i++) {
    const range = sortedRanges[i];
    if (!isMonthMappingArrived(range, todayStr)) break;

    let monthIncome = 0;
    let monthExpense = 0;
    let hasManualArrear = false;

    for (let j = 0; j < realTxs.length; j++) {
      const item = realTxs[j];
      if (item.normDate >= range.startDate && item.normDate <= range.endDate) {
        if (item.isManualArrear) hasManualArrear = true;
        if (item.tx.type === 'Income') monthIncome += item.amount;
        else monthExpense += item.amount;
      }
    }

    let carryIn = 0;
    if (prevRange !== null && prevEndingBalance !== null && !hasManualArrear) {
      const roundedCarry = Math.round(prevEndingBalance * 100) / 100;
      if (Math.abs(roundedCarry) >= 0.01) {
        carryIn = roundedCarry;
        const isPositive = roundedCarry > 0;
        autoArrears.push({
          id: `__auto_arrear__${range.startDate}__${range.endDate}`,
          datetime: `${range.startDate} 00:00`,
          type: isPositive ? 'Income' : 'Expense',
          category: AUTO_ARREAR_CATEGORY,
          date: range.startDate,
          value: Math.abs(roundedCarry),
          note: `Auto from ${prevRange.label} (End: ${prevRange.endDate})`,
          isAutoArrear: true
        });
      }
    }

    prevEndingBalance = Math.round((carryIn + monthIncome - monthExpense) * 100) / 100;
    prevRange = range;
  }

  return autoArrears;
}

export function mergeTransactionsWithAutoArrears(
  transactions: Transaction[],
  monthMappings: MonthMapping[],
  isSuperAdmin: boolean,
  todayStr?: string
): Transaction[] {
  const autoArrears = computeAutoArrearTransactions(transactions, monthMappings, isSuperAdmin, todayStr);
  if (autoArrears.length === 0) return transactions;
  return [...transactions, ...autoArrears];
}
