import { fetchSheetApi } from './sheetApi';
import type { CostTask, Transaction } from '../types';
import { formatCleanDateTime, formatTaskCreatedAt, normalizeDate, normalizeTime } from './dateUtils';

export interface PendingSyncItem {
  id: string;
  action: string;
  sheetTab: string;
  payload: any;
  createdAt: number;
  updatedAt?: number;
  attempts?: number;
  nextRetryAt?: number;
}

const QUEUE_KEY = 'app_offline_sync_queue_v1';
const MAX_RETRY_BACKOFF_MS = 60_000;
const BASE_RETRY_BACKOFF_MS = 2_500;
const MAX_QUEUE_LENGTH = 500;

type QueueListener = (count: number) => void;
const listeners = new Set<QueueListener>();

function normalizeAction(action: string): string {
  return String(action || '').trim().toLowerCase();
}

function normalizeTab(tab: string): string {
  return String(tab || '').trim().toLowerCase();
}

function getPayloadRecordId(payload: any): string {
  return String(payload?.id ?? '').trim();
}

function notifyListeners(count: number): void {
  listeners.forEach(fn => {
    try {
      fn(count);
    } catch {}
  });
}

export function subscribeOfflineQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Get all pending offline items from persistent outbox queue
 */
export function getOfflineQueue(): PendingSyncItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getOfflineQueueCount(): number {
  return getOfflineQueue().length;
}

function writeOfflineQueue(queue: PendingSyncItem[]): void {
  try {
    const trimmed = queue.length > MAX_QUEUE_LENGTH ? queue.slice(queue.length - MAX_QUEUE_LENGTH) : queue;
    localStorage.setItem(QUEUE_KEY, JSON.stringify(trimmed));
    notifyListeners(trimmed.length);
  } catch (err) {
    console.warn('[OFFLINE QUEUE] Error persisting queue:', err);
  }
}

// Actions where only the latest payload per tab matters (safe snapshot replacement)
const SINGLETON_TAB_ACTIONS = new Set([
  'savemoneyplantstartdate',
  'savemoneyplantdata',
  'savebajarlist',
  'savebajaritems',
  'savepocketaudit',
  'savebougift',
  'saveupcoming3month',
  'savemappings',
  'setdefaultmonth',
  'savecategories'
]);

/**
 * Pure coalescing reducer for the offline outbox queue.
 * - insert + update (same tab & id) -> single insert with latest payload
 * - insert + delete (same tab & id) -> cancels both (zero network requests)
 * - update + update (same tab & id) -> single update with latest payload
 * - update + delete (same tab & id) -> drop update, keep delete
 * - Same lifecycle coalescing for inserttask / updatetask / deletetask
 * - Latest-wins replacement for singleton snapshot actions, savebudget (per month), and money plant day actions (per day)
 */
export function coalesceQueueItem(
  existingQueue: PendingSyncItem[],
  incoming: PendingSyncItem
): PendingSyncItem[] {
  const queue = existingQueue.slice();
  const act = normalizeAction(incoming.action);
  const tab = normalizeTab(incoming.sheetTab);
  const recId = getPayloadRecordId(incoming.payload);

  // 1. Transaction lifecycle coalescing (insert / update / delete)
  if ((act === 'insert' || act === 'update' || act === 'delete') && recId) {
    if (act === 'delete') {
      let cancelledLocalInsert = false;
      const filtered = queue.filter(q => {
        if (normalizeTab(q.sheetTab) !== tab || getPayloadRecordId(q.payload) !== recId) return true;
        const qa = normalizeAction(q.action);
        if (qa === 'insert') {
          cancelledLocalInsert = true;
          return false;
        }
        if (qa === 'update' || qa === 'delete') {
          return false;
        }
        return true;
      });
      if (cancelledLocalInsert) return filtered;
      filtered.push(incoming);
      return filtered;
    }

    if (act === 'update') {
      let merged = false;
      const next = queue.map(q => {
        if (merged) return q;
        if (normalizeTab(q.sheetTab) !== tab || getPayloadRecordId(q.payload) !== recId) return q;
        const qa = normalizeAction(q.action);
        if (qa === 'insert') {
          merged = true;
          return {
            ...q,
            updatedAt: incoming.updatedAt || incoming.createdAt,
            nextRetryAt: 0,
            payload: { ...q.payload, ...incoming.payload, action: 'insert' }
          };
        }
        if (qa === 'update') {
          merged = true;
          return {
            ...q,
            updatedAt: incoming.updatedAt || incoming.createdAt,
            nextRetryAt: 0,
            payload: { ...q.payload, ...incoming.payload, action: 'update' }
          };
        }
        return q;
      });
      if (!merged) next.push(incoming);
      return next;
    }

    if (act === 'insert') {
      const filtered = queue.filter(q => {
        if (normalizeTab(q.sheetTab) !== tab || getPayloadRecordId(q.payload) !== recId) return true;
        return normalizeAction(q.action) !== 'insert';
      });
      filtered.push(incoming);
      return filtered;
    }
  }

  // 2. Task lifecycle coalescing (inserttask / updatetask / deletetask)
  if ((act === 'inserttask' || act === 'updatetask' || act === 'deletetask') && recId) {
    if (act === 'deletetask') {
      let cancelledLocalInsert = false;
      const filtered = queue.filter(q => {
        if (normalizeTab(q.sheetTab) !== tab || getPayloadRecordId(q.payload) !== recId) return true;
        const qa = normalizeAction(q.action);
        if (qa === 'inserttask') {
          cancelledLocalInsert = true;
          return false;
        }
        if (qa === 'updatetask' || qa === 'deletetask') {
          return false;
        }
        return true;
      });
      if (cancelledLocalInsert) return filtered;
      filtered.push(incoming);
      return filtered;
    }

    if (act === 'updatetask') {
      let merged = false;
      const next = queue.map(q => {
        if (merged) return q;
        if (normalizeTab(q.sheetTab) !== tab || getPayloadRecordId(q.payload) !== recId) return q;
        const qa = normalizeAction(q.action);
        if (qa === 'inserttask') {
          merged = true;
          return {
            ...q,
            updatedAt: incoming.updatedAt || incoming.createdAt,
            nextRetryAt: 0,
            payload: { ...q.payload, ...incoming.payload, action: q.payload?.action || 'insertTask' }
          };
        }
        if (qa === 'updatetask') {
          merged = true;
          return {
            ...q,
            updatedAt: incoming.updatedAt || incoming.createdAt,
            nextRetryAt: 0,
            payload: { ...q.payload, ...incoming.payload, action: q.payload?.action || 'updateTask' }
          };
        }
        return q;
      });
      if (!merged) next.push(incoming);
      return next;
    }

    if (act === 'inserttask') {
      const filtered = queue.filter(q => {
        if (normalizeTab(q.sheetTab) !== tab || getPayloadRecordId(q.payload) !== recId) return true;
        return normalizeAction(q.action) !== 'inserttask';
      });
      filtered.push(incoming);
      return filtered;
    }
  }

  // 3. Budget latest-wins per (tab, month)
  if (act === 'savebudget' || act === 'setbudget') {
    const monthKey = String(incoming.payload?.month || incoming.payload?.defaultMonth || '').trim().toLowerCase();
    const filtered = queue.filter(q => {
      const qa = normalizeAction(q.action);
      if ((qa !== 'savebudget' && qa !== 'setbudget') || normalizeTab(q.sheetTab) !== tab) return true;
      const qMonth = String(q.payload?.month || q.payload?.defaultMonth || '').trim().toLowerCase();
      return qMonth !== monthKey;
    });
    filtered.push(incoming);
    return filtered;
  }

  // 4. Money Plant day latest-wins per (tab, day)
  if (act === 'savemoneyplantday' || act === 'deletemoneyplantday') {
    const dayNum = Number(incoming.payload?.day || 0);
    if (dayNum > 0) {
      const filtered = queue.filter(q => {
        const qa = normalizeAction(q.action);
        if ((qa !== 'savemoneyplantday' && qa !== 'deletemoneyplantday') || normalizeTab(q.sheetTab) !== tab) return true;
        return Number(q.payload?.day || 0) !== dayNum;
      });
      filtered.push(incoming);
      return filtered;
    }
  }

  // 5. Singleton snapshot actions per tab (latest payload wins)
  if (SINGLETON_TAB_ACTIONS.has(act)) {
    const filtered = queue.filter(q => !(normalizeAction(q.action) === act && normalizeTab(q.sheetTab) === tab));
    filtered.push(incoming);
    return filtered;
  }

  // 6. User lifecycle deduplication (saveuser / deleteuser by username)
  if (act === 'saveuser' || act === 'deleteuser') {
    const uname = String(incoming.payload?.username || incoming.payload?.originalUsername || '').trim().toLowerCase();
    if (uname) {
      const filtered = queue.filter(q => {
        const qa = normalizeAction(q.action);
        if (qa !== 'saveuser' && qa !== 'deleteuser') return true;
        const qu = String(q.payload?.username || q.payload?.originalUsername || '').trim().toLowerCase();
        return qu !== uname;
      });
      filtered.push(incoming);
      return filtered;
    }
  }

  queue.push(incoming);
  return queue;
}

/**
 * Save pending offline item to persistent outbox queue with automatic coalescing.
 */
export function addToOfflineQueue(
  item: Omit<PendingSyncItem, 'id' | 'createdAt' | 'updatedAt' | 'attempts' | 'nextRetryAt'>
): void {
  try {
    const now = Date.now();
    const newItem: PendingSyncItem = {
      ...item,
      id: `${now}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: now,
      updatedAt: now,
      attempts: 0,
      nextRetryAt: 0
    };
    const nextQueue = coalesceQueueItem(getOfflineQueue(), newItem);
    writeOfflineQueue(nextQueue);
  } catch (err) {
    console.warn('[OFFLINE QUEUE] Error saving queue item:', err);
  }
}

/**
 * Remove specific item from queue by ID
 */
export function removeFromOfflineQueue(id: string): void {
  const queue = getOfflineQueue();
  const next = queue.filter(i => i.id !== id);
  if (next.length !== queue.length) {
    writeOfflineQueue(next);
  }
}

/**
 * Remove any pending offline insert/update matching a deleted transaction ID so it cannot reappear on sync.
 */
export function removeOfflineQueueInsertsById(sheetTab: string, txId: string): void {
  const targetId = String(txId).trim();
  const tab = normalizeTab(sheetTab);
  const queue = getOfflineQueue();
  if (queue.length === 0 || !targetId) return;
  const filtered = queue.filter(item => {
    const qa = normalizeAction(item.action);
    if (
      (qa === 'insert' || qa === 'update') &&
      normalizeTab(item.sheetTab) === tab &&
      getPayloadRecordId(item.payload) === targetId
    ) {
      return false;
    }
    return true;
  });
  if (filtered.length !== queue.length) {
    writeOfflineQueue(filtered);
  }
}

/**
 * Check whether the outbox currently has a queued mutation matching any of the given actions for a tab.
 */
export function hasQueuedActionForTab(
  sheetTab: string,
  actions: string[],
  queueSnapshot?: PendingSyncItem[]
): boolean {
  const queue = queueSnapshot ?? getOfflineQueue();
  if (queue.length === 0) return false;
  const tab = normalizeTab(sheetTab);
  const actionSet = new Set(actions.map(normalizeAction));
  return queue.some(q => normalizeTab(q.sheetTab) === tab && actionSet.has(normalizeAction(q.action)));
}

/**
 * Overlay pending offline transaction inserts, updates, and deletes onto a fresh cloud snapshot
 * so newer local edits are never overwritten or deleted records resurrected during sync.
 */
export function applyOutboxToTransactions(
  cloudTransactions: Transaction[],
  sheetTab: string,
  queueSnapshot?: PendingSyncItem[],
  inFlightInserts?: Map<string, Transaction>,
  inFlightUpdates?: Map<string, Transaction>,
  inFlightDeletes?: Set<string>
): Transaction[] {
  const queue = queueSnapshot ?? getOfflineQueue();
  const tab = normalizeTab(sheetTab);

  const deletedIds = new Set<string>(inFlightDeletes ? Array.from(inFlightDeletes) : []);
  const pendingUpdates = new Map<string, any>();
  const pendingInserts: Transaction[] = [];

  for (let i = 0; i < queue.length; i++) {
    const q = queue[i];
    if (normalizeTab(q.sheetTab) !== tab) continue;
    const act = normalizeAction(q.action);
    const id = getPayloadRecordId(q.payload);
    if (!id) continue;
    if (act === 'delete') {
      deletedIds.add(id);
      pendingUpdates.delete(id);
    } else if (act === 'update') {
      if (!deletedIds.has(id)) {
        pendingUpdates.set(id, { ...(pendingUpdates.get(id) || {}), ...q.payload });
      }
    } else if (act === 'insert') {
      deletedIds.delete(id);
      pendingInserts.push({
        id,
        datetime: formatCleanDateTime(q.payload.datetime, 'en') || q.payload.datetime || '',
        type: String(q.payload.type || '').toLowerCase().includes('inc') ? 'Income' : 'Expense',
        category: String(q.payload.category || ''),
        date: normalizeDate(q.payload.date),
        value: Math.abs(Number(q.payload.value) || 0),
        note: String(q.payload.note || '')
      });
    }
  }

  // Merge in-flight (not yet queued) edits on top
  if (inFlightUpdates) {
    inFlightUpdates.forEach((tx, id) => {
      if (!deletedIds.has(id)) {
        pendingUpdates.set(id, tx);
      }
    });
  }

  const seenIds = new Set<string>();
  const merged: Transaction[] = [];

  for (let i = 0; i < cloudTransactions.length; i++) {
    const tx = cloudTransactions[i];
    if (deletedIds.has(tx.id)) continue;
    seenIds.add(tx.id);
    const patch = pendingUpdates.get(tx.id);
    if (patch) {
      merged.push({
        ...tx,
        datetime: patch.datetime ? (formatCleanDateTime(patch.datetime, 'en') || patch.datetime) : tx.datetime,
        type: patch.type ? (String(patch.type).toLowerCase().includes('inc') ? 'Income' : 'Expense') : tx.type,
        category: patch.category !== undefined ? String(patch.category) : tx.category,
        date: patch.date ? normalizeDate(patch.date) : tx.date,
        value: patch.value !== undefined ? Math.abs(Number(patch.value) || 0) : tx.value,
        note: patch.note !== undefined ? String(patch.note) : tx.note
      });
    } else {
      merged.push(tx);
    }
  }

  const prepend: Transaction[] = [];
  if (inFlightInserts) {
    inFlightInserts.forEach((tx, id) => {
      if (!seenIds.has(id) && !deletedIds.has(id)) {
        seenIds.add(id);
        prepend.push(pendingUpdates.get(id) ? { ...tx, ...pendingUpdates.get(id) } : tx);
      }
    });
  }
  for (let i = pendingInserts.length - 1; i >= 0; i--) {
    const tx = pendingInserts[i];
    if (!seenIds.has(tx.id) && !deletedIds.has(tx.id)) {
      seenIds.add(tx.id);
      prepend.push(tx);
    }
  }

  return prepend.length > 0 ? [...prepend, ...merged] : merged;
}

/**
 * Overlay pending offline task inserts, updates, and deletes onto a fresh cloud task snapshot.
 */
export function applyOutboxToTasks(
  cloudTasks: CostTask[],
  sheetTab: string,
  queueSnapshot?: PendingSyncItem[]
): CostTask[] {
  const queue = queueSnapshot ?? getOfflineQueue();
  if (queue.length === 0) return cloudTasks;
  const tab = normalizeTab(sheetTab);

  const deletedIds = new Set<string>();
  const pendingUpdates = new Map<string, any>();
  const pendingInserts: CostTask[] = [];

  for (let i = 0; i < queue.length; i++) {
    const q = queue[i];
    if (normalizeTab(q.sheetTab) !== tab) continue;
    const act = normalizeAction(q.action);
    const id = getPayloadRecordId(q.payload);
    if (!id) continue;
    if (act === 'deletetask') {
      deletedIds.add(id);
      pendingUpdates.delete(id);
    } else if (act === 'updatetask') {
      if (!deletedIds.has(id)) {
        pendingUpdates.set(id, { ...(pendingUpdates.get(id) || {}), ...q.payload });
      }
    } else if (act === 'inserttask') {
      deletedIds.delete(id);
      pendingInserts.push({
        id,
        title: String(q.payload.title || '').trim(),
        dueDate: normalizeDate(q.payload.dueDate),
        dueTime: normalizeTime(q.payload.dueTime || '09:00'),
        amount: Number(q.payload.amount) || 0,
        category: String(q.payload.category || 'General'),
        priority: q.payload.priority === 'high' ? 'high' : q.payload.priority === 'low' ? 'low' : 'medium',
        notes: String(q.payload.notes || ''),
        status: q.payload.status === 'completed' ? 'completed' : 'pending',
        reminderDaysBefore: Number(q.payload.reminderDaysBefore ?? 1),
        autoNotify: q.payload.autoNotify !== false,
        createdBy: String(q.payload.createdBy || sheetTab),
        createdAt: formatTaskCreatedAt(String(q.payload.createdAt || ''))
      });
    }
  }

  if (deletedIds.size === 0 && pendingUpdates.size === 0 && pendingInserts.length === 0) {
    return cloudTasks;
  }

  const seenIds = new Set<string>();
  const merged: CostTask[] = [];
  for (let i = 0; i < cloudTasks.length; i++) {
    const t = cloudTasks[i];
    if (deletedIds.has(t.id)) continue;
    seenIds.add(t.id);
    const patch = pendingUpdates.get(t.id);
    if (patch) {
      merged.push({
        ...t,
        ...patch,
        id: t.id,
        dueDate: patch.dueDate ? normalizeDate(patch.dueDate) : t.dueDate,
        dueTime: patch.dueTime ? normalizeTime(patch.dueTime) : t.dueTime,
        amount: patch.amount !== undefined ? (Number(patch.amount) || 0) : t.amount
      });
    } else {
      merged.push(t);
    }
  }

  const prepend: CostTask[] = [];
  for (let i = pendingInserts.length - 1; i >= 0; i--) {
    const t = pendingInserts[i];
    if (!seenIds.has(t.id) && !deletedIds.has(t.id) && t.title) {
      seenIds.add(t.id);
      prepend.push(t);
    }
  }

  return prepend.length > 0 ? [...prepend, ...merged] : merged;
}

/**
 * Verifies a Google Apps Script proxy/direct HTTP response actually succeeded.
 * Rejects HTTP errors, HTML exception pages, and JSON `{ result: 'error' }` payloads
 * so failed writes are never silently discarded from the offline outbox.
 */
export async function verifySheetResponseOk(res: Response): Promise<boolean> {
  if (!res.ok) return false;
  try {
    const text = await res.text();
    if (!text) return true;
    const trimmed = text.trim();
    if (trimmed.startsWith('<')) {
      return false;
    }
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') {
      if (parsed.result === 'error' || parsed.success === false || parsed.appsScriptError) {
        return false;
      }
      return true;
    }
    return true;
  } catch {
    return false;
  }
}

let inFlightQueuePromise: Promise<number> | null = null;

/**
 * Process and flush all due pending offline items to Google Sheets in FIFO order.
 * - Uses fetchSheetApi directly (skips non-existent /api/sheet-proxy on native Android APK)
 * - Verifies JSON response success before removing an item
 * - Stops immediately if network drops mid-flush
 * - Applies exponential backoff on per-item failures without discarding data
 */
export async function processOfflineQueue(
  onSuccessToast?: (count: number) => void,
  options?: { ignoreBackoff?: boolean }
): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  if (inFlightQueuePromise) {
    return inFlightQueuePromise;
  }

  const run = async (): Promise<number> => {
    const snapshot = getOfflineQueue();
    if (snapshot.length === 0) return 0;

    const now = Date.now();
    let syncedCount = 0;
    const syncedIds = new Set<string>();
    const retryUpdates = new Map<string, { attempts: number; nextRetryAt: number }>();

    for (const item of snapshot) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        break;
      }
      if (!options?.ignoreBackoff && item.nextRetryAt && item.nextRetryAt > now) {
        continue;
      }

      try {
        const res = await fetchSheetApi('/api/sheet-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.payload)
        }, 12000);

        const ok = await verifySheetResponseOk(res);
        if (ok) {
          syncedIds.add(item.id);
          syncedCount++;
          // Remove immediately so a crash/reload mid-flush won't re-send already-synced items
          removeFromOfflineQueue(item.id);
        } else {
          const attempts = (item.attempts || 0) + 1;
          const backoff = Math.min(MAX_RETRY_BACKOFF_MS, BASE_RETRY_BACKOFF_MS * Math.pow(2, attempts - 1));
          retryUpdates.set(item.id, { attempts, nextRetryAt: Date.now() + backoff });
        }
      } catch (err: any) {
        const attempts = (item.attempts || 0) + 1;
        const backoff = Math.min(MAX_RETRY_BACKOFF_MS, BASE_RETRY_BACKOFF_MS * Math.pow(2, attempts - 1));
        retryUpdates.set(item.id, { attempts, nextRetryAt: Date.now() + backoff });
        // Abort remaining flush on transport failure so we don't wait through N timeouts
        if (err?.name === 'TypeError' || err?.name === 'AbortError') {
          break;
        }
      }
    }

    // Persist backoff metadata without clobbering any new items added concurrently
    if (retryUpdates.size > 0) {
      const current = getOfflineQueue();
      let changed = false;
      const updated = current.map(q => {
        if (syncedIds.has(q.id)) return q;
        const meta = retryUpdates.get(q.id);
        if (meta) {
          changed = true;
          return { ...q, attempts: meta.attempts, nextRetryAt: meta.nextRetryAt };
        }
        return q;
      });
      if (changed) writeOfflineQueue(updated);
    }

    if (syncedCount > 0 && onSuccessToast) {
      onSuccessToast(syncedCount);
    }

    return syncedCount;
  };

  inFlightQueuePromise = run().finally(() => {
    inFlightQueuePromise = null;
  });
  return inFlightQueuePromise;
}
