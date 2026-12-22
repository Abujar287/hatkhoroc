import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBasket,
  Plus,
  Search,
  X,
  Trash2,
  Zap,
  Check,
  Calendar,
  PackagePlus,
  Edit3,
  ReceiptText,
  AlertTriangle
} from 'lucide-react';
import { BajarCatalogItem, BajarListItem } from '../types';
import { ModalPortal } from './Modals';
import {
  DEFAULT_BAJAR_CATALOG,
  DEFAULT_BAJAR_CATEGORIES,
  DEFAULT_BAJAR_UNITS
} from '../constants/bajarCatalog';
import {
  groupBajarItemsByDate,
  formatBajarListNote,
  resolveBajarExpenseCategory
} from '../utils/bajarUtils';
import {
  normalizeDate,
  formatNumberLocale,
  formatDateShortDemo
} from '../utils/dateUtils';

interface BajarListTabProps {
  items: BajarListItem[];
  onChangeItems: (nextItems: BajarListItem[], touchedDates?: string[]) => void;
  onPayBajarList: (payload: {
    date: string;
    category: string;
    amount: number;
    note: string;
    items: BajarListItem[];
  }) => void;
  expenseCategories: string[];
  currentTab: string;
  isReadOnly?: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const CATEGORY_BADGE_STYLES: Record<string, string> = {
  Grocery: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  Vegetables: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  Fish: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  Meat: 'bg-rose-500/15 text-rose-300 border-rose-500/25'
};

function getCategoryBadgeClass(cat: string): string {
  return CATEGORY_BADGE_STYLES[cat] || 'bg-white/10 text-zinc-200 border-white/15';
}

function formatQtyWithUnit(rawQty: string, unit: string): string {
  const trimmed = rawQty.trim();
  if (!trimmed) return unit ? `1 ${unit}` : '1';
  if (/[a-zA-Z\u0980-\u09FF]/.test(trimmed)) return trimmed;
  return unit ? `${trimmed} ${unit}` : trimmed;
}

interface DraftSelectionEntry {
  product: string;
  category: string;
  unit: string;
  qty: string;
}

export const BajarListTab: React.FC<BajarListTabProps> = React.memo(({
  items,
  onChangeItems,
  onPayBajarList,
  expenseCategories,
  currentTab,
  isReadOnly = false,
  lang,
  t,
  showToast
}) => {
  const [listSearch, setListSearch] = useState('');
  const [editingMemoDate, setEditingMemoDate] = useState<string | null>(null);
  const [editDateDraft, setEditDateDraft] = useState<string>('');
  const [editQtyDrafts, setEditQtyDrafts] = useState<Record<string, string>>({});
  const [editAmountDrafts, setEditAmountDrafts] = useState<Record<string, string>>({});

  // Custom catalog products persisted per user tab
  const customCatalogKey = `app_bajar_custom_catalog_${currentTab}`;
  const [customCatalog, setCustomCatalog] = useState<BajarCatalogItem[]>(() => {
    try {
      const raw = localStorage.getItem(customCatalogKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(customCatalogKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setCustomCatalog(parsed);
          return;
        }
      }
    } catch {}
    setCustomCatalog([]);
  }, [customCatalogKey]);

  const persistCustomCatalog = (next: BajarCatalogItem[]) => {
    setCustomCatalog(next);
    try {
      localStorage.setItem(customCatalogKey, JSON.stringify(next));
    } catch {}
  };

  const fullCatalog = useMemo(() => {
    return [...DEFAULT_BAJAR_CATALOG, ...customCatalog];
  }, [customCatalog]);

  const allCatalogCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_BAJAR_CATEGORIES);
    customCatalog.forEach(c => {
      if (c.category?.trim()) set.add(c.category.trim());
    });
    return Array.from(set);
  }, [customCatalog]);

  // Clean Product Checklist Modal ("just list show korbe ami select kore debo r pasey qty ok ache")
  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [builderDate, setBuilderDate] = useState(() => normalizeDate(new Date()));
  const [builderSearch, setBuilderSearch] = useState('');
  const [builderCategory, setBuilderCategory] = useState<string>('All');
  const [draftSelections, setDraftSelections] = useState<Record<string, DraftSelectionEntry>>({});

  // Custom product modal
  const [showCustomProductModal, setShowCustomProductModal] = useState(false);
  const [newProdCategory, setNewProdCategory] = useState<string>('Grocery');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdUnit, setNewProdUnit] = useState<string>('kg');

  // Pay Now modal
  const [payModalDate, setPayModalDate] = useState<string | null>(null);
  const [payCategory, setPayCategory] = useState(() => resolveBajarExpenseCategory(expenseCategories));
  const [payAmount, setPayAmount] = useState('');
  const [payDateInput, setPayDateInput] = useState('');
  const [payNote, setPayNote] = useState('');

  // Confirm Remove modal (supports removing entire date memo OR single item)
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'list'; date: string }
    | { type: 'item'; item: BajarListItem }
    | null
  >(null);

  // Inline amount drafts for smooth typing outside edit mode
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const pendingItemsRef = useRef<BajarListItem[] | null>(null);
  const pendingDatesRef = useRef<Set<string>>(new Set());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeItemsRef = useRef(onChangeItems);
  onChangeItemsRef.current = onChangeItems;

  const flushInlineEdits = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (pendingItemsRef.current) {
      const next = pendingItemsRef.current;
      const dates = Array.from(pendingDatesRef.current);
      pendingItemsRef.current = null;
      pendingDatesRef.current.clear();
      onChangeItemsRef.current(next, dates);
    }
  };

  useEffect(() => {
    return () => {
      flushInlineEdits();
    };
  }, []);

  const allGroups = useMemo(() => groupBajarItemsByDate(items), [items]);

  const filteredGroups = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups.filter(g => {
      const shortDate = formatDateShortDemo(g.date, 'en').toLowerCase();
      if (g.date.toLowerCase().includes(q) || shortDate.includes(q)) return true;
      return g.items.some(it =>
        it.product.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        it.quantity.toLowerCase().includes(q)
      );
    });
  }, [allGroups, listSearch]);

  // Builder Modal helpers
  const openBuilderForDate = (targetDate?: string) => {
    if (isReadOnly) return;
    const d = normalizeDate(targetDate || new Date()) || normalizeDate(new Date());
    setBuilderDate(d);
    setBuilderSearch('');
    setBuilderCategory('All');
    setDraftSelections({});
    setShowBuilderModal(true);
  };

  const toggleDraftProduct = (item: BajarCatalogItem) => {
    setDraftSelections(prev => {
      if (prev[item.id]) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      return {
        ...prev,
        [item.id]: {
          product: item.product,
          category: item.category,
          unit: item.unit,
          qty: '1'
        }
      };
    });
  };

  const updateDraftQty = (item: BajarCatalogItem, value: string) => {
    setDraftSelections(prev => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          product: item.product,
          category: item.category,
          unit: item.unit,
          qty: existing ? value : value
        }
      };
    });
  };

  const draftSelectedList = useMemo(() => Object.values(draftSelections), [draftSelections]);

  const builderCatalogFiltered = useMemo(() => {
    const q = builderSearch.trim().toLowerCase();
    return fullCatalog.filter(c => {
      const matchCat = builderCategory === 'All' || c.category === builderCategory;
      const matchQ = !q || c.product.toLowerCase().includes(q) || c.category.toLowerCase().includes(q) || c.unit.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [fullCatalog, builderCategory, builderSearch]);

  const handleSaveBuilderList = () => {
    if (!builderDate) {
      showToast(t('Please choose a date', 'তারিখ নির্বাচন করুন'), 'error');
      return;
    }
    const entries = Object.values(draftSelections);
    if (entries.length === 0) {
      showToast(t('Select at least one product', 'অন্তত একটি পণ্য নির্বাচন করুন'), 'error');
      return;
    }

    flushInlineEdits();
    const cleanDate = normalizeDate(builderDate) || builderDate;
    const newItems: BajarListItem[] = entries.map((e, idx) => ({
      id: `bajar_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      date: cleanDate,
      category: e.category,
      product: e.product,
      quantity: formatQtyWithUnit(e.qty, e.unit),
      amount: 0,
      bought: false
    }));

    const updated = [...items, ...newItems];
    onChangeItems(updated, [cleanDate]);
    setShowBuilderModal(false);
    showToast(
      t(
        `Added ${newItems.length} item(s) to ${formatDateShortDemo(cleanDate, 'en')} memo`,
        `${formatDateShortDemo(cleanDate, lang)} মেমোতে ${newItems.length}টি পণ্য যুক্ত হয়েছে`
      ),
      'success'
    );
  };

  // Inline edits inside Memo
  const scheduleSaveItems = (next: BajarListItem[], date: string) => {
    pendingItemsRef.current = next;
    pendingDatesRef.current.add(date);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      flushInlineEdits();
    }, 550);
  };

  const handleInlineAmountChange = (item: BajarListItem, rawVal: string) => {
    if (isReadOnly) return;
    const sanitized = rawVal.replace(/[^\d.]/g, '');
    setAmountDrafts(prev => ({ ...prev, [item.id]: sanitized }));
    const numeric = parseFloat(sanitized);
    const nextVal = !isNaN(numeric) && numeric >= 0 ? numeric : 0;
    const base = pendingItemsRef.current || items;
    const next = base.map(it => (it.id === item.id ? { ...it, amount: nextVal } : it));
    scheduleSaveItems(next, item.date);
  };

  const handleInlineAmountBlur = (item: BajarListItem) => {
    setAmountDrafts(prev => {
      const copy = { ...prev };
      delete copy[item.id];
      return copy;
    });
    flushInlineEdits();
  };

  const handleToggleBought = (item: BajarListItem) => {
    if (isReadOnly) return;
    flushInlineEdits();
    const base = pendingItemsRef.current || items;
    const next = base.map(it => (it.id === item.id ? { ...it, bought: !it.bought } : it));
    onChangeItems(next, [item.date]);
  };

  const startEditMemo = (group: { date: string; items: BajarListItem[] }) => {
    if (isReadOnly) return;
    flushInlineEdits();
    const qtyMap: Record<string, string> = {};
    const amtMap: Record<string, string> = {};
    group.items.forEach(it => {
      qtyMap[it.id] = it.quantity;
      amtMap[it.id] = it.amount > 0 ? String(it.amount) : '';
    });
    setEditingMemoDate(group.date);
    setEditDateDraft(group.date);
    setEditQtyDrafts(qtyMap);
    setEditAmountDrafts(amtMap);
  };

  const cancelEditMemo = () => {
    setEditingMemoDate(null);
    setEditDateDraft('');
    setEditQtyDrafts({});
    setEditAmountDrafts({});
  };

  const commitEditMemo = () => {
    if (!editingMemoDate || isReadOnly) return;
    flushInlineEdits();
    const oldDate = normalizeDate(editingMemoDate) || editingMemoDate;
    const targetDate = normalizeDate(editDateDraft || oldDate) || oldDate;

    const next = items.map(it => {
      if (normalizeDate(it.date) !== oldDate) return it;
      const nextQty = editQtyDrafts[it.id] !== undefined ? (editQtyDrafts[it.id].trim() || it.quantity) : it.quantity;
      let nextAmount = it.amount;
      if (editAmountDrafts[it.id] !== undefined) {
        const parsed = parseFloat(editAmountDrafts[it.id]);
        nextAmount = !isNaN(parsed) && parsed >= 0 ? parsed : 0;
      }
      return {
        ...it,
        date: targetDate,
        quantity: nextQty,
        amount: nextAmount
      };
    });

    const touched = oldDate === targetDate ? [oldDate] : [oldDate, targetDate];
    onChangeItems(next, touched);
    cancelEditMemo();
    showToast(
      t(
        `Updated ${formatDateShortDemo(targetDate, 'en')} memo`,
        `${formatDateShortDemo(targetDate, lang)} মেমো আপডেট হয়েছে`
      ),
      'success'
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || isReadOnly) return;
    flushInlineEdits();
    if (deleteTarget.type === 'list') {
      const target = deleteTarget.date;
      const next = items.filter(it => normalizeDate(it.date) !== normalizeDate(target));
      onChangeItems(next, [target]);
      if (editingMemoDate === target) cancelEditMemo();
      showToast(
        t(
          `Removed ${formatDateShortDemo(target, 'en')} Bajar List`,
          `${formatDateShortDemo(target, lang)} বাজার লিস্ট মুছে ফেলা হয়েছে`
        ),
        'info'
      );
    } else {
      const item = deleteTarget.item;
      const next = items.filter(it => it.id !== item.id);
      onChangeItems(next, [item.date]);
      if (
        editingMemoDate &&
        normalizeDate(editingMemoDate) === normalizeDate(item.date) &&
        !next.some(it => normalizeDate(it.date) === normalizeDate(editingMemoDate))
      ) {
        cancelEditMemo();
      }
      showToast(
        t(`Removed "${item.product}"`, `"${item.product}" মুছে ফেলা হয়েছে`),
        'info'
      );
    }
    setDeleteTarget(null);
  };

  // Custom product creation
  const openCustomProductModal = () => {
    if (isReadOnly) return;
    setNewProdCategory(builderCategory !== 'All' ? builderCategory : 'Grocery');
    setCustomCategoryName('');
    setNewProdName('');
    setNewProdUnit('kg');
    setShowCustomProductModal(true);
  };

  const handleSaveCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProdName.trim();
    if (!cleanName) {
      showToast(t('Enter product name', 'পণ্যের নাম লিখুন'), 'error');
      return;
    }
    const finalCat = (newProdCategory === '__custom__' ? customCategoryName.trim() : newProdCategory.trim()) || 'Grocery';
    const finalUnit = newProdUnit.trim() || 'pcs';

    const alreadyExists = fullCatalog.some(
      c => c.category.toLowerCase() === finalCat.toLowerCase() && c.product.toLowerCase() === cleanName.toLowerCase()
    );
    if (alreadyExists) {
      showToast(t('This product already exists in list', 'এই পণ্যটি ইতিমধ্যে তালিকায় আছে'), 'error');
      return;
    }

    const created: BajarCatalogItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      category: finalCat,
      product: cleanName,
      unit: finalUnit,
      isCustom: true
    };
    persistCustomCatalog([created, ...customCatalog]);

    if (showBuilderModal) {
      setDraftSelections(prev => ({
        ...prev,
        [created.id]: {
          product: created.product,
          category: created.category,
          unit: created.unit,
          qty: '1'
        }
      }));
    }

    setShowCustomProductModal(false);
    showToast(t(`Added "${cleanName}" to product list`, `"${cleanName}" পণ্য তালিকায় যোগ হয়েছে`), 'success');
  };

  // Pay Now Modal
  const payGroup = useMemo(
    () => (payModalDate ? allGroups.find(g => g.date === payModalDate) || null : null),
    [allGroups, payModalDate]
  );

  const openPayModal = (date: string) => {
    if (isReadOnly) return;
    flushInlineEdits();
    const grp = allGroups.find(g => g.date === date);
    if (!grp || grp.items.length === 0) return;

    const resolvedItems = grp.items.map(it => {
      const draft = amountDrafts[it.id];
      const val = draft !== undefined ? (parseFloat(draft) || 0) : (Number(it.amount) || 0);
      return { ...it, amount: val };
    });
    const liveTotal = resolvedItems.reduce((sum, it) => sum + it.amount, 0);

    setPayModalDate(date);
    setPayCategory(resolveBajarExpenseCategory(expenseCategories));
    setPayDateInput(date);
    setPayAmount(liveTotal > 0 ? String(liveTotal) : '');
    setPayNote(formatBajarListNote(date, resolvedItems, liveTotal > 0 ? liveTotal : undefined));
  };

  const handleConfirmPayNow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payGroup) return;
    const numericAmt = parseFloat(payAmount);
    if (isNaN(numericAmt) || numericAmt <= 0) {
      showToast(t('Please enter a valid total amount', 'সঠিক মোট টাকার পরিমাণ লিখুন'), 'error');
      return;
    }

    const resolvedItems = payGroup.items.map(it => ({
      ...it,
      amount: Number(it.amount) || 0
    }));

    const finalNote = payNote.trim() || formatBajarListNote(payGroup.date, resolvedItems, numericAmt);
    onPayBajarList({
      date: payDateInput || payGroup.date,
      category: payCategory || resolveBajarExpenseCategory(expenseCategories),
      amount: numericAmt,
      note: finalNote,
      items: resolvedItems
    });
    setPayModalDate(null);
  };

  return (
    <div className="w-full flex flex-col space-y-2 pb-24 p-1.5 sm:p-3">
      {/* Top Action Bar */}
      <div className="bg-[#1B1F26]/85 backdrop-blur-md px-2.5 py-1.5 rounded-xl border border-white/[0.09] flex flex-wrap items-center justify-between gap-1.5 shadow-md shadow-black/25">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
            <ReceiptText className="w-3.5 h-3.5 text-emerald-300" />
          </div>
          <div className="min-w-0 leading-tight">
            <h2 className="text-[11px] sm:text-xs font-black text-zinc-100 truncate">
              {t('Bajar Memo', 'বাজার মেমো')}
            </h2>
            <p className="text-[9px] text-zinc-400 font-medium truncate">
              {allGroups.length} {t('list(s)', 'টি লিস্ট')} · {items.length} {t('items', 'টি পণ্য')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isReadOnly && (
            <>
              <button
                type="button"
                onClick={openCustomProductModal}
                className="h-7 px-2 sm:px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-[10px] sm:text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <PackagePlus className="w-3 h-3 text-emerald-300" />
                <span>{t('New Item', 'নতুন পণ্য')}</span>
              </button>
              <button
                type="button"
                onClick={() => openBuilderForDate()}
                className="h-7 px-2.5 sm:px-3 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-[10px] sm:text-[11px] font-black flex items-center gap-1 transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3 stroke-[3]" />
                <span>{t('Add Bajar', 'বাজার লিস্ট করুন')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search Bar (only when lists exist) */}
      {allGroups.length > 0 && (
        <div className="relative">
          <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
          <input
            type="text"
            value={listSearch}
            onChange={e => setListSearch(e.target.value)}
            placeholder={t('Search memo date or product...', 'তারিখ বা পণ্য দিয়ে খুঁজুন...')}
            className="w-full h-7.5 pl-7 pr-7 py-1 text-[10.5px] sm:text-[11px] bg-[#1B1F26]/80 text-zinc-100 rounded-lg border border-white/10 focus:outline-none focus:border-white/35 placeholder:text-zinc-500 font-medium"
          />
          {listSearch && (
            <button
              type="button"
              onClick={() => setListSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* EMPTY STATE */}
      {filteredGroups.length === 0 ? (
        <div className="bg-[#1B1F26]/80 backdrop-blur-md rounded-xl border border-white/[0.09] p-5 text-center flex flex-col items-center justify-center shadow-lg shadow-black/25 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
            <ShoppingBasket className="w-4.5 h-4.5 text-emerald-300" />
          </div>
          <div className="space-y-0.5 max-w-xs">
            <p className="text-xs font-bold text-zinc-100">
              {listSearch
                ? t('No matching Bajar Memo found', 'কোনো বাজার মেমো পাওয়া যায়নি')
                : t('No Bajar Memo yet', 'এখনো কোনো বাজার মেমো তৈরি হয়নি')}
            </p>
            <p className="text-[10px] text-zinc-400 leading-snug">
              {t(
                'Select products with quantities to create a date-wise Bajar Memo. It automatically syncs to Upcoming Cost tasks.',
                'পণ্য ও পরিমাণ সিলেক্ট করে তারিখ অনুযায়ী বাজার মেমো তৈরি করুন। এটি অটোমেটিক আপকামিং কস্টে যোগ হয়ে যাবে।'
              )}
            </p>
          </div>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => openBuilderForDate()}
              className="px-3 py-1.5 bg-white hover:bg-zinc-200 text-zinc-950 font-black text-[11px] rounded-lg shadow-sm cursor-pointer active:scale-95 transition-transform flex items-center gap-1"
            >
              <Plus className="w-3 h-3 stroke-[3]" />
              <span>{t('Create Bajar Memo', 'বাজার মেমো তৈরি করুন')}</span>
            </button>
          )}
        </div>
      ) : (
        /* DATE-WISE MEMO CARDS */
        <div className="space-y-2.5">
          {filteredGroups.map(group => {
            const isEditMode = editingMemoDate === group.date;
            const boughtCount = group.items.filter(it => it.bought).length;
            const pendingCount = group.items.length - boughtCount;

            const getLiveAmount = (it: BajarListItem) => {
              if (isEditMode && editAmountDrafts[it.id] !== undefined) {
                return parseFloat(editAmountDrafts[it.id]) || 0;
              }
              const draft = amountDrafts[it.id];
              return draft !== undefined ? (parseFloat(draft) || 0) : (Number(it.amount) || 0);
            };

            const liveGroupTotal = group.items.reduce((sum, it) => sum + getLiveAmount(it), 0);
            const boughtAmount = group.items.reduce((sum, it) => (it.bought ? sum + getLiveAmount(it) : sum), 0);

            return (
              <motion.div
                key={group.date}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                className="relative bg-[#171A21] rounded-xl border border-white/[0.12] overflow-hidden shadow-lg shadow-black/35"
              >
                {/* Top Memo Accent Strip */}
                <div className="h-0.5 w-full bg-gradient-to-r from-emerald-400/70 via-amber-300/70 to-sky-400/70" />

                {/* MEMO HEADER: 1 Single Line -> Date | Action Buttons | Total Amount */}
                <div className="px-2 sm:px-2.5 py-1.5 bg-white/[0.03] border-b border-dashed border-white/[0.14]">
                  <div className="flex items-center justify-between gap-1 flex-nowrap">
                    {/* Date */}
                    <span className="text-[9.5px] sm:text-[10.5px] font-black text-white tracking-tight tabular-nums whitespace-nowrap shrink-0">
                      {formatDateShortDemo(isEditMode ? (editDateDraft || group.date) : group.date, 'en')}
                    </span>

                    {/* Action Buttons in 1 line */}
                    {!isReadOnly && (
                      isEditMode ? (
                        <div className="flex items-center gap-1 flex-nowrap shrink-0">
                          <button
                            type="button"
                            onClick={cancelEditMemo}
                            className="h-5 sm:h-6 px-2 rounded bg-white/[0.08] hover:bg-white/[0.16] text-zinc-200 border border-white/15 text-[8.5px] sm:text-[9.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                          >
                            <X className="w-2.5 h-2.5" />
                            <span>{t('Cancel', 'বাতিল')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={commitEditMemo}
                            className="h-5 sm:h-6 px-2 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 border border-emerald-400 text-[8.5px] sm:text-[9.5px] font-black inline-flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shadow-sm whitespace-nowrap"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                            <span>{t('Update', 'আপডেট')}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 flex-nowrap shrink-0">
                          <button
                            type="button"
                            onClick={() => openBuilderForDate(group.date)}
                            className="h-5 sm:h-6 px-1.5 rounded bg-white/[0.07] hover:bg-white/[0.14] text-zinc-100 border border-white/10 text-[8.5px] sm:text-[9.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            <span>{t('Add', 'Add')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditMemo(group)}
                            className="h-5 sm:h-6 px-1.5 rounded bg-white/[0.07] hover:bg-white/[0.14] text-zinc-100 border border-white/10 text-[8.5px] sm:text-[9.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                          >
                            <Edit3 className="w-2.5 h-2.5" />
                            <span>{t('Edit', 'Edit')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'list', date: group.date })}
                            className="h-5 sm:h-6 px-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 text-[8.5px] sm:text-[9.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                            <span>{t('Remove', 'Remove')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openPayModal(group.date)}
                            className="h-5 sm:h-6 px-1.5 sm:px-2 rounded bg-white hover:bg-zinc-200 text-zinc-950 text-[8.5px] sm:text-[9.5px] font-black inline-flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all shadow-sm whitespace-nowrap"
                          >
                            <Zap className="w-2.5 h-2.5" />
                            <span>Pay Now</span>
                          </button>
                        </div>
                      )
                    )}

                    {/* Total Amount at the end of 1st row */}
                    <span className="text-[10px] sm:text-xs font-black text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                      {formatNumberLocale(liveGroupTotal, lang)}
                    </span>
                  </div>

                  {isEditMode && !isReadOnly && (
                    <div className="mt-1.5 pt-1.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-bold text-zinc-400">
                        {t('Change Date:', 'তারিখ পরিবর্তন:')}
                      </span>
                      <div className="relative h-6 px-2 rounded border border-amber-400/40 bg-black/45 hover:bg-black/65 inline-flex items-center gap-1.5 cursor-pointer transition-colors overflow-hidden">
                        <Calendar className="w-3 h-3 text-amber-300 shrink-0 pointer-events-none" />
                        <span className="text-[10px] font-bold text-zinc-100 tabular-nums pointer-events-none select-none">
                          {formatDateShortDemo(editDateDraft || group.date, 'en')}
                        </span>
                        <input
                          type="date"
                          value={editDateDraft || group.date}
                          onChange={e => e.target.value && setEditDateDraft(normalizeDate(e.target.value) || e.target.value)}
                          onClick={e => {
                            e.stopPropagation();
                            try {
                              (e.currentTarget as HTMLInputElement).showPicker?.();
                            } catch {}
                          }}
                          className="full-area-date-input absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          aria-label={t('Change Date', 'তারিখ পরিবর্তন')}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* MEMO TABLE: Category | Products | Qty | Amount | Bought */}
                <div className="overflow-x-auto">
                  <table className="w-full table-fixed text-left border-collapse">
                    <thead>
                      <tr className="bg-white/[0.025] text-zinc-400 border-b border-white/[0.08]">
                        <th scope="col" className="py-1 px-1.5 sm:px-2 text-[8px] sm:text-[9px] font-black uppercase tracking-wider w-[20%]">
                          Category
                        </th>
                        <th scope="col" className="py-1 px-1 sm:px-2 text-[8px] sm:text-[9px] font-black uppercase tracking-wider w-[29%]">
                          Products
                        </th>
                        <th scope="col" className="py-1 px-1 sm:px-1.5 text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-center w-[17%]">
                          Qty
                        </th>
                        <th scope="col" className="py-1 px-1 sm:px-2 text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-right w-[20%]">
                          Amount
                        </th>
                        <th scope="col" className="py-1 px-1 sm:px-1.5 text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-center w-[14%]">
                          Bought
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-[9.5px] sm:text-[10.5px] text-zinc-100">
                      {group.items.map(item => {
                        const isBought = Boolean(item.bought);
                        const amtValue = isEditMode
                          ? (editAmountDrafts[item.id] ?? (item.amount > 0 ? String(item.amount) : ''))
                          : (amountDrafts[item.id] !== undefined
                            ? amountDrafts[item.id]
                            : (item.amount > 0 ? String(item.amount) : ''));
                        const qtyValue = isEditMode
                          ? (editQtyDrafts[item.id] ?? item.quantity)
                          : item.quantity;

                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors ${
                              isBought
                                ? 'bg-emerald-500/[0.05] hover:bg-emerald-500/[0.08]'
                                : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            {/* Category */}
                            <td className="py-1 px-1.5 sm:px-2 align-middle">
                              <span className={`inline-block text-[8px] sm:text-[9px] font-bold px-1 py-[1px] rounded border truncate max-w-full leading-tight ${getCategoryBadgeClass(item.category)}`}>
                                {item.category}
                              </span>
                            </td>

                            {/* Products */}
                            <td className="py-1 px-1 sm:px-2 align-middle">
                              <div className="flex items-center gap-1 min-w-0">
                                {isEditMode && !isReadOnly && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget({ type: 'item', item })}
                                    className="p-0.5 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer shrink-0"
                                    title={t('Remove item', 'পণ্য মুছুন')}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                                <span className={`font-medium leading-tight break-words ${
                                  isBought ? 'line-through text-zinc-400' : 'text-zinc-100'
                                }`}>
                                  {item.product}
                                </span>
                              </div>
                            </td>

                            {/* Qty */}
                            <td className="py-1 px-1 sm:px-1.5 text-center align-middle">
                              {isEditMode && !isReadOnly ? (
                                <input
                                  type="text"
                                  value={qtyValue}
                                  onChange={e => setEditQtyDrafts(prev => ({ ...prev, [item.id]: e.target.value }))}
                                  placeholder="1 kg"
                                  className="w-full h-5.5 px-1 text-center text-[9.5px] sm:text-[10px] font-semibold bg-black/40 text-zinc-100 rounded border border-amber-400/40 focus:outline-none tabular-nums"
                                />
                              ) : (
                                <span className={`text-[9.5px] sm:text-[10.5px] font-medium tabular-nums ${
                                  isBought ? 'text-zinc-500' : 'text-zinc-300'
                                }`}>
                                  {item.quantity}
                                </span>
                              )}
                            </td>

                            {/* Amount */}
                            <td className="py-1 px-1 sm:px-2 text-right align-middle">
                              {isReadOnly ? (
                                <span className="font-bold text-amber-300 tabular-nums">
                                  {item.amount > 0 ? item.amount.toLocaleString() : '0'}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={amtValue}
                                  onChange={e => {
                                    if (isEditMode) {
                                      const sanitized = e.target.value.replace(/[^\d.]/g, '');
                                      setEditAmountDrafts(prev => ({ ...prev, [item.id]: sanitized }));
                                    } else {
                                      handleInlineAmountChange(item, e.target.value);
                                    }
                                  }}
                                  onBlur={() => {
                                    if (!isEditMode) handleInlineAmountBlur(item);
                                  }}
                                  placeholder="0"
                                  className="w-full max-w-[64px] ml-auto block h-5.5 px-1 text-right text-[9.5px] sm:text-[10.5px] font-bold bg-black/35 text-amber-300 rounded border border-white/10 focus:outline-none focus:border-amber-400/60 placeholder:text-zinc-600 tabular-nums"
                                />
                              )}
                            </td>

                            {/* Bought Checkmark */}
                            <td className="py-1 px-1 sm:px-1.5 text-center align-middle">
                              <button
                                type="button"
                                disabled={isReadOnly}
                                onClick={() => handleToggleBought(item)}
                                aria-label={isBought ? 'Bought' : 'Mark as bought'}
                                className={`w-4.5 h-4.5 sm:w-5 sm:h-5 rounded border inline-flex items-center justify-center transition-all cursor-pointer active:scale-90 ${
                                  isBought
                                    ? 'bg-emerald-500 border-emerald-400 text-zinc-950 shadow-sm shadow-emerald-500/30'
                                    : 'bg-black/30 border-white/20 text-transparent hover:border-emerald-400/60'
                                }`}
                              >
                                <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Memo Receipt Footer: Total Items | Bought | Pending | Bought Amount */}
                <div className="px-2 sm:px-2.5 py-1.5 bg-white/[0.03] border-t border-dashed border-white/[0.14] grid grid-cols-4 gap-1 text-center">
                  <div className="min-w-0 leading-tight">
                    <span className="text-[8px] sm:text-[9px] font-bold text-zinc-400 uppercase block truncate">
                      {t('Total Items', 'মোট পণ্য')}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-black text-zinc-100 tabular-nums">
                      {formatNumberLocale(group.items.length, lang)}
                    </span>
                  </div>
                  <div className="min-w-0 leading-tight">
                    <span className="text-[8px] sm:text-[9px] font-bold text-zinc-400 uppercase block truncate">
                      {t('Bought', 'কেনা')}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-black text-emerald-400 tabular-nums">
                      {formatNumberLocale(boughtCount, lang)}
                    </span>
                  </div>
                  <div className="min-w-0 leading-tight">
                    <span className="text-[8px] sm:text-[9px] font-bold text-zinc-400 uppercase block truncate">
                      {t('Pending', 'বাকি')}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-black text-rose-400 tabular-nums">
                      {formatNumberLocale(pendingCount, lang)}
                    </span>
                  </div>
                  <div className="min-w-0 leading-tight">
                    <span className="text-[8px] sm:text-[9px] font-bold text-zinc-400 uppercase block truncate">
                      {t('Bought Amt', 'কেনা খরচ')}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-black text-amber-300 tabular-nums">
                      {formatNumberLocale(boughtAmount, lang)}
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* SIMPLE PRODUCT LIST & QTY SELECTOR MODAL */}
      <AnimatePresence>
        {showBuilderModal && (
          <ModalPortal>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setShowBuilderModal(false)}
              className="fixed inset-0 z-[999999] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                onClick={e => e.stopPropagation()}
                className="bg-[#1B1F26]/98 backdrop-blur-xl text-zinc-100 border border-white/10 rounded-xl shadow-2xl shadow-black/70 w-full max-w-md max-h-[86vh] flex flex-col overflow-hidden"
              >
                {/* Header */}
                <div className="px-3 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ShoppingBasket className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <h2 className="text-xs font-black text-zinc-100 truncate">
                      {t('Select Bajar Items', 'বাজারের পণ্য সিলেক্ট করুন')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBuilderModal(false)}
                    className="w-6 h-6 rounded-full bg-white/[0.06] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.12] flex items-center justify-center cursor-pointer border border-white/10 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Date + Search + Category Tabs */}
                <div className="p-2 border-b border-white/[0.08] space-y-1.5 shrink-0">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="relative flex items-center justify-between h-7.5 px-2 bg-black/35 hover:bg-black/50 rounded-lg border border-white/10 overflow-hidden cursor-pointer transition-colors">
                      <span className="text-[10px] font-bold text-zinc-400 flex items-center gap-1 pointer-events-none">
                        <Calendar className="w-3 h-3 text-emerald-300" />
                        {t('Date', 'তারিখ')}
                      </span>
                      <span className="text-[10.5px] font-black text-zinc-100 tabular-nums pointer-events-none">
                        {formatDateShortDemo(builderDate, 'en')}
                      </span>
                      <input
                        type="date"
                        value={builderDate}
                        onChange={e => e.target.value && setBuilderDate(e.target.value)}
                        onClick={e => {
                          e.stopPropagation();
                          try {
                            (e.currentTarget as HTMLInputElement).showPicker?.();
                          } catch {}
                        }}
                        className="full-area-date-input absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                    </div>

                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
                      <input
                        type="text"
                        value={builderSearch}
                        onChange={e => setBuilderSearch(e.target.value)}
                        placeholder={t('Search product...', 'পণ্য খুঁজুন...')}
                        className="w-full h-7.5 pl-6.5 pr-6 text-[10.5px] bg-black/35 text-zinc-100 rounded-lg border border-white/10 focus:outline-none focus:border-white/35 placeholder:text-zinc-500"
                      />
                      {builderSearch && (
                        <button
                          type="button"
                          onClick={() => setBuilderSearch('')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {['All', ...allCatalogCategories].map(cat => {
                        const active = builderCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setBuilderCategory(cat)}
                            className={`px-2 py-0.5 rounded text-[9.5px] font-bold whitespace-nowrap cursor-pointer border shrink-0 transition-colors ${
                              active
                                ? 'bg-white text-zinc-950 border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/10 hover:bg-white/[0.1]'
                            }`}
                          >
                            {cat === 'All' ? t('All', 'সব') : cat}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={openCustomProductModal}
                      className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[9.5px] font-bold whitespace-nowrap flex items-center gap-0.5 cursor-pointer shrink-0"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>{t('New Item', 'নতুন')}</span>
                    </button>
                  </div>
                </div>

                {/* Clean Compact List: Checkbox + Product + Qty right beside */}
                <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
                  {builderCatalogFiltered.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-zinc-400">
                      {t('No products found.', 'কোনো পণ্য পাওয়া যায়নি।')}
                    </div>
                  ) : (
                    builderCatalogFiltered.map(prod => {
                      const sel = draftSelections[prod.id];
                      const isChecked = Boolean(sel);
                      return (
                        <div
                          key={prod.id}
                          className={`px-2.5 py-1 flex items-center justify-between gap-2 transition-colors ${
                            isChecked ? 'bg-emerald-500/[0.09]' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleDraftProduct(prod)}
                            className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                isChecked
                                  ? 'bg-emerald-400 border-emerald-400 text-zinc-950'
                                  : 'bg-black/30 border-white/25'
                              }`}
                            >
                              {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <span className="text-[10.5px] sm:text-[11px] font-medium text-zinc-100 truncate">
                                {prod.product}
                              </span>
                              <span className="text-[8.5px] text-zinc-400 shrink-0">
                                {prod.category}
                              </span>
                            </div>
                          </button>

                          {/* Qty right beside product */}
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="text"
                              value={sel ? sel.qty : ''}
                              onChange={e => updateDraftQty(prod, e.target.value)}
                              onFocus={() => {
                                if (!isChecked) toggleDraftProduct(prod);
                              }}
                              placeholder="1"
                              className={`w-11 h-6 px-1 text-center text-[10px] font-bold rounded border focus:outline-none tabular-nums ${
                                isChecked
                                  ? 'bg-black/45 border-emerald-400/50 text-zinc-100'
                                  : 'bg-black/25 border-white/10 text-zinc-400'
                              }`}
                            />
                            <span className="text-[9.5px] font-medium text-zinc-400 w-9 truncate">
                              {prod.unit}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Sticky Footer */}
                <div className="px-3 py-2 bg-[#15181D] border-t border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[10.5px] font-black text-zinc-200 tabular-nums">
                    {draftSelectedList.length} {t('selected', 'টি সিলেক্ট করা হয়েছে')}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowBuilderModal(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-[10.5px] font-bold cursor-pointer"
                    >
                      {t('Cancel', 'বাতিল')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveBuilderList}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-[10.5px] font-black cursor-pointer active:scale-95 transition-transform shadow-sm"
                    >
                      {t('Save Memo', 'সেভ করুন')}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* ADD CUSTOM PRODUCT MODAL */}
      <AnimatePresence>
        {showCustomProductModal && (
          <ModalPortal>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setShowCustomProductModal(false)}
              className="fixed inset-0 z-[1000000] flex items-center justify-center p-2.5 bg-black/70 backdrop-blur-sm"
            >
              <motion.form
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                onClick={e => e.stopPropagation()}
                onSubmit={handleSaveCustomProduct}
                className="bg-[#1B1F26]/98 backdrop-blur-xl text-zinc-100 border border-white/10 rounded-xl shadow-2xl shadow-black/70 w-full max-w-sm overflow-hidden"
              >
                <div className="px-3 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <PackagePlus className="w-3.5 h-3.5 text-emerald-300" />
                    <h3 className="text-xs font-black text-zinc-100">
                      {t('Add Custom Product', 'নতুন পণ্য যোগ করুন')}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCustomProductModal(false)}
                    className="w-6 h-6 rounded-full bg-white/[0.06] text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer border border-white/10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3 space-y-2.5 text-[11px]">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                      {t('Category', 'ক্যাটাগরি')} *
                    </label>
                    <select
                      value={newProdCategory}
                      onChange={e => setNewProdCategory(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-white/10 text-[11px] font-semibold focus:outline-none focus:border-white/35"
                    >
                      {allCatalogCategories.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="__custom__">{t('+ Other Category', '+ নতুন ক্যাটাগরি')}</option>
                    </select>
                  </div>

                  {newProdCategory === '__custom__' && (
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                        {t('Custom Category Name', 'ক্যাটাগরির নাম')} *
                      </label>
                      <input
                        type="text"
                        value={customCategoryName}
                        onChange={e => setCustomCategoryName(e.target.value)}
                        placeholder={t('e.g. Fruits, Bakery', 'যেমন: ফল, বেকারি')}
                        className="w-full h-8 px-2.5 rounded-lg border border-white/10 text-[11px] font-medium focus:outline-none focus:border-white/35"
                        required
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                      {t('Product Name', 'পণ্যের নাম')} *
                    </label>
                    <input
                      type="text"
                      value={newProdName}
                      onChange={e => setNewProdName(e.target.value)}
                      placeholder={t('e.g. চাল, মধু, কলা...', 'যেমন: চাল, মধু, কলা...')}
                      className="w-full h-8 px-2.5 rounded-lg border border-white/10 text-[11px] font-medium focus:outline-none focus:border-white/35"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                      {t('Quantity Unit', 'একক (Unit)')} *
                    </label>
                    <div className="flex flex-wrap gap-1 mb-1.5">
                      {DEFAULT_BAJAR_UNITS.map(u => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setNewProdUnit(u)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                            newProdUnit === u
                              ? 'bg-white text-zinc-950 border-white'
                              : 'bg-white/[0.04] text-zinc-300 border-white/10 hover:bg-white/[0.1]'
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={newProdUnit}
                      onChange={e => setNewProdUnit(e.target.value)}
                      placeholder="kg / ltr / pcs / packet / bundle"
                      className="w-full h-8 px-2.5 rounded-lg border border-white/10 text-[11px] font-medium focus:outline-none focus:border-white/35"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCustomProductModal(false)}
                      className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-[10.5px] font-bold cursor-pointer"
                    >
                      {t('Cancel', 'বাতিল')}
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-[10.5px] font-black cursor-pointer active:scale-95 transition-transform"
                    >
                      {t('Add Product', 'যোগ করুন')}
                    </button>
                  </div>
                </div>
              </motion.form>
            </motion.div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* PAY NOW CONFIRMATION MODAL */}
      <AnimatePresence>
        {payGroup && (
          <ModalPortal>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setPayModalDate(null)}
              className="fixed inset-0 z-[999999] flex items-center justify-center p-2.5 bg-black/70 backdrop-blur-sm"
            >
              <motion.form
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                onClick={e => e.stopPropagation()}
                onSubmit={handleConfirmPayNow}
                className="bg-[#1B1F26]/98 backdrop-blur-xl text-zinc-100 border border-white/10 rounded-xl shadow-2xl shadow-black/70 w-full max-w-md max-h-[88vh] flex flex-col overflow-hidden"
              >
                <div className="px-3 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <h3 className="text-xs font-black text-zinc-100">
                      {t(
                        `Pay Bajar Memo (${formatDateShortDemo(payGroup.date, 'en')})`,
                        `বাজার মেমো পে করুন (${formatDateShortDemo(payGroup.date, lang)})`
                      )}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayModalDate(null)}
                    className="w-6 h-6 rounded-full bg-white/[0.06] text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer border border-white/10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3 space-y-2.5 overflow-y-auto text-[11px]">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                        {t('Expense Category', 'খরচের ক্যাটাগরি')}
                      </label>
                      <select
                        value={payCategory}
                        onChange={e => setPayCategory(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg border border-white/10 text-[11px] font-semibold focus:outline-none focus:border-white/35"
                      >
                        {(expenseCategories.length > 0 ? expenseCategories : ['Bazar']).map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                        {t('Entry Date', 'এন্ট্রি তারিখ')}
                      </label>
                      <div className="relative w-full h-8 px-2 rounded-lg border border-white/10 bg-black/35 hover:bg-black/50 flex items-center justify-between gap-1.5 cursor-pointer overflow-hidden transition-colors">
                        <span className="text-[11px] font-semibold text-zinc-100 tabular-nums pointer-events-none">
                          {payDateInput ? formatDateShortDemo(payDateInput, 'en') : 'dd-mmm-yy'}
                        </span>
                        <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0 pointer-events-none" />
                        <input
                          type="date"
                          value={payDateInput}
                          onChange={e => e.target.value && setPayDateInput(e.target.value)}
                          onClick={e => {
                            e.stopPropagation();
                            try {
                              (e.currentTarget as HTMLInputElement).showPicker?.();
                            } catch {}
                          }}
                          className="full-area-date-input absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                      {t('Total Amount', 'মোট টাকা')} *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={payAmount}
                      onChange={e => setPayAmount(e.target.value.replace(/[^\d.]/g, ''))}
                      placeholder={t('Enter total amount spent', 'মোট খরচের পরিমাণ লিখুন')}
                      className="w-full h-8.5 px-2.5 rounded-lg border border-amber-400/40 text-xs font-black text-amber-300 focus:outline-none focus:border-amber-400 tabular-nums"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-300 mb-1 flex items-center gap-1">
                      <Edit3 className="w-3 h-3 text-zinc-400" />
                      <span>{t('Entry Note (Full Bajar List)', 'নোট (সম্পূর্ণ বাজার লিস্ট)')}</span>
                    </label>
                    <textarea
                      value={payNote}
                      onChange={e => setPayNote(e.target.value)}
                      rows={Math.min(8, Math.max(4, payGroup.items.length + 2))}
                      className="w-full p-2 rounded-lg border border-white/10 text-[10.5px] leading-relaxed text-zinc-100 focus:outline-none focus:border-white/35"
                    />
                    <p className="text-[9.5px] text-zinc-400 mt-1">
                      {t(
                        'This will save the expense entry with the full list in Note and remove the task from Upcoming Cost.',
                        'সম্পূর্ণ বাজার লিস্ট নোটসহ খরচ হিসেবে এন্ট্রি হবে এবং আপকামিং কস্ট টাস্ক থেকে সরে যাবে।'
                      )}
                    </p>
                  </div>
                </div>

                <div className="px-3 py-2 bg-[#15181D] border-t border-white/[0.08] flex items-center justify-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPayModalDate(null)}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-[10.5px] font-bold cursor-pointer"
                  >
                    {t('Cancel', 'বাতিল')}
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-[10.5px] font-black flex items-center gap-1 cursor-pointer active:scale-95 transition-transform shadow-sm"
                  >
                    <Zap className="w-3 h-3" />
                    <span>{t('Confirm & Pay Now', 'কনফার্ম ও পে করুন')}</span>
                  </button>
                </div>
              </motion.form>
            </motion.div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* REMOVE CONFIRMATION MODAL ("Are you sure to remove?") */}
      <AnimatePresence>
        {deleteTarget && (
          <ModalPortal>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setDeleteTarget(null)}
              className="fixed inset-0 z-[999999] flex items-center justify-center p-3 bg-black/70 backdrop-blur-sm"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.16 }}
                onClick={e => e.stopPropagation()}
                className="bg-[#1B1F26]/98 border border-white/10 rounded-xl p-4 max-w-xs w-full shadow-2xl space-y-3 text-center"
              >
                <div className="w-9 h-9 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xs font-black text-zinc-100">
                    {t('Are you sure to remove?', 'আপনি কি নিশ্চিতভাবে রিমুভ করতে চান?')}
                  </h3>
                  <p className="text-[10.5px] text-zinc-400 leading-relaxed">
                    {deleteTarget.type === 'list'
                      ? t(
                          `This will remove the ${formatDateShortDemo(deleteTarget.date, 'en')} Bajar Memo and its Upcoming Cost task.`,
                          `${formatDateShortDemo(deleteTarget.date, lang)} তারিখের সম্পূর্ণ বাজার মেমো এবং আপকামিং কস্ট টাস্ক মুছে যাবে।`
                        )
                      : t(
                          `Remove "${deleteTarget.item.product}" from ${formatDateShortDemo(deleteTarget.item.date, 'en')} memo?`,
                          `${formatDateShortDemo(deleteTarget.item.date, lang)} মেমো থেকে "${deleteTarget.item.product}" মুছে ফেলবেন?`
                        )}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-[10.5px] font-bold cursor-pointer"
                  >
                    {t('No, Cancel', 'না, থাক')}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    className="py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-black cursor-pointer active:scale-95"
                  >
                    {t('Yes, Remove', 'হ্যাঁ, রিমুভ করুন')}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </ModalPortal>
        )}
      </AnimatePresence>
    </div>
  );
});
