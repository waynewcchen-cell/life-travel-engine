/**
 * core/sync-engine.js — Life Travel Engine v33.0 生產級雙向同步引擎
 *
 * 架構特性：
 * 1. 抽離 CalendarSyncProvider 介面：實作 GasCalendarProvider，預留 NasBidirectionalProvider 插槽。
 * 2. 行動流量極致節省：syncToken 增量拉取（410 Gone 自動重置）、2 秒 Outbox 異動合併、零 setInterval。
 * 3. 低記憶體防閃退：純文字狀態樹（stripBinaryPayload）、AbortController 生命週期回收。
 * 4. 完整 CRUD + 日曆搬移（primary ↔ family）+ 全天／跨時區轉換 + 3-Way Merge 409 衝突比對 + 刪除歸檔復原。
 */

import {
  getAllBaseEvents,
  putBaseEvent,
  deleteBaseEvent,
  replaceAllBaseEvents,
  getOutboxItems,
  putOutboxItem,
  removeOutboxItem,
  addDeletedArchive,
  removeDeletedArchive,
  getDeletedArchive,
  appendSyncLog,
  stripBinaryPayload
} from '../db.js';

export const DEFAULT_GCAL_GAS_URL = 'https://script.google.com/macros/s/AKfycbyy7078Wa8IjYnpXklOvbnTa_LO4qazh5mN2Fib7ouaPhlprXTiC2P9-3rdvrIl8bP5/exec';
export const DEFAULT_FAMILY_CALENDAR_ID = '4736ems4v2llaa8mqqju826e7s@group.calendar.google.com';
export const SUPPORTED_TIMEZONES = [
  { id: 'Asia/Taipei', label: '台北 (UTC+8)' },
  { id: 'Asia/Tokyo', label: '東京 (UTC+9)' },
  { id: 'Asia/Singapore', label: '新加坡 (UTC+8)' }
];

const SYNC_TOKENS_KEY = 'lte_v33_sync_tokens_v1';
const LAST_SYNC_TS_KEY = 'lte_v33_last_sync_ts_v1';
const MANUAL_ONLY_KEY = 'lte_v33_manual_only_v1';
const GAS_TOKEN_KEY = 'lte_v33_gas_bearer_token';
const FAMILY_CAL_ID_KEY = 'lte_v33_family_cal_id';
const SYNC_MODE_KEY = 'lte_v33_sync_mode'; // 'gas' | 'nas'
const NAS_BRIDGE_URL_KEY = 'lte_v33_nas_bridge_url';
const NAS_ETAG_KEY = 'lte_v33_nas_sync_etag';
const INCLUDE_HOLIDAYS_KEY = 'lte_v33_include_holidays_v1';
const VISIBILITY_THROTTLE_MS = 180000; // 180 秒
const OUTBOX_DEBOUNCE_MS = 2000; // 2 秒合併視窗

export function getSyncConfig() {
  try {
    const storedGasUrl = (localStorage.getItem('life_gcal_gas_url') || '').trim();
    return {
      gasUrl: storedGasUrl || DEFAULT_GCAL_GAS_URL,
      hasCustomGasUrl: Boolean(storedGasUrl && storedGasUrl !== DEFAULT_GCAL_GAS_URL),
      bearerToken: (localStorage.getItem(GAS_TOKEN_KEY) || '').trim(),
      familyCalId: (localStorage.getItem(FAMILY_CAL_ID_KEY) || DEFAULT_FAMILY_CALENDAR_ID).trim(),
      manualOnly: localStorage.getItem(MANUAL_ONLY_KEY) === '1',
      includeHolidays: localStorage.getItem(INCLUDE_HOLIDAYS_KEY) === '1',
      syncMode: localStorage.getItem(SYNC_MODE_KEY) === 'nas' ? 'nas' : 'gas',
      nasBridgeUrl: (localStorage.getItem(NAS_BRIDGE_URL_KEY) || '').trim()
    };
  } catch {
    return { gasUrl: DEFAULT_GCAL_GAS_URL, hasCustomGasUrl: false, bearerToken: '', familyCalId: DEFAULT_FAMILY_CALENDAR_ID, manualOnly: false, includeHolidays: false, syncMode: 'gas', nasBridgeUrl: '' };
  }
}

export function saveSyncConfig({ gasUrl, bearerToken, familyCalId, manualOnly, includeHolidays, syncMode, nasBridgeUrl }) {
  try {
    if (gasUrl !== undefined) localStorage.setItem('life_gcal_gas_url', String(gasUrl).trim());
    if (bearerToken !== undefined) localStorage.setItem(GAS_TOKEN_KEY, String(bearerToken).trim());
    if (familyCalId !== undefined) localStorage.setItem(FAMILY_CAL_ID_KEY, String(familyCalId).trim() || DEFAULT_FAMILY_CALENDAR_ID);
    if (manualOnly !== undefined) localStorage.setItem(MANUAL_ONLY_KEY, manualOnly ? '1' : '0');
    if (includeHolidays !== undefined) localStorage.setItem(INCLUDE_HOLIDAYS_KEY, includeHolidays ? '1' : '0');
    if (syncMode !== undefined) localStorage.setItem(SYNC_MODE_KEY, syncMode === 'nas' ? 'nas' : 'gas');
    if (nasBridgeUrl !== undefined) localStorage.setItem(NAS_BRIDGE_URL_KEY, String(nasBridgeUrl).trim().replace(/\/+$/, ''));
  } catch {}
}

function loadSyncTokens() {
  try {
    return JSON.parse(localStorage.getItem(SYNC_TOKENS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveSyncTokens(tokens) {
  try {
    localStorage.setItem(SYNC_TOKENS_KEY, JSON.stringify(tokens || {}));
  } catch {}
}

export function resetSyncTokens() {
  saveSyncTokens({});
}

/**
 * 抽象介面：CalendarSyncProvider
 */
export class CalendarSyncProvider {
  async pullDelta(_opts) {
    throw new Error('pullDelta() not implemented');
  }
  async pushUpsert(_event, _opts) {
    throw new Error('pushUpsert() not implemented');
  }
  async pushMove(_event, _targetCalendarKey, _opts) {
    throw new Error('pushMove() not implemented');
  }
  async pushDelete(_event, _opts) {
    throw new Error('pushDelete() not implemented');
  }
}

/**
 * 生產級 GAS Provider（Advanced Calendar Service v4）
 */
export class GasCalendarProvider extends CalendarSyncProvider {
  constructor(getConfigFn) {
    super();
    this.getConfig = getConfigFn;
  }

  async pullDelta({ readonly = false, forceFull = false, timeoutMs = 15000 } = {}) {
    const cfg = this.getConfig();
    if (!cfg.gasUrl) return { ok: false, reason: 'NO_GAS_URL', events: [], nextSyncTokens: {} };

    const syncTokens = forceFull ? {} : loadSyncTokens();
    const sep = cfg.gasUrl.includes('?') ? '&' : '?';
    const params = new URLSearchParams();
    params.set('days', '180');
    params.set('pastDays', '14');
    params.set('allCalendars', '1');
    params.set('includeHidden', '1');
    if (cfg.includeHolidays) params.set('includeHolidays', '1');
    if (readonly) params.set('mode', 'readonly');
    if (cfg.familyCalId) params.set('familyCalId', cfg.familyCalId);
    if (cfg.bearerToken) params.set('token', cfg.bearerToken);
    if (!forceFull && Object.keys(syncTokens).length > 0) {
      params.set('syncTokens', JSON.stringify(syncTokens));
    }

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetch(`${cfg.gasUrl}${sep}${params.toString()}`, {
        method: 'GET',
        signal: ac.signal,
        cache: 'no-store'
      });
      if (!res.ok) return { ok: false, reason: `HTTP_${res.status}`, status: res.status, events: [], nextSyncTokens: {} };
      const data = await res.json();
      if (data && data.ok === false) {
        return { ok: false, reason: data.error || `ERR_${data.status || 500}`, status: Number(data.status || 500), events: [], nextSyncTokens: {} };
      }
      return {
        ok: true,
        version: Number(data?.version || 1),
        generatedAt: data?.generatedAt || new Date().toISOString(),
        fullSyncReset: Boolean(data?.fullSyncReset || forceFull || Object.keys(syncTokens).length === 0),
        nextSyncTokens: data?.nextSyncTokens || {},
        calendars: Array.isArray(data?.calendars) ? data.calendars : [],
        events: Array.isArray(data?.events) ? data.events : []
      };
    } catch (err) {
      return { ok: false, reason: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR', status: 0, events: [], nextSyncTokens: {} };
    } finally {
      clearTimeout(timer);
    }
  }

  async _postAction(payload, { timeoutMs = 15000 } = {}) {
    const cfg = this.getConfig();
    if (!cfg.gasUrl) return { ok: false, status: 0, error: 'NO_GAS_URL' };

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const body = stripBinaryPayload({
        ...payload,
        token: cfg.bearerToken || '',
        familyCalId: cfg.familyCalId || DEFAULT_FAMILY_CALENDAR_ID
      });
      const res = await fetch(cfg.gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        signal: ac.signal
      });
      const data = await res.json();
      return data;
    } catch (err) {
      return { ok: false, status: 0, error: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR' };
    } finally {
      clearTimeout(timer);
    }
  }

  async pushUpsert(event, { targetCalendarKey = '', forceOverwrite = false } = {}) {
    return this._postAction({
      action: 'upsert',
      calendarKey: event.calendarKey || (event.scope === 'private' ? 'primary' : 'family'),
      targetCalendarKey: targetCalendarKey || '',
      forceOverwrite: Boolean(forceOverwrite),
      event
    });
  }

  async pushMove(event, targetCalendarKey) {
    return this._postAction({
      action: 'move',
      calendarKey: event.calendarKey || 'primary',
      targetCalendarKey,
      event: { gcalId: event.gcalId || event.id }
    });
  }

  async pushDelete(event) {
    return this._postAction({
      action: 'delete',
      calendarKey: event.calendarKey || (event.scope === 'private' ? 'primary' : 'family'),
      event: { gcalId: event.gcalId || event.id }
    });
  }
}

/**
 * Synology DS923+ NAS 雙向對接 Provider（2027/01/11 Phase 2 Ready）
 * 標準契約端點：
 *   - GET  /api/lte/sync          增量同步（Authorization: Bearer + If-None-Match ETag）
 *   - POST /api/lte/upsert        異動寫入（含 409 CONFLICT）
 *   - POST /api/lte/rules/sync    learned_rules 雙向合併
 *   - GET  /api/lte/audit/pending 待確認（needsReview）清單讀取
 */
export class NasBidirectionalProvider extends CalendarSyncProvider {
  constructor(getNasConfigFn) {
    super();
    this.getNasConfig = getNasConfigFn;
  }

  _headers(extra = {}) {
    const cfg = this.getNasConfig() || {};
    const h = { Accept: 'application/json', ...extra };
    if (cfg.bearerToken) h.Authorization = `Bearer ${cfg.bearerToken}`;
    return h;
  }

  async pullDelta({ forceFull = false, timeoutMs = 8000 } = {}) {
    const cfg = this.getNasConfig() || {};
    const base = String(cfg.nasBridgeUrl || cfg.nasUrl || '').replace(/\/+$/, '');
    if (!base) return { ok: false, reason: 'NO_NAS_BRIDGE_URL', events: [], nextSyncTokens: {} };
    const prevEtag = !forceFull ? (localStorage.getItem(NAS_ETAG_KEY) || '') : '';
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}/api/lte/sync`, {
        method: 'GET',
        headers: this._headers(prevEtag ? { 'If-None-Match': prevEtag } : {}),
        signal: ac.signal,
        cache: 'no-cache'
      });
      if (res.status === 304) return { ok: true, notModified: true, events: [], nextSyncTokens: {} };
      if (!res.ok) return { ok: false, reason: `HTTP_${res.status}`, events: [], nextSyncTokens: {} };
      const nextEtag = res.headers.get('ETag') || '';
      if (nextEtag) localStorage.setItem(NAS_ETAG_KEY, nextEtag);
      const data = await res.json();
      return {
        ok: true,
        version: Number(data?.version || 4),
        generatedAt: data?.generatedAt || new Date().toISOString(),
        fullSyncReset: Boolean(data?.fullSyncReset),
        nextSyncTokens: data?.nextSyncTokens || {},
        events: Array.isArray(data?.events) ? data.events : []
      };
    } catch (err) {
      return { ok: false, reason: err?.name === 'AbortError' ? 'TIMEOUT' : 'NAS_OFFLINE', events: [], nextSyncTokens: {} };
    } finally {
      clearTimeout(timer);
    }
  }

  async pushUpsert(event, { targetCalendarKey = '', forceOverwrite = false } = {}) {
    const cfg = this.getNasConfig() || {};
    const base = String(cfg.nasBridgeUrl || cfg.nasUrl || '').replace(/\/+$/, '');
    if (!base) return { ok: false, status: 0, error: 'NO_NAS_BRIDGE_URL' };
    try {
      const res = await fetch(`${base}/api/lte/upsert`, {
        method: 'POST',
        headers: this._headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(stripBinaryPayload({ event, targetCalendarKey, forceOverwrite }))
      });
      return await res.json();
    } catch {
      return { ok: false, status: 0, error: 'NAS_OFFLINE' };
    }
  }

  async syncLearnedRules(localRules = []) {
    const cfg = this.getNasConfig() || {};
    const base = String(cfg.nasBridgeUrl || cfg.nasUrl || '').replace(/\/+$/, '');
    if (!base) return { ok: false, reason: 'NO_NAS_BRIDGE_URL', rules: localRules };
    try {
      const res = await fetch(`${base}/api/lte/rules/sync`, {
        method: 'POST',
        headers: this._headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ rules: stripBinaryPayload(localRules) })
      });
      if (!res.ok) return { ok: false, reason: `HTTP_${res.status}`, rules: localRules };
      return await res.json();
    } catch {
      return { ok: false, reason: 'NAS_OFFLINE', rules: localRules };
    }
  }

  async fetchPendingAudit() {
    const cfg = this.getNasConfig() || {};
    const base = String(cfg.nasBridgeUrl || cfg.nasUrl || '').replace(/\/+$/, '');
    if (!base) return { ok: false, items: [] };
    try {
      const res = await fetch(`${base}/api/lte/audit/pending`, {
        method: 'GET',
        headers: this._headers()
      });
      if (!res.ok) return { ok: false, items: [] };
      return await res.json();
    } catch {
      return { ok: false, items: [] };
    }
  }
}

/**
 * 3-Way Merge 欄位差異比對工具
 */
export function computeEventDiff(baseEv = {}, localEv = {}, remoteEv = {}) {
  const fields = [
    ['title', '標題'],
    ['date', '日期'],
    ['time', '時間'],
    ['allDay', '全天'],
    ['timeZone', '時區'],
    ['location', '地點'],
    ['note', '備註'],
    ['calendarKey', '日曆']
  ];
  return fields
    .map(([key, label]) => ({
      key,
      label,
      base: baseEv?.[key] ?? '',
      local: localEv?.[key] ?? '',
      remote: remoteEv?.[key] ?? ''
    }))
    .filter((f) => String(f.local) !== String(f.remote));
}

/**
 * 建立生產級雙向同步引擎（含 2s Outbox 合併、零 setInterval、visibilitychange >180s 節流）
 */
export function createBidirectionalSyncEngine({
  provider,
  onEventsMerged,
  onConflict,
  onStatusChange
}) {
  let debounceTimer = null;
  let syncing = false;
  let visAc = null;

  function scheduleOutboxFlush() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      flushOutbox().catch(() => {});
    }, OUTBOX_DEBOUNCE_MS);
  }

  async function enqueueUpsert(ev, { targetCalendarKey = '', forceOverwrite = false } = {}) {
    const cleanEv = stripBinaryPayload({
      ...ev,
      lteUid: ev.lteUid || ev.id || `lte-${Date.now()}`,
      syncState: 'pending'
    });
    const eventId = cleanEv.id || cleanEv.lteUid;
    // 同一事件於 2 秒內多次編輯自動合併覆寫為單一 upsert
    await putOutboxItem({
      eventId,
      op: 'upsert',
      targetCalendarKey,
      forceOverwrite,
      event: cleanEv
    });
    await putBaseEvent(cleanEv);
    await appendSyncLog({ dir: 'outbox', op: 'upsert', eventId, title: cleanEv.title || '' });
    if (!getSyncConfig().manualOnly && navigator.onLine !== false) {
      scheduleOutboxFlush();
    }
    return cleanEv;
  }

  async function enqueueDelete(ev) {
    const eventId = ev.id || ev.gcalId;
    const archive = await addDeletedArchive({
      eventId,
      gcalId: ev.gcalId || '',
      calendarKey: ev.calendarKey || (ev.scope === 'private' ? 'primary' : 'family'),
      snapshot: stripBinaryPayload(ev)
    });
    await deleteBaseEvent(eventId);
    if (ev.gcalId) {
      await putOutboxItem({
        eventId,
        op: 'delete',
        event: stripBinaryPayload({ id: eventId, gcalId: ev.gcalId, calendarKey: ev.calendarKey || 'primary', title: ev.title || '' })
      });
      await appendSyncLog({ dir: 'outbox', op: 'delete', eventId, title: ev.title || '' });
      if (!getSyncConfig().manualOnly && navigator.onLine !== false) {
        scheduleOutboxFlush();
      }
    }
    return archive;
  }

  async function restoreFromArchive(archiveId) {
    const list = await getDeletedArchive();
    const hit = list.find((x) => x.archiveId === archiveId);
    if (!hit || !hit.snapshot) return { ok: false, reason: 'NOT_FOUND' };
    const restored = {
      ...hit.snapshot,
      id: `lte-restored-${Date.now()}`,
      gcalId: '', // 重新建立於 Google 日曆
      etag: '',
      syncState: 'pending'
    };
    await removeDeletedArchive(archiveId);
    await enqueueUpsert(restored);
    await appendSyncLog({ dir: 'local', op: 'restore', eventId: restored.id, title: restored.title || '' });
    return { ok: true, event: restored };
  }

  async function flushOutbox() {
    if (syncing || navigator.onLine === false) return { ok: false, skipped: true };
    const cfg = getSyncConfig();
    if (!cfg.gasUrl) return { ok: false, skipped: true, reason: 'NO_GAS_URL' };

    const items = await getOutboxItems();
    if (!items.length) return { ok: true, pushed: 0 };

    syncing = true;
    onStatusChange?.('syncing', `推送 ${items.length} 筆異動…`);
    let pushed = 0;
    let conflicts = 0;

    try {
      for (const item of items) {
        let res;
        if (item.op === 'delete') {
          res = await provider.pushDelete(item.event);
        } else {
          res = await provider.pushUpsert(item.event, {
            targetCalendarKey: item.targetCalendarKey || '',
            forceOverwrite: Boolean(item.forceOverwrite)
          });
        }

        if (res && res.ok) {
          await removeOutboxItem(item.eventId);
          if (res.event) {
            await putBaseEvent({ ...res.event, id: res.event.id || item.eventId, syncState: 'synced' });
          }
          pushed += 1;
          await appendSyncLog({ dir: 'push', op: item.op, ok: true, eventId: item.eventId, title: item.event?.title || '' });
        } else if (res && res.status === 409 && res.remoteEvent) {
          conflicts += 1;
          await appendSyncLog({ dir: 'push', op: 'conflict_409', ok: false, eventId: item.eventId, title: item.event?.title || '' });
          onConflict?.({
            outboxItem: item,
            localEvent: item.event,
            remoteEvent: res.remoteEvent
          });
        } else {
          await appendSyncLog({ dir: 'push', op: item.op, ok: false, error: res?.error || 'PUSH_FAILED', eventId: item.eventId });
        }
      }
      if (pushed > 0) {
        const merged = await getAllBaseEvents();
        onEventsMerged?.(merged);
      }
      return { ok: conflicts === 0, pushed, conflicts };
    } finally {
      syncing = false;
    }
  }

  async function pullDelta({ readonly = false, force = false, forceFull = false } = {}) {
    if (syncing || navigator.onLine === false) return { ok: false, skipped: true };
    const cfg = getSyncConfig();
    if (!cfg.gasUrl) return { ok: false, reason: 'NO_GAS_URL' };
    if (!force && cfg.manualOnly) return { ok: false, skipped: true, reason: 'MANUAL_ONLY' };

    const lastTs = Number(localStorage.getItem(LAST_SYNC_TS_KEY) || 0);
    if (!force && lastTs && (Date.now() - lastTs < VISIBILITY_THROTTLE_MS)) {
      return { ok: true, throttled: true };
    }

    syncing = true;
    onStatusChange?.('syncing', '增量同步中…');
    try {
      const res = await provider.pullDelta({ readonly, forceFull });
      if (!res.ok) {
        await appendSyncLog({ dir: 'pull', ok: false, error: res.reason || 'PULL_FAILED' });
        return res;
      }

      const activeRemote = (res.events || []).filter((e) => e.status !== 'cancelled');
      const allCalendarsErrored = Array.isArray(res.calendars)
        && res.calendars.length > 0
        && res.calendars.every((c) => Boolean(c.error));

      if (res.fullSyncReset) {
        if (!allCalendarsErrored || activeRemote.length > 0) {
          await replaceAllBaseEvents(activeRemote);
        }
      } else {
        for (const ev of (res.events || [])) {
          if (ev.status === 'cancelled') {
            await deleteBaseEvent(ev.id);
          } else {
            await putBaseEvent({ ...ev, syncState: 'synced' });
          }
        }
      }

      if (res.nextSyncTokens && Object.keys(res.nextSyncTokens).length) {
        saveSyncTokens({ ...loadSyncTokens(), ...res.nextSyncTokens });
      }
      localStorage.setItem(LAST_SYNC_TS_KEY, String(Date.now()));
      let merged = await getAllBaseEvents();
      if (merged.length === 0 && activeRemote.length > 0) {
        merged = activeRemote;
      }
      await appendSyncLog({
        dir: 'pull',
        ok: true,
        incremental: !res.fullSyncReset,
        deltaCount: (res.events || []).length,
        totalBase: merged.length
      });
      onEventsMerged?.(merged, res);
      return { ...res, mergedEvents: merged };
    } finally {
      syncing = false;
    }
  }

  async function syncNow({ readonly = false, force = true, forceFull = false } = {}) {
    if (!readonly) {
      await flushOutbox();
    }
    return pullDelta({ readonly, force, forceFull });
  }

  function startLifecycleHooks({ getReadOnly }) {
    stopLifecycleHooks();
    visAc = new AbortController();
    const { signal } = visAc;
    // 嚴禁 setInterval；僅於頁面切回前景且距離上次同步 > 180 秒時觸發
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (getSyncConfig().manualOnly) return;
      const lastTs = Number(localStorage.getItem(LAST_SYNC_TS_KEY) || 0);
      if (Date.now() - lastTs >= VISIBILITY_THROTTLE_MS) {
        syncNow({ readonly: Boolean(getReadOnly?.()), force: false }).catch(() => {});
      }
    }, { signal });
  }

  function stopLifecycleHooks() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (visAc) {
      visAc.abort();
      visAc = null;
    }
  }

  return {
    enqueueUpsert,
    enqueueDelete,
    restoreFromArchive,
    flushOutbox,
    pullDelta,
    syncNow,
    startLifecycleHooks,
    stopLifecycleHooks
  };
}
