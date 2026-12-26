/**
 * core/pin-guard.js
 * 家庭修訂密碼保護（PIN Lock）
 * - 一般檢視與展開卡片免密碼
 * - 異動、解除隱藏、新增/刪除/匯入資料、設定變更需驗證 PIN
 * - 本機僅存 SHA-256 雜湊（絕不在程式碼寫死明碼），並相容滑雪 APP 的 Apps Script { ...payload, pin } 機制
 */

const PIN_HASH_KEY = 'life_edit_pin_hash_v1';
const PIN_CACHE_KEY = 'life_edit_pin_session_v1';
const LEGACY_SKI_PIN_KEY = 'trip_edit_pin';

async function sha256Hex(text) {
  const input = String(text || '').trim();
  if (window.crypto?.subtle) {
    const data = new TextEncoder().encode(`life-travel-pin::${input}`);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-HTTPS local preview (e.g. file://)
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

export function isPinConfigured() {
  return Boolean(localStorage.getItem(PIN_HASH_KEY));
}

export function isPinUnlocked() {
  return Boolean(sessionStorage.getItem(PIN_CACHE_KEY));
}

export function getCachedPin() {
  return sessionStorage.getItem(PIN_CACHE_KEY) || localStorage.getItem(LEGACY_SKI_PIN_KEY) || '';
}

export function lockPinSession() {
  sessionStorage.removeItem(PIN_CACHE_KEY);
}

export function resetPinConfig() {
  localStorage.removeItem(PIN_HASH_KEY);
  sessionStorage.removeItem(PIN_CACHE_KEY);
}

export function handleRemotePinError(errCode) {
  if (errCode === 'PIN_INVALID') {
    sessionStorage.removeItem(PIN_CACHE_KEY);
    localStorage.removeItem(LEGACY_SKI_PIN_KEY);
    return true;
  }
  return false;
}

export async function setupOrChangePin() {
  if (isPinConfigured()) {
    const current = window.prompt('🔑 請先輸入目前的家庭修訂 PIN 碼：');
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
  const confirmPin = window.prompt('🔒 請再次輸入新 PIN 碼以確認：');
  if (confirmPin === null) return { ok: false, cancelled: true };
  if (confirmPin.trim() !== trimmed) {
    window.alert('❌ 兩次輸入的 PIN 碼不一致，未變更。');
    return { ok: false, invalid: true };
  }
  const hash = await sha256Hex(trimmed);
  localStorage.setItem(PIN_HASH_KEY, hash);
  sessionStorage.setItem(PIN_CACHE_KEY, trimmed);
  return { ok: true, pin: trimmed };
}

/**
 * 執行受保護異動前呼叫。
 * @param {string} actionLabel 例如「儲存設定」「解除隱藏行程」「匯入折價券」
 * @returns {Promise<{ ok: boolean, pin?: string, cancelled?: boolean }>}
 */
export async function requirePin(actionLabel = '執行修訂') {
  if (isPinUnlocked()) {
    return { ok: true, pin: getCachedPin() };
  }

  // 首次尚未設定 PIN 時，引導一次設定（可直接使用原本滑雪 APP 的 PIN）
  if (!isPinConfigured()) {
    const preset = localStorage.getItem(LEGACY_SKI_PIN_KEY);
    const input = window.prompt(
      `🔒 首次進行「${actionLabel}」，請設定家庭修訂 PIN 碼（建議 4 碼以上，可直接沿用滑雪 APP 的 Apps Script PIN）：`,
      preset || ''
    );
    if (input === null) return { ok: false, cancelled: true };
    const trimmed = input.trim();
    if (trimmed.length < 4) {
      window.alert('⚠️ PIN 碼至少需要 4 個字元，已取消此次操作。');
      return { ok: false };
    }
    const hash = await sha256Hex(trimmed);
    localStorage.setItem(PIN_HASH_KEY, hash);
    sessionStorage.setItem(PIN_CACHE_KEY, trimmed);
    return { ok: true, pin: trimmed, newlySet: true };
  }

  const entered = window.prompt(`🔒 請輸入家庭修訂 PIN 碼以「${actionLabel}」（本次工作階段解鎖後免重複輸入）：`);
  if (entered === null) return { ok: false, cancelled: true };
  const trimmed = entered.trim();
  const hash = await sha256Hex(trimmed);
  if (hash !== localStorage.getItem(PIN_HASH_KEY)) {
    window.alert('❌ PIN 碼不正確，已阻擋此次修改。');
    return { ok: false, invalid: true };
  }
  sessionStorage.setItem(PIN_CACHE_KEY, trimmed);
  return { ok: true, pin: trimmed };
}
