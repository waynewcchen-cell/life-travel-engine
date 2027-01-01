/**
 * core/calendar-provider.js
 * 方案三（Synology DS923+ 24/7 自有雲）前端統一資料供應與省流量同步層
 *
 * 設計重點：
 * 1. 極低流量：使用 ETag / If-None-Match 條件請求，資料未異動時回傳 304（近 0 KB）。
 * 2. 低記憶體／省電：背景分頁（visibilityState === 'hidden'）或離線時自動暫停輪詢。
 * 3. 全自動化：NAS 端 24HR 排程拉取 Google Calendar 並分類，前端免 AI 手動修改。
 * 4. 跨裝置同步：行程、hiddenIds、分攤、折價券、PIN 版本皆可雙向合併並離線保底。
 */

const ETAG_KEY_PREFIX = 'life_nas_etag_v1_';
const LAST_SYNC_KEY = 'life_nas_last_sync_v1';
const REQUEST_TIMEOUT_MS = 3500;

function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function getStoredEtag(endpoint) {
  try {
    return localStorage.getItem(ETAG_KEY_PREFIX + endpoint) || '';
  } catch {
    return '';
  }
}

function setStoredEtag(endpoint, etag) {
  if (!etag) return;
  try {
    localStorage.setItem(ETAG_KEY_PREFIX + endpoint, etag);
  } catch {}
}

/**
 * 帶 ETag 與逾時保護的省流量 JSON 請求
 * @returns {{ status: number, notModified: boolean, data: any, etag: string }}
 */
export async function fetchNasJsonConditional(baseUrl, path, { timeoutMs = REQUEST_TIMEOUT_MS, force = false } = {}) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return { status: 0, notModified: false, data: null, etag: '' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = { Accept: 'application/json' };
  const prevEtag = !force ? getStoredEtag(path) : '';
  if (prevEtag) headers['If-None-Match'] = prevEtag;

  try {
    const res = await fetch(`${base}${path}`, {
      method: 'GET',
      headers,
      signal: controller.signal,
      cache: 'no-cache'
    });
    if (res.status === 304) {
      return { status: 304, notModified: true, data: null, etag: prevEtag };
    }
    if (!res.ok) {
      return { status: res.status, notModified: false, data: null, etag: '' };
    }
    const nextEtag = res.headers.get('ETag') || '';
    if (nextEtag) setStoredEtag(path, nextEtag);
    const data = await res.json();
    return { status: res.status, notModified: false, data, etag: nextEtag };
  } catch {
    return { status: 0, notModified: false, data: null, etag: '' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 單向讀取 Google Apps Script Web App（比照滑雪 App 單向同步，完全唯讀不異動原行事曆）
 */
export async function pullCalendarFromGas(gasUrl, { readonly = false, days = 180, pastDays = 7, includeHidden = true, includeHolidays = false, bearerToken = '', timeoutMs = 15000 } = {}) {
  const raw = String(gasUrl || '').trim();
  if (!raw) return { ok: false, reason: 'NO_GAS_URL', status: 0, events: [], calendars: [], scriptVersion: 0 };

  const sep = raw.includes('?') ? '&' : '?';
  const qs = [
    `days=${encodeURIComponent(days)}`,
    `pastDays=${encodeURIComponent(pastDays)}`,
    `includeHidden=${includeHidden ? '1' : '0'}`,
    includeHolidays ? 'includeHolidays=1' : '',
    bearerToken ? `token=${encodeURIComponent(bearerToken)}` : '',
    readonly ? 'mode=readonly' : ''
  ].filter(Boolean).join('&');
  const url = `${raw}${sep}${qs}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return { ok: false, reason: `HTTP_${res.status}`, status: res.status, events: [], calendars: [], scriptVersion: 0 };
    const data = await res.json();
    if (data && data.ok === false) {
      return {
        ok: false,
        reason: data.error || `ERR_${data.status || 500}`,
        status: Number(data.status || 500),
        events: [],
        calendars: [],
        scriptVersion: 0
      };
    }
    const list = Array.isArray(data?.events) ? data.events : [];
    const calendars = Array.isArray(data?.calendars) ? data.calendars : [];
    const hasCalName = list.some((e) => e && e.calendarName);
    const scriptVersion = Number(data?.version || (hasCalName ? 2 : 1));
    return {
      ok: true,
      generatedAt: data?.generatedAt || new Date().toISOString(),
      events: list,
      calendars,
      scriptVersion
    };
  } catch (err) {
    return { ok: false, reason: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR', status: 0, events: [], calendars: [], scriptVersion: 0 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 向 NAS 拉取最新行事曆快照（依唯讀模式自動切換過濾端點）
 */
export async function pullCalendarFromNas(baseUrl, { readonly = false, force = false } = {}) {
  const path = readonly ? '/api/calendar?mode=readonly' : '/api/calendar';
  const res = await fetchNasJsonConditional(baseUrl, path, { force });
  if (res.status === 200 || res.notModified) {
    try {
      localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    } catch {}
  }
  return res;
}

/**
 * 跨裝置狀態拉取（hiddenIds、旅費分攤、行李勾選、折價券自訂項、pinVersion）
 */
export async function pullSharedStateFromNas(baseUrl, { force = false } = {}) {
  return fetchNasJsonConditional(baseUrl, '/api/state', { force });
}

/**
 * 跨裝置狀態寫回 NAS（需經 PIN 雜湊驗證）
 */
export async function pushSharedStateToNas(baseUrl, patch, { pinHash = '' } = {}) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return { ok: false, reason: 'NO_NAS_URL' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/api/state`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(pinHash ? { 'X-Family-Pin-Hash': pinHash } : {})
      },
      body: JSON.stringify({
        updatedAt: new Date().toISOString(),
        patch
      }),
      signal: controller.signal
    });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, reason: 'PIN_INVALID', status: res.status };
    }
    if (!res.ok) return { ok: false, reason: 'HTTP_ERROR', status: res.status };
    const data = await res.json();
    return { ok: true, data };
  } catch {
    return { ok: false, reason: 'OFFLINE' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 建立事件驅動、零背景輪詢（嚴禁 setInterval）的省流量同步控制器
 * - 僅於「頁面切回前景且距離上次同步 > 180 秒」、「重新連線」或「手動觸發」時執行
 */
export function createAutoSyncController({ getConfig, onSync }) {
  let lastRunAt = 0;
  let ac = null;

  async function maybeRun(force = false) {
    const cfg = getConfig();
    if (!cfg || !cfg.enabled || !cfg.nasUrl) return;
    if (!force) {
      if (document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const minGapMs = Math.max(180000, cfg.intervalMs || 180000); // 至少 180 秒節流
      if (Date.now() - lastRunAt < minGapMs) return;
    }
    lastRunAt = Date.now();
    await onSync(force);
  }

  function start() {
    stop();
    ac = new AbortController();
    const { signal } = ac;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') maybeRun(false);
    }, { signal });
    window.addEventListener('online', () => {
      maybeRun(false);
    }, { signal });
  }

  function stop() {
    if (ac) {
      ac.abort();
      ac = null;
    }
  }

  return { start, stop, trigger: () => maybeRun(true) };
}
