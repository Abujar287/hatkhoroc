// Task Alarm & Notification Manager with Service Worker & Audio Support
let activeAudioContext: AudioContext | null = null;
let activeAlarmInterval: number | null = null;
let activeAudioElement: HTMLAudioElement | null = null;

// Unlock AudioContext & Audio element on user interactions
export function initAudioUnlock() {
  if (typeof window === 'undefined') return;

  const unlock = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        if (!activeAudioContext) {
          activeAudioContext = new AudioCtx();
        }
        if (activeAudioContext.state === 'suspended') {
          activeAudioContext.resume().catch(() => {});
        }
      }

      // Pre-warm audio element for mobile browser playback permission
      if (!activeAudioElement) {
        const audio = new Audio('/alarm.wav');
        audio.volume = 0.01;
        audio.play().then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.volume = 1.0;
        }).catch(() => {});
        activeAudioElement = audio;
      }
    } catch (e) {
      console.warn('Audio unlock warning:', e);
    }
  };

  window.addEventListener('click', unlock, { once: true, passive: true });
  window.addEventListener('touchstart', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true, passive: true });
}

// Alarm sound disabled per user request — no sound plays, only notifications & popups
export function playTaskAlarmSound(): () => void {
  return () => {};
}

// Stop the currently ringing alarm sound
export function stopTaskAlarmSound() {
  // Stop audio element
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {}
  }

  // Stop Web Audio synthesizer
  if (activeAlarmInterval !== null) {
    clearInterval(activeAlarmInterval);
    activeAlarmInterval = null;
  }
}

// Trigger Web Vibration API (phone vibration) - Disabled per user request
export function vibrateDevice(pattern: number[] = [500, 200, 500, 200, 500, 200, 800]) {
  // Silent per request
}

// Request or ensure notification permission
export async function ensureNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission !== 'denied') {
    try {
      const res = await Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return false;
}

export async function requestAppNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  try {
    const res = await Notification.requestPermission();
    return res === 'granted';
  } catch {
    return false;
  }
}

// System Notification Trigger for Phone Notification Bar (Native Android APK + Web/PWA)
export async function sendSystemNotification(title: string, options?: any): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  const tag = options?.tag || `entry-${Date.now()}`;
  const bodyText = typeof options?.body === 'string' ? options.body : '';

  // 1. Native Android APK bridge (shows directly in Android phone notification bar)
  try {
    const nativeUpdater = (window as any).AndroidNativeUpdater;
    if (nativeUpdater && typeof nativeUpdater.showEntryNotification === 'function') {
      nativeUpdater.showEntryNotification(title, bodyText, tag);
      return true;
    }
  } catch (err) {
    console.warn('Native Android notification warning:', err);
  }

  // 2. Web / Mobile Browser / Installed PWA Notification API
  if (!('Notification' in window)) {
    return false;
  }

  if (Notification.permission === 'default') {
    const granted = await ensureNotificationPermission();
    if (!granted) return false;
  } else if (Notification.permission !== 'granted') {
    return false;
  }

  const notificationOptions: any = {
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    requireInteraction: false,
    renotify: true,
    tag,
    data: { url: '/?tab=task' },
    ...options
  };

  try {
    // Primary method for mobile Chrome & PWA notification bar: Service Worker showNotification
    if ('serviceWorker' in navigator) {
      let reg: ServiceWorkerRegistration | undefined = await navigator.serviceWorker.getRegistration().catch(() => undefined);
      if (!reg) {
        const readyOrTimeout = await Promise.race<ServiceWorkerRegistration | null>([
          navigator.serviceWorker.ready.catch(() => null),
          new Promise<null>(resolve => setTimeout(() => resolve(null), 700))
        ]);
        if (readyOrTimeout) reg = readyOrTimeout;
      }

      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notificationOptions);
        return true;
      }

      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'SHOW_NOTIFICATION',
          title,
          options: notificationOptions
        });
        return true;
      }
    }

    // Desktop / fallback standard Notification
    try {
      new Notification(title, notificationOptions);
      return true;
    } catch {
      return false;
    }
  } catch (err) {
    console.warn('System Notification error:', err);
    return false;
  }
}

export type EntryNotificationKind = 'Expense' | 'Income' | 'Task' | 'Note' | 'Category';

export interface EntryAddedNotificationInput {
  kind: EntryNotificationKind;
  title?: string;
  category?: string;
  amount?: number;
  date?: string;
  time?: string;
  note?: string;
  targetTab?: string;
}

export async function notifyEntryAdded(input: EntryAddedNotificationInput): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const amountText =
    typeof input.amount === 'number' && !isNaN(input.amount) && input.amount > 0
      ? `৳${input.amount.toLocaleString()}`
      : '';

  let title = 'হাত খরচ — New Entry Added';
  const detailParts: string[] = [];

  if (input.kind === 'Expense') {
    title = 'New Expense Added';
    if (amountText) detailParts.push(amountText);
    if (input.category) detailParts.push(input.category);
    if (input.date) detailParts.push(input.date);
  } else if (input.kind === 'Income') {
    title = 'New Income Added';
    if (amountText) detailParts.push(amountText);
    if (input.category) detailParts.push(input.category);
    if (input.date) detailParts.push(input.date);
  } else if (input.kind === 'Task') {
    title = 'New Task Entry Added';
    if (input.title) detailParts.push(input.title);
    if (amountText) detailParts.push(amountText);
    if (input.date) detailParts.push(input.time ? `${input.date} ${input.time}` : input.date);
  } else if (input.kind === 'Note') {
    title = 'New Note Added';
    if (input.title) detailParts.push(input.title);
    if (input.category) detailParts.push(input.category);
  } else if (input.kind === 'Category') {
    title = 'New Category Added';
    if (input.category) detailParts.push(input.category);
  }

  let body = detailParts.join(' • ');
  if (input.note && input.note.trim()) {
    body = body ? `${body} — ${input.note.trim()}` : input.note.trim();
  }
  if (!body) {
    body = 'Saved to হাত খরচ';
  }

  const tag = `entry_${input.kind.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  return sendSystemNotification(title, {
    body,
    tag,
    requireInteraction: false,
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: '/',
      targetTab: input.targetTab || 'details',
      isEntryNotification: true
    }
  });
}

export function isNativeAndroidApk(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).AndroidNativeUpdater);
}

export function getLocalDateStr(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getLocalTimeStr(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function buildDueDedupKey(taskId: string, dueDate: string): string {
  return `${taskId}_${dueDate}`;
}

function getNativeDeliveredDueKeySet(): Set<string> {
  try {
    const bridge = (window as any).AndroidNativeUpdater;
    if (bridge && typeof bridge.getDeliveredDueKeys === 'function') {
      const parsed = JSON.parse(bridge.getDeliveredDueKeys() || '[]');
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    }
  } catch {}
  return new Set();
}

function markNativeDeliveredDueKey(dedupKey: string): void {
  try {
    const bridge = (window as any).AndroidNativeUpdater;
    if (bridge && typeof bridge.markDueKeyDelivered === 'function') {
      bridge.markDueKeyDelivered(dedupKey);
    }
  } catch {}
}

export interface NativeNotificationDiagnostics {
  isNativeAndroid: boolean;
  postNotifications: boolean;
  exactAlarms: boolean;
  ignoringBatteryOptimizations: boolean;
  sdkInt: number;
}

export function getNativeNotificationDiagnostics(): NativeNotificationDiagnostics | null {
  try {
    const bridge = (window as any).AndroidNativeUpdater;
    if (!bridge || typeof bridge.getNotificationStatus !== 'function') return null;
    const parsed = JSON.parse(bridge.getNotificationStatus() || '{}');
    return {
      isNativeAndroid: true,
      postNotifications: Boolean(parsed.postNotifications),
      exactAlarms: Boolean(parsed.exactAlarms),
      ignoringBatteryOptimizations: Boolean(parsed.ignoringBatteryOptimizations),
      sdkInt: Number(parsed.sdkInt) || 0
    };
  } catch {
    return null;
  }
}

/**
 * Schedules/updates/cancels native Android AlarmManager due reminders (works offline & app closed).
 * Safe no-op on standard web browsers/PWAs.
 */
export function syncNativeDueAlarms(tasks: any[], lang: 'en' | 'bn' = 'en'): {
  ok: boolean;
  scheduledCount: number;
  exactAlarms?: boolean;
} | null {
  if (!isNativeAndroidApk()) return null;
  try {
    const bridge = (window as any).AndroidNativeUpdater;
    if (!bridge || typeof bridge.syncScheduledDueAlarms !== 'function') return null;

    const payload = (Array.isArray(tasks) ? tasks : [])
      .filter(t => t && t.id && t.status === 'pending' && t.autoNotify !== false && t.dueDate)
      .map(t => ({
        id: String(t.id),
        title: String(t.title || 'Due Reminder'),
        dueDate: String(t.dueDate).trim(),
        dueTime: String(t.dueTime || '09:00').trim() || '09:00',
        amount: Number(t.amount) || 0,
        category: String(t.category || ''),
        reminderDaysBefore: Math.max(0, Number(t.reminderDaysBefore) || 0),
        lang
      }));

    const res = JSON.parse(bridge.syncScheduledDueAlarms(JSON.stringify(payload)) || '{}');
    return {
      ok: Boolean(res.ok),
      scheduledCount: Number(res.scheduledCount) || 0,
      exactAlarms: typeof res.exactAlarms === 'boolean' ? res.exactAlarms : undefined
    };
  } catch (err) {
    console.warn('Native due alarm sync failed:', err);
    return { ok: false, scheduledCount: 0 };
  }
}

export function cancelNativeDueAlarms(): void {
  if (!isNativeAndroidApk()) return;
  try {
    const bridge = (window as any).AndroidNativeUpdater;
    if (bridge && typeof bridge.cancelAllDueAlarms === 'function') {
      bridge.cancelAllDueAlarms();
    }
  } catch {}
}

// Track notified tasks to avoid duplicate alarms within a time window
const NOTIFIED_KEY = 'app_notified_tasks_v2';

export function getNotifiedTaskMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function markTaskAsNotified(taskId: string, triggerKey: string) {
  try {
    const current = getNotifiedTaskMap();
    current[taskId] = triggerKey;
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(current));
  } catch {}
}

export function hasTaskBeenNotified(taskId: string, triggerKey: string): boolean {
  const current = getNotifiedTaskMap();
  return current[taskId] === triggerKey;
}

// Convert VAPID base64 string to Uint8Array for PushManager
function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// Register Web Push subscription with server so phone wakes up when app is closed (Web/PWA only)
export async function setupWebPushSubscription(forceRenew = false): Promise<boolean> {
  if (isNativeAndroidApk()) {
    // Native Capacitor APK uses AlarmManager + BootReceiver (sw.js is stripped in APK build)
    return false;
  }
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }

  try {
    let reg: ServiceWorkerRegistration | undefined;
    try {
      reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
    } catch {
      reg = await navigator.serviceWorker.ready;
    }

    if (!reg) return false;

    // Fetch server VAPID key
    const res = await fetch('/api/push/vapid-key');
    const data = await res.json();
    if (!data.publicKey) return false;

    let subscription = await reg.pushManager.getSubscription();

    if (subscription && forceRenew) {
      await subscription.unsubscribe().catch(() => {});
      subscription = null;
    }

    if (!subscription) {
      const convertedVapidKey = urlBase64ToUint8Array(data.publicKey);
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedVapidKey
      });
    }

    if (subscription) {
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription,
          clientTimezoneOffset: new Date().getTimezoneOffset(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        })
      });
      return true;
    }
  } catch (err) {
    console.warn('Web push setup error:', err);
  }
  return false;
}

// Sync active tasks to server background scheduler so alarm fires at exact time (e.g. 11:30) even with app closed
export async function syncTasksToPushServer(tasks: any[]): Promise<boolean> {
  if (typeof window === 'undefined' || !tasks) return false;

  try {
    const res = await fetch('/api/push/sync-tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tasks,
        clientTimezoneOffset: new Date().getTimezoneOffset(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      })
    });
    return res.ok;
  } catch (err) {
    console.warn('Failed to sync tasks to push server:', err);
    return false;
  }
}

// Trigger an instant push test from server to test notification while app is closed
export async function triggerTestServerAlarm(): Promise<{ success: boolean; sent?: number; error?: string }> {
  try {
    const res = await fetch('/api/push/test', { method: 'POST' });
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// Check pending tasks and trigger system notification for dues/overdue tasks (deduped against native alarms)
export async function checkAndTriggerDueTaskNotifications(tasks: any[], lang: 'en' | 'bn') {
  if (typeof window === 'undefined' || !tasks || tasks.length === 0) return;

  // On native Android APK, AlarmManager handles exact/inexact background delivery — skip duplicate foreground firing
  const nativeDelivered = getNativeDeliveredDueKeySet();
  const isNative = isNativeAndroidApk();

  const todayStr = getLocalDateStr();
  const nowTimeStr = getLocalTimeStr();

  for (const task of tasks) {
    if (!task || task.status !== 'pending' || task.autoNotify === false || !task.dueDate) continue;
    const isOverdue = task.dueDate < todayStr;
    const isDueToday = task.dueDate === todayStr;
    const taskDueTime = String(task.dueTime || '09:00').trim() || '09:00';

    if (!isOverdue && !(isDueToday && nowTimeStr >= taskDueTime)) continue;

    const dedupKey = buildDueDedupKey(task.id, task.dueDate);
    if (nativeDelivered.has(dedupKey)) continue;

    const triggerKey = `${task.dueDate}_${isOverdue ? 'overdue' : 'due_today'}`;
    if (hasTaskBeenNotified(task.id, triggerKey)) continue;

    // On native Android with AlarmManager scheduler available, let native scheduler deliver once (prevents double alerts)
    if (isNative && typeof (window as any).AndroidNativeUpdater?.syncScheduledDueAlarms === 'function') {
      continue;
    }

    markTaskAsNotified(task.id, triggerKey);
    markNativeDeliveredDueKey(dedupKey);

    const title = isOverdue
      ? (lang === 'en' ? `Overdue: ${task.title}` : `সময় উত্তীর্ণ: ${task.title}`)
      : (lang === 'en' ? `Due Today: ${task.title}` : `আজকের ডিউ: ${task.title}`);
    const message = `${task.dueDate}${task.dueTime ? ` ${task.dueTime}` : ''}${task.amount > 0 ? ` • ৳${Number(task.amount).toLocaleString()}` : ''}`;
    await sendSystemNotification(title, {
      body: message,
      tag: `due-${task.id}-${task.dueDate}`,
      data: { url: '/?tab=upcoming_cost', taskId: task.id, dedupKey }
    });
  }
}

// ============================================================================
// Google Sheets-Driven FCM Push Notification Token Registration & Cadence
// ============================================================================

const FCM_DEVICE_ID_KEY = 'hatkhoroc_fcm_device_id';
const FCM_LAST_REGISTERED_KEY = 'hatkhoroc_fcm_last_registered_v1';
const FCM_CADENCE_PREF_KEY = 'hatkhoroc_fcm_cadence_v1';
const FCM_REFRESH_TTL_MS = 24 * 60 * 60 * 1000; // Re-sync at least once every 24h

export interface FcmCadencePreferences {
  cadenceHours: number; // e.g. 3 (every 3 hours) or 24 (morning-only daily)
  morningHour: number;  // 0-23 (default 9 = 9:00 AM)
  enabled: boolean;
}

export function getOrCreateFcmDeviceId(): string {
  try {
    const existing = localStorage.getItem(FCM_DEVICE_ID_KEY);
    if (existing && existing.trim()) return existing.trim();
    const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(FCM_DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `dev_ephemeral_${Date.now().toString(36)}`;
  }
}

export function getFcmCadencePreferences(): FcmCadencePreferences {
  try {
    const raw = localStorage.getItem(FCM_CADENCE_PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        cadenceHours: Math.max(1, Math.min(24, Number(parsed.cadenceHours) || 3)),
        morningHour: Math.max(5, Math.min(21, Number(parsed.morningHour) || 9)),
        enabled: parsed.enabled !== false
      };
    }
  } catch {}
  return { cadenceHours: 3, morningHour: 9, enabled: true };
}

export function setFcmCadencePreferences(prefs: Partial<FcmCadencePreferences>): FcmCadencePreferences {
  const next: FcmCadencePreferences = { ...getFcmCadencePreferences(), ...prefs };
  try {
    localStorage.setItem(FCM_CADENCE_PREF_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function isNativeFcmConfigured(): boolean {
  try {
    const bridge = (window as any).AndroidNativeUpdater;
    if (bridge && typeof bridge.isFcmConfigured === 'function') {
      return Boolean(bridge.isFcmConfigured());
    }
  } catch {}
  return false;
}

export function getNativeFcmToken(): string {
  try {
    const bridge = (window as any).AndroidNativeUpdater;
    if (bridge && typeof bridge.getFcmToken === 'function') {
      return String(bridge.getFcmToken() || '').trim();
    }
  } catch {}
  return '';
}

/**
 * Registers or refreshes this device's FCM token in Google Sheets (_FCM_Tokens tab).
 * Uses Apps Script as the source of truth (no Supabase).
 */
export async function registerFcmTokenWithSheet(
  sheetTab: string,
  fcmToken: string,
  options?: Partial<FcmCadencePreferences> & { force?: boolean }
): Promise<boolean> {
  const cleanTab = String(sheetTab || '').trim();
  const cleanToken = String(fcmToken || '').trim();
  if (!cleanTab || !cleanToken || typeof window === 'undefined') return false;

  const prefs = options ? setFcmCadencePreferences(options) : getFcmCadencePreferences();
  const deviceId = getOrCreateFcmDeviceId();
  const timezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka';
    } catch {
      return 'Asia/Dhaka';
    }
  })();

  if (!options?.force) {
    try {
      const cached = JSON.parse(localStorage.getItem(FCM_LAST_REGISTERED_KEY) || 'null');
      if (
        cached &&
        cached.sheetTab === cleanTab &&
        cached.fcmToken === cleanToken &&
        cached.cadenceHours === prefs.cadenceHours &&
        cached.morningHour === prefs.morningHour &&
        cached.enabled === prefs.enabled &&
        typeof cached.syncedAt === 'number' &&
        Date.now() - cached.syncedAt < FCM_REFRESH_TTL_MS
      ) {
        return true;
      }
    } catch {}
  }

  try {
    const { fetchSheetApi } = await import('./sheetApi');
    const res = await fetchSheetApi('?action=registerfcmtoken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'registerfcmtoken',
        sheetTab: cleanTab,
        deviceId,
        fcmToken: cleanToken,
        platform: isNativeAndroidApk() ? 'android' : 'web',
        timezone,
        cadenceHours: prefs.cadenceHours,
        morningHour: prefs.morningHour,
        enabled: prefs.enabled
      })
    }, 15000);

    if (res.ok) {
      try {
        localStorage.setItem(
          FCM_LAST_REGISTERED_KEY,
          JSON.stringify({
            sheetTab: cleanTab,
            fcmToken: cleanToken,
            cadenceHours: prefs.cadenceHours,
            morningHour: prefs.morningHour,
            enabled: prefs.enabled,
            syncedAt: Date.now()
          })
        );
      } catch {}
      return true;
    }
  } catch (err) {
    console.warn('FCM token registration with Google Sheets failed:', err);
  }
  return false;
}

/**
 * Disables/unregisters this device's FCM token in Google Sheets on logout or opt-out.
 */
export async function unregisterFcmTokenFromSheet(sheetTab: string): Promise<boolean> {
  const cleanTab = String(sheetTab || '').trim();
  if (!cleanTab || typeof window === 'undefined') return false;
  const deviceId = getOrCreateFcmDeviceId();
  try {
    localStorage.removeItem(FCM_LAST_REGISTERED_KEY);
  } catch {}
  try {
    const { fetchSheetApi } = await import('./sheetApi');
    const res = await fetchSheetApi('?action=unregisterfcmtoken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'unregisterfcmtoken',
        sheetTab: cleanTab,
        deviceId
      })
    }, 10000);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Requests a test FCM push via Google Apps Script to verify delivery while app is closed.
 */
export async function triggerTestFcmFromSheet(sheetTab: string): Promise<{ ok: boolean; sent?: number; error?: string }> {
  const cleanTab = String(sheetTab || '').trim();
  if (!cleanTab) return { ok: false, error: 'Missing sheet tab' };
  try {
    const { fetchSheetApi } = await import('./sheetApi');
    const res = await fetchSheetApi('?action=sendtestfcm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'sendtestfcm',
        sheetTab: cleanTab,
        deviceId: getOrCreateFcmDeviceId()
      })
    }, 15000);
    const data = await res.json().catch(() => ({}));
    return {
      ok: data?.result === 'success',
      sent: Number(data?.sent) || 0,
      error: data?.message || data?.error
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Request failed' };
  }
}
