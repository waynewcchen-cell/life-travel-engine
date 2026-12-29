const DB_NAME = 'life-travel-engine-db';
const DB_VERSION = 4;
const DELETED_ARCHIVE_MAX = 30;
const DELETED_ARCHIVE_TTL_MS = 30 * 86400000;
const SYNC_LOGS_MAX = 50;

/**
 * 嚴禁將 Base64 圖片或二進位 Blob 存入輕量狀態樹（State Footprint < 1MB）
 */
export function stripBinaryPayload(value) {
  if (value === null || value === undefined) return value;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return '';
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return '';
  if (typeof value === 'string') {
    if (/^data:(?:image\/[^;]+|audio\/[^;]+|video\/[^;]+|application\/octet-stream);base64,/i.test(value)) {
      return '';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(stripBinaryPayload);
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = stripBinaryPayload(v);
    }
    return out;
  }
  return value;
}

export const DEFAULT_MODULE_CONFIG = {
  daily: {
    mounted: true,
    micro: { reminders: true, weather: true, keywords: true, timeline: true, passes: true, routeMap: true }
  },
  explore: {
    mounted: true,
    micro: { keywords: true, leafletMap: true, folders: true }
  },
  coupons: {
    mounted: true,
    micro: { autoRegion: true, couponList: true }
  },
  toolkit: {
    mounted: true,
    micro: { packing: true, finance: true, shopping: true, cards: true }
  }
};

export const DEFAULT_SETTINGS = {
  id: 'app-settings',
  user: 'Wayne',
  rollingDays: 30,
  nasUrl: 'http://100.67.210.65:8765',
  skyMode: 'auto',
  modules: DEFAULT_MODULE_CONFIG
};

export const DEFAULT_CACHE_DATA = {
  id: 'dashboard-cache',
  rollingTrips: [
    {
      id: 'demo-1',
      date: '2026-12-28',
      time: '09:30',
      title: '跨年行前裝備檢查',
      location: 'Taipei',
      category: '準備',
      scope: 'shared',
      note: '確認護照、雪鏡、行動電源與離線票券',
      packing: ['護照', '行動電源', '雪鏡']
    },
    {
      id: 'demo-2',
      date: '2027-01-03',
      time: '14:00',
      title: '週末山林露營',
      location: 'Yilan',
      category: '戶外',
      scope: 'private',
      note: '出發前確認山區天氣與營地座標',
      packing: ['防風外套', '頭燈']
    }
  ],
  holidayPacks: [
    {
      id: 'L3-CNY',
      date: '2027-01-28',
      time: '08:00',
      title: '2027 新年假期 L3 卡包',
      location: 'Tokyo / Karuizawa',
      items: 12,
      status: 'Ready',
      scope: 'shared',
      note: '含 JR Pass、新幹線票券、雪場預約與家庭筆記',
      qrUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=L3-CNY-2027',
      cacheTier: 'onDemand'
    }
  ],
  familyNotes: ['家庭共用規範：所有電子票券出發前 48 小時完成離線快取'],
  trash: [],
  latestSync: {
    status: 'cached',
    checkedAt: null,
    pingOk: false,
    latest: null
  }
};

let _dbPromise = null;

function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        _dbPromise = null;
        reject(new Error('IndexedDB open timeout'));
      }
    }, 2500);
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cache')) {
          db.createObjectStore('cache', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pendingOps')) {
          db.createObjectStore('pendingOps', { keyPath: 'opId', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('events_base')) {
          db.createObjectStore('events_base', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sync_outbox')) {
          db.createObjectStore('sync_outbox', { keyPath: 'eventId' });
        }
        if (!db.objectStoreNames.contains('deleted_archive')) {
          db.createObjectStore('deleted_archive', { keyPath: 'archiveId' });
        }
        if (!db.objectStoreNames.contains('sync_logs')) {
          db.createObjectStore('sync_logs', { keyPath: 'logId', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('learned_rules')) {
          db.createObjectStore('learned_rules', { keyPath: 'ruleId' });
        }
      };
      req.onblocked = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          _dbPromise = null;
          reject(new Error('IndexedDB open blocked'));
        }
      };
      req.onsuccess = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          const db = req.result;
          db.onversionchange = () => { db.close(); _dbPromise = null; };
          resolve(db);
        } else {
          req.result.close();
        }
      };
      req.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          _dbPromise = null;
          reject(req.error || new Error('IndexedDB open error'));
        }
      };
    } catch (e) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        _dbPromise = null;
        reject(e);
      }
    }
  });
  return _dbPromise;
}

async function getRecord(storeName, key) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[db] getRecord fallback:', storeName, key, err?.message || err);
    return null;
  }
}

async function putRecord(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function mergeModules(savedModules = {}) {
  const merged = {};
  for (const [tabKey, def] of Object.entries(DEFAULT_MODULE_CONFIG)) {
    const s = savedModules[tabKey] || {};
    merged[tabKey] = {
      mounted: typeof s.mounted === 'boolean' ? s.mounted : def.mounted,
      micro: { ...def.micro, ...(s.micro || {}) }
    };
  }
  return merged;
}

export async function loadSettings(userId = null) {
  const base = await getRecord('settings', DEFAULT_SETTINGS.id);
  const activeUser = userId || base?.user || DEFAULT_SETTINGS.user;
  const userSaved = await getRecord('settings', `app-settings-${activeUser}`);
  const source = userSaved || base;

  return source
    ? {
        ...DEFAULT_SETTINGS,
        ...source,
        user: activeUser,
        modules: mergeModules(source.modules)
      }
    : { ...DEFAULT_SETTINGS, user: activeUser, modules: mergeModules() };
}

export async function saveSettings(settings) {
  const clean = {
    ...settings,
    modules: mergeModules(settings.modules)
  };
  await putRecord('settings', { ...clean, id: DEFAULT_SETTINGS.id });
  await putRecord('settings', { ...clean, id: `app-settings-${clean.user}` });
}

export async function loadDashboardCache() {
  const saved = await getRecord('cache', DEFAULT_CACHE_DATA.id);
  return saved
    ? { ...DEFAULT_CACHE_DATA, ...saved, trash: saved.trash || [] }
    : { ...DEFAULT_CACHE_DATA };
}

export async function saveDashboardCache(data) {
  return putRecord('cache', { ...data, id: DEFAULT_CACHE_DATA.id });
}

export async function enqueuePendingOp(op) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingOps', 'readwrite');
    const req = tx.objectStore('pendingOps').add({
      ...op,
      createdAt: new Date().toISOString()
    });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listPendingOps() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pendingOps', 'readonly');
    const req = tx.objectStore('pendingOps').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/* ==================== v33.0 Bidirectional Sync Lightweight Stores ==================== */

async function getAllStore(storeName) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[db] getAll fallback:', storeName, err?.message || err);
    return [];
  }
}

async function deleteStoreKey(storeName, key) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[db] delete fallback:', storeName, key, err?.message || err);
    return false;
  }
}

async function clearStore(storeName) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return false;
  }
}

export async function getAllBaseEvents() {
  return getAllStore('events_base');
}

export async function putBaseEvent(ev) {
  if (!ev || !ev.id) return false;
  try {
    await putRecord('events_base', stripBinaryPayload(ev));
    return true;
  } catch {
    return false;
  }
}

export async function deleteBaseEvent(id) {
  return deleteStoreKey('events_base', id);
}

export async function replaceAllBaseEvents(events = []) {
  await clearStore('events_base');
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('events_base', 'readwrite');
      const store = tx.objectStore('events_base');
      for (const ev of events) {
        if (ev && ev.id) store.put(stripBinaryPayload(ev));
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[db] replaceAllBaseEvents fallback:', err?.message || err);
  }
}

export async function getOutboxItems() {
  return getAllStore('sync_outbox');
}

export async function putOutboxItem(item) {
  if (!item || !item.eventId) return false;
  try {
    await putRecord('sync_outbox', stripBinaryPayload({
      ...item,
      updatedAt: new Date().toISOString()
    }));
    return true;
  } catch {
    return false;
  }
}

export async function removeOutboxItem(eventId) {
  return deleteStoreKey('sync_outbox', eventId);
}

export async function getDeletedArchive() {
  const rows = await getAllStore('deleted_archive');
  return rows.sort((a, b) => (b.deletedAtMs || 0) - (a.deletedAtMs || 0));
}

export async function addDeletedArchive(entry) {
  const now = Date.now();
  const record = stripBinaryPayload({
    archiveId: entry.archiveId || `del-${now}-${Math.random().toString(36).slice(2, 6)}`,
    deletedAt: new Date(now).toISOString(),
    deletedAtMs: now,
    ...entry
  });
  try {
    await putRecord('deleted_archive', record);
    await pruneDeletedArchive();
  } catch (err) {
    console.warn('[db] addDeletedArchive fallback:', err?.message || err);
  }
  return record;
}

export async function removeDeletedArchive(archiveId) {
  return deleteStoreKey('deleted_archive', archiveId);
}

export async function pruneDeletedArchive() {
  const rows = await getDeletedArchive();
  const cutoff = Date.now() - DELETED_ARCHIVE_TTL_MS;
  const toDelete = [];
  rows.forEach((row, idx) => {
    if (idx >= DELETED_ARCHIVE_MAX || (row.deletedAtMs && row.deletedAtMs < cutoff)) {
      toDelete.push(row.archiveId);
    }
  });
  for (const id of toDelete) {
    await deleteStoreKey('deleted_archive', id);
  }
}

export async function appendSyncLog(entry) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_logs', 'readwrite');
      tx.objectStore('sync_logs').add(stripBinaryPayload({
        ts: new Date().toISOString(),
        ...entry
      }));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
    const logs = await getAllStore('sync_logs');
    if (logs.length > SYNC_LOGS_MAX) {
      logs.sort((a, b) => (a.logId || 0) - (b.logId || 0));
      const excess = logs.slice(0, logs.length - SYNC_LOGS_MAX);
      for (const old of excess) {
        await deleteStoreKey('sync_logs', old.logId);
      }
    }
  } catch (err) {
    console.warn('[db] appendSyncLog fallback:', err?.message || err);
  }
}

export async function getSyncLogs() {
  const rows = await getAllStore('sync_logs');
  return rows.sort((a, b) => (b.logId || 0) - (a.logId || 0));
}

/* ==================== v33.4 Learned Rules Store (P0 Learning Loop) ==================== */

export async function getLearnedRules({ includeSuperseded = false } = {}) {
  const rows = await getAllStore('learned_rules');
  const filtered = includeSuperseded ? rows : rows.filter((r) => !r.supersededBy);
  return filtered.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export async function upsertLearnedRule({ fingerprint, recurringEventId = '', category = '', mediaKey = '', label = '', sourceEventId = '' }) {
  if (!fingerprint && !recurringEventId) return null;
  const now = new Date().toISOString();
  const existing = await getLearnedRules({ includeSuperseded: false });
  const prev = existing.find((r) =>
    (recurringEventId && r.recurringEventId && r.recurringEventId === recurringEventId)
    || (fingerprint && r.fingerprint === fingerprint)
  );
  const nextRev = prev ? (Number(prev.revision || 1) + 1) : 1;
  const ruleId = `lr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nextRule = stripBinaryPayload({
    ruleId,
    fingerprint: String(fingerprint || ''),
    recurringEventId: String(recurringEventId || ''),
    category: String(category || ''),
    mediaKey: String(mediaKey || ''),
    label: String(label || ''),
    sourceEventId: String(sourceEventId || ''),
    revision: nextRev,
    updatedAt: now,
    supersededBy: ''
  });
  try {
    if (prev) {
      await putRecord('learned_rules', stripBinaryPayload({ ...prev, supersededBy: ruleId, updatedAt: now }));
    }
    await putRecord('learned_rules', nextRule);
    return nextRule;
  } catch (err) {
    console.warn('[db] upsertLearnedRule fallback:', err?.message || err);
    return nextRule;
  }
}
