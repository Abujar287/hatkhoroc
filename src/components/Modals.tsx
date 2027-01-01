import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Trash2,
  Edit3,
  UserPlus,
  User,
  Smartphone,
  Copy,
  CheckCheck,
  Tag,
  FileSpreadsheet,
  ArrowUpRight,
  Plus,
  GripVertical,
  Download,
  DoorOpen,
  Calculator as CalculatorIcon,
  Delete,
  Check,
  Eye,
  EyeOff,
  CheckCircle2,
  PackageCheck,
  RefreshCw,
  AlertTriangle,
  Camera
} from 'lucide-react';
import { Transaction, AppUser, TransactionType, AppTab, UserRole } from '../types';
import { APP_TABS_REGISTRY, getDefaultTabsForRole, normalizeUserTabs } from '../constants/tabs';
import { APP_THEMES, AppThemeId, getAppTheme } from '../constants/themes';
import { formatNumberLocale, formatDateShortDemo, normalizeDate, formatDayHeader, getMonthKeyFromLabel, getTodayIsoDate, isMonthMappingArrived } from '../utils/dateUtils';
import {
  CATEGORY_COLOR_PRESETS,
  CATEGORY_ICON_GROUPS,
  CategoryColorId,
  cleanCategoryName,
  DailyIconId,
  getIconMetaById,
  getSavedCategoryColorId,
  resolveCategoryIconId,
  saveCategoryColor,
  saveCategoryIcon
} from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import {
  buildVersionedApkFilename,
  forceAppUpdateRefresh,
  getAppLastUpdateTime,
  getDisplayAppVersion,
  getNativeInstalledInfo,
  getPreviousAppVersion,
  getLatestPushDateTime,
  recordPendingUpdateInstall,
  recordUpdateAcknowledged
} from '../utils/updateChecker';
import { CategoryIcon } from './CategoryIcon';
import { ModalPortal } from './ModalPortal';
export { ModalPortal };

// ========================================================
// 1. DAY DETAILS MODAL
// ========================================================
interface DayDetailsModalProps {
  dateStr: string | null;
  transactions: Transaction[];
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  isReadOnly?: boolean;
}

export const DayDetailsModal: React.FC<DayDetailsModalProps> = ({
  dateStr,
  transactions,
  onClose,
  onEdit,
  onDelete,
  lang,
  t,
  isReadOnly
}) => {
  const formattedHeaderDate = useMemo(() => {
    if (!dateStr) return '';
    return formatDayHeader(dateStr, lang);
  }, [dateStr, lang]);

  if (!dateStr) return null;

  const dayTransactions = transactions.filter(tx => normalizeDate(tx.date) === normalizeDate(dateStr));

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[360px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[85vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="text-[10px] sm:text-[11px] font-bold text-zinc-100 truncate">
              {formattedHeaderDate} ({dayTransactions.length} {t('Records', 'টি রেকর্ড')})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {dayTransactions.length === 0 ? (
          <p className="text-[10px] text-zinc-500 text-center py-4">
            {t('No records.', 'কোনো হিসাব নেই।')}
          </p>
        ) : (
          <div className="space-y-0.5 max-h-[50vh] overflow-y-auto pr-0.5">
            {dayTransactions.map((tx, idx) => {
              const isExpense = tx.type === 'Expense';
              return (
                <div
                  key={tx.id ? `day_tx_${tx.id}_${idx}` : `day_tx_idx_${idx}`}
                  className="flex items-center justify-between py-2 px-1.5 hover:bg-white/[0.05] rounded-xl transition-all group border border-transparent hover:border-white/10"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <CategoryIcon category={tx.category} withBadge size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-zinc-200 text-[11px] truncate">
                          {cleanCategoryName(tx.category, lang)}
                        </span>
                        {tx.isAutoArrear && (
                          <span className="text-[8.5px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30 shrink-0">
                            {t('Auto', 'অটো')}
                          </span>
                        )}
                      </div>
                      {tx.isAutoArrear && tx.note && (
                        <p className="text-[9.5px] text-zinc-400 truncate mt-0.5">
                          {tx.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-black text-[11px] tabular-nums ${isExpense ? 'text-expense' : 'text-income'}`}>
                      {isExpense ? '-' : ''}{formatNumberLocale(tx.value, lang)}
                    </span>
                    {!isReadOnly && !tx.isAutoArrear && (
                      <div className="flex items-center gap-1.5 ml-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEdit(tx);
                          }}
                          className="text-zinc-400 hover:text-white cursor-pointer active:scale-90 transition-colors"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onDelete(tx);
                          }}
                          className="text-zinc-400 hover:text-[#FF6B4A] cursor-pointer active:scale-90 transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 2. EDIT TRANSACTION MODAL
// ========================================================
interface EditTransactionModalProps {
  tx: Transaction | null;
  onClose: () => void;
  onSave: (updated: Transaction) => Promise<void>;
  expenseCategories: string[];
  incomeCategories: string[];
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = (props) => {
  if (!props.tx) return null;
  return <EditTransactionModalInner key={props.tx.id || `${props.tx.date}_${props.tx.category}_${props.tx.value}`} {...props} tx={props.tx} />;
};

const EditTransactionModalInner: React.FC<Omit<EditTransactionModalProps, 'tx'> & { tx: Transaction }> = ({
  tx,
  onClose,
  onSave,
  expenseCategories,
  incomeCategories,
  lang,
  t
}) => {
  const [type, setType] = useState<TransactionType>(tx.type);
  const [category, setCategory] = useState<string>(tx.category);
  const [date, setDate] = useState<string>(tx.date);
  const [amountInput, setAmountInput] = useState<string>(String(tx.value));
  const [note, setNote] = useState<string>(tx.note || '');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isCalcOpen, setIsCalcOpen] = useState<boolean>(false);

  const categories = type === 'Expense' ? expenseCategories : incomeCategories;

  // Live expression calculation (e.g. 40+30 or +30 automatically calculates 70)
  const evaluatedAmount = useMemo(() => {
    if (!amountInput) return 0;
    const trimmed = amountInput.trim();
    let exprToEvaluate = trimmed;
    if (trimmed.startsWith('+') || trimmed.startsWith('-') || trimmed.startsWith('*') || trimmed.startsWith('/')) {
      exprToEvaluate = `${tx.value}${trimmed}`;
    }
    return evaluateExpression(exprToEvaluate);
  }, [amountInput, tx.value]);

  const hasMathExpression = useMemo(() => {
    return /[+\-*/]/.test(amountInput);
  }, [amountInput]);

  const handleQuickAdd = (addVal: number) => {
    setAmountInput(prev => {
      const trimmed = prev.trim();
      if (!trimmed || trimmed === '0') return String(addVal);
      return `${trimmed}+${addVal}`;
    });
  };

  const handleKeyClick = (key: string) => {
    if (key === 'C') {
      setAmountInput('0');
      return;
    }
    if (key === 'DEL') {
      if (amountInput.length <= 1) {
        setAmountInput('0');
      } else {
        setAmountInput(amountInput.slice(0, -1));
      }
      return;
    }
    if (key === '✓') {
      const evalVal = evaluateExpression(amountInput);
      if (evalVal > 0) {
        setAmountInput(String(evalVal));
      }
      setIsCalcOpen(false);
      return;
    }
    if (key === '+' || key === '-') {
      if (amountInput.endsWith('+') || amountInput.endsWith('-')) {
        setAmountInput(amountInput.slice(0, -1) + key);
        return;
      }
    }
    if (amountInput === '0' && key !== '.') {
      setAmountInput(key);
    } else {
      if (key === '.') {
        const parts = amountInput.split(/[+\-*/]/);
        const lastPart = parts[parts.length - 1];
        if (lastPart.includes('.')) return;
      }
      if (amountInput.length < 15) {
        setAmountInput(amountInput + key);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalVal = evaluatedAmount > 0 ? evaluatedAmount : (parseFloat(amountInput) || tx.value);
    if (isNaN(finalVal) || finalVal <= 0) return;

    setIsSaving(true);
    await onSave({
      ...tx,
      type,
      category,
      date,
      value: finalVal,
      note
    });
    setIsSaving(false);
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[360px] rounded-2xl p-5 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[90vh] overflow-y-auto overscroll-contain my-auto space-y-4"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-white/10 text-white flex items-center justify-center border border-white/20">
                <Edit3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-zinc-100 leading-tight">
                  {t('Edit Transaction', 'লেনদেন এডিট')}
                </h3>
                <span className="text-[10px] text-zinc-400 font-medium">
                  {t('Update amount or category', 'টাকা বা ক্যাটাগরি পরিবর্তন করুন')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Type Selector Tabs */}
            <div className="grid grid-cols-2 gap-1 bg-white/[0.04] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setType('Expense');
                  if (expenseCategories.length > 0 && !expenseCategories.includes(category)) {
                    setCategory(expenseCategories[0]);
                  }
                }}
                className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  type === 'Expense'
                    ? 'bg-[#E04F33] text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {t('Expense', 'খরচ')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('Income');
                  if (incomeCategories.length > 0 && !incomeCategories.includes(category)) {
                    setCategory(incomeCategories[0]);
                  }
                }}
                className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  type === 'Income'
                    ? 'bg-[#0EA5E9] text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {t('Income', 'আয়')}
              </button>
            </div>

            {/* Smart Amount Field with Arithmetic & Calculator Modal Pop-up */}
            <div className="space-y-1.5 bg-white/[0.04] p-3 rounded-xl border border-white/[0.08]">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1">
                  <span>{t('Amount', 'টাকার পরিমাণ')}</span>
                  <span className="text-[9px] text-zinc-500 font-normal">({t('Click to open calculator', 'ক্যালকুলেটর ওপেন করতে ট্যাপ করুন')})</span>
                </label>
                {hasMathExpression && evaluatedAmount > 0 && (
                  <span className="text-[11px] font-extrabold text-white bg-white/10 px-2 py-0.5 rounded-md border border-white/20 animate-fadeIn">
                    = {formatNumberLocale(evaluatedAmount, lang)}
                  </span>
                )}
              </div>

              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCalcOpen(true)}
                  className="w-full text-left bg-black/30 border border-white/10 hover:border-white/40 rounded-xl px-3 py-2 text-lg font-black text-amber-300 tracking-tight cursor-pointer truncate tabular-nums transition-colors"
                >
                  {amountInput || '0'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsCalcOpen(true)}
                  className="px-3 py-2 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1 shadow-sm cursor-pointer active:scale-95 transition-colors"
                  title={t('Open Calculator', 'ক্যালকুলেটর খুলুন')}
                >
                  <CalculatorIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Arithmetic Sum Helper Pills */}
              <div className="flex items-center gap-1.5 pt-1 overflow-x-auto pb-0.5">
                <span className="text-[9px] font-bold text-zinc-400 uppercase shrink-0">
                  {t('Add:', 'যোগ:')}
                </span>
                {[10, 20, 50, 100, 500].map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleQuickAdd(val)}
                    className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 hover:border-white/40 text-[10px] font-bold text-zinc-200 active:scale-95 transition-all shrink-0 cursor-pointer"
                  >
                    +{val}
                  </button>
                ))}
              </div>
            </div>

            {/* Calculator Popup Overlay inside Edit Transaction */}
            {isCalcOpen && (
              <div className="fixed inset-0 z-[9999999] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-fadeIn">
                <div className="bg-[#1B1F26]/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 w-full max-w-xs shadow-2xl shadow-black/60 space-y-3 animate-modalSpring">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <span className="text-xs font-bold text-zinc-100 flex items-center gap-1">
                      <CalculatorIcon className="w-4 h-4 text-amber-400" />
                      {t('Calculator Keypad', 'ক্যালকুলেটর')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCalcOpen(false)}
                      className="p-1 text-zinc-400 hover:text-zinc-100 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Calculator Display */}
                  <div className="bg-black/35 border border-white/10 rounded-xl p-3 text-right">
                    <div className="text-[10px] text-zinc-400 font-semibold">
                      {/[+\-*/]/.test(amountInput) ? `Value = ${evaluateExpression(amountInput)}` : 'Amount'}
                    </div>
                    <div className="text-2xl font-black text-zinc-100 tabular-nums truncate">
                      {amountInput || '0'}
                    </div>
                  </div>

                  {/* Keypad Grid */}
                  <div className="grid grid-cols-4 gap-1.5 bg-white/[0.04] p-2 rounded-xl border border-white/[0.08]">
                    {['7', '8', '9', 'DEL', '4', '5', '6', '+', '1', '2', '3', '-', 'C', '0', '.', '✓'].map(k => {
                      const isSave = k === '✓';
                      const isAction = k === 'C' || k === 'DEL' || k === '+' || k === '-';

                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleKeyClick(k)}
                          className={`h-11 rounded-xl text-sm font-extrabold transition-all active:scale-95 flex items-center justify-center cursor-pointer select-none ${
                            isSave
                              ? 'bg-white hover:bg-zinc-200 text-zinc-950 shadow-sm'
                              : k === 'C'
                              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/25 hover:bg-rose-500/25'
                              : k === 'DEL'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25 hover:bg-amber-500/25'
                              : isAction
                              ? 'bg-white/10 text-white border border-white/20 hover:bg-white/20'
                              : 'bg-white/[0.07] hover:bg-white/[0.14] text-zinc-100 border border-white/10'
                          }`}
                        >
                          {k === 'DEL' ? <Delete className="w-4 h-4" /> : isSave ? <Check className="w-5 h-5 stroke-[3]" /> : k}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Category */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider ml-1">
                {t('Category', 'ক্যাটাগরি')}
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
              >
                {categories.map(c => (
                  <option key={c} value={c}>
                    {cleanCategoryName(c, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Date */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider ml-1">
                {t('Date', 'তারিখ')}
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
                required
              />
            </div>

            {/* Note */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider ml-1">
                {t('Note (Optional)', 'বিবরণ (ঐচ্ছিক)')}
              </label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t('Add description...', 'বিবরণ লিখুন...')}
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 placeholder:text-zinc-500"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex-2 py-2.5 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl font-bold text-xs transition-all shadow-sm cursor-pointer active:scale-98 flex items-center justify-center gap-1.5"
              >
                {isSaving ? (
                  <span>{t('Saving...', 'সেভ হচ্ছে...')}</span>
                ) : (
                  <span>
                    {t('Save Changes', 'সেভ করুন')} {evaluatedAmount > 0 ? `(${formatNumberLocale(evaluatedAmount, lang)})` : ''}
                  </span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};

// ========================================================
// 3. DELETE CONFIRMATION MODAL
// ========================================================
interface DeleteConfirmModalProps {
  tx: Transaction | null;
  onClose: () => void;
  onConfirm: (tx: Transaction) => Promise<void>;
  isDeleting: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  tx,
  onClose,
  onConfirm,
  isDeleting,
  lang,
  t
}) => {
  if (!tx) return null;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[320px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring text-center space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/25 flex items-center justify-center mx-auto">
          <Trash2 className="w-5 h-5" />
        </div>

        <div>
          <h3 className="text-xs font-bold text-zinc-100">
            {t('Delete Transaction?', 'লেনদেনটি মুছতে চান?')}
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            {cleanCategoryName(tx.category, lang)} · {formatNumberLocale(tx.value, lang)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-1.5 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-lg text-xs font-semibold cursor-pointer active:scale-95 transition-colors"
          >
            {t('Cancel', 'বাতিল')}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(tx)}
            disabled={isDeleting}
            className="py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer active:scale-95 transition-colors"
          >
            {isDeleting ? t('Deleting...', 'মুছছে...') : t('Yes, Delete', 'হ্যাঁ, মুছুন')}
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 4. CREATE USER MODAL
// ========================================================
interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (
    name: string,
    username: string,
    pass: string,
    role: UserRole,
    allowedTabs: AppTab[],
    isReadOnly: boolean,
    viewTargetTab?: string,
    assignedTheme?: AppThemeId
  ) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const CreateUserModal: React.FC<CreateUserModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <CreateUserModalInner {...props} />;
};

const CreateUserModalInner: React.FC<CreateUserModalProps> = ({
  onClose,
  onCreate,
  t
}) => {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [allowedTabs, setAllowedTabs] = useState<AppTab[]>(() => getDefaultTabsForRole('member'));
  const [assignedTheme, setAssignedTheme] = useState<AppThemeId | ''>('');
  const [isReadOnly, setIsReadOnly] = useState<boolean>(false);
  const [viewTargetTab, setViewTargetTab] = useState<string>('abujar287');
  const [error, setError] = useState('');

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setAllowedTabs(getDefaultTabsForRole(newRole));
    if (newRole === 'super_admin_2') {
      setIsReadOnly(true);
      setViewTargetTab('abujar287');
    } else {
      setIsReadOnly(false);
    }
  };

  const toggleTab = (tab: AppTab) => {
    setAllowedTabs(prev =>
      prev.includes(tab)
        ? (prev.length <= 1 ? prev : prev.filter(item => item !== tab))
        : [...prev, tab]
    );
  };

  const selectedThemePreview = useMemo(
    () => (assignedTheme ? getAppTheme(assignedTheme) : null),
    [assignedTheme]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !username.trim() || !password.trim()) {
      setError(t('Please fill all fields', 'সবগুলো তথ্য পূরণ করুন'));
      return;
    }
    if (allowedTabs.length === 0) {
      setError(t('Select at least one allowed tab', 'কমপক্ষে একটি ট্যাব নির্বাচন করুন'));
      return;
    }
    onCreate(
      name.trim(),
      username.trim().toLowerCase(),
      password.trim(),
      role,
      allowedTabs,
      isReadOnly,
      role === 'super_admin_2' ? 'abujar287' : viewTargetTab,
      assignedTheme || undefined
    );
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[350px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[88vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3">
          <div className="flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-white" />
            <h3 className="text-xs font-bold text-zinc-100">{t('Create New User', 'নতুন ব্যবহারকারী')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          {error && <div className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 text-[10px] border border-rose-500/25">{error}</div>}

          <div>
            <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">{t('Full Name', 'নাম')}</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">{t('Username', 'ইউজারনেম')}</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">{t('Password', 'পাসওয়ার্ড')}</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">{t('Role', 'রোল')}</label>
            <select
              value={role}
              onChange={e => handleRoleChange(e.target.value as any)}
              className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
            >
              <option value="super_admin">{t('Super Admin', 'সুপার অ্যাডমিন')}</option>
              <option value="super_admin_2">{t('Super Admin 2 (Viewer @abujar287)', 'সুপার অ্যাডমিন ২ (আবুজারের হিসাব দর্শক)')}</option>
              <option value="admin">{t('Admin', 'অ্যাডমিন')}</option>
              <option value="senior_member">{t('Senior Member', 'সিনিয়র মেম্বার')}</option>
              <option value="member">{t('Member', 'মেম্বার')}</option>
            </select>
          </div>

          {/* Assigned Default Theme */}
          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[10px] font-semibold text-zinc-300">
                {t('Assigned Theme', 'নির্ধারিত থিম')}
              </label>
              {selectedThemePreview && (
                <div className="flex items-center gap-1">
                  {selectedThemePreview.swatches.map((color, idx) => (
                    <span
                      key={idx}
                      className="w-2.5 h-2.5 rounded-full border border-white/25"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              )}
            </div>
            <select
              value={assignedTheme}
              onChange={e => setAssignedTheme((e.target.value || '') as AppThemeId | '')}
              className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
            >
              <option value="">{t('User Choice / Device Default', 'ব্যবহারকারীর পছন্দ / ডিফল্ট')}</option>
              {APP_THEMES.map(th => (
                <option key={th.id} value={th.id}>
                  {th.name}
                </option>
              ))}
            </select>
          </div>

          {/* Allowed Tabs Checkboxes (Synced from APP_TABS_REGISTRY) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-semibold text-zinc-300">
                {t('Tab Access Permissions', 'ট্যাব এক্সেস')}
              </label>
              <span className="text-[9px] font-semibold text-zinc-400 tabular-nums">
                {allowedTabs.length}/{APP_TABS_REGISTRY.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1.5 bg-white/[0.04] rounded-lg border border-white/[0.08] max-h-44 overflow-y-auto overscroll-contain">
              {APP_TABS_REGISTRY.map(tabItem => {
                const checked = allowedTabs.includes(tabItem.id);
                return (
                  <label
                    key={tabItem.id}
                    className="flex items-center gap-1.5 p-1 rounded select-none text-[10px] transition-colors hover:bg-white/[0.06] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTab(tabItem.id)}
                      className="rounded border-white/20 bg-black/40 accent-white text-white focus:ring-0 cursor-pointer w-3 h-3 shrink-0"
                    />
                    <span className="text-zinc-200 font-medium truncate">
                      {t(tabItem.labelEn, tabItem.labelBn)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Read Only Toggle */}
          <div>
            <label className="flex items-center gap-2 p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isReadOnly}
                onChange={e => setIsReadOnly(e.target.checked)}
                className="rounded border-white/20 bg-black/40 accent-white text-white focus:ring-0 cursor-pointer w-3.5 h-3.5"
              />
              <span className="text-[10px] font-medium text-zinc-200">
                {t('Read-Only Access', 'শুধুমাত্র পড়তে পারবে')}
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="w-full py-2 bg-white hover:bg-zinc-200 text-zinc-950 rounded-lg font-bold shadow-sm cursor-pointer mt-2 active:scale-98 text-xs transition-colors"
          >
            {t('Create User Account', 'অ্যাকাউন্ট তৈরি করুন')}
          </button>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 5. DELETE USER CONFIRMATION MODAL
// ========================================================
interface DeleteUserModalProps {
  user: AppUser | null;
  onClose: () => void;
  onConfirm: (user: AppUser) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const DeleteUserModal: React.FC<DeleteUserModalProps> = ({
  user,
  onClose,
  onConfirm,
  lang,
  t
}) => {
  if (!user) return null;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[320px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring text-center space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/25 flex items-center justify-center mx-auto">
          <Trash2 className="w-5 h-5" />
        </div>

        <div>
          <h3 className="text-xs font-bold text-zinc-100">
            {t('Delete User Account?', 'ইউজার ডিলিট করতে চান?')}
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            @{user.username} ({user.displayName})
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-1.5 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-lg text-xs font-semibold cursor-pointer active:scale-95 transition-colors"
          >
            {t('Cancel', 'বাতিল')}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(user)}
            className="py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer active:scale-95 transition-colors"
          >
            {t('Yes, Delete', 'হ্যাঁ, মুছুন')}
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 6. ADD CATEGORY MODAL
// ========================================================
interface AddCategoryModalProps {
  isOpen: boolean;
  type: TransactionType;
  onClose: () => void;
  onAdd: (catName: string, type: TransactionType) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const AddCategoryModal: React.FC<AddCategoryModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <AddCategoryModalInner key={props.type} {...props} />;
};

const AddCategoryModalInner: React.FC<AddCategoryModalProps> = ({
  type,
  onClose,
  onAdd,
  lang,
  t
}) => {
  const [name, setName] = useState('');
  const [selectedIconId, setSelectedIconId] = useState<DailyIconId>('wallet_cash');
  const [selectedColorId, setSelectedColorId] = useState<CategoryColorId>('auto');
  const [hasManualIcon, setHasManualIcon] = useState(false);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!hasManualIcon && val.trim()) {
      setSelectedIconId(resolveCategoryIconId(val));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanName = cleanCategoryName(name.trim(), lang) || name.trim();
    saveCategoryIcon(cleanName, selectedIconId);
    saveCategoryColor(cleanName, selectedColorId);
    onAdd(cleanName, type);
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-2.5 sm:p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-lg sm:max-w-2xl rounded-2xl p-3.5 sm:p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[94vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Tag className={`w-4 h-4 ${type === 'Expense' ? 'text-[#FF6B4A]' : 'text-emerald-400'}`} />
            <h3 className="text-xs font-bold text-zinc-100 flex items-center gap-1.5">
              <span>{t('Add New Category', 'নতুন ক্যাটাগরি যোগ')}</span>
              <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                type === 'Expense'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              }`}>
                {type === 'Expense' ? t('Expense', 'খরচ') : t('Income', 'আয়')}
              </span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          {/* Category Name + Live Icon/Color Preview */}
          <div className="flex items-center gap-2.5">
            <CategoryIcon iconId={selectedIconId} colorId={selectedColorId} withBadge size="md" />
            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={name}
                onChange={e => handleNameChange(e.target.value)}
                placeholder={t('Category Name (e.g., Room Rent, Bajar, Electricity)', 'ক্যাটাগরির নাম (যেমন: রুম ভাড়া, বাজার, বিদ্যুৎ)')}
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:bg-black/45 focus:border-white/40"
                required
                autoFocus
              />
            </div>
          </div>

          {/* Category Input Color Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
            <span className="text-[10.5px] font-bold text-zinc-300">
              {t('Input Color:', 'ইনপুট কালার:')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_COLOR_PRESETS.map(preset => {
                const isSelected = selectedColorId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={lang === 'bn' ? preset.bnLabel : preset.label}
                    aria-label={lang === 'bn' ? preset.bnLabel : preset.label}
                    onClick={() => setSelectedColorId(preset.id)}
                    className={`w-5 h-5 rounded-full transition-all cursor-pointer flex items-center justify-center ${preset.swatchClass} ${
                      isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1B1F26] scale-110' : 'opacity-80 hover:opacity-100 hover:scale-105'
                    }`}
                  >
                    {isSelected && <Check className={`w-2.5 h-2.5 stroke-[3] ${preset.id === 'zinc' || preset.id === 'amber' || preset.id === 'cyan' ? 'text-zinc-950' : 'text-white'}`} />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact 1-Page Category-Wise Icon Library (9 Cards, 3x3 Grid) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider">
                {t('Category-Wise Icon Library', 'ক্যাটাগরি ভিত্তিক আইকন লাইব্রেরি')}
              </label>
              <span className="text-[10px] font-semibold text-zinc-200">
                {(() => {
                  const meta = getIconMetaById(selectedIconId);
                  return lang === 'bn' ? meta.bnLabel : meta.label;
                })()}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1.5 rounded-xl bg-white/[0.02] border border-white/[0.07]">
              {CATEGORY_ICON_GROUPS.map(group => (
                <div
                  key={group.id}
                  className="rounded-lg bg-[#131720]/90 border border-white/[0.07] p-1.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <p className="text-[9.5px] font-bold text-zinc-200 truncate leading-tight">
                      {lang === 'bn' ? group.titleBn : group.titleEn}
                    </p>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {group.iconIds.map(id => {
                      const item = getIconMetaById(id);
                      const isSelected = selectedIconId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          title={lang === 'bn' ? item.bnLabel : item.label}
                          aria-label={lang === 'bn' ? item.bnLabel : item.label}
                          onClick={() => {
                            setSelectedIconId(id);
                            setHasManualIcon(true);
                          }}
                          className={`h-7 flex items-center justify-center rounded-md border transition-all cursor-pointer active:scale-95 ${
                            isSelected
                              ? 'bg-white/20 border-white text-white ring-1 ring-white/50'
                              : 'bg-white/[0.03] border-white/[0.08] hover:border-white/35 text-zinc-300 hover:bg-white/[0.08]'
                          }`}
                          data-theme-active-pill={isSelected ? 'true' : undefined}
                        >
                          <CategoryIcon iconId={id} size="xs" className={isSelected ? 'text-white' : item.textClass} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className={`w-full py-2.5 rounded-xl font-bold shadow-sm cursor-pointer active:scale-98 text-xs transition-all ${
              type === 'Expense'
                ? 'bg-[#E04F33] hover:bg-[#c93e24] text-white'
                : 'bg-[#0EA5E9] hover:bg-[#0284C7] text-white'
            }`}
          >
            {type === 'Expense'
              ? t('Add Expense Category', 'খরচ ক্যাটাগরি যোগ করুন')
              : t('Add Income Category', 'আয় ক্যাটাগরি যোগ করুন')}
          </button>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 7. MOBILE APP QR & INSTALL MODAL
// ========================================================
interface MobileInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  onInstall: () => Promise<boolean>;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const MobileInstallModal: React.FC<MobileInstallModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <MobileInstallModalInner {...props} />;
};

const MobileInstallModalInner: React.FC<MobileInstallModalProps> = ({
  onClose,
  isInstallable,
  onInstall,
  t
}) => {
  const [copied, setCopied] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(window.location.origin);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[340px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring text-xs space-y-3 max-h-[88vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="হাত খরচ Logo" className="w-6 h-6 rounded-lg object-cover shadow-sm border border-white/15" />
            <div>
              <h3 className="text-xs font-bold text-zinc-100">হাত খরচ</h3>
              <p className="text-[9px] text-zinc-400">{t('Install App', 'অ্যাপ ইনস্টল করুন')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* App Banner Card */}
        <div className="p-3 bg-white/[0.04] rounded-xl border border-white/[0.08] flex items-center gap-3">
          <div className="w-12 h-12 aspect-square rounded-full overflow-hidden shrink-0 shadow-sm border border-white/15 bg-black/30 flex items-center justify-center p-0.5">
            <img src="/logo.png" alt="হাত খরচ" className="w-full h-full object-contain aspect-square" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-zinc-100 truncate">হাত খরচ</h4>
            <p className="text-[10px] text-zinc-400 leading-tight mt-0.5">
              {t('Smart Expense & Task Reminder Tracker', 'স্মার্ট হাত খরচ, টাস্ক রিমাইন্ডার ও বাজেট ট্র্যাকার')}
            </p>
          </div>
        </div>

        {/* QR Code */}
        <div className="p-2.5 bg-white/[0.04] border border-white/[0.08] rounded-xl flex flex-col items-center justify-center">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(window.location.origin)}`}
            alt="হাত খরচ App QR Code"
            className="w-28 h-28 rounded-lg bg-white p-1 border border-white/20"
          />
          <span className="text-[10px] font-bold text-zinc-300 mt-1.5">
            {t('Scan with Camera', 'ক্যামেরা দিয়ে স্ক্যান করুন')}
          </span>
        </div>

        {/* Install Button (Always visible) */}
        <button
          type="button"
          onClick={async () => {
            if (isInstallable) {
              const success = await onInstall();
              if (success) {
                onClose();
                return;
              }
            }
            setShowManualGuide(true);
          }}
          className="w-full py-3 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 text-sm transition-all"
        >
          <Smartphone className="w-4 h-4" />
          <span>{t('Install হাত খরচ Now', 'হাত খরচ ইন্সটল করুন')}</span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full py-2.5 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 text-xs transition-all border border-white/10"
        >
          {copied ? <CheckCheck className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5 text-zinc-400" />}
          <span>{copied ? t('Copied Link!', 'লিংক কপি হয়েছে!') : t('Copy হাত খরচ Link', ' হাত খরচ লিংক কপি করুন')}</span>
        </button>

        <div className={`p-2.5 rounded-xl border text-[10px] space-y-0.5 ${
          showManualGuide ? 'bg-white/10 border-white/25 text-zinc-100' : 'bg-white/[0.04] border-white/[0.08] text-zinc-400'
        }`}>
          <b className="text-zinc-100 block">{t('Instructions:', 'ইন্সটল পদ্ধতি:')}</b>
          <p>
            {t(
              '1. Open link in Chrome or Safari. 2. Tap Menu (⋮ or Share) > "Install App" or "Add to Home screen".',
              '১. Chrome বা Safari এ খুলুন। ২. মেনু (⋮) > "Install App" বা "Add to Home screen" দিন।'
            )}
          </p>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 8. EDIT PROFILE MODAL
// ========================================================
interface EditProfileModalProps {
  user: AppUser | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    displayName: string,
    newPass?: string,
    role?: UserRole,
    allowedTabs?: AppTab[],
    isReadOnly?: boolean,
    assignedTheme?: AppThemeId | ''
  ) => void;
  isAdmin?: boolean;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = (props) => {
  if (!props.isOpen || !props.user) return null;
  return <EditProfileModalInner key={props.user.username} {...props} user={props.user} />;
};

const EditProfileModalInner: React.FC<Omit<EditProfileModalProps, 'user'> & { user: AppUser }> = ({
  user,
  onClose,
  onSave,
  isAdmin = false,
  t
}) => {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [password, setPassword] = useState(user.password);
  const [role, setRole] = useState<UserRole>(user.role || 'member');
  const [allowedTabs, setAllowedTabs] = useState<AppTab[]>(() =>
    normalizeUserTabs(user.role, user.username, user.allowedTabs, user.tabSchemaVersion)
  );
  const [assignedTheme, setAssignedTheme] = useState<AppThemeId | ''>(() => user.assignedTheme || '');
  const [isReadOnly, setIsReadOnly] = useState<boolean>(() => {
    if (user.isReadOnly !== undefined) return user.isReadOnly;
    return user.role === 'super_admin_2';
  });

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setAllowedTabs(getDefaultTabsForRole(newRole, user.username));
    setIsReadOnly(newRole === 'super_admin_2');
  };

  const toggleTab = (tab: AppTab) => {
    setAllowedTabs(prev => {
      if (prev.includes(tab)) {
        if (prev.length <= 1) return prev;
        return prev.filter(item => item !== tab);
      } else {
        return [...prev, tab];
      }
    });
  };

  const selectedThemePreview = useMemo(
    () => (assignedTheme ? getAppTheme(assignedTheme) : null),
    [assignedTheme]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    onSave(
      displayName.trim(),
      password.trim(),
      role,
      allowedTabs,
      isReadOnly,
      isAdmin ? assignedTheme : undefined
    );
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[350px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[88vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3">
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-white" />
            <h3 className="text-xs font-bold text-zinc-100">{t('Edit Profile', 'প্রোফাইল এডিট')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          <div>
            <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">
              {t('Display Name', 'নাম')}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">
              {t('Username', 'ইউজারনেম')}
            </label>
            <input
              type="text"
              value={user.username}
              disabled
              className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">
              {t('Password', 'পাসওয়ার্ড')}
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
              required
            />
          </div>

          {/* Assigned Default Theme for Admin */}
          {isAdmin && (
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="text-[10px] font-semibold text-zinc-300">
                  {t('Assigned Theme', 'নির্ধারিত থিম')}
                </label>
                {selectedThemePreview && (
                  <div className="flex items-center gap-1">
                    {selectedThemePreview.swatches.map((color, idx) => (
                      <span
                        key={idx}
                        className="w-2.5 h-2.5 rounded-full border border-white/25"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                )}
              </div>
              <select
                value={assignedTheme}
                onChange={e => setAssignedTheme((e.target.value || '') as AppThemeId | '')}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
              >
                <option value="">{t('User Choice / Device Default', 'ব্যবহারকারীর পছন্দ / ডিফল্ট')}</option>
                {APP_THEMES.map(th => (
                  <option key={th.id} value={th.id}>
                    {th.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Role and Permissions for Admin */}
          {isAdmin && user.username !== 'abujar287' && (
            <>
              <div>
                <label className="text-[10px] font-semibold text-zinc-300 block mb-0.5">
                  {t('Role', 'রোল')}
                </label>
                <select
                  value={role}
                  onChange={e => handleRoleChange(e.target.value as UserRole)}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
                >
                  <option value="super_admin">{t('Super Admin', 'সুপার অ্যাডমিন')}</option>
                  <option value="super_admin_2">{t('Super Admin 2 (Viewer @abujar287)', 'সুপার অ্যাডমিন ২ (আবুজারের হিসাব দর্শক)')}</option>
                  <option value="admin">{t('Admin', 'অ্যাডমিন')}</option>
                  <option value="senior_member">{t('Senior Member', 'সিনিয়র মেম্বার')}</option>
                  <option value="member">{t('Member', 'মেম্বার')}</option>
                </select>
              </div>

              {/* Allowed Tabs (Synced from APP_TABS_REGISTRY) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-semibold text-zinc-300">
                    {t('Tab Access Permissions', 'ট্যাব এক্সেস')}
                  </label>
                  <span className="text-[9px] font-semibold text-zinc-400 tabular-nums">
                    {allowedTabs.length}/{APP_TABS_REGISTRY.length}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1.5 bg-white/[0.04] rounded-lg border border-white/[0.08] max-h-44 overflow-y-auto overscroll-contain">
                  {APP_TABS_REGISTRY.map(tabItem => {
                    const checked = allowedTabs.includes(tabItem.id);
                    return (
                      <label
                        key={tabItem.id}
                        className="flex items-center gap-1.5 p-1 rounded select-none text-[10px] transition-colors hover:bg-white/[0.06] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTab(tabItem.id)}
                          className="rounded border-white/20 bg-black/40 accent-white text-white focus:ring-0 cursor-pointer w-3 h-3 shrink-0"
                        />
                        <span className="text-zinc-200 font-medium truncate">
                          {t(tabItem.labelEn, tabItem.labelBn)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            className="w-full py-2 bg-white hover:bg-zinc-200 text-zinc-950 rounded-lg font-bold shadow-sm cursor-pointer mt-2 active:scale-98 text-xs transition-colors"
          >
            {t('Save Changes', 'সেভ করুন')}
          </button>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 9. CATEGORY DETAILS MODAL (POPUP WHEN TAPPING A CATEGORY)
// ========================================================
export { CategoryDetailsModal } from './CategoryDetailsModal';
export type { CategoryDetailsModalProps } from './CategoryDetailsModal';

// ========================================================
// 10. GOOGLE APPS SCRIPT CODE MODAL
// ========================================================
interface AppsScriptModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const AppsScriptModal: React.FC<AppsScriptModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <AppsScriptModalInner {...props} />;
};

const AppsScriptModalInner: React.FC<AppsScriptModalProps> = ({
  onClose,
  t
}) => {
  const [copied, setCopied] = useState(false);
  const [appsScriptCode, setAppsScriptCode] = useState<string>('');

  useEffect(() => {
    let active = true;
    import('../constants/appsScriptCode')
      .then(mod => {
        if (active) setAppsScriptCode(mod.GOOGLE_APPS_SCRIPT_CODE_V7);
      })
      .catch(() => {
        if (active) setAppsScriptCode('');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = () => {
    if (!appsScriptCode) return;
    navigator.clipboard.writeText(appsScriptCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[400px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[88vh] overflow-y-auto overscroll-contain space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-white" />
            <h3 className="text-xs font-bold text-zinc-100">
              {t('Apps Script Backend Code', 'অ্যাপস স্ক্রিপ্ট কোড')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] cursor-pointer border border-white/10 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Warning Banner */}
        <div className="p-2.5 bg-amber-500/10 rounded-xl border border-amber-500/25 text-[11px] text-amber-200 font-medium space-y-1">
          <p className="font-extrabold flex items-center gap-1 text-amber-300">
            <span>⚠️</span> {t('Apps Script v7.5 (Unified Multi-User + 3M Forecast):', 'অ্যাপস স্ক্রিপ্ট v৭.৫ (ইউজার প্রতি একক ট্যাব + ৩ মাসের পূর্বাভাস):')}
          </p>
          <p className="text-[10px] leading-snug text-amber-200/90">
            {t(
              '1. Click Copy Code below. 2. In Google Sheet, go to Extensions > Apps Script and replace Code.gs. 3. (Optional) Run setupSheet or syncNonAdminForecastTabs once to backfill default Next 3 Month Forecast tabs. 4. Click Deploy > Manage Deployments > Edit (New version) > Deploy.',
              '১. নিচের কোডটি কপি করুন। ২. গুগল শিটের Extensions > Apps Script-এ গিয়ে Code.gs রিপ্লেস করুন। ৩. (ঐচ্ছিক) পুরোনো ইউজারদের ট্যাব আপডেট করতে setupSheet বা syncNonAdminForecastTabs রান করুন। ৪. Deploy > Manage Deployments > Edit (New version) > Deploy করুন।'
            )}
          </p>
        </div>

        <div className="relative">
          <pre className="p-2.5 rounded-xl bg-black/50 border border-white/10 text-[10px] font-mono text-zinc-200 overflow-x-auto max-h-48 no-scrollbar">
            {appsScriptCode || t('Loading Apps Script code...', 'অ্যাপস স্ক্রিপ্ট কোড লোড হচ্ছে...')}
          </pre>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          disabled={!appsScriptCode}
          className="w-full py-2 bg-white hover:bg-zinc-200 disabled:opacity-50 text-zinc-950 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-98 text-xs transition-colors"
        >
          {copied ? <CheckCheck className="w-3.5 h-3.5 text-zinc-950" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? t('Copied!', 'কপি হয়েছে!') : t('Copy Code', 'কোড কপি করুন')}</span>
        </button>
      </div>
    </div>
    </ModalPortal>
  );
};

// ========================================================
// 11. CATEGORY MANAGER MODAL (Move, Edit, Delete, Add)
// ========================================================
interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  expenseCategories: string[];
  incomeCategories: string[];
  onUpdateCategories: (newCats: string[], type: TransactionType) => void;
  onOpenAddModal: (type: TransactionType) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <CategoryManagerModalInner {...props} />;
};

const CategoryManagerModalInner: React.FC<CategoryManagerModalProps> = ({
  onClose,
  expenseCategories,
  incomeCategories,
  onUpdateCategories,
  onOpenAddModal,
  lang,
  t
}) => {
  const [activeType, setActiveType] = useState<TransactionType>('Expense');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editIconId, setEditIconId] = useState<DailyIconId>('wallet_cash');
  const [editColorId, setEditColorId] = useState<CategoryColorId>('auto');
  const [warningMsg, setWarningMsg] = useState('');

  const categories = activeType === 'Expense' ? expenseCategories : incomeCategories;
  const [orderedCats, setOrderedCats] = useState<string[]>(categories);
  const [draggingCat, setDraggingCat] = useState<string | null>(null);
  const orderedRef = React.useRef<string[]>(orderedCats);
  const draggingCatRef = React.useRef<string | null>(null);
  const listContainerRef = React.useRef<HTMLDivElement | null>(null);
  const dragMetaRef = React.useRef<{
    active: boolean;
    cat: string;
    index: number;
    startX: number;
    startY: number;
    pointerType: string;
  } | null>(null);
  const dragHoldTimerRef = React.useRef<number | null>(null);
  const onUpdateRef = React.useRef(onUpdateCategories);
  const activeTypeRef = React.useRef(activeType);

  useEffect(() => {
    onUpdateRef.current = onUpdateCategories;
  }, [onUpdateCategories]);

  useEffect(() => {
    activeTypeRef.current = activeType;
  }, [activeType]);

  useEffect(() => {
    if (!draggingCatRef.current) {
      setOrderedCats(categories);
      orderedRef.current = categories;
    }
  }, [categories, activeType]);

  useEffect(() => {
    if (!draggingCat) return;
    const preventScroll = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchmove', preventScroll, { passive: false });
    return () => window.removeEventListener('touchmove', preventScroll);
  }, [draggingCat]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const meta = dragMetaRef.current;
      if (!meta) return;

      if (!meta.active) {
        const dist = Math.hypot(e.clientX - meta.startX, e.clientY - meta.startY);
        if (meta.pointerType === 'mouse' && dist > 5) {
          if (dragHoldTimerRef.current) {
            window.clearTimeout(dragHoldTimerRef.current);
            dragHoldTimerRef.current = null;
          }
          meta.active = true;
          draggingCatRef.current = meta.cat;
          setDraggingCat(meta.cat);
        } else if (meta.pointerType !== 'mouse' && dist > 10) {
          if (dragHoldTimerRef.current) {
            window.clearTimeout(dragHoldTimerRef.current);
            dragHoldTimerRef.current = null;
          }
          dragMetaRef.current = null;
          return;
        } else {
          return;
        }
      }

      // Auto-scroll modal list near top/bottom edge while dragging
      const container = listContainerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        if (e.clientY < rect.top + 36) {
          container.scrollTop -= 8;
        } else if (e.clientY > rect.bottom - 36) {
          container.scrollTop += 8;
        }
      }

      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-mgr-cat-index]') as HTMLElement | null;
      if (!el) return;
      const targetIdx = Number(el.dataset.mgrCatIndex);
      const fromIdx = meta.index;
      if (!Number.isNaN(targetIdx) && targetIdx !== fromIdx && targetIdx >= 0 && targetIdx < orderedRef.current.length) {
        const next = [...orderedRef.current];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, moved);
        meta.index = targetIdx;
        orderedRef.current = next;
        setOrderedCats(next);
      }
    };

    const handlePointerUp = () => {
      if (dragHoldTimerRef.current) {
        window.clearTimeout(dragHoldTimerRef.current);
        dragHoldTimerRef.current = null;
      }
      const meta = dragMetaRef.current;
      if (meta?.active) {
        onUpdateRef.current(orderedRef.current, activeTypeRef.current);
      }
      dragMetaRef.current = null;
      draggingCatRef.current = null;
      setDraggingCat(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const handleRowPointerDown = (e: React.PointerEvent, cat: string, index: number) => {
    if (editingIndex !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, input, textarea, select')) return;

    if (dragHoldTimerRef.current) {
      window.clearTimeout(dragHoldTimerRef.current);
      dragHoldTimerRef.current = null;
    }

    dragMetaRef.current = {
      active: false,
      cat,
      index,
      startX: e.clientX,
      startY: e.clientY,
      pointerType: e.pointerType
    };

    dragHoldTimerRef.current = window.setTimeout(() => {
      const meta = dragMetaRef.current;
      if (meta && !meta.active && meta.cat === cat) {
        meta.active = true;
        draggingCatRef.current = cat;
        setDraggingCat(cat);
      }
    }, 180);
  };

  const handleStartEdit = (cat: string, index: number) => {
    setWarningMsg('');
    setEditingIndex(index);
    setEditValue(cat);
    setEditIconId(resolveCategoryIconId(cat));
    setEditColorId(getSavedCategoryColorId(cat));
  };

  const handleSaveEdit = (index: number) => {
    const trimmed = editValue.trim();
    if (!trimmed) {
      setWarningMsg(t('Category name cannot be empty.', 'ক্যাটাগরির নাম খালি রাখা যাবে না।'));
      return;
    }
    const cats = [...orderedCats];
    cats[index] = trimmed;
    saveCategoryIcon(trimmed, editIconId);
    saveCategoryColor(trimmed, editColorId);
    setOrderedCats(cats);
    orderedRef.current = cats;
    onUpdateCategories(cats, activeType);
    setEditingIndex(null);
    setWarningMsg('');
  };

  const handleDelete = (cat: string) => {
    if (orderedCats.length <= 1) {
      setWarningMsg(t('At least one category is required.', 'কমপক্ষে একটি ক্যাটাগরি থাকা আবশ্যক।'));
      return;
    }
    setWarningMsg('');
    setEditingIndex(null);
    const cats = orderedCats.filter(c => c !== cat);
    setOrderedCats(cats);
    orderedRef.current = cats;
    onUpdateCategories(cats, activeType);
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-lg sm:max-w-xl rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[88vh] flex flex-col my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3 shrink-0">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-white" />
              <h3 className="text-xs font-bold text-zinc-100 uppercase">
                {t('Manage Categories', 'ক্যাটাগরি ম্যানেজমেন্ট')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] cursor-pointer border border-white/10 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Type Tab Selector */}
          <div className="flex items-center bg-white/[0.04] p-1 rounded-xl mb-2.5 shrink-0 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setActiveType('Expense');
                setEditingIndex(null);
                setWarningMsg('');
              }}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeType === 'Expense' ? 'bg-[#E04F33] text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t('Expense Categories', 'খরচের ক্যাটাগরি')} ({expenseCategories.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveType('Income');
                setEditingIndex(null);
                setWarningMsg('');
              }}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeType === 'Income' ? 'bg-[#0EA5E9] text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t('Income Categories', 'আয়ের ক্যাটাগরি')} ({incomeCategories.length})
            </button>
          </div>

          <div className="flex items-center justify-between px-1 mb-2 text-[10px] text-zinc-400 font-medium shrink-0">
            <span>
              {draggingCat
                ? t('Drag up or down to reorder', 'উপরে বা নিচে টেনে সাজান')
                : t('Hold & drag any category to reorder', 'যেকোনো ক্যাটাগরি চেপে ধরে ড্র্যাগ করুন')}
            </span>
            {draggingCat && (
              <span className="text-amber-300 font-bold animate-pulse truncate max-w-[140px]">
                {cleanCategoryName(draggingCat, lang)}
              </span>
            )}
          </div>

          {warningMsg && (
            <div className="mb-2 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/25 text-[11px] font-semibold text-rose-300 shrink-0">
              {warningMsg}
            </div>
          )}

          {/* List of Categories with Press & Hold Drag Reorder, Edit, Remove */}
          <div
            ref={listContainerRef}
            className="flex-1 overflow-y-auto space-y-1.5 pr-1 mb-3 select-none"
          >
            {orderedCats.map((cat, idx) => {
              const isEditing = editingIndex === idx;
              const isDragging = draggingCat === cat;
              return (
                <div
                  key={cat}
                  data-mgr-cat-index={idx}
                  onContextMenu={e => e.preventDefault()}
                  onPointerDown={e => handleRowPointerDown(e, cat, idx)}
                  style={{ touchAction: isDragging ? 'none' : 'pan-y' }}
                  className={`p-2 rounded-xl border text-xs space-y-2 transition-all select-none ${
                    isDragging
                      ? 'bg-amber-500/15 border-amber-400 ring-2 ring-amber-400/40 scale-[1.02] shadow-lg z-20 relative'
                      : 'bg-white/[0.04] border-white/[0.08] hover:border-white/30 cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div
                        className={`p-0.5 rounded border shrink-0 ${
                          isDragging
                            ? 'text-amber-300 border-amber-500/30 bg-amber-500/20'
                            : 'text-zinc-500 border-white/10 bg-black/30'
                        }`}
                        title={t('Hold & Drag', 'চেপে ধরে ড্র্যাগ করুন')}
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </div>
                      <CategoryIcon category={cat} iconId={isEditing ? editIconId : undefined} colorId={isEditing ? editColorId : undefined} withBadge size="sm" />
                      {isEditing ? (
                        <input
                          type="text"
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          className="flex-1 min-w-0 bg-black/35 border border-white/40 rounded-lg px-2 py-1 text-xs font-bold text-zinc-100 focus:outline-none"
                          autoFocus
                        />
                      ) : (
                        <span className="font-semibold text-zinc-200 truncate pointer-events-none">
                          {cleanCategoryName(cat, lang)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            data-theme-active-pill="true"
                            onClick={() => handleSaveEdit(idx)}
                            className="p-1.5 rounded border border-white bg-white text-zinc-950 hover:bg-zinc-200 cursor-pointer shadow-xs transition-colors"
                            title={t('Save', 'সেভ')}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="p-1.5 rounded border border-white/10 bg-white/[0.06] text-zinc-400 hover:text-zinc-100 cursor-pointer transition-colors"
                            title={t('Cancel', 'বাতিল')}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(cat, idx)}
                            className="p-1.5 rounded-lg border border-white/10 bg-white/[0.06] text-zinc-300 hover:text-white hover:bg-white/15 cursor-pointer transition-colors"
                            title={t('Edit', 'এডিট')}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cat)}
                            className="p-1.5 rounded-lg border border-rose-500/25 bg-rose-500/15 text-rose-400 hover:bg-rose-600 hover:text-white cursor-pointer transition-colors"
                            title={t('Remove', 'মুছুন')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 px-1.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                        <span className="text-[10px] font-bold text-zinc-300">
                          {t('Input Color:', 'ইনপুট কালার:')}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {CATEGORY_COLOR_PRESETS.map(preset => {
                            const isSelected = editColorId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                title={lang === 'bn' ? preset.bnLabel : preset.label}
                                onClick={() => setEditColorId(preset.id)}
                                className={`w-4 h-4 rounded-full transition-all cursor-pointer flex items-center justify-center ${preset.swatchClass} ${
                                  isSelected ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1B1F26] scale-110' : 'opacity-80 hover:opacity-100'
                                }`}
                              >
                                {isSelected && <Check className={`w-2.5 h-2.5 stroke-[3] ${preset.id === 'zinc' || preset.id === 'amber' || preset.id === 'cyan' ? 'text-zinc-950' : 'text-white'}`} />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {CATEGORY_ICON_GROUPS.map(group => (
                          <div key={group.id} className="rounded-lg bg-[#131720]/90 border border-white/[0.07] p-1.5 space-y-1">
                            <div className="text-[9px] font-bold text-zinc-300 truncate px-0.5">
                              {lang === 'bn' ? group.titleBn : group.titleEn}
                            </div>
                            <div className="grid grid-cols-4 gap-0.5">
                              {group.iconIds.map(id => {
                                const item = getIconMetaById(id);
                                const isSelected = editIconId === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    title={lang === 'bn' ? item.bnLabel : item.label}
                                    onClick={() => setEditIconId(id)}
                                    className={`h-6 rounded-md border flex items-center justify-center cursor-pointer transition-all ${
                                      isSelected
                                        ? 'bg-white/20 border-white text-white'
                                        : 'bg-white/[0.03] border-white/[0.08] text-zinc-300 hover:border-white/40'
                                    }`}
                                  >
                                    <CategoryIcon iconId={id} size="xs" className={isSelected ? 'text-white' : item.textClass} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Category Button at Bottom */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAddModal(activeType);
            }}
            className="w-full py-2.5 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-98 shrink-0 text-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t('+ Add New Category', '+ নতুন ক্যাটাগরি যোগ করুন')}</span>
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};


// ========================================================
// 10. EXPORT MONTH SELECTION MODAL
// ========================================================
interface ExportMonthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (params: { month: string; startDate?: string; endDate?: string }) => void;
  currentMonth: string;
  monthMappings?: import('../types').MonthMapping[];
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const ExportMonthModal: React.FC<ExportMonthModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <ExportMonthModalInner key={props.currentMonth} {...props} />;
};

const ExportMonthModalInner: React.FC<ExportMonthModalProps> = ({
  onClose,
  onExport,
  currentMonth,
  monthMappings = [],
  lang,
  t
}) => {
  // 'month' | 'custom' | 'all'
  const [exportScope, setExportScope] = useState<'month' | 'custom' | 'all'>(() => {
    if (currentMonth === 'all') return 'all';
    return 'month';
  });

  const [selectedMonth, setSelectedMonth] = useState(currentMonth === 'all' ? '' : currentMonth);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const lastDay = new Date(y, m, 0).getDate();
    return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  });

  const monthOptions = useMemo(() => {
    const opts: { val: string; label: string }[] = [];
    const mappedMonthKeys = new Set<string>();
    const todayStr = getTodayIsoDate();

    // Add custom mappings first (only arrived months)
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

  // Set initial month if empty
  useEffect(() => {
    if (exportScope === 'month' && !selectedMonth && monthOptions.length > 0) {
      setSelectedMonth(monthOptions[0].val);
    }
  }, [exportScope, selectedMonth, monthOptions]);

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[340px] rounded-2xl p-5 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Download className="w-5 h-5 text-white" />
              <h3 className="text-sm font-bold text-zinc-100">{t('Export Report', 'রিপোর্ট এক্সপোর্ট')}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] cursor-pointer border border-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4">
            {/* Step 1: Select Scope */}
            <div>
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1.5">
                {t('1. Select Export Type', '১. এক্সপোর্টের ধরন নির্বাচন করুন')}
              </label>
              <select
                value={exportScope}
                onChange={e => setExportScope(e.target.value as any)}
                className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-[13px] font-bold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
              >
                <option value="month">{t('Specific Month', 'নির্দিষ্ট মাস অনুযায়ী')}</option>
                <option value="custom">{t('Custom Date Range', 'কাস্টম তারিখ অনুযায়ী')}</option>
                <option value="all">{t('Full History (All-Time)', 'শুরু থেকে আজ পর্যন্ত')}</option>
              </select>
            </div>

            {/* Step 2: Select Details based on Scope */}
            <div className="animate-fadeIn">
              {exportScope === 'month' && (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                    {t('2. Select Month', '২. মাস নির্বাচন করুন')}
                  </label>
                  <select
                    value={selectedMonth}
                    onChange={e => setSelectedMonth(e.target.value)}
                    className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-[13px] font-bold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40 cursor-pointer"
                  >
                    {monthOptions.map(m => (
                      <option key={m.val} value={m.val}>{m.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {exportScope === 'custom' && (
                <div className="space-y-2.5">
                  <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                    {t('2. Select Date Range', '২. তারিখ নির্বাচন করুন')}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-zinc-400 uppercase ml-1">{t('Start', 'শুরু')}</span>
                      <input
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-zinc-400 uppercase ml-1">{t('End', 'শেষ')}</span>
                      <input
                        type="date"
                        value={endDate}
                        onChange={e => setEndDate(e.target.value)}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-100 focus:outline-none focus:bg-black/45 focus:border-white/40"
                      />
                    </div>
                  </div>
                </div>
              )}

              {exportScope === 'all' && (
                <div className="p-3 bg-indigo-500/15 border border-indigo-500/25 rounded-xl">
                  <p className="text-[10px] font-medium text-indigo-300 text-center">
                    {t('This will export all records since the beginning of time.', 'এটি শুরু থেকে আজ পর্যন্ত সমস্ত রেকর্ড এক্সপোর্ট করবে।')}
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  onExport({ 
                    month: exportScope === 'all' ? 'all' : (exportScope === 'custom' ? 'custom' : selectedMonth),
                    startDate: exportScope === 'custom' ? startDate : undefined, 
                    endDate: exportScope === 'custom' ? endDate : undefined 
                  });
                  onClose();
                }}
                className="w-full py-3 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-98 transition-all text-sm"
              >
                <Download className="w-5 h-5" />
                <span>{t('Download ZIP Report', 'ZIP রিপোর্ট ডাউনলোড করুন')}</span>
              </button>
            </div>
            
            <p className="text-[10px] text-zinc-500 text-center leading-relaxed">
              {t('Report is generated based on the "Date" column (Column E) of your Google Sheet.', 'রিপোর্টটি আপনার গুগল শিটের "Date" কলাম (Column E) অনুযায়ী ফিল্টার করে তৈরি করা হয়।')}
            </p>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

// ========================================================
// 9. EXIT CONFIRMATION MODAL
// ========================================================
interface ExitConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const ExitConfirmModal: React.FC<ExitConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  lang,
  t
}) => {
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[320px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring text-center space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] text-zinc-300 flex items-center justify-center mx-auto border border-white/10">
            <DoorOpen className="w-5 h-5" />
          </div>

          <div>
            <h3 className="text-xs font-bold text-zinc-100">
              {t('Exit Application?', 'অ্যাপ থেকে বের হতে চান?')}
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {t('Are you sure you want to close হাত খরচ?', 'আপনি কি নিশ্চিত যে আপনি হাত খরচ বন্ধ করতে চান?')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-1.5 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 rounded-lg text-xs font-semibold cursor-pointer active:scale-95 border border-white/10 transition-colors"
            >
              {t('Cancelled', 'বাতিল')}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer active:scale-95 transition-colors"
            >
              {t('Exit', 'বের হন')}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

// ========================================================
// 12. SELF SIGNUP MODAL (LOGIN PAGE ACCOUNT CREATION)
// ========================================================
interface SelfSignupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSignup: (name: string, username: string, pass: string) => boolean | void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const SelfSignupModal: React.FC<SelfSignupModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <SelfSignupModalInner {...props} />;
};

const SelfSignupModalInner: React.FC<SelfSignupModalProps> = ({
  onClose,
  onSignup,
  t
}) => {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !username.trim() || !password.trim()) {
      setError(t('Please fill out all 3 fields', 'সবকটি তথ্য (Full Name, Username, Password) সঠিকভাবে দিন'));
      return;
    }
    const result = onSignup(fullName.trim(), username.trim(), password.trim());
    if (result !== false) {
      onClose();
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[360px] rounded-2xl p-5 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring space-y-4 my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-white" />
              <h3 className="text-sm font-bold text-zinc-100">
                {t('Create Account', 'নতুন একাউন্ট তৈরি করুন')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider block mb-1">
                Full name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="Enter Your Full Name"
                className="w-full p-2.5 bg-black/30 border border-white/10 text-zinc-100 rounded-xl focus:outline-none focus:bg-black/45 focus:border-white/40 text-xs font-medium placeholder:text-zinc-500"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider block mb-1">
                username
              </label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                placeholder="Enter Your Username"
                className="w-full p-2.5 bg-black/30 border border-white/10 text-zinc-100 rounded-xl focus:outline-none focus:bg-black/45 focus:border-white/40 text-xs font-medium placeholder:text-zinc-500"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider block mb-1">
                password
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your Password"
                  className="w-full p-2.5 bg-black/30 border border-white/10 text-zinc-100 rounded-xl focus:outline-none focus:bg-black/45 focus:border-white/40 text-xs font-medium placeholder:text-zinc-500 pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer transition-colors"
                >
                  {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {error && <p className="text-rose-400 text-xs font-semibold">{error}</p>}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 rounded-xl font-bold text-xs cursor-pointer transition-colors"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl font-bold text-xs cursor-pointer shadow-sm transition-colors"
              >
                {t('Create Account', 'একাউন্ট তৈরি করুন')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};


// ========================================================
// 12. USER PROFILE MODAL (FOR HEADER)
// ========================================================
interface UserProfileModalProps {
  user: AppUser | null;
  isOpen: boolean;
  onClose: () => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  onLogout: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  user,
  isOpen,
  onClose,
  t,
  onLogout
}) => {
  const [avatarUrl, setAvatarUrl] = useState<string>('/avatar-default.png');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !user?.username) return;
    try {
      const saved = localStorage.getItem(`app_user_avatar_${user.username}`);
      setAvatarUrl(saved || '/avatar-default.png');
    } catch {
      setAvatarUrl('/avatar-default.png');
    }
  }, [isOpen, user?.username]);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.username) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        try {
          localStorage.setItem(`app_user_avatar_${user.username}`, dataUrl);
          setAvatarUrl(dataUrl);
          window.dispatchEvent(new CustomEvent('app-avatar-updated'));
        } catch {
          // ignore storage quota errors
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen || !user) return null;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[320px] rounded-2xl p-5 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring space-y-4 my-auto"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center border border-white/25 overflow-hidden cursor-pointer group shrink-0"
                title={t('Change profile photo', 'প্রোফাইল ছবি পরিবর্তন করুন')}
              >
                <img
                  src={avatarUrl}
                  alt={user.displayName}
                  className="w-full h-full object-cover object-top"
                  onError={() => setAvatarUrl('')}
                />
                {!avatarUrl && <User className="w-5 h-5" />}
                <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-4 h-4 text-white" />
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
              <div>
                <h3 className="text-sm font-bold text-zinc-100">{user.displayName}</h3>
                <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
                  {user.role?.replace('_', ' ')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* User Stats/Info */}
          <div className="space-y-3 py-1">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              <span className="text-[11px] font-medium text-zinc-400">{t('Username', 'ইউজারনেম')}</span>
              <span className="text-[11px] font-bold text-zinc-100">@{user.username}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              <span className="text-[11px] font-medium text-zinc-400">{t('Sheet Tab', 'শিট ট্যাব')}</span>
              <span className="text-[11px] font-bold text-white">{user.sheetTab}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              <span className="text-[11px] font-medium text-zinc-400">{t('Member Since', 'অ্যাকাউন্ট তৈরি')}</span>
              <span className="text-[11px] font-bold text-zinc-200">{user.createdAt}</span>
            </div>

            {/* Direct Link to Users Tab for Admins */}
            {(user.role === 'super_admin' || user.username === 'abujar287') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  // We need to trigger setActiveTab('users') in App.tsx
                  window.dispatchEvent(new CustomEvent('app-set-tab', { detail: 'users' }));
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white/10 border border-white/20 hover:bg-white/15 transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-white" />
                  <span className="text-[11px] font-bold text-white">{t('Manage Team', 'টিম ম্যানেজমেন্ট')}</span>
                </div>
                <ArrowUpRight className="w-3 h-3 text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            )}
          </div>

          {/* Actions */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <DoorOpen className="w-4 h-4" />
              {t('Logout from App', 'লগআউট করুন')}
            </button>
            <p className="text-[10px] text-center text-zinc-500 italic font-medium pt-1">
              হাত খরচ - {getDisplayAppVersion()}
            </p>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

interface AppUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo?: import('../utils/updateChecker').UpdateInfo | null;
  autoStartDownload?: boolean;
  t: (en: string, bn: string) => string;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  onClose,
  updateInfo,
  autoStartDownload = false,
  t
}) => {
  const [updatePhase, setUpdatePhase] = useState<'idle' | 'downloading' | 'ready' | 'installing' | 'installed'>('idle');
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const apkFileName =
    updateInfo?.apkFileName ||
    buildVersionedApkFilename(updateInfo?.newVersion || getDisplayAppVersion());
  const apkVersionParam = (apkFileName.match(/v?\d+\.\d+\.\d+/i)?.[0] || '').toLowerCase();

  const [savedFilePath, setSavedFilePath] = useState(`Downloads/${apkFileName}`);
  const [signatureMismatch, setSignatureMismatch] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const hasStartedSessionRef = React.useRef(false);
  const webAbortRef = React.useRef<AbortController | null>(null);
  const webBlobUrlRef = React.useRef<string | null>(null);
  const webTimersRef = React.useRef<number[]>([]);
  const nativeBuildNumberRef = React.useRef<number>(0);

  const apkUrl =
    updateInfo?.apkDownloadUrl ||
    `https://github.com/Abujar287/hatkhoroc/releases/download/latest/${apkFileName}`;

  const currentVersionStr = updateInfo?.currentVersion || getDisplayAppVersion();
  const currentDateTimeStr = updateInfo?.currentDateTime || getAppLastUpdateTime();
  const newVersionStr = updateInfo?.newVersion || getDisplayAppVersion();
  const newDateTimeStr = updateInfo?.newDateTime || getAppLastUpdateTime();

  const defaultTotalBytes = updateInfo?.apkSizeBytes || Math.round(10.5 * 1024 * 1024);

  const formatDownloadError = React.useCallback((raw?: string) => {
    const msg = (raw || '').trim();
    const lower = msg.toLowerCase();
    if (
      lower.includes('unexpected end of stream') ||
      lower.includes('end of file') ||
      lower.includes('eof') ||
      lower.includes('networkerror') ||
      lower.includes('failed to fetch')
    ) {
      return t(
        'Connection interrupted mid-download. Please tap Update again on a stable connection.',
        'ডাউনলোডের মাঝপথে ইন্টারনেট সংযোগ কেটে গেছে। অনুগ্রহ করে আবার Update বাটনে চাপুন।'
      );
    }
    return msg || t('Download failed. Please try again.', 'ডাউনলোড ব্যর্থ হয়েছে।');
  }, [t]);

  const markUpdateShaInstalled = React.useCallback(() => {
    if (updateInfo?.latestSha || updateInfo?.releaseUpdatedAt || updateInfo?.latestBuildNumber || updateInfo?.newVersion) {
      recordUpdateAcknowledged(
        updateInfo?.latestSha || '',
        updateInfo?.newDateTime,
        updateInfo?.releaseUpdatedAt,
        updateInfo?.latestBuildNumber,
        updateInfo?.newVersion
      );
    }
  }, [updateInfo]);

  const clearWebResources = React.useCallback(() => {
    webTimersRef.current.forEach((id) => window.clearTimeout(id));
    webTimersRef.current = [];
    if (webAbortRef.current) {
      webAbortRef.current.abort();
      webAbortRef.current = null;
    }
    if (webBlobUrlRef.current) {
      URL.revokeObjectURL(webBlobUrlRef.current);
      webBlobUrlRef.current = null;
    }
  }, []);

  const triggerBrowserApkSave = React.useCallback((blobUrl: string, fileName: string) => {
    try {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {}
  }, []);

  const handleOpenUpdatedApp = React.useCallback(async () => {
    markUpdateShaInstalled();
    const nativeUpdater = typeof window !== 'undefined' ? (window as any).AndroidNativeUpdater : null;
    if (nativeUpdater && typeof nativeUpdater.openUpdatedApp === 'function') {
      try {
        nativeUpdater.openUpdatedApp();
        return;
      } catch (e) {
        console.warn('Native openUpdatedApp error:', e);
      }
    }
    await forceAppUpdateRefresh(
      updateInfo?.newVersion,
      updateInfo?.latestBuildNumber,
      updateInfo?.latestSha,
      updateInfo?.releaseUpdatedAt
    );
  }, [markUpdateShaInstalled, updateInfo]);

  const notifyBrowserDownload = React.useCallback(async (title: string, body: string) => {
    try {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      let permission = Notification.permission;
      if (permission === 'default') {
        permission = await Notification.requestPermission();
      }
      if (permission !== 'granted') return;

      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag: 'hatkhoroc-apk-update',
            renotify: true
          } as NotificationOptions);
          return;
        }
      }
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
        tag: 'hatkhoroc-apk-update'
      });
    } catch {}
  }, []);

  const handleStartDownload = React.useCallback(async () => {
    clearWebResources();
    setDownloadError('');
    setSignatureMismatch(false);
    setDownloadedBytes(0);
    setTotalBytes(defaultTotalBytes);
    setSavedFilePath(`Downloads/${apkFileName}`);
    hasStartedSessionRef.current = true;
    setUpdatePhase('downloading');
    setDownloadProgress(2);

    const nativeUpdater = typeof window !== 'undefined' ? (window as any).AndroidNativeUpdater : null;

    if (nativeUpdater && typeof nativeUpdater.downloadAndInstallApk === 'function') {
      try {
        console.info('[Updater] Starting native APK download:', apkFileName, apkUrl);
        nativeUpdater.downloadAndInstallApk(apkUrl, apkFileName);
        return;
      } catch (err) {
        console.warn('Native download failed:', err);
      }
    }

    // Web / Browser / PWA flow: download real APK via /api/proxy-apk into Downloads (File Manager)
    void notifyBrowserDownload(
      t('হাত খরচ — Downloading Update', 'হাত খরচ — আপডেট ডাউনলোড হচ্ছে'),
      t(`Downloading ${apkFileName}...`, `নতুন ${apkFileName} ডাউনলোড হচ্ছে...`)
    );

    const maxAttempts = 3;
    let lastError: any = null;
    const proxyQuery = apkVersionParam
      ? `version=${encodeURIComponent(apkVersionParam)}&_t=${Date.now()}`
      : `_t=${Date.now()}`;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      webAbortRef.current = controller;

      try {
        const response = await fetch(`/api/proxy-apk?${proxyQuery}`, {
          signal: controller.signal,
          cache: 'no-store'
        });

        if (!response.ok) {
          throw new Error(t('Could not download APK file from server.', 'সার্ভার থেকে APK ফাইল ডাউনলোড করা যায়নি।'));
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) {
          throw new Error(t('Invalid APK package response.', 'সঠিক APK প্যাকেজ পাওয়া যায়নি।'));
        }

        const resolvedFileName = response.headers.get('x-apk-filename')?.trim() || apkFileName;
        setSavedFilePath(`Downloads/${resolvedFileName}`);

        const headerLen = Number(response.headers.get('content-length') || 0);
        const expectedTotal = headerLen > 0 ? headerLen : defaultTotalBytes;
        setTotalBytes(expectedTotal);

        const chunks: Uint8Array[] = [];
        let received = 0;

        if (response.body) {
          const reader = response.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.length > 0) {
              chunks.push(value);
              received += value.length;
              setDownloadedBytes(received);
              const pct = expectedTotal > 0
                ? Math.min(99, Math.max(3, Math.round((received * 100) / expectedTotal)))
                : 50;
              setDownloadProgress(pct);
            }
          }
        } else {
          const buf = new Uint8Array(await response.arrayBuffer());
          chunks.push(buf);
          received = buf.length;
          setDownloadedBytes(received);
        }

        if (headerLen > 0 && received < headerLen) {
          throw new Error('unexpected end of stream');
        }
        if (received < 100_000) {
          throw new Error(t('Downloaded APK file is incomplete.', 'ডাউনলোড হওয়া APK ফাইলটি অসম্পূর্ণ।'));
        }

        // Verify ZIP/APK magic bytes ("PK")
        const firstChunk = chunks[0];
        if (!firstChunk || firstChunk.length < 2 || firstChunk[0] !== 0x50 || firstChunk[1] !== 0x4B) {
          throw new Error(t('Downloaded file is not a valid Android APK package.', 'ডাউনলোড করা ফাইলটি সঠিক APK প্যাকেজ নয়।'));
        }

        const blob = new Blob(chunks as BlobPart[], { type: 'application/vnd.android.package-archive' });
        const blobUrl = URL.createObjectURL(blob);
        webBlobUrlRef.current = blobUrl;

        setTotalBytes(received);
        setDownloadedBytes(received);
        setDownloadProgress(100);
        triggerBrowserApkSave(blobUrl, resolvedFileName);
        console.info('[Updater] Final downloaded APK filename:', resolvedFileName);
        const mbStr = (received / (1024 * 1024)).toFixed(2);
        void notifyBrowserDownload(
          t('হাত খরচ — Update Ready', 'হাত খরচ — আপডেট ডাউনলোড সম্পন্ন'),
          t(`Saved ${resolvedFileName} (${mbStr} MB) to Downloads.`, `Downloads ফোল্ডারে ${resolvedFileName} (${mbStr} MB) সেভ হয়েছে।`)
        );
        setUpdatePhase('ready');
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        lastError = err;
        if (attempt < maxAttempts) {
          setDownloadedBytes(0);
          setDownloadProgress(2);
          await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
        }
      }
    }

    console.warn('Web APK download failed:', lastError);
    hasStartedSessionRef.current = false;
    setUpdatePhase('idle');
    setDownloadError(formatDownloadError(lastError?.message));
  }, [apkFileName, apkUrl, apkVersionParam, clearWebResources, defaultTotalBytes, formatDownloadError, notifyBrowserDownload, t, triggerBrowserApkSave]);

  const handleInstallNow = React.useCallback(() => {
    setDownloadError('');
    const nativeUpdater = typeof window !== 'undefined' ? (window as any).AndroidNativeUpdater : null;

    if (nativeUpdater && typeof nativeUpdater.openInstaller === 'function') {
      // Save pending update metadata BEFORE Android PackageInstaller kills/replaces this process
      recordPendingUpdateInstall({
        sha: updateInfo?.latestSha,
        releaseUpdatedAt: updateInfo?.releaseUpdatedAt,
        newDateTime: updateInfo?.newDateTime,
        targetBuildNumber: updateInfo?.latestBuildNumber,
        previousBuildNumber: nativeBuildNumberRef.current
      });

      if (signatureMismatch && typeof nativeUpdater.forceUninstallAndInstall === 'function') {
        try {
          setUpdatePhase('installing');
          nativeUpdater.forceUninstallAndInstall();
          return;
        } catch (err) {
          console.warn('Native forceUninstallAndInstall error:', err);
        }
      }
      try {
        setUpdatePhase('installing');
        nativeUpdater.openInstaller();
        return;
      } catch (err) {
        console.warn('Native openInstaller error:', err);
      }
    }

    // Web / Browser fallback: re-trigger APK save if needed and refresh web app caches -> show Open button
    if (webBlobUrlRef.current) {
      const saveName = savedFilePath.replace(/^Downloads\//, '').trim() || apkFileName;
      triggerBrowserApkSave(webBlobUrlRef.current, saveName);
    }
    setUpdatePhase('installing');
    markUpdateShaInstalled();
    const timer = window.setTimeout(() => {
      setUpdatePhase('installed');
    }, 1000);
    webTimersRef.current.push(timer);
  }, [apkFileName, markUpdateShaInstalled, savedFilePath, signatureMismatch, triggerBrowserApkSave, updateInfo]);

  useEffect(() => {
    if (!isOpen) {
      clearWebResources();
      hasStartedSessionRef.current = false;
      setUpdatePhase('idle');
      setDownloadProgress(0);
      setDownloadedBytes(0);
      setTotalBytes(0);
      setSignatureMismatch(false);
      setDownloadError('');
      try {
        const nativeUpdater = typeof window !== 'undefined' ? (window as any).AndroidNativeUpdater : null;
        if (nativeUpdater && typeof nativeUpdater.resetDownloadState === 'function') {
          nativeUpdater.resetDownloadState();
        }
      } catch {}
      return;
    }
    void getNativeInstalledInfo().then((info) => {
      nativeBuildNumberRef.current = info.buildNumber || 0;
    });
    if (autoStartDownload) {
      void handleStartDownload();
    }
    return () => {
      clearWebResources();
    };
  }, [isOpen, autoStartDownload, handleStartDownload, clearWebResources]);

  // Listen to native updater callbacks from Android
  useEffect(() => {
    if (!isOpen) return;
    const win = window as any;

    const applyState = (
      state: string,
      progress: number,
      error?: string,
      extra?: {
        downloadedBytes?: number;
        totalBytes?: number;
        filePath?: string;
        signatureMismatch?: boolean;
      }
    ) => {
      if (extra?.downloadedBytes !== undefined && extra.downloadedBytes >= 0) {
        setDownloadedBytes(extra.downloadedBytes);
      }
      if (extra?.totalBytes !== undefined && extra.totalBytes > 0) {
        setTotalBytes(extra.totalBytes);
      }
      if (extra?.filePath) {
        const cleanExtraName = extra.filePath.replace(/^Downloads\//i, '').trim().toLowerCase();
        if (cleanExtraName && cleanExtraName !== 'hatkhoroc.apk' && cleanExtraName !== 'hatkhoroch.apk') {
          setSavedFilePath(extra.filePath);
        } else {
          setSavedFilePath(`Downloads/${apkFileName}`);
        }
      }
      if (typeof extra?.signatureMismatch === 'boolean') {
        setSignatureMismatch(extra.signatureMismatch);
      }

      if (state === 'downloading') {
        hasStartedSessionRef.current = true;
        setUpdatePhase('downloading');
        setDownloadProgress(Math.max(2, Math.min(99, Number(progress) || 2)));
      } else if (state === 'ready' || state === 'completed') {
        hasStartedSessionRef.current = true;
        setDownloadProgress(100);
        setUpdatePhase('ready');
      } else if (state === 'installing') {
        hasStartedSessionRef.current = true;
        setDownloadProgress(100);
        setUpdatePhase('installing');
      } else if (state === 'installed') {
        if (!hasStartedSessionRef.current) return;
        setDownloadProgress(100);
        markUpdateShaInstalled();
        setUpdatePhase('installed');
      } else if (state === 'failed') {
        if (!hasStartedSessionRef.current) return;
        hasStartedSessionRef.current = false;
        setUpdatePhase('idle');
        setDownloadError(formatDownloadError(error));
      }
    };

    win.__onNativeApkDownloadState = (
      state: string,
      progress: number,
      error?: string,
      extraJson?: any
    ) => {
      let extraObj: any = undefined;
      if (extraJson && typeof extraJson === 'object') {
        extraObj = extraJson;
      } else if (typeof extraJson === 'string' && extraJson.trim().startsWith('{')) {
        try {
          extraObj = JSON.parse(extraJson);
        } catch {}
      }
      applyState(state, progress, error, extraObj);
    };

    const pollInterval = setInterval(() => {
      const nativeUpdater = win.AndroidNativeUpdater;
      if (nativeUpdater && typeof nativeUpdater.getDownloadState === 'function') {
        try {
          const parsed = JSON.parse(nativeUpdater.getDownloadState());
          if (parsed && parsed.state && parsed.state !== 'idle') {
            applyState(parsed.state, parsed.progress, parsed.error, parsed);
          }
        } catch {}
      }
    }, 350);

    return () => {
      clearInterval(pollInterval);
      if (win.__onNativeApkDownloadState) {
        delete win.__onNativeApkDownloadState;
      }
    };
  }, [apkFileName, isOpen, formatDownloadError, markUpdateShaInstalled, t]);

  if (!isOpen) return null;

  const effectiveTotalBytes = totalBytes > 0 ? totalBytes : defaultTotalBytes;
  const totalApkMbStr = (effectiveTotalBytes / (1024 * 1024)).toFixed(2);
  const currentMbDownloaded = downloadedBytes > 0
    ? (downloadedBytes / (1024 * 1024)).toFixed(2)
    : (((downloadProgress / 100) * effectiveTotalBytes) / (1024 * 1024)).toFixed(2);
  const canDismiss = updatePhase === 'idle' || updatePhase === 'ready' || updatePhase === 'installed';

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-md flex items-center justify-center z-[999999] p-4 animate-fadeIn">
        <div className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[340px] rounded-3xl p-5 shadow-2xl shadow-black/60 relative border border-white/10 space-y-4 animate-modalSpring text-center">
          {canDismiss && (
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3.5 right-3.5 text-zinc-400 hover:text-zinc-100 p-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {updatePhase === 'downloading' ? (
            /* ======================================================== */
            /* 2. DOWNLOADING APK TO FILE MANAGER                       */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto">
                <Download className="w-6 h-6 text-white animate-bounce" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-zinc-100">
                  {t('Downloading Update APK', 'আপডেট APK ডাউনলোড হচ্ছে...')}
                </h3>
                <p className="text-xs text-zinc-400">
                  {t(
                    'Saving new version APK to File Manager...',
                    'নতুন ভার্সন APK ফাইল ম্যানেজারে সেভ হচ্ছে...'
                  )}
                </p>
              </div>

              <div className="py-1 space-y-1">
                <div className="flex items-center justify-center gap-2 text-white font-black tabular-nums">
                  <span className="text-3xl">{downloadProgress}%</span>
                  <span className="text-xs text-zinc-300 font-bold">
                    {currentMbDownloaded}MB / {totalApkMbStr}MB
                  </span>
                </div>
              </div>

              <div className="w-full bg-black/40 rounded-full h-3 p-0.5 border border-white/10 overflow-hidden shadow-inner">
                <div
                  className="bg-gradient-to-r from-zinc-300 to-white h-full rounded-full transition-all duration-250 ease-out"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
            </div>
          ) : updatePhase === 'ready' ? (
            /* ======================================================== */
            /* 3. APK DOWNLOADED -> INSTALL / UPDATE OPTION             */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto">
                <PackageCheck className="w-7 h-7 text-white" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-zinc-100">
                  {t('Update File Downloaded!', 'আপডেট ফাইল ডাউনলোড সম্পন্ন!')}
                </h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {t(
                    'New version APK download complete. Tap below to install.',
                    'নতুন ভার্সন APK ডাউনলোড সম্পন্ন হয়েছে। এখন ইনস্টল করুন।'
                  )}
                </p>
              </div>

              <div className="bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2 text-[11px] font-mono text-zinc-200 truncate">
                📁 {savedFilePath} ({totalApkMbStr} MB)
              </div>

              {signatureMismatch && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-200 text-[11px] flex items-start gap-2 text-left leading-snug">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {t(
                      'Existing app uses an older signature. Tap below to replace it cleanly with the downloaded APK.',
                      'পুরনো অ্যাপের সিগনেচার আলাদা হওয়ায় পরিষ্কারভাবে রিপ্লেস করে ইনস্টল করতে নিচের বাটনে চাপুন।'
                    )}
                  </span>
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleInstallNow}
                  className="w-full py-3 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center"
                >
                  <PackageCheck className="w-4 h-4 text-zinc-950" />
                  <span>
                    {signatureMismatch
                      ? t('Replace Old & Install', 'পুরনো ভার্সন রিপ্লেস ও ইনস্টল')
                      : t('Install Update', 'ইনস্টল করুন (Update)')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleStartDownload}
                  className="w-full py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t('Re-download APK', 'পুনরায় ডাউনলোড')}</span>
                </button>
              </div>
            </div>
          ) : updatePhase === 'installing' ? (
            /* ======================================================== */
            /* 4. INSTALLING STATE                                      */
            /* ======================================================== */
            <div className="space-y-4 py-2 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto">
                <PackageCheck className="w-7 h-7 text-white animate-pulse" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-zinc-100">
                  {t('Installing Update...', 'আপডেট ইনস্টল হচ্ছে...')}
                </h3>
                <p className="text-xs text-zinc-400">
                  {t('Confirm update on installer prompt to finish.', 'ইনস্টলার থেকে Update কনফার্ম করুন...')}
                </p>
              </div>

              <div className="w-full bg-black/40 rounded-full h-3 p-0.5 border border-white/10 overflow-hidden shadow-inner">
                <div className="bg-gradient-to-r from-zinc-400 via-white to-zinc-400 h-full rounded-full w-full animate-pulse" />
              </div>
            </div>
          ) : updatePhase === 'installed' ? (
            /* ======================================================== */
            /* 5. INSTALL COMPLETE STATE (Shows Open button)            */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-white" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-zinc-100">
                  {t('Update Complete!', 'আপডেট সম্পন্ন হয়েছে!')}
                </h3>
                <p className="text-xs text-zinc-400">
                  {t('The new version is ready. Tap Open to launch.', 'নতুন ভার্সন প্রস্তুত। চালু করতে Open বাটনে চাপুন।')}
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenUpdatedApp}
                className="w-full py-3 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center"
              >
                <ArrowUpRight className="w-4 h-4 text-zinc-950" />
                <span>{t('Open', 'Open')}</span>
              </button>
            </div>
          ) : (
            /* ======================================================== */
            /* 1. INITIAL VERSION DIFF PROMPT                           */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto overflow-hidden p-1">
                <img src="/logo.png" alt="হাত খরচ" className="w-full h-full object-contain rounded-xl" />
              </div>

              {/* Version Comparison Box */}
              <div className="space-y-2.5 text-left bg-white/[0.04] p-3 rounded-2xl border border-white/[0.08]">
                {/* Current Version */}
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-zinc-400 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-200 truncate">
                      হাত খরচ - {currentVersionStr} (Prev: {getPreviousAppVersion()}) {currentDateTimeStr}
                    </p>
                    <span className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider block">
                      Current Version
                    </span>
                  </div>
                </div>

                <div className="h-[1px] bg-white/10" />

                {/* New Version */}
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-white mt-1 shrink-0 animate-ping" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      হাত খরচ - {newVersionStr} {newDateTimeStr}
                    </p>
                    <span className="text-[10px] text-zinc-300 font-medium uppercase tracking-wider block">
                      New Version
                    </span>
                  </div>
                </div>
              </div>

              {downloadError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-300 text-xs">
                  {downloadError}
                </div>
              )}

              {/* Action Buttons: Native APK Update vs Web/PWA Refresh */}
              <div className="space-y-2 pt-1">
                {typeof window !== 'undefined' && (window as any).AndroidNativeUpdater ? (
                  <>
                    <button
                      type="button"
                      onClick={handleStartDownload}
                      className="w-full py-3 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center"
                    >
                      <Download className="w-4 h-4 text-zinc-950" />
                      <span>Update</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        markUpdateShaInstalled();
                        void forceAppUpdateRefresh(
                          updateInfo?.newVersion,
                          updateInfo?.latestBuildNumber,
                          updateInfo?.latestSha,
                          updateInfo?.releaseUpdatedAt
                        );
                      }}
                      className="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-xs font-bold cursor-pointer transition-all"
                    >
                      Force Refresh Web App (Clear Cache)
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        markUpdateShaInstalled();
                        void forceAppUpdateRefresh(
                          updateInfo?.newVersion,
                          updateInfo?.latestBuildNumber,
                          updateInfo?.latestSha,
                          updateInfo?.releaseUpdatedAt
                        );
                      }}
                      className="w-full py-3 bg-white hover:bg-zinc-200 text-zinc-950 rounded-xl text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center"
                    >
                      <RefreshCw className="w-4 h-4 text-zinc-950" />
                      <span>Update App Now</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleStartDownload}
                      className="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                    >
                      <Download className="w-3.5 h-3.5 text-white" />
                      <span>Download Android APK</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
};
