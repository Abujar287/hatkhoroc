import React, { useState, useMemo, useEffect, useRef } from 'react';
import { m, AnimatePresence } from 'framer-motion';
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
  AlertTriangle,
  Copy,
  Camera
} from 'lucide-react';
import { BajarCatalogItem, BajarListItem } from '../types';
import { ModalPortal } from './ModalPortal';
import {
  DEFAULT_BAJAR_CATALOG,
  DEFAULT_BAJAR_CATEGORIES,
  DEFAULT_BAJAR_UNITS
} from '../constants/bajarCatalog';
import {
  groupBajarItemsByDate,
  formatBajarListNote,
  resolveBajarExpenseCategory,
  getBajarCategoryRank,
  getBajarItemKey,
  normalizeBajarText,
  parseBajarAmount,
  sanitizeBajarAmountInput,
  formatEditableBajarAmount,
  isDirectTakaQuantity
} from '../utils/bajarUtils';
import {
  buildBajarSearchIndex,
  matchesBajarSearch,
  type BajarSearchIndexEntry
} from '../utils/bajarSearchUtils';
import {
  normalizeDate,
  formatNumberLocale,
  formatDateShortDemo
} from '../utils/dateUtils';

interface BajarListTabProps {
  items: BajarListItem[];
  onChangeItems: (nextItems: BajarListItem[], touchedDates?: string[]) => void;
  customCatalog: BajarCatalogItem[];
  onChangeCustomCatalog: (nextCatalog: BajarCatalogItem[]) => void;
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
  mode: 'qty' | 'amount';
  amount: string;
}

export const BajarListTab: React.FC<BajarListTabProps> = React.memo(({
  items,
  onChangeItems,
  customCatalog,
  onChangeCustomCatalog,
  onPayBajarList,
  expenseCategories,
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
  const [editModeDrafts, setEditModeDrafts] = useState<Record<string, 'qty' | 'amount'>>({});

  const fullCatalog = useMemo(() => {
    const seenKeys = new Set<string>();
    const deduped: BajarCatalogItem[] = [];
    for (const item of [...DEFAULT_BAJAR_CATALOG, ...customCatalog]) {
      const cat = String(item.category || 'Grocery').trim();
      const prod = String(item.product || '').trim();
      if (!prod) continue;
      const key = getBajarItemKey(cat, prod);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      deduped.push({ ...item, category: cat, product: prod });
    }
    return deduped.sort((a, b) => getBajarCategoryRank(a.category) - getBajarCategoryRank(b.category));
  }, [customCatalog]);

  const catalogUnitLookup = useMemo(() => {
    const byKey = new Map<string, string>();
    const byProd = new Map<string, string>();
    fullCatalog.forEach(c => {
      byKey.set(getBajarItemKey(c.category, c.product), c.unit);
      const pk = normalizeBajarText(c.product);
      if (!byProd.has(pk)) byProd.set(pk, c.unit);
    });
    return { byKey, byProd };
  }, [fullCatalog]);

  const getFallbackQtyForItem = (item: BajarListItem): string => {
    const unit =
      catalogUnitLookup.byKey.get(getBajarItemKey(item.category, item.product)) ||
      catalogUnitLookup.byProd.get(normalizeBajarText(item.product)) ||
      'kg';
    return `1 ${unit}`;
  };

  const allCatalogCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_BAJAR_CATEGORIES);
    customCatalog.forEach(c => {
      if (c.category?.trim()) set.add(c.category.trim());
    });
    return Array.from(set).sort((a, b) => getBajarCategoryRank(a) - getBajarCategoryRank(b));
  }, [customCatalog]);

  // Clean Product Checklist Modal ("just list show korbe ami select kore debo r pasey qty ok ache")
  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [builderDate, setBuilderDate] = useState(() => normalizeDate(new Date()));
  const [builderSearch, setBuilderSearch] = useState('');
  const [builderCategory, setBuilderCategory] = useState<string>('All');
  const [draftSelections, setDraftSelections] = useState<Record<string, DraftSelectionEntry>>({});

  // Custom product modal
  const [showCustomProductModal, setShowCustomProductModal] = useState(false);
  const [newProdCategory, setNewProdCategory] = useState<string>('Vegetables');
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
  const [copyingDate, setCopyingDate] = useState<string | null>(null);
  const [copiedDate, setCopiedDate] = useState<string | null>(null);
  const [downloadingDate, setDownloadingDate] = useState<string | null>(null);
  const [downloadedDate, setDownloadedDate] = useState<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downloadedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingItemsRef = useRef<BajarListItem[] | null>(null);
  const pendingDatesRef = useRef<Set<string>>(new Set());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeItemsRef = useRef(onChangeItems);
  onChangeItemsRef.current = onChangeItems;

  const amountInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const editAmountInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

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
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      if (downloadedTimerRef.current) clearTimeout(downloadedTimerRef.current);
    };
  }, []);

  const allGroups = useMemo(() => groupBajarItemsByDate(items), [items]);

  const memoItemSearchMap = useMemo(() => {
    if (!listSearch.trim()) return null;
    const map = new Map<string, BajarSearchIndexEntry>();
    allGroups.forEach(g => {
      g.items.forEach(it => {
        if (!map.has(it.id)) {
          map.set(it.id, buildBajarSearchIndex([it.product, it.category, it.quantity]));
        }
      });
    });
    return map;
  }, [allGroups, listSearch]);

  const filteredGroups = useMemo(() => {
    const q = listSearch.trim();
    if (!q) return allGroups;
    const qLower = q.toLowerCase();
    return allGroups.filter(g => {
      const shortDate = formatDateShortDemo(g.date, 'en').toLowerCase();
      if (g.date.toLowerCase().includes(qLower) || shortDate.includes(qLower)) return true;
      return g.items.some(it => {
        const entry = memoItemSearchMap?.get(it.id);
        return entry ? matchesBajarSearch(entry, q) : false;
      });
    });
  }, [allGroups, listSearch, memoItemSearchMap]);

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
          qty: '1',
          mode: 'qty',
          amount: ''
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
          unit: existing?.unit || item.unit,
          qty: value,
          mode: 'qty',
          amount: existing?.amount || ''
        }
      };
    });
  };

  const updateDraftUnitOrTaka = (item: BajarCatalogItem, selectedVal: string) => {
    const isTk = selectedVal === '__tk__';
    setDraftSelections(prev => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          product: item.product,
          category: item.category,
          unit: isTk ? (existing?.unit || item.unit) : selectedVal,
          qty: existing?.qty || '1',
          mode: isTk ? 'amount' : 'qty',
          amount: existing?.amount || ''
        }
      };
    });
    if (isTk) {
      requestAnimationFrame(() => {
        amountInputRefs.current[item.id]?.focus();
      });
    }
  };

  const updateDraftAmount = (item: BajarCatalogItem, rawVal: string) => {
    const sanitized = sanitizeBajarAmountInput(rawVal);
    setDraftSelections(prev => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          product: item.product,
          category: item.category,
          unit: existing?.unit || item.unit,
          qty: existing?.qty || '1',
          mode: 'amount',
          amount: sanitized
        }
      };
    });
  };

  const draftSelectedList = useMemo(() => Object.values(draftSelections), [draftSelections]);

  const existingBuilderKeys = useMemo(() => {
    const cleanDate = normalizeDate(builderDate) || builderDate;
    const keys = new Set<string>();
    items.forEach(it => {
      if ((normalizeDate(it.date) || it.date) === cleanDate) {
        keys.add(getBajarItemKey(it.category, it.product));
      }
    });
    return keys;
  }, [items, builderDate]);

  // If user switches date inside the modal, drop any draft selections that are already in that date's memo
  useEffect(() => {
    if (!showBuilderModal) return;
    setDraftSelections(prev => {
      let changed = false;
      const next: Record<string, DraftSelectionEntry> = {};
      for (const [id, entry] of Object.entries(prev)) {
        if (existingBuilderKeys.has(getBajarItemKey(entry.category, entry.product))) {
          changed = true;
        } else {
          next[id] = entry;
        }
      }
      return changed ? next : prev;
    });
  }, [showBuilderModal, existingBuilderKeys]);

  const catalogSearchMap = useMemo(() => {
    if (!showBuilderModal) return null;
    const map = new Map<string, BajarSearchIndexEntry>();
    fullCatalog.forEach(c => {
      map.set(c.id, buildBajarSearchIndex([c.product, c.category, c.unit]));
    });
    return map;
  }, [fullCatalog, showBuilderModal]);

  const builderCatalogFiltered = useMemo(() => {
    const q = builderSearch.trim();
    return fullCatalog.filter(c => {
      if (existingBuilderKeys.has(getBajarItemKey(c.category, c.product))) return false;
      const matchCat = builderCategory === 'All' || c.category === builderCategory;
      if (!matchCat) return false;
      if (!q) return true;
      const entry = catalogSearchMap?.get(c.id);
      return entry ? matchesBajarSearch(entry, q) : false;
    });
  }, [fullCatalog, existingBuilderKeys, builderCategory, builderSearch, catalogSearchMap]);

  const handleSaveBuilderList = () => {
    if (!builderDate) {
      showToast(t('Please choose a date', 'তারিখ নির্বাচন করুন'), 'error');
      return;
    }
    const entries = Object.values(draftSelections).sort(
      (a, b) => getBajarCategoryRank(a.category) - getBajarCategoryRank(b.category)
    );
    if (entries.length === 0) {
      showToast(t('Select at least one product', 'অন্তত একটি পণ্য নির্বাচন করুন'), 'error');
      return;
    }

    flushInlineEdits();
    const cleanDate = normalizeDate(builderDate) || builderDate;

    // Prevent duplicate product rows inside the same date memo:
    // update quantity if the same product already exists on cleanDate, otherwise append.
    const entryByKey = new Map<string, DraftSelectionEntry>();
    entries.forEach(e => {
      entryByKey.set(getBajarItemKey(e.category, e.product), e);
    });

    const matchedKeys = new Set<string>();
    let updatedCount = 0;

    const resolveDraftFields = (e: DraftSelectionEntry) => {
      if (e.mode === 'amount') {
        return {
          quantity: 'Tk',
          amount: parseBajarAmount(e.amount)
        };
      }
      return {
        quantity: formatQtyWithUnit(e.qty, e.unit),
        amount: 0
      };
    };

    const updatedExisting = items.map(it => {
      const itDate = normalizeDate(it.date) || it.date;
      if (itDate !== cleanDate) return it;
      const k = getBajarItemKey(it.category, it.product);
      const match = entryByKey.get(k);
      if (match) {
        matchedKeys.add(k);
        updatedCount++;
        const resolved = resolveDraftFields(match);
        return {
          ...it,
          quantity: resolved.quantity,
          amount: match.mode === 'amount' ? resolved.amount : parseBajarAmount(it.amount)
        };
      }
      return it;
    });

    const newItems: BajarListItem[] = entries
      .filter(e => !matchedKeys.has(getBajarItemKey(e.category, e.product)))
      .map((e, idx) => {
        const resolved = resolveDraftFields(e);
        return {
          id: `bajar_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
          date: cleanDate,
          category: e.category,
          product: e.product,
          quantity: resolved.quantity,
          amount: resolved.amount,
          bought: false
        };
      });

    const updated = [...updatedExisting, ...newItems];
    onChangeItems(updated, [cleanDate]);

    if (editingMemoDate && (normalizeDate(editingMemoDate) || editingMemoDate) === cleanDate && newItems.length > 0) {
      setEditModeDrafts(prev => {
        const next = { ...prev };
        newItems.forEach(it => {
          next[it.id] = isDirectTakaQuantity(it.quantity) ? 'amount' : 'qty';
        });
        return next;
      });
      setEditQtyDrafts(prev => {
        const next = { ...prev };
        newItems.forEach(it => {
          next[it.id] = isDirectTakaQuantity(it.quantity) ? getFallbackQtyForItem(it) : it.quantity;
        });
        return next;
      });
      setEditAmountDrafts(prev => {
        const next = { ...prev };
        newItems.forEach(it => {
          next[it.id] = formatEditableBajarAmount(it.amount);
        });
        return next;
      });
    }

    setShowBuilderModal(false);

    const shortD = formatDateShortDemo(cleanDate, 'en');
    const shortDBn = formatDateShortDemo(cleanDate, lang);
    if (newItems.length > 0 && updatedCount > 0) {
      showToast(
        t(
          `Added ${newItems.length}, updated ${updatedCount} item(s) in ${shortD} memo`,
          `${shortDBn} মেমোতে ${newItems.length}টি নতুন যুক্ত ও ${updatedCount}টি আপডেট হয়েছে`
        ),
        'success'
      );
    } else if (updatedCount > 0) {
      showToast(
        t(
          `Updated ${updatedCount} existing item(s) in ${shortD} memo`,
          `${shortDBn} মেমোর ${updatedCount}টি পণ্য আপডেট হয়েছে`
        ),
        'success'
      );
    } else {
      showToast(
        t(
          `Added ${newItems.length} item(s) to ${shortD} memo`,
          `${shortDBn} মেমোতে ${newItems.length}টি পণ্য যুক্ত হয়েছে`
        ),
        'success'
      );
    }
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

  const isSameMemoItem = (a: BajarListItem, b: BajarListItem) =>
    a.id === b.id ||
    ((normalizeDate(a.date) || a.date) === (normalizeDate(b.date) || b.date) &&
      getBajarItemKey(a.category, a.product) === getBajarItemKey(b.category, b.product));

  const handleInlineAmountChange = (item: BajarListItem, rawVal: string) => {
    if (isReadOnly) return;
    const sanitized = sanitizeBajarAmountInput(rawVal);
    setAmountDrafts(prev => ({ ...prev, [item.id]: sanitized }));
    const nextVal = parseBajarAmount(sanitized);
    const base = pendingItemsRef.current || items;
    let applied = false;
    const next = base.map(it => {
      if (!isSameMemoItem(it, item)) return it;
      if (!applied) {
        applied = true;
        return { ...it, amount: nextVal };
      }
      return { ...it, amount: 0 };
    });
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
    const nextBought = !item.bought;
    const next = base.map(it => (isSameMemoItem(it, item) ? { ...it, bought: nextBought } : it));
    onChangeItems(next, [item.date]);
  };

  const startEditMemo = (group: { date: string; items: BajarListItem[] }) => {
    if (isReadOnly) return;
    flushInlineEdits();
    const qtyMap: Record<string, string> = {};
    const amtMap: Record<string, string> = {};
    const modeMap: Record<string, 'qty' | 'amount'> = {};

    group.items.forEach(it => {
      const liveAmt = amountDrafts[it.id] !== undefined ? parseBajarAmount(amountDrafts[it.id]) : parseBajarAmount(it.amount);
      const isDirect = isDirectTakaQuantity(it.quantity) || (!String(it.quantity || '').trim() && liveAmt > 0);
      modeMap[it.id] = isDirect ? 'amount' : 'qty';
      qtyMap[it.id] = isDirect ? getFallbackQtyForItem(it) : it.quantity;
      amtMap[it.id] = formatEditableBajarAmount(liveAmt);
    });

    setAmountDrafts(prev => {
      const next = { ...prev };
      let changed = false;
      group.items.forEach(it => {
        if (it.id in next) {
          delete next[it.id];
          changed = true;
        }
      });
      return changed ? next : prev;
    });

    setEditingMemoDate(group.date);
    setEditDateDraft(group.date);
    setEditModeDrafts(modeMap);
    setEditQtyDrafts(qtyMap);
    setEditAmountDrafts(amtMap);
  };

  const cancelEditMemo = () => {
    setEditingMemoDate(null);
    setEditDateDraft('');
    setEditModeDrafts({});
    setEditQtyDrafts({});
    setEditAmountDrafts({});
  };

  const handleEditModeChange = (item: BajarListItem, nextMode: 'qty' | 'amount') => {
    setEditModeDrafts(prev => ({ ...prev, [item.id]: nextMode }));
    if (nextMode === 'qty') {
      setEditQtyDrafts(prev => {
        const cur = prev[item.id];
        if (!cur || isDirectTakaQuantity(cur)) {
          return { ...prev, [item.id]: getFallbackQtyForItem(item) };
        }
        return prev;
      });
    } else {
      requestAnimationFrame(() => {
        editAmountInputRefs.current[item.id]?.focus();
      });
    }
  };

  const commitEditMemo = () => {
    if (!editingMemoDate || isReadOnly) return;
    flushInlineEdits();
    const oldDate = normalizeDate(editingMemoDate) || editingMemoDate;
    const targetDate = normalizeDate(editDateDraft || oldDate) || oldDate;

    const mapped = items.map(it => {
      if (normalizeDate(it.date) !== oldDate) return it;
      const itemMode = editModeDrafts[it.id] ?? (isDirectTakaQuantity(it.quantity) ? 'amount' : 'qty');
      let nextQty = it.quantity;
      if (itemMode === 'amount') {
        nextQty = 'Tk';
      } else {
        const rawDraft = editQtyDrafts[it.id];
        const trimmed = rawDraft !== undefined ? rawDraft.trim() : it.quantity;
        nextQty = (!trimmed || isDirectTakaQuantity(trimmed)) ? getFallbackQtyForItem(it) : trimmed;
      }

      let nextAmount = parseBajarAmount(it.amount);
      if (editAmountDrafts[it.id] !== undefined) {
        nextAmount = parseBajarAmount(editAmountDrafts[it.id]);
      }

      return {
        ...it,
        date: targetDate,
        quantity: nextQty,
        amount: nextAmount
      };
    });

    // Deduplicate items on targetDate in case changing date merged two memos with overlapping products
    const targetMap = new Map<string, BajarListItem>();
    const next: BajarListItem[] = [];
    for (const it of mapped) {
      const d = normalizeDate(it.date) || it.date;
      if (d !== targetDate) {
        next.push(it);
        continue;
      }
      const key = getBajarItemKey(it.category, it.product);
      const prevIt = targetMap.get(key);
      if (prevIt) {
        prevIt.amount = parseBajarAmount(prevIt.amount) + parseBajarAmount(it.amount);
        prevIt.bought = Boolean(prevIt.bought || it.bought);
        if (it.quantity?.trim()) prevIt.quantity = it.quantity.trim();
      } else {
        const clone = { ...it, date: targetDate, amount: parseBajarAmount(it.amount) };
        targetMap.set(key, clone);
        next.push(clone);
      }
    }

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
      const next = items.filter(it => !isSameMemoItem(it, item));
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

  const handleCopyMemoImage = async (
    group: { date: string; items: BajarListItem[] },
    liveItems: BajarListItem[],
    liveGroupTotal: number,
    boughtCount: number,
    pendingCount: number,
    boughtAmount: number
  ) => {
    if (copyingDate) return;
    setCopyingDate(group.date);
    try {
      const { copyBajarMemoAsImage } = await import('../utils/bajarImageCopy');
      const result = await copyBajarMemoAsImage({
        date: group.date,
        items: liveItems,
        totalAmount: liveGroupTotal,
        boughtCount,
        pendingCount,
        boughtAmount,
        lang
      });
      setCopiedDate(group.date);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => {
        setCopiedDate(prev => (prev === group.date ? null : prev));
      }, 2200);

      if (result === 'clipboard') {
        showToast(
          t('Memo image copied! Paste anywhere to share.', 'মেমোর ছবি কপি হয়েছে! যেকোনো জায়গায় পেস্ট করে শেয়ার করুন।'),
          'success'
        );
      } else if (result === 'shared') {
        showToast(
          t('Memo image ready to share!', 'মেমোর ছবি শেয়ারের জন্য প্রস্তুত!'),
          'success'
        );
      } else {
        showToast(
          t('Memo image downloaded for sharing!', 'শেয়ারের জন্য মেমোর ছবি ডাউনলোড হয়েছে!'),
          'info'
        );
      }
    } catch (err) {
      console.error('Failed to copy memo image:', err);
      showToast(
        t('Could not create memo image. Please try again.', 'মেমোর ছবি তৈরি করা যায়নি, আবার চেষ্টা করুন।'),
        'error'
      );
    } finally {
      setCopyingDate(null);
    }
  };

  const handleDownloadMemoImage = async (
    group: { date: string; items: BajarListItem[] },
    liveItems: BajarListItem[],
    liveGroupTotal: number,
    boughtCount: number,
    pendingCount: number,
    boughtAmount: number
  ) => {
    if (downloadingDate) return;
    setDownloadingDate(group.date);
    try {
      const { downloadBajarMemoAsImage } = await import('../utils/bajarImageCopy');
      await downloadBajarMemoAsImage({
        date: group.date,
        items: liveItems,
        totalAmount: liveGroupTotal,
        boughtCount,
        pendingCount,
        boughtAmount,
        lang
      });
      setDownloadedDate(group.date);
      if (downloadedTimerRef.current) clearTimeout(downloadedTimerRef.current);
      downloadedTimerRef.current = setTimeout(() => {
        setDownloadedDate(prev => (prev === group.date ? null : prev));
      }, 2200);
      showToast(
        t('Bajar memo saved successfully!', 'বাজার মেমো সফলভাবে সেভ হয়েছে!'),
        'success'
      );
    } catch (err) {
      console.error('Failed to download memo image:', err);
      showToast(
        t('Could not download memo image. Please try again.', 'মেমোর ছবি ডাউনলোড করা যায়নি, আবার চেষ্টা করুন।'),
        'error'
      );
    } finally {
      setDownloadingDate(null);
    }
  };

  // Custom product creation
  const openCustomProductModal = () => {
    if (isReadOnly) return;
    setNewProdCategory(builderCategory !== 'All' ? builderCategory : 'Vegetables');
    setCustomCategoryName('');
    setNewProdName('');
    setNewProdUnit('kg');
    setShowCustomProductModal(true);
  };

  const handleSaveCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProdName.replace(/\s+/g, ' ').trim();
    if (!cleanName) {
      showToast(t('Enter product name', 'পণ্যের নাম লিখুন'), 'error');
      return;
    }
    const finalCat = (newProdCategory === '__custom__' ? customCategoryName.trim() : newProdCategory.trim()) || 'Vegetables';
    const finalUnit = newProdUnit.trim() || 'pcs';

    const targetKey = getBajarItemKey(finalCat, cleanName);
    const alreadyExists = fullCatalog.some(
      c => getBajarItemKey(c.category, c.product) === targetKey || normalizeBajarText(c.product) === normalizeBajarText(cleanName)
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
    onChangeCustomCatalog([created, ...customCatalog]);

    if (showBuilderModal) {
      setDraftSelections(prev => ({
        ...prev,
        [created.id]: {
          product: created.product,
          category: created.category,
          unit: created.unit,
          qty: '1',
          mode: 'qty',
          amount: ''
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
      const val = draft !== undefined ? parseBajarAmount(draft) : parseBajarAmount(it.amount);
      return { ...it, amount: val };
    });
    const liveTotal = resolvedItems.reduce((sum, it) => sum + it.amount, 0);

    setPayModalDate(date);
    setPayCategory(resolveBajarExpenseCategory(expenseCategories));
    setPayDateInput(date);
    setPayAmount(liveTotal > 0 ? String(Number(liveTotal.toFixed(2))) : '');
    setPayNote(formatBajarListNote(date, resolvedItems, liveTotal > 0 ? liveTotal : undefined));
  };

  const handleConfirmPayNow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payGroup) return;
    const numericAmt = parseBajarAmount(payAmount);
    if (numericAmt <= 0) {
      showToast(t('Please enter a valid total amount', 'সঠিক মোট টাকার পরিমাণ লিখুন'), 'error');
      return;
    }

    const resolvedItems = payGroup.items.map(it => ({
      ...it,
      amount: parseBajarAmount(it.amount)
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
      {/* Top Action Bar: only New Items & Add Bajar buttons */}
      {!isReadOnly && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={openCustomProductModal}
            className="h-9 px-3 rounded-xl bg-[#1B1F26]/90 hover:bg-white/[0.1] text-zinc-100 border border-white/10 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-sm"
          >
            <PackagePlus className="w-3.5 h-3.5 text-emerald-300" />
            <span>{t('New Items', 'নতুন পণ্য')}</span>
          </button>
          <button
            type="button"
            onClick={() => openBuilderForDate()}
            className="h-9 px-3 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>{t('Add Bajar', 'বাজার লিস্ট করুন')}</span>
          </button>
        </div>
      )}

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

      {/* MEMO LIST (clean: no bulky empty-state card or extra text when empty) */}
      {filteredGroups.length === 0 ? (
        listSearch.trim() ? (
          <p className="text-center text-[11px] text-zinc-500 py-4">
            {t('No matching Bajar Memo found', 'কোনো বাজার মেমো পাওয়া যায়নি')}
          </p>
        ) : null
      ) : (
        /* DATE-WISE MEMO CARDS */
        <div className="space-y-2.5">
          {filteredGroups.map(group => {
            const isEditMode = editingMemoDate === group.date;
            const boughtCount = group.items.filter(it => it.bought).length;
            const pendingCount = group.items.length - boughtCount;

            const getLiveAmount = (it: BajarListItem) => {
              if (isEditMode && editAmountDrafts[it.id] !== undefined) {
                return parseBajarAmount(editAmountDrafts[it.id]);
              }
              const draft = amountDrafts[it.id];
              return draft !== undefined ? parseBajarAmount(draft) : parseBajarAmount(it.amount);
            };

            const liveGroupTotal = group.items.reduce((sum, it) => sum + getLiveAmount(it), 0);
            const boughtAmount = group.items.reduce((sum, it) => (it.bought ? sum + getLiveAmount(it) : sum), 0);

            return (
              <m.div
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
                    <div className="mt-1.5 pt-1.5 border-t border-white/[0.06] flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9.5px] font-bold text-zinc-400">
                          {t('Change Date:', 'তারিখ:')}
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

                      <button
                        type="button"
                        onClick={() => openBuilderForDate(group.date)}
                        className="h-6 px-2 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[9.5px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-all whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{t('Add Items', 'নতুন পণ্য যোগ')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* MEMO TABLE: Normal -> Category | Products | Qty | Amount | Bought; Edit -> Products | Mode | Value | Bought */}
                <div className="overflow-x-auto">
                  <table className="w-full table-fixed text-left border-collapse">
                    <thead>
                      {isEditMode ? (
                        <tr className="bg-white/[0.025] text-zinc-400 border-b border-white/[0.08]">
                          <th scope="col" className="py-1 px-1.5 sm:px-2 text-[8px] sm:text-[9px] font-black uppercase tracking-wider w-[35%]">
                            Products
                          </th>
                          <th scope="col" className="py-1 px-1 sm:px-1.5 text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-center w-[25%]">
                            {t('Mode', 'মোড')}
                          </th>
                          <th scope="col" className="py-1 px-1 sm:px-2 text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-right w-[28%]">
                            {t('Qty / ৳', 'পরিমাণ / ৳')}
                          </th>
                          <th scope="col" className="py-1 px-1 sm:px-1.5 text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-center w-[12%]">
                            Bought
                          </th>
                        </tr>
                      ) : (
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
                      )}
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-[9.5px] sm:text-[10.5px] text-zinc-100">
                      {group.items.map(item => {
                        const isBought = Boolean(item.bought);
                        const rowMode: 'qty' | 'amount' = isEditMode
                          ? (editModeDrafts[item.id] ?? (isDirectTakaQuantity(item.quantity) ? 'amount' : 'qty'))
                          : (isDirectTakaQuantity(item.quantity) ? 'amount' : 'qty');
                        const isDirect = rowMode === 'amount';
                        const amtValue = isEditMode
                          ? (editAmountDrafts[item.id] ?? formatEditableBajarAmount(item.amount))
                          : (amountDrafts[item.id] !== undefined
                            ? amountDrafts[item.id]
                            : formatEditableBajarAmount(item.amount));
                        const qtyValue = isEditMode
                          ? (editQtyDrafts[item.id] ?? (isDirectTakaQuantity(item.quantity) ? getFallbackQtyForItem(item) : item.quantity))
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
                            {isEditMode && !isReadOnly ? (
                              <>
                                {/* Products (read-only single line with ✕ delete) */}
                                <td className="py-1.5 px-1.5 sm:px-2 align-middle">
                                  <div className="flex items-center gap-1 min-w-0 flex-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget({ type: 'item', item })}
                                      className="p-0.5 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer shrink-0"
                                      title={t('Remove item', 'পণ্য মুছুন')}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                    <span
                                      title={item.product}
                                      className={`font-medium leading-tight truncate min-w-0 ${
                                        isBought ? 'line-through text-zinc-400' : 'text-zinc-100'
                                      }`}
                                    >
                                      {item.product}
                                    </span>
                                  </div>
                                </td>

                                {/* Mode selector (single-line Qty | Taka) */}
                                <td className="py-1.5 px-0.5 sm:px-1 text-center align-middle">
                                  <div
                                    role="group"
                                    aria-label={t('Entry mode', 'এন্ট্রি মোড')}
                                    className="inline-flex w-full max-w-[84px] rounded border border-white/15 bg-black/45 p-[1px] overflow-hidden flex-nowrap"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleEditModeChange(item, 'qty')}
                                      className={`flex-1 h-5 text-[8px] sm:text-[8.5px] font-black rounded-[3px] transition-colors cursor-pointer whitespace-nowrap px-1 ${
                                        !isDirect
                                          ? 'bg-white text-zinc-950'
                                          : 'text-zinc-400 hover:text-zinc-200'
                                      }`}
                                    >
                                      {t('Qty', 'Qty')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleEditModeChange(item, 'amount')}
                                      className={`flex-1 h-5 text-[8px] sm:text-[8.5px] font-black rounded-[3px] transition-colors cursor-pointer whitespace-nowrap px-1 ${
                                        isDirect
                                          ? 'bg-amber-400 text-zinc-950'
                                          : 'text-zinc-400 hover:text-amber-300'
                                      }`}
                                    >
                                      {t('Taka', 'টাকা')}
                                    </button>
                                  </div>
                                </td>

                                {/* Value input (QTY when Qty mode, direct BDT AMOUNT when Taka mode) */}
                                <td className="py-1.5 px-1 sm:px-2 text-right align-middle">
                                  {isDirect ? (
                                    <div className="relative ml-auto w-full max-w-[92px] flex items-center">
                                      <span className="absolute left-1.5 text-[9.5px] font-black text-amber-300 pointer-events-none">
                                        ৳
                                      </span>
                                      <input
                                        ref={el => {
                                          editAmountInputRefs.current[item.id] = el;
                                        }}
                                        type="text"
                                        inputMode="decimal"
                                        value={amtValue}
                                        onChange={e => {
                                          const sanitized = sanitizeBajarAmountInput(e.target.value);
                                          setEditAmountDrafts(prev => ({ ...prev, [item.id]: sanitized }));
                                        }}
                                        placeholder="0"
                                        aria-label={t('Direct BDT amount', 'সরাসরি টাকা')}
                                        className="w-full block h-6 pl-4 pr-1.5 text-right text-[10px] sm:text-[10.5px] font-bold text-amber-300 bg-black/55 rounded border border-amber-400/70 focus:outline-none focus:border-amber-400 placeholder:text-zinc-600 tabular-nums"
                                      />
                                    </div>
                                  ) : (
                                    <input
                                      type="text"
                                      value={qtyValue}
                                      onChange={e => setEditQtyDrafts(prev => ({ ...prev, [item.id]: e.target.value }))}
                                      placeholder="1 kg"
                                      aria-label={t('Quantity', 'পরিমাণ')}
                                      className="w-full max-w-[92px] ml-auto block h-6 px-1.5 text-right text-[10px] sm:text-[10.5px] font-semibold bg-black/45 text-zinc-100 rounded border border-white/20 focus:outline-none focus:border-white/50 tabular-nums"
                                    />
                                  )}
                                </td>

                                {/* Bought Checkmark */}
                                <td className="py-1.5 px-1 sm:px-1.5 text-center align-middle">
                                  <button
                                    type="button"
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
                              </>
                            ) : (
                              <>
                                {/* Category (normal view) */}
                                <td className="py-1 px-1.5 sm:px-2 align-middle">
                                  <span className={`inline-block text-[8px] sm:text-[9px] font-bold px-1 py-[1px] rounded border truncate max-w-full leading-tight ${getCategoryBadgeClass(item.category)}`}>
                                    {item.category}
                                  </span>
                                </td>

                                {/* Products (normal view) */}
                                <td className="py-1 px-1 sm:px-2 align-middle">
                                  <div className="flex items-center gap-1 min-w-0">
                                    <span className={`font-medium leading-tight truncate whitespace-nowrap ${
                                      isBought ? 'line-through text-zinc-400' : 'text-zinc-100'
                                    }`}>
                                      {item.product}
                                    </span>
                                  </div>
                                </td>

                                {/* Qty (normal view) */}
                                <td className="py-1 px-1 sm:px-1.5 text-center align-middle">
                                  <span className={`text-[9.5px] sm:text-[10.5px] font-medium tabular-nums ${
                                    isBought ? 'text-zinc-500' : isDirect ? 'text-amber-300 font-bold' : 'text-zinc-300'
                                  }`}>
                                    {isDirect ? '৳' : item.quantity}
                                  </span>
                                </td>

                                {/* Amount (normal view) */}
                                <td className="py-1 px-1 sm:px-2 text-right align-middle">
                                  {isReadOnly ? (
                                    <span className="font-bold text-amber-300 tabular-nums">
                                      {parseBajarAmount(item.amount) > 0
                                        ? parseBajarAmount(item.amount).toLocaleString()
                                        : '0'}
                                    </span>
                                  ) : (
                                    <div className="relative ml-auto max-w-[68px] flex items-center">
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={amtValue}
                                        onChange={e => handleInlineAmountChange(item, e.target.value)}
                                        onBlur={() => handleInlineAmountBlur(item)}
                                        placeholder="0"
                                        aria-label={isDirect ? t('Direct BDT amount', 'সরাসরি টাকা') : t('Amount', 'টাকা')}
                                        className="w-full block h-5.5 px-1 text-right text-[9.5px] sm:text-[10.5px] font-bold text-amber-300 bg-black/35 rounded border border-white/10 focus:outline-none focus:border-amber-400/60 placeholder:text-zinc-600 tabular-nums"
                                      />
                                    </div>
                                  )}
                                </td>

                                {/* Bought Checkmark (normal view) */}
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
                              </>
                            )}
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

                {/* Bottom Copy & Screenshot Memo Image Bar (kept unchanged) */}
                <div className="px-2 sm:px-2.5 py-1.5 bg-white/[0.02] border-t border-white/[0.08] flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={downloadingDate === group.date}
                    onClick={() => {
                      const liveItems = group.items.map(it => ({
                        ...it,
                        quantity: isEditMode
                          ? ((editModeDrafts[it.id] ?? (isDirectTakaQuantity(it.quantity) ? 'amount' : 'qty')) === 'amount'
                              ? 'Tk'
                              : ((editQtyDrafts[it.id]?.trim() && !isDirectTakaQuantity(editQtyDrafts[it.id]))
                                  ? editQtyDrafts[it.id].trim()
                                  : (isDirectTakaQuantity(it.quantity) ? getFallbackQtyForItem(it) : it.quantity)))
                          : it.quantity,
                        amount: getLiveAmount(it)
                      }));
                      handleDownloadMemoImage(
                        group,
                        liveItems,
                        liveGroupTotal,
                        boughtCount,
                        pendingCount,
                        boughtAmount
                      );
                    }}
                    className={`h-6 sm:h-6.5 px-2.5 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                      downloadedDate === group.date
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-emerald-600/20 hover:bg-emerald-600/30 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    {downloadedDate === group.date ? (
                      <>
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>{t('Saved!', 'সেভ হয়েছে!')}</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-3 h-3" />
                        <span>
                          {downloadingDate === group.date
                            ? t('Saving...', 'সেভ হচ্ছে...')
                            : t('Screenshot', 'স্ক্রিনশট')}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={copyingDate === group.date}
                    onClick={() => {
                      const liveItems = group.items.map(it => ({
                        ...it,
                        quantity: isEditMode
                          ? ((editModeDrafts[it.id] ?? (isDirectTakaQuantity(it.quantity) ? 'amount' : 'qty')) === 'amount'
                              ? 'Tk'
                              : ((editQtyDrafts[it.id]?.trim() && !isDirectTakaQuantity(editQtyDrafts[it.id]))
                                  ? editQtyDrafts[it.id].trim()
                                  : (isDirectTakaQuantity(it.quantity) ? getFallbackQtyForItem(it) : it.quantity)))
                          : it.quantity,
                        amount: getLiveAmount(it)
                      }));
                      handleCopyMemoImage(
                        group,
                        liveItems,
                        liveGroupTotal,
                        boughtCount,
                        pendingCount,
                        boughtAmount
                      );
                    }}
                    className={`h-6 sm:h-6.5 px-2.5 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                      copiedDate === group.date
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-white/[0.07] hover:bg-white/[0.15] border-white/15 text-zinc-100'
                    }`}
                  >
                    {copiedDate === group.date ? (
                      <>
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>{t('Copied!', 'কপি হয়েছে!')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>
                          {copyingDate === group.date
                            ? t('Copying...', 'কপি হচ্ছে...')
                            : t('Copy', 'Copy')}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </m.div>
            );
          })}
        </div>
      )}

      {/* SIMPLE PRODUCT LIST & QTY SELECTOR MODAL */}
      <AnimatePresence>
        {showBuilderModal && (
          <ModalPortal>
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setShowBuilderModal(false)}
              className="fixed inset-0 z-[999999] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm"
            >
              <m.div
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                onClick={e => e.stopPropagation()}
                className="bg-[#1B1F26]/98 backdrop-blur-xl text-zinc-100 border border-white/10 rounded-xl shadow-2xl shadow-black/70 w-full max-w-md max-h-[86vh] flex flex-col overflow-hidden"
              >
                {/* Header with Save Memo at top */}
                <div className="px-3 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ShoppingBasket className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <h2 className="text-xs font-black text-zinc-100 truncate">
                      {t('Select Bajar Items', 'বাজারের পণ্য সিলেক্ট করুন')}
                    </h2>
                    {draftSelectedList.length > 0 && (
                      <span className="text-[10px] font-black text-emerald-300 tabular-nums shrink-0">
                        ({draftSelectedList.length})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveBuilderList}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-[10.5px] font-black cursor-pointer active:scale-95 transition-transform shadow-sm whitespace-nowrap"
                    >
                      {t('Save Memo', 'সেভ করুন')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBuilderModal(false)}
                      aria-label={t('Close', 'বন্ধ করুন')}
                      className="w-6 h-6 rounded-full bg-white/[0.06] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.12] flex items-center justify-center cursor-pointer border border-white/10 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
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
                    <div className="py-8 px-4 text-center text-[11px] text-zinc-400">
                      {builderSearch.trim()
                        ? t('No products found.', 'কোনো পণ্য পাওয়া যায়নি।')
                        : t(
                            'All products in this category are already added to this Bajar list.',
                            'এই ক্যাটাগরির সব পণ্য ইতিমধ্যে এই বাজার লিস্টে যুক্ত আছে।'
                          )}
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

                          {/* Qty or Direct Taka (Amount) right beside product */}
                          {(() => {
                            const isAmtMode = sel?.mode === 'amount';
                            const activeUnit = sel?.unit || prod.unit;
                            const extraUnits =
                              prod.unit === 'kg'
                                ? ['gm']
                                : prod.unit === 'ltr'
                                  ? ['ml']
                                  : [];
                            const unitChoices = Array.from(new Set([prod.unit, ...extraUnits]));

                            return (
                              <div className="flex items-center gap-1 shrink-0">
                                {isAmtMode ? (
                                  <div className="relative flex items-center">
                                    <span className="absolute left-1.5 text-[10px] font-black text-amber-300 pointer-events-none">
                                      ৳
                                    </span>
                                    <input
                                      ref={el => {
                                        amountInputRefs.current[prod.id] = el;
                                      }}
                                      type="text"
                                      inputMode="decimal"
                                      value={sel?.amount ?? ''}
                                      onChange={e => updateDraftAmount(prod, e.target.value)}
                                      placeholder={t('Amt', 'টাকা')}
                                      className="w-14 h-6 pl-4 pr-1 text-right text-[10px] font-black rounded border border-amber-400/60 bg-black/50 text-amber-300 placeholder:text-amber-300/45 focus:outline-none focus:border-amber-400 tabular-nums"
                                    />
                                  </div>
                                ) : (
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
                                )}

                                <select
                                  value={isAmtMode ? '__tk__' : activeUnit}
                                  onChange={e => updateDraftUnitOrTaka(prod, e.target.value)}
                                  aria-label={t('Unit or Taka', 'একক অথবা টাকা')}
                                  className={`h-6 px-1 text-[9.5px] font-bold rounded border focus:outline-none cursor-pointer ${
                                    isAmtMode
                                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                                      : 'bg-black/35 border-white/15 text-zinc-300'
                                  }`}
                                >
                                  {unitChoices.map(u => (
                                    <option key={u} value={u}>
                                      {u}
                                    </option>
                                  ))}
                                  <option value="__tk__">{t('Tk (৳)', 'টাকা (৳)')}</option>
                                </select>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })
                  )}
                </div>
              </m.div>
            </m.div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* ADD CUSTOM PRODUCT MODAL */}
      <AnimatePresence>
        {showCustomProductModal && (
          <ModalPortal>
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setShowCustomProductModal(false)}
              className="fixed inset-0 z-[1000000] flex items-center justify-center p-2.5 bg-black/70 backdrop-blur-sm"
            >
              <m.form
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
              </m.form>
            </m.div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* PAY NOW CONFIRMATION MODAL */}
      <AnimatePresence>
        {payGroup && (
          <ModalPortal>
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setPayModalDate(null)}
              className="fixed inset-0 z-[999999] flex items-center justify-center p-2.5 bg-black/70 backdrop-blur-sm"
            >
              <m.form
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
                      onChange={e => setPayAmount(sanitizeBajarAmountInput(e.target.value))}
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
              </m.form>
            </m.div>
          </ModalPortal>
        )}
      </AnimatePresence>

      {/* REMOVE CONFIRMATION MODAL ("Are you sure to remove?") */}
      <AnimatePresence>
        {deleteTarget && (
          <ModalPortal>
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setDeleteTarget(null)}
              className="fixed inset-0 z-[999999] flex items-center justify-center p-3 bg-black/70 backdrop-blur-sm"
            >
              <m.div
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
              </m.div>
            </m.div>
          </ModalPortal>
        )}
      </AnimatePresence>
    </div>
  );
});
