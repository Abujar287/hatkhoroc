import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Sliders,
  Plus,
  Search,
  Check,
  X,
  CheckSquare,
  Square
} from 'lucide-react';
import { Transaction } from '../types';
import {
  normalizeDate,
  formatNumberLocale,
  findMonthMapping,
  getMonthKeyFromLabel,
  getTodayIsoDate,
  isMonthMappingArrived
} from '../utils/dateUtils';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import { CategoryIcon } from './CategoryIcon';

export interface CategoryBudgetRow {
  category: string;
  budget: number;
  spend: number;
  remain: number;
}

interface BudgetTabProps {
  expenseCategories: string[];
  incomeCategories?: string[];
  transactions: Transaction[];
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  currentTab: string;
  monthMappings: import('../types').MonthMapping[];
  onSaveBudget?: (
    monthLabel: string, 
    totalBudget: number, 
    categoryBudgets?: Record<string, number>,
    categoryRows?: CategoryBudgetRow[],
    removedCategories?: string[]
  ) => void;
  onDeleteCategoryFromSheet?: (catName: string) => void;
}

export const BudgetTab: React.FC<BudgetTabProps> = React.memo(({
  expenseCategories,
  incomeCategories,
  transactions,
  selectedMonth,
  setSelectedMonth,
  lang,
  t,
  currentTab,
  monthMappings,
  onSaveBudget,
  onDeleteCategoryFromSheet
}) => {
  const budgetStorageKey = `app_category_budgets_${currentTab}_${selectedMonth}`;
  const selectedCatsStorageKey = `app_selected_budget_cats_${currentTab}_${selectedMonth}`;

  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(budgetStorageKey);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const debounceTimerRef = useRef<any>(null);
  const statusTimer1Ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimer2Ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestBudgetsRef = useRef<Record<string, number>>(categoryBudgets);
  latestBudgetsRef.current = categoryBudgets;
  const pendingSaveBudgetsRef = useRef<Record<string, number> | null>(null);
  const latestPerformSaveRef = useRef<(b?: Record<string, number>, s?: string[], r?: string[]) => void>(() => {});

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (pendingSaveBudgetsRef.current) {
        const pending = pendingSaveBudgetsRef.current;
        pendingSaveBudgetsRef.current = null;
        latestPerformSaveRef.current(pending);
      }
      if (statusTimer1Ref.current) clearTimeout(statusTimer1Ref.current);
      if (statusTimer2Ref.current) clearTimeout(statusTimer2Ref.current);
    };
  }, []);

  // Modal state for selecting categories for budget
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState('');

  // Expense categories for budget selection
  const validExpenseCategories = useMemo(() => {
    const list: Array<{ rawName: string; cleanName: string }> = [];
    const seen = new Set<string>();

    (expenseCategories || []).forEach(cat => {
      const cleanEn = cleanCategoryName(cat, 'en') || cat;
      const lower = cleanEn.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      list.push({
        rawName: cat,
        cleanName: cleanEn
      });
    });

    return list;
  }, [expenseCategories]);

  // Selected categories that appear in the budget list
  const [selectedCategoryNames, setSelectedCategoryNames] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(selectedCatsStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const currentMapping = useMemo(() => {
    return findMonthMapping(monthMappings, selectedMonth);
  }, [monthMappings, selectedMonth]);

  // Calculate actual spending per category strictly within month mapping date range
  const categorySpending = useMemo(() => {
    const mapping = findMonthMapping(monthMappings, selectedMonth);
    const spendingMap: Record<string, number> = {};

    let sDate = '';
    let eDate = '';
    if (mapping && mapping.startDate && mapping.endDate) {
      const normS = normalizeDate(mapping.startDate);
      const normE = normalizeDate(mapping.endDate);
      sDate = normS <= normE ? normS : normE;
      eDate = normS <= normE ? normE : normS;
    }

    transactions.forEach(tx => {
      const isExpense = String(tx.type || '').toLowerCase().includes('exp') || String(tx.type || '').includes('খরচ');
      if (!isExpense) return;

      const txDate = normalizeDate(tx.date);
      let isMatch = false;

      if (sDate && eDate) {
        isMatch = txDate >= sDate && txDate <= eDate;
      } else {
        const monthKey = getMonthKeyFromLabel(selectedMonth) || selectedMonth;
        isMatch = txDate.startsWith(monthKey);
      }

      if (isMatch) {
        const val = evaluateExpression(tx.value);
        if (val <= 0) return;

        const raw = String(tx.category || '').trim();
        const en = cleanCategoryName(tx.category, 'en');
        const bn = cleanCategoryName(tx.category, 'bn');

        const keys = new Set<string>();
        if (raw) {
          keys.add(raw);
          keys.add(raw.toLowerCase());
          keys.add(raw.toLowerCase().replace(/[^a-z0-9]/g, ''));
        }
        if (en) {
          keys.add(en);
          keys.add(en.toLowerCase());
          keys.add(en.toLowerCase().replace(/[^a-z0-9]/g, ''));
        }
        if (bn) {
          keys.add(bn);
          keys.add(bn.toLowerCase());
        }

        keys.forEach(k => {
          spendingMap[k] = (spendingMap[k] || 0) + val;
        });
      }
    });

    return spendingMap;
  }, [transactions, selectedMonth, monthMappings]);

  // Robust getter for category spending
  const getSpendVal = useCallback((cat: string, spendingMap: Record<string, number> = categorySpending) => {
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

    for (const key of candidates) {
      if (key && spendingMap[key] !== undefined && Number(spendingMap[key]) > 0) {
        return Number(spendingMap[key]);
      }
    }
    return 0;
  }, [categorySpending]);

  // Reload category budgets & selected list when selectedMonth or currentTab changes
  useEffect(() => {
    let loadedBudgets: Record<string, number> = {};
    try {
      const savedBudgets = localStorage.getItem(`app_category_budgets_${currentTab}_${selectedMonth}`);
      if (savedBudgets) {
        loadedBudgets = JSON.parse(savedBudgets);
        setCategoryBudgets(loadedBudgets);
      } else {
        setCategoryBudgets({});
      }
    } catch {
      setCategoryBudgets({});
    }

    const allNames = validExpenseCategories.map(c => c.cleanName);
    try {
      const savedSelected = localStorage.getItem(`app_selected_budget_cats_${currentTab}_${selectedMonth}`);
      if (savedSelected) {
        const parsed = JSON.parse(savedSelected);
        if (Array.isArray(parsed)) {
          setSelectedCategoryNames(parsed);
          return;
        }
      }
    } catch {}
    setSelectedCategoryNames(allNames);
  }, [currentTab, selectedMonth, validExpenseCategories]);

  // Robust getter for category budget
  const getBudgetVal = useCallback((cat: string, budgetsMap: Record<string, number> = categoryBudgets) => {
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

    for (const key of candidates) {
      if (key && budgetsMap[key] !== undefined && Number(budgetsMap[key]) > 0) {
        return Number(budgetsMap[key]);
      }
    }
    return 0;
  }, [categoryBudgets]);

  // Derive visible categories: ALL valid expense categories from mapped expenseCategories (validExpenseCategories)
  const visibleCategories = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();

    validExpenseCategories.forEach(c => {
      const canonicalName = c.cleanName;
      const lower = canonicalName.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      list.push(canonicalName);
    });

    return list;
  }, [validExpenseCategories]);

  // Total budget & spending derived directly from visible categories
  const totalBudget = useMemo(() => {
    return visibleCategories.reduce((sum, cName) => sum + getBudgetVal(cName), 0);
  }, [visibleCategories, categoryBudgets]);

  const totalSpent = useMemo(() => {
    return visibleCategories.reduce((sum, cName) => sum + getSpendVal(cName), 0);
  }, [visibleCategories, categorySpending]);

  const remainingBudget = totalBudget - totalSpent;

  // Sort visible categories DESC by (spend + budget)
  const sortedSelectedCategories = useMemo(() => {
    return [...visibleCategories].sort((a, b) => {
      const bSpend = getSpendVal(b);
      const bBudget = getBudgetVal(b);
      const bTotal = bSpend + bBudget;

      const aSpend = getSpendVal(a);
      const aBudget = getBudgetVal(a);
      const aTotal = aSpend + aBudget;

      // Descending order: highest (spend + budget) at top
      if (bTotal !== aTotal) {
        return bTotal - aTotal;
      }
      if (bSpend !== aSpend) {
        return bSpend - aSpend;
      }
      if (bBudget !== aBudget) {
        return bBudget - aBudget;
      }
      return cleanCategoryName(a, 'en').localeCompare(cleanCategoryName(b, 'en'));
    });
  }, [visibleCategories, categoryBudgets, categorySpending]);

  // Auto-save budget handler - writes selected categories to Google Sheet sorted DESC
  const handlePerformSave = (
    newCatBudgets?: Record<string, number>,
    newSelectedCats?: string[],
    removedCats?: string[]
  ) => {
    const catsToUse = { ...(newCatBudgets || categoryBudgets) };

    if (removedCats && removedCats.length > 0) {
      removedCats.forEach(r => {
        catsToUse[r] = 0;
        const clean = cleanCategoryName(r, 'en') || r;
        catsToUse[clean] = 0;
      });
    }

    // Collect all candidate categories:
    const catSet = new Set<string>();

    Object.keys(catsToUse).forEach(k => {
      if (Number(catsToUse[k]) > 0) {
        const clean = cleanCategoryName(k, 'en') || k;
        catSet.add(clean);
      }
    });

    const explicitList = newSelectedCats !== undefined ? newSelectedCats : selectedCategoryNames;
    explicitList.forEach(c => {
      const clean = cleanCategoryName(c, 'en') || c;
      if (!removedCats || !removedCats.includes(clean)) {
        catSet.add(clean);
      }
    });

    visibleCategories.forEach(c => {
      const clean = cleanCategoryName(c, 'en') || c;
      if (!removedCats || !removedCats.includes(clean)) {
        catSet.add(clean);
      }
    });

    const validLowerSet = new Set(validExpenseCategories.map(c => c.cleanName.toLowerCase()));

    const activeList = Array.from(catSet).filter(c => {
      const clean = (cleanCategoryName(c, 'en') || c).toLowerCase();
      if (!validLowerSet.has(clean) && !validLowerSet.has(c.toLowerCase())) return false;
      if (removedCats && removedCats.includes(c)) return false;
      return getBudgetVal(c, catsToUse) > 0 || getSpendVal(c) > 0 || explicitList.includes(c);
    });

    // Keep rows in exact descending order of (spend + budget)
    const sortedList = [...activeList].sort((a, b) => {
      const bS = getSpendVal(b);
      const bB = getBudgetVal(b, catsToUse);
      const aS = getSpendVal(a);
      const aB = getBudgetVal(a, catsToUse);
      return (bS + bB) - (aS + aB);
    });

    const catSum = sortedList.reduce((sum, cName) => sum + getBudgetVal(cName, catsToUse), 0);

    const categoryRows: CategoryBudgetRow[] = sortedList.map(cName => {
      const cleanPlainName = cleanCategoryName(cName, 'en') || cName;
      const b = getBudgetVal(cName, catsToUse);
      const s = getSpendVal(cName);
      const r = b - s;
      return {
        category: cleanPlainName,
        budget: b,
        spend: s,
        remain: r
      };
    });

    // Explicitly add any removed categories with budget: 0 to categoryRows so the sheet clears the row
    if (removedCats && removedCats.length > 0) {
      removedCats.forEach(r => {
        const cleanPlainName = cleanCategoryName(r, 'en') || r;
        categoryRows.push({
          category: cleanPlainName,
          budget: 0,
          spend: getSpendVal(cleanPlainName),
          remain: 0 - getSpendVal(cleanPlainName)
        });
      });
    }

    pendingSaveBudgetsRef.current = null;
    setSaveStatus('saving');
    if (onSaveBudget) {
      onSaveBudget(selectedMonth, catSum, catsToUse, categoryRows, removedCats);
    }
    if (statusTimer1Ref.current) clearTimeout(statusTimer1Ref.current);
    if (statusTimer2Ref.current) clearTimeout(statusTimer2Ref.current);
    statusTimer1Ref.current = setTimeout(() => {
      setSaveStatus('saved');
      statusTimer2Ref.current = setTimeout(() => setSaveStatus('idle'), 2500);
    }, 400);
  };
  latestPerformSaveRef.current = handlePerformSave;

  const handleBudgetChange = (category: string, value: string) => {
    const num = parseFloat(value) || 0;
    const cleanPlainName = cleanCategoryName(category, 'en') || category;
    const updated = { ...latestBudgetsRef.current, [cleanPlainName]: num };
    latestBudgetsRef.current = updated;
    setCategoryBudgets(updated);
    try {
      localStorage.setItem(`app_category_budgets_${currentTab}_${selectedMonth}`, JSON.stringify(updated));
    } catch {}

    // Auto store to sheet with 600ms debounce
    pendingSaveBudgetsRef.current = updated;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      pendingSaveBudgetsRef.current = null;
      handlePerformSave(updated);
    }, 600);
  };

  // Toggle category inclusion in active budget list
  const handleToggleCategory = (cleanName: string) => {
    const exists = selectedCategoryNames.includes(cleanName);
    const next = exists
      ? selectedCategoryNames.filter(c => c !== cleanName)
      : [...selectedCategoryNames, cleanName];
    setSelectedCategoryNames(next);
    try {
      localStorage.setItem(`app_selected_budget_cats_${currentTab}_${selectedMonth}`, JSON.stringify(next));
    } catch {}
    handlePerformSave(categoryBudgets, next, exists ? [cleanName] : []);
  };

  // Select all expense categories
  const handleSelectAll = () => {
    const allNames = validExpenseCategories.map(c => c.cleanName);
    setSelectedCategoryNames(allNames);
    try {
      localStorage.setItem(`app_selected_budget_cats_${currentTab}_${selectedMonth}`, JSON.stringify(allNames));
    } catch {}
    handlePerformSave(categoryBudgets, allNames);
  };

  // Deselect / Clear all categories
  const handleDeselectAll = () => {
    setSelectedCategoryNames([]);
    try {
      localStorage.setItem(`app_selected_budget_cats_${currentTab}_${selectedMonth}`, JSON.stringify([]));
    } catch {}
    handlePerformSave(categoryBudgets, [], selectedCategoryNames);
  };

  // Remove category from active budget list (sets budget to 0 for this month without deleting master category from Google Sheet)
  const handleRemoveCategory = (cleanName: string) => {
    const next = selectedCategoryNames.filter(c => c !== cleanName);
    setSelectedCategoryNames(next);
    const updatedBudgets = { ...categoryBudgets, [cleanName]: 0 };
    setCategoryBudgets(updatedBudgets);
    try {
      localStorage.setItem(`app_category_budgets_${currentTab}_${selectedMonth}`, JSON.stringify(updatedBudgets));
      localStorage.setItem(`app_selected_budget_cats_${currentTab}_${selectedMonth}`, JSON.stringify(next));
    } catch {}
    handlePerformSave(updatedBudgets, next, [cleanName]);
  };

  // Filtered categories for the selection modal
  const filteredModalCategories = useMemo(() => {
    const query = modalSearch.toLowerCase().trim();
    if (!query) return validExpenseCategories;
    return validExpenseCategories.filter(cat => {
      const enMatch = cat.cleanName.toLowerCase().includes(query);
      const rawMatch = cat.rawName.toLowerCase().includes(query);
      const bnMatch = cleanCategoryName(cat.cleanName, 'bn').toLowerCase().includes(query);
      return enMatch || rawMatch || bnMatch;
    });
  }, [validExpenseCategories, modalSearch]);

  // Month shift helper (clamped to arrived months up to today)
  const handleShiftMonth = (delta: number) => {
    const todayStr = getTodayIsoDate();
    const currentMonthKey = todayStr.slice(0, 7);
    const arrivedMappings = monthMappings.filter(m => isMonthMappingArrived(m, todayStr));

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

  // Month dropdown options (only months whose date has arrived)
  const monthOptions = useMemo(() => {
    const opts: { val: string; label: string }[] = [];
    const mappedMonthKeys = new Set<string>();
    const todayStr = getTodayIsoDate();

    monthMappings.forEach(m => {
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
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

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
    return opts;
  }, [lang, monthMappings]);

  const allSelected = validExpenseCategories.length > 0 && selectedCategoryNames.length === validExpenseCategories.length;

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4 sm:space-y-5 animate-fadeIn pb-16 px-1 sm:px-3">
      {/* MONTH SELECTOR BAR */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-white/[0.09] shadow-lg shadow-black/25 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => handleShiftMonth(-1)}
          className="p-2 sm:p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 cursor-pointer active:scale-95 transition-all border border-white/10 shrink-0"
          title={t('Previous Month', 'পূর্ববর্তী মাস')}
        >
          <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <div className="flex-1 flex flex-col items-center justify-center min-w-0">
          <div className="flex items-center gap-2 max-w-full">
            <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-white shrink-0" />
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="bg-black/30 border border-white/10 rounded-xl px-2.5 py-1 text-xs sm:text-sm font-bold text-zinc-100 tracking-wide focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer truncate max-w-full"
            >
              {monthOptions.map(m => (
                <option key={m.val} value={m.val}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          {currentMapping && (
            <span className="text-[10px] sm:text-xs text-zinc-400 font-mono truncate mt-0.5">
              {currentMapping.startDate} ~ {currentMapping.endDate}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleShiftMonth(1)}
          className="p-2 sm:p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 cursor-pointer active:scale-95 transition-all border border-white/10 shrink-0"
          title={t('Next Month', 'পরবর্তী মাস')}
        >
          <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </div>

      {/* BUDGET OVERVIEW SUMMARY (Borderless directly on background) */}
      <div className="grid grid-cols-3 gap-2 py-1">
        <div className="py-1.5 px-1 flex flex-col items-center justify-center text-center min-w-0">
          <span className="text-[9.5px] sm:text-[11px] text-zinc-400 font-bold uppercase tracking-tight block mb-0.5 truncate w-full">
            {t('Total Budget', 'মোট বাজেট')}
          </span>
          <span className="text-sm sm:text-lg font-black text-zinc-100 tabular-nums truncate w-full">
            {formatNumberLocale(totalBudget, lang)}
          </span>
        </div>

        <div className="py-1.5 px-1 flex flex-col items-center justify-center text-center min-w-0">
          <span className="text-[9.5px] sm:text-[11px] text-zinc-400 font-bold uppercase tracking-tight block mb-0.5 truncate w-full">
            {t('Total Spent', 'মোট খরচ')}
          </span>
          <span className="text-sm sm:text-lg font-black text-[#FF6B4A] tabular-nums truncate w-full">
            {formatNumberLocale(totalSpent, lang)}
          </span>
        </div>

        <div className="py-1.5 px-1 flex flex-col items-center justify-center text-center min-w-0">
          <span className="text-[9.5px] sm:text-[11px] text-zinc-400 font-bold uppercase tracking-tight block mb-0.5 truncate w-full">
            {t('Remaining', 'অবশিষ্ট')}
          </span>
          <span className={`text-sm sm:text-lg font-black tabular-nums truncate w-full ${remainingBudget >= 0 ? 'text-emerald-400' : 'text-[#FF6B4A]'}`}>
            {remainingBudget >= 0 ? '+' : ''}{formatNumberLocale(remainingBudget, lang)}
          </span>
        </div>
      </div>

      {/* CATEGORY-WISE BUDGET TABLE (100% Mobile Fit matching Upcoming 3 Month) */}
      <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-2xl border border-white/[0.09] shadow-lg shadow-black/25 overflow-hidden">
        <div className="px-2.5 sm:px-3.5 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Sliders className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
            <h3 className="text-[11px] sm:text-sm font-black text-zinc-100 truncate">
              {t('Category Budget', 'ক্যাটাগরি বাজেট')}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {saveStatus === 'saving' && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/25 text-amber-300 text-[10px] font-semibold">
                <div className="w-2 h-2 border-2 border-amber-300/30 border-t-amber-300 rounded-full animate-spin" />
                <span>{t('Saving...', 'সেভ হচ্ছে...')}</span>
              </div>
            )}
            {saveStatus === 'saved' && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 border border-white/20 text-white text-[10px] font-semibold animate-fadeIn">
                <CheckCircle2 className="w-3 h-3 text-white" />
                <span>{t('Saved ✓', 'সেভ ✓')}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-lg text-[10px] sm:text-xs font-bold flex items-center gap-1 cursor-pointer transition-all active:scale-95"
            >
              <Plus className="w-3 h-3 text-white" />
              <span>{t('Category', 'ক্যাটাগরি')}</span>
            </button>
          </div>
        </div>

        {sortedSelectedCategories.length === 0 ? (
          <div className="text-center py-8 px-4 space-y-3">
            <p className="text-xs text-zinc-400 font-medium">
              {t('No expense categories found for this month.', 'এই মাসের কোনো খরচের ক্যাটাগরি পাওয়া যায়নি।')}
            </p>
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="px-4 py-2 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('Select Category', 'ক্যাটাগরি বাছুন')}</span>
            </button>
          </div>
        ) : (
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="bg-white/[0.04] text-zinc-400 border-b border-white/[0.08]">
                <th
                  scope="col"
                  className="w-[28%] py-1.5 px-1.5 sm:px-3 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider border-r border-white/[0.08]"
                >
                  {t('Category', 'ক্যাটাগরি')}
                </th>
                <th
                  scope="col"
                  className="w-[21%] py-1.5 px-1 sm:px-2 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider text-right"
                >
                  {t('Budget', 'বাজেট')}
                </th>
                <th
                  scope="col"
                  className="w-[18%] py-1.5 px-1 sm:px-2 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider text-right"
                >
                  {t('Spend', 'খরচ')}
                </th>
                <th
                  scope="col"
                  className="w-[20%] py-1.5 px-1 sm:px-2 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider text-right"
                >
                  {t('Remain', 'অবশিষ্ট')}
                </th>
                <th
                  scope="col"
                  className="w-[13%] py-1.5 px-1 sm:px-3 text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider text-right"
                >
                  %
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] text-[10px] sm:text-xs text-zinc-100">
              {sortedSelectedCategories.map(catClean => {
                const budgetVal = getBudgetVal(catClean);
                const spentVal = getSpendVal(catClean);
                const remainVal = budgetVal - spentVal;
                const pct = budgetVal > 0 ? Math.min(999, (spentVal / budgetVal) * 100) : 0;
                const isOver = budgetVal > 0 && spentVal > budgetVal;

                return (
                  <tr key={catClean} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-1.5 px-1.5 sm:px-3 border-r border-white/[0.08]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CategoryIcon category={catClean} size="xs" className="hidden sm:block text-zinc-400 shrink-0" />
                        <span className="font-semibold text-zinc-100 text-[10px] sm:text-xs leading-tight break-words">
                          {cleanCategoryName(catClean, lang)}
                        </span>
                      </div>
                    </td>

                    <td className="py-1 px-0.5 sm:px-2 text-right">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={budgetVal || ''}
                        onChange={e => {
                          const cleanVal = e.target.value.replace(/[^0-9.]/g, '');
                          handleBudgetChange(catClean, cleanVal);
                        }}
                        onBlur={() => {
                          if (debounceTimerRef.current) {
                            clearTimeout(debounceTimerRef.current);
                            debounceTimerRef.current = null;
                          }
                          pendingSaveBudgetsRef.current = null;
                          handlePerformSave(latestBudgetsRef.current);
                        }}
                        placeholder="0"
                        className="w-full h-6 sm:h-7 bg-black/30 border border-white/10 rounded-md px-1 sm:px-1.5 text-right text-[10px] sm:text-xs font-bold text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40 tabular-nums"
                      />
                    </td>

                    <td className="py-1.5 px-1 sm:px-2 text-right font-extrabold text-[#FF6B4A] tabular-nums truncate">
                      {formatNumberLocale(spentVal, lang)}
                    </td>

                    <td
                      className={`py-1.5 px-1 sm:px-2 text-right font-extrabold tabular-nums truncate ${
                        budgetVal === 0
                          ? 'text-zinc-500'
                          : remainVal >= 0
                          ? 'text-emerald-400'
                          : 'text-[#FF6B4A]'
                      }`}
                    >
                      {budgetVal > 0 ? (
                        <>
                          {remainVal >= 0 ? '+' : ''}
                          {formatNumberLocale(remainVal, lang)}
                        </>
                      ) : (
                        '-'
                      )}
                    </td>

                    <td
                      className={`py-1.5 px-1 sm:px-3 text-right font-extrabold tabular-nums ${
                        isOver
                          ? 'text-rose-400'
                          : budgetVal > 0
                          ? 'text-zinc-300'
                          : 'text-zinc-500'
                      }`}
                    >
                      {budgetVal > 0 ? `${pct.toFixed(0)}%` : '--%'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-white/[0.04] border-t-2 border-white/10 text-[10px] sm:text-xs font-black">
                <td className="py-2 px-1.5 sm:px-3 border-r border-white/[0.08] text-zinc-100 leading-tight">
                  {t('Total', 'মোট')}
                </td>
                <td className="py-2 px-1 sm:px-2 text-right text-zinc-100 tabular-nums">
                  {formatNumberLocale(totalBudget, lang)}
                </td>
                <td className="py-2 px-1 sm:px-2 text-right text-[#FF6B4A] tabular-nums">
                  {formatNumberLocale(totalSpent, lang)}
                </td>
                <td className={`py-2 px-1 sm:px-2 text-right tabular-nums ${remainingBudget >= 0 ? 'text-emerald-400' : 'text-[#FF6B4A]'}`}>
                  {totalBudget > 0 ? (
                    <>
                      {remainingBudget >= 0 ? '+' : ''}
                      {formatNumberLocale(remainingBudget, lang)}
                    </>
                  ) : (
                    '-'
                  )}
                </td>
                <td className={`py-2 px-1 sm:px-3 text-right tabular-nums ${totalBudget > 0 && totalSpent > totalBudget ? 'text-rose-400' : 'text-zinc-300'}`}>
                  {totalBudget > 0 ? `${Math.min(999, (totalSpent / totalBudget) * 100).toFixed(0)}%` : '--%'}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* CATEGORY SELECTION MODAL - ONLY EXPENSE CATEGORIES & SELECT ALL OPTION */}
      <AnimatePresence>
      {isCategoryModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={() => setIsCategoryModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={e => e.stopPropagation()}
            className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-md rounded-2xl shadow-2xl shadow-black/60 border border-white/10 flex flex-col max-h-[85vh] overflow-hidden"
          >
            {/* MODAL HEADER */}
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-white/[0.04]">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-white" />
                  <span>{t('Select Expense Categories', 'খরচের ক্যাটাগরি নির্বাচন করুন')}</span>
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {t(
                    'Pick which expense categories to include in this month’s budget',
                    'এই মাসের বাজেটে কোন কোন খরচের ক্যাটাগরি রাখবেন তা নির্বাচন করুন'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* SEARCH & SELECT ALL / CLEAR ALL ACTION BAR */}
            <div className="p-3 border-b border-white/[0.08] space-y-2.5 bg-white/[0.02]">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={modalSearch}
                  onChange={e => setModalSearch(e.target.value)}
                  placeholder={t('Search expense category...', 'খরচের ক্যাটাগরি খুঁজুন...')}
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-black/30 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40"
                />
              </div>

              {/* SELECT ALL / DESELECT ALL BUTTONS */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className={`flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      allSelected
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>{t('Select All', 'সবগুলো সিলেক্ট করুন')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDeselectAll}
                    className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 cursor-pointer transition-all"
                  >
                    <Square className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{t('Clear All', 'সব মুছুন')}</span>
                  </button>
                </div>

                <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                  {selectedCategoryNames.length}/{validExpenseCategories.length} {t('selected', 'নির্বাচিত')}
                </span>
              </div>
            </div>

            {/* CATEGORIES LIST - PURE PLAIN TEXT (NO ICONS IN FRONT) */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1 divide-y divide-white/[0.06]">
              {filteredModalCategories.length === 0 ? (
                <div className="py-8 text-center text-zinc-500 text-xs">
                  {t('No expense categories found', 'কোনো খরচের ক্যাটাগরি পাওয়া যায়নি')}
                </div>
              ) : (
                filteredModalCategories.map(cat => {
                  const isSelected = selectedCategoryNames.includes(cat.cleanName);

                  return (
                    <div
                      key={cat.cleanName}
                      onClick={() => handleToggleCategory(cat.cleanName)}
                      className={`pt-1.5 first:pt-0 pb-1.5 flex items-center justify-between gap-3 px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-white/10 font-medium'
                          : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Checkbox indicator */}
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-all ${
                            isSelected
                              ? 'bg-white border-white text-zinc-950 shadow-sm'
                              : 'bg-white/[0.05] border-white/20'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>

                        {/* PURE PLAIN TEXT CATEGORY NAME */}
                        <span className="text-xs text-zinc-100 font-semibold truncate block">
                          {cleanCategoryName(cat.cleanName, lang)}
                        </span>
                      </div>

                      <span className="text-[10px] text-white font-mono shrink-0">
                        {isSelected ? t('Active', 'যুক্ত') : ''}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* MODAL FOOTER */}
            <div className="p-3 border-t border-white/[0.08] bg-white/[0.04] flex items-center justify-between gap-3">
              <div className="text-[11px] text-zinc-400">
                <strong className="text-zinc-100">{selectedCategoryNames.length}</strong> {t('categories in budget', 'টি খরচের ক্যাটাগরি বাজেটে যুক্ত')}
              </div>

              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold cursor-pointer active:scale-95 transition-all shadow-sm"
              >
                {t('Done', 'সম্পন্ন')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
});
