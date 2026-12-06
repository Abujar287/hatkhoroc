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
  RotateCcw
} from 'lucide-react';
import { Transaction, AppUser, TransactionType, AppTab, UserRole, MonthMapping, PocketAuditMetrics } from '../types';
import { formatNumberLocale, formatDateShortDemo, normalizeDate, formatDayHeader, getMonthKeyFromLabel, cleanMappingLabel, findMonthMapping } from '../utils/dateUtils';
import {
  cleanCategoryName,
  DAILY_LIFE_ICON_PACK,
  DailyIconId,
  resolveCategoryIconId,
  saveCategoryIcon
} from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import { GOOGLE_APPS_SCRIPT_CODE_V7 } from '../constants/appsScriptCode';
import {
  forceAppUpdateRefresh,
  getAppLastUpdateTime,
  getDisplayAppVersion,
  getNativeInstalledInfo,
  recordPendingUpdateInstall,
  recordUpdateAcknowledged
} from '../utils/updateChecker';
import { CategoryIcon } from './CategoryIcon';

// Global Portal Wrapper to guarantee modals render at viewport center with no parent scroll displacement
export const ModalPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, []);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(children, document.body);
};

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
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[360px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[85vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-teal-800/60 pb-2 mb-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="text-[10px] sm:text-[11px] font-bold text-[#F0FDFA] truncate">
              {formattedHeaderDate} ({dayTransactions.length} {t('Records', 'টি রেকর্ড')})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {dayTransactions.length === 0 ? (
          <p className="text-[10px] text-teal-300/80 text-center py-4">
            {t('No records.', 'কোনো হিসাব নেই।')}
          </p>
        ) : (
          <div className="space-y-0.5 max-h-[50vh] overflow-y-auto pr-0.5">
            {dayTransactions.map((tx, idx) => {
              const isExpense = tx.type === 'Expense';
              return (
                <div
                  key={tx.id ? `day_tx_${tx.id}_${idx}` : `day_tx_idx_${idx}`}
                  className="flex items-center justify-between py-2 px-1.5 hover:bg-[#093735] rounded-xl transition-all group border border-transparent hover:border-teal-700/60"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <CategoryIcon category={tx.category} withBadge size="sm" />
                    <span className="font-medium text-[#F0FDFA] text-[11px] truncate">
                      {cleanCategoryName(tx.category, lang)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-black text-[11px] tabular-nums ${isExpense ? 'text-[#FF7A59]' : 'text-emerald-400'}`}>
                      {isExpense ? '-' : ''}{formatNumberLocale(tx.value, lang)}
                    </span>
                    {!isReadOnly && (
                      <div className="flex items-center gap-1.5 ml-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEdit(tx);
                          }}
                          className="text-teal-300/70 hover:text-white cursor-pointer active:scale-90"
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
                          className="text-teal-300/70 hover:text-[#FF7A59] cursor-pointer active:scale-90"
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
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[360px] rounded-2xl p-5 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[90vh] overflow-y-auto overscroll-contain my-auto space-y-4"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-teal-800/60 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#093735] text-teal-200 flex items-center justify-center border border-teal-700/70">
                <Edit3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#F0FDFA] leading-tight">
                  {t('Edit Transaction', 'লেনদেন এডিট')}
                </h3>
                <span className="text-[10px] text-teal-300/80 font-medium">
                  {t('Update amount or category', 'টাকা বা ক্যাটাগরি পরিবর্তন করুন')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Type Selector Tabs */}
            <div className="grid grid-cols-2 gap-1 bg-[#093735] p-1 rounded-xl border border-teal-700/70">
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
                    ? 'bg-[#FF7A59] text-white shadow-sm shadow-[#FF7A59]/40'
                    : 'text-teal-300/80 hover:text-white'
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
                    ? 'bg-[#16A34A] text-white shadow-sm'
                    : 'text-teal-300/80 hover:text-white'
                }`}
              >
                {t('Income', 'আয়')}
              </button>
            </div>

            {/* Smart Amount Field with Arithmetic & Calculator Modal Pop-up */}
            <div className="space-y-1.5 bg-[#093735] p-3 rounded-xl border border-teal-700/70">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold text-teal-300/80 uppercase tracking-wider flex items-center gap-1">
                  <span>{t('Amount', 'টাকার পরিমাণ')}</span>
                  <span className="text-[9px] text-teal-400 font-normal">({t('Click to open calculator', 'ক্যালকুলেটর ওপেন করতে ট্যাপ করুন')})</span>
                </label>
                {hasMathExpression && evaluatedAmount > 0 && (
                  <span className="text-[11px] font-extrabold text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-800 animate-fadeIn">
                    = {formatNumberLocale(evaluatedAmount, lang)}
                  </span>
                )}
              </div>

              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCalcOpen(true)}
                  className="w-full text-left bg-[#084542] border border-teal-700/70 hover:border-teal-400 rounded-xl px-3 py-2 text-lg font-black text-amber-300 tracking-tight shadow-xs cursor-pointer truncate tabular-nums"
                >
                  {amountInput || '0'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsCalcOpen(true)}
                  className="px-3 py-2 bg-teal-700 hover:bg-teal-600 text-white rounded-xl text-xs font-bold shrink-0 flex items-center gap-1 shadow-md cursor-pointer active:scale-95"
                  title={t('Open Calculator', 'ক্যালকুলেটর খুলুন')}
                >
                  <CalculatorIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Arithmetic Sum Helper Pills */}
              <div className="flex items-center gap-1.5 pt-1 overflow-x-auto pb-0.5">
                <span className="text-[9px] font-bold text-teal-300/70 uppercase shrink-0">
                  {t('Add:', 'যোগ:')}
                </span>
                {[10, 20, 50, 100, 500].map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleQuickAdd(val)}
                    className="px-2 py-0.5 rounded-md bg-[#084542] border border-teal-700/70 hover:border-teal-400 text-[10px] font-bold text-teal-100 active:scale-95 transition-all shrink-0 cursor-pointer"
                  >
                    +{val}
                  </button>
                ))}
              </div>
            </div>

            {/* Calculator Popup Overlay inside Edit Transaction */}
            {isCalcOpen && (
              <div className="fixed inset-0 z-[9999999] bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-fadeIn">
                <div className="bg-[#0F4F4B] border border-teal-600 rounded-2xl p-4 w-full max-w-xs shadow-2xl space-y-3 animate-modalSpring">
                  <div className="flex items-center justify-between pb-2 border-b border-teal-800">
                    <span className="text-xs font-bold text-teal-200 flex items-center gap-1">
                      <CalculatorIcon className="w-4 h-4 text-amber-400" />
                      {t('Calculator Keypad', 'ক্যালকুলেটর')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCalcOpen(false)}
                      className="p-1 text-teal-300 hover:text-white rounded-lg bg-teal-950"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Calculator Display */}
                  <div className="bg-[#084542] border border-teal-700/80 rounded-xl p-3 text-right">
                    <div className="text-[10px] text-teal-400 font-semibold">
                      {/[+\-*/]/.test(amountInput) ? `Value = ${evaluateExpression(amountInput)}` : 'Amount'}
                    </div>
                    <div className="text-2xl font-black text-amber-300 tabular-nums truncate">
                      {amountInput || '0'}
                    </div>
                  </div>

                  {/* Keypad Grid */}
                  <div className="grid grid-cols-4 gap-1.5 bg-[#093735] p-2 rounded-xl border border-teal-700/70">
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
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                              : k === 'C'
                              ? 'bg-[#FF7A59]/20 text-[#FF7A59] border border-[#FF7A59]/40'
                              : k === 'DEL'
                              ? 'bg-amber-950 text-amber-300 border border-amber-800'
                              : isAction
                              ? 'bg-teal-900 text-teal-200 border border-teal-700'
                              : 'bg-[#0F4F4B] hover:bg-teal-800 text-[#F0FDFA] border border-teal-700/60'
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
              <label className="text-[10px] font-bold text-teal-300/80 uppercase tracking-wider ml-1">
                {t('Category', 'ক্যাটাগরি')}
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full bg-white border border-teal-700/70 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-400 cursor-pointer shadow-xs"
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
              <label className="text-[10px] font-bold text-teal-300/80 uppercase tracking-wider ml-1">
                {t('Date', 'তারিখ')}
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full bg-white border border-teal-700/70 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-teal-400 cursor-pointer shadow-xs"
                required
              />
            </div>

            {/* Note */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-teal-300/80 uppercase tracking-wider ml-1">
                {t('Note (Optional)', 'বিবরণ (ঐচ্ছিক)')}
              </label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t('Add description...', 'বিবরণ লিখুন...')}
                className="w-full bg-white border border-teal-700/70 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-400 placeholder:text-slate-400 shadow-xs"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 bg-[#093735] hover:bg-teal-900/80 text-teal-200 border border-teal-700/70 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs transition-all shadow-sm cursor-pointer active:scale-98 flex items-center justify-center gap-1.5"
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
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[320px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring text-center space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="w-10 h-10 rounded-xl bg-rose-950/80 text-rose-300 border border-rose-800/80 flex items-center justify-center mx-auto">
          <Trash2 className="w-5 h-5" />
        </div>

        <div>
          <h3 className="text-xs font-bold text-[#F0FDFA]">
            {t('Delete Transaction?', 'লেনদেনটি মুছতে চান?')}
          </h3>
          <p className="text-[11px] text-teal-300/80 mt-0.5">
            {cleanCategoryName(tx.category, lang)} · {formatNumberLocale(tx.value, lang)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-1.5 bg-[#093735] hover:bg-teal-900/80 text-teal-200 border border-teal-700/70 rounded-lg text-xs font-semibold cursor-pointer active:scale-95"
          >
            {t('Cancel', 'বাতিল')}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(tx)}
            disabled={isDeleting}
            className="py-1.5 bg-[#EF4444] hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer active:scale-95"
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
    viewTargetTab?: string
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
  const [allowedTabs, setAllowedTabs] = useState<AppTab[]>(['summary', 'entry', 'details', 'budget', 'upcoming_cost', 'settings']);
  const [isReadOnly, setIsReadOnly] = useState<boolean>(false);
  const [viewTargetTab, setViewTargetTab] = useState<string>('abujar287');
  const [error, setError] = useState('');

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    if (newRole === 'super_admin') {
      setAllowedTabs(['summary', 'monthly_summary', 'entry', 'details', 'budget', 'upcoming_cost', 'users', 'settings']);
      setIsReadOnly(false);
    } else if (newRole === 'admin') {
      setAllowedTabs(['summary', 'entry', 'details', 'budget', 'upcoming_cost', 'settings', 'users']);
      setIsReadOnly(false);
    } else if (newRole === 'super_admin_2') {
      setAllowedTabs(['summary', 'details']);
      setIsReadOnly(true);
      setViewTargetTab('abujar287');
    } else if (newRole === 'senior_member') {
      setAllowedTabs(['summary', 'entry', 'details', 'budget', 'upcoming_cost', 'settings']);
      setIsReadOnly(false);
    } else {
      setAllowedTabs(['summary', 'entry', 'details', 'budget', 'upcoming_cost', 'settings']);
      setIsReadOnly(false);
    }
  };

  const toggleTab = (tab: AppTab) => {
    if (allowedTabs.includes(tab)) {
      setAllowedTabs(allowedTabs.filter(t => t !== tab));
    } else {
      setAllowedTabs([...allowedTabs, tab]);
    }
  };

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
      role === 'super_admin_2' ? 'abujar287' : viewTargetTab
    );
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[350px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[88vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-teal-800/60 pb-2 mb-3">
          <div className="flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
            <h3 className="text-xs font-bold text-[#F0FDFA]">{t('Create New User', 'নতুন ব্যবহারকারী')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          {error && <div className="p-1.5 rounded-lg bg-rose-950/80 text-rose-300 text-[10px] border border-rose-800">{error}</div>}

          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">{t('Full Name', 'নাম')}</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-teal-400"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">{t('Username', 'ইউজারনেম')}</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-teal-400"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">{t('Password', 'পাসওয়ার্ড')}</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-teal-400"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">{t('Role', 'রোল')}</label>
            <select
              value={role}
              onChange={e => handleRoleChange(e.target.value as any)}
              className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-teal-400 cursor-pointer"
            >
              <option value="super_admin">{t('Super Admin', 'সুপার অ্যাডমিন')}</option>
              <option value="super_admin_2">{t('Super Admin 2 (Viewer @abujar287)', 'সুপার অ্যাডমিন ২ (আবুজারের হিসাব দর্শক)')}</option>
              <option value="admin">{t('Admin', 'অ্যাডমিন')}</option>
              <option value="senior_member">{t('Senior Member', 'সিনিয়র মেম্বার')}</option>
              <option value="member">{t('Member', 'মেম্বার')}</option>
            </select>
          </div>

          {/* Allowed Tabs Checkboxes */}
          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-1">
              {t('Tab Access Permissions', 'ট্যাব এক্সেস')}
            </label>
            <div className="grid grid-cols-2 gap-1 p-1.5 bg-[#093735] rounded-lg border border-teal-700/70">
              {[
                { id: 'summary' as AppTab, label: t('Summary', 'সারাংশ') },
                { id: 'monthly_summary' as AppTab, label: t('Monthly Summary', 'মাসিক সারসংক্ষেপ') },
                { id: 'entry' as AppTab, label: t('Add Entry', 'হিসাব যোগ') },
                { id: 'details' as AppTab, label: t('Details', 'বিস্তারিত') },
                { id: 'lifetime_details' as AppTab, label: t('Lifetime Details', 'লাইফটাইম বিস্তারিত') },
                { id: 'budget' as AppTab, label: t('Budget', 'বাজেট') },
                { id: 'upcoming_cost' as AppTab, label: t('Upcoming Cost', 'আপকামিং') },
                { id: 'users' as AppTab, label: t('Users', 'ইউজার') },
                { id: 'settings' as AppTab, label: t('Settings', 'সেটিংস') }
              ].map(tabItem => {
                const checked = allowedTabs.includes(tabItem.id);
                return (
                  <label
                    key={tabItem.id}
                    className="flex items-center gap-1.5 p-1 rounded hover:bg-teal-900/40 cursor-pointer select-none text-[10px]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTab(tabItem.id)}
                      className="rounded border-teal-600 text-emerald-500 focus:ring-0 cursor-pointer w-3 h-3"
                    />
                    <span className="text-teal-100">{tabItem.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Read Only Toggle */}
          <div>
            <label className="flex items-center gap-2 p-1.5 rounded-lg bg-[#093735] border border-teal-700/70 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isReadOnly}
                onChange={e => setIsReadOnly(e.target.checked)}
                className="rounded border-teal-600 text-emerald-500 focus:ring-0 cursor-pointer w-3.5 h-3.5"
              />
              <span className="text-[10px] font-medium text-teal-100">
                {t('Read-Only Access', 'শুধুমাত্র পড়তে পারবে')}
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-sm cursor-pointer mt-2 active:scale-98 text-xs"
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
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[320px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring text-center space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="w-10 h-10 rounded-xl bg-rose-950/80 text-rose-300 border border-rose-800/80 flex items-center justify-center mx-auto">
          <Trash2 className="w-5 h-5" />
        </div>

        <div>
          <h3 className="text-xs font-bold text-[#F0FDFA]">
            {t('Delete User Account?', 'ইউজার ডিলিট করতে চান?')}
          </h3>
          <p className="text-[11px] text-teal-300/80 mt-0.5">
            @{user.username} ({user.displayName})
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-1.5 bg-[#093735] hover:bg-teal-900/80 text-teal-200 border border-teal-700/70 rounded-lg text-xs font-semibold cursor-pointer active:scale-95"
          >
            {t('Cancel', 'বাতিল')}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(user)}
            className="py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer active:scale-95"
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
    onAdd(cleanName, type);
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-md rounded-2xl p-4 sm:p-5 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[92vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-teal-800/60 pb-2.5 mb-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold text-[#F0FDFA]">
              {t('Add New Category', 'নতুন ক্যাটাগরি যোগ')} ({type === 'Expense' ? t('Expense', 'খরচ') : t('Income', 'আয়')})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="flex items-center gap-3">
            <CategoryIcon iconId={selectedIconId} withBadge size="md" />
            <div className="flex-1 min-w-0">
              <label className="text-[11px] font-semibold text-teal-300/80 block mb-1">
                {t('Category Name', 'ক্যাটাগরির নাম')}
              </label>
              <input
                type="text"
                value={name}
                onChange={e => handleNameChange(e.target.value)}
                placeholder={t('e.g., Room Rent, Bajar, Electricity', 'যেমন: রুম ভাড়া, বাজার, বিদ্যুৎ')}
                className="w-full bg-white border border-teal-700/70 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-400"
                required
                autoFocus
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10.5px] font-bold text-teal-300/80 uppercase tracking-wider">
                {t('Select Realistic Daily Icon', 'বাস্তবসম্মত আইকন বাছুন')}
              </label>
              <span className="text-[10px] font-semibold text-emerald-300">
                {DAILY_LIFE_ICON_PACK.find(i => i.id === selectedIconId)?.label}
              </span>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl bg-[#093735] border border-teal-800/80">
              {DAILY_LIFE_ICON_PACK.map(item => {
                const isSelected = selectedIconId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      setSelectedIconId(item.id);
                      setHasManualIcon(true);
                    }}
                    className={`flex flex-col items-center justify-center p-1.5 rounded-xl border transition-all cursor-pointer active:scale-95 ${
                      isSelected
                        ? 'bg-emerald-600/30 border-emerald-400 text-white shadow-xs ring-1 ring-emerald-400'
                        : 'bg-[#0F4F4B]/70 border-teal-800/60 hover:border-teal-500/70 text-teal-200'
                    }`}
                  >
                    <CategoryIcon iconId={item.id} size="sm" className={isSelected ? 'text-emerald-300' : item.textClass} />
                    <span className="text-[8px] font-semibold truncate max-w-full mt-1 text-teal-200/80">
                      {item.label.split('/')[0].trim()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-sm cursor-pointer active:scale-98 text-xs transition-all"
          >
            {t('Add Category', 'ক্যাটাগরি যোগ করুন')}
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
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[340px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring text-xs space-y-3 max-h-[88vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-teal-800/60 pb-2.5">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="হাত খরচ Logo" className="w-6 h-6 rounded-lg object-cover shadow-sm border border-teal-700/60" />
            <div>
              <h3 className="text-xs font-bold text-[#F0FDFA]">হাত খরচ</h3>
              <p className="text-[9px] text-teal-300/80">{t('Install App', 'অ্যাপ ইনস্টল করুন')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* App Banner Card */}
        <div className="p-3 bg-[#093735] rounded-xl border border-teal-700/70 flex items-center gap-3">
          <div className="w-12 h-12 aspect-square rounded-full overflow-hidden shrink-0 shadow-sm border border-teal-500/60 bg-[#084542] flex items-center justify-center p-0.5">
            <img src="/logo.png" alt="হাত খরচ" className="w-full h-full object-contain aspect-square" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-[#F0FDFA] truncate">হাত খরচ</h4>
            <p className="text-[10px] text-teal-300/80 leading-tight mt-0.5">
              {t('Smart Expense & Task Reminder Tracker', 'স্মার্ট হাত খরচ, টাস্ক রিমাইন্ডার ও বাজেট ট্র্যাকার')}
            </p>
          </div>
        </div>

        {/* QR Code */}
        <div className="p-2.5 bg-[#093735] border border-teal-700/70 rounded-xl flex flex-col items-center justify-center">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(window.location.origin)}`}
            alt="হাত খরচ App QR Code"
            className="w-28 h-28 rounded-lg bg-white p-1"
          />
          <span className="text-[10px] font-bold text-teal-200 mt-1.5">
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
          className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 text-sm transition-all"
        >
          <Smartphone className="w-4 h-4" />
          <span>{t('Install হাত খরচ Now', 'হাত খরচ ইন্সটল করুন')}</span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full py-2.5 bg-[#093735] hover:bg-teal-900/80 text-teal-100 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95 text-xs transition-all border border-teal-700/70"
        >
          {copied ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-teal-300" />}
          <span>{copied ? t('Copied Link!', 'লিংক কপি হয়েছে!') : t('Copy হাত খরচ Link', ' হাত খরচ লিংক কপি করুন')}</span>
        </button>

        <div className={`p-2.5 rounded-xl border text-[10px] space-y-0.5 ${
          showManualGuide ? 'bg-emerald-950/60 border-emerald-600/60 text-emerald-200' : 'bg-[#093735] border-teal-700/70 text-teal-300/80'
        }`}>
          <b className="text-[#F0FDFA] block">{t('Instructions:', 'ইন্সটল পদ্ধতি:')}</b>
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
    isReadOnly?: boolean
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
  const [allowedTabs, setAllowedTabs] = useState<AppTab[]>(() => {
    if (user.allowedTabs && user.allowedTabs.length > 0) return user.allowedTabs;
    if (user.role === 'super_admin_2') return ['summary', 'details'];
    return ['summary', 'entry', 'details', 'users', 'settings'];
  });
  const [isReadOnly, setIsReadOnly] = useState<boolean>(() => {
    if (user.isReadOnly !== undefined) return user.isReadOnly;
    return user.role === 'super_admin_2';
  });

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    if (newRole === 'super_admin_2') {
      setAllowedTabs(['summary', 'details']);
      setIsReadOnly(true);
    } else if (newRole === 'super_admin') {
      setAllowedTabs(['summary', 'monthly_summary', 'entry', 'details', 'budget', 'upcoming_cost', 'users', 'settings']);
      setIsReadOnly(false);
    } else if (newRole === 'admin') {
      setAllowedTabs(['summary', 'entry', 'details', 'users', 'settings']);
      setIsReadOnly(false);
    }
  };

  const toggleTab = (tab: AppTab) => {
    setAllowedTabs(prev => {
      if (prev.includes(tab)) {
        if (prev.length <= 1) return prev;
        return prev.filter(t => t !== tab);
      } else {
        return [...prev, tab];
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    onSave(displayName.trim(), password.trim(), role, allowedTabs, isReadOnly);
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[340px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[88vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-teal-800/60 pb-2 mb-3">
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-teal-300" />
            <h3 className="text-xs font-bold text-[#F0FDFA]">{t('Edit Profile', 'প্রোফাইল এডিট')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">
              {t('Display Name', 'নাম')}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-teal-400"
              required
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">
              {t('Username', 'ইউজারনেম')}
            </label>
            <input
              type="text"
              value={user.username}
              disabled
              className="w-full bg-slate-100 border border-teal-800/60 rounded-lg px-2.5 py-1.5 text-xs text-slate-500 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">
              {t('Password', 'পাসওয়ার্ড')}
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-teal-400"
              required
            />
          </div>

          {/* Role and Permissions for Admin */}
          {isAdmin && user.username !== 'abujar287' && (
            <>
              <div>
                <label className="text-[10px] font-semibold text-teal-300/80 block mb-0.5">
                  {t('Role', 'রোল')}
                </label>
                <select
                  value={role}
                  onChange={e => handleRoleChange(e.target.value as UserRole)}
                  className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-teal-400 cursor-pointer"
                >
                  <option value="super_admin">{t('Super Admin', 'সুপার অ্যাডমিন')}</option>
                  <option value="super_admin_2">{t('Super Admin 2 (Viewer @abujar287)', 'সুপার অ্যাডমিন ২ (আবুজারের হিসাব দর্শক)')}</option>
                  <option value="admin">{t('Admin', 'অ্যাডমিন')}</option>
                  <option value="senior_member">{t('Senior Member', 'সিনিয়র মেম্বার')}</option>
                  <option value="member">{t('Member', 'মেম্বার')}</option>
                </select>
              </div>

              {/* Allowed Tabs */}
              <div>
                <label className="text-[10px] font-semibold text-teal-300/80 block mb-1">
                  {t('Tab Access Permissions', 'ট্যাব এক্সেস')}
                </label>
                <div className="grid grid-cols-2 gap-1 p-1.5 bg-[#093735] rounded-lg border border-teal-700/70">
                  {[
                    { id: 'summary' as AppTab, label: t('Summary', 'সারাংশ') },
                    { id: 'monthly_summary' as AppTab, label: t('Monthly Summary', 'মাসিক সারসংক্ষেপ') },
                    { id: 'entry' as AppTab, label: t('Add Entry', 'হিসাব যোগ') },
                    { id: 'details' as AppTab, label: t('Details', 'বিস্তারিত') },
                    { id: 'lifetime_details' as AppTab, label: t('Lifetime Details', 'লাইফটাইম বিস্তারিত') },
                    { id: 'budget' as AppTab, label: t('Budget', 'বাজেট') },
                    { id: 'upcoming_cost' as AppTab, label: t('Upcoming Cost', 'আপকামিং') },
                    { id: 'users' as AppTab, label: t('Users', 'ইউজার') },
                    { id: 'settings' as AppTab, label: t('Settings', 'সেটিংস') }
                  ].map(tabItem => {
                    const checked = allowedTabs.includes(tabItem.id);
                    return (
                      <label
                        key={tabItem.id}
                        className="flex items-center gap-1.5 p-1 rounded hover:bg-teal-900/40 cursor-pointer select-none text-[10px]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTab(tabItem.id)}
                          className="rounded border-teal-600 text-emerald-500 focus:ring-0 cursor-pointer w-3 h-3"
                        />
                        <span className="text-teal-100">{tabItem.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-sm cursor-pointer mt-2 active:scale-98 text-xs"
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
export interface CategoryDetailsModalProps {
  categoryName: string | null;
  transactions: Transaction[];
  onClose: () => void;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  isReadOnly?: boolean;
}

export const CategoryDetailsModal: React.FC<CategoryDetailsModalProps> = ({
  categoryName,
  transactions,
  onClose,
  onEdit,
  onDelete,
  lang,
  t,
  isReadOnly
}) => {
  if (!categoryName) return null;

  const catTxs = transactions.filter(tx => {
    if (!categoryName) return false;
    const c1 = cleanCategoryName(tx.category, 'en').toLowerCase();
    const c2 = cleanCategoryName(categoryName, 'en').toLowerCase();
    if (c1 === c2) return true;
    const b1 = cleanCategoryName(tx.category, 'bn').toLowerCase();
    const b2 = cleanCategoryName(categoryName, 'bn').toLowerCase();
    if (b1 === b2) return true;
    return c1.includes(c2) || c2.includes(c1) || b1.includes(b2) || b2.includes(b1);
  });
  const totalVal = catTxs.reduce((sum, tx) => sum + Math.abs(evaluateExpression(tx.value)), 0);
  const isExpense = catTxs.length > 0 ? catTxs[0].type === 'Expense' : true;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[360px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[85vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-teal-800/80 pb-2 mb-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Tag className="w-3.5 h-3.5 text-teal-300 shrink-0" />
            <h3 className="text-xs font-bold text-[#F0FDFA] truncate max-w-[220px]">
              {cleanCategoryName(categoryName, lang)} {t('Details', 'এর হিসাব')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/60 cursor-pointer shrink-0 border border-teal-800/80"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Category Total Header */}
        <div className="p-2.5 bg-[#093735] border border-teal-700/70 rounded-xl flex items-center justify-between mb-2.5">
          <div>
            <span className="text-[9.5px] text-teal-300/80 block font-semibold">
              {t('Total Records', 'মোট সংখ্যা')}
            </span>
            <span className="text-xs font-bold text-[#F0FDFA]">
              {catTxs.length} {t('items', 'টি')}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[9.5px] text-teal-300/80 block font-semibold">
              {isExpense ? t('Total Spent', 'মোট খরচ') : t('Total Income', 'মোট আয়')}
            </span>
            <span
              className={`text-xs font-extrabold tabular-nums ${
                isExpense ? 'text-[#FF5252]' : 'text-[#34D399]'
              }`}
            >
              {isExpense ? '-' : '+'}
              {formatNumberLocale(totalVal, lang)}
            </span>
          </div>
        </div>

        {/* Transactions List */}
        {catTxs.length === 0 ? (
          <p className="text-[11px] text-teal-300/80 text-center py-6">
            {t('No transactions found in this category.', 'এই ক্যাটাগরিতে কোনো হিসাব নেই।')}
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[55vh] overflow-y-auto pr-0.5">
            {catTxs.map((tx, idx) => {
              const isExpense = tx.type === 'Expense';
              return (
                <div
                  key={tx.id ? `cat_tx_${tx.id}_${idx}` : `cat_tx_idx_${idx}`}
                  className="flex items-center justify-between p-2 bg-[#093735] hover:bg-teal-900/60 border border-teal-700/70 rounded-xl transition-all group shadow-2xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <CategoryIcon category={tx.category} withBadge size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[#F0FDFA] text-[11px] truncate">
                          {cleanCategoryName(tx.category, lang)}
                        </span>
                        <span className="text-[9.5px] text-teal-300/80 shrink-0 font-medium">
                          {formatDateShortDemo(tx.date, lang)}
                        </span>
                      </div>
                      {tx.note && (
                        <p className="text-[10px] text-teal-300/80 truncate mt-0.5">
                          {tx.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-extrabold text-[11px] tabular-nums ${
                        isExpense ? 'text-[#FF5252]' : 'text-[#34D399]'
                      }`}
                    >
                      {isExpense ? '-' : '+'}{formatNumberLocale(tx.value, lang)}
                    </span>

                    {!isReadOnly && onEdit && onDelete && (
                      <div className="flex items-center gap-1 ml-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEdit(tx);
                          }}
                          className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded hover:bg-[#084542] cursor-pointer transition-colors"
                          title={t('Edit', 'এডিট')}
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onDelete(tx);
                          }}
                          className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-[#FF5252] rounded hover:bg-[#084542] cursor-pointer transition-colors"
                          title={t('Delete', 'মুছুন')}
                        >
                          <Trash2 className="w-3 h-3" />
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

  const appsScriptCode = GOOGLE_APPS_SCRIPT_CODE_V7;

  const handleCopy = () => {
    navigator.clipboard.writeText(appsScriptCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[400px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[88vh] overflow-y-auto overscroll-contain space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-teal-800/80 pb-2">
          <div className="flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-teal-300" />
            <h3 className="text-xs font-bold text-[#F0FDFA]">
              {t('Apps Script Backend Code', 'অ্যাপস স্ক্রিপ্ট কোড')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/60 cursor-pointer border border-teal-800/80"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Warning Banner */}
        <div className="p-2.5 bg-amber-950/80 rounded-xl border border-amber-800/80 text-[11px] text-amber-200 font-medium space-y-1">
          <p className="font-extrabold flex items-center gap-1 text-amber-300">
            <span>⚠️</span> {t('Apps Script v7.0 (Unified Multi-User):', 'অ্যাপস স্ক্রিপ্ট v৭.০ (ইউজার প্রতি একক ট্যাব):')}
          </p>
          <p className="text-[10px] leading-snug text-amber-200/90">
            {t(
              '1. Click Copy Code below. 2. In Google Sheet, go to Extensions > Apps Script and replace Code.gs. 3. Click Deploy > Manage Deployments > Edit (New version) > Deploy. Supports Entry, Budget, Category, Month Mapping, Tasks, Users, Upcoming 3 Month & Bou Gift on abujar287 tab.',
              '১. নিচের কোডটি কপি করুন। ২. আপনার গুগল শিটের Extensions > Apps Script-এ গিয়ে Code.gs রিপ্লেস করুন। ৩. Deploy > Manage Deployments > Edit (New version) > Deploy করুন। প্রতিটি সেকশন ও abujar287 ট্যাবের সাথে নিরাপদ সিঙ্ক কাজ করবে।'
            )}
          </p>
        </div>

        <div className="relative">
          <pre className="p-2.5 rounded-xl bg-[#093735] border border-teal-700/70 text-[10px] font-mono text-emerald-300 overflow-x-auto max-h-48 no-scrollbar">
            {appsScriptCode}
          </pre>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full py-2 bg-teal-700 hover:bg-teal-600 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-98 text-xs border border-teal-600/80"
        >
          {copied ? <CheckCheck className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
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
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-md rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring max-h-[85vh] flex flex-col my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-teal-800/80 pb-2 mb-3 shrink-0">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-teal-300" />
              <h3 className="text-xs font-bold text-[#F0FDFA] uppercase">
                {t('Manage Categories', 'ক্যাটাগরি ম্যানেজমেন্ট')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/60 cursor-pointer border border-teal-800/80"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Type Tab Selector */}
          <div className="flex items-center bg-[#093735] p-1 rounded-xl mb-2.5 shrink-0 border border-teal-800/80">
            <button
              type="button"
              onClick={() => {
                setActiveType('Expense');
                setEditingIndex(null);
                setWarningMsg('');
              }}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeType === 'Expense' ? 'bg-[#FF5252] text-white shadow-sm' : 'text-teal-300 hover:text-white'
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
                activeType === 'Income' ? 'bg-emerald-600 text-white shadow-sm' : 'text-teal-300 hover:text-white'
              }`}
            >
              {t('Income Categories', 'আয়ের ক্যাটাগরি')} ({incomeCategories.length})
            </button>
          </div>

          <div className="flex items-center justify-between px-1 mb-2 text-[10px] text-teal-300/75 font-medium shrink-0">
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
            <div className="mb-2 px-3 py-1.5 rounded-lg bg-rose-950/70 border border-rose-700/70 text-[11px] font-semibold text-rose-200 shrink-0">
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
                  className={`p-2 rounded-xl border text-xs shadow-sm space-y-2 transition-all select-none ${
                    isDragging
                      ? 'bg-teal-900/95 border-amber-400 ring-2 ring-amber-400/75 scale-[1.02] shadow-xl z-20 relative'
                      : 'bg-[#093735] border-teal-700/70 hover:border-teal-500/70 cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div
                        className={`p-0.5 rounded border shrink-0 ${
                          isDragging
                            ? 'text-amber-300 border-amber-400/70 bg-amber-950/60'
                            : 'text-teal-300 border-teal-800/80 bg-[#084542]'
                        }`}
                        title={t('Hold & Drag', 'চেপে ধরে ড্র্যাগ করুন')}
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </div>
                      <CategoryIcon category={cat} iconId={isEditing ? editIconId : undefined} withBadge size="sm" />
                      {isEditing ? (
                        <input
                          type="text"
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          className="flex-1 min-w-0 bg-white border border-emerald-500/70 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none"
                          autoFocus
                        />
                      ) : (
                        <span className="font-semibold text-[#F0FDFA] truncate pointer-events-none">
                          {cleanCategoryName(cat, lang)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(idx)}
                            className="p-1.5 rounded border border-emerald-500/60 bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer shadow-sm"
                            title={t('Save', 'সেভ')}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="p-1.5 rounded border border-teal-700 bg-[#084542] text-teal-300 hover:text-white cursor-pointer shadow-sm"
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
                            className="p-1.5 rounded-lg border border-teal-800/80 bg-[#084542] text-teal-200 hover:text-white hover:bg-teal-900/60 cursor-pointer shadow-sm"
                            title={t('Edit', 'এডিট')}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cat)}
                            className="p-1.5 rounded-lg border border-rose-800/80 bg-rose-950/60 text-[#FF5252] hover:bg-rose-900/80 cursor-pointer shadow-sm"
                            title={t('Remove', 'মুছুন')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="grid grid-cols-8 gap-1 pt-1.5 border-t border-teal-800/60">
                      {DAILY_LIFE_ICON_PACK.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          title={item.label}
                          onClick={() => setEditIconId(item.id)}
                          className={`p-1 rounded-lg border flex items-center justify-center cursor-pointer transition-all ${
                            editIconId === item.id
                              ? 'bg-emerald-600/30 border-emerald-400 text-white'
                              : 'bg-[#0F4F4B] border-teal-800/60 text-teal-300 hover:border-teal-500'
                          }`}
                        >
                          <CategoryIcon iconId={item.id} size="xs" />
                        </button>
                      ))}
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
            className="w-full py-2.5 bg-teal-700 hover:bg-teal-600 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md active:scale-98 shrink-0 text-xs border border-teal-600/80"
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
    
    // Add custom mappings first
    monthMappings.forEach(m => {
      opts.push({
        val: m.label,
        label: m.label
      });
      const mKey = getMonthKeyFromLabel(m.label);
      if (mKey) mappedMonthKeys.add(mKey);
    });

    const now = new Date();
    for (let i = -12; i <= 6; i++) {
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
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[340px] rounded-2xl p-5 shadow-2xl relative border border-teal-800/90 animate-modalSpring my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-teal-800/80 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Download className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-bold text-[#F0FDFA]">{t('Export Report', 'রিপোর্ট এক্সপোর্ট')}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/60 cursor-pointer border border-teal-800/80 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4">
            {/* Step 1: Select Scope */}
            <div>
              <label className="text-[10px] font-bold text-teal-300/80 uppercase tracking-wider block mb-1.5">
                {t('1. Select Export Type', '১. এক্সপোর্টের ধরন নির্বাচন করুন')}
              </label>
              <select
                value={exportScope}
                onChange={e => setExportScope(e.target.value as any)}
                className="w-full bg-white border border-teal-700/70 rounded-xl px-3 py-2.5 text-[13px] font-bold text-slate-900 focus:outline-none focus:border-teal-400 cursor-pointer shadow-sm"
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
                  <label className="text-[10px] font-bold text-teal-300/80 uppercase tracking-wider block">
                    {t('2. Select Month', '২. মাস নির্বাচন করুন')}
                  </label>
                  <select
                    value={selectedMonth}
                    onChange={e => setSelectedMonth(e.target.value)}
                    className="w-full bg-white border border-teal-700/70 rounded-xl px-3 py-2.5 text-[13px] font-bold text-slate-900 focus:outline-none focus:border-teal-400 cursor-pointer shadow-sm"
                  >
                    {monthOptions.map(m => (
                      <option key={m.val} value={m.val}>{m.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {exportScope === 'custom' && (
                <div className="space-y-2.5">
                  <label className="text-[10px] font-bold text-teal-300/80 uppercase tracking-wider block">
                    {t('2. Select Date Range', '২. তারিখ নির্বাচন করুন')}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-teal-300/80 uppercase ml-1">{t('Start', 'শুরু')}</span>
                      <input
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-teal-300/80 uppercase ml-1">{t('End', 'শেষ')}</span>
                      <input
                        type="date"
                        value={endDate}
                        onChange={e => setEndDate(e.target.value)}
                        className="w-full bg-white border border-teal-700/70 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-400"
                      />
                    </div>
                  </div>
                </div>
              )}

              {exportScope === 'all' && (
                <div className="p-3 bg-indigo-950/80 border border-indigo-800/80 rounded-xl">
                  <p className="text-[10px] font-medium text-indigo-200 text-center">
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
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950/40 active:scale-98 transition-all text-sm border border-emerald-500/80"
              >
                <Download className="w-5 h-5" />
                <span>{t('Download ZIP Report', 'ZIP রিপোর্ট ডাউনলোড করুন')}</span>
              </button>
            </div>
            
            <p className="text-[10px] text-teal-300/70 text-center leading-relaxed">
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
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[320px] rounded-2xl p-4 shadow-2xl relative border border-teal-800/90 animate-modalSpring text-center space-y-3 my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="w-10 h-10 rounded-xl bg-[#093735] text-teal-300 flex items-center justify-center mx-auto border border-teal-800/80">
            <DoorOpen className="w-5 h-5" />
          </div>

          <div>
            <h3 className="text-xs font-bold text-[#F0FDFA]">
              {t('Exit Application?', 'অ্যাপ থেকে বের হতে চান?')}
            </h3>
            <p className="text-[11px] text-teal-300/80 mt-0.5">
              {t('Are you sure you want to close হাত খরচ?', 'আপনি কি নিশ্চিত যে আপনি হাত খরচ বন্ধ করতে চান?')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-1.5 bg-[#093735] hover:bg-teal-900/60 text-teal-200 rounded-lg text-xs font-semibold cursor-pointer active:scale-95 border border-teal-800/80"
            >
              {t('Cancelled', 'বাতিল')}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="py-1.5 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer active:scale-95"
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
        className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[360px] rounded-2xl p-5 shadow-2xl relative border border-teal-700/80 animate-modalSpring space-y-4 my-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-teal-800/60 pb-2.5">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-teal-400" />
              <h3 className="text-sm font-bold text-[#F0FDFA]">
                {t('Create Account', 'নতুন একাউন্ট তৈরি করুন')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-[10px] font-bold text-teal-300 uppercase tracking-wider block mb-1">
                Full name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="Enter Your Full Name"
                className="w-full p-2.5 bg-white border border-teal-700/70 text-slate-900 rounded-xl focus:outline-none focus:border-teal-400 text-xs font-medium placeholder:text-slate-400"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-teal-300 uppercase tracking-wider block mb-1">
                username
              </label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                placeholder="Enter Your Username"
                className="w-full p-2.5 bg-white border border-teal-700/70 text-slate-900 rounded-xl focus:outline-none focus:border-teal-400 text-xs font-medium placeholder:text-slate-400"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-teal-300 uppercase tracking-wider block mb-1">
                password
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your Password"
                  className="w-full p-2.5 bg-white border border-teal-700/70 text-slate-900 rounded-xl focus:outline-none focus:border-teal-400 text-xs font-medium placeholder:text-slate-400 pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-teal-400 hover:text-white"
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
                className="flex-1 py-2 bg-[#093735] hover:bg-teal-900/80 text-teal-200 border border-teal-700/70 rounded-xl font-bold text-xs cursor-pointer"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl font-bold text-xs cursor-pointer shadow-md"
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
  lang,
  t,
  onLogout
}) => {
  if (!isOpen || !user) return null;

  const isSuperAdmin = user.role === 'super_admin';

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[320px] rounded-2xl p-5 shadow-2xl relative border border-teal-800/90 animate-modalSpring space-y-4 my-auto"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-teal-800/60 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-900/60 text-emerald-400 flex items-center justify-center border border-teal-700/70 shadow-sm">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#F0FDFA]">{user.displayName}</h3>
                <span className="text-[10px] text-teal-300/80 font-bold uppercase tracking-wider">
                  {user.role?.replace('_', ' ')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#093735] hover:bg-teal-900/80 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* User Stats/Info */}
          <div className="space-y-3 py-1">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#093735] border border-teal-700/60">
              <span className="text-[11px] font-medium text-teal-300">{t('Username', 'ইউজারনেম')}</span>
              <span className="text-[11px] font-bold text-white">@{user.username}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#093735] border border-teal-700/60">
              <span className="text-[11px] font-medium text-teal-300">{t('Sheet Tab', 'শিট ট্যাব')}</span>
              <span className="text-[11px] font-bold text-emerald-400">{user.sheetTab}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#093735] border border-teal-700/60">
              <span className="text-[11px] font-medium text-teal-300">{t('Member Since', 'অ্যাকাউন্ট তৈরি')}</span>
              <span className="text-[11px] font-bold text-teal-100">{user.createdAt}</span>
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
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-teal-900/40 border border-teal-600/50 hover:bg-teal-800/60 transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span className="text-[11px] font-bold text-emerald-200">{t('Manage Team', 'টিম ম্যানেজমেন্ট')}</span>
                </div>
                <ArrowUpRight className="w-3 h-3 text-teal-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            )}
          </div>

          {/* Actions */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <DoorOpen className="w-4 h-4" />
              {t('Logout from App', 'লগআউট করুন')}
            </button>
            <p className="text-[10px] text-center text-teal-400/60 italic font-medium pt-1">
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
  const [savedFilePath, setSavedFilePath] = useState('Downloads/hatkhoroc.apk');
  const [signatureMismatch, setSignatureMismatch] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const hasStartedSessionRef = React.useRef(false);
  const webAbortRef = React.useRef<AbortController | null>(null);
  const webBlobUrlRef = React.useRef<string | null>(null);
  const webTimersRef = React.useRef<number[]>([]);
  const nativeBuildNumberRef = React.useRef<number>(0);

  const apkUrl =
    updateInfo?.apkDownloadUrl ||
    'https://github.com/Abujar287/hatkhoroc/releases/download/latest/hatkhoroc.apk';

  const currentVersionStr = updateInfo?.currentVersion || getDisplayAppVersion();
  const currentDateTimeStr = updateInfo?.currentDateTime || getAppLastUpdateTime();
  const newVersionStr = updateInfo?.newVersion || getDisplayAppVersion();
  const newDateTimeStr = updateInfo?.newDateTime || getAppLastUpdateTime();

  const defaultTotalBytes = updateInfo?.apkSizeBytes || Math.round(4.37 * 1024 * 1024);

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

  const triggerBrowserApkSave = React.useCallback((blobUrl: string) => {
    try {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'hatkhoroc.apk';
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
    await forceAppUpdateRefresh();
  }, [markUpdateShaInstalled]);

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
    setSavedFilePath('Downloads/hatkhoroc.apk');
    hasStartedSessionRef.current = true;
    setUpdatePhase('downloading');
    setDownloadProgress(2);

    const nativeUpdater = typeof window !== 'undefined' ? (window as any).AndroidNativeUpdater : null;

    if (nativeUpdater && typeof nativeUpdater.downloadAndInstallApk === 'function') {
      try {
        nativeUpdater.downloadAndInstallApk(apkUrl);
        return;
      } catch (err) {
        console.warn('Native download failed:', err);
      }
    }

    // Web / Browser / PWA flow: download real APK via /api/proxy-apk into Downloads (File Manager)
    void notifyBrowserDownload(
      t('হাত খরচ — Downloading Update', 'হাত খরচ — আপডেট ডাউনলোড হচ্ছে'),
      t('Downloading hatkhoroc.apk...', 'নতুন hatkhoroc.apk ফাইল ডাউনলোড হচ্ছে...')
    );

    const controller = new AbortController();
    webAbortRef.current = controller;

    try {
      const response = await fetch(`/api/proxy-apk?_t=${Date.now()}`, {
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
      triggerBrowserApkSave(blobUrl);
      const mbStr = (received / (1024 * 1024)).toFixed(2);
      void notifyBrowserDownload(
        t('হাত খরচ — Update Ready', 'হাত খরচ — আপডেট ডাউনলোড সম্পন্ন'),
        t(`Saved hatkhoroc.apk (${mbStr} MB) to Downloads.`, `Downloads ফোল্ডারে hatkhoroc.apk (${mbStr} MB) সেভ হয়েছে।`)
      );
      setUpdatePhase('ready');
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.warn('Web APK download failed:', err);
      hasStartedSessionRef.current = false;
      setUpdatePhase('idle');
      setDownloadError(err?.message || t('Download failed. Please try again.', 'ডাউনলোড ব্যর্থ হয়েছে।'));
    }
  }, [apkUrl, clearWebResources, defaultTotalBytes, markUpdateShaInstalled, notifyBrowserDownload, t, triggerBrowserApkSave]);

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
      triggerBrowserApkSave(webBlobUrlRef.current);
    }
    setUpdatePhase('installing');
    markUpdateShaInstalled();
    const timer = window.setTimeout(() => {
      setUpdatePhase('installed');
    }, 1000);
    webTimersRef.current.push(timer);
  }, [markUpdateShaInstalled, signatureMismatch, triggerBrowserApkSave, updateInfo]);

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
        setSavedFilePath(extra.filePath);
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
        setDownloadError(error || t('Download failed. Please try again.', 'ডাউনলোড ব্যর্থ হয়েছে।'));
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
  }, [isOpen, markUpdateShaInstalled, t]);

  if (!isOpen) return null;

  const effectiveTotalBytes = totalBytes > 0 ? totalBytes : defaultTotalBytes;
  const totalApkMbStr = (effectiveTotalBytes / (1024 * 1024)).toFixed(2);
  const currentMbDownloaded = downloadedBytes > 0
    ? (downloadedBytes / (1024 * 1024)).toFixed(2)
    : (((downloadProgress / 100) * effectiveTotalBytes) / (1024 * 1024)).toFixed(2);
  const canDismiss = updatePhase === 'idle' || updatePhase === 'ready' || updatePhase === 'installed';

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[999999] p-4 animate-fadeIn">
        <div className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-[340px] rounded-3xl p-5 shadow-2xl relative border border-emerald-500/40 space-y-4 animate-modalSpring text-center">
          {canDismiss && (
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3.5 right-3.5 text-teal-400 hover:text-white p-1 rounded-full bg-[#093735] border border-teal-700/60 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {updatePhase === 'downloading' ? (
            /* ======================================================== */
            /* 2. DOWNLOADING APK TO FILE MANAGER                       */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-12 h-12 rounded-2xl bg-emerald-950/90 border border-emerald-500/40 flex items-center justify-center mx-auto shadow-md">
                <Download className="w-6 h-6 text-emerald-400 animate-bounce" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-white">
                  {t('Downloading Update APK', 'আপডেট APK ডাউনলোড হচ্ছে...')}
                </h3>
                <p className="text-xs text-teal-200/80">
                  {t(
                    'Replacing old APK and saving to File Manager...',
                    'পুরনো APK রিপ্লেস করে ফাইল ম্যানেজারে সেভ হচ্ছে...'
                  )}
                </p>
              </div>

              <div className="py-1 space-y-1">
                <div className="flex items-center justify-center gap-2 text-emerald-400 font-black tabular-nums">
                  <span className="text-3xl">{downloadProgress}%</span>
                  <span className="text-xs text-teal-200 font-bold">
                    {currentMbDownloaded}MB / {totalApkMbStr}MB
                  </span>
                </div>
              </div>

              <div className="w-full bg-[#093735] rounded-full h-3 p-0.5 border border-teal-700/60 overflow-hidden shadow-inner">
                <div
                  className="bg-gradient-to-r from-emerald-400 to-teal-400 h-full rounded-full transition-all duration-250 ease-out"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
            </div>
          ) : updatePhase === 'ready' ? (
            /* ======================================================== */
            /* 3. APK DOWNLOADED -> INSTALL / UPDATE OPTION             */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-emerald-950/90 border border-emerald-400/60 flex items-center justify-center mx-auto shadow-md">
                <PackageCheck className="w-7 h-7 text-emerald-400" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-white">
                  {t('Update File Downloaded!', 'আপডেট ফাইল ডাউনলোড সম্পন্ন!')}
                </h3>
                <p className="text-xs text-teal-200/85 leading-relaxed">
                  {t(
                    'New APK saved to File Manager (old APK replaced). Tap below to install.',
                    'নতুন APK ফাইল ম্যানেজারে সেভ হয়েছে (পুরনো ফাইল রিপ্লেস করা হয়েছে)। এখন ইনস্টল করুন।'
                  )}
                </p>
              </div>

              <div className="bg-[#093735] border border-teal-700/70 rounded-xl px-3 py-2 text-[11px] font-mono text-emerald-300 truncate">
                📁 {savedFilePath} ({totalApkMbStr} MB)
              </div>

              {signatureMismatch && (
                <div className="p-2.5 rounded-xl bg-amber-950/75 border border-amber-700/70 text-amber-200 text-[11px] flex items-start gap-2 text-left leading-snug">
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
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center border border-emerald-400/50"
                >
                  <PackageCheck className="w-4 h-4 text-emerald-200" />
                  <span>
                    {signatureMismatch
                      ? t('Replace Old & Install', 'পুরনো ভার্সন রিপ্লেস ও ইনস্টল')
                      : t('Install Update', 'ইনস্টল করুন (Update)')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleStartDownload}
                  className="w-full py-2 rounded-xl bg-[#093735] hover:bg-teal-900/80 text-teal-200 border border-teal-700/70 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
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
              <div className="w-14 h-14 rounded-2xl bg-emerald-950/90 border border-emerald-500/50 flex items-center justify-center mx-auto shadow-md">
                <PackageCheck className="w-7 h-7 text-emerald-400 animate-pulse" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-white">
                  {t('Installing Update...', 'আপডেট ইনস্টল হচ্ছে...')}
                </h3>
                <p className="text-xs text-teal-200/85">
                  {t('Confirm update on installer prompt to finish.', 'ইনস্টলার থেকে Update কনফার্ম করুন...')}
                </p>
              </div>

              <div className="w-full bg-[#093735] rounded-full h-3 p-0.5 border border-teal-700/60 overflow-hidden shadow-inner">
                <div className="bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 h-full rounded-full w-full animate-pulse" />
              </div>
            </div>
          ) : updatePhase === 'installed' ? (
            /* ======================================================== */
            /* 5. INSTALL COMPLETE STATE (Shows Open button)            */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-emerald-950/90 border border-emerald-400/60 flex items-center justify-center mx-auto shadow-md">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-white">
                  {t('Update Complete!', 'আপডেট সম্পন্ন হয়েছে!')}
                </h3>
                <p className="text-xs text-teal-200/85">
                  {t('The new version is ready. Tap Open to launch.', 'নতুন ভার্সন প্রস্তুত। চালু করতে Open বাটনে চাপুন।')}
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenUpdatedApp}
                className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center border border-emerald-400/50"
              >
                <ArrowUpRight className="w-4 h-4 text-emerald-200" />
                <span>{t('Open', 'Open')}</span>
              </button>
            </div>
          ) : (
            /* ======================================================== */
            /* 1. INITIAL VERSION DIFF PROMPT                           */
            /* ======================================================== */
            <div className="space-y-4 pt-1 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-emerald-950/80 border border-teal-600/50 flex items-center justify-center mx-auto overflow-hidden p-1 shadow-md">
                <img src="/logo.png" alt="হাত খরচ" className="w-full h-full object-contain rounded-xl" />
              </div>

              {/* Version Comparison Box */}
              <div className="space-y-2.5 text-left bg-[#093735] p-3 rounded-2xl border border-teal-700/70">
                {/* Current Version */}
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-teal-400 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-teal-100 truncate">
                      হাত খরচ - {currentVersionStr} {currentDateTimeStr}
                    </p>
                    <span className="text-[10px] text-teal-300/80 font-medium uppercase tracking-wider block">
                      Current Version
                    </span>
                  </div>
                </div>

                <div className="h-[1px] bg-teal-800/80" />

                {/* New Version */}
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1 shrink-0 animate-ping" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-300 truncate">
                      হাত খরচ - {newVersionStr} {newDateTimeStr}
                    </p>
                    <span className="text-[10px] text-emerald-400/90 font-medium uppercase tracking-wider block">
                      New Version
                    </span>
                  </div>
                </div>
              </div>

              {downloadError && (
                <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-800 text-rose-300 text-xs">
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
                      className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center border border-emerald-400/50"
                    >
                      <Download className="w-4 h-4 text-emerald-200" />
                      <span>Update</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        markUpdateShaInstalled();
                        void forceAppUpdateRefresh();
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#093735] hover:bg-teal-900/80 text-teal-200 border border-teal-700/70 text-xs font-bold cursor-pointer transition-all"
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
                        void forceAppUpdateRefresh();
                      }}
                      className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-center border border-emerald-400/50"
                    >
                      <RefreshCw className="w-4 h-4 text-emerald-200" />
                      <span>Update App Now</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleStartDownload}
                      className="w-full py-2.5 rounded-xl bg-[#093735] hover:bg-teal-900/80 text-teal-200 border border-teal-700/70 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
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

// ========================================================
// POCKET AUDIT MODAL (MOVED FROM SETTINGS TO HEADER 3-DOT MENU)
// ========================================================
interface PocketAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AppUser | null;
  transactions: Transaction[];
  selectedMonth: string;
  monthMappings: MonthMapping[];
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
  pocketAuditMap?: Record<string, PocketAuditMetrics>;
  pocketAuditVersion?: number;
  onSavePocketAudit?: (month: string, metrics: PocketAuditMetrics) => void;
}

const EMPTY_POCKET_METRICS: PocketAuditMetrics = {
  cityBank: '',
  bkash: '',
  nagad: '',
  cash: '',
  moneyBag: ''
};

export const PocketAuditModal: React.FC<PocketAuditModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  transactions,
  selectedMonth,
  monthMappings,
  lang,
  t,
  pocketAuditMap,
  pocketAuditVersion = 0,
  onSavePocketAudit
}) => {
  const resolveRemotePocketAudit = (month: string): PocketAuditMetrics | null => {
    if (!pocketAuditMap || typeof pocketAuditMap !== 'object') return null;
    const cleanM = cleanMappingLabel(month) || month;
    const key = getMonthKeyFromLabel(cleanM);
    const candidates = [month, cleanM, key, '_default', 'default'].filter(Boolean);
    for (const c of candidates) {
      if (pocketAuditMap[c]) return pocketAuditMap[c];
      const matchKey = Object.keys(pocketAuditMap).find(k => k.toLowerCase() === c.toLowerCase());
      if (matchKey) return pocketAuditMap[matchKey];
    }
    return null;
  };

  const [metrics, setMetrics] = useState<PocketAuditMetrics>(() => {
    const remote = resolveRemotePocketAudit(selectedMonth);
    if (remote) return { ...EMPTY_POCKET_METRICS, ...remote };
    try {
      const userKey = currentUser?.username || 'user';
      const saved = localStorage.getItem(`app_matrics_amount_${userKey}_${selectedMonth}`);
      if (saved) return { ...EMPTY_POCKET_METRICS, ...JSON.parse(saved) };
      const fallback = localStorage.getItem(`app_matrics_amount_${userKey}`);
      if (fallback) return { ...EMPTY_POCKET_METRICS, ...JSON.parse(fallback) };
    } catch {}
    return { ...EMPTY_POCKET_METRICS };
  });

  const auditDebounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const auditDirtyRef = React.useRef(false);
  const pendingSaveRef = React.useRef<{ month: string; metrics: PocketAuditMetrics } | null>(null);
  const onSaveRef = React.useRef(onSavePocketAudit);
  onSaveRef.current = onSavePocketAudit;

  const flushPendingSave = React.useCallback(() => {
    if (auditDebounceRef.current) {
      clearTimeout(auditDebounceRef.current);
      auditDebounceRef.current = null;
    }
    if (pendingSaveRef.current) {
      const pending = pendingSaveRef.current;
      pendingSaveRef.current = null;
      auditDirtyRef.current = false;
      onSaveRef.current?.(pending.month, pending.metrics);
    }
  }, []);

  useEffect(() => {
    return () => {
      flushPendingSave();
    };
  }, [flushPendingSave]);

  useEffect(() => {
    if (auditDirtyRef.current) return;
    const remote = resolveRemotePocketAudit(selectedMonth);
    const userKey = currentUser?.username || 'user';
    if (remote) {
      const next = { ...EMPTY_POCKET_METRICS, ...remote };
      setMetrics(next);
      try {
        localStorage.setItem(`app_matrics_amount_${userKey}_${selectedMonth}`, JSON.stringify(next));
      } catch {}
      return;
    }
    if (pocketAuditVersion > 0 && pocketAuditMap && Object.keys(pocketAuditMap).length === 0) {
      setMetrics({ ...EMPTY_POCKET_METRICS });
      try {
        localStorage.removeItem(`app_matrics_amount_${userKey}_${selectedMonth}`);
      } catch {}
      return;
    }
    try {
      const saved = localStorage.getItem(`app_matrics_amount_${userKey}_${selectedMonth}`);
      if (saved) {
        setMetrics({ ...EMPTY_POCKET_METRICS, ...JSON.parse(saved) });
        return;
      }
      const fallback = localStorage.getItem(`app_matrics_amount_${userKey}`);
      if (fallback) {
        setMetrics({ ...EMPTY_POCKET_METRICS, ...JSON.parse(fallback) });
        return;
      }
    } catch {}
    setMetrics({ ...EMPTY_POCKET_METRICS });
  }, [selectedMonth, currentUser?.username, pocketAuditMap, pocketAuditVersion]);

  const updateMetric = (field: 'cityBank' | 'bkash' | 'nagad' | 'cash' | 'moneyBag', value: string) => {
    auditDirtyRef.current = true;
    setMetrics(prev => {
      const next = { ...prev, [field]: value };
      try {
        const userKey = currentUser?.username || 'user';
        localStorage.setItem(`app_matrics_amount_${userKey}_${selectedMonth}`, JSON.stringify(next));
        localStorage.setItem(`app_matrics_amount_${userKey}`, JSON.stringify(next));
      } catch {}
      pendingSaveRef.current = { month: selectedMonth, metrics: next };
      if (auditDebounceRef.current) clearTimeout(auditDebounceRef.current);
      auditDebounceRef.current = setTimeout(() => {
        auditDebounceRef.current = null;
        pendingSaveRef.current = null;
        auditDirtyRef.current = false;
        onSaveRef.current?.(selectedMonth, next);
      }, 650);
      return next;
    });
  };

  const handleResetMetrics = () => {
    if (auditDebounceRef.current) {
      clearTimeout(auditDebounceRef.current);
      auditDebounceRef.current = null;
    }
    pendingSaveRef.current = null;
    auditDirtyRef.current = false;
    const empty = { ...EMPTY_POCKET_METRICS };
    setMetrics(empty);
    try {
      const userKey = currentUser?.username || 'user';
      localStorage.setItem(`app_matrics_amount_${userKey}_${selectedMonth}`, JSON.stringify(empty));
      localStorage.setItem(`app_matrics_amount_${userKey}`, JSON.stringify(empty));
    } catch {}
    onSaveRef.current?.(selectedMonth, empty);
  };

  const selectedMapping = useMemo(() => findMonthMapping(monthMappings, selectedMonth), [monthMappings, selectedMonth]);
  const activeMonthTransactions = useMemo(() => {
    return transactions.filter(tx => {
      const txDate = normalizeDate(tx.date);
      if (selectedMapping) {
        return txDate >= selectedMapping.startDate && txDate <= selectedMapping.endDate;
      }
      const monthKey = getMonthKeyFromLabel(selectedMonth) || selectedMonth;
      return txDate.startsWith(monthKey);
    });
  }, [transactions, selectedMapping, selectedMonth]);

  const activeMonthInc = useMemo(() =>
    activeMonthTransactions.reduce((acc, tx) => tx.type === 'Income' ? acc + evaluateExpression(tx.value) : acc, 0),
    [activeMonthTransactions]
  );
  const activeMonthExp = useMemo(() =>
    activeMonthTransactions.reduce((acc, tx) => tx.type === 'Expense' ? acc + evaluateExpression(tx.value) : acc, 0),
    [activeMonthTransactions]
  );
  const activeMonthlyBalance = activeMonthInc - activeMonthExp;

  const numCityBank = parseFloat(metrics.cityBank) || 0;
  const numBkash = parseFloat(metrics.bkash) || 0;
  const numNagad = parseFloat(metrics.nagad) || 0;
  const numCash = parseFloat(metrics.cash) || 0;
  const numMoneyBag = parseFloat(metrics.moneyBag) || 0;

  const totalMatricsAmount = numCityBank + numBkash + numNagad + numCash + numMoneyBag;
  const difference = totalMatricsAmount - activeMonthlyBalance;

  const handleClose = () => {
    flushPendingSave();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        onClick={handleClose}
        className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn overflow-y-auto"
      >
        <div
          onClick={e => e.stopPropagation()}
          className="bg-[#0F4F4B] text-[#F0FDFA] w-full max-w-md rounded-2xl border border-teal-700/80 shadow-2xl overflow-hidden animate-modalSpring my-auto"
        >
          <div className="px-3.5 py-2.5 bg-[#093735] border-b border-teal-800/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-xs sm:text-sm font-black text-[#F0FDFA] truncate">
                Manual Pocket Balance Audit
              </h3>
              {selectedMonth && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-900/80 text-emerald-300 border border-teal-700/60 shrink-0">
                  {selectedMonth}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleResetMetrics}
                className="text-[10px] sm:text-xs font-bold text-teal-200 hover:text-white flex items-center gap-1 cursor-pointer px-2 py-1 rounded-lg bg-[#0F4F4B] hover:bg-teal-800/80 border border-teal-700/60 transition-colors active:scale-95"
                title={t('Reset', 'রিসেট')}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('Reset', 'রিসেট')}</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="w-7 h-7 flex items-center justify-center text-teal-300 hover:text-white rounded-full bg-[#0F4F4B] hover:bg-teal-800/80 border border-teal-700/60 cursor-pointer transition-colors"
                aria-label={t('Close', 'বন্ধ করুন')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="bg-[#093735]/90 text-teal-300/90 border-b border-teal-800/80">
                <th
                  scope="col"
                  className="w-[52%] py-1.5 px-3 text-[10px] font-black uppercase tracking-wider border-r border-teal-800/60"
                >
                  Source
                </th>
                <th
                  scope="col"
                  className="w-[48%] py-1.5 px-3 text-[10px] font-black uppercase tracking-wider text-right"
                >
                  Value
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-teal-800/50 text-xs text-[#F0FDFA]">
              {[
                { key: 'cityBank' as const, label: 'Bank' },
                { key: 'bkash' as const, label: 'Bkash' },
                { key: 'nagad' as const, label: 'Nagad' },
                { key: 'cash' as const, label: 'Cash' },
                { key: 'moneyBag' as const, label: 'Wallet' }
              ].map(row => (
                <tr key={row.key} className="hover:bg-teal-900/30 transition-colors">
                  <td className="py-1.5 px-3 border-r border-teal-800/60 font-semibold text-[#F0FDFA]">
                    {row.label}
                  </td>
                  <td className="py-1 px-2 sm:px-3 text-right">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={metrics[row.key]}
                      onChange={e => updateMetric(row.key, e.target.value)}
                      placeholder="0"
                      className="w-full h-7 text-right font-mono font-bold px-2 bg-white border border-teal-700/70 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-400 text-xs tabular-nums"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#093735] border-t-2 border-teal-700/80 text-xs font-extrabold">
                <td className="py-2 px-3 border-r border-teal-800/60 text-teal-200">
                  Pocket In Total:
                </td>
                <td className="py-2 px-3 text-right font-mono text-[#F0FDFA] tabular-nums">
                  {formatNumberLocale(totalMatricsAmount, lang)}
                </td>
              </tr>
              <tr className="bg-[#093735] border-t border-teal-800/60 text-xs font-extrabold">
                <td className="py-2 px-3 border-r border-teal-800/60 text-teal-200">
                  Apps Balance
                </td>
                <td className="py-2 px-3 text-right font-mono text-[#F0FDFA] tabular-nums">
                  {formatNumberLocale(activeMonthlyBalance, lang)}
                </td>
              </tr>
              <tr className="bg-[#062B29] border-t border-teal-700/80 text-xs font-black">
                <td className="py-2 px-3 border-r border-teal-800/60 text-teal-100">
                  Difference:
                </td>
                <td
                  className={`py-2 px-3 text-right font-mono tabular-nums ${
                    difference < 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {difference >= 0 ? '+' : ''}
                  {formatNumberLocale(difference, lang)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </ModalPortal>
  );
};


