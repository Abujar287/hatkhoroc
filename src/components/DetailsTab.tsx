import React, { useState, useMemo, useEffect, useDeferredValue, useRef } from 'react';
import {
  Search,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { Transaction, AppUser } from '../types';
import { normalizeDate, formatNumberLocale, formatDayHeader, formatDateFull } from '../utils/dateUtils';
import { cleanCategoryName, isOthersCategory } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import { CategoryIcon } from './CategoryIcon';


interface DetailsTabProps {
  transactions: Transaction[];
  currentUser?: AppUser | null;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
  isReadOnly?: boolean;
  isLifetime?: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const DetailsTab: React.FC<DetailsTabProps> = React.memo(({
  transactions,
  currentUser,
  onEdit,
  onDelete,
  isReadOnly: isReadOnlyProp,
  isLifetime = false,
  lang,
  t
}) => {
  const isReadOnly = isReadOnlyProp || currentUser?.isReadOnly || currentUser?.role === 'super_admin_2';
  const [searchTerm, setSearchTerm] = useState<string>('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [typeFilter, setTypeFilter] = useState<'All' | 'Expense' | 'Income'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [visibleGroupCount, setVisibleGroupCount] = useState<number>(30);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  // Extract deduplicated clean categories across transactions based on selected type filter
  const uniqueCategories = useMemo(() => {
    const map = new Map<string, string>();
    transactions.forEach(tx => {
      if (typeFilter !== 'All' && tx.type !== typeFilter) return;
      const rawCat = String(tx.category || '').trim();
      if (!rawCat) return;
      const cleanLabel = cleanCategoryName(rawCat, lang) || rawCat;
      const normKey = cleanCategoryName(rawCat, 'en').toLowerCase().trim();
      if (normKey && !map.has(normKey)) {
        map.set(normKey, cleanLabel);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [transactions, typeFilter, lang]);

  // Reset category filter if type changes and selected category is no longer available
  useEffect(() => {
    if (categoryFilter === 'All') return;
    const selectedNorm = cleanCategoryName(categoryFilter, 'en').toLowerCase().trim();
    const stillExists = uniqueCategories.some(
      cat => cleanCategoryName(cat, 'en').toLowerCase().trim() === selectedNorm
    );
    if (!stillExists) {
      setCategoryFilter('All');
    }
  }, [uniqueCategories, categoryFilter]);

  // Check if any filter is currently applied
  const isFilterActive = searchTerm.trim() !== '' || typeFilter !== 'All' || categoryFilter !== 'All';

  // Clear all filters
  const handleClearFilters = () => {
    setSearchTerm('');
    setTypeFilter('All');
    setCategoryFilter('All');
  };

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    const rawQuery = deferredSearchTerm.toLowerCase().trim();
    const queryTokens = rawQuery ? rawQuery.split(/\s+/).filter(Boolean) : [];
    const filterNorm = categoryFilter !== 'All' ? cleanCategoryName(categoryFilter, 'en').toLowerCase().trim() : '';
    const filterIsOthers = categoryFilter !== 'All' && (
      isOthersCategory(categoryFilter, typeFilter === 'Income' ? 'Income' : 'Expense') ||
      filterNorm === 'others' ||
      filterNorm === 'other income'
    );
    const catCleanCache = new Map<string, { en: string; bn: string }>();
    const dateLabelCache = new Map<string, string>();

    const getCatLabels = (rawCat: string) => {
      let cached = catCleanCache.get(rawCat);
      if (!cached) {
        cached = {
          en: cleanCategoryName(rawCat, 'en'),
          bn: cleanCategoryName(rawCat, 'bn')
        };
        catCleanCache.set(rawCat, cached);
      }
      return cached;
    };

    const getDateLabels = (normDate: string) => {
      let cached = dateLabelCache.get(normDate);
      if (!cached) {
        cached = `${formatDayHeader(normDate, 'en')} ${formatDayHeader(normDate, 'bn')} ${formatDateFull(normDate, 'en')}`;
        dateLabelCache.set(normDate, cached);
      }
      return cached;
    };

    return transactions.filter(tx => {
      if (typeFilter !== 'All' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'All') {
        const txNorm = getCatLabels(tx.category || '').en.toLowerCase().trim();

        if (filterIsOthers) {
          const targetType = typeFilter !== 'All' ? typeFilter : tx.type;
          if (!isOthersCategory(tx.category || '', targetType) && txNorm !== filterNorm) return false;
        } else if (txNorm !== filterNorm && String(tx.category || '').trim().toLowerCase() !== categoryFilter.trim().toLowerCase()) {
          return false;
        }
      }
      if (queryTokens.length > 0) {
        const val = evaluateExpression(tx.value);
        const normDate = normalizeDate(tx.date);
        const catLabels = getCatLabels(tx.category || '');
        const haystack = [
          tx.category || '',
          catLabels.en,
          catLabels.bn,
          tx.note || '',
          String(tx.value ?? ''),
          String(val),
          formatNumberLocale(val, 'en'),
          tx.date || '',
          normDate,
          getDateLabels(normDate),
          tx.datetime || '',
          tx.type,
          tx.type === 'Expense' ? 'খরচ' : 'আয়'
        ]
          .join(' ')
          .toLowerCase();

        const haystackNoCommas = haystack.replace(/,/g, '');
        const allMatch = queryTokens.every(token => {
          const tokenNoComma = token.replace(/,/g, '');
          return haystack.includes(token) || haystackNoCommas.includes(tokenNoComma);
        });
        if (!allMatch) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, categoryFilter, deferredSearchTerm]);

  // Overall Filtered Totals & Date-wise Grouping (computed in single pass without redundant parsing)
  const { filteredTotals, dateGroups } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    let nonArrearCount = 0;
    const map: Record<string, { txs: Transaction[]; totalIncome: number; totalExpense: number }> = {};

    for (let i = 0; i < filteredTransactions.length; i++) {
      const tx = filteredTransactions[i];
      const val = typeof tx.value === 'number' ? tx.value : evaluateExpression(tx.value);
      const d = normalizeDate(tx.date);

      if (!map[d]) {
        map[d] = { txs: [], totalIncome: 0, totalExpense: 0 };
      }
      map[d].txs.push(tx);

      if (!(isLifetime && tx.isAutoArrear)) {
        nonArrearCount++;
        if (tx.type === 'Expense') {
          exp += val;
        } else {
          inc += val;
        }
      }
      if (tx.type === 'Expense') {
        map[d].totalExpense += val;
      } else {
        map[d].totalIncome += val;
      }
    }

    const sortedDates = Object.keys(map).sort((a, b) => b.localeCompare(a));

    const groups = sortedDates.map(dateStr => {
      const bucket = map[dateStr];
      return {
        dateStr,
        transactions: bucket.txs,
        totalIncome: bucket.totalIncome,
        totalExpense: bucket.totalExpense
      };
    });

    const totalCount = isLifetime ? nonArrearCount : filteredTransactions.length;

    return {
      filteredTotals: { inc, exp, net: inc - exp, count: totalCount },
      dateGroups: groups
    };
  }, [filteredTransactions, isLifetime]);



  // Reset visible group window when filters or dataset change
  useEffect(() => {
    setVisibleGroupCount(30);
  }, [typeFilter, categoryFilter, deferredSearchTerm, transactions.length]);

  const visibleDateGroups = useMemo(() => {
    return dateGroups.slice(0, visibleGroupCount);
  }, [dateGroups, visibleGroupCount]);

  const hasMoreGroups = visibleGroupCount < dateGroups.length;

  useEffect(() => {
    if (!hasMoreGroups || !loadMoreRef.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleGroupCount(prev => Math.min(dateGroups.length, prev + 30));
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [hasMoreGroups, dateGroups.length]);

  return (
    <div 
      className="space-y-4 pb-16 animate-fadeIn"
    >
      {/* Search & Filter Header (Always Hidden in Print) */}
      <div className="print:hidden space-y-2">
        {isLifetime && (
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm sm:text-base font-extrabold text-zinc-100 tracking-tight">
              {t('Lifetime Details', 'লাইফটাইম বিস্তারিত')}
            </h2>
            <span className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-lg bg-[#1B1F26]/85 border border-white/10 text-zinc-200 tabular-nums shadow-2xs">
              {isFilterActive
                ? `${formatNumberLocale(filteredTotals.count, lang)} / ${formatNumberLocale(transactions.length, lang)} ${t('Records', 'টি রেকর্ড')}`
                : `${formatNumberLocale(transactions.length, lang)} ${t('Records', 'টি রেকর্ড')}`}
            </span>
          </div>
        )}
        <div className="bg-[#1B1F26]/80 backdrop-blur-md p-2.5 rounded-xl border border-white/[0.09] shadow-lg shadow-black/20 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder={isLifetime ? t('Search all lifetime records...', 'লাইফটাইমের সব হিসাব খুঁজুন...') : t('Search...', 'খুঁজুন...')}
                className="w-full min-h-[38px] bg-white/[0.04] border border-white/10 rounded-xl pl-8.5 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/40 transition-colors font-medium"
              />
            </div>
            {isFilterActive && (
              <button type="button" onClick={handleClearFilters} className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/25 hover:bg-rose-500/25 transition-colors cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as any)}
              className="min-h-[36px] bg-white/[0.04] border border-white/10 rounded-xl px-2.5 text-xs font-semibold text-zinc-100 focus:outline-none focus:border-white/40 cursor-pointer"
            >
              <option value="All">{t('All Types', 'সব ধরন')}</option>
              <option value="Expense">{t('Expense', 'খরচ')}</option>
              <option value="Income">{t('Income', 'আয়')}</option>
            </select>
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="min-h-[36px] bg-white/[0.04] border border-white/10 rounded-xl px-2.5 text-xs font-semibold text-zinc-100 focus:outline-none focus:border-white/40 cursor-pointer"
            >
              <option value="All">{t('All Categories', 'সব ক্যাটাগরি')}</option>
              {uniqueCategories.map(cat => (
                <option key={cat} value={cat}>
                  {cleanCategoryName(cat, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Global Summary Row */}
        <div className="flex items-center justify-between gap-2 px-1 flex-nowrap whitespace-nowrap overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2.5 text-[11px] sm:text-xs text-zinc-400 font-bold tracking-tight tabular-nums flex-nowrap whitespace-nowrap">
            <span className="shrink-0">{t('Inc:', 'আয়:')} <span className="text-income font-black">+{formatNumberLocale(filteredTotals.inc, lang)}</span></span>
            <span className="shrink-0">{t('Exp:', 'ব্যয়:')} <span className="text-[#FF6B4A] font-black">-{formatNumberLocale(filteredTotals.exp, lang)}</span></span>
            {isLifetime && (
              <span className="shrink-0">
                {t('Net:', 'নিট:')}{' '}
                <span className={`font-black ${filteredTotals.net >= 0 ? 'text-white' : 'text-[#FF6B4A]'}`}>
                  {filteredTotals.net >= 0 ? '+' : '-'}{formatNumberLocale(Math.abs(filteredTotals.net), lang)}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Ledger List */}
      <div className="space-y-2.5">
        {visibleDateGroups.map(group => (
          <div key={group.dateStr} className="space-y-1">
            {/* Header: Date and Daily Summary */}
            <div className="flex items-center justify-between gap-2 px-1 text-[10.5px] font-bold text-zinc-400 tracking-tight pb-0.5 mt-1 uppercase whitespace-nowrap min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-zinc-100 font-extrabold truncate">
                  {formatDayHeader(group.dateStr, lang)}
                </span>
                <span className="text-zinc-500 font-semibold shrink-0 whitespace-nowrap">
                  ({group.transactions.length})
                </span>
              </div>
              <div className="flex items-center gap-2 tabular-nums shrink-0 whitespace-nowrap">
                {group.totalExpense > 0 && (
                  <span className="text-zinc-400 whitespace-nowrap">
                    {t('Exp:', 'ব্যয়:')} <span className="text-[#FF6B4A] font-black">-{formatNumberLocale(group.totalExpense, lang)}</span>
                  </span>
                )}
                {group.totalIncome > 0 && (
                  <span className="text-zinc-400 whitespace-nowrap">
                    {t('Inc:', 'আয়:')} <span className="text-income font-bold">+{formatNumberLocale(group.totalIncome, lang)}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Compact Transaction Rows */}
            <div className="bg-[#1B1F26]/90 border border-white/[0.08] rounded-xl overflow-hidden divide-y divide-white/[0.06] shadow-sm">
              {group.transactions.map((tx, idx) => {
                const isExpense = tx.type === 'Expense';
                return (
                  <div
                    key={tx.id ? `dt_tx_${tx.id}_${group.dateStr}_${idx}` : `dt_tx_idx_${group.dateStr}_${idx}`}
                    onClick={() => !isReadOnly && !tx.isAutoArrear && onEdit(tx)}
                    className={`flex items-center justify-between py-1.5 px-2.5 transition-colors duration-150 group whitespace-nowrap ${
                      tx.isAutoArrear
                        ? 'cursor-default bg-purple-500/[0.05]'
                        : 'hover:bg-[#222730] active:bg-[#252B36] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <CategoryIcon category={tx.category} withBadge size="xs" className="shrink-0" />
                      <span className="font-semibold text-zinc-100 text-xs truncate whitespace-nowrap">
                        {cleanCategoryName(tx.category, lang)}
                      </span>
                      {tx.isAutoArrear && (
                        <span className="text-[8.5px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30 shrink-0 leading-none whitespace-nowrap">
                          {t('Auto', 'অটো')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                      <span className={`font-extrabold text-xs tracking-tight tabular-nums whitespace-nowrap ${isExpense ? 'text-[#FF6B4A]' : 'text-income'}`}>
                        {isExpense ? '-' : '+'}{formatNumberLocale(tx.value, lang)}
                      </span>
                      {!isReadOnly && !tx.isAutoArrear && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onDelete(tx); }}
                          aria-label={t('Delete', 'মুছুন')}
                          className="w-6 h-6 flex items-center justify-center rounded-md text-zinc-500 hover:text-[#FF6B4A] hover:bg-white/[0.06] opacity-80 sm:opacity-50 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {hasMoreGroups && (
          <div ref={loadMoreRef} className="py-3 flex justify-center print:hidden">
            <button
              type="button"
              onClick={() => setVisibleGroupCount(prev => Math.min(dateGroups.length, prev + 30))}
              className="px-4 py-1.5 rounded-xl bg-[#1B1F26]/85 hover:bg-[#222730] border border-white/10 text-xs font-bold text-zinc-200 cursor-pointer transition-colors shadow-sm"
            >
              {t(`Show more (${dateGroups.length - visibleGroupCount} more days)`, `আরও দেখুন (${dateGroups.length - visibleGroupCount} দিন বাকি)`)}
            </button>
          </div>
        )}

        {dateGroups.length === 0 && (
          <div className="py-20 text-center text-zinc-500 font-medium text-xs">
            {t('No records found.', 'কোনো হিসাব খুঁজে পাওয়া যায়নি।')}
          </div>
        )}
      </div>

      {/* Hidden Print Layout (A4 optimized, mounted only while printing to avoid thousands of idle DOM nodes) */}
      {isPrinting && (
        <div id="printable-details-report" className="hidden print:block printable-container text-slate-900 bg-white">
          <div className="border-b-2 border-slate-900 pb-3 mb-6 flex justify-between items-center">
            <h1 className="text-xl font-black uppercase italic">হাত খরচ Ledger</h1>
            <span className="text-xs">{new Date().toLocaleDateString()}</span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-300 text-left">
                <th className="py-2">Date</th>
                <th className="py-2">Category</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.map((tx, idx) => (
                <tr key={tx.id ? `dt_print_${tx.id}_${idx}` : `dt_print_${idx}`} className="border-b border-slate-100">
                  <td className="py-2">{tx.date}</td>
                  <td className="py-2">{cleanCategoryName(tx.category, lang)}</td>
                  <td className={`py-2 text-right font-bold ${tx.type === 'Expense' ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {tx.type === 'Expense' ? '-' : '+'}{tx.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
});
