import React from 'react';
import { X, Trash2, Edit3, Tag } from 'lucide-react';
import { Transaction } from '../types';
import { formatNumberLocale, formatDateShortDemo } from '../utils/dateUtils';
import { cleanCategoryName } from '../utils/categoryUtils';
import { evaluateExpression } from '../utils/calcUtils';
import { CategoryIcon } from './CategoryIcon';
import { ModalPortal } from './ModalPortal';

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
        className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 animate-fadeIn"
        onClick={onClose}
      >
        <div
          className="bg-[#1B1F26]/95 backdrop-blur-xl text-zinc-100 w-full max-w-[360px] rounded-2xl p-4 shadow-2xl shadow-black/60 relative border border-white/10 animate-modalSpring max-h-[85vh] overflow-y-auto overscroll-contain my-auto"
          onClick={e => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Tag className="w-3.5 h-3.5 text-white shrink-0" />
            <h3 className="text-xs font-bold text-zinc-100 truncate max-w-[220px]">
              {cleanCategoryName(categoryName, lang)} {t('Details', 'এর হিসাব')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-full bg-white/[0.06] hover:bg-white/[0.12] cursor-pointer shrink-0 border border-white/10 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Category Total Header */}
        <div className="p-2.5 bg-white/[0.04] border border-white/[0.08] rounded-xl flex items-center justify-between mb-2.5">
          <div>
            <span className="text-[9.5px] text-zinc-400 block font-semibold">
              {t('Total Records', 'মোট সংখ্যা')}
            </span>
            <span className="text-xs font-bold text-zinc-100">
              {catTxs.length} {t('items', 'টি')}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[9.5px] text-zinc-400 block font-semibold">
              {isExpense ? t('Total Spent', 'মোট খরচ') : t('Total Income', 'মোট আয়')}
            </span>
            <span
              className={`text-xs font-extrabold tabular-nums ${
                isExpense ? 'text-[#FF6B4A]' : 'text-sky-400'
              }`}
            >
              {isExpense ? '-' : '+'}
              {formatNumberLocale(totalVal, lang)}
            </span>
          </div>
        </div>

        {/* Transactions List */}
        {catTxs.length === 0 ? (
          <p className="text-[11px] text-zinc-500 text-center py-6">
            {t('No transactions found in this category.', 'এই ক্যাটাগরিতে কোনো হিসাব নেই।')}
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[55vh] overflow-y-auto pr-0.5">
            {catTxs.map((tx, idx) => {
              const isTxExpense = tx.type === 'Expense';
              return (
                <div
                  key={tx.id ? `cat_tx_${tx.id}_${idx}` : `cat_tx_idx_${idx}`}
                  className="flex items-center justify-between p-2 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-xl transition-all group"
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <CategoryIcon category={tx.category} withBadge size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-zinc-100 text-[11px] truncate">
                          {cleanCategoryName(tx.category, lang)}
                        </span>
                        {tx.isAutoArrear && (
                          <span className="text-[8.5px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30 shrink-0">
                            {t('Auto', 'অটো')}
                          </span>
                        )}
                        <span className="text-[9.5px] text-zinc-400 shrink-0 font-medium">
                          {formatDateShortDemo(tx.date, lang)}
                        </span>
                      </div>
                      {tx.note && (
                        <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                          {tx.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-extrabold text-[11px] tabular-nums ${
                        isTxExpense ? 'text-[#FF6B4A]' : 'text-sky-400'
                      }`}
                    >
                      {isTxExpense ? '-' : '+'}{formatNumberLocale(tx.value, lang)}
                    </span>

                    {!isReadOnly && !tx.isAutoArrear && onEdit && onDelete && (
                      <div className="flex items-center gap-1 ml-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEdit(tx);
                          }}
                          className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white rounded hover:bg-white/[0.08] cursor-pointer transition-colors"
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
                          className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-[#FF6B4A] rounded hover:bg-white/[0.08] cursor-pointer transition-colors"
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
