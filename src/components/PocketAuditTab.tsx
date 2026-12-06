import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { RotateCcw } from 'lucide-react';
import { AppUser, Transaction, MonthMapping, PocketAuditMetrics } from '../types';
import {
  formatNumberLocale,
  normalizeDate,
  getMonthKeyFromLabel,
  cleanMappingLabel,
  findMonthMapping
} from '../utils/dateUtils';
import { evaluateExpression } from '../utils/calcUtils';

interface PocketAuditTabProps {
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

export const PocketAuditTab: React.FC<PocketAuditTabProps> = React.memo(({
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
  const resolveRemotePocketAudit = useCallback((month: string): PocketAuditMetrics | null => {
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
  }, [pocketAuditMap]);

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

  const auditDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const auditDirtyRef = useRef(false);
  const pendingSaveRef = useRef<{ month: string; metrics: PocketAuditMetrics } | null>(null);
  const onSaveRef = useRef(onSavePocketAudit);
  onSaveRef.current = onSavePocketAudit;

  const flushPendingSave = useCallback(() => {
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
  }, [selectedMonth, currentUser?.username, pocketAuditMap, pocketAuditVersion, resolveRemotePocketAudit]);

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

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4 pb-16 animate-fadeIn px-1 sm:px-3">
      <div className="bg-[#0F4F4B] text-[#F0FDFA] w-full rounded-2xl border border-teal-700/80 shadow-md overflow-hidden">
        <div className="px-4 py-3 bg-[#093735] border-b border-teal-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-[#F0FDFA] truncate">
              Manual Pocket Balance Audit
            </h2>
            {selectedMonth && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-900/80 text-emerald-300 border border-teal-700/60 shrink-0">
                {selectedMonth}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleResetMetrics}
            className="text-[10px] sm:text-xs font-bold text-teal-200 hover:text-white flex items-center gap-1 cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#0F4F4B] hover:bg-teal-800/80 border border-teal-700/60 transition-colors active:scale-95 shrink-0"
            title={t('Reset', 'রিসেট')}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t('Reset', 'রিসেট')}</span>
          </button>
        </div>

        <table className="w-full table-fixed text-left border-collapse">
          <thead>
            <tr className="bg-[#093735]/90 text-teal-300/90 border-b border-teal-800/80">
              <th
                scope="col"
                className="w-[52%] py-2 px-3.5 sm:px-4 text-[10px] sm:text-[11px] font-black uppercase tracking-wider border-r border-teal-800/60"
              >
                Source
              </th>
              <th
                scope="col"
                className="w-[48%] py-2 px-3.5 sm:px-4 text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-right"
              >
                Value
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-teal-800/50 text-xs sm:text-sm text-[#F0FDFA]">
            {[
              { key: 'cityBank' as const, label: 'Bank' },
              { key: 'bkash' as const, label: 'Bkash' },
              { key: 'nagad' as const, label: 'Nagad' },
              { key: 'cash' as const, label: 'Cash' },
              { key: 'moneyBag' as const, label: 'Wallet' }
            ].map(row => (
              <tr key={row.key} className="hover:bg-teal-900/30 transition-colors">
                <td className="py-2.5 px-3.5 sm:px-4 border-r border-teal-800/60 font-semibold text-[#F0FDFA]">
                  {row.label}
                </td>
                <td className="py-1.5 px-3 sm:px-4 text-right">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={metrics[row.key]}
                    onChange={e => updateMetric(row.key, e.target.value)}
                    placeholder="0"
                    className="w-full h-9 text-right font-mono font-bold px-2.5 bg-white border border-teal-700/70 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-400 text-xs sm:text-sm tabular-nums"
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[#093735] border-t-2 border-teal-700/80 text-xs sm:text-sm font-extrabold">
              <td className="py-2.5 px-3.5 sm:px-4 border-r border-teal-800/60 text-teal-200">
                Pocket In Total:
              </td>
              <td className="py-2.5 px-3.5 sm:px-4 text-right font-mono text-[#F0FDFA] tabular-nums">
                {formatNumberLocale(totalMatricsAmount, lang)}
              </td>
            </tr>
            <tr className="bg-[#093735] border-t border-teal-800/60 text-xs sm:text-sm font-extrabold">
              <td className="py-2.5 px-3.5 sm:px-4 border-r border-teal-800/60 text-teal-200">
                Apps Balance
              </td>
              <td className="py-2.5 px-3.5 sm:px-4 text-right font-mono text-[#F0FDFA] tabular-nums">
                {formatNumberLocale(activeMonthlyBalance, lang)}
              </td>
            </tr>
            <tr className="bg-[#062B29] border-t border-teal-700/80 text-xs sm:text-sm font-black">
              <td className="py-3 px-3.5 sm:px-4 border-r border-teal-800/60 text-teal-100">
                Difference:
              </td>
              <td
                className={`py-3 px-3.5 sm:px-4 text-right font-mono tabular-nums ${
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
  );
});

PocketAuditTab.displayName = 'PocketAuditTab';
