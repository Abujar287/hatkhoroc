import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';

export const UPCOMING_COST_CHANNEL_ID = 'upcoming_cost_reminders';
const DEFAULT_MORNING_TIME_KEY = 'hatkhoroc_due_morning_time';
const SCHEDULED_SIG_MAP_KEY = 'hatkhoroc_cap_due_sigs_v1';
const SENT_TODAY_MAP_KEY = 'hatkhoroc_cap_due_sent_v1';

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
  return 100000 + (positive % 2147383000);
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

function getLocalTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readJsonMap(key: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeJsonMap(key: string, map: Record<string, string>): void {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {}
}

/**
 * Computes the single calm trigger Date on the task's dueDate in local device time.
 * Returns null for past due dates or if today's reminder was already fired/scheduled once.
 */
export function computeCalmScheduleDate(
  task: UpcomingCostTaskInput,
  now = new Date()
): Date | null {
  if (!isTaskActiveForReminder(task)) return null;
  const dateStr = String(task.dueDate).trim();
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const d = parseInt(dStr, 10);
  if (!y || !m || !d) return null;

  const { hour, minute } = parseTimeOrMorningDefault(task.dueTime);
  const scheduledAt = new Date(y, m - 1, d, hour, minute, 0, 0);

  if (scheduledAt.getTime() > now.getTime()) {
    return scheduledAt;
  }

  // Due today but the morning time has already passed: fire calmly once (60s buffer) if not sent today
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (dateStr === todayStr) {
    const sentMap = readJsonMap(SENT_TODAY_MAP_KEY);
    const sentKey = `${task.id}_${dateStr}`;
    if (sentMap[sentKey]) return null;
    return new Date(now.getTime() + 60 * 1000);
  }

  return null;
}

function buildTaskSignature(task: UpcomingCostTaskInput): string {
  const { hour, minute } = parseTimeOrMorningDefault(task.dueTime);
  return [
    String(task.dueDate || '').trim(),
    `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    String(task.title || '').trim(),
    String(Number(task.amount) || 0),
    String(task.notes || '').trim(),
    task.autoNotify === false ? '0' : '1'
  ].join('|');
}

function buildNotificationSchema(
  task: UpcomingCostTaskInput,
  scheduleAt: Date,
  lang: 'en' | 'bn'
): LocalNotificationSchema {
  const id = getDeterministicNotificationId(task.id);
  const title = lang === 'bn'
    ? `আজকের ডিউ: ${task.title}`
    : `Due Today: ${task.title}`;

  const bodyParts: string[] = [];
  if (Number(task.amount) > 0) bodyParts.push(`৳${Number(task.amount).toLocaleString()}`);
  const { hour, minute } = parseTimeOrMorningDefault(task.dueTime);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 || 12;
  bodyParts.push(`${h12}:${String(minute).padStart(2, '0')} ${ampm}`);
  if (task.notes && task.notes.trim()) bodyParts.push(task.notes.trim().slice(0, 80));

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
      dueDate: task.dueDate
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
      description: 'Calm due-date reminders for Upcoming Cost items',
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

/**
 * Schedules or updates a single Upcoming Cost item's local notification using its deterministic ID.
 * If the item is paid/completed, autoNotify is off, or dueDate is in the past, cancels any existing alarm.
 */
export async function scheduleUpcomingCostNotification(
  task: UpcomingCostTaskInput,
  lang: 'en' | 'bn' = 'en'
): Promise<boolean> {
  if (!isCapacitorLocalNotificationsAvailable()) return false;
  const id = getDeterministicNotificationId(task.id);
  const sigMap = readJsonMap(SCHEDULED_SIG_MAP_KEY);

  if (!isTaskActiveForReminder(task)) {
    await cancelUpcomingCostNotification(task.id);
    return false;
  }

  const scheduleAt = computeCalmScheduleDate(task);
  if (!scheduleAt) {
    await cancelUpcomingCostNotification(task.id);
    return false;
  }

  const granted = await ensureLocalNotificationPermission();
  if (!granted) return false;

  try {
    // Replace deterministically so edits never leave duplicate alarms behind
    await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => {});
    await LocalNotifications.schedule({
      notifications: [buildNotificationSchema(task, scheduleAt, lang)]
    });
    sigMap[String(id)] = buildTaskSignature(task);
    writeJsonMap(SCHEDULED_SIG_MAP_KEY, sigMap);

    if (task.dueDate === getLocalTodayStr()) {
      const sentMap = readJsonMap(SENT_TODAY_MAP_KEY);
      sentMap[`${task.id}_${task.dueDate}`] = String(Date.now());
      writeJsonMap(SENT_TODAY_MAP_KEY, sentMap);
    }
    return true;
  } catch (err) {
    console.warn('Failed to schedule local notification:', err);
    return false;
  }
}

/**
 * Cancels the local notification for a deleted or paid/completed Upcoming Cost item.
 */
export async function cancelUpcomingCostNotification(taskId: string): Promise<void> {
  if (!isCapacitorLocalNotificationsAvailable() || !taskId) return;
  const id = getDeterministicNotificationId(taskId);
  try {
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {}
  const sigMap = readJsonMap(SCHEDULED_SIG_MAP_KEY);
  if (String(id) in sigMap) {
    delete sigMap[String(id)];
    writeJsonMap(SCHEDULED_SIG_MAP_KEY, sigMap);
  }
}

/**
 * Reconciles all Upcoming Cost notifications after Google Sheets sync, app start, or bulk edits.
 * Cancels stale/paid/deleted items and avoids re-scheduling unchanged items (zero duplicates).
 */
export async function reconcileUpcomingCostNotifications(
  tasks: UpcomingCostTaskInput[],
  lang: 'en' | 'bn' = 'en'
): Promise<{ scheduled: number; cancelled: number }> {
  if (!isCapacitorLocalNotificationsAvailable()) {
    return { scheduled: 0, cancelled: 0 };
  }

  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const activeMap = new Map<number, UpcomingCostTaskInput>();
  for (const t of safeTasks) {
    if (isTaskActiveForReminder(t)) {
      activeMap.set(getDeterministicNotificationId(t.id), t);
    }
  }

  let pendingIds: number[] = [];
  try {
    const pending = await LocalNotifications.getPending();
    pendingIds = (pending.notifications || [])
      .map(n => Number(n.id))
      .filter(n => !Number.isNaN(n) && n >= 100000);
  } catch {}

  const sigMap = readJsonMap(SCHEDULED_SIG_MAP_KEY);
  const toCancelIds = pendingIds.filter(id => !activeMap.has(id));
  if (toCancelIds.length > 0) {
    try {
      await LocalNotifications.cancel({
        notifications: toCancelIds.map(id => ({ id }))
      });
    } catch {}
    for (const id of toCancelIds) {
      delete sigMap[String(id)];
    }
  }

  // Prune old sent-today keys
  const todayStr = getLocalTodayStr();
  const sentMap = readJsonMap(SENT_TODAY_MAP_KEY);
  let sentChanged = false;
  for (const k of Object.keys(sentMap)) {
    if (!k.endsWith(`_${todayStr}`)) {
      delete sentMap[k];
      sentChanged = true;
    }
  }

  const pendingSet = new Set(pendingIds);
  const toSchedule: LocalNotificationSchema[] = [];
  const pendingSigs: Array<{ id: number; sig: string; sentKey?: string }> = [];

  activeMap.forEach((task, id) => {
    const sig = buildTaskSignature(task);
    if (pendingSet.has(id) && sigMap[String(id)] === sig) {
      return; // Already scheduled with identical details — avoid duplicate churn
    }
    const scheduleAt = computeCalmScheduleDate(task);
    if (!scheduleAt) return;
    toSchedule.push(buildNotificationSchema(task, scheduleAt, lang));
    pendingSigs.push({
      id,
      sig,
      sentKey: task.dueDate === todayStr ? `${task.id}_${task.dueDate}` : undefined
    });
  });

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
        for (const item of pendingSigs) {
          sigMap[String(item.id)] = item.sig;
          if (item.sentKey) {
            sentMap[item.sentKey] = String(Date.now());
            sentChanged = true;
          }
        }
      } catch (err) {
        console.warn('Reconcile LocalNotifications schedule error:', err);
      }
    }
  }

  writeJsonMap(SCHEDULED_SIG_MAP_KEY, sigMap);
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
