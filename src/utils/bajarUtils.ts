import { BajarListItem } from '../types';
import { normalizeDate } from './dateUtils';

export const BAJAR_TASK_PREFIX = 'bajar_task_';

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
  const computedTotal = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const finalTotal = overrideTotal !== undefined ? overrideTotal : computedTotal;

  const lines: string[] = [`[Bajar List - ${cleanDate}]`];
  items.forEach(item => {
    const qty = item.quantity?.trim() ? ` (${item.quantity.trim()})` : '';
    const amt = Number(item.amount) || 0;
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

export interface BajarDateGroup {
  date: string;
  items: BajarListItem[];
  total: number;
}

export function groupBajarItemsByDate(items: BajarListItem[]): BajarDateGroup[] {
  const map = new Map<string, BajarListItem[]>();
  items.forEach(item => {
    const d = normalizeDate(item.date) || item.date;
    if (!d) return;
    const existing = map.get(d);
    if (existing) {
      existing.push({ ...item, date: d });
    } else {
      map.set(d, [{ ...item, date: d }]);
    }
  });

  const groups: BajarDateGroup[] = Array.from(map.entries()).map(([date, list]) => {
    list.sort((a, b) => getBajarCategoryRank(a.category) - getBajarCategoryRank(b.category));
    return {
      date,
      items: list,
      total: list.reduce((sum, it) => sum + (Number(it.amount) || 0), 0)
    };
  });

  // Closest upcoming date first
  groups.sort((a, b) => a.date.localeCompare(b.date));
  return groups;
}
