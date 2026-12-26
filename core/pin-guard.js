/**
 * core/pin-guard.js
 * 家庭修訂密碼保護（PIN Lock）
 * - 起始密碼為 0000，初次使用或尚未更改時跳出警示提醒設定新密碼
 * - 本機驗證通過後記住信任狀態（避免一般使用頻繁詢問，比照滑雪 APP 體驗）
 * - 支援 pinVersion 跨裝置同步：任一裝置改密碼後，已驗證之信任裝置自動同步新雜湊，免每台重輸；新裝置首次連線需輸入密碼
 * - 支援 ?mode=readonly 唯讀分享模式（隱藏私人與敏感資料）
 */

const PIN_HASH_KEY = 'life_edit_pin_hash_v1';
const PIN_VERSION_KEY = 'life_edit_pin_version_v1';
const PIN_IS_DEFAULT_KEY = 'life_edit_pin_is_default_v1';
const PIN_TRUSTED_KEY = 'life_edit_pin_trusted_v1';
const PIN_VALUE_CACHE_KEY = 'life_edit_pin_value_v1';
const LEGACY_SKI_PIN_KEY = 'trip_edit_pin';
const DEFAULT_PIN = '0000';

export async function sha256Hex(text) {
  const input = String(text || '').trim();
  if (window.crypto?.subtle) {
    const data = new TextEncoder().encode(`life-travel-pin::${input}`);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

export function isReadOnlyMode() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'readonly' || params.get('readonly') === '1';
  } catch {
    return false;
  }
}

export function getReadOnlyShareUrl() {
  const u = new URL(window.location.href);
  u.searchParams.set('mode', 'readonly');
  u.hash = '';
  return u.toString();
}

export async function ensurePinInitialized() {
  if (!localStorage.getItem(PIN_HASH_KEY)) {
    const defaultHash = await sha256Hex(DEFAULT_PIN);
    localStorage.setItem(PIN_HASH_KEY, defaultHash);
    localStorage.setItem(PIN_IS_DEFAULT_KEY, '1');
    if (!localStorage.getItem(PIN_VERSION_KEY)) {
      localStorage.setItem(PIN_VERSION_KEY, '1');
    }
  }
}

export function isUsingDefaultPin() {
  return localStorage.getItem(PIN_IS_DEFAULT_KEY) !== '0';
}

export function isPinConfigured() {
  return Boolean(localStorage.getItem(PIN_HASH_KEY));
}

export function isPinUnlocked() {
  if (isReadOnlyMode()) return false;
  return localStorage.getItem(PIN_TRUSTED_KEY) === '1';
}

export function getCachedPin() {
  return localStorage.getItem(PIN_VALUE_CACHE_KEY) || localStorage.getItem(LEGACY_SKI_PIN_KEY) || '';
}

export function getPinSyncState() {
  return {
    pinHash: localStorage.getItem(PIN_HASH_KEY) || '',
    pinVersion: Number(localStorage.getItem(PIN_VERSION_KEY) || 1),
    isDefault: isUsingDefaultPin()
  };
}

/**
 * 跨裝置同步密碼狀態：
 * 若遠端 pinVersion 較新，已驗證過的信任裝置自動靜默更新本機 pinHash，
 * 不要求使用者在每台已登入裝置重新輸入新密碼。
 */
export function syncPinFromRemote(remoteState) {
  if (!remoteState || !remoteState.pinHash) return false;
  const localVer = Number(localStorage.getItem(PIN_VERSION_KEY) || 1);
  const remoteVer = Number(remoteState.pinVersion || 1);
  if (remoteVer > localVer) {
    localStorage.setItem(PIN_HASH_KEY, remoteState.pinHash);
    localStorage.setItem(PIN_VERSION_KEY, String(remoteVer));
    localStorage.setItem(PIN_IS_DEFAULT_KEY, remoteState.isDefault ? '1' : '0');
    return true;
  }
  return false;
}

export function lockPinSession() {
  localStorage.removeItem(PIN_TRUSTED_KEY);
}

export async function resetPinToDefault() {
  const defaultHash = await sha256Hex(DEFAULT_PIN);
  const nextVer = Number(localStorage.getItem(PIN_VERSION_KEY) || 1) + 1;
  localStorage.setItem(PIN_HASH_KEY, defaultHash);
  localStorage.setItem(PIN_VERSION_KEY, String(nextVer));
  localStorage.setItem(PIN_IS_DEFAULT_KEY, '1');
  localStorage.removeItem(PIN_TRUSTED_KEY);
  localStorage.removeItem(PIN_VALUE_CACHE_KEY);
}

export function handleRemotePinError(errCode) {
  if (errCode === 'PIN_INVALID') {
    localStorage.removeItem(PIN_TRUSTED_KEY);
    localStorage.removeItem(PIN_VALUE_CACHE_KEY);
    localStorage.removeItem(LEGACY_SKI_PIN_KEY);
    return true;
  }
  return false;
}

export async function setupOrChangePin() {
  await ensurePinInitialized();
  if (!isUsingDefaultPin() && !isPinUnlocked()) {
    const current = window.prompt('🔑 請先輸入目前的家庭修訂 PIN 碼（若尚未設定請輸入起始密碼 0000）：');
    if (current === null) return { ok: false, cancelled: true };
    const curHash = await sha256Hex(current);
    if (curHash !== localStorage.getItem(PIN_HASH_KEY)) {
      window.alert('❌ 目前 PIN 碼不正確。');
      return { ok: false, invalid: true };
    }
  }
  const next = window.prompt('🔒 請設定新的家庭修訂 PIN 碼（建議 4 碼以上，可與滑雪 APP Apps Script PIN 相同）：');
  if (next === null) return { ok: false, cancelled: true };
  const trimmed = next.trim();
  if (trimmed.length < 4) {
    window.alert('⚠️ PIN 碼長度至少需要 4 個字元。');
    return { ok: false, invalid: true };
  }
  if (trimmed === DEFAULT_PIN) {
    window.alert('⚠️ 請勿繼續使用起始密碼 0000，請設定個人密碼。');
    return { ok: false, invalid: true };
  }
  const confirmPin = window.prompt('🔒 請再次輸入新 PIN 碼以確認：');
  if (confirmPin === null) return { ok: false, cancelled: true };
  if (confirmPin.trim() !== trimmed) {
    window.alert('❌ 兩次輸入的 PIN 碼不一致，未變更。');
    return { ok: false, invalid: true };
  }
  const hash = await sha256Hex(trimmed);
  const nextVer = Number(localStorage.getItem(PIN_VERSION_KEY) || 1) + 1;
  localStorage.setItem(PIN_HASH_KEY, hash);
  localStorage.setItem(PIN_VERSION_KEY, String(nextVer));
  localStorage.setItem(PIN_IS_DEFAULT_KEY, '0');
  localStorage.setItem(PIN_TRUSTED_KEY, '1');
  localStorage.setItem(PIN_VALUE_CACHE_KEY, trimmed);
  return { ok: true, pin: trimmed, pinVersion: nextVer };
}

/**
 * 執行受保護異動前呼叫。
 * @param {string} actionLabel 例如「儲存設定」「解除隱藏行程」「匯入折價券」
 * @returns {Promise<{ ok: boolean, pin?: string, cancelled?: boolean }>}
 */
export async function requirePin(actionLabel = '執行修訂') {
  if (isReadOnlyMode()) {
    window.alert('👁️ 目前為唯讀分享模式，不允許修改資料。');
    return { ok: false, readOnly: true };
  }
  await ensurePinInitialized();

  if (isPinUnlocked()) {
    return { ok: true, pin: getCachedPin() };
  }

  const hintDefault = isUsingDefaultPin() ? '（目前起始密碼為 0000，建議驗證後立即更改）' : '（本機驗證一次後將自動記住）';
  const entered = window.prompt(`🔒 請輸入家庭修訂 PIN 碼以「${actionLabel}」${hintDefault}：`);
  if (entered === null) return { ok: false, cancelled: true };
  const trimmed = entered.trim();
  const hash = await sha256Hex(trimmed);
  if (hash !== localStorage.getItem(PIN_HASH_KEY)) {
    window.alert('❌ PIN 碼不正確，已阻擋此次修改。');
    return { ok: false, invalid: true };
  }
  localStorage.setItem(PIN_TRUSTED_KEY, '1');
  localStorage.setItem(PIN_VALUE_CACHE_KEY, trimmed);
  return { ok: true, pin: trimmed };
}
