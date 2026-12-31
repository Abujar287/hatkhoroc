import React, { useState, useEffect, useMemo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { ModalPortal } from './ModalPortal';
import {
  Calendar,
  Delete,
  Check,
  X,
  Plus,
  PiggyBank
} from 'lucide-react';
import { Transaction, TransactionType } from '../types';
import { cleanCategoryName, resolveEntryCategoryColor } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import { formatNumberLocale } from '../utils/dateUtils';
import {
  computeSavingsLoanSummary,
  isLoanTakenCategory,
  isLoanRepayCategory
} from '../utils/savingsUtils';
import { CategoryIcon } from './CategoryIcon';

interface EntryTabProps {
  entryType: TransactionType;
  setEntryType: (type: TransactionType) => void;
  entryCategory: string;
  setEntryCategory: (cat: string) => void;
  entryDate: string;
  setEntryDate: (date: string) => void;
  entryNote: string;
  setEntryNote: (note: string) => void;
  calcDisplay: string;
  setCalcDisplay: (val: string) => void;
  expenseCategories: string[];
  incomeCategories: string[];
  transactions?: Transaction[];
  onReorderCategories?: (newCats: string[], type: TransactionType) => void;
  onOpenCategoryManager: () => void;
  onSubmit: (
    evaluatedAmount?: number,
    options?: { savingsLoanAction?: 'take' | 'repay'; savingsLoanAmount?: number }
  ) => Promise<void>;
  isSubmitting: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const EntryTab: React.FC<EntryTabProps> = React.memo(({
  entryType,
  setEntryType,
  entryCategory,
  setEntryCategory,
  entryDate,
  setEntryDate,
  entryNote,
  setEntryNote,
  calcDisplay,
  setCalcDisplay,
  expenseCategories,
  incomeCategories,
  transactions = [],
  onReorderCategories,
  onOpenCategoryManager,
  onSubmit,
  isSubmitting,
  lang,
  t
}) => {
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [isLoanSourcePopupOpen, setIsLoanSourcePopupOpen] = useState<boolean>(false);
  const [takeFromSavings, setTakeFromSavings] = useState<boolean>(false);
  const [repayToSavings, setRepayToSavings] = useState<boolean>(false);
  const [loanPopupError, setLoanPopupError] = useState<string>('');

  const savingsSummary = useMemo(
    () => computeSavingsLoanSummary(transactions),
    [transactions]
  );

  const isSelectedLoanTaken = entryType === 'Income' && isLoanTakenCategory(entryCategory);
  const isSelectedLoanRepay = entryType === 'Expense' && isLoanRepayCategory(entryCategory);

  // Listen for back button / external close events
  useEffect(() => {
    const handleCloseEvent = () => {
      setIsCalculatorOpen(false);
      setIsLoanSourcePopupOpen(false);
    };
    window.addEventListener('close-calc-modal', handleCloseEvent);
    return () => {
      window.removeEventListener('close-calc-modal', handleCloseEvent);
    };
  }, []);

  const handleKeyClickRef = React.useRef<(key: string) => void>(() => {});
  const handleSaveTransactionRef = React.useRef<() => Promise<void>>(async () => {});

  // Keyboard navigation when calculator is open
  useEffect(() => {
    if (!isCalculatorOpen && !isLoanSourcePopupOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCalculatorOpen(false);
        setIsLoanSourcePopupOpen(false);
        return;
      }
      if (!isCalculatorOpen) return;
      // If typing inside input or textarea, let default typing occur
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'SELECT') {
        return;
      }
      if (['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '-', '*', '/', '.'].includes(e.key)) {
        handleKeyClickRef.current(e.key);
      } else if (e.key === 'Backspace') {
        handleKeyClickRef.current('DEL');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void handleSaveTransactionRef.current();
      } else if (e.key.toLowerCase() === 'c') {
        handleKeyClickRef.current('C');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCalculatorOpen, isLoanSourcePopupOpen]);

  const currentCategories = useMemo(() => {
    return entryType === 'Expense' ? expenseCategories : incomeCategories;
  }, [entryType, expenseCategories, incomeCategories]);

  // Drag-and-drop category reordering state (supports both touch & mouse)
  const [orderedCategories, setOrderedCategories] = useState<string[]>(currentCategories);
  const [draggingCat, setDraggingCat] = useState<string | null>(null);
  const orderedRef = React.useRef<string[]>(orderedCategories);
  const draggingCatRef = React.useRef<string | null>(null);
  const dragMetaRef = React.useRef<{
    active: boolean;
    cat: string;
    index: number;
    startX: number;
    startY: number;
    pointerType: string;
  } | null>(null);
  const dragHoldTimerRef = React.useRef<number | null>(null);
  const suppressClickRef = React.useRef<boolean>(false);
  const onReorderRef = React.useRef(onReorderCategories);
  const entryTypeRef = React.useRef(entryType);

  useEffect(() => {
    onReorderRef.current = onReorderCategories;
  }, [onReorderCategories]);

  useEffect(() => {
    entryTypeRef.current = entryType;
  }, [entryType]);

  useEffect(() => {
    if (!draggingCatRef.current) {
      setOrderedCategories(currentCategories);
      orderedRef.current = currentCategories;
    }
  }, [currentCategories, entryType]);

  useEffect(() => {
    (window as any).__isCategoryDragging = Boolean(draggingCat);
    if (!draggingCat) return;
    const preventScroll = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      (window as any).__isCategoryDragging = false;
      window.removeEventListener('touchmove', preventScroll);
    };
  }, [draggingCat]);

  const cleanupDragListenersRef = React.useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragListenersRef.current?.();
      if (dragHoldTimerRef.current) {
        window.clearTimeout(dragHoldTimerRef.current);
      }
    };
  }, []);

  const handlePillPointerDown = (e: React.PointerEvent, cat: string, index: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cleanupDragListenersRef.current?.();
    if (dragHoldTimerRef.current) {
      window.clearTimeout(dragHoldTimerRef.current);
      dragHoldTimerRef.current = null;
    }
    suppressClickRef.current = false;
    dragMetaRef.current = {
      active: false,
      cat,
      index,
      startX: e.clientX,
      startY: e.clientY,
      pointerType: e.pointerType
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const meta = dragMetaRef.current;
      if (!meta) return;

      if (!meta.active) {
        const dist = Math.hypot(ev.clientX - meta.startX, ev.clientY - meta.startY);
        if (meta.pointerType === 'mouse' && dist > 6) {
          if (dragHoldTimerRef.current) {
            window.clearTimeout(dragHoldTimerRef.current);
            dragHoldTimerRef.current = null;
          }
          meta.active = true;
          suppressClickRef.current = true;
          draggingCatRef.current = meta.cat;
          setDraggingCat(meta.cat);
        } else if (meta.pointerType !== 'mouse' && dist > 10) {
          if (dragHoldTimerRef.current) {
            window.clearTimeout(dragHoldTimerRef.current);
            dragHoldTimerRef.current = null;
          }
          dragMetaRef.current = null;
          cleanupDragListenersRef.current?.();
          return;
        } else {
          return;
        }
      }

      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-cat-index]') as HTMLElement | null;
      if (!el) return;
      const targetIdx = Number(el.dataset.catIndex);
      const fromIdx = meta.index;
      if (!Number.isNaN(targetIdx) && targetIdx !== fromIdx && targetIdx >= 0 && targetIdx < orderedRef.current.length) {
        const next = [...orderedRef.current];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, moved);
        meta.index = targetIdx;
        orderedRef.current = next;
        setOrderedCategories(next);
      }
    };

    const handlePointerUp = () => {
      if (dragHoldTimerRef.current) {
        window.clearTimeout(dragHoldTimerRef.current);
        dragHoldTimerRef.current = null;
      }
      const meta = dragMetaRef.current;
      if (meta?.active) {
        onReorderRef.current?.(orderedRef.current, entryTypeRef.current);
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
      dragMetaRef.current = null;
      draggingCatRef.current = null;
      setDraggingCat(null);
      cleanupDragListenersRef.current?.();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    cleanupDragListenersRef.current = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      cleanupDragListenersRef.current = null;
    };

    dragHoldTimerRef.current = window.setTimeout(() => {
      const meta = dragMetaRef.current;
      if (meta && !meta.active && meta.cat === cat) {
        meta.active = true;
        suppressClickRef.current = true;
        draggingCatRef.current = cat;
        setDraggingCat(cat);
      }
    }, 200);
  };

  // Handle Category Click -> Sets category & Opens Calculator (or Loan Taken source popup)
  const handleSelectCategory = (cat: string) => {
    setEntryCategory(cat);
    setLoanPopupError('');
    if (!calcDisplay || calcDisplay === '') {
      setCalcDisplay('0');
    }
    if (entryType === 'Income' && isLoanTakenCategory(cat)) {
      setTakeFromSavings(false);
      setRepayToSavings(false);
      setIsLoanSourcePopupOpen(true);
      return;
    }
    if (entryType === 'Expense' && isLoanRepayCategory(cat) && savingsSummary.outstandingLoan > 0) {
      setTakeFromSavings(false);
      setRepayToSavings(true);
      setIsCalculatorOpen(true);
      return;
    }
    setTakeFromSavings(false);
    setRepayToSavings(false);
    setIsCalculatorOpen(true);
  };

  // Calculator Keypad operations
  const handleKeyClick = (key: string) => {
    if (key === 'C') {
      setCalcDisplay('0');
      return;
    }
    if (key === 'DEL') {
      if (calcDisplay.length <= 1) {
        setCalcDisplay('0');
      } else {
        setCalcDisplay(calcDisplay.slice(0, -1));
      }
      return;
    }

    if (key === '✓') {
      handleSaveTransaction();
      return;
    }

    if (key === '=') {
      const res = evaluateExpression(calcDisplay);
      setCalcDisplay(String(res));
      return;
    }

    // Mathematical operators +, -, *, /
    if (['+', '-', '*', '/'].includes(key)) {
      const lastChar = calcDisplay.slice(-1);
      if (['+', '-', '*', '/'].includes(lastChar)) {
        setCalcDisplay(calcDisplay.slice(0, -1) + key);
      } else {
        setCalcDisplay(calcDisplay + key);
      }
      return;
    }

    // Number or dot
    if (calcDisplay === '0' && key !== '.') {
      setCalcDisplay(key);
    } else {
      if (key === '.') {
        const parts = calcDisplay.split(/[+\-*/]/);
        const lastPart = parts[parts.length - 1];
        if (lastPart.includes('.')) return;
      }
      if (calcDisplay.length < 15) {
        setCalcDisplay(calcDisplay + key);
      }
    }
  };

  const handleSaveTransaction = async () => {
    const evaluated = evaluateExpression(calcDisplay);
    if (evaluated > 0) {
      setCalcDisplay(String(evaluated));
    }

    if (evaluated > 0 && isSelectedLoanTaken && takeFromSavings) {
      setLoanPopupError('');
      setIsCalculatorOpen(false);
      setTakeFromSavings(false);
      setRepayToSavings(false);
      await onSubmit(evaluated, {
        savingsLoanAction: 'take',
        savingsLoanAmount: evaluated
      });
      return;
    }

    if (evaluated > 0 && isSelectedLoanRepay && repayToSavings && savingsSummary.outstandingLoan > 0) {
      const repayAmt = Math.min(evaluated, savingsSummary.outstandingLoan);
      setLoanPopupError('');
      setIsCalculatorOpen(false);
      setTakeFromSavings(false);
      setRepayToSavings(false);
      await onSubmit(evaluated, {
        savingsLoanAction: 'repay',
        savingsLoanAmount: repayAmt
      });
      return;
    }

    setLoanPopupError('');
    setIsCalculatorOpen(false);
    setTakeFromSavings(false);
    setRepayToSavings(false);
    await onSubmit(evaluated > 0 ? evaluated : undefined);
  };

  handleKeyClickRef.current = handleKeyClick;
  handleSaveTransactionRef.current = handleSaveTransaction;

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 pb-16 select-none pt-1 px-0.5 sm:px-3">
      {/* 1. Sleek Animated Type Selector Tabs: Expense | Income */}
      <div className="w-full max-w-md mx-auto bg-[#1B1F26]/95 border border-white/[0.09] p-1.5 rounded-2xl grid grid-cols-2 gap-1.5 shadow-lg shadow-black/20 relative overflow-hidden">
        <button
          type="button"
          onClick={() => {
            setEntryType('Expense');
            setEntryCategory('');
            setTakeFromSavings(false);
            setRepayToSavings(false);
            setLoanPopupError('');
          }}
          className={`relative py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors text-center cursor-pointer flex items-center justify-center gap-1.5 z-10 ${
            entryType === 'Expense' ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          {entryType === 'Expense' && (
            <m.div
              layoutId="entryTypeBg"
              className="absolute inset-0 bg-[#E04F33] rounded-xl shadow-sm z-[-1]"
              transition={{ type: 'spring' as const, stiffness: 450, damping: 32 }}
            />
          )}
          <span>{t('Expense', 'খরচ')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setEntryType('Income');
            setEntryCategory('');
            setTakeFromSavings(false);
            setRepayToSavings(false);
            setLoanPopupError('');
          }}
          className={`relative py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors text-center cursor-pointer flex items-center justify-center gap-1.5 z-10 ${
            entryType === 'Income' ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          {entryType === 'Income' && (
            <m.div
              layoutId="entryTypeBg"
              className="absolute inset-0 bg-[#0EA5E9] rounded-xl shadow-md z-[-1]"
              transition={{ type: 'spring' as const, stiffness: 450, damping: 32 }}
            />
          )}
          <span>{t('Income', 'আয়')}</span>
        </button>
      </div>

      {/* 2. Selected Category Card (shown only once a category is selected) */}
      {entryCategory && (
        <div className="w-full max-w-xl mx-auto">
          <div
            onClick={() => setIsCalculatorOpen(true)}
            className="bg-[#1B1F26]/95 border border-white/10 p-3.5 rounded-2xl shadow-lg shadow-black/25 flex items-center justify-between cursor-pointer hover:bg-[#222730] transition-colors active:scale-98"
          >
            <div className="flex items-center gap-3 min-w-0">
              {(() => {
                const selectedColor = resolveEntryCategoryColor(entryCategory);
                return (
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selectedColor
                      ? selectedColor.solidClass
                      : entryType === 'Expense' ? 'bg-[#E04F33] text-white' : 'bg-[#0EA5E9] text-white'
                  }`}>
                    <CategoryIcon category={entryCategory} size="md" />
                  </div>
                );
              })()}
              <div className="min-w-0">
                <span className="text-[9.5px] font-bold text-zinc-400 uppercase tracking-wider block">
                  {t('Selected Category', 'নির্বাচিত ক্যাটাগরি')}
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-zinc-100 truncate block leading-tight">
                  {cleanCategoryName(entryCategory, lang)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex flex-col items-end">
                <span className="text-[9.5px] font-bold text-zinc-400 uppercase">
                  {t('Amount', 'পরিমাণ')}
                </span>
                <span className={`text-lg sm:text-xl font-black tabular-nums ${
                  entryType === 'Expense' ? 'text-[#FF6B4A]' : 'text-sky-400'
                }`}>
                  {calcDisplay}
                </span>
              </div>
              <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-300 hover:bg-white/[0.12]">
                <Plus className="w-4 h-4" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Full-Width Aligned Single-Line Category Pills (Drag & Drop Reorderable) */}
      <div className="space-y-1.5">
        {draggingCat && (
          <div className="flex items-center justify-between px-1 text-[10px] text-zinc-400 font-medium">
            <span>{t('Drag over another category to move', 'অন্য ক্যাটাগরির উপর নিয়ে ছাড়ুন')}</span>
            <span className="text-amber-400 font-bold animate-pulse">
              {cleanCategoryName(draggingCat, lang)}
            </span>
          </div>
        )}

        <div
          key={entryType}
          className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-x-1.5 gap-y-3 sm:gap-x-2.5 sm:gap-y-3.5 pt-1 w-full"
        >
          {orderedCategories.map((cat, idx) => {
            const isSelected = entryCategory === cat;
            const isDragging = draggingCat === cat;
            const label = cleanCategoryName(cat, lang);
            const customColor = resolveEntryCategoryColor(cat);
            return (
              <m.button
                key={cat}
                layout={draggingCat ? 'position' : false}
                transition={{ duration: 0.12 }}
                data-cat-index={idx}
                data-no-pull-sync="true"
                type="button"
                style={{ touchAction: isDragging ? 'none' : 'manipulation' }}
                onContextMenu={e => e.preventDefault()}
                onPointerDown={e => handlePillPointerDown(e, cat, idx)}
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  handleSelectCategory(cat);
                }}
                className={`flex flex-col items-center justify-start px-1 py-1.5 rounded-xl transition-colors duration-100 cursor-grab active:cursor-grabbing select-none ${
                  draggingCat ? 'touch-none' : ''
                } ${
                  isDragging
                    ? 'bg-[#252A34] text-zinc-100 ring-2 ring-amber-400 scale-105 shadow-xl z-20 opacity-95'
                    : isSelected
                    ? (customColor ? customColor.ringClass : 'bg-white/15 text-white')
                    : 'bg-transparent hover:bg-white/[0.06] text-zinc-200 active:scale-95'
                }`}
              >
                <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center mb-1.5 pointer-events-none transition-colors border ${
                  isSelected
                    ? (customColor ? `${customColor.solidClass} border-transparent` : entryType === 'Expense' ? 'bg-[#E04F33] border-transparent text-white shadow-md' : 'bg-[#0EA5E9] border-transparent text-white shadow-md')
                    : (customColor ? `${customColor.bgClass} ${customColor.textClass} shadow-sm` : 'bg-[#1D2129]/85 border-white/10 text-zinc-200 shadow-sm')
                }`}>
                  <CategoryIcon category={cat} size="md" className="shrink-0 pointer-events-none" />
                </div>
                <span className={`text-[11px] sm:text-xs font-semibold text-center leading-tight tracking-tight line-clamp-2 break-words w-full pointer-events-none ${
                  customColor && !isSelected ? customColor.textClass : ''
                }`}>
                  {label}
                </span>
              </m.button>
            );
          })}

          {/* Plus / Add Category Button at the end */}
          <button
            type="button"
            onClick={onOpenCategoryManager}
            className="flex flex-col items-center justify-start px-1 py-1.5 rounded-xl bg-transparent hover:bg-amber-500/10 text-amber-400 hover:text-amber-300 transition-all duration-100 active:scale-95 cursor-pointer"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center mb-1.5">
              <Plus className="w-5 h-5 shrink-0 text-amber-400" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center leading-tight tracking-tight whitespace-nowrap">
              {t('Add', 'যোগ')}
            </span>
          </button>
        </div>
      </div>

      {/* 4. Centered Calculator Modal via ModalPortal */}
      <AnimatePresence>
        {isCalculatorOpen && (
          <ModalPortal>
            <m.div
              data-calc-modal="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-3 sm:p-4 select-none"
              onClick={() => setIsCalculatorOpen(false)}
            >
              <m.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="relative bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-md md:max-w-lg rounded-2xl p-4 sm:p-5 border border-white/10 shadow-2xl shadow-black/60 space-y-3 overflow-hidden z-10 max-h-[90vh] overflow-y-auto overscroll-contain"
                onClick={e => e.stopPropagation()}
              >
              {/* Header: Category + Date + Close */}
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {(() => {
                    const modalColor = resolveEntryCategoryColor(entryCategory);
                    return (
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        modalColor
                          ? modalColor.solidClass
                          : entryType === 'Expense' ? 'bg-[#E04F33] text-white' : 'bg-[#0EA5E9] text-white'
                      }`}>
                        <CategoryIcon category={entryCategory} size="md" />
                      </div>
                    );
                  })()}
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-extrabold text-zinc-100 truncate block max-w-[140px]">
                      {cleanCategoryName(entryCategory, lang)}
                    </span>
                    <span className={`text-[9.5px] font-black uppercase leading-none block ${
                      entryType === 'Expense' ? 'text-[#FF6B4A]' : 'text-sky-400'
                    }`}>
                      {entryType === 'Expense' ? t('Expense', 'খরচ') : t('Income', 'আয়')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 bg-white/[0.05] border border-white/10 rounded-xl px-2.5 py-1">
                    <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <input
                      type="date"
                      value={entryDate}
                      onChange={e => setEntryDate(e.target.value)}
                      className="bg-transparent text-xs font-bold text-zinc-100 focus:outline-none cursor-pointer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCalculatorOpen(false)}
                    className="w-7 h-7 flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Note input, Savings Loan Option & Amount Display */}
              <div className="space-y-2">
                {isSelectedLoanTaken && (
                  <label className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                    takeFromSavings
                      ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                      : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                  }`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={takeFromSavings}
                        onChange={e => {
                          setTakeFromSavings(e.target.checked);
                          setLoanPopupError('');
                        }}
                        className="w-4 h-4 rounded border-white/25 accent-emerald-400 cursor-pointer shrink-0"
                      />
                      <span className="font-bold truncate">
                        {t('Take from Savings', 'সেভিংস থেকে লোন')}
                      </span>
                    </div>
                    <span className="text-[10.5px] font-bold text-sky-300 tabular-nums shrink-0">
                      {t('Avail:', 'আছে:')} ৳{formatNumberLocale(Math.max(0, savingsSummary.totalSavingsBalance), lang)}
                    </span>
                  </label>
                )}

                {isSelectedLoanRepay && savingsSummary.outstandingLoan > 0 && (
                  <label className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                    repayToSavings
                      ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                      : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                  }`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={repayToSavings}
                        onChange={e => setRepayToSavings(e.target.checked)}
                        className="w-4 h-4 rounded border-white/25 accent-emerald-400 cursor-pointer shrink-0"
                      />
                      <span className="font-bold truncate">
                        {t('Adjust back to Savings', 'সেভিংস-এ ব্যালেন্স সমন্বয়')}
                      </span>
                    </div>
                    <span className="text-[10.5px] font-bold text-amber-300 tabular-nums shrink-0">
                      {t('Due:', 'বাকি:')} ৳{formatNumberLocale(savingsSummary.outstandingLoan, lang)}
                    </span>
                  </label>
                )}

                {loanPopupError && (
                  <p className="text-[11px] font-semibold text-rose-300 px-1">
                    {loanPopupError}
                  </p>
                )}

                <input
                  type="text"
                  value={entryNote}
                  onChange={e => setEntryNote(e.target.value)}
                  placeholder={t('Add note (optional)...', 'নোট লিখুন (ঐচ্ছিক)...')}
                  className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-100 font-semibold focus:outline-none focus:border-white/40 placeholder:text-zinc-500"
                />

                <div className="bg-white/[0.04] rounded-2xl px-3.5 py-2.5 border border-white/10 flex items-baseline justify-between">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                    {t('Amount', 'পরিমাণ')}
                  </span>
                  <div className="flex items-baseline gap-2">
                    {/[+\-*/]/.test(calcDisplay) && (
                      <span className="text-xs font-bold text-zinc-200 animate-fadeIn">
                        = {formatNumberLocale(evaluateExpression(calcDisplay), lang)}
                      </span>
                    )}
                    <span className={`text-2xl sm:text-3xl font-black tracking-tight tabular-nums ${
                      entryType === 'Expense' ? 'text-[#FF6B4A]' : 'text-sky-400'
                    }`}>
                      {calcDisplay}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4x4 Calculator Keypad with micro-interactions */}
              <div className="grid grid-cols-4 gap-1.5 bg-black/25 p-2 rounded-2xl border border-white/[0.08]">
                {['7', '8', '9', 'DEL', '4', '5', '6', '+', '1', '2', '3', '-', 'C', '0', '.', '✓'].map(key => {
                  const isSave = key === '✓';
                  const isAction = key === 'C' || key === 'DEL' || key === '+' || key === '-';

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleKeyClick(key)}
                      disabled={isSave && isSubmitting}
                      className={`h-11 sm:h-12 rounded-xl text-base font-extrabold transition-all active:scale-95 flex items-center justify-center cursor-pointer select-none ${
                        isSave
                          ? entryType === 'Expense'
                            ? 'bg-[#E04F33] hover:bg-[#c93e24] text-white shadow-sm'
                            : 'bg-[#0EA5E9] hover:bg-[#0284C7] text-white shadow-sm'
                          : key === 'C'
                          ? 'bg-rose-500/15 text-[#FF8066] border border-rose-500/25 hover:bg-rose-500/25'
                          : key === 'DEL'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25 hover:bg-amber-500/25'
                          : isAction
                          ? 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14] border border-white/10'
                          : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-100 border border-white/10 shadow-xs'
                      }`}
                    >
                      {key === 'DEL' ? (
                        <Delete className="w-4 h-4" />
                      ) : isSave ? (
                        <Check className="w-5 h-5 stroke-[3]" />
                      ) : (
                        key
                      )}
                    </button>
                  );
                })}
              </div>
            </m.div>
          </m.div>
        </ModalPortal>
      )}
      </AnimatePresence>

      {/* Small Extra Popup when clicking "Loan Taken" under Income */}
      <AnimatePresence>
        {isLoanSourcePopupOpen && (
          <ModalPortal>
            <m.div
              data-calc-modal="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 select-none"
              onClick={() => setIsLoanSourcePopupOpen(false)}
            >
              <m.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="relative bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[340px] rounded-2xl p-4 border border-white/12 shadow-2xl shadow-black/70 space-y-3"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                      <PiggyBank className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-white truncate">
                        {cleanCategoryName(entryCategory, lang) || t('Loan Taken', 'লোন নেওয়া')}
                      </h3>
                      <span className="text-[10.5px] font-semibold text-zinc-400 block">
                        {t('Choose loan source', 'লোনের উৎস নির্বাচন করুন')}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLoanSourcePopupOpen(false)}
                    className="w-7 h-7 flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 cursor-pointer shrink-0"
                    aria-label={t('Close', 'বন্ধ করুন')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded-xl bg-sky-500/12 border border-sky-500/20 px-2.5 py-2 text-center">
                    <span className="text-[9.5px] font-semibold text-sky-300/90 block leading-none">
                      {t('Available Savings', 'মোট সঞ্চয়')}
                    </span>
                    <span className="text-xs font-extrabold text-sky-300 tabular-nums block mt-1 leading-tight">
                      {savingsSummary.totalSavingsBalance < 0 ? '-' : ''}৳{formatNumberLocale(Math.abs(savingsSummary.totalSavingsBalance), lang)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-amber-500/12 border border-amber-500/20 px-2.5 py-2 text-center">
                    <span className="text-[9.5px] font-semibold text-amber-300/90 block leading-none">
                      {t('Savings Loan Due', 'সেভিংস লোন বাকি')}
                    </span>
                    <span className="text-xs font-extrabold text-amber-300 tabular-nums block mt-1 leading-tight">
                      ৳{formatNumberLocale(savingsSummary.outstandingLoan, lang)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-zinc-300 block">
                      {t('Loan Source', 'লোনের ধরন')}
                    </span>
                    <select
                      value={takeFromSavings ? 'savings' : 'external'}
                      onChange={e => {
                        setTakeFromSavings(e.target.value === 'savings');
                      }}
                      className="w-full h-9 rounded-xl px-2.5 bg-[#161A22] border border-white/12 text-xs font-semibold text-zinc-100 focus:outline-none focus:border-sky-400/50 cursor-pointer"
                    >
                      <option value="external">
                        {t('Regular Loan (Do not deduct Savings)', 'সাধারণ লোন (সেভিংস কমবে না)')}
                      </option>
                      <option value="savings">
                        {t('Take Loan from Savings', 'সেভিংস থেকে লোন নিন')}
                      </option>
                    </select>
                  </label>

                  <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                    takeFromSavings
                      ? 'bg-emerald-500/12 border-emerald-400/40'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]'
                  }`}>
                    <input
                      type="checkbox"
                      checked={takeFromSavings}
                      onChange={e => setTakeFromSavings(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-white/25 accent-emerald-400 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-zinc-100 block leading-tight">
                        {t('Take this loan from Savings', 'এই লোন সেভিংস থেকে নিন')}
                      </span>
                      <span className="text-[10.5px] text-zinc-400 block mt-0.5 leading-snug">
                        {t('Deducts from Total Savings without changing daily 365 Money Plant entries.', 'প্রতিদিনের মানি প্ল্যান্ট এন্ট্রি না বদলেই মোট সঞ্চয় থেকে কমবে।')}
                      </span>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsLoanSourcePopupOpen(false)}
                    className="h-9 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-xs font-bold cursor-pointer"
                  >
                    {t('Cancel', 'বাতিল')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLoanSourcePopupOpen(false);
                      setLoanPopupError('');
                      setIsCalculatorOpen(true);
                    }}
                    className="h-9 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-extrabold cursor-pointer active:scale-95 transition-transform"
                  >
                    {t('Continue', 'চালিয়ে যান')}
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

