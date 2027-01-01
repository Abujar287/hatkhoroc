import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';

export const UPCOMING_COST_CHANNEL_ID = 'upcoming_cost_reminders';
const DEFAULT_MORNING_TIME_KEY = 'hatkhoroc_due_morning_time';
const SCHEDULED_SIG_MAP_KEY = 'hatkhoroc_cap_due_sigs_v2';
const SCHEDULED_SLOTS_MAP_KEY = 'hatkhoroc_cap_due_slots_v2';
const SENT_TODAY_MAP_KEY = 'hatkhoroc_cap_due_sent_v1';
const REPEAT_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_REPEAT_SLOTS_PER_DAY = 12;

export interface UpcomingCostTaskInput {
  id: string;
  title: string;
  dueDate: string;
  dueTime?: string;
  amount?: number;
  notes?: string;
  status?: string;
  autoNotify?: boolean;
}

/**
 * Checks whether @capacitor/local-notifications is available on a native Capacitor build
 * (returns false in plain browsers, PWAs, or non-Capacitor WebViews).
 */
export function isCapacitorLocalNotificationsAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalNotifications');
  } catch {
    return false;
  }
}

/**
 * Generates a deterministic positive 32-bit integer notification ID from an item ID.
 * Mapped into [100000, 2147483000] to avoid collisions with system/update IDs.
 */
export function getDeterministicNotificationId(itemId: string): number {
  const str = String(itemId || '');
  let hash = 0x811c9dc5; // FNV-1a 32-bit offset basis
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const positive = Math.abs(hash | 0);
  return 100000 + (positive % 2147483000);
}

/**
 * Generates a deterministic notification ID for a specific 2-hour repeat slot of a task.
 */
export function getDeterministicSlotNotificationId(itemId: string, slotIndex: number): number {
  if (slotIndex === 0) return getDeterministicNotificationId(itemId);
  return getDeterministicNotificationId(`${itemId}__repeat_slot_${slotIndex}`);
}

/**
 * Returns the calm configured morning time (default 09:00 local time).
 */
export function getConfiguredDueMorningTime(): { hour: number; minute: number; timeStr: string } {
  let raw = '09:00';
  try {
    const saved = localStorage.getItem(DEFAULT_MORNING_TIME_KEY);
    if (saved && /^\d{1,2}:\d{2}$/.test(saved.trim())) raw = saved.trim();
  } catch {}
  const [hStr, mStr] = raw.split(':');
  const hour = Math.max(0, Math.min(23, parseInt(hStr, 10) || 9));
  const minute = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  return {
    hour,
    minute,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  };
}

export function setConfiguredDueMorningTime(timeStr: string): void {
  if (!/^\d{1,2}:\d{2}$/.test(timeStr.trim())) return;
  try {
    localStorage.setItem(DEFAULT_MORNING_TIME_KEY, timeStr.trim());
  } catch {}
}

function parseTimeOrMorningDefault(dueTime?: string): { hour: number; minute: number } {
  const clean = String(dueTime || '').trim();
  if (/^\d{1,2}:\d{2}$/.test(clean)) {
    const [hStr, mStr] = clean.split(':');
    const hour = Math.max(0, Math.min(23, parseInt(hStr, 10)));
    const minute = Math.max(0, Math.min(59, parseInt(mStr, 10)));
    if (!Number.isNaN(hour) && !Number.isNaN(minute)) return { hour, minute };
  }
  const def = getConfiguredDueMorningTime();
  return { hour: def.hour, minute: def.minute };
}

function isTaskActiveForReminder(task: UpcomingCostTaskInput | null | undefined): boolean {
  if (!task || !task.id || !task.dueDate) return false;
  if (task.autoNotify === false) return false;
  const st = String(task.status || 'pending').trim().toLowerCase();
  if (st.includes('complete') || st.includes('paid') || st.includes('done')) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(task.dueDate).trim());
}

function getLocalDateStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readJsonMap<T = string>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeJsonMap<T = string>(key: string, map: Record<string, T>): void {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {}
}

/**
 * Computes recurring notification trigger Dates for an active Upcoming Cost task:
 * - Future due date: single notification at the task's dueTime (or morning default).
 * - Due today & still pending: recurring every 2 hours from dueTime (or now + 60s if dueTime already passed)
 *   through the end of today (up to 12 slots), until marked completed or deleted.
 * - Past due dates: returns [] to avoid spamming old unclosed items.
 */
export function computeRecurringScheduleDates(
  task: UpcomingCostTaskInput,
  now = new Date()
): Date[] {
  if (!isTaskActiveForReminder(task)) return [];
  const dateStr = String(task.dueDate).trim();
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const d = parseInt(dStr, 10);
  if (!y || !m || !d) return [];

  const { hour, minute } = parseTimeOrMorningDefault(task.dueTime);
  const scheduledAt = new Date(y, m - 1, d, hour, minute, 0, 0);
  const todayStr = getLocalDateStr(now);

  // Future task: schedule single initial reminder on dueDate
  if (dateStr > todayStr) {
    return scheduledAt.getTime() > now.getTime() ? [scheduledAt] : [];
  }

  // Past task: do not spam historical items
  if (dateStr < todayStr) {
    return [];
  }

  // Due today: repeat every 2 hours until end of day (23:59:59)
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  const minStart = now.getTime() + 60 * 1000; // 60s buffer so Android AlarmManager always schedules reliably
  let cursor = scheduledAt.getTime() > minStart ? scheduledAt.getTime() : minStart;

  const dates: Date[] = [];
  while (cursor <= endOfToday && dates.length < MAX_REPEAT_SLOTS_PER_DAY) {
    dates.push(new Date(cursor));
    cursor += REPEAT_INTERVAL_MS;
  }
  return dates;
}

/**
 * Computes the first trigger Date for an Upcoming Cost task (kept for compatibility).
 */
export function computeCalmScheduleDate(
  task: UpcomingCostTaskInput,
  now = new Date()
): Date | null {
  const dates = computeRecurringScheduleDates(task, now);
  return dates.length > 0 ? dates[0] : null;
}

function buildTaskSignature(task: UpcomingCostTaskInput, todayStr: string): string {
  const { hour, minute } = parseTimeOrMorningDefault(task.dueTime);
  const isDueToday = String(task.dueDate || '').trim() === todayStr;
  return [
    String(task.dueDate || '').trim(),
    `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    String(task.title || '').trim(),
    String(Number(task.amount) || 0),
    String(task.notes || '').trim(),
    task.autoNotify === false ? '0' : '1',
    isDueToday ? `today:${todayStr}:2h` : 'future:1'
  ].join('|');
}

function buildNotificationSchema(
  task: UpcomingCostTaskInput,
  scheduleAt: Date,
  slotIndex: number,
  totalSlots: number,
  lang: 'en' | 'bn'
): LocalNotificationSchema {
  const id = getDeterministicSlotNotificationId(task.id, slotIndex);
  const isRepeat = totalSlots > 1 && slotIndex > 0;
  const title = lang === 'bn'
    ? (isRepeat ? `বকেয়া রিমাইন্ডার: ${task.title}` : `আজকের ডিউ: ${task.title}`)
    : (isRepeat ? `Reminder (Pending): ${task.title}` : `Due Today: ${task.title}`);

  const bodyParts: string[] = [];
  if (Number(task.amount) > 0) bodyParts.push(`৳${Number(task.amount).toLocaleString()}`);
  const h = scheduleAt.getHours();
  const min = scheduleAt.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  bodyParts.push(`${h12}:${String(min).padStart(2, '0')} ${ampm}`);
  if (isRepeat) {
    bodyParts.push(lang === 'bn' ? 'প্রতি ২ ঘণ্টায়' : 'Every 2h until done');
  }
  if (task.notes && task.notes.trim()) bodyParts.push(task.notes.trim().slice(0, 70));

  return {
    id,
    title,
    body: bodyParts.join(' • ') || task.dueDate,
    channelId: UPCOMING_COST_CHANNEL_ID,
    autoCancel: true,
    schedule: {
      at: scheduleAt,
      allowWhileIdle: true
    },
    extra: {
      targetTab: 'upcoming_cost',
      taskId: task.id,
      dueDate: task.dueDate,
      slotIndex
    }
  };
}

let channelReady = false;

async function ensureChannelOnce(): Promise<void> {
  if (channelReady || !isCapacitorLocalNotificationsAvailable()) return;
  try {
    await LocalNotifications.createChannel({
      id: UPCOMING_COST_CHANNEL_ID,
      name: 'Upcoming Cost Reminders',
      description: 'Due-date and every-2-hours reminders for pending Upcoming Cost items',
      importance: 4, // HIGH — appears in status bar even when app is closed
      visibility: 1, // PUBLIC
      vibration: true
    });
    channelReady = true;
  } catch (err) {
    console.warn('LocalNotifications createChannel warning:', err);
  }
}

/**
 * Cleanly checks & requests POST_NOTIFICATIONS permission on Android 13+.
 * Returns true if notifications are permitted.
 */
export async function ensureLocalNotificationPermission(): Promise<boolean> {
  if (!isCapacitorLocalNotificationsAvailable()) return false;
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current.display === 'granted') {
      await ensureChannelOnce();
      return true;
    }
    if (current.display === 'denied') {
      return false;
    }
    const requested = await LocalNotifications.requestPermissions();
    if (requested.display === 'granted') {
      await ensureChannelOnce();
      return true;
    }
    return false;
  } catch (err) {
    console.warn('LocalNotifications permission warning:', err);
    return false;
  }
}

function getAllDeterministicIdsForTask(taskId: string, slotsMap: Record<string, number[]>): number[] {
  const idSet = new Set<number>(slotsMap[taskId] || []);
  for (let i = 0; i < MAX_REPEAT_SLOTS_PER_DAY; i++) {
    idSet.add(getDeterministicSlotNotificationId(taskId, i));
  }
  return Array.from(idSet);
}

/**
 * Schedules or updates a single Upcoming Cost item's local notification(s).
 * For pending tasks due today, schedules recurring every-2-hours reminders until completed/deleted.
 * If the item is paid/completed, autoNotify is off, or dueDate is in the past, cancels all existing alarms.
 */
export async function scheduleUpcomingCostNotification(
  task: UpcomingCostTaskInput,
  lang: 'en' | 'bn' = 'en'
): Promise<boolean> {
  if (!isCapacitorLocalNotificationsAvailable()) return false;

  if (!isTaskActiveForReminder(task)) {
    await cancelUpcomingCostNotification(task.id);
    return false;
  }

  const now = new Date();
  const todayStr = getLocalDateStr(now);
  const scheduleDates = computeRecurringScheduleDates(task, now);
  if (scheduleDates.length === 0) {
    await cancelUpcomingCostNotification(task.id);
    return false;
  }

  const granted = await ensureLocalNotificationPermission();
  if (!granted) return false;

  const sigMap = readJsonMap<string>(SCHEDULED_SIG_MAP_KEY);
  const slotsMap = readJsonMap<number[]>(SCHEDULED_SLOTS_MAP_KEY);
  const oldIds = getAllDeterministicIdsForTask(task.id, slotsMap);

  try {
    // Cancel all previous slots for this task so edits never leave duplicate alarms behind
    if (oldIds.length > 0) {
      await LocalNotifications.cancel({ notifications: oldIds.map(id => ({ id })) }).catch(() => {});
    }
    const schemas = scheduleDates.map((date, idx) =>
      buildNotificationSchema(task, date, idx, scheduleDates.length, lang)
    );
    await LocalNotifications.schedule({ notifications: schemas });

    const newIds = schemas.map(s => s.id);
    sigMap[task.id] = buildTaskSignature(task, todayStr);
    slotsMap[task.id] = newIds;
    writeJsonMap(SCHEDULED_SIG_MAP_KEY, sigMap);
    writeJsonMap(SCHEDULED_SLOTS_MAP_KEY, slotsMap);

    if (task.dueDate === todayStr) {
      const sentMap = readJsonMap<string>(SENT_TODAY_MAP_KEY);
      sentMap[`${task.id}_${todayStr}`] = String(Date.now());
      writeJsonMap(SENT_TODAY_MAP_KEY, sentMap);
    }
    return true;
  } catch (err) {
    console.warn('Failed to schedule local notification:', err);
    return false;
  }
}

/**
 * Cancels ALL local notification slots for a deleted or paid/completed Upcoming Cost item.
 */
export async function cancelUpcomingCostNotification(taskId: string): Promise<void> {
  if (!isCapacitorLocalNotificationsAvailable() || !taskId) return;
  const slotsMap = readJsonMap<number[]>(SCHEDULED_SLOTS_MAP_KEY);
  const sigMap = readJsonMap<string>(SCHEDULED_SIG_MAP_KEY);
  const ids = getAllDeterministicIdsForTask(taskId, slotsMap);
  try {
    if (ids.length > 0) {
      await LocalNotifications.cancel({ notifications: ids.map(id => ({ id })) });
    }
  } catch {}
  let changed = false;
  if (taskId in sigMap) {
    delete sigMap[taskId];
    writeJsonMap(SCHEDULED_SIG_MAP_KEY, sigMap);
    changed = true;
  }
  if (taskId in slotsMap) {
    delete slotsMap[taskId];
    writeJsonMap(SCHEDULED_SLOTS_MAP_KEY, slotsMap);
    changed = true;
  }
  if (changed) {
    // Also clean legacy v1 signature key if present
    try { localStorage.removeItem('hatkhoroc_cap_due_sigs_v1'); } catch {}
  }
}

/**
 * Reconciles all Upcoming Cost notifications after Google Sheets sync, app start, or bulk edits.
 * Cancels stale/paid/deleted items (including all 2-hour repeat slots) and avoids re-scheduling unchanged items.
 */
export async function reconcileUpcomingCostNotifications(
  tasks: UpcomingCostTaskInput[],
  lang: 'en' | 'bn' = 'en'
): Promise<{ scheduled: number; cancelled: number }> {
  if (!isCapacitorLocalNotificationsAvailable()) {
    return { scheduled: 0, cancelled: 0 };
  }

  const now = new Date();
  const todayStr = getLocalDateStr(now);
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const activeTaskMap = new Map<string, UpcomingCostTaskInput>();
  for (const t of safeTasks) {
    if (isTaskActiveForReminder(t)) {
      activeTaskMap.set(t.id, t);
    }
  }

  let pendingIds: number[] = [];
  try {
    const pending = await LocalNotifications.getPending();
    pendingIds = (pending.notifications || [])
      .map(n => Number(n.id))
      .filter(n => !Number.isNaN(n) && n >= 100000);
  } catch {}
  const pendingSet = new Set(pendingIds);

  const sigMap = readJsonMap<string>(SCHEDULED_SIG_MAP_KEY);
  const slotsMap = readJsonMap<number[]>(SCHEDULED_SLOTS_MAP_KEY);

  // Determine which tracked tasks need cancellation or re-scheduling
  const keptActiveIds = new Set<number>();
  const toSchedule: LocalNotificationSchema[] = [];
  const nextSigMap: Record<string, string> = {};
  const nextSlotsMap: Record<string, number[]> = {};
  const cancelIdSet = new Set<number>();

  activeTaskMap.forEach((task, taskId) => {
    const sig = buildTaskSignature(task, todayStr);
    const existingSlotIds = slotsMap[taskId] || [];
    const hasAllPending = existingSlotIds.length > 0 && existingSlotIds.every(id => pendingSet.has(id));
    const isDueToday = task.dueDate === todayStr;

    // For unchanged tasks whose slots are still pending (or future tasks with valid pending slot), skip churn.
    // For due-today tasks, if all existing slots have fired (none pending), re-compute remaining 2h slots.
    if (sigMap[taskId] === sig && (hasAllPending || (isDueToday && existingSlotIds.some(id => pendingSet.has(id))))) {
      existingSlotIds.forEach(id => keptActiveIds.add(id));
      nextSigMap[taskId] = sig;
      nextSlotsMap[taskId] = existingSlotIds;
      return;
    }

    // Need fresh scheduling: cancel any old slots for this task first
    existingSlotIds.forEach(id => cancelIdSet.add(id));
    const scheduleDates = computeRecurringScheduleDates(task, now);
    if (scheduleDates.length === 0) return;

    const schemas = scheduleDates.map((date, idx) =>
      buildNotificationSchema(task, date, idx, scheduleDates.length, lang)
    );
    schemas.forEach(s => {
      toSchedule.push(s);
      keptActiveIds.add(s.id);
    });
    nextSigMap[taskId] = sig;
    nextSlotsMap[taskId] = schemas.map(s => s.id);
  });

  // Cancel any orphaned pending notifications (deleted, completed, or old-day tasks)
  for (const id of pendingIds) {
    if (!keptActiveIds.has(id)) {
      cancelIdSet.add(id);
    }
  }
  const toCancelIds = Array.from(cancelIdSet);
  if (toCancelIds.length > 0) {
    try {
      await LocalNotifications.cancel({
        notifications: toCancelIds.map(id => ({ id }))
      });
    } catch {}
  }

  // Prune old sent-today keys
  const sentMap = readJsonMap<string>(SENT_TODAY_MAP_KEY);
  let sentChanged = false;
  for (const k of Object.keys(sentMap)) {
    if (!k.endsWith(`_${todayStr}`)) {
      delete sentMap[k];
      sentChanged = true;
    }
  }

  let scheduled = 0;
  if (toSchedule.length > 0) {
    const granted = await ensureLocalNotificationPermission();
    if (granted) {
      try {
        await LocalNotifications.cancel({
          notifications: toSchedule.map(n => ({ id: n.id }))
        }).catch(() => {});
        await LocalNotifications.schedule({ notifications: toSchedule });
        scheduled = toSchedule.length;
        for (const n of toSchedule) {
          if (n.extra?.dueDate === todayStr && n.extra?.taskId) {
            sentMap[`${n.extra.taskId}_${todayStr}`] = String(Date.now());
            sentChanged = true;
          }
        }
      } catch (err) {
        console.warn('Reconcile LocalNotifications schedule error:', err);
      }
    }
  }

  writeJsonMap(SCHEDULED_SIG_MAP_KEY, nextSigMap);
  writeJsonMap(SCHEDULED_SLOTS_MAP_KEY, nextSlotsMap);
  if (sentChanged) writeJsonMap(SENT_TODAY_MAP_KEY, sentMap);

  return { scheduled, cancelled: toCancelIds.length };
}

/**
 * Cancels all Upcoming Cost scheduled notifications (e.g., on logout).
 */
export async function cancelAllUpcomingCostNotifications(): Promise<void> {
  if (!isCapacitorLocalNotificationsAvailable()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const ids = (pending.notifications || [])
      .map(n => Number(n.id))
      .filter(n => !Number.isNaN(n) && n >= 100000);
    if (ids.length > 0) {
      await LocalNotifications.cancel({ notifications: ids.map(id => ({ id })) });
    }
  } catch {}
  writeJsonMap(SCHEDULED_SIG_MAP_KEY, {});
  writeJsonMap(SCHEDULED_SLOTS_MAP_KEY, {});
}

/**
 * Connects notification tap events directly to the Upcoming Cost tab.
 */
export function initLocalNotificationTapListener(): () => void {
  if (!isCapacitorLocalNotificationsAvailable()) return () => {};
  let removeFn: (() => void) | null = null;
  void LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    const extra = (action?.notification?.extra || {}) as { targetTab?: string; taskId?: string };
    window.dispatchEvent(
      new CustomEvent('hatkhoroc-open-due', {
        detail: {
          targetTab: extra.targetTab || 'upcoming_cost',
          taskId: extra.taskId || ''
        }
      })
    );
  }).then((handle) => {
    removeFn = () => {
      void handle.remove().catch(() => {});
    };
  }).catch(() => {});

  return () => {
    if (removeFn) removeFn();
  };
}
