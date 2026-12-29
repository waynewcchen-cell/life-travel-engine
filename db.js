const DB_NAME = 'life-travel-engine-db';
const DB_VERSION = 2;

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
