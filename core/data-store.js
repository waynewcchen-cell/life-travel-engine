/**
 * core/data-store.js
 * Offline-First 資料層（對應 C:\Users\wayne\SynologyDrive\Travel\_engine-data\）
 * - 本機 IndexedDB / localStorage 優先，旅途零網路 100% 可用
 * - 支援一鍵匯出 / 匯入完整 JSON 快照
 * - 支援可選開啟的 NAS 測試版寫入通道（POST { ...payload, pin }，失敗自動靜默保留本機）
 */
import { getCachedPin, getPinSyncState, syncPinFromRemote, handleRemotePinError } from './pin-guard.js';

const KEYS = {
  coupons: 'life_data_coupons_v1',
  packing: 'life_data_packing_v1',
  expenses: 'life_data_expenses_v1',
  shopping: 'life_data_shopping_v1',
  cards: 'life_data_cards_v1',
  exploreCustom: 'life_data_explore_custom_v1',
  hiddenIds: 'life_hidden_event_ids_v1',
  eventOverrides: 'life_event_overrides_v1',
  customCats: 'life_custom_ev_cats_v1',
  customEvents: 'life_custom_events_v25',
  nasWriteTest: 'life_nas_write_test_enabled'
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

export function getStoredList(name, fallback = []) {
  const key = KEYS[name];
  return key ? readJson(key, fallback) : fallback;
}

export function setStoredList(name, val) {
  const key = KEYS[name];
  if (key) writeJson(key, val);
}

export function isNasTestWriteEnabled() {
  return localStorage.getItem(KEYS.nasWriteTest) === '1';
}

export function setNasTestWriteEnabled(enabled) {
  localStorage.setItem(KEYS.nasWriteTest, enabled ? '1' : '0');
}

export function exportAllEngineData() {
  return {
    schema: 'life-travel-engine-snapshot-v1',
    exportedAt: new Date().toISOString(),
    pinSync: getPinSyncState(),
    hiddenIds: getStoredList('hiddenIds', []),
    coupons: getStoredList('coupons', []),
    packing: getStoredList('packing', null),
    expenses: getStoredList('expenses', []),
    shopping: getStoredList('shopping', []),
    cards: getStoredList('cards', []),
    exploreCustom: getStoredList('exploreCustom', []),
    eventOverrides: getStoredList('eventOverrides', {}),
    customCats: getStoredList('customCats', []),
    customEvents: getStoredList('customEvents', [])
  };
}

export function importAllEngineData(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') throw new Error('無效的快照格式');
  if (snapshot.pinSync) syncPinFromRemote(snapshot.pinSync);
  if (Array.isArray(snapshot.hiddenIds)) setStoredList('hiddenIds', snapshot.hiddenIds);
  if (Array.isArray(snapshot.coupons)) setStoredList('coupons', snapshot.coupons);
  if (snapshot.packing && typeof snapshot.packing === 'object') setStoredList('packing', snapshot.packing);
  if (Array.isArray(snapshot.expenses)) setStoredList('expenses', snapshot.expenses);
  if (Array.isArray(snapshot.shopping)) setStoredList('shopping', snapshot.shopping);
  if (Array.isArray(snapshot.cards)) setStoredList('cards', snapshot.cards);
  if (Array.isArray(snapshot.exploreCustom)) setStoredList('exploreCustom', snapshot.exploreCustom);
  if (snapshot.eventOverrides && typeof snapshot.eventOverrides === 'object') setStoredList('eventOverrides', snapshot.eventOverrides);
  if (Array.isArray(snapshot.customCats)) setStoredList('customCats', snapshot.customCats);
  if (Array.isArray(snapshot.customEvents)) setStoredList('customEvents', snapshot.customEvents);
}

export async function pushSnapshotToNasTest(nasUrl, userId = 'wayne') {
  if (!isNasTestWriteEnabled()) return { skipped: true };
  const baseUrl = (nasUrl || 'http://100.67.210.65:8765').replace(/\/+$/, '');
  const pin = getCachedPin();
  const payload = { userId, pin, snapshot: exportAllEngineData() };
  try {
    const res = await fetch(`${baseUrl}/api/engine-snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (data?.error === 'PIN_INVALID') {
      handleRemotePinError('PIN_INVALID');
      return { ok: false, error: 'PIN_INVALID' };
    }
    return { ok: res.ok, data };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'NAS unreachable' };
  }
}
