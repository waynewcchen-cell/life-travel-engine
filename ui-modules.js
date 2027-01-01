import { isMicroVisible, MODULE_PRESETS, detectActivePresetId } from './module-registry.js';
import { isReadOnlyMode, requirePin } from './core/pin-guard.js';
import { getStoredList, setStoredList } from './core/data-store.js';
import {
  adaptDailyEvents,
  adaptTripPacks,
  adaptReminders,
  adaptExploreSpots,
  extractPackingItems,
  getZeroAiBackdrop,
  sanitizeLocation,
  splitNoteAndMeta,
  isCourierOrLogisticsEvent,
  isAirportTransferEvent
} from './adapter.js';
import {
  loadPackRegistry,
  getEnabledPackIds,
  getMicroModules
} from './pack-engine.js';
import {
  ensureLeaflet,
  addBaseTileLayer,
  resolveLocationCoords
} from './core/leaflet-map.js';
import { initOutsideClickCollapse } from './core/ui-interactions.js';
import { SAS_CALENDARS, isAfterSchoolActivityHint, getSasDayInfo } from './data/sas-school-calendars.js';
import {
  normalizeCanonicalType,
  getCategoryLabel,
  resolveMediaMatch,
  resolveCalendarScope
} from './core/media-resolver.js';

export const BRAND_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"/></svg>`;

export const ICONS = {
  calendar: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
  ticket: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/></svg>`,
  compass: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  toolbox: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
  diag: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const VISUAL_POOLS = {
  airline: ['✈️ 長榮藍天', '🛫 航廈登機門', '☁️ 高空雲海'],
  transfer: ['🚐 機場接送專車', '🛣️ 高速公路夜景', '🧳 行李專車'],
  ski: ['⛷️ 粉雪林道', '🏔️ 斑尾雪場纜車', '❄️ 夜間壓雪車'],
  hotel: ['🏨 溫泉旅館大廳', '🛏️ 現代商旅套房', '🏮 和室榻榻米'],
  daily: ['📅 家庭行事曆', '🏠 居家備忘', '☕ 週末日常'],
  family: ['👨‍👩‍👧‍👦 家庭出遊', '🏡 親子時光', '🎒 假期準備'],
  visit: ['🚄 拜訪親友', '🎁 伴手禮清單', '🗺️ 城市探索'],
  business: ['💼 商務差旅', '🚄 高鐵商務車廂', '📍 會議行程']
};

function getCardVisualIndex(id) {
  try {
    const map = JSON.parse(localStorage.getItem('life_card_visuals') || '{}');
    return Number(map[id] || 0);
  } catch { return 0; }
}

function cycleCardVisual(id) {
  try {
    const map = JSON.parse(localStorage.getItem('life_card_visuals') || '{}');
    map[id] = ((Number(map[id] || 0)) + 1) % 3;
    localStorage.setItem('life_card_visuals', JSON.stringify(map));
    return map[id];
  } catch { return 0; }
}

function pickCardVisual(item) {
  const text = `${item.title || ''} ${item.location || ''} ${item.note || ''}`.toLowerCase();
  let poolKey = 'family';
  if (/br\d+|eva|長榮|機場|tpe|nrt|kul|航班|flight/.test(text)) poolKey = /接送|送機|接機|transfer/.test(text) ? 'transfer' : 'airline';
  else if (/雪|ski|madarao|斑尾|纜車/.test(text)) poolKey = 'ski';
  else if (/飯店|hotel|旅館|check-in|入住/.test(text)) poolKey = 'hotel';
  else if (item.category === 'ski' || item.type === 'ski') poolKey = 'ski';
  else if (item.category === 'daily' || item.type === 'daily') poolKey = 'daily';
  else if (item.scene === 'business' || item.scene === 'visit' || item.scene === 'family') poolKey = item.scene;
  const pool = VISUAL_POOLS[poolKey] || VISUAL_POOLS.family;
  const idx = getCardVisualIndex(item.id) % pool.length;
  return pool[idx];
}

function openFullscreenPreview({ title, code, imgUrl }) {
  let modal = document.getElementById('fullscreenPassModal');
  if (modal) modal.remove();
  const ac = new AbortController();
  modal = document.createElement('div');
  modal.id = 'fullscreenPassModal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#ffffff;color:#0f172a;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;';
  modal.innerHTML = `
    <button type="button" id="closeFullscreenPassBtn" style="position:absolute;top:max(16px,env(safe-area-inset-top));right:16px;padding:10px 16px;border-radius:10px;border:1px solid #cbd5e1;background:#0f172a;color:#ffffff;font-weight:700;font-size:15px;cursor:pointer;">✕ 關閉</button>
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#0f172a;">${esc(title || '憑證預覽')}</h2>
    ${code ? `<div style="font-family:monospace;font-size:24px;font-weight:800;padding:16px 24px;border-radius:12px;background:#f1f5f9;border:2px solid #0f172a;color:#0f172a;margin-bottom:16px;word-break:break-all;">${esc(code)}</div>` : ''}
    ${imgUrl ? `<img id="fullscreenPassImg" src="${esc(imgUrl)}" alt="${esc(title)}" style="max-width:100%;max-height:60vh;border-radius:12px;border:1px solid #cbd5e1;object-fit:contain;" />` : ''}
  `;
  document.body.appendChild(modal);
  document.getElementById('closeFullscreenPassBtn')?.addEventListener('click', () => {
    ac.abort();
    const img = document.getElementById('fullscreenPassImg');
    if (img) {
      if (img.src && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
      img.removeAttribute('src');
      img.src = '';
    }
    modal.innerHTML = '';
    modal.remove();
  }, { signal: ac.signal });
}

if (typeof document !== 'undefined' && !window.__lteV22Bound) {
  window.__lteV22Bound = true;
  document.addEventListener('click', (e) => {
    const vmBtn = e.target.closest('button[data-view-mode], [role="button"][data-view-mode], .view-mode-btn[data-view-mode]');
    if (vmBtn && vmBtn !== document.documentElement && vmBtn !== document.body) {
      setViewMode(vmBtn.dataset.viewMode);
      const mount = document.getElementById('tabMountPoint');
      if (mount) {
        window.dispatchEvent(new CustomEvent('lte-rerender-tab'));
      }
      return;
    }
    const swapBtn = e.target.closest('.action-swap-visual-btn');
    if (swapBtn) {
      const id = swapBtn.dataset.id;
      cycleCardVisual(id);
      const card = swapBtn.closest('.puzzle-card');
      const badge = card && card.querySelector('.card-visual-badge');
      if (badge) {
        const title = card.querySelector('.trip-title')?.textContent || '';
        badge.textContent = pickCardVisual({ id, title });
      }
      return;
    }
    const fsBtn = e.target.closest('.action-fullscreen-btn');
    if (fsBtn) {
      openFullscreenPreview({
        title: fsBtn.dataset.title,
        code: fsBtn.dataset.code,
        imgUrl: fsBtn.dataset.img
      });
    }
  });
}

function buildMapButtonsHtml(item, showMap) {
  if (!showMap) return '';
  const raw = item.coords ? `${item.coords.lat},${item.coords.lng}` : (item.location || '');
  if (!raw || !raw.trim()) return '';
  if (raw.includes('→')) {
    const [orig, dest] = raw.split('→').map((s) => s.trim()).filter(Boolean);
    return [
      orig ? `<a class="btn map-nav" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(orig)}" target="_blank" rel="noopener noreferrer">🛫 出發地地圖</a>` : '',
      dest ? `<a class="btn map-nav" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest)}" target="_blank" rel="noopener noreferrer">🏁 目的地地圖</a>` : ''
    ].join('');
  }
  return `<a class="btn map-nav" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}" target="_blank" rel="noopener noreferrer">📍 Google Maps</a>`;
}

function getHiddenEventIds() {
  try {
    const raw = localStorage.getItem('life_hidden_event_ids_v1');
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
}

function getEventOverridesMap() {
  try {
    const obj = JSON.parse(localStorage.getItem('life_event_overrides_v1') || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch { return {}; }
}

function getCustomEventCats() {
  try {
    const arr = JSON.parse(localStorage.getItem('life_custom_ev_cats_v1') || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function getStoredCustomEvents() {
  try {
    const arr = JSON.parse(localStorage.getItem('life_custom_events_v25') || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function renderCard(item, showMap, showQr, readOnly = false) {
  const mapHtml = buildMapButtonsHtml(item, showMap);
  const urlHtml = (item.url || item.officialUrl)
    ? `<a class="btn" href="${esc(item.url || item.officialUrl)}" target="_blank" rel="noopener noreferrer">🌐 官網</a>`
    : '';
  const telHtml = (item.tel || item.phone)
    ? `<a class="btn" href="tel:${esc(item.tel || item.phone)}">📞 電話</a>`
    : '';

  const qrHtml =
    showQr && item.qrUrl
      ? `<button class="btn-sem btn-booking qr-toggle-btn" type="button" aria-expanded="false">🎫 票證/大字卡</button>`
      : '';

  const calType = item.calendarType || (item.scope === 'private' || item.visibility === 'private' ? 'personal' : 'family');
  const calBadge = calType === 'personal'
    ? '<span class="tag tag-cal-personal">👤 個人</span>'
    : '<span class="tag tag-cal-family">🏠 家庭共用</span>';
  const scopeTag = item.scope === 'private' ? '<span class="tag tag-private">私人</span>' : '<span class="tag tag-shared">共用</span>';

  const visualLabel = pickCardVisual(item);
  const hasPass = Boolean(item.qrUrl || item.bookingRef || item.code || (item.note && /代碼|BR\d+|確認|[A-Z0-9]{5,}/.test(item.note)));
  const explicitRaw = item._explicitType || (item.isCustom ? item.type : '');
  const explicitCat = normalizeCanonicalType(explicitRaw);
  const customCats = getCustomEventCats();
  const calScope = item.calendarScope || resolveCalendarScope(item);
  const baseMediaItem = {
    ...item,
    calendarScope: calScope,
    type: explicitCat || item.type || '',
    _explicitType: explicitCat,
    _typeEdited: Boolean(item._typeEdited || item.isCustom)
  };
  const resolved = resolveMediaMatch(baseMediaItem, calType);
  const catType = resolved.category || (calType === 'personal' ? 'personal_civic' : 'social_gathering');
  const customCatObj = customCats.find((c) => c.id === catType);
  const catLabel = customCatObj?.label || getCategoryLabel(catType, customCats);
  const mediaItem = {
    ...baseMediaItem,
    type: catType,
    _catLabel: catLabel
  };
  const noPhoto = Boolean(resolved.noPhoto);
  const bgImg = noPhoto ? '' : ((typeof window.resolveEventBanner === 'function')
    ? window.resolveEventBanner(mediaItem, calType)
    : resolved.image);
  const timeLabel = item.time || '全天';
  const isFallbackImg = resolved.isFallback && !resolved.manualLock;

  const calName = item.calendarName || (calType === 'personal' ? '私人' : '共用');
  const calColor = item.calendarColor || (calType === 'personal' ? '#8e24aa' : '#039be5');

  const stripHtmlText = (raw) => String(raw || '')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<\/?(?:p|div|li|tr|h[1-6])[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/https?:\/\/\S+/g, '')
    .replace(/(?:\s*·\s*)+/g, ' · ')
    .replace(/^[\s·]+|[\s·]+$/g, '')
    .replace(/\s+/g, ' ').trim();

  const { cleanNote: rawCleanNote, metaNote } = splitNoteAndMeta(item.note || '');
  const cleanLoc = sanitizeLocation(item.location || '');
  const safeNote = readOnly ? '' : stripHtmlText(rawCleanNote);
  const hayForPills = `${item.title || ''} ${cleanLoc} ${safeNote}`;
  const isCourier = isCourierOrLogisticsEvent(item);
  const isTransfer = isAirportTransferEvent(item);

  // Option A (Flighty-style structured pills): max 3 concise key pills on collapsed banner
  const bannerPills = [];
  if (customCatObj) {
    bannerPills.push(`<span class="mpill blue">🏷️ ${esc(customCatObj.label)}</span>`);
  } else if (catType === 'external_shared') {
    bannerPills.push('<span class="mpill ext-shared">外部共享</span>');
  }
  if (isCourier) {
    bannerPills.push('<span class="mpill amber">📦 宅配物流</span>');
    const recM = hayForPills.match(/(?:收據|單號|追蹤)[：:\s]*(\d{8,14})/);
    if (recM && !readOnly) bannerPills.push(`<span class="mpill green tnum">#${esc(recM[1])}</span>`);
  } else if (isTransfer) {
    bannerPills.push('<span class="mpill ice">🚐 機場接送</span>');
    const fltM = hayForPills.match(/\b((?:BR|CI|JX|SQ|UA|NH|JL|CX)\s?\d{2,4})\b/i);
    if (fltM) bannerPills.push(`<span class="mpill blue tnum">關聯 ${esc(fltM[1].replace(/\s+/g, '').toUpperCase())}</span>`);
  } else if (catType === 'flight') {
    const termM = hayForPills.match(/\b(T[1-5](?:\s*(?:南翼|北翼|3F|4F))?|Terminal\s*[1-5])\b/i);
    if (termM) bannerPills.push(`<span class="mpill ice">🛫 ${esc(termM[1])}</span>`);
    const codeM = hayForPills.match(/\b([A-Z]{2}\s?\d{2,4})\b/);
    if (codeM && !String(item.title || '').includes(codeM[1])) {
      bannerPills.push(`<span class="mpill blue tnum">${esc(codeM[1])}</span>`);
    }
    if (!readOnly) {
      if (item._flightPnr) {
        bannerPills.push(`<span class="mpill amber tnum">PNR ${esc(item._flightPnr)}</span>`);
      }
      if (item._flightSeatsShort) {
        bannerPills.push(`<span class="mpill green tnum">💺 ${esc(item._flightSeatsShort)}</span>`);
      } else {
        const seatM = safeNote.match(/(?:座位|Seat)[：:\s]*([0-9]{1,2}[A-K](?:\s*[,、]\s*[0-9]{1,2}[A-K])*)/i);
        if (seatM) bannerPills.push(`<span class="mpill green tnum">💺 ${esc(seatM[1])}</span>`);
      }
    }
  } else if (catType === 'transfer' || catType === 'ground_transfer') {
    const termM = hayForPills.match(/(成田\s*T\d(?:\s*\d號站牌)?|池袋西口(?:\s*\d號站牌)?|桃園\s*T\d|\d+號站牌)/i);
    if (termM) bannerPills.push(`<span class="mpill ice">🚏 ${esc(termM[1])}</span>`);
    if (!readOnly) {
      const carSeatM = safeNote.match(/(\d+\s*號車\s*[0-9]+-[A-K]|\b\d{1,2}\s*車\s*\d{1,2}[A-K])/i);
      if (carSeatM) bannerPills.push(`<span class="mpill green tnum">💺 ${esc(carSeatM[1])}</span>`);
      const refM = safeNote.match(/(?:代碼|訂位編號|預約號碼|PNR|Ref)[：:\s]*([A-Z0-9-]{4,12})/i);
      if (refM) bannerPills.push(`<span class="mpill amber tnum">#${esc(refM[1])}</span>`);
    }
  } else if (catType === 'stay') {
    const ciM = safeNote.match(/(?:check-?in|入住)[：:\s]*(\d{1,2}:\d{2})/i);
    if (ciM) bannerPills.push(`<span class="mpill green tnum">入住 ${esc(ciM[1])}</span>`);
    if (!readOnly) {
      const refM = safeNote.match(/(?:代碼|訂房編號|確認碼|Ref)[：:\s]*([A-Z0-9-]{4,14})/i);
      if (refM) bannerPills.push(`<span class="mpill amber tnum">#${esc(refM[1])}</span>`);
    }
  }
  if (bannerPills.length < 2 && cleanLoc) {
    const shortLoc = sanitizeLocation(cleanLoc.split(/[,，/｜;；(（]/)[0].trim());
    if (shortLoc && !String(item.title || '').toLowerCase().includes(shortLoc.toLowerCase())) {
      bannerPills.push(`<span class="mpill mpill-loc">📍 ${esc(shortLoc)}</span>`);
    }
  }
  if (item.syncState === 'pending') {
    bannerPills.push('<span class="mpill amber">⏳ 待同步</span>');
  }
  const pillsHtml = bannerPills.slice(0, 3).join('');

  const bookingGroupsAttr = Array.isArray(item.bookingGroups) && item.bookingGroups.length
    ? esc(JSON.stringify(item.bookingGroups))
    : '';
  return `
    <article class="puzzle-card p-node cal-type-${calType}" data-type="${esc(catType)}" data-decision-rule="${esc(resolved.decisionTrace?.matchedRuleId || resolved.source || '')}" data-calendar-scope="${esc(calScope)}" data-no-photo="${noPhoto ? '1' : '0'}" data-explicit-type="${esc(explicitCat)}" data-is-custom="${item.isCustom ? '1' : '0'}" data-cal-name="${esc(calName)}" data-cal-color="${esc(calColor)}" data-cat-label="${esc(catLabel)}" data-ev-id="${esc(item.id)}" data-item-id="${esc(item.id)}" data-loc="${esc(cleanLoc)}" data-date="${esc(item.date || '')}" data-time="${esc(timeLabel)}" data-note="${esc(safeNote)}" data-meta-note="${esc(readOnly ? '' : metaNote)}" data-url="${esc(item.url || item.officialUrl || '')}" data-tel="${esc(item.tel || item.phone || '')}" data-needs-media="${isFallbackImg ? '1' : '0'}" data-media-tier="${esc(resolved.tier || '')}" data-media-source="${esc(resolved.source || '')}" data-media-file="${esc(bgImg)}" data-focal="${esc(resolved.focal || 'center')}" data-booking-groups="${bookingGroupsAttr}" data-bg-index="${item.bgIndex || 0}" style="--cal-accent:${esc(calColor)};border-right:6px solid ${esc(calColor)} !important">
      ${noPhoto ? '' : `<div class="p-bg-img is-cover" style="background-image:url('${esc(bgImg)}')"></div>`}
      <div class="p-hd">
        <span class="c-ico-clean" title="${esc(catLabel)}" data-cat-tip="${esc(catLabel)}">${typeof window.getCategoryIconSvg === 'function' ? window.getCategoryIconSvg(mediaItem) : ''}<span class="ico-tip-bubble">${esc(catLabel)}</span></span>
        <div class="c-main">
          <div class="c-top">
            <span class="c-time tnum" title="${esc(item.displayTimeZone || '')}">${esc(timeLabel)}${item.displayTzDiffers && item.displayTzAbbr ? `<small style="font-size:9px;margin-left:3px;opacity:0.78;font-weight:700">${esc(item.displayTzAbbr)}</small>` : ''}</span>
            <h3 class="c-title trip-title">${esc(item.title)}</h3>
          </div>
          ${pillsHtml ? `<div class="c-pills">${pillsHtml}</div>` : ''}
        </div>
        <span class="cal-right-badge" style="background:${esc(calColor)}" title="Google 行事曆分類：${esc(calName)}">${esc(calName)}</span>
      </div>
      <div class="puzzle-expand p-det">
        <div class="puzzle-expand-inner p-det-inner">
          <div class="trip-meta" style="margin-top:6px">
            ${calBadge}
            ${scopeTag}
            <span class="tag card-visual-badge">${esc(catLabel)}</span>
            ${cleanLoc ? `<span class="tag">📌 ${esc(cleanLoc)}</span>` : ''}
            ${item.category ? `<span class="tag">${esc(item.category)}</span>` : ''}
          </div>
          ${safeNote ? `<p class="trip-note">${esc(safeNote)}</p>` : ''}
          ${(!readOnly && metaNote) ? `<details class="meta-footnote"><summary>系統同步備註</summary><div class="meta-footnote-body">${esc(metaNote)}</div></details>` : ''}
          <div class="card-actions btn-row">
            ${mapHtml}
            ${urlHtml}
            ${telHtml}
        ${!readOnly ? qrHtml : ''}
        ${!readOnly && (hasPass || showQr) ? `<button class="btn booking action-pass-bigcard-btn" type="button" data-title="${esc(item.title)}" data-date="${esc(item.date || '')}" data-time="${esc(timeLabel)}" data-loc="${esc(item.location || '')}" data-note="${esc(safeNote)}" data-url="${esc(item.url || item.officialUrl || '')}">🎫 票證大字卡</button>` : ''}
        ${/東京|tokyo|成田|nrt|羽田|新宿|銀座|池袋|澀谷|上野|神田|斑尾|長野|日本|mimaru/i.test(`${item.title || ''} ${item.location || ''}`) ? `<button class="btn-sec-pill action-nearby-coupons-btn" type="button" data-loc="${esc(item.location || item.title)}">🎟️ 附近折價券</button>` : ''}
        ${!readOnly ? `
          <button class="btn-sem btn-ghost action-swap-visual-btn" type="button" data-id="${esc(item.id)}">🔄 換圖</button>
          <button class="btn-sem btn-ghost action-hide-btn" type="button" data-id="${esc(item.id)}" data-title="${esc(item.title)}" title="僅於頁面隱藏，絕不刪除 Google 行事曆原事件">🙈 隱藏</button>
          <button class="btn-sem btn-ghost action-edit-btn" type="button" data-id="${esc(item.id)}">✏️ 修訂</button>
          <button class="btn-sem btn-ghost action-trash-btn" type="button" data-id="${esc(item.id)}">🗑️</button>
        ` : ''}
      </div>
      ${
        showQr && item.qrUrl
          ? `<div class="qr-drawer hidden" data-loaded="false">
               <img class="qr-image" data-src="${esc(item.qrUrl)}" alt="${esc(item.title)}" loading="lazy" />
               <span class="muted">點擊展開載入，離開檢視區自動釋放記憶體</span>
             </div>`
          : ''
      }
        </div>
      </div>
    </article>
  `;
}

function getCalendarRange(defaultDays = 30) {
  try {
    const raw = localStorage.getItem('life_cal_range');
    if (raw) return JSON.parse(raw);
  } catch {}
  const today = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + (defaultDays - 1) * 86400000).toISOString().slice(0, 10);
  return { mode: String(defaultDays), startDate: today, endDate: end };
}

function saveCalendarRange(range) {
  try { localStorage.setItem('life_cal_range', JSON.stringify(range)); } catch {}
}

function filterEventsByRange(list, range) {
  let start = range.startDate;
  let end = range.endDate;
  if (range.mode !== 'custom') {
    const days = Number(range.mode) || 30;
    const base = new Date();
    start = base.toISOString().slice(0, 10);
    end = new Date(base.getTime() + days * 86400000).toISOString().slice(0, 10);
  }
  return list.filter((e) => {
    const d = (e.date || (e.startAt ? e.startAt.slice(0, 10) : '')).slice(0, 10);
    if (!d) return true;
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  });
}

function getViewMode() {
  try {
    return localStorage.getItem('life_view_mode') === 'compact' ? 'compact' : 'detail';
  } catch { return 'detail'; }
}

function setViewMode(mode) {
  const normalized = mode === 'compact' ? 'compact' : 'detail';
  try { localStorage.setItem('life_view_mode', normalized); } catch {}
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-view-mode', normalized);
  }
}

function syncViewModeClasses(mountEl, viewMode) {
  const normalized = viewMode === 'compact' ? 'compact' : 'detail';
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-view-mode', normalized);
  }
  if (mountEl) {
    mountEl.classList.toggle('view-compact', normalized === 'compact');
    mountEl.classList.toggle('view-detail', normalized === 'detail');
  }
}

function renderWeatherWidget() {
  return `<div id="wxInteractiveHost" class="card weather-widget" data-block-id="weather" data-block-label="天氣預報" style="margin-bottom:6px;padding:8px 12px"></div>`;
}

function getPinnedReminderText(events, reminders) {
  const nextImportant = events.find((e) => /br\d+|送機|接機|班機|入住|雪/i.test(`${e.title} ${e.note || ''}`));
  const topReminder = reminders[0];
  if (!nextImportant && !topReminder) return '';
  return nextImportant
    ? `📌 近期重點：${nextImportant.date || ''} ${nextImportant.time || ''} ${nextImportant.title}`
    : `🔔 提醒：${topReminder.text || topReminder.title || ''}`;
}

export function renderPlaceholderSlotTab(mountEl, title, desc) {
  mountEl.innerHTML = `
    <section class="hero-banner">
      <div class="p-bg-img" style="background:${getZeroAiBackdrop(1)}"></div>
      <div class="hero-mask-1"></div>
      <div class="hero-mask-2"></div>
      <div class="hero-content">
        <h2>${esc(title)}</h2>
        <p class="muted" style="color:rgba(255,255,255,0.85)">可插拔擴充模組插槽</p>
      </div>
    </section>
    <div class="card" style="margin-top:12px">
      <p style="margin:0 0 8px;font-weight:700">${esc(title)}模組已掛載</p>
      <p class="muted" style="margin:0">${esc(desc)}</p>
    </div>
  `;
}

const EVA_FLIGHT_ENRICH = {
  '2026-12-19|BR226': {
    route: 'SIN T3 → TPE T2',
    timeRange: '13:15 (UTC+8) – 17:50 (UTC+8)',
    duration: '04:35',
    location: '新加坡樟宜機場 T3 → 桃園國際機場 T2',
    bookingGroups: [
      { pnr: '594PWM', passengers: [{ name: 'Tammy', seat: '67J', cabin: 'Y', ticketNo: '695 2466751926' }] },
      { pnr: 'DL9GSQ', passengers: [{ name: 'Wayne', seat: '46J', cabin: 'B', ticketNo: '695 2466533483' }, { name: 'Linus', seat: '46K', cabin: 'B', ticketNo: '695 2466533484' }] }
    ]
  },
  '2026-12-30|BR198': {
    route: 'TPE T2 → NRT T1',
    timeRange: '08:50 (UTC+8) – 12:55 (UTC+9)',
    duration: '03:05',
    location: '桃園國際機場 T2 → 成田國際機場 T1',
    bookingGroups: [
      { pnr: '594PWM', passengers: [{ name: 'Tammy', seat: '21J', cabin: 'Y', ticketNo: '695 2466751926' }] },
      { pnr: 'DL9GSQ', passengers: [{ name: 'Wayne', seat: '待確認', cabin: 'B', ticketNo: '695 2466533483' }, { name: 'Linus', seat: '待確認', cabin: 'B', ticketNo: '695 2466533484' }] }
    ]
  },
  '2027-01-08|BR195': {
    route: 'NRT T1 → TPE T2',
    timeRange: '20:20 (UTC+9) – 23:25 (UTC+8)',
    duration: '04:05',
    location: '成田國際機場 T1 → 桃園國際機場 T2',
    bookingGroups: [
      { pnr: '594PWM', passengers: [{ name: 'Tammy', seat: '22G', cabin: 'B', ticketNo: '695 2466751926' }] },
      { pnr: 'DL9GSQ', passengers: [{ name: 'Wayne', seat: '21J', cabin: 'B', ticketNo: '695 2466533483' }, { name: 'Linus', seat: '21K', cabin: 'B', ticketNo: '695 2466533484' }] }
    ]
  },
  '2027-01-10|BR215': {
    route: 'TPE T2 → SIN T3',
    timeRange: '09:35 (UTC+8) – 14:30 (UTC+8)',
    duration: '04:55',
    location: '桃園國際機場 T2 → 新加坡樟宜機場 T3',
    bookingGroups: [
      { pnr: '594PWM', passengers: [{ name: 'Tammy', seat: '46H', cabin: 'B', ticketNo: '695 2466751926' }] },
      { pnr: 'DL9GSQ', passengers: [{ name: 'Wayne', seat: '46J', cabin: 'B', ticketNo: '695 2466533483' }, { name: 'Linus', seat: '46K', cabin: 'B', ticketNo: '695 2466533484' }] }
    ]
  }
};

function formatBookingGroupsPnr(groups = []) {
  return groups.map((g) => g.pnr).filter(Boolean).join(' / ');
}

function formatBookingGroupsSeatsShort(groups = []) {
  return groups.flatMap((g) => (g.passengers || []).map((p) => p.seat)).filter(Boolean).join('・');
}

function formatBookingGroupsDetailLine(meta) {
  const grpText = (meta.bookingGroups || []).map((g) => {
    const pax = (g.passengers || []).map((p) => `${p.name} (${p.seat})`).join('、');
    return `PNR ${g.pnr}：${pax}`;
  }).join('｜');
  return `${meta.route}（${meta.timeRange}）｜${grpText}`;
}

function getFlightDedupKey(ev) {
  if (!ev) return '';
  const rawText = `${ev.title || ''} ${ev.code || ''}`;
  // Never treat airport ground transfers or couriers/logistics as flights
  if (isCourierOrLogisticsEvent(ev) || isAirportTransferEvent(ev)) return '';
  if (/送機|接機|接送|shuttle|bus|willer|transfer|黑貓|宅急便|宅配/i.test(rawText)) return '';
  const m = rawText.match(/\b((?:BR|CI|JX|SQ|UA|NH|JL|CX|TR|TG|KE|OZ|QF|BA)\s?\d{2,4})\b/i);
  if (!m) return '';
  const fltNo = m[1].replace(/\s+/g, '').toUpperCase();
  const dateStr = String(ev.date || '').slice(0, 10);
  if (!dateStr) return '';
  return `${dateStr}|${fltNo}`;
}

function enrichAndDedupeFlights(events) {
  const flightBuckets = new Map();
  const result = [];
  for (const ev of events) {
    const key = getFlightDedupKey(ev);
    if (!key) {
      result.push(ev);
      continue;
    }
    const meta = EVA_FLIGHT_ENRICH[key];
    const groups = meta?.bookingGroups || ev.bookingGroups || [];
    const pnrSummary = groups.length ? formatBookingGroupsPnr(groups) : '';
    const seatsShort = groups.length ? formatBookingGroupsSeatsShort(groups) : '';
    const detailLine = meta ? formatBookingGroupsDetailLine(meta) : '';
    const enriched = meta
      ? {
          ...ev,
          type: ev._typeEdited ? ev.type : 'flight',
          bookingRef: pnrSummary,
          bookingGroups: groups,
          _flightPnr: pnrSummary,
          _flightSeatsShort: seatsShort,
          location: ev.location || meta.location,
          note: detailLine
        }
      : ev;
    if (!flightBuckets.has(key)) {
      flightBuckets.set(key, result.length);
      result.push(enriched);
    } else {
      // Merge duplicate same-day flight (prefer richer title/calendar color while keeping bookingGroups)
      const idx = flightBuckets.get(key);
      const prev = result[idx];
      const prevIsBuiltIn = /^(ev-madarao-|fb-m-)/.test(String(prev.id || ''));
      const curIsBuiltIn = /^(ev-madarao-|fb-m-)/.test(String(enriched.id || ''));
      const primary = (!curIsBuiltIn && prevIsBuiltIn) ? enriched : prev;
      const secondary = primary === enriched ? prev : enriched;
      result[idx] = {
        ...secondary,
        ...primary,
        bookingGroups: groups.length ? groups : (primary.bookingGroups || secondary.bookingGroups || []),
        bookingRef: pnrSummary || primary.bookingRef || secondary.bookingRef || '',
        _flightPnr: pnrSummary || primary._flightPnr || secondary._flightPnr || '',
        _flightSeatsShort: seatsShort || primary._flightSeatsShort || secondary._flightSeatsShort || '',
        location: primary.location || secondary.location || meta?.location || '',
        note: detailLine || (String(primary.note || '').length >= String(secondary.note || '').length ? primary.note : secondary.note)
      };
    }
  }
  return result;
}

function enrichAndDedupeTransit(events) {
  // Merge duplicate 12/30 Narita -> Ikebukuro WILLER bus events into a single confirmed WK8207 card
  const out = [];
  let willerIdx = -1;
  for (const ev of events) {
    const dateStr = String(ev.date || '').slice(0, 10);
    const comb = `${ev.title || ''} ${ev.location || ''} ${ev.note || ''}`;
    const is1230IkebukuroBus = dateStr === '2026-12-30' && !isCourierOrLogisticsEvent(ev) && /bus\s*to\s*池袋|willer|wk8207|45188422|成田.*池袋.*巴士/i.test(comb);
    if (!is1230IkebukuroBus) {
      out.push(ev);
      continue;
    }
    const merged = {
      ...ev,
      time: '15:40',
      title: 'WILLER 巴士 WK8207：成田 T1 → 池袋西口',
      location: '成田機場 T1 一樓 3 號巴士站 → 池袋站西口 (7) 號站牌',
      bookingRef: '45188422',
      code: 'WK8207',
      note: '預約號碼 45188422｜15:40 發車 → 17:20 抵達｜3 位成人（每人限 1 件行李箱）｜5,700 JPY 已付'
    };
    if (willerIdx === -1) {
      willerIdx = out.length;
      out.push(merged);
    } else {
      out[willerIdx] = {
        ...out[willerIdx],
        ...merged,
        calendarName: out[willerIdx].calendarName || merged.calendarName,
        calendarColor: out[willerIdx].calendarColor || merged.calendarColor
      };
    }
  }
  return out;
}

export function renderDailyTab(mountEl, cacheData, settings, keyword = '') {
  const calRange = getCalendarRange(settings.rollingDays || 30);
  const readOnly = isReadOnlyMode();
  const companion = isCompanionRole(settings) || readOnly;
  const hiddenIds = getHiddenEventIds();
  const dailyList = adaptDailyEvents(cacheData);
  const hasRealCalendar = (Array.isArray(cacheData.nasCalendarEvents) && cacheData.nasCalendarEvents.length > 0)
    || (Array.isArray(cacheData.gcalEvents) && cacheData.gcalEvents.length > 0);
  const isExplicitDemo = localStorage.getItem('life_gcal_use_demo') === '1';
  const snapshotFallbackList = (!hasRealCalendar && !isExplicitDemo && Array.isArray(window.__tripSnapshotEvents) && window.__tripSnapshotEvents.length > 0)
    ? window.__tripSnapshotEvents
    : null;
  const effectiveDailyList = snapshotFallbackList || dailyList;
  // 若已同步真實 Google 行事曆或已載入旅遊離線快照，不再混入 BUILTIN_L3_FALLBACK 測試範本卡片
  const mountedL3 = (hasRealCalendar || snapshotFallbackList) ? [] : Object.entries(BUILTIN_L3_FALLBACK).flatMap(([packId, arr]) =>
    arr.map((ev) => ({
      id: ev.id,
      title: ev.title,
      date: ev.startAt ? ev.startAt.slice(0, 10) : '',
      time: ev.startAt ? ev.startAt.slice(11, 16) : '',
      location: ev.location || '',
      note: ev.code ? `代碼：${ev.code}` : '',
      scope: ev.visibility === 'private' ? 'private' : 'shared',
      calendarType: ev.calendarType || (ev.visibility === 'private' ? 'personal' : 'family'),
      calendarName: ev.visibility === 'private' ? '私人' : '共用',
      calendarColor: ev.visibility === 'private' ? '#8e24aa' : '#039be5',
      category: packId
    }))
  );
  const evOverrides = getEventOverridesMap();
  const customAdded = getStoredCustomEvents().map((ev, idx) => ({
    id: ev.id || `custom-${idx}`,
    title: ev.title || '未命名事件',
    date: ev.date || new Date().toISOString().slice(0, 10),
    time: ev.time || '',
    location: ev.location || '',
    note: ev.note || '',
    type: normalizeCanonicalType(ev.type) || 'option',
    category: normalizeCanonicalType(ev.type) || 'option',
    scope: 'shared',
    calendarType: 'family',
    calendarName: '手動新增',
    calendarColor: '#0284c7',
    isCustom: true
  }));
  const allAccessible = enrichAndDedupeTransit(enrichAndDedupeFlights([...effectiveDailyList, ...mountedL3, ...customAdded].filter((e) => {
    if (companion && (e.scope === 'private' || e.calendarType === 'personal')) return false;
    return true;
  }).map((e) => {
    const ov = evOverrides[e.id];
    const next = ov ? { ...e } : { ...e };
    next.calendarScope = next.calendarScope || resolveCalendarScope(next);
    if (ov?.type) {
      const normT = normalizeCanonicalType(ov.type);
      next.type = normT;
      next._explicitType = normT;
      next._typeEdited = true;
    }
    if (ov && ov.location !== undefined) {
      next.location = ov.location;
    }
    return next;
  })));
  const hiddenEvents = allAccessible.filter((e) => hiddenIds.has(e.id));
  const nonHidden = allAccessible.filter((e) => !hiddenIds.has(e.id));

  // 統計所有可用的行事曆分類與原生色彩（供上方聯集多選按鈕使用）
  const rangedBeforeUnion = filterEventsByRange(nonHidden, calRange);
  const calCatMap = new Map();
  rangedBeforeUnion.forEach((ev) => {
    const name = ev.calendarName || (ev.scope === 'private' ? '私人' : '共用');
    const color = ev.calendarColor || (ev.scope === 'private' ? '#8e24aa' : '#039be5');
    if (!calCatMap.has(name)) calCatMap.set(name, { name, color, count: 0 });
    calCatMap.get(name).count += 1;
  });
  const calCategories = Array.from(calCatMap.values());
  // User Profile Scope: 「FAMILY + 使用者自己」預設核心來源對應（後續 Tammy 切換時可無縫對應）
  const USER_CALENDAR_SCOPE_MAP = {
    wayne: {
      label: 'Wayne',
      personalPatterns: [/^(私人|個人|共用|工作|primary|手動新增)$/i, /family|家庭/i, /weichung\s*chen/i]
    },
    tammy: {
      label: 'Tammy',
      personalPatterns: [/^(私人|個人|共用|primary|手動新增)$/i, /family|家庭/i, /\btammy\b|\bhsin\b/i]
    }
  };
  const activeProfileKey = String(settings?.user || 'wayne').trim().toLowerCase();
  const activeScopeProfile = USER_CALENDAR_SCOPE_MAP[activeProfileKey] || USER_CALENDAR_SCOPE_MAP.wayne;
  const isCorePersonalOrFamilyCal = (name) => {
    const clean = String(name || '').trim();
    return activeScopeProfile.personalPatterns.some((re) => re.test(clean));
  };
  const isThirdPartyCal = (name) => !isCorePersonalOrFamilyCal(name);
  const showThirdParty = localStorage.getItem('life_cal_show_thirdparty_v1') === '1';
  const coreCalCategories = calCategories.filter((c) => !isThirdPartyCal(c.name));
  const thirdPartyCalCategories = calCategories.filter((c) => isThirdPartyCal(c.name));
  let selectedCalSet = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem('life_cal_union_filters_v1') || '[]');
    if (Array.isArray(saved)) {
      selectedCalSet = new Set(saved.filter((n) => calCatMap.has(n)));
    }
  } catch {}

  const combined = nonHidden.filter((e) => {
    const cname = e.calendarName || (e.scope === 'private' ? '私人' : '共用');
    // 聯集（OR）篩選：若使用者有勾選分類，符合任一挑選分類即顯示
    if (selectedCalSet.size > 0) {
      if (!selectedCalSet.has(cname)) return false;
    } else if (!showThirdParty && isThirdPartyCal(cname)) {
      // 預設收斂：僅啟用「個人／受管（含 Weichung chen）」與「共享」來源，隱藏第三方／學校／社群來源
      return false;
    }
    if (!keyword) return true;
    return `${e.title} ${e.location} ${e.note} ${e.calendarName || ''}`.toLowerCase().includes(keyword.toLowerCase());
  });
  const viewMode = 'compact';
  const rangedEvents = filterEventsByRange(combined, calRange);
  const events = rangedEvents;
  syncViewModeClasses(mountEl, viewMode);
  const rangeLabel = calRange.mode === 'custom'
    ? `${calRange.startDate || '不限'} ~ ${calRange.endDate || '不限'}`
    : `未來 ${calRange.mode} 天`;
  const reminders = adaptReminders(cacheData);
  const packing = extractPackingItems(events);
  const trashCount = (cacheData.trash || []).length;

  // 智慧掛載偵測：掃描非本地（排除竹北/新加坡/新竹/台北）或跨國航班
  const hasOverseasOrTrip = combined.some((ev) => {
    const t = `${ev.title || ''} ${ev.location || ''} ${ev.note || ''}`.toLowerCase();
    return /tokyo|東京|nrt|成田|madarao|斑尾|長野|nagano|shinkansen|新幹線|eva|br\d+|kl|吉隆坡|singapore|新加坡|滑雪|ski|flight|航班|飯店|hotel/.test(t)
      && !/竹北|zhubei/.test(t);
  });
  const travelMounted = settings?.modules?.coupons?.mounted || settings?.modules?.toolkit?.mounted;
  const dismissSmart = sessionStorage.getItem('life_dismiss_smart_mount') === '1';
  let smartBannerHtml = '';
  if (!readOnly && !dismissSmart) {
    if (hasOverseasOrTrip && !travelMounted) {
      smartBannerHtml = `
        <div class="smart-mount-banner">
          <span>✈️ 偵測到旅遊／海外行程，建議一鍵掛載【折價券＋工具箱】？</span>
          <span style="display:inline-flex;gap:6px">
            <button type="button" class="sr-btn active quick-preset-btn" data-preset="overseas-group">一鍵掛載海外模式</button>
            <button type="button" class="sr-btn dismiss-smart-btn">暫時忽略</button>
          </span>
        </div>`;
    } else if (!hasOverseasOrTrip && travelMounted) {
      smartBannerHtml = `
        <div class="smart-mount-banner">
          <span>🏠 目前區間皆為本地日常行程，可暫時收合旅遊分頁（保留歷史資料）。</span>
          <span style="display:inline-flex;gap:6px">
            <button type="button" class="sr-btn active quick-preset-btn" data-preset="daily-minimal">切回日常極簡</button>
            <button type="button" class="sr-btn dismiss-smart-btn">維持現狀</button>
          </span>
        </div>`;
    }
  }

  const activePresetId = detectActivePresetId(settings?.modules);
  const displayMode = localStorage.getItem('life_daily_display_mode') === 'calendar' ? 'calendar' : 'list';
  let calCursorMonth = localStorage.getItem('life_daily_cal_month') || new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(calCursorMonth)) calCursorMonth = new Date().toISOString().slice(0, 7);
  let calSelectedDay = localStorage.getItem('life_daily_cal_day') || new Date().toISOString().slice(0, 10);

  const rangeText = calRange.mode === 'custom'
    ? `自訂區間`
    : calRange.mode === '7' ? '未來 7 天' : calRange.mode === '14' ? '未來 14 天' : '未來 30 天';

  const pinnedText = isMicroVisible(settings, 'daily', 'reminders')
    ? getPinnedReminderText(events, reminders)
    : '';

  const authBannerHtml = (!readOnly && window.__gcalAuthError === 'UNAUTHORIZED')
    ? `<div class="smart-mount-banner" style="border-color:rgba(239,68,68,0.45);background:rgba(239,68,68,0.1)">
         <span>🔐 <strong>Google 行事曆尚未驗證（401）</strong>：${snapshotFallbackList ? '目前僅顯示離線快照，' : ''}請填入同步金鑰（Bearer Token）以拉取全部最新行事曆</span>
         <button type="button" id="openTokenSettingsBtn" class="sr-btn active">🔑 填入同步金鑰</button>
       </div>`
    : '';

  mountEl.innerHTML = `
    ${readOnly ? '<div class="smart-mount-banner" style="border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.1)"><span>👁️ <strong>唯讀分享模式</strong>：已自動隱藏私人行程與所有修訂／設定按鈕</span></div>' : ''}
    ${authBannerHtml}
    ${smartBannerHtml}
    ${isMicroVisible(settings, 'daily', 'weather') ? renderWeatherWidget() : ''}

    <div class="cal-range-bar chips pinned-combined-bar" data-block-id="reminders" data-block-label="近期重點與篩選">
      ${pinnedText ? `<span class="pinned-inline-text">${esc(pinnedText)}</span>` : ''}
      <div class="cal-range-controls">
        <div class="mode-menu-wrap">
          <button type="button" id="calRangeMenuBtn" class="sr-btn chip active" aria-expanded="false" aria-haspopup="menu">📅 ${esc(rangeText)} ▾</button>
          <div id="calRangeMenuPop" class="mode-menu-pop hidden" role="menu" style="left:0;right:auto">
            <button type="button" class="mode-menu-item ${calRange.mode === '7' ? 'active' : ''}" data-cal-mode="7">1 週（7 天）</button>
            <button type="button" class="mode-menu-item ${calRange.mode === '14' ? 'active' : ''}" data-cal-mode="14">2 週（14 天）</button>
            <button type="button" class="mode-menu-item ${calRange.mode === '30' ? 'active' : ''}" data-cal-mode="30">4 週（30 天）</button>
            <button type="button" class="mode-menu-item ${calRange.mode === 'custom' ? 'active' : ''}" data-cal-mode="custom">自訂起訖日</button>
          </div>
        </div>
        ${!readOnly ? `
          <div class="mode-menu-wrap">
            <button type="button" id="presetModeBtn" class="sr-btn chip" aria-expanded="false" aria-haspopup="menu" title="點一次展開情境模式選單，再點一次切換">
              ${esc(MODULE_PRESETS.find((p) => p.id === activePresetId)?.label || '🧩 自訂模式')} ▾
            </button>
            <div id="presetModePop" class="mode-menu-pop hidden" role="menu">
              ${MODULE_PRESETS.map((p) => `
                <button type="button" class="mode-menu-item ${activePresetId === p.id ? 'active' : ''}" data-preset="${p.id}" role="menuitem">
                  <span>${esc(p.label)}</span>
                  <small class="muted" style="font-weight:500;font-size:11px">${esc(p.desc)}</small>
                </button>`).join('')}
            </div>
          </div>
        ` : ''}
        <button type="button" id="layoutEditToggleBtn" class="sr-btn chip decider-only">✎ 調整版面</button>
        <div class="view-mode-switch" role="group" aria-label="顯示模式" style="display:inline-flex;gap:4px">
          <button type="button" class="sr-btn chip ${displayMode === 'list' ? 'active' : ''}" data-daily-view="list">☰ 條列</button>
          <button type="button" class="sr-btn chip ${displayMode === 'calendar' ? 'active' : ''}" data-daily-view="calendar">🗓️ 日曆</button>
        </div>
        <button type="button" id="sasQuickCompareBtn" class="sr-btn chip" title="快速展開 SAS 學校行事曆對照">🏫 對照 SAS</button>
        ${!readOnly && hiddenEvents.length ? `<button type="button" id="jumpHiddenBtn" class="sr-btn chip" title="查看與恢復已隱藏的行程卡片">👁️ 已隱藏 (${hiddenEvents.length})</button>` : ''}
      </div>
      ${calRange.mode === 'custom' ? `
        <div class="cal-date-inputs" style="width:100%;margin-top:4px">
          <input type="date" id="calStartDate" value="${esc(calRange.startDate || '')}" aria-label="起始日" />
          <span class="muted">～</span>
          <input type="date" id="calEndDate" value="${esc(calRange.endDate || '')}" aria-label="結束日" />
        </div>
      ` : ''}
    </div>
    <div id="hiddenBlocksBar" class="hidden-blocks-bar"></div>

    <div class="map-layout">
      <div class="map-list-col" data-layout-col="left">
        <div data-block-id="timeline" data-block-label="行程列表">
        ${calCategories.length > 0 ? `
          <div id="calCategoryUnionBar" class="cal-union-bar" role="group" aria-label="Google 行事曆分類多選（聯集）">
            <button type="button" class="cal-union-chip ${selectedCalSet.size === 0 && !showThirdParty ? 'active' : ''}" data-cal-core="1" aria-pressed="${selectedCalSet.size === 0 && !showThirdParty ? 'true' : 'false'}">🎯 個人＋共享</button>
            <button type="button" class="cal-union-chip ${selectedCalSet.size === 0 && showThirdParty ? 'active' : ''}" data-cal-all="1" aria-pressed="${selectedCalSet.size === 0 && showThirdParty ? 'true' : 'false'}">📅 全部來源 (${rangedBeforeUnion.length})</button>
            ${coreCalCategories.map((c) => {
              const isOn = selectedCalSet.has(c.name);
              return `<button type="button" class="cal-union-chip ${isOn ? 'active' : ''}" data-cal-name="${esc(c.name)}" aria-pressed="${isOn ? 'true' : 'false'}" style="${isOn ? `background:${esc(c.color)} !important;border-color:${esc(c.color)} !important;color:#ffffff !important` : `border-color:${esc(c.color)} !important`}"><span class="cal-dot" style="background:${isOn ? '#ffffff' : esc(c.color)}"></span>${esc(c.name)} <small style="opacity:0.82">(${c.count})</small></button>`;
            }).join('')}
            ${thirdPartyCalCategories.length > 0 ? (showThirdParty
              ? thirdPartyCalCategories.map((c) => {
                  const isOn = selectedCalSet.has(c.name);
                  return `<button type="button" class="cal-union-chip ${isOn ? 'active' : ''}" data-cal-name="${esc(c.name)}" aria-pressed="${isOn ? 'true' : 'false'}" style="${isOn ? `background:${esc(c.color)} !important;border-color:${esc(c.color)} !important;color:#ffffff !important` : `border-color:${esc(c.color)} !important`}"><span class="cal-dot" style="background:${isOn ? '#ffffff' : esc(c.color)}"></span>${esc(c.name)} <small style="opacity:0.82">(${c.count})</small></button>`;
                }).join('') + `<button type="button" class="cal-union-chip" data-cal-toggle-tp="0">▾ 收合第三方來源</button>`
              : `<button type="button" class="cal-union-chip" data-cal-toggle-tp="1">＋ 顯示第三方／學校／社群 (${thirdPartyCalCategories.length})</button>`) : ''}
          </div>
        ` : ''}
        ${isMicroVisible(settings, 'daily', 'keywords') ? `
          <div class="search-wrap" style="margin-bottom:0.45rem">
            <input id="tab-search-input" class="search-bar" type="text" inputmode="search" autocomplete="off" placeholder="地區 / 分類關鍵詞篩選..." value="${esc(keyword)}" />
            <div id="quickFilterChips" class="chips" style="margin-top:5px"></div>
          </div>` : ''}
        ${
          isMicroVisible(settings, 'daily', 'timeline')
            ? (displayMode === 'calendar'
                ? (() => {
                    const [yr, mo] = calCursorMonth.split('-').map(Number);
                    const first = new Date(yr, mo - 1, 1);
                    const startDow = first.getDay();
                    const daysInMonth = new Date(yr, mo, 0).getDate();
                    const todayStr = new Date().toISOString().slice(0, 10);
                    const evByDay = new Map();
                    combined.forEach((e) => {
                      const d = (e.date || (e.startAt ? e.startAt.slice(0, 10) : '')).slice(0, 10);
                      if (!d) return;
                      if (!evByDay.has(d)) evByDay.set(d, []);
                      evByDay.get(d).push(e);
                    });
                    const cells = [];
                    for (let i = 0; i < startDow; i += 1) cells.push('<div class="mcal-cell is-empty"></div>');
                    for (let d = 1; d <= daysInMonth; d += 1) {
                      const dStr = `${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                      const list = evByDay.get(dStr) || [];
                      const sasInfo = getSasDayInfo(dStr);
                      const isToday = dStr === todayStr;
                      const isSel = dStr === calSelectedDay;
                      const isOff = sasInfo.inRange && sasInfo.events.some((x) => x.noSchool);
                      const dots = list.slice(0, 4).map((ev) => `<span class="mcal-dot" style="background:${esc(ev.calendarColor || '#0284c7')}" title="${esc(ev.title)}"></span>`).join('');
                      cells.push(`<button type="button" class="mcal-cell${isToday ? ' is-today' : ''}${isSel ? ' is-selected' : ''}${isOff ? ' is-off' : ''}" data-mcal-day="${dStr}" title="${esc(list.map((x) => x.title).join(' / ') || (isOff ? 'SAS 停課日' : dStr))}">
                        <span class="mcal-num tnum">${d}</span>
                        ${isOff ? '<span class="mcal-flag">休</span>' : ''}
                        <span class="mcal-dots">${dots}${list.length > 4 ? `<small>+${list.length - 4}</small>` : ''}</span>
                      </button>`);
                    }
                    const selList = (evByDay.get(calSelectedDay) || []).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
                    const selSas = getSasDayInfo(calSelectedDay);
                    return `<section class="card mcal-wrap" style="padding:12px">
                      <div class="mcal-hd">
                        <button type="button" class="sr-btn" id="mcalPrevBtn">‹ 上月</button>
                        <strong>${yr} 年 ${String(mo).padStart(2, '0')} 月</strong>
                        <div style="display:flex;gap:6px">
                          <button type="button" class="sr-btn" id="mcalTodayBtn">今天</button>
                          <button type="button" class="sr-btn" id="mcalNextBtn">下月 ›</button>
                        </div>
                      </div>
                      <div class="mcal-grid mcal-dow">
                        <span>SUN</span><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span>
                      </div>
                      <div class="mcal-grid">${cells.join('')}</div>
                      <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
                          <strong class="tnum">${esc(calSelectedDay)}</strong>
                          <span class="muted" style="font-size:12px">${selList.length} 筆行程</span>
                          ${selSas.events.map((s) => `<span class="tag">${esc(s.label)}</span>`).join('')}
                        </div>
                        <div class="puzzle-stack view-compact">
                          ${selList.length ? selList.map((e) => renderCard(e, isMicroVisible(settings, 'daily', 'routeMap'), false, readOnly)).join('') : '<p class="muted" style="margin:6px 0">此日期目前無行程。</p>'}
                        </div>
                      </div>
                    </section>`;
                  })()
                : `${events.length ? (() => {
                 const wkEn = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
                 const todayStr = new Date().toISOString().slice(0, 10);
                 const groups = new Map();
                 const sortedEvents = [...events].sort((a, b) => {
                   const da = (a.date || (a.startAt ? a.startAt.slice(0, 10) : '')).slice(0, 10) || '9999-99-99';
                   const db = (b.date || (b.startAt ? b.startAt.slice(0, 10) : '')).slice(0, 10) || '9999-99-99';
                   if (da !== db) return da.localeCompare(db);
                   return (a.time || '99:99').localeCompare(b.time || '99:99');
                 });
                 sortedEvents.forEach((e) => {
                   const dStr = (e.date || (e.startAt ? e.startAt.slice(0, 10) : '')).slice(0, 10) || '未定日期';
                   if (!groups.has(dStr)) groups.set(dStr, []);
                   groups.get(dStr).push(e);
                 });
                 return Array.from(groups.entries()).map(([dStr, list]) => {
                   const dt = dStr !== '未定日期' ? new Date(dStr + 'T00:00:00') : null;
                   const mmdd = dStr !== '未定日期' ? dStr.slice(5).replace('-', '/') : 'TBD';
                   const w = dt && !Number.isNaN(dt.getTime()) ? wkEn[dt.getDay()] : '';
                   const isToday = dStr === todayStr;
                   return `<div class="day-block">
                     <aside class="day-gutter${isToday ? ' is-today' : ''}">
                       <span class="dg-md tnum">${mmdd}</span>
                       ${w ? `<span class="dg-wk">${w}</span>` : ''}
                       ${isToday ? `<span class="dg-tag">TODAY</span>` : ''}
                     </aside>
                     <div class="puzzle-stack ${viewMode === 'compact' ? 'view-compact' : 'view-detail'}">
                       ${list.map((e) => renderCard(e, isMicroVisible(settings, 'daily', 'routeMap'), viewMode === 'detail', readOnly)).join('')}
                     </div>
                   </div>`;
                 }).join('');
               })() : '<div class="card"><p class="muted">此區間目前無行程資料。</p></div>'}`)
            : ''
        }
        </div>
        ${isMicroVisible(settings, 'daily', 'routeMap') ? `
          <section class="card trip-route-card" data-block-id="routeMap" data-block-label="路線地圖" aria-label="行程路線與地點地圖">
            <div class="trip-route-hd">
              <div>
                <h3 style="margin:0;font-size:15px">🗺️ 行程路線與地點地圖</h3>
                <div class="muted" style="font-size:11.5px;margin-top:2px">依目前載入行程自動標記編號與虛線路徑</div>
              </div>
              <div id="tripRouteZoomBtns" style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="sr-btn active" data-route-zoom="all">🌏 全部行程</button>
              </div>
            </div>
            <div id="tripRouteMap"><div style="padding:130px 14px;text-align:center;color:var(--muted);font-size:12.5px">滑動至此自動載入互動地圖…</div></div>
          </section>
        ` : ''}
      </div>
      <aside class="desk-inspector-col" data-layout-col="right">
        <div id="v25DeskInspector" class="desk-inspector-card card" data-block-id="inspector" data-block-label="行程檢視器" data-packing-summary="${esc(packing.length ? packing.join('、') : '尚無必帶物品')}" data-trash-count="${trashCount || 0}"></div>
        ${!readOnly && hiddenEvents.length ? `
          <div id="hiddenEventsPanel" class="card" style="padding:12px 14px">
            <button type="button" id="hiddenPanelToggleBtn" aria-expanded="false" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;background:none;border:0;padding:2px 0;color:inherit;font:inherit;font-weight:700;font-size:13.5px;cursor:pointer;text-align:left">
              <span><span id="hiddenPanelChev">▸</span> 👁️ 已隱藏項目（${hiddenEvents.length}）— 不影響原行事曆</span>
            </button>
            <div id="hiddenPanelBody" class="hidden" style="display:grid;gap:6px;margin-top:8px">
              ${hiddenEvents.map((he) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;padding:6px 8px;border-radius:10px;background:rgba(15,23,42,0.06)">
                  <span>${esc(he.date || '')} ${esc(he.title)}</span>
                  <button type="button" class="sr-btn action-unhide-btn" data-id="${esc(he.id)}">恢復顯示</button>
                </div>`).join('')}
            </div>
          </div>
        ` : ''}
      </aside>
    </div>
  `;

  const calUnionBar = mountEl.querySelector('#calCategoryUnionBar');
  if (calUnionBar) {
    calUnionBar.addEventListener('click', (e) => {
      const coreBtn = e.target.closest('[data-cal-core]');
      if (coreBtn) {
        e.stopPropagation();
        localStorage.setItem('life_cal_union_filters_v1', '[]');
        localStorage.setItem('life_cal_show_thirdparty_v1', '0');
        renderDailyTab(mountEl, cacheData, settings, keyword);
        return;
      }
      const allBtn = e.target.closest('[data-cal-all]');
      if (allBtn) {
        e.stopPropagation();
        localStorage.setItem('life_cal_union_filters_v1', '[]');
        localStorage.setItem('life_cal_show_thirdparty_v1', '1');
        renderDailyTab(mountEl, cacheData, settings, keyword);
        return;
      }
      const tpBtn = e.target.closest('[data-cal-toggle-tp]');
      if (tpBtn) {
        e.stopPropagation();
        localStorage.setItem('life_cal_show_thirdparty_v1', tpBtn.dataset.calToggleTp === '1' ? '1' : '0');
        renderDailyTab(mountEl, cacheData, settings, keyword);
        return;
      }
      const chip = e.target.closest('[data-cal-name]');
      if (chip) {
        e.stopPropagation();
        const name = chip.dataset.calName;
        const next = new Set(selectedCalSet);
        if (next.has(name)) next.delete(name);
        else next.add(name);
        localStorage.setItem('life_cal_union_filters_v1', JSON.stringify([...next]));
        renderDailyTab(mountEl, cacheData, settings, keyword);
      }
    });
  }

  mountEl.querySelector('#openTokenSettingsBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof window.__openTokenSettings === 'function') window.__openTokenSettings();
  });

  mountEl.querySelector('#calRangeMenuBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = mountEl.querySelector('#calRangeMenuPop');
    if (pop) {
      const willOpen = pop.classList.contains('hidden');
      pop.classList.toggle('hidden', !willOpen);
      e.currentTarget.setAttribute('aria-expanded', String(willOpen));
    }
  });
  mountEl.querySelectorAll('[data-cal-mode]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = { ...calRange, mode: btn.dataset.calMode };
      saveCalendarRange(next);
      renderDailyTab(mountEl, cacheData, settings, mountEl.querySelector('#tab-search-input')?.value || keyword);
    });
  });
  mountEl.querySelector('#calStartDate')?.addEventListener('change', (e) => {
    saveCalendarRange({ ...calRange, mode: 'custom', startDate: e.target.value });
    renderDailyTab(mountEl, cacheData, settings, mountEl.querySelector('#tab-search-input')?.value || keyword);
  });
  mountEl.querySelector('#calEndDate')?.addEventListener('change', (e) => {
    saveCalendarRange({ ...calRange, mode: 'custom', endDate: e.target.value });
    renderDailyTab(mountEl, cacheData, settings, mountEl.querySelector('#tab-search-input')?.value || keyword);
  });
  mountEl.querySelectorAll('[data-daily-view]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      localStorage.setItem('life_daily_display_mode', btn.dataset.dailyView);
      renderDailyTab(mountEl, cacheData, settings, mountEl.querySelector('#tab-search-input')?.value || keyword);
    });
  });
  const shiftMonth = (delta) => {
    const [yr, mo] = calCursorMonth.split('-').map(Number);
    const nd = new Date(yr, mo - 1 + delta, 1);
    localStorage.setItem('life_daily_cal_month', `${nd.getFullYear()}-${String(nd.getMonth() + 1).padStart(2, '0')}`);
    renderDailyTab(mountEl, cacheData, settings, mountEl.querySelector('#tab-search-input')?.value || keyword);
  };
  mountEl.querySelector('#mcalPrevBtn')?.addEventListener('click', (e) => { e.stopPropagation(); shiftMonth(-1); });
  mountEl.querySelector('#mcalNextBtn')?.addEventListener('click', (e) => { e.stopPropagation(); shiftMonth(1); });
  mountEl.querySelector('#mcalTodayBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const t = new Date().toISOString().slice(0, 10);
    localStorage.setItem('life_daily_cal_month', t.slice(0, 7));
    localStorage.setItem('life_daily_cal_day', t);
    renderDailyTab(mountEl, cacheData, settings, mountEl.querySelector('#tab-search-input')?.value || keyword);
  });
  mountEl.querySelectorAll('[data-mcal-day]').forEach((cell) => {
    cell.addEventListener('click', (e) => {
      e.stopPropagation();
      localStorage.setItem('life_daily_cal_day', cell.dataset.mcalDay);
      renderDailyTab(mountEl, cacheData, settings, mountEl.querySelector('#tab-search-input')?.value || keyword);
    });
  });
  const toggleHiddenPanel = (forceOpen = null) => {
    const body = mountEl.querySelector('#hiddenPanelBody');
    const btn = mountEl.querySelector('#hiddenPanelToggleBtn');
    const chev = mountEl.querySelector('#hiddenPanelChev');
    if (!body || !btn) return;
    const willOpen = forceOpen === null ? body.classList.contains('hidden') : Boolean(forceOpen);
    body.classList.toggle('hidden', !willOpen);
    btn.setAttribute('aria-expanded', String(willOpen));
    if (chev) chev.textContent = willOpen ? '▾' : '▸';
  };
  mountEl.querySelector('#hiddenPanelToggleBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleHiddenPanel();
  });
  mountEl.querySelector('#jumpHiddenBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const panel = mountEl.querySelector('#hiddenEventsPanel');
    if (panel) {
      toggleHiddenPanel(true);
      panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
  mountEl.querySelector('#sasQuickCompareBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    let drawer = document.getElementById('sasQuickCompareDrawer');
    if (drawer) { drawer.remove(); return; }
    let yr = localStorage.getItem('life_sas_cal_year') || '2026-27';
    let filter = 'off'; // 'all' | 'off' | 'inservice' | 'conf'
    drawer = document.createElement('div');
    drawer.id = 'sasQuickCompareDrawer';
    drawer.className = 'v25-modal-backdrop';
    drawer.style.zIndex = '80';
    const renderSasDrawer = () => {
      const cal = SAS_CALENDARS[yr] || SAS_CALENDARS['2026-27'];
      const rows = cal.events.filter((ev) => {
        if (filter === 'all') return true;
        if (filter === 'off') return ev.noSchool;
        return ev.kind === filter;
      });
      drawer.innerHTML = `
        <div class="v25-modal" style="width:min(520px,96vw)" role="dialog" aria-label="SAS 學校行事曆快速對照">
          <div class="v25-modal-head">
            <strong style="font-size:1rem">🏫 SAS 行事曆對照（${esc(cal.label)}）</strong>
            <button type="button" id="sasDrawerCloseBtn" class="icon-btn" aria-label="關閉">✕</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            ${Object.keys(SAS_CALENDARS).map((k) => `<button type="button" class="sr-btn ${k === yr ? 'active' : ''}" data-sasd-yr="${k}">${esc(SAS_CALENDARS[k].label)}</button>`).join('')}
            <button type="button" class="sr-btn" id="sasJumpFullTabBtn" style="margin-left:auto">開啟完整頁 ↗</button>
          </div>
          <div class="chips">
            ${[['off', '停課／長假'], ['inservice', '師資進修'], ['conf', '家長會'], ['all', '全部']].map(([k, lbl]) => `<button type="button" class="sr-btn chip ${k === filter ? 'active' : ''}" data-sasd-flt="${k}">${lbl}</button>`).join('')}
          </div>
          <div style="display:grid;gap:6px;max-height:56vh;overflow-y:auto;padding-right:2px">
            ${rows.map((ev) => `
              <div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:10px;background:rgba(15,23,42,0.05);border-left:4px solid ${ev.noSchool ? '#dc2626' : '#4f46e5'}">
                <span class="mono" style="font-size:11.5px;font-weight:800;white-space:nowrap;min-width:108px">${esc(ev.start === ev.end ? ev.start.slice(5) : `${ev.start.slice(5)}~${ev.end.slice(5)}`)}</span>
                <span style="flex:1;font-size:12.5px;font-weight:600">${esc(ev.label)}</span>
                ${ev.noSchool ? '<span style="font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;background:#fee2e2;color:#991b1b">停課</span>' : ''}
              </div>
            `).join('') || '<p class="muted">目前篩選無項目。</p>'}
          </div>
        </div>`;
      drawer.querySelector('#sasDrawerCloseBtn')?.addEventListener('click', () => drawer.remove());
      drawer.querySelector('#sasJumpFullTabBtn')?.addEventListener('click', () => {
        localStorage.setItem('life_toolkit_subtab', 'schoolCal');
        drawer.remove();
        document.querySelector('#bnavBar button[data-tab="toolkit"]')?.click();
      });
      drawer.querySelectorAll('[data-sasd-yr]').forEach((b) => b.addEventListener('click', () => {
        yr = b.dataset.sasdYr;
        localStorage.setItem('life_sas_cal_year', yr);
        renderSasDrawer();
      }));
      drawer.querySelectorAll('[data-sasd-flt]').forEach((b) => b.addEventListener('click', () => {
        filter = b.dataset.sasdFlt;
        renderSasDrawer();
      }));
    };
    drawer.addEventListener('click', (ev) => { if (ev.target === drawer) drawer.remove(); });
    document.body.appendChild(drawer);
    renderSasDrawer();
  });

  // Outside-click collapse for .puzzle-card is handled centrally in app.js with visual-anchor scroll-lock

  // 行程路線與地點地圖（IntersectionObserver 懶載入 Leaflet）
  const routeMapEl = mountEl.querySelector('#tripRouteMap');
  if (routeMapEl) {
    const initRouteMap = () => {
      ensureLeaflet().then((ok) => {
        if (!ok || !window.L) {
          routeMapEl.innerHTML = '<div style="padding:120px 14px;text-align:center;color:var(--muted);font-size:12.5px">離線模式：無法載入互動地圖磚圖，請使用卡片內 Google / Apple 地圖連結。</div>';
          return;
        }
        const L = window.L;
        routeMapEl.innerHTML = '';
        const pts = [];
        events.forEach((ev, idx) => {
          const coords = resolveLocationCoords(ev.location || ev.title, ev);
          if (coords) {
            pts.push({ idx: idx + 1, evId: ev.id, title: ev.title, loc: ev.location || ev.title, date: ev.date || '', coords });
          }
        });
        const map = L.map(routeMapEl, {
          scrollWheelZoom: true,
          touchZoom: true,
          dragging: true,
          doubleClickZoom: true,
          boxZoom: true
        }).setView(pts[0]?.coords || [35.68, 139.76], pts.length ? 6 : 4);
        ['pointerdown', 'mousedown', 'click', 'wheel'].forEach((evt) => {
          routeMapEl.addEventListener(evt, (ev) => ev.stopPropagation(), { passive: evt === 'wheel' });
        });
        addBaseTileLayer(L, map);
        const focusCardByEvId = (evId) => {
          const card = mountEl.querySelector(`.puzzle-card[data-ev-id="${CSS.escape(String(evId))}"]`);
          if (!card) return;
          mountEl.querySelectorAll('.puzzle-card.is-active').forEach((c) => c.classList.remove('is-active'));
          card.classList.add('is-active');
          mountEl.querySelectorAll('.puzzle-card.is-open').forEach((c) => { if (c !== card) c.classList.remove('is-open'); });
          card.classList.add('is-open');
          if (typeof window.__syncDeskInspector === 'function') window.__syncDeskInspector(card);
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
        const markers = [];
        const markerByEvId = new Map();
        pts.forEach((pt, i) => {
          const icon = L.divIcon({
            className: 'route-num-pin',
            html: `<div style="width:24px;height:24px;border-radius:999px;background:#0284c7;color:#fff;font:800 11px/24px system-ui;text-align:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)">${i + 1}</div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12]
          });
          const m = L.marker(pt.coords, { icon }).addTo(map)
            .bindTooltip(`${i + 1}. ${esc(pt.title)}${pt.date ? ' · ' + esc(pt.date.slice(5)) : ''}`, { direction: 'top', offset: [0, -10] })
            .bindPopup(`<b>${i + 1}. ${esc(pt.title)}</b><br><span style="font-size:11px;color:#475569">${esc(pt.loc)}${pt.date ? ' · ' + esc(pt.date) : ''}</span>`);
          m.on('click', () => {
            m.openPopup();
          });
          markers.push({ marker: m, pt });
          markerByEvId.set(String(pt.evId), { marker: m, pt });
        });
        window.__focusRouteMapByEvId = (evId) => {
          const hit = markerByEvId.get(String(evId));
          if (!hit) return;
          map.invalidateSize();
          map.panTo(hit.pt.coords, { animate: true });
          hit.marker.openPopup();
        };
        if (pts.length >= 2) {
          L.polyline(pts.map((p) => p.coords), { color: '#0284c7', weight: 3, dashArray: '6 6', opacity: 0.85 }).addTo(map);
        }
        if (pts.length) {
          const bounds = L.latLngBounds(pts.map((p) => p.coords));
          map.fitBounds(bounds, { padding: [28, 28], maxZoom: 13 });
        }
        // 動態產生區域快速縮放按鈕
        const zoomWrap = mountEl.querySelector('#tripRouteZoomBtns');
        if (zoomWrap && pts.length) {
          const regions = [];
          const seen = new Set();
          pts.forEach((p, idx) => {
            const label = p.loc.split(/[\s,→]+/)[0].slice(0, 8);
            if (label && !seen.has(label) && regions.length < 5) {
              seen.add(label);
              regions.push({ label, coords: p.coords, markerIdx: idx, evId: p.evId });
            }
          });
          zoomWrap.innerHTML = `<button type="button" class="sr-btn active" data-route-zoom="all">🌏 全部行程</button>` +
            regions.map((r, ri) => `<button type="button" class="sr-btn" data-route-zoom="${ri}">📍 ${esc(r.label)}</button>`).join('');
          zoomWrap.querySelectorAll('[data-route-zoom]').forEach((zb) => {
            zb.addEventListener('click', () => {
              zoomWrap.querySelectorAll('[data-route-zoom]').forEach((b) => b.classList.remove('active'));
              zb.classList.add('active');
              const val = zb.dataset.routeZoom;
              map.invalidateSize();
              if (val === 'all' && pts.length) {
                map.flyToBounds(L.latLngBounds(pts.map((p) => p.coords)), { padding: [28, 28], maxZoom: 13, duration: 0.45 });
              } else {
                const target = regions[Number(val)];
                if (target) {
                  map.flyTo(target.coords, 13, { duration: 0.45 });
                  markers[target.markerIdx]?.marker?.openPopup();
                  focusCardByEvId(target.evId);
                }
              }
            });
          });
        }
      });
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((ents) => {
        if (ents.some((e) => e.isIntersecting)) {
          io.disconnect();
          initRouteMap();
        }
      }, { rootMargin: '120px' });
      io.observe(routeMapEl);
    } else {
      initRouteMap();
    }
  }
}

const BUILTIN_L3_FALLBACK = {
  'L3-202701-madarao-ski': [
    { id: 'fb-m-1', type: 'flight', title: '長榮航空 BR198 TPE T2 → NRT T1', startAt: '2026-12-30T08:50:00+08:00', code: 'BR198', location: '桃園國際機場 T2 → 成田國際機場 T1', visibility: 'shared' },
    { id: 'fb-m-2', type: 'transit', title: 'WILLER EXPRESS 巴士', startAt: '2026-12-30T15:40:00+09:00', code: 'WK8207', location: '斑尾高原', visibility: 'shared' },
    { id: 'fb-m-3', type: 'stay', title: '斑尾高原飯店 Check-in', startAt: '2026-12-30T18:00:00+09:00', bookingRef: '45188422', location: 'Madarao Kogen Hotel', visibility: 'shared' },
    { id: 'fb-m-4', type: 'task', title: '雪具店租借裝備', startAt: '2026-12-31T08:30:00+09:00', location: '斑尾高原雪具中心', visibility: 'shared' },
    { id: 'fb-m-5', type: 'dining', title: '飯店雪場餐廳晚餐', startAt: '2026-12-31T18:30:00+09:00', location: '斑尾高原餐廳', visibility: 'shared' },
    { id: 'fb-m-6', type: 'transit', title: '北陸新幹線 飯山 → 東京', startAt: '2027-01-06T14:15:00+09:00', code: 'Hakutaka 560', location: '飯山駅', visibility: 'shared' },
    { id: 'fb-m-7', type: 'flight', title: '長榮航空 BR195 NRT T1 → TPE T2', startAt: '2027-01-08T20:20:00+09:00', code: 'BR195', location: '成田國際機場 T1 → 桃園國際機場 T2', visibility: 'shared' },
    { id: 'fb-m-8', type: 'flight', title: '長榮航空 BR215 TPE T2 → SIN T3', startAt: '2027-01-10T09:35:00+08:00', code: 'BR215', location: '桃園國際機場 T2 → 新加坡樟宜機場 T3', visibility: 'shared' }
  ],
  'L3-202702-kl-bbcc': [
    { id: 'fb-k-1', type: 'stay', title: '吉隆坡 BBCC 飯店入住', startAt: '2027-02-18T15:00:00+08:00', bookingRef: 'KL-BBCC-01', location: 'Mitsui Shopping Park LaLaport BBCC', visibility: 'shared' },
    { id: 'fb-k-2', type: 'dining', title: '亞羅街夜市美食', startAt: '2027-02-19T19:00:00+08:00', location: 'Jalan Alor', visibility: 'shared' },
    { id: 'fb-k-3', type: 'task', title: '雙子星塔觀景', startAt: '2027-02-20T10:30:00+08:00', location: 'Petronas Twin Towers', visibility: 'shared' }
  ]
};

const BUILTIN_EXPLORE_SPOTS = [
  { name: '成田國際機場 (NRT)', cat: 'transit', packTitle: '推薦探索', date: '2026-12-30', backupLocation: '羽田機場 (HND)' },
  { name: 'Madarao Kogen Hotel 斑尾高原飯店', cat: 'stay', packTitle: '推薦探索', date: '2026-12-30', backupLocation: '飯山站周邊商旅' },
  { name: '斑尾高原雪具中心', cat: 'spot', packTitle: '推薦探索', date: '2026-12-31', backupLocation: 'Shirakaba Rental' },
  { name: '三井 LaLaport BBCC', cat: 'spot', packTitle: '推薦探索', date: '2027-02-18', backupLocation: 'Pavilion KL' },
  { name: 'Jalan Alor 亞羅街夜市', cat: 'dining', packTitle: '推薦探索', date: '2027-02-19', backupLocation: 'Lot 10 十號胡同' }
];

let selectedL3PackId = '';
let exploreCategory = 'all';

function isCompanionRole(settings) {
  return document.documentElement.dataset.role === 'companion' || settings?.role === 'companion';
}

function isEventAllowed(ev, companion, micro) {
  if (!ev) return false;
  if (companion && (ev.private === true || ev.visibility === 'private' || ev.role === 'decider')) {
    return false;
  }
  const t = ev.type || 'task';
  if (micro && Object.prototype.hasOwnProperty.call(micro, t) && micro[t] === false) {
    return false;
  }
  return true;
}

/* v32.8: Removed dead legacy renderTripTab (consolidated into daily + packs) */

function getCategoryVectorSvg(cat) {
  const map = {
    transit: '🚆',
    stay: '🏨',
    dining: '🍽️',
    spot: '📍'
  };
  const icon = map[cat] || '📍';
  return `<div style="width:44px;height:44px;border-radius:10px;background:var(--blue-soft);color:var(--blue);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0">${icon}</div>`;
}

function normalizeExploreCat(type) {
  if (type === 'transit') return 'transit';
  if (type === 'stay') return 'stay';
  if (type === 'dining') return 'dining';
  return 'spot';
}

export async function renderExploreTab(mountEl, cacheData, settings, keyword = '', renderToken = null) {
  try {
    mountEl.innerHTML = `<div class="card"><p class="muted">彙整探索地點中…</p></div>`;
    const companion = isCompanionRole(settings);
    const micro = getMicroModules();
    const registry = await loadPackRegistry();
    if (renderToken !== null && mountEl.dataset.renderToken !== String(renderToken)) return;
    const rawEnabled = getEnabledPackIds(registry);
    const enabledIds = rawEnabled instanceof Set ? rawEnabled : new Set(Array.isArray(rawEnabled) ? rawEnabled : []);
    const activePacks = (registry.packs || []).filter((p) => enabledIds.has(p.id));

  const collected = [];
  for (const p of activePacks) {
    try {
      const res = await fetch(`./${p.file}`, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      const events = Array.isArray(data) ? data : (Array.isArray(data.events) ? data.events : []);
      const spots = Array.isArray(data.spots) ? data.spots : [];
      for (const ev of [...events, ...spots]) {
        if (!isEventAllowed(ev, companion, micro)) continue;
        const locName = ev.location || ev.title;
        if (!locName) continue;
        collected.push({
          name: locName,
          cat: normalizeExploreCat(ev.type),
          packTitle: p.title || p.id,
          date: ev.startAt ? ev.startAt.slice(0, 10) : '',
          backupLocation: ev.backupLocation || '',
          image: ev.image || ev.img || ''
        });
      }
    } catch (_) {}
  }

  for (const s of adaptExploreSpots(cacheData)) {
    if (!isEventAllowed(s, companion, micro)) continue;
    const locName = s.location || s.title;
    if (!locName) continue;
    collected.push({
      name: locName,
      cat: normalizeExploreCat(s.type),
      packTitle: '探索推薦',
      date: '',
      backupLocation: s.backupLocation || '',
      image: s.image || ''
    });
  }

  for (const b of BUILTIN_EXPLORE_SPOTS) {
    collected.push({ ...b, image: '' });
  }

  for (const custom of getStoredList('exploreCustom', [])) {
    if (!custom || !custom.name) continue;
    collected.push({
      name: custom.name,
      cat: normalizeExploreCat(custom.cat || 'spot'),
      packTitle: custom.packTitle || '手動 / 匯入推薦',
      date: custom.date || '',
      backupLocation: custom.backupLocation || '',
      image: custom.image || ''
    });
  }

  // 非本地（排除竹北 / 新加坡）地緣智慧分析
  const readOnly = isReadOnlyMode();
  const nonLocalKeywords = Array.from(new Set(
    (cacheData?.rollingTrips || [])
      .map((t) => (t.location || '').trim())
      .filter((loc) => loc && !/竹北|zhubei|新加坡|singapore/i.test(loc))
  ));

  const dedupMap = new Map();
  for (const item of collected) {
    const key = item.name.trim().toLowerCase();
    if (!dedupMap.has(key)) dedupMap.set(key, item);
  }

  const kw = (keyword || '').trim().toLowerCase();
  const items = Array.from(dedupMap.values()).filter((it) => {
    if (exploreCategory !== 'all' && it.cat !== exploreCategory) return false;
    if (!kw) return true;
    return `${it.name} ${it.packTitle} ${it.backupLocation}`.toLowerCase().includes(kw);
  });

  const cats = [
    { id: 'all', label: '全部' },
    { id: 'transit', label: '交通' },
    { id: 'stay', label: '住宿' },
    { id: 'dining', label: '餐飲' },
    { id: 'spot', label: '購物／景點' }
  ];

  if (renderToken !== null && mountEl.dataset.renderToken !== String(renderToken)) return;

  const folderMeta = [
    { cat: 'transit', title: '🚆 交通樞紐', cls: 'ec-transit', color: '#0d9488' },
    { cat: 'stay', title: '🏨 住宿飯店', cls: 'ec-stay', color: '#7c3aed' },
    { cat: 'dining', title: '🍽️ 精選餐飲', cls: 'ec-dining', color: '#ea580c' },
    { cat: 'spot', title: '🛍️ 購物與景點', cls: 'ec-spot', color: '#0284c7' }
  ];

  const groupedHtml = folderMeta.map((g) => {
    const groupItems = items.filter((it) => it.cat === g.cat);
    if (!groupItems.length) return '';
    return `
      <div class="exp-folder" data-fcat="${g.cat}">
        <div class="exp-folder-hd ${g.cls}" role="button" tabindex="0" aria-expanded="true">
          <span>${g.title} <span style="opacity:.82;font-size:12px">(${groupItems.length})</span></span>
          <span class="exp-fchev">▾</span>
        </div>
        <div class="exp-folder-body">
          ${groupItems.map((it) => {
            const idx = items.indexOf(it);
            const q = encodeURIComponent(it.name);
            const gUrl = `https://www.google.com/maps/search/?api=1&query=${q}`;
            const aUrl = `https://maps.apple.com/?q=${q}`;
            const imgHtml = it.image
              ? `<img src="${esc(it.image)}" alt="${esc(it.name)}" style="width:42px;height:42px;border-radius:10px;object-fit:cover;flex-shrink:0" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><div style="display:none">${getCategoryVectorSvg(it.cat)}</div>`
              : getCategoryVectorSvg(it.cat);
            return `
              <article class="exp-item" data-cat="${esc(it.cat)}" data-exp-idx="${idx}">
                <div class="exp-row-top">
                  <div style="display:flex;gap:0.65rem;align-items:center;min-width:0;flex:1">
                    ${imgHtml}
                    <div style="min-width:0;flex:1">
                      <div class="exp-row-title">${esc(it.name)}</div>
                      <div class="exp-row-sub">${esc(it.packTitle)}${it.date ? ` · ${esc(it.date)}` : ''}</div>
                    </div>
                  </div>
                  <span class="tag tag-shared">主案</span>
                </div>
                <div class="exp-item-expand">
                  <div class="exp-item-expand-inner">
                    ${it.backupLocation ? `<div class="trip-note" style="margin:6px 0 4px">備案：${esc(it.backupLocation)}</div>` : ''}
                    <div class="card-actions" style="margin-top:8px">
                      <a href="${gUrl}" target="_blank" rel="noopener noreferrer" class="btn map-nav">📍 ${it.cat === 'stay' ? '飯店地圖' : it.cat === 'dining' ? '餐廳地圖' : it.cat === 'transit' ? '車站地圖' : '景點地圖'}</a>
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');

  mountEl.innerHTML = `
    <div class="card" style="margin-bottom:10px;padding:12px 14px;display:grid;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <div style="font-size:12.5px">
          <strong>🧭 地緣智慧推薦</strong>
          <span class="muted">（排除竹北／新加坡）：${nonLocalKeywords.length ? esc(nonLocalKeywords.join('、')) : '已彙整預設日本／旅遊熱點'}</span>
        </div>
        ${!readOnly ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" id="expAddToggleBtn" class="sr-btn active">＋ 新增地點</button>
            <button type="button" id="expImportBtn" class="sr-btn">📂 匯入</button>
            <button type="button" id="expExportBtn" class="sr-btn">💾 備份匯出</button>
          </div>
        ` : ''}
      </div>
      ${!readOnly ? `
        <div id="expAddPanel" class="hidden" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;padding:10px;border-radius:14px;background:rgba(14,165,233,0.08)">
          <input id="expNameIn" type="text" placeholder="地點名稱（如 銀座一蘭拉麵）" style="padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
          <select id="expCatIn" style="padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1">
            <option value="dining">🍽️ 餐飲</option>
            <option value="spot">🛍️ 購物／景點</option>
            <option value="stay">🏨 住宿</option>
            <option value="transit">🚆 交通</option>
          </select>
          <input id="expBackupIn" type="text" placeholder="備案店家或備註（選填）" style="padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
          <button type="button" id="expSaveNewBtn" class="sr-btn active">🔒 驗證並加入</button>
        </div>
      ` : ''}
    </div>
    <input id="exploreSearchInput" class="search-bar" type="search" placeholder="搜尋地點名稱、旅程或備案..." value="${esc(keyword)}" />
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin:0.6rem 0">
      ${cats.map((c) => `<button type="button" class="sr-btn ${exploreCategory === c.id ? 'active' : ''}" data-exp-cat="${c.id}">${c.label}</button>`).join('')}
    </div>
    <div class="exp-layout">
      <div class="exp-map-box" id="expMapBox">
        <div class="exp-map-hd">
          <div class="exp-legend">
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:99px;background:#0d9488"></i> 交通</span>
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:99px;background:#7c3aed"></i> 住宿</span>
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:99px;background:#ea580c"></i> 餐飲</span>
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:99px;background:#0284c7"></i> 景點</span>
          </div>
          <button type="button" id="btnMapCollapse" class="exp-map-toggle">收合地圖 ▴</button>
        </div>
        <div id="exploreMap"><div style="padding:75px 14px;text-align:center;color:var(--muted);font-size:12px">載入探索地圖中…</div></div>
      </div>
      <div class="exp-list">
        ${items.length === 0 ? `<div class="card"><p class="muted">目前無符合條件的地點。</p></div>` : groupedHtml}
      </div>
    </div>
  `;

  // ResizeObserver 動態寫入 --explore-map-offset
  const mapBox = mountEl.querySelector('#expMapBox');
  const updateExploreOffset = () => {
    const root = document.documentElement;
    if (!mapBox || root.getAttribute('data-tab') !== 'explore' || window.innerWidth >= 860) {
      root.style.removeProperty('--explore-map-offset');
      return;
    }
    const rect = mapBox.getBoundingClientRect();
    root.style.setProperty('--explore-map-offset', `${Math.round(rect.top + rect.height + 8)}px`);
  };
  if (mapBox && 'ResizeObserver' in window) {
    const ro = new ResizeObserver(updateExploreOffset);
    ro.observe(mapBox);
    updateExploreOffset();
  }

  // 手機版收合 / 展開地圖按鈕
  const collapseBtn = mountEl.querySelector('#btnMapCollapse');
  collapseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isMini = mapBox.classList.toggle('is-mini');
    collapseBtn.textContent = isMini ? '展開地圖 ▾' : '收合地圖 ▴';
    updateExploreOffset();
  });

  // 三軌並行：手動新增 / 匯入 / 匯出
  mountEl.querySelector('#expAddToggleBtn')?.addEventListener('click', () => {
    mountEl.querySelector('#expAddPanel')?.classList.toggle('hidden');
  });
  mountEl.querySelector('#expSaveNewBtn')?.addEventListener('click', async () => {
    const auth = await requirePin('新增探索推薦地點');
    if (!auth.ok) return;
    const name = mountEl.querySelector('#expNameIn')?.value.trim();
    if (!name) return alert('請輸入地點名稱');
    const customList = getStoredList('exploreCustom', []);
    customList.unshift({
      name,
      cat: mountEl.querySelector('#expCatIn')?.value || 'spot',
      backupLocation: mountEl.querySelector('#expBackupIn')?.value.trim() || '',
      packTitle: '手動新增'
    });
    setStoredList('exploreCustom', customList);
    renderExploreTab(mountEl, cacheData, settings, mountEl.querySelector('#exploreSearchInput')?.value || keyword);
  });
  mountEl.querySelector('#expExportBtn')?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' }));
    a.download = 'explore-spots.json';
    a.click();
  });
  mountEl.querySelector('#expImportBtn')?.addEventListener('click', async () => {
    const auth = await requirePin('匯入探索推薦地點');
    if (!auth.ok) return;
    const raw = window.prompt('請貼上地點 JSON 陣列或 CSV（首列含 name,cat,backupLocation）：');
    if (!raw) return;
    try {
      let imported = [];
      if (raw.trim().startsWith('[') || raw.trim().startsWith('{')) {
        const parsed = JSON.parse(raw);
        imported = Array.isArray(parsed) ? parsed : (parsed.spots || []);
      } else {
        const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const headers = (lines[0] || '').split(',').map((h) => h.trim().toLowerCase());
        imported = lines.slice(1).map((line) => {
          const cols = line.split(',').map((c) => c.trim());
          const o = {};
          headers.forEach((h, i) => { o[h] = cols[i] || ''; });
          return { name: o.name || o.title, cat: o.cat || 'spot', backupLocation: o.backuplocation || o.note || '', packTitle: 'CSV 匯入' };
        }).filter((x) => x.name);
      }
      if (!imported.length) return alert('未解析到有效地點');
      const cur = getStoredList('exploreCustom', []);
      setStoredList('exploreCustom', [...imported, ...cur]);
      renderExploreTab(mountEl, cacheData, settings, mountEl.querySelector('#exploreSearchInput')?.value || keyword);
    } catch (err) {
      alert(`匯入失敗：${err.message}`);
    }
  });

  // 資料夾折疊
  mountEl.querySelectorAll('.exp-folder-hd').forEach((hd) => {
    hd.addEventListener('click', (e) => {
      e.stopPropagation();
      const folder = hd.closest('.exp-folder');
      const collapsed = folder?.classList.toggle('is-collapsed');
      hd.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
  });

  // 初始化探索 Leaflet 地圖與標記
  const expMarkers = new Map();
  let expLeafletMap = null;
  const exploreMapEl = mountEl.querySelector('#exploreMap');
  if (exploreMapEl) {
    ensureLeaflet().then((ok) => {
      if (!ok || !window.L) {
        exploreMapEl.innerHTML = '<div style="padding:75px 14px;text-align:center;color:var(--muted);font-size:12px">離線模式：無法載入地圖磚圖，請使用展開卡片內的地圖連結。</div>';
        return;
      }
      const L = window.L;
      exploreMapEl.innerHTML = '';
      const catColor = { transit: '#0d9488', stay: '#7c3aed', dining: '#ea580c', spot: '#0284c7' };
      const validPts = [];
      items.forEach((it, idx) => {
        const coords = resolveLocationCoords(it.name, it);
        if (coords) validPts.push({ idx, it, coords });
      });
      expLeafletMap = L.map(exploreMapEl, {
        scrollWheelZoom: true,
        touchZoom: true,
        dragging: true,
        doubleClickZoom: true,
        boxZoom: true
      }).setView(validPts[0]?.coords || [35.68, 139.76], validPts.length ? 6 : 4);
      ['pointerdown', 'mousedown', 'click', 'wheel'].forEach((evt) => {
        exploreMapEl.addEventListener(evt, (ev) => ev.stopPropagation(), { passive: evt === 'wheel' });
      });
      addBaseTileLayer(L, expLeafletMap);
      validPts.forEach(({ idx, it, coords }) => {
        const color = catColor[it.cat] || '#0284c7';
        const icon = L.divIcon({
          className: 'exp-dot-pin',
          html: `<div style="width:14px;height:14px;border-radius:999px;background:${color};border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.38)"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        });
        const marker = L.marker(coords, { icon }).addTo(expLeafletMap)
          .bindTooltip(`${esc(it.name)}`, { direction: 'top', offset: [0, -8] })
          .bindPopup(`<b>${esc(it.name)}</b><br><span style="font-size:11px;color:#475569">${esc(it.packTitle)}</span>`);
        marker.on('click', () => {
          marker.openPopup();
        });
        expMarkers.set(idx, { marker, coords });
      });
      if (validPts.length) {
        expLeafletMap.fitBounds(L.latLngBounds(validPts.map((p) => p.coords)), { padding: [26, 26], maxZoom: 13 });
      }
    });
  }

  // 點擊探索卡片展開並同步地圖縮放 + 開啟 Popup（原地錨點鎖定，絕不跳回表頭，且點選內部連結不收回）
  mountEl.querySelectorAll('.exp-item').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('a, button, input, select, textarea, label, .card-actions')) return;
      const beforeTop = card.getBoundingClientRect().top;
      const wasOpen = card.classList.contains('is-open');
      mountEl.querySelectorAll('.exp-item.is-open').forEach((el) => { if (el !== card) el.classList.remove('is-open'); });
      card.classList.toggle('is-open', !wasOpen);
      const afterTop = card.getBoundingClientRect().top;
      if (Math.abs(afterTop - beforeTop) > 1) {
        window.scrollBy(0, afterTop - beforeTop);
      }
      if (!wasOpen) {
        const idx = Number(card.dataset.expIdx);
        const entry = expMarkers.get(idx);
        if (entry && expLeafletMap) {
          expLeafletMap.invalidateSize();
          expLeafletMap.flyTo(entry.coords, 14, { duration: 0.45 });
          entry.marker.openPopup();
        }
      }
    });
  });

  initOutsideClickCollapse({
    container: mountEl,
    cardSelector: '.exp-item',
    openClass: 'is-open'
  });

  mountEl.querySelectorAll('[data-exp-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      exploreCategory = btn.dataset.expCat;
      renderExploreTab(mountEl, cacheData, settings, mountEl.querySelector('#exploreSearchInput')?.value || keyword);
    });
  });

  mountEl.querySelector('#exploreSearchInput')?.addEventListener('input', (e) => {
    renderExploreTab(mountEl, cacheData, settings, e.target.value);
  });
  } catch (err) {
    mountEl.innerHTML = `<div class="card"><p class="muted">載入探索與地圖時發生錯誤：${esc(err?.message || '未知錯誤')}</p></div>`;
  }
}

/* v32.8: Removed dead legacy renderSystemTab (consolidated into settings drawer) */

let mediaObserver = null;

function releaseDrawerMemory(drawer) {
  const img = drawer.querySelector('.qr-image');
  if (!img) return;
  if (img.src && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  img.removeAttribute('src');
  drawer.dataset.loaded = 'false';
}

export function setupMediaMemoryManager(rootEl) {
  if (mediaObserver) mediaObserver.disconnect();
  mediaObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting && !entry.target.classList.contains('hidden')) {
          releaseDrawerMemory(entry.target);
        }
      });
    },
    { rootMargin: '80px 0px' }
  );
  rootEl.querySelectorAll('.qr-drawer').forEach((d) => mediaObserver.observe(d));
}
