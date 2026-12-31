import { Transaction } from '../types';
import { cleanCategoryName } from './categoryUtils';
import { evaluateExpression } from './calcUtils';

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
const SAVINGS_REPAY_AMT_REGEX = /savings\s*loan\s*repay(?:ment)?\s*\(\s*৳?\s*([\d,]+(?:\.\d+)?)\s*\)/i;

export function isSavingsLoanRepayNote(note?: string): boolean {
  if (!note || note.length < 16) return false;
  return SAVINGS_LOAN_REPAY_REGEX.test(note);
}

export function isSavingsLoanNote(note?: string): boolean {
  if (!note || note.length < 11) return false;
  return SAVINGS_LOAN_REGEX.test(note) && (note.length < 16 || !SAVINGS_LOAN_REPAY_REGEX.test(note));
}

export function getSavingsRepayAmount(note: string | undefined, txAbsVal: number): number {
  if (!isSavingsLoanRepayNote(note)) return 0;
  const m = note?.match(SAVINGS_REPAY_AMT_REGEX);
  if (m && m[1]) {
    const parsed = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(txAbsVal, parsed);
    }
  }
  return txAbsVal;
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
    return getSavingsRepayAmount(tx.note, absVal);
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

function normalizeCategoryLabelForMatch(cat?: string): string {
  if (!cat) return '';
  return cleanCategoryName(cat, 'en')
    .replace(/^[\p{Extended_Pictographic}\p{Emoji}\u200d\ufe0f\s]+/gu, '')
    .toLowerCase()
    .trim();
}

export function isLoanTakenCategory(cat?: string): boolean {
  const clean = normalizeCategoryLabelForMatch(cat);
  if (!clean) return false;
  if (
    clean.includes('repay') ||
    clean.includes('return') ||
    clean.includes('paid') ||
    clean.includes('payment') ||
    clean.includes('given') ||
    clean.includes('পরিশোধ') ||
    clean.includes('ফেরত')
  ) {
    return false;
  }
  return (
    clean === 'loan taken' ||
    clean.includes('loan taken') ||
    clean.includes('taken loan') ||
    clean === 'loan' ||
    clean === 'borrowed' ||
    clean.includes('লোন নেওয়া') ||
    clean.includes('লোন নেওয়া') ||
    clean.includes('ধার নেওয়া') ||
    clean.includes('ধার নেওয়া')
  );
}

export function isLoanRepayCategory(cat?: string): boolean {
  const clean = normalizeCategoryLabelForMatch(cat);
  if (!clean) return false;
  if (clean.includes('taken') || clean.includes('given') || clean.includes('নেওয়া') || clean.includes('নেওয়া')) {
    return false;
  }
  const hasLoanWord =
    clean.includes('loan') ||
    clean.includes('লোন') ||
    clean.includes('ঋণ') ||
    clean.includes('ধার');
  if (!hasLoanWord) return false;
  return (
    clean === 'loan' ||
    clean.includes('repay') ||
    clean.includes('return') ||
    clean.includes('paid') ||
    clean.includes('pay') ||
    clean.includes('back') ||
    clean.includes('clear') ||
    clean.includes('settle') ||
    clean.includes('পরিশোধ') ||
    clean.includes('ফেরত')
  );
}

export interface SavingsLoanSummary {
  totalSavingsBalance: number;
  loanTaken: number;
  loanRepaid: number;
  outstandingLoan: number;
}

export function computeSavingsLoanSummary(transactions: Transaction[]): SavingsLoanSummary {
  let savingsSum = 0;
  let totalLoanTaken = 0;
  let totalLoanRepaid = 0;

  for (let i = 0; i < transactions.length; i++) {
    const tx = transactions[i];
    if (tx.isAutoArrear) continue;

    const isSav = isSavingsCategoryName(tx.category);
    const note = tx.note;
    const isLoanRepay = isSavingsLoanRepayNote(note);
    const isLoanTake = !isLoanRepay && isSavingsLoanNote(note);

    if (!isSav && !isLoanRepay && !isLoanTake) continue;

    const val = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
    const absVal = Math.abs(val || 0);

    if (isSav) {
      savingsSum += tx.type === 'Income' ? -absVal : absVal;
    } else if (isLoanRepay && tx.type === 'Expense') {
      savingsSum += getSavingsRepayAmount(note, absVal);
    } else if (isLoanTake && tx.type === 'Income') {
      savingsSum -= absVal;
    }

    if (isLoanTake && tx.type === 'Income') {
      totalLoanTaken += absVal;
    } else if (isLoanRepay && tx.type === 'Expense') {
      totalLoanRepaid += getSavingsRepayAmount(note, absVal);
    }
  }

  return {
    totalSavingsBalance: savingsSum,
    loanTaken: totalLoanTaken,
    loanRepaid: totalLoanRepaid,
    outstandingLoan: Math.max(0, totalLoanTaken - totalLoanRepaid)
  };
}
