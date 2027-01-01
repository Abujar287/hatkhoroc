import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from "@google/genai";
import fs from 'fs/promises';
import zlib from 'zlib';
import { once } from 'events';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

import compression from 'compression';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
const port = 3000;
const host = '0.0.0.0';

async function startServer() {
  console.log('Starting server...');
  const app = express();

  // Compress HTTP responses (JS, CSS, HTML, JSON) to speed up asset loading over the wire
  app.use(compression({
    level: 6,
    threshold: 1024,
    filter: (req, res) => {
      const url = req.url.toLowerCase();
      if (
        url.includes('/api/proxy-apk') ||
        url.includes('/api/download-apk') ||
        url.endsWith('.apk') ||
        url.endsWith('.zip') ||
        url.endsWith('.png') ||
        url.endsWith('.wav') ||
        url.endsWith('.ico')
      ) {
        return false;
      }
      return compression.filter(req, res);
    }
  }));

  app.use(express.json());

  // Serve static assets from public folder with caching (keep service workers/manifest uncached)
  app.use(express.static(path.resolve(__dirname, 'public'), {
    maxAge: '1d',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('sw.js') || filePath.endsWith('push-sw.js') || filePath.endsWith('manifest.json')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  }));

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Google Sheets Proxy
  const GOOGLE_SCRIPT_TARGET = process.env.VITE_GOOGLE_SCRIPT_URL ||
    'https://script.google.com/macros/s/AKfycbwdR3oDJiUFWFopvUeLI-8r92-9uS-jRUdRKFW3CghmmIy84sQZjNEeEkY6yboG8g4z/exec';

  const PROXY_TIMEOUT_MS = 30000;
  const ENRICH_TIMEOUT_MS = 12000;
  const CACHE_FRESH_TTL_MS = 30_000; // 30s fresh
  const CACHE_STALE_TTL_MS = 10 * 60_000; // 10m stale-while-revalidate
  const CACHE_MAX_ENTRIES = 30;

  interface CachedProxyEntry {
    text: string;
    gzipBuf: Buffer | null;
    rawBuf: Buffer;
    updatedAt: number;
    action: string;
    sheetTab: string;
  }

  const inFlightGetRequests = new Map<string, Promise<{ ok: boolean; status: number; text: string }>>();
  const proxyResponseCache = new Map<string, CachedProxyEntry>();

  function setCacheEntry(key: string, entry: CachedProxyEntry) {
    if (proxyResponseCache.size >= CACHE_MAX_ENTRIES && !proxyResponseCache.has(key)) {
      const oldestKey = proxyResponseCache.keys().next().value;
      if (oldestKey !== undefined) proxyResponseCache.delete(oldestKey);
    }
    proxyResponseCache.set(key, entry);
  }

  function invalidateCacheForMutation(action: string, sheetTabRaw?: string) {
    const tab = String(sheetTabRaw || '').trim().toLowerCase();
    const isUserMutation =
      action.includes('user') || action.includes('login') || action.includes('permission') || action.includes('role');

    for (const [key, entry] of proxyResponseCache.entries()) {
      if (isUserMutation) {
        if (entry.action === 'getusers' || entry.action === 'users') {
          proxyResponseCache.delete(key);
        }
      }
      if (!tab) {
        // Mutation without specific sheetTab: clear matching details safely
        if (entry.action === 'getdetails' || entry.action === 'getusers' || entry.action === 'users') {
          proxyResponseCache.delete(key);
        }
      } else if (entry.sheetTab === tab) {
        proxyResponseCache.delete(key);
      }
    }
  }

  function buildCachedEntry(text: string, action: string, sheetTab: string): CachedProxyEntry {
    const rawBuf = Buffer.from(text, 'utf8');
    let gzipBuf: Buffer | null = null;
    if (rawBuf.length > 2048) {
      try {
        gzipBuf = zlib.gzipSync(rawBuf, { level: 6 });
      } catch {
        gzipBuf = null;
      }
    }
    return {
      text,
      gzipBuf,
      rawBuf,
      updatedAt: Date.now(),
      action,
      sheetTab
    };
  }

  function sendCachedOrCompressedJson(
    req: express.Request,
    res: express.Response,
    entry: CachedProxyEntry,
    cacheStatus: 'HIT' | 'STALE' | 'MISS' | 'BYPASS'
  ) {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('X-Proxy-Cache', cacheStatus);
    if (entry.gzipBuf && acceptEnc.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(entry.gzipBuf.length));
      return res.send(entry.gzipBuf);
    }
    res.setHeader('Content-Length', String(entry.rawBuf.length));
    return res.send(entry.rawBuf);
  }

  function sendJsonCompressed(req: express.Request, res: express.Response, payload: any, statusCode = 200) {
    const raw = JSON.stringify(payload);
    const rawBuf = Buffer.from(raw, 'utf8');
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    res.status(statusCode);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Accept-Encoding');
    if (rawBuf.length > 2048 && acceptEnc.includes('gzip')) {
      try {
        const gz = zlib.gzipSync(rawBuf, { level: 6 });
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Length', String(gz.length));
        return res.send(gz);
      } catch {}
    }
    res.setHeader('Content-Length', String(rawBuf.length));
    return res.send(rawBuf);
  }

  function isTimeoutError(err: any): boolean {
    const name = String(err?.name || '');
    const msg = String(err?.message || '').toLowerCase();
    return name === 'TimeoutError' || name === 'AbortError' || msg.includes('timed out') || msg.includes('aborted due to timeout');
  }

  async function fetchGasWithRetry(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    retries = 0
  ): Promise<Response> {
    let lastErr: any;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      } catch (err: any) {
        lastErr = err;
        if (attempt < retries && (isTimeoutError(err) || err?.name === 'TypeError')) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  }

  function fetchGasGetDedup(url: string, timeoutMs = PROXY_TIMEOUT_MS, retries = 1) {
    let pending = inFlightGetRequests.get(url);
    if (!pending) {
      pending = fetchGasWithRetry(url, {}, timeoutMs, retries)
        .then(async (response) => ({
          ok: response.ok,
          status: response.status,
          text: await response.text()
        }))
        .finally(() => {
          inFlightGetRequests.delete(url);
        });
      inFlightGetRequests.set(url, pending);
    }
    return pending;
  }

  async function processAndCacheGetResponse(
    cacheKey: string,
    action: string,
    sheetTab: string,
    skipEnrich: boolean,
    rawText: string
  ): Promise<{ entry?: CachedProxyEntry; errorStatus?: number; errorPayload?: any }> {
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      const refMatch = rawText.match(/ReferenceError:[^<\n]+|TypeError:[^<\n]+|Exception:[^<\n]+/);
      return {
        errorStatus: 502,
        errorPayload: {
          result: 'error',
          error: 'Google Apps Script returned an error instead of JSON',
          appsScriptError: refMatch ? refMatch[0].trim() : 'Invalid non-JSON response from Apps Script'
        }
      };
    }

    let finalText = rawText;
    if (action === 'getusers' || action === 'users') {
      if (json && Array.isArray(json.users)) {
        if (!skipEnrich) {
          json.users = await enrichUsersWithRecordCounts(json.users);
          finalText = JSON.stringify(json);
        }
      } else {
        finalText = JSON.stringify({
          result: 'success',
          users: [],
          needsDeployUpdate: true,
          message: 'Google Apps Script needs to be updated with New Version in Manage Deployments'
        });
      }
    }

    const entry = buildCachedEntry(finalText, action, sheetTab);
    if (json && (json.result === 'success' || Array.isArray(json.users))) {
      setCacheEntry(cacheKey, entry);
    }
    return { entry };
  }

  async function enrichUsersWithRecordCounts(users: any[]): Promise<any[]> {
    if (!Array.isArray(users) || users.length === 0) return users;
    const needsEnrichment = users.some(
      (u) => typeof u?.recordCount !== 'number' && typeof u?.recordsCount !== 'number' && typeof u?.txCount !== 'number'
    );
    if (!needsEnrichment) return users;

    const enriched = await Promise.all(
      users.map(async (u) => {
        if (typeof u?.recordCount === 'number') return u;
        const tabName = String(u?.sheetTab || u?.username || '').trim();
        if (!tabName) return { ...u, recordCount: 0 };
        const url = `${GOOGLE_SCRIPT_TARGET}?action=getDetails&sheetTab=${encodeURIComponent(tabName)}`;
        const cached = proxyResponseCache.get(url);
        try {
          const txt = cached && (Date.now() - cached.updatedAt) < CACHE_STALE_TTL_MS
            ? cached.text
            : (await fetchGasGetDedup(url, ENRICH_TIMEOUT_MS, 0)).text;
          const d = JSON.parse(txt);
          if (d && d.result === 'success') {
            const count = Array.isArray(d.transactions)
              ? d.transactions.length
              : (typeof d.count === 'number' ? d.count : Number(d.count) || 0);
            return { ...u, recordCount: count };
          }
        } catch {}
        return u;
      })
    );
    return enriched;
  }

  app.all('/api/sheet-proxy', async (req, res) => {
    const action = String(req.query.action || req.body?.action || '').toLowerCase();
    const forceFresh =
      req.query.fresh === '1' || req.query.nocache === '1' || req.query.force === '1';
    const isCacheableGet =
      req.method === 'GET' && (action === 'getdetails' || action === 'getusers' || action === 'users');

    console.log(`[PROXY] Request: ${req.method} | Action: ${action} | Target: ${GOOGLE_SCRIPT_TARGET.slice(0, 45)}...`);
    
    try {
      if (req.method === 'POST') {
        const isPureRead = action === 'getdetails' || action === 'getusers' || action === 'users';
        const response = await fetchGasWithRetry(
          GOOGLE_SCRIPT_TARGET,
          {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(req.body)
          },
          PROXY_TIMEOUT_MS,
          0
        );
        const text = await response.text();
        if (!isPureRead) {
          invalidateCacheForMutation(action, req.body?.sheetTab || (req.query.sheetTab as string | undefined));
        }

        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {
          return res.send(text);
        }

        if (action === 'getusers' || action === 'users') {
          if (json && Array.isArray(json.users)) {
            const skipEnrich = req.query.fast === '1' || req.query.skipEnrich === '1' || req.body?.fast === true;
            if (!skipEnrich) {
              json.users = await enrichUsersWithRecordCounts(json.users);
            }
            return sendJsonCompressed(req, res, json);
          }
          return sendJsonCompressed(req, res, {
            result: 'success',
            users: [],
            needsDeployUpdate: true,
            message: 'Google Apps Script needs to be updated with New Version in Manage Deployments'
          });
        }

        return sendJsonCompressed(req, res, json);
      } else {
        const params = new URLSearchParams(req.query as any);
        params.delete('fresh');
        params.delete('nocache');
        params.delete('force');
        const queryString = params.toString();
        const url = queryString ? `${GOOGLE_SCRIPT_TARGET}?${queryString}` : GOOGLE_SCRIPT_TARGET;
        const sheetTab = String(req.query.sheetTab || '').trim().toLowerCase();
        const skipEnrich = req.query.fast === '1' || req.query.skipEnrich === '1';

        if (isCacheableGet && !forceFresh) {
          const cached = proxyResponseCache.get(url);
          if (cached) {
            const age = Date.now() - cached.updatedAt;
            if (age < CACHE_FRESH_TTL_MS) {
              return sendCachedOrCompressedJson(req, res, cached, 'HIT');
            }
            if (age < CACHE_STALE_TTL_MS) {
              // Serve stale immediately & kick off single non-blocking background refresh
              if (!inFlightGetRequests.has(url)) {
                fetchGasGetDedup(url, PROXY_TIMEOUT_MS, 1)
                  .then((result) => processAndCacheGetResponse(url, action, sheetTab, skipEnrich, result.text))
                  .catch(() => {});
              }
              return sendCachedOrCompressedJson(req, res, cached, 'STALE');
            }
          }
        }

        const { text } = await fetchGasGetDedup(url, PROXY_TIMEOUT_MS, 1);
        const processed = await processAndCacheGetResponse(url, action, sheetTab, skipEnrich, text);
        if (processed.errorPayload) {
          return res.status(processed.errorStatus || 502).json(processed.errorPayload);
        }
        return sendCachedOrCompressedJson(req, res, processed.entry!, forceFresh ? 'BYPASS' : 'MISS');
      }
    } catch (error: any) {
      if (isTimeoutError(error)) {
        console.warn(`[PROXY] Timeout on action "${action}" after ${PROXY_TIMEOUT_MS}ms`);
        return res.status(504).json({
          result: 'error',
          error: 'Google Apps Script request timed out. Please try again.',
          timedOut: true
        });
      }
      console.error('[PROXY] Error:', error?.message || error);
      res.status(502).json({ result: 'error', error: error?.message || 'Proxy request failed' });
    }
  });

  // --------------------------------------------------------------------------
  // WEB PUSH & BACKGROUND ALARM SCHEDULER
  // (Wakes up mobile device / status bar even when app & browser are closed)
  // --------------------------------------------------------------------------
  const VAPID_FILE = path.resolve(__dirname, 'vapid-keys.json');
  const SUBSCRIPTIONS_FILE = path.resolve(__dirname, 'push-subscriptions.json');
  const TASKS_FILE = path.resolve(__dirname, 'push-scheduled-tasks.json');

  let vapidKeys = {
    publicKey: process.env.VAPID_PUBLIC_KEY || 'BDbWP_SNIwkRyPQX-aH4-zk--_JdeqaUUf4itd4dD19rgCqoxu_biiD5D_IeC4cIQtmW0i1LJXDwFKIMngxIoTs',
    privateKey: process.env.VAPID_PRIVATE_KEY || '2BVlEpKbwvOAi98N9bw5GylYNBVNddM4jSeq_7y0ryc'
  };

  try {
    const rawVapid = await fs.readFile(VAPID_FILE, 'utf-8');
    const parsed = JSON.parse(rawVapid);
    if (parsed.publicKey && parsed.privateKey) {
      vapidKeys = parsed;
    }
  } catch {
    await fs.writeFile(VAPID_FILE, JSON.stringify(vapidKeys, null, 2), 'utf-8').catch(() => {});
  }

  try {
    webpush.setVapidDetails(
      'mailto:support@hatkhoroch.app',
      vapidKeys.publicKey,
      vapidKeys.privateKey
    );
  } catch (err) {
    console.warn('Failed to set VAPID details:', err);
  }

  let pushSubscriptions: Array<{
    subscription: any;
    clientTimezoneOffset: number;
    timezone?: string;
    updatedAt: string;
  }> = [];

  let scheduledTasks: Array<{
    id: string;
    title: string;
    dueDate: string;
    dueTime?: string;
    amount: number;
    status: string;
    autoNotify?: boolean;
    clientTimezoneOffset?: number;
    timezone?: string;
  }> = [];

  const notifiedKeysSet = new Set<string>();

  // Load existing subscriptions from disk
  try {
    const rawSubs = await fs.readFile(SUBSCRIPTIONS_FILE, 'utf-8');
    pushSubscriptions = JSON.parse(rawSubs);
  } catch {}

  // Load existing tasks from disk
  try {
    const rawTasks = await fs.readFile(TASKS_FILE, 'utf-8');
    scheduledTasks = JSON.parse(rawTasks);
  } catch {}

  async function persistSubscriptions() {
    try {
      await fs.writeFile(SUBSCRIPTIONS_FILE, JSON.stringify(pushSubscriptions, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Failed to persist push subscriptions:', err);
    }
  }

  async function persistTasks() {
    try {
      await fs.writeFile(TASKS_FILE, JSON.stringify(scheduledTasks, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Failed to persist scheduled tasks:', err);
    }
  }

  // 1. Get VAPID public key
  app.get('/api/push/vapid-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  // 2. Subscribe endpoint
  app.post('/api/push/subscribe', async (req, res) => {
    try {
      const { subscription, clientTimezoneOffset, timezone } = req.body;
      if (!subscription || !subscription.endpoint) {
        return res.status(400).json({ error: 'Invalid subscription object' });
      }

      const offset = typeof clientTimezoneOffset === 'number' ? clientTimezoneOffset : 0;
      const index = pushSubscriptions.findIndex(s => s.subscription?.endpoint === subscription.endpoint);
      const newEntry = {
        subscription,
        clientTimezoneOffset: offset,
        timezone: timezone || 'UTC',
        updatedAt: new Date().toISOString()
      };

      if (index >= 0) {
        pushSubscriptions[index] = newEntry;
      } else {
        pushSubscriptions.push(newEntry);
      }

      await persistSubscriptions();
      console.log(`Registered push subscription. Total active: ${pushSubscriptions.length}`);
      res.json({ success: true, total: pushSubscriptions.length });
    } catch (error: any) {
      console.error('Subscription error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // 3. Sync client tasks to server scheduler
  app.post('/api/push/sync-tasks', async (req, res) => {
    try {
      const { tasks, clientTimezoneOffset, timezone } = req.body;
      if (!Array.isArray(tasks)) {
        return res.status(400).json({ error: 'Tasks must be an array' });
      }

      const offset = typeof clientTimezoneOffset === 'number' ? clientTimezoneOffset : -360; // Default GMT+6

      scheduledTasks = tasks.map((t: any) => ({
        id: t.id,
        title: t.title || 'টাস্ক রিমাইন্ডার',
        dueDate: t.dueDate,
        dueTime: t.dueTime || '09:00',
        amount: Number(t.amount) || 0,
        status: t.status || 'pending',
        autoNotify: t.autoNotify !== false,
        clientTimezoneOffset: offset,
        timezone: timezone || 'Asia/Dhaka'
      }));

      await persistTasks();
      res.json({ success: true, count: scheduledTasks.length });
    } catch (error: any) {
      console.error('Sync tasks error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // 4. Test notification endpoint
  app.post('/api/push/test', async (_req, res) => {
    if (pushSubscriptions.length === 0) {
      return res.status(400).json({ error: 'No active push subscriptions' });
    }
    const payload = JSON.stringify({
      title: '🚨 হাত খরচ - টেস্ট অ্যালার্ম',
      body: 'অ্যালার্ম ও নোটিফিকেশন সিস্টেম অ্যাপ বন্ধ থাকলেও সফলভাবে কাজ করছে!',
      tag: 'test-alarm',
      url: '/?tab=task'
    });

    let sent = 0;
    for (const subItem of pushSubscriptions) {
      try {
        await webpush.sendNotification(subItem.subscription, payload);
        sent++;
      } catch (e) {
        console.warn('Test push failed for an endpoint:', e);
      }
    }
    res.json({ success: true, sent });
  });

  // Format 12-hour time on server
  function formatTime12hServer(time24: string): string {
    if (!time24) return '';
    const parts = time24.split(':');
    const h = parseInt(parts[0], 10);
    const m = parts[1] || '00';
    if (isNaN(h)) return time24;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${m} ${ampm}`;
  }

  // Server-Side Alarm Checking Loop
  // Evaluates every 15 seconds if any scheduled task is due in user's timezone
  const alarmInterval = setInterval(async () => {
    try {
      if (pushSubscriptions.length === 0 || scheduledTasks.length === 0) return;

      for (const task of scheduledTasks) {
        if (task.status !== 'pending' || task.autoNotify === false) continue;
        if (!task.dueDate) continue;

        // Determine client local time
        // getTimezoneOffset() is in minutes: local = UTC - offsetMinutes
        const offsetMinutes = typeof task.clientTimezoneOffset === 'number' ? task.clientTimezoneOffset : -360;
        const nowUtc = Date.now();
        const clientTimeEpoch = nowUtc - (offsetMinutes * 60 * 1000);
        const clientDate = new Date(clientTimeEpoch);

        const y = clientDate.getUTCFullYear();
        const m = String(clientDate.getUTCMonth() + 1).padStart(2, '0');
        const d = String(clientDate.getUTCDate()).padStart(2, '0');
        const clientDateStr = `${y}-${m}-${d}`;

        const clientHours = String(clientDate.getUTCHours()).padStart(2, '0');
        const clientMinutes = String(clientDate.getUTCMinutes()).padStart(2, '0');
        const clientTimeStr = `${clientHours}:${clientMinutes}`;

        const isDueToday = task.dueDate === clientDateStr;
        const isOverdue = task.dueDate < clientDateStr;
        const taskDueTime = task.dueTime || '09:00';

        const isTimeToRing = isOverdue || (isDueToday && clientTimeStr >= taskDueTime);

        if (isTimeToRing) {
          const hourBucket = Math.floor(clientDate.getUTCHours() / 2);
          const triggerKey = isDueToday
            ? `${task.id}_${clientDateStr}_b${hourBucket}`
            : `${task.id}_${clientDateStr}`;
          if (!notifiedKeysSet.has(triggerKey)) {
            if (notifiedKeysSet.size > 1000) {
              for (const k of notifiedKeysSet) {
                if (!k.includes(`_${clientDateStr}`)) {
                  notifiedKeysSet.delete(k);
                }
              }
              if (notifiedKeysSet.size > 1500) {
                notifiedKeysSet.clear();
              }
            }
            notifiedKeysSet.add(triggerKey);
            console.log(`[ALARM SCHEDULER] Triggering scheduled alarm for task: "${task.title}" (Due: ${task.dueDate} ${task.dueTime}, key: ${triggerKey})`);

            const timeFormatted = task.dueTime ? formatTime12hServer(task.dueTime) : '';
            const repeatNote = isDueToday ? ' • প্রতি ২ ঘণ্টায় রিমাইন্ডার' : '';
            const pushPayload = JSON.stringify({
              title: isDueToday ? `আজকের ডিউ রিমাইন্ডার: ${task.title}` : `🚨 বকেয়া বিল/টাস্ক: ${task.title}`,
              body: `পরিমাণ: ${task.amount.toLocaleString()} | তারিখ: ${task.dueDate} ${timeFormatted ? '(' + timeFormatted + ')' : ''}${repeatNote}`,
              tag: isDueToday ? `due-${task.id}-${task.dueDate}-b${hourBucket}` : `due-${task.id}-${task.dueDate}`,
              dedupKey: isDueToday ? `${task.id}_${task.dueDate}_b${hourBucket}` : `${task.id}_${task.dueDate}`,
              taskId: task.id,
              url: `/?tab=upcoming_cost&ringTask=${task.id}`
            });

            const expiredEndpoints: string[] = [];

            for (const subItem of pushSubscriptions) {
              try {
                await webpush.sendNotification(subItem.subscription, pushPayload);
              } catch (err: any) {
                if (err.statusCode === 404 || err.statusCode === 410) {
                  // Subscription has expired or was unsubscribed
                  expiredEndpoints.push(subItem.subscription.endpoint);
                } else {
                  console.warn('Error sending web push:', err.message);
                }
              }
            }

            if (expiredEndpoints.length > 0) {
              pushSubscriptions = pushSubscriptions.filter(
                s => !expiredEndpoints.includes(s.subscription.endpoint)
              );
              await persistSubscriptions();
            }
          }
        }
      }
    } catch (err) {
      console.warn('Alarm interval error:', err);
    }
  }, 15000);

  app.post('/api/gemini', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      }
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
      const { model, contents, config } = req.body;
      const response = await ai.models.generateContent({
        model: model || 'gemini-2.0-flash',
        contents,
        config
      });
      res.json(response);
    } catch (error: any) {
      console.error('Gemini API Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  const getGitHubToken = () => (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();

  const buildGitHubHeaders = (accept = 'application/vnd.github.v3+json'): Record<string, string> => {
    const headers: Record<string, string> = {
      Accept: accept,
      'User-Agent': 'HatKhorocUpdater/1.0'
    };
    const token = getGitHubToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  const pickVersionedApkAsset = (assets: any[]): any => {
    if (!Array.isArray(assets)) return null;
    return (
      assets.find((a: any) => typeof a?.name === 'string' && /^AG-Hatkhoroc-v\d+\.\d+\.\d+.*\.apk$/i.test(a.name)) ||
      assets.find((a: any) => typeof a?.name === 'string' && /^AG[ ._-]?Hatkhoroc.*\.apk$/i.test(a.name)) ||
      assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk') && !/^hatkhoroch?\.apk$/i.test(a.name)) ||
      assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk')) ||
      null
    );
  };

  const extractVersionTag = (...candidates: Array<string | undefined | null>): string => {
    for (const c of candidates) {
      const m = String(c || '').match(/v?\d+\.\d+\.\d+/i);
      if (m) {
        return m[0].toLowerCase().startsWith('v') ? m[0].toLowerCase() : `v${m[0]}`;
      }
    }
    return '';
  };

  // Direct APK Download endpoint for Android and browser clients
  app.get('/api/download-apk', async (_req, res) => {
    const token = getGitHubToken();
    if (token) {
      return res.redirect('/api/proxy-apk');
    }
    const owner = 'Abujar287';
    const repo = 'hatkhoroc';
    try {
      const relRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/tags/latest?_t=${Date.now()}`, {
        headers: buildGitHubHeaders('application/vnd.github.v3+json'),
        signal: AbortSignal.timeout(7000)
      });
      if (relRes.ok) {
        const relJson: any = await relRes.json();
        const apkAsset = pickVersionedApkAsset(relJson?.assets);
        if (apkAsset?.browser_download_url) {
          console.info('[APK Download] Redirecting to asset:', apkAsset.name, apkAsset.browser_download_url);
          return res.redirect(apkAsset.browser_download_url);
        }
        const bodyVerMatch = String(relJson?.body || '').match(/\[version:(v?\d+\.\d+\.\d+)\]/i);
        const ver = extractVersionTag(bodyVerMatch?.[1], relJson?.tag_name, relJson?.name);
        if (ver) {
          const targetName = `AG-Hatkhoroc-${ver}.apk`;
          const targetUrl = `https://github.com/${owner}/${repo}/releases/download/latest/${targetName}`;
          console.info('[APK Download] Redirecting to versioned URL:', targetName);
          return res.redirect(targetUrl);
        }
      }
    } catch {}
    return res.redirect('/api/proxy-apk');
  });

  // Proxy APK download endpoint to stream binary with Content-Length & Range support for reliable progress tracking
  app.get('/api/proxy-apk', async (req, res) => {
    const fetchWithConnectTimeout = async (url: string, init: RequestInit, timeoutMs: number): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      const owner = 'Abujar287';
      const repo = 'hatkhoroc';
      const token = getGitHubToken();
      const clientRange = typeof req.headers.range === 'string' && req.headers.range.trim()
        ? req.headers.range.trim()
        : '';
      const baseApkHeaders: Record<string, string> = {
        'User-Agent': 'HatKhorocUpdater/1.0',
        Accept: 'application/vnd.android.package-archive,*/*',
        'Accept-Encoding': 'identity',
        ...(clientRange ? { Range: clientRange } : {})
      };

      let resolvedApkVersion = '';
      const qVersion = typeof req.query.version === 'string' ? req.query.version.trim() : '';
      const qVerMatch = qVersion.match(/v?\d+\.\d+\.\d+/i);
      if (qVerMatch) {
        resolvedApkVersion = qVerMatch[0].toLowerCase().startsWith('v')
          ? qVerMatch[0].toLowerCase()
          : `v${qVerMatch[0]}`;
      }

      let response: Response | null = null;

      // For private or token-configured repos, download via GitHub Release Asset API
      if (token) {
        const releaseApiUrls = [
          `https://api.github.com/repos/${owner}/${repo}/releases/tags/latest?_t=${Date.now()}`,
          `https://api.github.com/repos/${owner}/${repo}/releases/latest?_t=${Date.now()}`
        ];
        for (const relUrl of releaseApiUrls) {
          try {
            const relRes = await fetchWithConnectTimeout(
              relUrl,
              { headers: buildGitHubHeaders() },
              12000
            );
            if (!relRes.ok) continue;
            const relJson: any = await relRes.json();
            const apkAsset = pickVersionedApkAsset(relJson?.assets);
            if (!resolvedApkVersion) {
              const bodyVerMatch = String(relJson?.body || '').match(/\[version:(v?\d+\.\d+\.\d+)\]/i);
              resolvedApkVersion = extractVersionTag(bodyVerMatch?.[1], apkAsset?.name, relJson?.name);
            }
            if (apkAsset?.url) {
              const assetHeaders: Record<string, string> = {
                ...buildGitHubHeaders('application/octet-stream'),
                'Accept-Encoding': 'identity',
                ...(clientRange ? { Range: clientRange } : {})
              };
              const assetRes = await fetchWithConnectTimeout(
                apkAsset.url,
                { headers: assetHeaders },
                25000
              );
              const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
              if ((assetRes.ok || assetRes.status === 206) && !ct.includes('text/html')) {
                response = assetRes;
                break;
              }
            }
          } catch {}
        }
      }

      if (!response) {
        const candidateUrls: string[] = [];
        if (resolvedApkVersion) {
          const vName = `AG-Hatkhoroc-${resolvedApkVersion}.apk`;
          candidateUrls.push(
            `https://github.com/${owner}/${repo}/releases/download/latest/${vName}`,
            `https://github.com/${owner}/${repo}/releases/latest/download/${vName}`
          );
        }
        candidateUrls.push(
          `https://github.com/${owner}/${repo}/releases/download/latest/hatkhoroc.apk`,
          `https://github.com/${owner}/${repo}/releases/latest/download/hatkhoroc.apk`
        );

        for (let attempt = 0; attempt < 2 && !response; attempt++) {
          for (const apkUrl of candidateUrls) {
            try {
              const r = await fetchWithConnectTimeout(
                apkUrl,
                { headers: baseApkHeaders },
                25000
              );
              const ct = (r.headers.get('content-type') || '').toLowerCase();
              if ((r.ok || r.status === 206) && !ct.includes('text/html')) {
                response = r;
                break;
              }
            } catch {}
          }
          if (!response && attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 600));
          }
        }
      }

      if (!response) {
        return res.status(502).json({ error: 'Valid APK release file not available yet' });
      }

      // Best-effort lookup of latest release version if not supplied by caller or token API
      if (!resolvedApkVersion) {
        try {
          const metaRes = await fetchWithConnectTimeout(
            `https://api.github.com/repos/${owner}/${repo}/releases/tags/latest?_t=${Date.now()}`,
            { headers: buildGitHubHeaders() },
            3500
          );
          if (metaRes.ok) {
            const relJson: any = await metaRes.json();
            const apkAsset = pickVersionedApkAsset(relJson?.assets);
            const bodyVerMatch = String(relJson?.body || '').match(/\[version:(v?\d+\.\d+\.\d+)\]/i);
            resolvedApkVersion = extractVersionTag(bodyVerMatch?.[1], apkAsset?.name, relJson?.tag_name, relJson?.name);
          }
        } catch {}
      }
      const verSuffix = resolvedApkVersion || 'v1.0.0';
      const downloadFileName = `AG-Hatkhoroc-${verSuffix}.apk`;
      console.info('[APK Download] Serving:', downloadFileName);

      if (response.status === 206) {
        res.status(206);
      }
      const contentEncoding = (response.headers.get('content-encoding') || '').toLowerCase();
      const contentLength = response.headers.get('content-length');
      if (contentLength && (!contentEncoding || contentEncoding === 'identity')) {
        res.setHeader('Content-Length', contentLength);
      }
      const contentRange = response.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${downloadFileName}"; filename*=UTF-8''${encodeURIComponent(downloadFileName)}`
      );
      res.setHeader('X-APK-Filename', downloadFileName);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Accel-Buffering', 'no');

      if (response.body) {
        const reader = response.body.getReader();
        let closed = false;
        const onClientClose = () => {
          if (!res.writableEnded) {
            closed = true;
            reader.cancel().catch(() => {});
          }
        };
        res.on('close', onClientClose);
        try {
          while (!closed) {
            const { done, value } = await reader.read();
            if (done || closed) break;
            if (value && value.byteLength > 0) {
              const canContinue = res.write(value);
              if (!canContinue && !closed && !res.destroyed) {
                await Promise.race([
                  once(res, 'drain'),
                  once(res, 'close')
                ]);
              }
            }
          }
          if (!closed && !res.writableEnded) {
            res.end();
          }
        } finally {
          res.off('close', onClientClose);
        }
      } else {
        const buffer = await response.arrayBuffer();
        res.send(Buffer.from(buffer));
      }
    } catch (err: any) {
      console.error('Proxy APK error:', err);
      if (!res.headersSent) {
        res.status(502).json({ error: err?.message || 'APK download interrupted' });
      } else if (!res.destroyed) {
        res.destroy(err instanceof Error ? err : new Error('APK stream interrupted'));
      }
    }
  });

  // Check for App Updates (Server-side proxy with GITHUB_TOKEN support + HTML/Atom fallback)
  app.get('/api/check-update', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const owner = 'Abujar287';
    const repo = 'hatkhoroc';
    const branch = 'main';

    try {
      const ghHeaders = buildGitHubHeaders('application/vnd.github.v3+json');
      const rawApiHeaders = buildGitHubHeaders('application/vnd.github.raw+json');

      const [releaseByTagRes, commitsRes, rawMetaRes, runsRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${owner}/${repo}/releases/tags/latest?_t=${Date.now()}`, {
          headers: ghHeaders,
          signal: AbortSignal.timeout(7000)
        }).catch(() => null),
        fetch(`https://api.github.com/repos/${owner}/${repo}/commits?sha=${branch}&per_page=1&_t=${Date.now()}`, {
          headers: ghHeaders,
          signal: AbortSignal.timeout(7000)
        }).catch(() => null),
        fetch(`https://api.github.com/repos/${owner}/${repo}/contents/src/utils/updateChecker.ts?ref=${branch}&_t=${Date.now()}`, {
          headers: rawApiHeaders,
          signal: AbortSignal.timeout(7000)
        }).catch(() => null),
        fetch(`https://api.github.com/repos/${owner}/${repo}/actions/workflows/android.yml/runs?status=success&per_page=1&_t=${Date.now()}`, {
          headers: ghHeaders,
          signal: AbortSignal.timeout(7000)
        }).catch(() => null)
      ]);

      let releaseRes = releaseByTagRes;
      if ((!releaseRes || !releaseRes.ok) && releaseRes?.status === 404) {
        const latestRelRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest?_t=${Date.now()}`, {
          headers: ghHeaders,
          signal: AbortSignal.timeout(7000)
        }).catch(() => null);
        if (latestRelRes && latestRelRes.ok) {
          releaseRes = latestRelRes;
        }
      }

      let appVersion = '';
      let buildDateTime = '';
      if (rawMetaRes && rawMetaRes.ok) {
        const text = await rawMetaRes.text();
        const vm = text.match(/export\s+const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
        const dm = text.match(/export\s+const\s+APP_BUILD_DATETIME\s*=\s*['"]([^'"]+)['"]/);
        if (vm) appVersion = vm[1].trim();
        if (dm) buildDateTime = dm[1].trim();
      } else {
        try {
          const rawFallbackRes = await fetch(
            `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/src/utils/updateChecker.ts?_t=${Date.now()}`,
            {
              headers: getGitHubToken() ? { Authorization: `Bearer ${getGitHubToken()}` } : undefined,
              signal: AbortSignal.timeout(7000)
            }
          );
          if (rawFallbackRes.ok) {
            const text = await rawFallbackRes.text();
            const vm = text.match(/export\s+const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
            const dm = text.match(/export\s+const\s+APP_BUILD_DATETIME\s*=\s*['"]([^'"]+)['"]/);
            if (vm) appVersion = vm[1].trim();
            if (dm) buildDateTime = dm[1].trim();
          }
        } catch {}
      }

      let apkDownloadUrl = '';
      let apkFileName = '';
      let apkSizeBytes: number | undefined;
      let releaseUpdatedAt = '';
      let releaseHtmlUrl = `https://github.com/${owner}/${repo}/releases/tag/latest`;
      let releaseBody = '';
      let releaseName = '';
      let htmlFallbackStatus: number | null = null;

      if (releaseRes && releaseRes.ok) {
        const relJson: any = await releaseRes.json();
        const apkAsset = pickVersionedApkAsset(relJson?.assets);
        if (apkAsset?.browser_download_url) apkDownloadUrl = apkAsset.browser_download_url;
        if (typeof apkAsset?.size === 'number' && apkAsset.size > 0) apkSizeBytes = apkAsset.size;
        releaseUpdatedAt = String(apkAsset?.updated_at || relJson?.published_at || '');
        if (relJson?.html_url) releaseHtmlUrl = String(relJson.html_url);
        releaseBody = String(relJson?.body || '');
        releaseName = String(relJson?.name || '');
        const bodyVerMatch = releaseBody.match(/\[version:(v?\d+\.\d+\.\d+)\]/i);
        const normVer = extractVersionTag(bodyVerMatch?.[1], apkAsset?.name, relJson?.tag_name, releaseName, appVersion);
        if (normVer) {
          apkFileName = `AG-Hatkhoroc-${normVer}.apk`;
          if (!apkDownloadUrl) {
            apkDownloadUrl = `https://github.com/${owner}/${repo}/releases/download/latest/${apkFileName}`;
          }
        }
      } else if (!getGitHubToken()) {
        // Non-rate-limited HTML fallback for public GitHub Releases page
        try {
          const htmlRes = await fetch(`https://github.com/${owner}/${repo}/releases/tag/latest`, {
            headers: { 'User-Agent': 'HatKhorocUpdater/1.0' },
            signal: AbortSignal.timeout(7000)
          });
          htmlFallbackStatus = htmlRes.status;
          if (htmlRes.ok) {
            const html = await htmlRes.text();
            const metaMatch = html.match(/(\[version:[^\]]+\][^\n<"]*)/);
            if (metaMatch) releaseBody = metaMatch[1];
            const titleMatch = html.match(/<title>[^<]*?(v\d+\.\d+\.\d+)/i);
            if (titleMatch) releaseName = titleMatch[1];
            const dtMatch = html.match(/<relative-time[^>]+datetime="([^"]+)"/i);
            if (dtMatch) releaseUpdatedAt = dtMatch[1];
          }
        } catch {}
      }

      let totalCommits = 0;
      let commitSha = '';
      let commitDate = '';
      let commitMessage = '';
      let commitAuthor = '';
      let commitHtmlUrl = '';
      let atomFallbackStatus: number | null = null;

      if (commitsRes && commitsRes.ok) {
        const linkHeader = commitsRes.headers.get('link') || '';
        const lastMatch = linkHeader.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/i);
        const arr: any = await commitsRes.json();
        const latest = Array.isArray(arr) ? arr[0] : null;
        totalCommits = lastMatch ? parseInt(lastMatch[1], 10) : (latest ? 1 : 0);
        commitSha = String(latest?.sha || '');
        commitDate = String(latest?.commit?.author?.date || latest?.commit?.committer?.date || '');
        commitMessage = latest?.commit?.message ? String(latest.commit.message).split('\n')[0] : '';
        commitAuthor = latest?.commit?.author?.name ? String(latest.commit.author.name) : '';
        commitHtmlUrl = String(latest?.html_url || '');
      } else if (!getGitHubToken()) {
        // Non-rate-limited Atom feed fallback for latest commit on public repos
        try {
          const atomRes = await fetch(`https://github.com/${owner}/${repo}/commits/${branch}.atom`, {
            headers: { 'User-Agent': 'HatKhorocUpdater/1.0' },
            signal: AbortSignal.timeout(7000)
          });
          atomFallbackStatus = atomRes.status;
          if (atomRes.ok) {
            const atom = await atomRes.text();
            const shaM = atom.match(/Commit\/([0-9a-f]{40})/i);
            const updM = atom.match(/<entry>[\s\S]*?<updated>([^<]+)<\/updated>/i);
            const titleM = atom.match(/<entry>[\s\S]*?<title>([^<]+)<\/title>/i);
            const authorM = atom.match(/<entry>[\s\S]*?<name>([^<]+)<\/name>/i);
            if (shaM) commitSha = shaM[1];
            if (updM) commitDate = updM[1].trim();
            if (titleM) commitMessage = titleM[1].trim();
            if (authorM) commitAuthor = authorM[1].trim();
          }
        } catch {}
      }

      let actionsBuildNumber = 0;
      let actionsSha = '';
      let actionsUpdatedAt = '';
      let actionsCommitMessage = '';
      let actionsCommitAuthor = '';
      if (runsRes && runsRes.ok) {
        try {
          const runsJson: any = await runsRes.json();
          const latestRun = Array.isArray(runsJson?.workflow_runs) ? runsJson.workflow_runs[0] : null;
          if (latestRun) {
            const runNum = Number(latestRun.run_number || 0);
            actionsBuildNumber = runNum > 0 ? 10000 + runNum : 0;
            actionsSha = String(latestRun.head_sha || '');
            actionsUpdatedAt = String(latestRun.updated_at || latestRun.created_at || '');
            if (latestRun.head_commit?.message) {
              actionsCommitMessage = String(latestRun.head_commit.message).split('\n')[0];
            }
            if (latestRun.head_commit?.author?.name) {
              actionsCommitAuthor = String(latestRun.head_commit.author.name);
            }
          }
        } catch {}
      }

      const hasGitHubData = Boolean(
        appVersion ||
        releaseBody ||
        releaseUpdatedAt ||
        commitSha ||
        totalCommits > 0 ||
        actionsBuildNumber > 0
      );

      let errorReason: 'private_repo' | 'rate_limited' | 'network_error' | null = null;
      if (!hasGitHubData) {
        const statuses = [
          releaseByTagRes?.status,
          commitsRes?.status,
          rawMetaRes?.status,
          runsRes?.status,
          htmlFallbackStatus,
          atomFallbackStatus
        ].filter((s): s is number => typeof s === 'number');

        if (statuses.some((s) => s === 401 || s === 404)) {
          errorReason = 'private_repo';
        } else if (statuses.some((s) => s === 403 || s === 429)) {
          errorReason = 'rate_limited';
        } else {
          errorReason = 'network_error';
        }
      }

      res.json({
        appVersion,
        buildDateTime,
        apkDownloadUrl,
        apkFileName,
        apkSizeBytes,
        releaseUpdatedAt,
        releaseHtmlUrl,
        releaseBody,
        releaseName,
        totalCommits,
        commitSha,
        commitDate,
        commitMessage,
        commitAuthor,
        commitHtmlUrl,
        actionsBuildNumber,
        actionsSha,
        actionsUpdatedAt,
        actionsCommitMessage,
        actionsCommitAuthor,
        errorReason
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Failed to check updates', errorReason: 'network_error' });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { 
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
        watch: null
      },
      appType: 'custom',
    });

    // Provide a comprehensive Vite client mock to satisfy HMR imports and inject CSS
    app.get('/@vite/client', (req, res) => {
      res.type('application/javascript').send(`
        export const createHotContext = (ownerPath) => ({
          accept: (deps, callback) => {},
          dispose: (callback) => {},
          decline: () => {},
          invalidate: () => {},
          on: (event, callback) => {},
          send: (event, data) => {},
          prune: (callback) => {},
          data: {}
        });
        export const updateStyle = (id, content) => {
          if (typeof document === 'undefined') return;
          let style = document.getElementById(id);
          if (!style) {
            style = document.createElement('style');
            style.id = id;
            style.setAttribute('type', 'text/css');
            document.head.appendChild(style);
          }
          style.textContent = content;
        };
        export const removeStyle = (id) => {
          if (typeof document === 'undefined') return;
          const style = document.getElementById(id);
          if (style) style.remove();
        };
        export const injectQuery = (url) => url;
        export default { createHotContext, updateStyle, removeStyle, injectQuery };
      `);
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found' });
      }
      try {
        let template = await fs.readFile(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    app.use('/assets', express.static(path.resolve(__dirname, 'dist', 'assets'), {
      maxAge: '1y',
      immutable: true
    }));
    app.use(express.static(path.resolve(__dirname, 'dist'), {
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.endsWith('sw.js') || filePath.endsWith('push-sw.js') || filePath.endsWith('manifest.json')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    }));
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Server started at http://0.0.0.0:${port}`);
  });

  const shutdown = () => {
    clearInterval(alarmInterval);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch(console.error);
