import React, { useMemo, useState, useEffect, useRef } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  CalendarClock,
  Shield,
  Plus,
  Copy,
  Check,
  Trash2,
  Wallet,
  Smartphone,
  Calculator,
  CloudCheck,
  RefreshCw,
  Gift,
  Edit3,
  X,
  ArrowLeft
} from 'lucide-react';
import { BouGiftEntry, MonthMapping, Transaction, Upcoming3MonthPlan } from '../types';
import {
  cleanMappingLabel,
  findMonthMapping,
  formatNumberLocale,
  getMonthKeyFromLabel,
  normalizeDate,
  formatMonth2DigitYear
} from '../utils/dateUtils';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import {
  SIMPLIFIED_CATEGORY_SPECS,
  sanitizeNonAdminUpcoming3MonthPlan
} from '../utils/forecastUtils';
import { CategoryIcon } from './CategoryIcon';

interface Upcoming3MonthTabProps {
  expenseCategories: string[];
  monthMappings: MonthMapping[];
  transactions: Transaction[];
  selectedMonth: string;
  currentTab: string;
  remotePlan?: Upcoming3MonthPlan | null;
  remotePlanVersion?: number;
  onSyncPlan: (plan: Upcoming3MonthPlan) => Promise<boolean>;
  remoteBouGift?: BouGiftEntry[];
  remoteBouGiftVersion?: number;
  onSaveBouGift: (rows: BouGiftEntry[]) => Promise<boolean>;
  isSimplified?: boolean;
  isPreview?: boolean;
  isReadOnly?: boolean;
  onClosePreview?: () => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

interface UpcomingMonthSlot {
  key: string; // YYYY-MM
  label: string; // e.g. Nov-2026 or '' if unmapped
  displayLabel: string; // e.g. Nov-26, Dec-26, Jan-27 (always 2-digit year)
  rangeText: string; // e.g. 01-Nov to 30-Nov or ''
  isMapped: boolean;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DEFAULT_TEMPLATE_ROWS: Array<{ category: string; values: [number, number, number] }> = [];

const DEFAULT_CORE_SET = new Set<string>();

function isBkashLoanCategory(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes('bkash') && lower.includes('loan');
}

function normalizeBouMonthKey(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}/.test(s)) return s.slice(0, 7);

  const lower = s.toLowerCase();
  const monthIdx = MONTHS_SHORT.findIndex(m => lower.includes(m.toLowerCase()));
  if (monthIdx === -1) return '';

  const yr4 = lower.match(/(20\d{2})/);
  const yr2 = lower.match(/(?:-|\/|\s)(\d{2})$/);
  const year = yr4 ? Number(yr4[1]) : yr2 ? 2000 + Number(yr2[1]) : new Date().getFullYear();
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
}

const BOU_START_YEAR = 2026;
const BOU_START_MONTH = 2; // Feb (17-Feb-26)
const BOU_CYCLE_DAY = 17;

function formatBouMonthLabel(year: number, month1Based: number): string {
  return `${BOU_CYCLE_DAY}-${MONTHS_SHORT[month1Based - 1] || ''}-${String(year).slice(-2)}`;
}

function getLatestArrivedBouTotalMonths(now: Date = new Date()): number {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const total = y * 12 + (m - 1);
  // Show the new month automatically as soon as the 17th arrives
  return d >= BOU_CYCLE_DAY ? total : total - 1;
}

function monthKeyToTotalMonths(ymKey: string): number | null {
  const match = ymKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) return null;
  return y * 12 + (m - 1);
}

function totalMonthsToYearMonth(total: number): { year: number; month: number } {
  const year = Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12 + 1;
  return { year, month };
}

function getMarriageDurationLabel(lang: 'en' | 'bn', now: Date = new Date()): { durationText: string; rangeText: string } {
  const sy = BOU_START_YEAR;
  const sm = BOU_START_MONTH;
  const sd = BOU_CYCLE_DAY;

  const ey = now.getFullYear();
  const em = now.getMonth() + 1;
  const ed = now.getDate();

  const todayFormatted = `${String(ed).padStart(2, '0')}-${MONTHS_SHORT[em - 1]}-${String(ey).slice(-2)}`;
  const startFormatted = formatBouMonthLabel(sy, sm);
  const rangeText = `${startFormatted} – ${todayFormatted}`;

  const startMs = new Date(sy, sm - 1, sd).getTime();
  const endMs = new Date(ey, em - 1, ed).getTime();
  if (endMs < startMs) {
    return {
      durationText: lang === 'en' ? '0 Days' : '০ দিন',
      rangeText
    };
  }

  let years = ey - sy;
  let months = em - sm;
  let days = ed - sd;

  if (days < 0) {
    const prevMonthDays = new Date(ey, em - 1, 0).getDate();
    days += prevMonthDays;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const parts: string[] = [];
  if (years > 0) {
    parts.push(
      lang === 'en'
        ? `${years} ${years === 1 ? 'Year' : 'Years'}`
        : `${formatNumberLocale(years, 'bn')} বছর`
    );
  }
  if (months > 0) {
    parts.push(
      lang === 'en'
        ? `${months} ${months === 1 ? 'Month' : 'Months'}`
        : `${formatNumberLocale(months, 'bn')} মাস`
    );
  }
  if (days > 0 || parts.length === 0) {
    parts.push(
      lang === 'en'
        ? `${days} ${days === 1 ? 'Day' : 'Days'}`
        : `${formatNumberLocale(days, 'bn')} দিন`
    );
  }

  return { durationText: parts.join(' '), rangeText };
}

function mergeBouGiftEntries(saved?: BouGiftEntry[]): BouGiftEntry[] {
  const seen = new Set<string>();
  const rows: BouGiftEntry[] = [];
  let maxExistingTotal: number | null = null;
  const weddingStartTotal = BOU_START_YEAR * 12 + (BOU_START_MONTH - 1); // 2026-02 (excluded: month 1 completes on 17-Mar-26)
  const firstGiftMonthTotal = weddingStartTotal + 1; // 2026-03 (17-Mar-26)

  if (Array.isArray(saved) && saved.length > 0) {
    saved.forEach(item => {
      if (!item || !item.month) return;
      const key = normalizeBouMonthKey(item.month) || item.month.trim().toLowerCase();
      const total = monthKeyToTotalMonths(key);
      // Skip wedding date row (17-Feb-26) since the first completed month is 17-Mar-26
      if (total !== null && total <= weddingStartTotal) return;
      if (!seen.has(key)) {
        seen.add(key);
        rows.push({
          month: item.month,
          budget: Number(item.budget) || 0,
          give: Number(item.give) || 0
        });
        if (total !== null && (maxExistingTotal === null || total > maxExistingTotal)) {
          maxExistingTotal = total;
        }
      }
    });
  }

  // Auto-append missing months up to today's ongoing 17th-of-month cycle (starting 17-Mar-26, never wipes existing sheet rows)
  const targetTotal = getLatestArrivedBouTotalMonths();
  const startAppendTotal = maxExistingTotal !== null ? maxExistingTotal + 1 : firstGiftMonthTotal;
  const fallbackBudget = rows.length > 0 ? (Number(rows[rows.length - 1]?.budget) || 0) : 0;

  for (let t = startAppendTotal; t <= targetTotal; t++) {
    const { year, month } = totalMonthsToYearMonth(t);
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (!seen.has(key)) {
      seen.add(key);
      rows.push({
        month: formatBouMonthLabel(year, month),
        budget: fallbackBudget,
        give: 0
      });
    }
  }

  return rows;
}

function createDefaultPlan(): Upcoming3MonthPlan {
  const categoryValues: Record<string, [number, number, number]> = {};
  DEFAULT_TEMPLATE_ROWS.forEach(row => {
    categoryValues[row.category] = [...row.values] as [number, number, number];
  });
  return {
    categories: DEFAULT_TEMPLATE_ROWS.map(r => r.category),
    categoryValues,
    salary: [0, 0, 0],
    have: [0, 0, 0],
    loan: [0, 0, 0],
    bkashLoanTotal: 0
  };
}

function normalizeLoadedPlan(raw: any): Upcoming3MonthPlan | null {
  if (!raw || !Array.isArray(raw.categories) || !raw.categoryValues) return null;
  const toTuple = (arr: any): [number, number, number] => [
    Number(arr?.[0]) || 0,
    Number(arr?.[1]) || 0,
    Number(arr?.[2]) || 0
  ];
  const cleanVals: Record<string, [number, number, number]> = {};
  raw.categories.forEach((cat: string) => {
    if (cat && typeof cat === 'string') {
      cleanVals[cat] = toTuple(raw.categoryValues[cat]);
    }
  });
  return {
    monthLabels: Array.isArray(raw.monthLabels)
      ? [String(raw.monthLabels[0] || ''), String(raw.monthLabels[1] || ''), String(raw.monthLabels[2] || '')]
      : undefined,
    categories: raw.categories.filter((c: any) => typeof c === 'string' && c.trim()),
    categoryValues: cleanVals,
    salary: toTuple(raw.salary),
    have: toTuple(raw.have),
    loan: toTuple(raw.loan),
    bkashLoanTotal: Number(raw.bkashLoanTotal) || 0
  };
}

function formatShortDayMonth(isoDate: string): string {
  const clean = normalizeDate(isoDate);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[1]) || isNaN(parts[2])) return clean;
  return `${String(parts[2]).padStart(2, '0')}-${MONTHS_SHORT[parts[1] - 1] || ''}`;
}

function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.max(0, num);
}

function parseSignedNumericInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return 0;
  const isNeg = trimmed.startsWith('-');
  const cleaned = trimmed.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const num = parseFloat(cleaned);
  if (isNaN(num)) return 0;
  return isNeg ? -num : num;
}

export const Upcoming3MonthTab: React.FC<Upcoming3MonthTabProps> = React.memo(({
  expenseCategories,
  monthMappings,
  transactions,
  selectedMonth,
  currentTab,
  remotePlan,
  remotePlanVersion = 0,
  onSyncPlan,
  remoteBouGift,
  remoteBouGiftVersion = 0,
  onSaveBouGift,
  isSimplified = false,
  isPreview = false,
  isReadOnly = false,
  onClosePreview,
  lang,
  t
}) => {
  const effectiveSimplified = isSimplified || isPreview;
  const syncDisabled = isPreview || isReadOnly;
  const storageKey = `app_upcoming_3m_plan_v2_${currentTab}`;
  const bouStorageKey = `app_bou_gift_v1_${currentTab}`;

  const [plan, setPlan] = useState<Upcoming3MonthPlan>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = normalizeLoadedPlan(JSON.parse(saved));
        if (parsed) {
          return effectiveSimplified && !isPreview ? sanitizeNonAdminUpcoming3MonthPlan(parsed) : parsed;
        }
      }
    } catch {}
    return effectiveSimplified && !isPreview ? sanitizeNonAdminUpcoming3MonthPlan(null) : createDefaultPlan();
  });

  const [bouGiftRows, setBouGiftRows] = useState<BouGiftEntry[]>(() => {
    if (effectiveSimplified) return [];
    try {
      const saved = localStorage.getItem(bouStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return mergeBouGiftEntries(parsed);
      }
    } catch {}
    return mergeBouGiftEntries();
  });

  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryValues, setEditCategoryValues] = useState<[string, string, string]>(['', '', '']);
  const [editCategoryError, setEditCategoryError] = useState('');
  const [copiedInModal, setCopiedInModal] = useState(false);
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved' | 'queued'>('idle');

  const isDirtyRef = useRef(false);
  const structureDirtyRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedJsonRef = useRef<string>('');

  const bouDirtyRef = useRef(false);
  const bouDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedBouJsonRef = useRef<string>('');

  // Reload when user tab switches
  useEffect(() => {
    if (isPreview) return;
    isDirtyRef.current = false;
    structureDirtyRef.current = false;
    setSyncState('idle');
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = normalizeLoadedPlan(JSON.parse(saved));
        if (parsed) {
          const finalPlan = effectiveSimplified ? sanitizeNonAdminUpcoming3MonthPlan(parsed) : parsed;
          setPlan(finalPlan);
          lastSavedJsonRef.current = JSON.stringify({ ...finalPlan, forceRebuild: false });
        } else {
          const fresh = effectiveSimplified ? sanitizeNonAdminUpcoming3MonthPlan(null) : createDefaultPlan();
          setPlan(fresh);
          lastSavedJsonRef.current = '';
        }
      } else {
        const fresh = effectiveSimplified ? sanitizeNonAdminUpcoming3MonthPlan(null) : createDefaultPlan();
        setPlan(fresh);
        lastSavedJsonRef.current = '';
      }
    } catch {
      const fresh = effectiveSimplified ? sanitizeNonAdminUpcoming3MonthPlan(null) : createDefaultPlan();
      setPlan(fresh);
      lastSavedJsonRef.current = '';
    }

    if (effectiveSimplified) {
      bouDirtyRef.current = false;
      setBouGiftRows([]);
      lastSavedBouJsonRef.current = '';
      return;
    }

    bouDirtyRef.current = false;
    try {
      const savedBou = localStorage.getItem(bouStorageKey);
      if (savedBou) {
        const parsedBou = JSON.parse(savedBou);
        if (Array.isArray(parsedBou)) {
          const mergedBou = mergeBouGiftEntries(parsedBou);
          const rawKeys = new Set(parsedBou.map((r: BouGiftEntry) => normalizeBouMonthKey(r.month)).filter(Boolean));
          const appendedNewMonth = mergedBou.some(r => !rawKeys.has(normalizeBouMonthKey(r.month)));
          setBouGiftRows(mergedBou);
          if (appendedNewMonth) {
            bouDirtyRef.current = true;
            try {
              localStorage.setItem(bouStorageKey, JSON.stringify(mergedBou));
            } catch {}
          } else {
            lastSavedBouJsonRef.current = JSON.stringify(mergedBou);
          }
          return;
        }
      }
    } catch {}
    const freshBou = mergeBouGiftEntries();
    setBouGiftRows(freshBou);
    lastSavedBouJsonRef.current = '';
  }, [storageKey, bouStorageKey, isPreview, effectiveSimplified]);

  // Hydrate from Google Sheet AS2:AV on sync
  useEffect(() => {
    if (isPreview || !remotePlanVersion || isDirtyRef.current) return;
    if (remotePlan === null) {
      const fresh = effectiveSimplified ? sanitizeNonAdminUpcoming3MonthPlan(null) : createDefaultPlan();
      lastSavedJsonRef.current = '';
      setPlan(fresh);
      if (!isReadOnly) {
        try {
          localStorage.removeItem(storageKey);
        } catch {}
      }
      return;
    }
    if (!remotePlan) return;
    const normalized = normalizeLoadedPlan(remotePlan);
    if (!normalized) return;
    const finalPlan = effectiveSimplified ? sanitizeNonAdminUpcoming3MonthPlan(normalized) : normalized;

    lastSavedJsonRef.current = JSON.stringify({
      ...finalPlan,
      monthLabels: finalPlan.monthLabels || ['', '', '']
    });
    setPlan(finalPlan);
    if (!isReadOnly) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(finalPlan));
      } catch {}
    }
  }, [remotePlan, remotePlanVersion, storageKey, isPreview, isReadOnly, effectiveSimplified]);

  // Hydrate Bou Gift from Google Sheet AX:AZ on sync (never wipes existing sheet rows; appends only missing new month)
  useEffect(() => {
    if (effectiveSimplified || isPreview || isReadOnly || !remoteBouGiftVersion || bouDirtyRef.current) return;
    const remoteArr = Array.isArray(remoteBouGift) ? remoteBouGift : [];
    const merged = mergeBouGiftEntries(remoteArr);
    const remoteKeys = new Set(remoteArr.map(r => normalizeBouMonthKey(r.month)).filter(Boolean));
    const hasMissingMonth = merged.some(r => !remoteKeys.has(normalizeBouMonthKey(r.month)));

    if (!hasMissingMonth) {
      lastSavedBouJsonRef.current = JSON.stringify(merged);
    } else {
      bouDirtyRef.current = true;
    }

    setBouGiftRows(merged);
    try {
      localStorage.setItem(bouStorageKey, JSON.stringify(merged));
    } catch {}
  }, [remoteBouGift, remoteBouGiftVersion, bouStorageKey]);

  const marriageCounter = useMemo(() => getMarriageDurationLabel(lang), [lang]);

  // Default month from Month Mapping -> compute default month + next 2 months (0, +1, +2)
  const { defaultMonthLabel, upcomingMonths } = useMemo(() => {
    const defMapping = monthMappings.find(m => m.isDefault);
    const rawBaseLabel = defMapping?.label || selectedMonth || '';
    const cleanedBase = cleanMappingLabel(rawBaseLabel) || rawBaseLabel;

    let baseKey = getMonthKeyFromLabel(cleanedBase);
    if (!/^\d{4}-\d{2}$/.test(baseKey) && defMapping?.startDate) {
      const sd = normalizeDate(defMapping.startDate);
      if (/^\d{4}-\d{2}/.test(sd)) {
        baseKey = sd.slice(0, 7);
      }
    }

    const now = new Date();
    let baseYear = now.getFullYear();
    let baseMonth = now.getMonth() + 1;

    if (/^\d{4}-\d{2}$/.test(baseKey)) {
      const [yNum, mNum] = baseKey.split('-').map(Number);
      if (!isNaN(yNum) && !isNaN(mNum) && mNum >= 1 && mNum <= 12) {
        baseYear = yNum;
        baseMonth = mNum;
      }
    }

    const slots: UpcomingMonthSlot[] = [];
    for (let offset = 0; offset <= 2; offset++) {
      const d = new Date(baseYear, baseMonth - 1 + offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      const ym = `${y}-${String(m).padStart(2, '0')}`;
      const expectedLabel = `${MONTHS_SHORT[m - 1]}-${y}`;
      const expected2Digit = `${MONTHS_SHORT[m - 1]}-${String(y).slice(-2)}`;

      const mapped = monthMappings.find(item => {
        if (!item || !item.label) return false;
        const itemKey = getMonthKeyFromLabel(item.label);
        const itemClean = cleanMappingLabel(item.label).toLowerCase();
        return itemKey === ym || itemClean === expectedLabel.toLowerCase() || itemClean === expected2Digit.toLowerCase();
      });

      if (mapped) {
        const mappedLabel = cleanMappingLabel(mapped.label) || expectedLabel;
        const sDate = mapped.startDate ? normalizeDate(mapped.startDate) : '';
        const eDate = mapped.endDate ? normalizeDate(mapped.endDate) : '';
        slots.push({
          key: ym,
          label: mappedLabel,
          displayLabel: formatMonth2DigitYear(mappedLabel) || expected2Digit,
          rangeText: sDate && eDate ? `${formatShortDayMonth(sDate)} to ${formatShortDayMonth(eDate)}` : '',
          isMapped: true
        });
      } else {
        slots.push({
          key: ym,
          label: expectedLabel,
          displayLabel: expected2Digit,
          rangeText: '',
          isMapped: true
        });
      }
    }

    return {
      defaultMonthLabel: formatMonth2DigitYear(cleanedBase) || cleanedBase,
      upcomingMonths: slots
    };
  }, [monthMappings, selectedMonth]);

  const monthLabelsTuple = useMemo<[string, string, string]>(
    () => [
      upcomingMonths[0]?.label || '',
      upcomingMonths[1]?.label || '',
      upcomingMonths[2]?.label || ''
    ],
    [upcomingMonths]
  );

  // Month-wise Monthly Balance (Income - Expense) for each of the 3 slots
  const monthlyBalanceData = useMemo(() => {
    return upcomingMonths.map(slot => {
      const mapping =
        findMonthMapping(monthMappings, slot.label) ||
        findMonthMapping(monthMappings, slot.key);

      let income = 0;
      let expense = 0;
      let txCount = 0;

      if (mapping) {
        const start = normalizeDate(mapping.startDate);
        const end = normalizeDate(mapping.endDate);
        const sDate = start <= end ? start : end;
        const eDate = start <= end ? end : start;
        transactions.forEach(tx => {
          const d = normalizeDate(tx.date);
          if (d >= sDate && d <= eDate) {
            const val = Math.abs(evaluateExpression(tx.value));
            if (tx.type === 'Income') income += val;
            else expense += val;
            txCount += 1;
          }
        });
      } else {
        transactions.forEach(tx => {
          const d = normalizeDate(tx.date);
          if (d.startsWith(slot.key)) {
            const val = Math.abs(evaluateExpression(tx.value));
            if (tx.type === 'Income') income += val;
            else expense += val;
            txCount += 1;
          }
        });
      }

      return {
        income,
        expense,
        balance: Math.round((income - expense) * 100) / 100,
        hasTx: txCount > 0
      };
    });
  }, [upcomingMonths, monthMappings, transactions]);

  const manualSalaryOverrideRef = useRef<Set<string>>(new Set());

  // Reset manual overrides when active user tab changes
  useEffect(() => {
    manualSalaryOverrideRef.current.clear();
  }, [currentTab]);

  // Auto-populate Funds & Arrear -> Salary with each month's Monthly Balance
  useEffect(() => {
    if (syncDisabled) return;
    setPlan(prev => {
      let changed = false;
      const nextSalary: [number, number, number] = [...prev.salary] as [number, number, number];
      const prevLabels = prev.monthLabels || ['', '', ''];

      for (let i = 0; i < 3; i++) {
        const slot = upcomingMonths[i];
        const mStat = monthlyBalanceData[i];
        if (!slot || !mStat) continue;

        if (mStat.hasTx && !manualSalaryOverrideRef.current.has(slot.key)) {
          if (Number(nextSalary[i]) !== mStat.balance) {
            nextSalary[i] = mStat.balance;
            changed = true;
          }
        } else if (!mStat.hasTx && prevLabels.some(Boolean)) {
          // If default month shifted, carry forward any manually entered salary by matching month key
          const prevKeyAtIdx = getMonthKeyFromLabel(prevLabels[i] || '');
          if (prevKeyAtIdx && prevKeyAtIdx !== slot.key) {
            const matchingOldIdx = prevLabels.findIndex(lbl => getMonthKeyFromLabel(lbl) === slot.key);
            const carried = matchingOldIdx !== -1 ? (Number(prev.salary[matchingOldIdx]) || 0) : 0;
            if (Number(nextSalary[i]) !== carried) {
              nextSalary[i] = carried;
              changed = true;
            }
          }
        }
      }

      const labelsChanged =
        (prev.monthLabels?.[0] || '') !== monthLabelsTuple[0] ||
        (prev.monthLabels?.[1] || '') !== monthLabelsTuple[1] ||
        (prev.monthLabels?.[2] || '') !== monthLabelsTuple[2];

      if (!changed && !labelsChanged) return prev;

      const updated: Upcoming3MonthPlan = {
        ...prev,
        monthLabels: monthLabelsTuple,
        salary: nextSalary
      };
      if (changed) {
        isDirtyRef.current = true;
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, [monthlyBalanceData, upcomingMonths, monthLabelsTuple, storageKey, remotePlanVersion, syncDisabled]);

  // Debounced auto-save to Google Sheet AS2:AV whenever edited
  useEffect(() => {
    if (syncDisabled || !isDirtyRef.current) return;

    const shouldRebuild = structureDirtyRef.current;
    const basePlan = effectiveSimplified ? sanitizeNonAdminUpcoming3MonthPlan(plan) : plan;
    const payload: Upcoming3MonthPlan = {
      ...basePlan,
      monthLabels: monthLabelsTuple,
      forceRebuild: shouldRebuild
    };
    const serialized = JSON.stringify({ ...basePlan, monthLabels: monthLabelsTuple });
    if (!shouldRebuild && serialized === lastSavedJsonRef.current) return;

    setSyncState('saving');
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const ok = await onSyncPlan(payload);
        lastSavedJsonRef.current = serialized;
        isDirtyRef.current = false;
        structureDirtyRef.current = false;
        setSyncState(ok ? 'saved' : 'queued');
      } catch {
        setSyncState('queued');
      }
    }, 650);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [plan, monthLabelsTuple, onSyncPlan, syncDisabled, effectiveSimplified]);

  // Debounced auto-save for Bou Gift to Google Sheet AX:AZ (updates only changed cells & appends new months)
  useEffect(() => {
    if (effectiveSimplified || syncDisabled || !bouDirtyRef.current) return;

    const serialized = JSON.stringify(bouGiftRows);
    if (serialized === lastSavedBouJsonRef.current) return;

    setSyncState('saving');
    if (bouDebounceRef.current) clearTimeout(bouDebounceRef.current);

    bouDebounceRef.current = setTimeout(async () => {
      try {
        const ok = await onSaveBouGift(bouGiftRows);
        lastSavedBouJsonRef.current = serialized;
        bouDirtyRef.current = false;
        setSyncState(ok ? 'saved' : 'queued');
      } catch {
        setSyncState('queued');
      }
    }, 650);

    return () => {
      if (bouDebounceRef.current) clearTimeout(bouDebounceRef.current);
    };
  }, [bouGiftRows, onSaveBouGift, effectiveSimplified, syncDisabled]);

  const updatePlan = (updater: (prev: Upcoming3MonthPlan) => Upcoming3MonthPlan) => {
    if (isReadOnly) return;
    if (!isPreview) {
      isDirtyRef.current = true;
    }
    setPlan(prev => {
      const next = updater(prev);
      if (!isPreview) {
        try {
          localStorage.setItem(storageKey, JSON.stringify({ ...next, monthLabels: monthLabelsTuple }));
        } catch {}
      }
      return next;
    });
  };

  // Suggestions from expenseCategories not already in the plan
  const suggestedExtraCats = useMemo(() => {
    const existingLower = new Set(plan.categories.map(c => c.toLowerCase()));
    return expenseCategories
      .map(c => cleanCategoryName(c, 'en').trim())
      .filter(c => c && !existingLower.has(c.toLowerCase()));
  }, [expenseCategories, plan.categories]);

  // Handlers
  const handleCategoryAmountChange = (cat: string, monthIdx: 0 | 1 | 2, rawVal: string) => {
    if (isReadOnly) return;
    const num = parseNumericInput(rawVal);
    const needsAddToList = !plan.categories.some(c => c.toLowerCase() === cat.toLowerCase());
    if (needsAddToList && !syncDisabled) {
      structureDirtyRef.current = true;
    }
    updatePlan(prev => {
      const row = [...(prev.categoryValues[cat] || [0, 0, 0])] as [number, number, number];
      row[monthIdx] = num;
      const nextCategories = prev.categories.some(c => c.toLowerCase() === cat.toLowerCase())
        ? prev.categories
        : [...prev.categories, cat];
      return {
        ...prev,
        categories: nextCategories,
        categoryValues: {
          ...prev.categoryValues,
          [cat]: row
        }
      };
    });
  };

  const openCategoryModal = (cat: string) => {
    if (isReadOnly) return;
    const vals = plan.categoryValues[cat] || [0, 0, 0];
    setEditingCategory(cat);
    setEditCategoryName(cat);
    setEditCategoryValues([
      vals[0] > 0 ? String(vals[0]) : '',
      vals[1] > 0 ? String(vals[1]) : '',
      vals[2] > 0 ? String(vals[2]) : ''
    ]);
    setEditCategoryError('');
    setCopiedInModal(false);
  };

  const closeCategoryModal = () => {
    setEditingCategory(null);
    setEditCategoryError('');
    setCopiedInModal(false);
  };

  const handleCopyFirstInModal = () => {
    const first = editCategoryValues[0];
    setEditCategoryValues([first, first, first]);
    setCopiedInModal(true);
    setTimeout(() => setCopiedInModal(false), 1200);
  };

  const handleSaveCategoryModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;

    const cleaned = cleanCategoryName(editCategoryName, 'en').trim();
    if (!cleaned) {
      setEditCategoryError(t('Category name cannot be empty', 'ক্যাটাগরির নাম খালি রাখা যাবে না'));
      return;
    }

    const duplicateExists = plan.categories.some(
      c => c !== editingCategory && c.toLowerCase() === cleaned.toLowerCase()
    );
    if (duplicateExists) {
      setEditCategoryError(t('This category already exists', 'এই ক্যাটাগরি ইতিমধ্যে আছে'));
      return;
    }

    const isRenamed = !effectiveSimplified && cleaned !== editingCategory;
    const nextTuple: [number, number, number] = [
      parseNumericInput(editCategoryValues[0]),
      parseNumericInput(editCategoryValues[1]),
      parseNumericInput(editCategoryValues[2])
    ];

    if (isRenamed && !isPreview) {
      structureDirtyRef.current = true;
    }

    updatePlan(prev => {
      const targetKey = isRenamed ? cleaned : editingCategory;
      const nextVals = { ...prev.categoryValues };
      if (isRenamed) {
        delete nextVals[editingCategory];
      }
      nextVals[targetKey] = nextTuple;

      const baseCats = prev.categories.some(c => c === editingCategory)
        ? prev.categories
        : [...prev.categories, editingCategory];

      return {
        ...prev,
        categories: isRenamed
          ? baseCats.map(c => (c === editingCategory ? cleaned : c))
          : baseCats,
        categoryValues: nextVals
      };
    });

    closeCategoryModal();
  };

  const handleAddCategoryRow = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanCategoryName(newCategoryInput, 'en').trim();
    if (!cleaned) return;
    if (plan.categories.some(c => c.toLowerCase() === cleaned.toLowerCase())) {
      setNewCategoryInput('');
      return;
    }
    structureDirtyRef.current = true;
    updatePlan(prev => ({
      ...prev,
      categories: [...prev.categories, cleaned],
      categoryValues: {
        ...prev.categoryValues,
        [cleaned]: [0, 0, 0]
      }
    }));
    setNewCategoryInput('');
  };

  const handleRemoveExtraCategory = (cat: string) => {
    if (DEFAULT_CORE_SET.has(cat.toLowerCase())) return;
    structureDirtyRef.current = true;
    updatePlan(prev => {
      const nextVals = { ...prev.categoryValues };
      delete nextVals[cat];
      return {
        ...prev,
        categories: prev.categories.filter(c => c !== cat),
        categoryValues: nextVals
      };
    });
  };

  const handleFundingChange = (field: 'salary' | 'have' | 'loan', monthIdx: 0 | 1 | 2, rawVal: string) => {
    if (isReadOnly) return;
    const num = field === 'salary' ? parseSignedNumericInput(rawVal) : parseNumericInput(rawVal);
    if (field === 'salary') {
      const slotKey = upcomingMonths[monthIdx]?.key;
      if (slotKey) {
        if (!rawVal.trim() && monthlyBalanceData[monthIdx]?.hasTx) {
          manualSalaryOverrideRef.current.delete(slotKey);
        } else {
          manualSalaryOverrideRef.current.add(slotKey);
        }
      }
    }
    updatePlan(prev => {
      const tuple = [...prev[field]] as [number, number, number];
      tuple[monthIdx] = num;
      return { ...prev, [field]: tuple };
    });
  };

  const handleBkashTotalChange = (rawVal: string) => {
    const num = parseNumericInput(rawVal);
    updatePlan(prev => ({ ...prev, bkashLoanTotal: num }));
  };

  const handleBouGiftGiveChange = (monthLabel: string, rawVal: string) => {
    const num = parseNumericInput(rawVal);
    bouDirtyRef.current = true;
    setBouGiftRows(prev => {
      const next = mergeBouGiftEntries(prev).map(entry =>
        entry.month === monthLabel ? { ...entry, give: num } : entry
      );
      try {
        localStorage.setItem(bouStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Visible categories for either Super Admin (all categories, 100% untouched) or Non-Super-Admin simplified view (exact 9 categories)
  const displayCategoryRows = useMemo(() => {
    if (!effectiveSimplified) {
      return plan.categories.map(cat => ({
        storageKey: cat,
        displayName: cat
      }));
    }

    const existingLowerMap = new Map<string, string>();
    plan.categories.forEach(cat => {
      existingLowerMap.set(cat.trim().toLowerCase(), cat);
    });

    return SIMPLIFIED_CATEGORY_SPECS.map(spec => {
      const matched = spec.aliases
        .map(alias => existingLowerMap.get(alias))
        .find((val): val is string => Boolean(val));
      return {
        storageKey: matched || spec.key,
        displayName: lang === 'bn' ? spec.labelBn : spec.labelEn
      };
    });
  }, [effectiveSimplified, plan.categories, lang]);

  // Formula Calculations (Matching Spreadsheet Exactly; Super Admin logic 100% unchanged)
  const calc = useMemo(() => {
    const categoryTotals: [number, number, number] = [0, 0, 0];
    const bkashPayments: [number, number, number] = [0, 0, 0];

    if (effectiveSimplified) {
      displayCategoryRows.forEach(row => {
        const vals = plan.categoryValues[row.storageKey] || [0, 0, 0];
        for (let i = 0; i < 3; i++) {
          const v = Number(vals[i]) || 0;
          categoryTotals[i] += v;
        }
      });
    } else {
      plan.categories.forEach(cat => {
        const vals = plan.categoryValues[cat] || [0, 0, 0];
        const isBkash = isBkashLoanCategory(cat);
        for (let i = 0; i < 3; i++) {
          const v = Number(vals[i]) || 0;
          categoryTotals[i] += v;
          if (isBkash) bkashPayments[i] += v;
        }
      });
    }

    const fundingTotals: [number, number, number] = [
      (Number(plan.salary[0]) || 0) + (Number(plan.have[0]) || 0) + (Number(plan.loan[0]) || 0),
      (Number(plan.salary[1]) || 0) + (Number(plan.have[1]) || 0) + (Number(plan.loan[1]) || 0),
      (Number(plan.salary[2]) || 0) + (Number(plan.have[2]) || 0) + (Number(plan.loan[2]) || 0)
    ];

    const arrears: [number, number, number] = [
      fundingTotals[0] - categoryTotals[0],
      fundingTotals[1] - categoryTotals[1],
      fundingTotals[2] - categoryTotals[2]
    ];

    const startDebt = Number(plan.bkashLoanTotal) || 0;
    const due1 = startDebt - bkashPayments[0];
    const due2 = due1 - bkashPayments[1];
    const due3 = due2 - bkashPayments[2];
    const bkashFinalDue: [number, number, number] = [due1, due2, due3];

    const bouTotalAmount = bouGiftRows.reduce((sum, r) => sum + (Number(r.budget) || 0), 0);
    const bouTotalGive = bouGiftRows.reduce((sum, r) => sum + (Number(r.give) || 0), 0);
    const bouDue = bouTotalAmount - bouTotalGive;

    return {
      categoryTotals,
      fundingTotals,
      arrears,
      bkashPayments,
      bkashFinalDue,
      sum3MExpense: categoryTotals[0] + categoryTotals[1] + categoryTotals[2],
      sum3MFunds: fundingTotals[0] + fundingTotals[1] + fundingTotals[2],
      sum3MArrear: fundingTotals[0] + fundingTotals[1] + fundingTotals[2] - (categoryTotals[0] + categoryTotals[1] + categoryTotals[2]),
      sum3MBkashPaid: bkashPayments[0] + bkashPayments[1] + bkashPayments[2],
      bouGiftRows,
      bouTotalAmount,
      bouTotalGive,
      bouDue
    };
  }, [plan, bouGiftRows, effectiveSimplified, displayCategoryRows]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-3 sm:space-y-4 pb-16 animate-fadeIn">
      {isPreview && onClosePreview && (
        <div className="bg-sky-500/15 border border-sky-400/30 rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/35 text-sky-200 text-[10px] font-black uppercase tracking-wider shrink-0">
              {t('User View Preview', 'ইউজার প্রিভিউ')}
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-zinc-200 truncate">
              {t(
                'Previewing simplified Next 3 Month Forecast (Super Admin data stays unchanged)',
                'নন-সুপার-অ্যাডমিন ৩ মাসের পূর্বাভাস প্রিভিউ (আপনার ডাটা অপরিবর্তিত থাকবে)'
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onClosePreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold cursor-pointer active:scale-95 transition-all shrink-0 shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('Back to Users', 'ইউজারে ফিরুন')}</span>
          </button>
        </div>
      )}

      {/* ================================================================ */}
      {/* TOP SUMMARY: NEXT 3 MONTHS AFTER DEFAULT MONTH                   */}
      {/* ================================================================ */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl p-2.5 sm:p-5 border border-white/[0.09] shadow-lg shadow-black/25 space-y-2.5 sm:space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-purple-500/15 border border-purple-500/25 text-purple-300 flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-xs sm:text-base font-black text-zinc-100 tracking-tight">
                  {t('Upcoming 3 Month Plan', 'আগামী ৩ মাসের পরিকল্পনা')}
                </h2>
                {!effectiveSimplified && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/25 text-purple-300 text-[8.5px] sm:text-[9px] font-black uppercase tracking-wider">
                    <Shield className="w-2.5 h-2.5 text-purple-400" />
                    Super Admin
                  </span>
                )}
              </div>
              {defaultMonthLabel && (
                <p className="text-[10px] sm:text-xs text-zinc-400 font-medium mt-0.5">
                  {t('Default:', 'ডিফল্ট:')} {defaultMonthLabel}
                </p>
              )}
            </div>
          </div>

          {!isPreview && syncState !== 'idle' && (
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white/[0.05] border border-white/10 text-[9.5px] sm:text-[10px] font-bold">
              {syncState === 'saving' && (
                <>
                  <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
                  <span className="text-amber-300">{t('Saving...', 'সেভ হচ্ছে...')}</span>
                </>
              )}
              {syncState === 'saved' && (
                <>
                  <CloudCheck className="w-3.5 h-3.5 text-white" />
                  <span className="text-white">{t('Saved to Sheet', 'শিটে সেভ হয়েছে')}</span>
                </>
              )}
              {syncState === 'queued' && (
                <>
                  <CloudCheck className="w-3.5 h-3.5 text-zinc-300" />
                  <span className="text-zinc-200">{t('Saved Locally', 'অফলাইনে সেভ')}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Summary Matrix Table: Metrics | Month 1 | Month 2 | Month 3 (100% Mobile Fit) */}
        <div className="bg-black/25 rounded-xl border border-white/[0.08] overflow-hidden">
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
                <th
                  scope="col"
                  className="w-[34%] py-1.5 px-2 sm:px-3.5 text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider border-r border-white/[0.08]"
                >
                  {t('Metrics', 'বিবরণ')}
                </th>
                {upcomingMonths.map(slot => (
                  <th
                    key={slot.key}
                    scope="col"
                    className="w-[22%] py-1.5 px-1 sm:px-3 text-[9.5px] sm:text-xs font-black text-center text-zinc-100 truncate"
                  >
                    {slot.displayLabel || formatMonth2DigitYear(slot.label) || '\u00A0'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] text-[10px] sm:text-xs">
              <tr className="hover:bg-white/[0.04]">
                <td className="py-1.5 px-2 sm:px-3.5 font-bold text-zinc-300 border-r border-white/[0.08] leading-tight">
                  {t('Total Income', 'মোট আয়')}
                </td>
                {calc.fundingTotals.map((income, idx) => (
                  <td key={idx} className="py-1.5 px-1 sm:px-3 text-center font-extrabold text-sky-400 tabular-nums">
                    {formatNumberLocale(income, lang)}
                  </td>
                ))}
              </tr>

              <tr className="hover:bg-white/[0.04]">
                <td className="py-1.5 px-2 sm:px-3.5 font-bold text-zinc-300 border-r border-white/[0.08] leading-tight">
                  {t('Expense', 'খরচ')}
                </td>
                {calc.categoryTotals.map((exp, idx) => (
                  <td key={idx} className="py-1.5 px-1 sm:px-3 text-center font-extrabold text-[#FF6B4A] tabular-nums">
                    {formatNumberLocale(exp, lang)}
                  </td>
                ))}
              </tr>

              <tr className="hover:bg-white/[0.04]">
                <td className="py-1.5 px-2 sm:px-3.5 font-bold text-zinc-300 border-r border-white/[0.08] leading-tight">
                  {effectiveSimplified ? t('Arrears', 'বকেয়া') : t('Arrear', 'বকেয়া')}
                </td>
                {calc.arrears.map((arrear, idx) => (
                  <td
                    key={idx}
                    className={`py-1.5 px-1 sm:px-3 text-center font-extrabold tabular-nums ${
                      arrear >= 0 ? 'text-white' : 'text-rose-400'
                    }`}
                  >
                    {arrear >= 0 ? '+' : ''}
                    {formatNumberLocale(arrear, lang)}
                  </td>
                ))}
              </tr>

              {!effectiveSimplified && (
                <>
                  <tr className="hover:bg-white/[0.04]">
                    <td className="py-1.5 px-2 sm:px-3.5 font-bold text-zinc-300 border-r border-white/[0.08] leading-tight">
                      {t('Bkash Paid', 'বিকাশ পেইড')}
                    </td>
                    {calc.bkashPayments.map((paid, idx) => (
                      <td key={idx} className="py-1.5 px-1 sm:px-3 text-center font-extrabold text-white tabular-nums">
                        {formatNumberLocale(paid, lang)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-amber-500/10 hover:bg-amber-500/15">
                    <td className="py-1.5 px-2 sm:px-3.5 font-bold text-amber-300 border-r border-white/[0.08] leading-tight">
                      {t('Bkash Lon Due', 'বিকাশ লোন বাকি')}
                    </td>
                    {calc.bkashFinalDue.map((due, idx) => (
                      <td
                        key={idx}
                        className={`py-1.5 px-1 sm:px-3 text-center font-extrabold tabular-nums ${
                          due <= 0 ? 'text-white' : 'text-amber-300'
                        }`}
                      >
                        {formatNumberLocale(due, lang)}
                      </td>
                    ))}
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================================================================ */}
      {/* SECTION 1: CATEGORY-WISE INPUTS (AS3:AV...)                      */}
      {/* ================================================================ */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        <div className="px-2.5 sm:px-3.5 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Calculator className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
            <h3 className="text-[11px] sm:text-sm font-black text-zinc-100">
              {t('1. Category-Wise Inputs', '১. ক্যাটাগরি অনুযায়ী ইনপুট')}
            </h3>
          </div>
          <span className="text-[9.5px] sm:text-[10px] font-semibold text-zinc-400">
            {displayCategoryRows.length} {t('categories', 'টি ক্যাটাগরি')}
          </span>
        </div>

        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
              <th
                scope="col"
                className="w-[32%] py-1.5 px-1.5 sm:px-3 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider border-r border-white/[0.08]"
              >
                {t('Category', 'ক্যাটাগরি')}
              </th>
              {upcomingMonths.map(slot => (
                <th
                  key={slot.key}
                  scope="col"
                  className="w-[17%] py-1.5 px-0.5 sm:px-2 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-center"
                >
                  <div className="text-zinc-100 min-h-[13px] truncate">
                    {slot.displayLabel || formatMonth2DigitYear(slot.label) || '\u00A0'}
                  </div>
                  {slot.isMapped && slot.rangeText && (
                    <div className="hidden sm:block text-[8px] font-semibold text-zinc-400 normal-case leading-tight">
                      {slot.rangeText}
                    </div>
                  )}
                </th>
              ))}
              <th
                scope="col"
                className="w-[17%] py-1.5 px-1 sm:px-3 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-center"
              >
                {t('Total', 'মোট')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.07] text-[10px] sm:text-xs text-zinc-100">
            {displayCategoryRows.map(row => {
              const cat = row.storageKey;
              const vals = plan.categoryValues[cat] || [0, 0, 0];
              const rowTotal = (Number(vals[0]) || 0) + (Number(vals[1]) || 0) + (Number(vals[2]) || 0);
              const isBkash = !effectiveSimplified && isBkashLoanCategory(cat);

              return (
                <tr
                  key={cat}
                  className={`hover:bg-white/[0.04] transition-colors ${
                    isBkash ? 'bg-amber-500/10' : ''
                  }`}
                >
                  <td className="py-1 px-1.5 sm:px-3 border-r border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => openCategoryModal(cat)}
                      disabled={isReadOnly}
                      title={isReadOnly ? row.displayName : t('Tap to edit category', 'এডিট করতে ট্যাপ করুন')}
                      className="w-full text-left flex items-center gap-1.5 min-w-0 py-0.5 rounded-md cursor-pointer group active:scale-[0.99] transition-transform disabled:cursor-default"
                    >
                      <CategoryIcon category={cat} size="xs" className="hidden sm:block text-zinc-400 group-hover:text-white shrink-0 transition-colors" />
                      <span className="font-semibold text-zinc-100 group-hover:text-white text-[10px] sm:text-xs leading-tight break-words transition-colors">
                        {row.displayName}
                      </span>
                    </button>
                  </td>

                  {[0, 1, 2].map(monthIdx => {
                    const val = Number(vals[monthIdx]) || 0;
                    return (
                      <td key={monthIdx} className="py-0.5 px-0.5 sm:px-2 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={isReadOnly}
                          value={val > 0 ? String(val) : ''}
                          onChange={e =>
                            handleCategoryAmountChange(cat, monthIdx as 0 | 1 | 2, e.target.value)
                          }
                          placeholder="0"
                          className="w-full h-6 sm:h-7 bg-black/30 border border-white/10 rounded-md px-1 sm:px-1.5 text-center text-[10px] sm:text-xs font-bold text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40 tabular-nums disabled:opacity-75 disabled:cursor-not-allowed"
                        />
                      </td>
                    );
                  })}

                  <td className="py-1 px-1 sm:px-3 text-center font-extrabold text-[10px] sm:text-xs text-white tabular-nums">
                    {rowTotal > 0 ? formatNumberLocale(rowTotal, lang) : '0'}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-white/[0.04] border-t-2 border-white/10 text-[10px] sm:text-xs font-black">
              <td className="py-2 px-1.5 sm:px-3 border-r border-white/[0.08] text-zinc-100 leading-tight">
                {t('Total Expense', 'মোট খরচ')}
              </td>
              {calc.categoryTotals.map((total, idx) => (
                <td key={idx} className="py-2 px-0.5 sm:px-2 text-center text-[#FF6B4A] tabular-nums">
                  {formatNumberLocale(total, lang)}
                </td>
              ))}
              <td className="py-2 px-1 sm:px-3 text-center text-[#FF6B4A] tabular-nums">
                {formatNumberLocale(calc.sum3MExpense, lang)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Add Extra Category Row */}
        {!effectiveSimplified && (
          <form
            onSubmit={handleAddCategoryRow}
            className="p-2 sm:p-2.5 bg-white/[0.04] border-t border-white/[0.08] flex items-center gap-2"
          >
            <input
              type="text"
              list="upcoming-3m-cat-suggestions"
              value={newCategoryInput}
              onChange={e => setNewCategoryInput(e.target.value)}
              placeholder={t('Add extra category row...', 'নতুন ক্যাটাগরি যোগ করুন...')}
              className="flex-1 min-w-0 bg-black/30 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40"
            />
            <datalist id="upcoming-3m-cat-suggestions">
              {suggestedExtraCats.map(c => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('Add', 'যোগ')}</span>
            </button>
          </form>
        )}
      </div>

      {/* ================================================================ */}
      {/* SECTION 2: FUNDS & ARREAR CALCULATION                            */}
      {/* ================================================================ */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        <div className="px-2.5 sm:px-3.5 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
            <h3 className="text-[11px] sm:text-sm font-black text-zinc-100">
              {effectiveSimplified ? t('2. Funds & Arrears', '২. ফান্ড ও বকেয়া') : t('2. Funds & Arrear', '২. ফান্ড ও বকেয়া')}
            </h3>
          </div>
          <span className="text-[9.5px] sm:text-[10px] font-semibold text-zinc-400">
            {effectiveSimplified ? t('Arrears = Total − Expense', 'বকেয়া = মোট − খরচ') : t('Arrear = Total − Expense', 'বকেয়া = মোট − খরচ')}
          </span>
        </div>

        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
              <th className="w-[32%] py-1.5 px-1.5 sm:px-3 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider border-r border-white/[0.08]">
                {t('Income / Funds', 'আয় / ফান্ড')}
              </th>
              {upcomingMonths.map(slot => (
                <th key={slot.key} className="w-[17%] py-1.5 px-0.5 sm:px-2 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-center truncate text-zinc-100">
                  {slot.displayLabel || formatMonth2DigitYear(slot.label) || '\u00A0'}
                </th>
              ))}
              <th className="w-[17%] py-1.5 px-1 sm:px-3 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-center">
                {t('Total', 'মোট')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.07] text-[10px] sm:text-xs text-zinc-100">
            {(
              [
                { key: 'salary', label: 'Salary' },
                { key: 'have', label: 'Have' },
                { key: 'loan', label: 'Loan' }
              ] as const
            ).map(row => {
              const rowVals = plan[row.key];
              const rowSum = (Number(rowVals[0]) || 0) + (Number(rowVals[1]) || 0) + (Number(rowVals[2]) || 0);
              const hasAnyAutoSalary = row.key === 'salary' && monthlyBalanceData.some(m => m.hasTx);
              return (
                <tr key={row.key} className="hover:bg-white/[0.04]">
                  <td className="py-1 px-1.5 sm:px-3 font-bold border-r border-white/[0.08] text-zinc-200">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span>{row.label}</span>
                      {hasAnyAutoSalary && (
                        <span className="text-[8px] px-1 py-0.2 rounded bg-white/10 border border-white/20 text-white font-bold uppercase tracking-wider">
                          Auto
                        </span>
                      )}
                    </div>
                  </td>
                  {[0, 1, 2].map(idx => {
                    const val = Number(rowVals[idx]) || 0;
                    const mStat = monthlyBalanceData[idx];
                    const isAuto = row.key === 'salary' && Boolean(mStat?.hasTx);
                    return (
                      <td key={idx} className="py-0.5 px-0.5 sm:px-2 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={isReadOnly}
                          value={
                            row.key === 'salary'
                              ? (val !== 0 ? String(val) : (isAuto ? '0' : ''))
                              : (val > 0 ? String(val) : '')
                          }
                          onChange={e =>
                            handleFundingChange(row.key, idx as 0 | 1 | 2, e.target.value)
                          }
                          title={
                            isAuto
                              ? `Auto Monthly Balance (${upcomingMonths[idx]?.displayLabel || ''}): ${formatNumberLocale(mStat.balance, lang)}`
                              : undefined
                          }
                          placeholder="0"
                          className={`w-full h-6 sm:h-7 border rounded-md px-1 sm:px-1.5 text-center text-[10px] sm:text-xs font-bold placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40 tabular-nums disabled:opacity-75 disabled:cursor-not-allowed ${
                            row.key === 'salary' && val < 0
                              ? 'text-rose-400 border-rose-500/40 bg-rose-500/10'
                              : isAuto
                                ? 'text-white border-white/25 bg-white/[0.08]'
                                : 'text-zinc-100 border-white/10 bg-black/30'
                          }`}
                        />
                      </td>
                    );
                  })}
                  <td className="py-1 px-1 sm:px-3 text-center font-extrabold text-white tabular-nums">
                    {formatNumberLocale(rowSum, lang)}
                  </td>
                </tr>
              );
            })}

            {/* Total Income = Salary + Have + Loan */}
            <tr className="bg-white/[0.06] font-black">
              <td className="py-2 px-1.5 sm:px-3 border-r border-white/[0.08] text-white leading-tight">
                Total Income
              </td>
              {calc.fundingTotals.map((total, idx) => (
                <td key={idx} className="py-2 px-0.5 sm:px-2 text-center text-sky-400 tabular-nums">
                  {formatNumberLocale(total, lang)}
                </td>
              ))}
              <td className="py-2 px-1 sm:px-3 text-center text-sky-400 tabular-nums">
                {formatNumberLocale(calc.sum3MFunds, lang)}
              </td>
            </tr>

            {/* Arrear = Total - Category Expense */}
            <tr className="bg-white/[0.06] border-t-2 border-white/15 font-black">
              <td className="py-2 px-1.5 sm:px-3 border-r border-white/[0.08] text-zinc-100">
                {effectiveSimplified ? 'Arrears' : 'Arrear'}
              </td>
              {calc.arrears.map((val, idx) => (
                <td
                  key={idx}
                  className={`py-2 px-0.5 sm:px-2 text-center tabular-nums ${
                    val >= 0 ? 'text-white' : 'text-rose-400'
                  }`}
                >
                  {val >= 0 ? '+' : ''}
                  {formatNumberLocale(val, lang)}
                </td>
              ))}
              <td
                className={`py-2 px-1 sm:px-3 text-center tabular-nums ${
                  calc.sum3MArrear >= 0 ? 'text-white' : 'text-rose-400'
                }`}
              >
                {calc.sum3MArrear >= 0 ? '+' : ''}
                {formatNumberLocale(calc.sum3MArrear, lang)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ================================================================ */}
      {/* SECTION 3: BKASH LOAN PAYOFF TRACKER (Super Admin Only)          */}
      {/* ================================================================ */}
      {!effectiveSimplified && (
        <>
          <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        <div className="px-2.5 sm:px-3.5 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
            <h3 className="text-[11px] sm:text-sm font-black text-zinc-100">
              {t('3. Bkash Loan Tracker', '৩. বিকাশ লোন হিসাব')}
            </h3>
          </div>
          <span className="text-[9.5px] sm:text-[10px] font-semibold text-amber-300">
            Loan (Bkash1–4)
          </span>
        </div>

        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
              <th className="w-[32%] py-1.5 px-1.5 sm:px-3 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider border-r border-white/[0.08]">
                Bkash Loan
              </th>
              {upcomingMonths.map(slot => (
                <th key={slot.key} className="w-[17%] py-1.5 px-0.5 sm:px-2 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-center truncate text-zinc-100">
                  {slot.displayLabel || formatMonth2DigitYear(slot.label) || '\u00A0'}
                </th>
              ))}
              <th className="w-[17%] py-1.5 px-1 sm:px-3 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-center">
                {t('Total', 'মোট')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.07] text-[10px] sm:text-xs text-zinc-100">
            <tr className="hover:bg-white/[0.04]">
              <td className="py-1 px-1.5 sm:px-3 font-bold border-r border-white/[0.08] text-zinc-200 leading-tight">
                Bkash Loan Total
              </td>
              <td className="py-0.5 px-0.5 sm:px-2 text-center">
                <input
                  type="text"
                  inputMode="numeric"
                  value={plan.bkashLoanTotal > 0 ? String(plan.bkashLoanTotal) : ''}
                  onChange={e => handleBkashTotalChange(e.target.value)}
                  placeholder="0"
                  className="w-full h-6 sm:h-7 bg-black/30 border border-amber-500/40 rounded-md px-1 sm:px-1.5 text-center text-[10px] sm:text-xs font-black text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-amber-400 tabular-nums"
                />
              </td>
              <td className="py-1 px-0.5 sm:px-2 text-center text-zinc-500 font-semibold">—</td>
              <td className="py-1 px-0.5 sm:px-2 text-center text-zinc-500 font-semibold">—</td>
              <td className="py-1 px-1 sm:px-3 text-center font-extrabold text-amber-300 tabular-nums">
                {formatNumberLocale(plan.bkashLoanTotal, lang)}
              </td>
            </tr>

            <tr className="bg-white/[0.03] font-bold">
              <td className="py-1.5 px-1.5 sm:px-3 border-r border-white/[0.08] text-zinc-300 leading-tight">
                Bkash Loan Payment
              </td>
              {calc.bkashPayments.map((paid, idx) => (
                <td key={idx} className="py-1.5 px-0.5 sm:px-2 text-center text-white font-extrabold tabular-nums">
                  {formatNumberLocale(paid, lang)}
                </td>
              ))}
              <td className="py-1.5 px-1 sm:px-3 text-center text-white font-black tabular-nums">
                {formatNumberLocale(calc.sum3MBkashPaid, lang)}
              </td>
            </tr>

            <tr className="bg-amber-500/10 border-t-2 border-amber-500/25 font-black">
              <td className="py-2 px-1.5 sm:px-3 border-r border-white/[0.08] text-amber-300 leading-tight">
                Final Due
              </td>
              {calc.bkashFinalDue.map((due, idx) => (
                <td
                  key={idx}
                  className={`py-2 px-0.5 sm:px-2 text-center tabular-nums ${
                    due <= 0 ? 'text-white' : 'text-amber-300'
                  }`}
                >
                  {formatNumberLocale(due, lang)}
                </td>
              ))}
              <td className="py-2 px-1 sm:px-3 text-center text-zinc-300 text-[9px] sm:text-[11px] font-bold leading-tight">
                {plan.bkashLoanTotal > 0
                  ? calc.bkashFinalDue[2] <= 0
                    ? t('Paid Off', 'পরিশোধিত')
                    : `${t('Left:', 'বাকি:')} ${formatNumberLocale(calc.bkashFinalDue[2], lang)}`
                  : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ================================================================ */}
      {/* SECTION 4: BOU GIFT TRACKER (AUTO TILL ONGOING MONTH)            */}
      {/* ================================================================ */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        <div className="px-3 sm:px-4 py-2.5 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Gift className="w-4 h-4 text-rose-400 shrink-0" />
            <h3 className="text-xs sm:text-sm font-black text-zinc-100 shrink-0">
              {t('Bou Gift', 'বউ গিফট')}
            </h3>
            <span className="text-[10.5px] sm:text-xs font-extrabold text-rose-300 truncate">
              {marriageCounter.durationText}
            </span>
          </div>
          <span className="text-[9.5px] sm:text-[10px] font-mono font-semibold text-zinc-400 shrink-0">
            {marriageCounter.rangeText}
          </span>
        </div>

        {/* Clean Summary Row: Total Amount | Give | Due */}
        <div className="grid grid-cols-3 divide-x divide-white/[0.08] bg-white/[0.03] border-b border-white/[0.08] text-center">
          <div className="py-2 px-1.5 sm:py-2.5 sm:px-3">
            <div className="text-[9.5px] sm:text-[10px] font-bold text-zinc-400">
              {t('Total Amount', 'মোট বাজেট')}
            </div>
            <div className="text-xs sm:text-base font-black text-zinc-100 tabular-nums mt-0.5">
              {formatNumberLocale(calc.bouTotalAmount, lang)}
            </div>
          </div>

          <div className="py-2 px-1.5 sm:py-2.5 sm:px-3">
            <div className="text-[9.5px] sm:text-[10px] font-bold text-zinc-400">
              {t('Give', 'দেওয়া')}
            </div>
            <div className="text-xs sm:text-base font-black text-white tabular-nums mt-0.5">
              {formatNumberLocale(calc.bouTotalGive, lang)}
            </div>
          </div>

          <div className="py-2 px-1.5 sm:py-2.5 sm:px-3">
            <div className="text-[9.5px] sm:text-[10px] font-bold text-zinc-400">
              {t('Due', 'বাকি')}
            </div>
            <div
              className={`text-xs sm:text-base font-black tabular-nums mt-0.5 ${
                calc.bouDue <= 0 ? 'text-white' : 'text-rose-400'
              }`}
            >
              {formatNumberLocale(calc.bouDue, lang)}
            </div>
          </div>
        </div>

        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08] text-[10px] sm:text-[11px] font-black uppercase tracking-wider">
              <th
                scope="col"
                className="w-[34%] py-2 px-2.5 sm:px-4 border-r border-white/[0.08]"
              >
                {t('Month', 'মাস')}
              </th>
              <th
                scope="col"
                className="w-[33%] py-2 px-2.5 sm:px-4 text-center"
              >
                {t('Budget', 'বাজেট')}
              </th>
              <th
                scope="col"
                className="w-[33%] py-2 px-2.5 sm:px-4 text-center"
              >
                {t('Give', 'দেওয়া')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.07] text-[11px] sm:text-xs text-zinc-100">
            {calc.bouGiftRows.map(row => {
              const isPaid = row.budget > 0 && row.give >= row.budget;
              return (
                <tr
                  key={row.month}
                  className={`transition-colors hover:bg-white/[0.04] ${
                    isPaid ? 'bg-white/[0.05]' : ''
                  }`}
                >
                  <td className="py-1.5 px-2.5 sm:px-4 font-bold text-zinc-100 border-r border-white/[0.08]">
                    {row.month}
                  </td>
                  <td className="py-1.5 px-2.5 sm:px-4 text-center font-semibold text-zinc-300 tabular-nums">
                    {formatNumberLocale(row.budget, lang)}
                  </td>
                  <td className="py-1 px-2 sm:px-3.5 text-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={row.give > 0 ? String(row.give) : ''}
                      onChange={e => handleBouGiftGiveChange(row.month, e.target.value)}
                      placeholder="0"
                      className={`w-full h-7 sm:h-8 border rounded-lg px-2 text-center text-[11px] sm:text-xs font-bold text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40 tabular-nums transition-colors ${
                        isPaid
                          ? 'border-white/30 bg-white/10'
                          : 'border-white/10 bg-black/30'
                      }`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
        </>
      )}

      {/* ================================================================ */}
      {/* CATEGORY EDIT & REMOVE POPUP MODAL                               */}
      {/* ================================================================ */}
      <AnimatePresence>
        {editingCategory && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeCategoryModal}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <m.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-sm bg-[#1B1F26]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl shadow-black/60 overflow-hidden text-zinc-100"
            >
              <div className="px-4 py-3 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                    <Edit3 className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-black text-zinc-100 truncate">
                      {t('Manage Category', 'ক্যাটাগরি এডিট / রিমুভ')}
                    </h4>
                    <p className="text-[11px] text-zinc-400 truncate">{editingCategory}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeCategoryModal}
                  className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer shrink-0"
                  aria-label={t('Close', 'বন্ধ করুন')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCategoryModal} className="p-4 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                    {t('Category Name', 'ক্যাটাগরির নাম')}
                  </label>
                  <input
                    type="text"
                    value={editCategoryName}
                    disabled={effectiveSimplified}
                    onChange={e => {
                      setEditCategoryName(e.target.value);
                      if (editCategoryError) setEditCategoryError('');
                    }}
                    placeholder={t('Enter category name', 'ক্যাটাগরির নাম লিখুন')}
                    className="w-full rounded-xl bg-black/30 text-zinc-100 placeholder:text-zinc-500 border border-white/10 px-3 py-2 text-sm font-semibold focus:outline-none focus:bg-black/45 focus:border-white/40 focus:ring-2 focus:ring-white/15 disabled:opacity-65 disabled:cursor-not-allowed"
                    autoFocus={!effectiveSimplified}
                  />
                  {editCategoryError && (
                    <p className="text-[11px] font-semibold text-rose-400 mt-1">{editCategoryError}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                      {t('3-Month Values', '৩ মাসের পরিমাণ')}
                    </label>
                    <button
                      type="button"
                      onClick={handleCopyFirstInModal}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-bold text-zinc-300 cursor-pointer transition-colors"
                    >
                      {copiedInModal ? (
                        <>
                          <Check className="w-3 h-3 text-white" />
                          <span className="text-white">{t('Copied', 'কপি হয়েছে')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-zinc-400" />
                          <span>{t('Copy 1st to all', '১ম মান সবগুলোতে')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[0, 1, 2].map(idx => (
                      <div key={idx}>
                        <span className="block text-[10px] font-bold text-zinc-400 mb-1 truncate text-center">
                          {upcomingMonths[idx]?.displayLabel ||
                            formatMonth2DigitYear(upcomingMonths[idx]?.label || '') ||
                            `M${idx + 1}`}
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editCategoryValues[idx]}
                          onChange={e => {
                            const next = [...editCategoryValues] as [string, string, string];
                            next[idx] = e.target.value.replace(/[^0-9.]/g, '');
                            setEditCategoryValues(next);
                          }}
                          placeholder="0"
                          className="w-full h-9 rounded-xl bg-black/30 text-zinc-100 placeholder:text-zinc-500 border border-white/10 px-2 text-center text-xs sm:text-sm font-bold focus:outline-none focus:bg-black/45 focus:border-white/40 focus:ring-2 focus:ring-white/15 tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                  {!effectiveSimplified && !DEFAULT_CORE_SET.has(editingCategory.toLowerCase()) ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleRemoveExtraCategory(editingCategory);
                        closeCategoryModal();
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      <span>{t('Remove', 'রিমুভ')}</span>
                    </button>
                  ) : (
                    <div />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={closeCategoryModal}
                      className="px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-xs font-bold cursor-pointer active:scale-95 transition-all"
                    >
                      {t('Cancel', 'বাতিল')}
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-sm"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('Save', 'সেভ')}</span>
                    </button>
                  </div>
                </div>
              </form>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});

