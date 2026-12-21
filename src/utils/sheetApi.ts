export const DIRECT_GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbwdR3oDJiUFWFopvUeLI-8r92-9uS-jRUdRKFW3CghmmIy84sQZjNEeEkY6yboG8g4z/exec';

export const GOOGLE_SCRIPT_URL = DIRECT_GOOGLE_SCRIPT_URL;

/**
 * Universal helper that works on both Web Server and Android APK.
 * On Android APK (Capacitor/WebView), /api/sheet-proxy does not exist locally.
 * So this automatically uses direct Google Apps Script Web App URL!
 */
async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = 32000): Promise<Response> {
  if (options.signal) {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSheetApi(
  endpointOrQuery: string,
  options?: RequestInit,
  timeoutMs = 32000
): Promise<Response> {
  const isNativeApp =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' ||
      window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port !== '3000'));

  let targetUrl = DIRECT_GOOGLE_SCRIPT_URL;

  if (!isNativeApp) {
    if (endpointOrQuery.startsWith('/api/sheet-proxy')) {
      targetUrl = endpointOrQuery;
    } else if (endpointOrQuery.startsWith('?')) {
      targetUrl = `/api/sheet-proxy${endpointOrQuery}`;
    } else {
      targetUrl = endpointOrQuery;
    }
  } else {
    if (endpointOrQuery.includes('?')) {
      const queryString = endpointOrQuery.split('?')[1];
      targetUrl = `${DIRECT_GOOGLE_SCRIPT_URL}?${queryString}`;
    }
  }

  let finalOptions = options || {};
  if (targetUrl.includes('script.google.com')) {
    if (options?.method === 'POST') {
      finalOptions = {
        ...options,
        headers: {
          ...(options?.headers || {}),
          'Content-Type': 'text/plain;charset=utf-8'
        }
      };
    } else {
      // For GET requests to direct Google Apps Script, strip Content-Type header to prevent CORS preflight blocks
      const { headers, ...rest } = options || {};
      const cleanHeaders: Record<string, string> = { ...(headers as any || {}) };
      delete cleanHeaders['Content-Type'];
      delete cleanHeaders['content-type'];
      finalOptions = {
        ...rest,
        headers: cleanHeaders
      };
    }
  }

  try {
    const res = await fetchWithTimeout(targetUrl, finalOptions, timeoutMs);
    if (res.ok || res.status === 504) return res;

    // Fallback to direct URL if web proxy returned non-timeout error
    if (targetUrl !== DIRECT_GOOGLE_SCRIPT_URL) {
      const fallbackUrl = endpointOrQuery.includes('?')
        ? `${DIRECT_GOOGLE_SCRIPT_URL}?${endpointOrQuery.split('?')[1]}`
        : DIRECT_GOOGLE_SCRIPT_URL;
      return await fetchWithTimeout(fallbackUrl, finalOptions, Math.min(timeoutMs, 10000));
    }
    return res;
  } catch (err: any) {
    // Do not wait a second full timeout cycle if the first call already timed out
    if (err?.name === 'AbortError') {
      throw err;
    }
    // Fallback to direct Google Apps Script URL if network error / 404 on proxy
    if (targetUrl !== DIRECT_GOOGLE_SCRIPT_URL) {
      const fallbackUrl = endpointOrQuery.includes('?')
        ? `${DIRECT_GOOGLE_SCRIPT_URL}?${endpointOrQuery.split('?')[1]}`
        : DIRECT_GOOGLE_SCRIPT_URL;
      return await fetchWithTimeout(fallbackUrl, finalOptions, Math.min(timeoutMs, 8000));
    }
    throw err;
  }
}
