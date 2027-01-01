import { BajarListItem } from '../types';
import { normalizeDate } from './dateUtils';

export const BAJAR_TASK_PREFIX = 'bajar_task_';

export type BajarInputMode = 'direct' | 'weight' | 'quantity';

export const BAJAR_WEIGHT_UNITS = ['kg', 'gm', 'ltr', 'ml'] as const;
export const BAJAR_QUANTITY_UNITS = ['pcs', 'packet', 'bundle', 'dozen'] as const;

const BANGLA_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9'
};

export function toAsciiDigits(value: string): string {
  return String(value ?? '').replace(/[০-৯]/g, d => BANGLA_DIGITS[d] || d);
}

/**
 * Sanitizes an editable decimal input string while typing.
 * Handles Bangla digits, BDT symbol (৳), commas, spaces, and prevents multiple dots.
 */
export function sanitizeBajarAmountInput(raw: string): string {
  const ascii = toAsciiDigits(String(raw ?? ''))
    .replace(/[৳,\s]/g, '')
    .replace(/[^\d.]/g, '');
  const firstDot = ascii.indexOf('.');
  if (firstDot === -1) return ascii;
  return ascii.slice(0, firstDot + 1) + ascii.slice(firstDot + 1).replace(/\./g, '');
}

/**
 * Safely parses any BDT amount (including "৳ 1,250.50", "1,250", Bangla numerals,
 * "Tk 300", numbers, or empty strings) into a finite non-negative number without NaN.
 */
export function parseBajarAmount(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  const cleaned = sanitizeBajarAmountInput(str);
  if (!cleaned || cleaned === '.') return 0;
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function formatEditableBajarAmount(raw: unknown): string {
  const num = parseBajarAmount(raw);
  if (num <= 0) return '';
  return String(Number(num.toFixed(2)));
}

export function isDirectTakaQuantity(rawQty: string): boolean {
  const low = toAsciiDigits(String(rawQty || '')).trim().toLowerCase();
  if (!low) return false;
  return (
    low === 'tk' ||
    low === 'bdt' ||
    low === '৳' ||
    low === 'taka' ||
    low === 'টাকা' ||
    low === 'direct' ||
    low === 'direct taka' ||
    low === 'direct_taka' ||
    /^৳\s*[\d.,]*$/.test(low) ||
    /^(?:tk|bdt)\.?\s*[\d.,]*$/.test(low)
  );
}

function normalizeUnitToken(rawUnit: string): string {
  const low = String(rawUnit || '').trim().toLowerCase();
  if (!low) return '';
  if (low === 'kg' || low === 'kgs' || low === 'কেজি' || low === 'কি.গ্রা' || low === 'kilo') return 'kg';
  if (low === 'gm' || low === 'g' || low === 'gram' || low === 'grams' || low === 'গ্রাম' || low === 'গ্রা') return 'gm';
  if (low === 'ltr' || low === 'l' || low === 'lt' || low === 'liter' || low === 'litre' || low === 'লিটার' || low === 'লি') return 'ltr';
  if (low === 'ml' || low === 'মি.লি' || low === 'মিলি') return 'ml';
  if (low === 'pcs' || low === 'pc' || low === 'piece' || low === 'pieces' || low === 'পিস' || low === 'টি' || low === 'টা') return 'pcs';
  if (low === 'packet' || low === 'pkt' || low === 'pack' || low === 'packets' || low === 'প্যাকেট') return 'packet';
  if (low === 'bundle' || low === 'আঁটি' || low === 'বান্ডিল' || low === 'মুঠো') return 'bundle';
  if (low === 'dozen' || low === 'doz' || low === 'ডজন') return 'dozen';
  return low;
}

export function getModeForBajarUnit(unit: string): BajarInputMode {
  const norm = normalizeUnitToken(unit);
  if ((BAJAR_WEIGHT_UNITS as readonly string[]).includes(norm)) return 'weight';
  return 'quantity';
}

export function getUnitsForBajarMode(mode: BajarInputMode, currentUnit?: string): string[] {
  const base: string[] = mode === 'weight' ? [...BAJAR_WEIGHT_UNITS] : [...BAJAR_QUANTITY_UNITS];
  const normCurrent = normalizeUnitToken(currentUnit || '');
  if (normCurrent && !base.includes(normCurrent)) {
    return [normCurrent, ...base];
  }
  return base;
}

export function detectBajarInputMode(
  rawQuantity: string,
  defaultUnit?: string,
  amount?: number
): { mode: BajarInputMode; qtyValue: string; unit: string } {
  const trimmed = toAsciiDigits(String(rawQuantity || '')).trim();
  const normDefaultUnit = normalizeUnitToken(defaultUnit || '') || 'kg';

  if (isDirectTakaQuantity(trimmed)) {
    return { mode: 'direct', qtyValue: '', unit: normDefaultUnit };
  }

  if (!trimmed) {
    if (parseBajarAmount(amount) > 0) {
      return { mode: 'direct', qtyValue: '', unit: normDefaultUnit };
    }
    return {
      mode: getModeForBajarUnit(normDefaultUnit),
      qtyValue: '1',
      unit: normDefaultUnit
    };
  }

  // Parse numeric prefix + optional unit suffix (e.g. "1.5 kg", "500gm", "2 প্যাকেট")
  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (match) {
    const qtyValue = match[1];
    const parsedUnit = normalizeUnitToken(match[2]) || normDefaultUnit;
    const mode = getModeForBajarUnit(parsedUnit);
    return { mode, qtyValue, unit: parsedUnit };
  }

  // Unit-only text fallback
  const onlyUnit = normalizeUnitToken(trimmed);
  if (
    (BAJAR_WEIGHT_UNITS as readonly string[]).includes(onlyUnit) ||
    (BAJAR_QUANTITY_UNITS as readonly string[]).includes(onlyUnit)
  ) {
    return {
      mode: getModeForBajarUnit(onlyUnit),
      qtyValue: '1',
      unit: onlyUnit
    };
  }

  // Unrecognized custom text: preserve in qtyValue under default unit mode
  return {
    mode: getModeForBajarUnit(normDefaultUnit),
    qtyValue: trimmed,
    unit: normDefaultUnit
  };
}

export function formatBajarQuantity(mode: BajarInputMode, qtyValue: string, unit: string): string {
  if (mode === 'direct') return 'Tk';
  const cleanQty = toAsciiDigits(String(qtyValue ?? '')).trim();
  const cleanUnit = String(unit || '').trim() || (mode === 'weight' ? 'kg' : 'pcs');
  if (!cleanQty) return `1 ${cleanUnit}`;
  if (/[a-zA-Z\u0980-\u09FF]/.test(cleanQty)) return cleanQty;
  return `${cleanQty} ${cleanUnit}`;
}

export function getBajarTaskId(date: string): string {
  return `${BAJAR_TASK_PREFIX}${normalizeDate(date) || date}`;
}

export function isBajarTaskId(taskId: string): boolean {
  return String(taskId || '').startsWith(BAJAR_TASK_PREFIX);
}

export function getDateFromBajarTaskId(taskId: string): string {
  if (!isBajarTaskId(taskId)) return '';
  return normalizeDate(taskId.slice(BAJAR_TASK_PREFIX.length));
}

export function formatBajarListNote(date: string, items: BajarListItem[], overrideTotal?: number): string {
  const cleanDate = normalizeDate(date) || date;
  const computedTotal = items.reduce((sum, item) => sum + parseBajarAmount(item.amount), 0);
  const finalTotal = overrideTotal !== undefined ? parseBajarAmount(overrideTotal) : computedTotal;

  const lines: string[] = [`[Bajar List - ${cleanDate}]`];
  items.forEach(item => {
    const qtyText = item.quantity?.trim();
    const qty = qtyText && !isDirectTakaQuantity(qtyText) ? ` (${qtyText})` : '';
    const amt = parseBajarAmount(item.amount);
    const amtPart = amt > 0 ? ` = ${amt.toLocaleString()}` : '';
    lines.push(`• ${item.category}: ${item.product}${qty}${amtPart}`);
  });
  if (finalTotal > 0) {
    lines.push(`Total: ${finalTotal.toLocaleString()}`);
  }
  return lines.join('\n');
}

export function resolveBajarExpenseCategory(expenseCategories: string[]): string {
  const found = expenseCategories.find(c => {
    const low = c.toLowerCase();
    return low === 'bazar' || low === 'bajar' || low.includes('bazar') || low.includes('bajar') || low.includes('বাজার') || low.includes('grocery');
  });
  return found || expenseCategories[0] || 'Bazar';
}

const BAJAR_CATEGORY_ORDER: Record<string, number> = {
  vegetables: 0,
  fish: 1,
  meat: 2,
  grocery: 3
};

export function getBajarCategoryRank(category: string): number {
  const key = String(category || '').trim().toLowerCase();
  return key in BAJAR_CATEGORY_ORDER ? BAJAR_CATEGORY_ORDER[key] : 99;
}

export function normalizeBajarText(val: string): string {
  return String(val || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function getBajarItemKey(category: string, product: string): string {
  return `${normalizeBajarText(category)}|${normalizeBajarText(product)}`;
}

export interface BajarDateGroup {
  date: string;
  items: BajarListItem[];
  total: number;
}

export function groupBajarItemsByDate(items: BajarListItem[]): BajarDateGroup[] {
  const map = new Map<string, Map<string, BajarListItem>>();
  items.forEach(item => {
    const d = normalizeDate(item.date) || item.date;
    if (!d) return;
    let dateMap = map.get(d);
    if (!dateMap) {
      dateMap = new Map<string, BajarListItem>();
      map.set(d, dateMap);
    }
    const key = getBajarItemKey(item.category, item.product);
    const existing = dateMap.get(key);
    if (existing) {
      const existingAmt = parseBajarAmount(existing.amount);
      const incomingAmt = parseBajarAmount(item.amount);
      dateMap.set(key, {
        ...existing,
        quantity: item.quantity?.trim() || existing.quantity,
        amount: existingAmt + incomingAmt,
        bought: Boolean(existing.bought || item.bought)
      });
    } else {
      dateMap.set(key, { ...item, date: d, amount: parseBajarAmount(item.amount) });
    }
  });

  const groups: BajarDateGroup[] = Array.from(map.entries()).map(([date, dateMap]) => {
    const list = Array.from(dateMap.values());
    list.sort((a, b) => getBajarCategoryRank(a.category) - getBajarCategoryRank(b.category));
    return {
      date,
      items: list,
      total: list.reduce((sum, it) => sum + parseBajarAmount(it.amount), 0)
    };
  });

  // Closest upcoming date first
  groups.sort((a, b) => a.date.localeCompare(b.date));
  return groups;
}
