import { isMicroVisible, MODULE_PRESETS, detectActivePresetId } from './module-registry.js';
import { isReadOnlyMode, requirePin } from './core/pin-guard.js';
import { getStoredList, setStoredList } from './core/data-store.js';
import {
  adaptDailyEvents,
  adaptTripPacks,
  adaptReminders,
  adaptExploreSpots,
  extractPackingItems,
  getZeroAiBackdrop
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
  document.getElementById('closeFullscreenPassBtn').addEventListener('click', () => {
    const img = document.getElementById('fullscreenPassImg');
    if (img) {
      if (img.src && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
      img.removeAttribute('src');
      img.src = '';
    }
    modal.remove();
  });
}

if (typeof document !== 'undefined' && !window.__lteV22Bound) {
  window.__lteV22Bound = true;
  document.addEventListener('click', (e) => {
    const vmBtn = e.target.closest('[data-view-mode]');
    if (vmBtn) {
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
  const bgImg = (typeof window.resolveEventBanner === 'function')
    ? window.resolveEventBanner(item, calType)
    : './img/default-family.jpg';
  const catType = (() => {
    const cleanCat = String(item.category || '').replace(/^L\d-[^\s]+/i, '');
    const t = `${item.title || ''} ${item.type || ''} ${cleanCat}`.toLowerCase();
    if (/flight|eva|br\d+|長榮|航班|飛機|機票/.test(t)) return 'flight';
    if (/transfer|transport|bus|willer|shinkansen|van|交通|接送|巴士|客運|新幹線|高鐵/.test(t)) return 'transfer';
    if (/dining|food|ramen|sushi|餐廳|晚餐|午餐|下午茶|拉麵|燒肉|壽司/.test(t)) return 'dining';
    if (/stay|hotel|mimaru|住宿|飯店|民宿|check-in/.test(t)) return 'stay';
    if (/裝備|檢查|打包|行李|gear|packing|option/.test(t)) return 'option';
    if (/ski|madarao|滑雪|斑尾|雪具/.test(t)) return 'ski';
    if (/medical|clinic|dentist|醫療|診所|牙醫/.test(t)) return 'medical';
    if (/civic|戶政|公證|銀行|公務|證件/.test(t)) return 'civic';
    return calType === 'personal' ? 'civic' : 'family';
  })();
  const CAT_LABELS = {
    flight: '航班',
    transfer: '交通／接送',
    stay: '住宿',
    dining: '餐飲',
    ski: '滑雪',
    family: '家庭／拜訪',
    medical: '醫療',
    civic: '公務／證件',
    option: '裝備／備忘'
  };
  const catLabel = CAT_LABELS[catType] || '行程';
  const timeLabel = item.time || '全天';
  const isFallbackImg = bgImg.includes('default-visit.jpg') || bgImg.includes('default-family.jpg');

  return `
    <article class="puzzle-card p-node cal-type-${calType}" data-type="${catType}" data-cat-label="${esc(catLabel)}" data-ev-id="${esc(item.id)}" data-item-id="${esc(item.id)}" data-loc="${esc(item.location || '')}" data-date="${esc(item.date || '')}" data-time="${esc(timeLabel)}" data-note="${esc(item.note || '')}" data-url="${esc(item.url || item.officialUrl || '')}" data-tel="${esc(item.tel || item.phone || '')}" data-needs-media="${isFallbackImg ? '1' : '0'}" data-bg-index="${item.bgIndex || 0}">
      <div class="p-bg-img is-cover" style="background-image:url('${esc(bgImg)}')"></div>
      <div class="p-hd">
        <span class="c-ico-clean" title="${esc(catLabel)}" data-cat-tip="${esc(catLabel)}">${typeof window.getCategoryIconSvg === 'function' ? window.getCategoryIconSvg(item) : ''}<span class="ico-tip-bubble">${esc(catLabel)}</span></span>
        <div class="c-main">
          <div class="c-top">
            <span class="c-time tnum">${esc(timeLabel)}</span>
            <h3 class="c-title trip-title">${esc(item.title)}</h3>
          </div>
          ${item.note ? `<div class="c-pills"><span class="mpill">${esc(item.note)}</span></div>` : ''}
        </div>
      </div>
      <div class="puzzle-expand p-det">
        <div class="puzzle-expand-inner p-det-inner">
          <div class="trip-meta" style="margin-top:6px">
            ${calBadge}
            ${scopeTag}
            <span class="tag card-visual-badge">${esc(catLabel)}</span>
            ${item.location ? `<span class="tag">📌 ${esc(item.location)}</span>` : ''}
            ${item.category ? `<span class="tag">${esc(item.category)}</span>` : ''}
          </div>
          ${item.note ? `<p class="trip-note">${esc(item.note)}</p>` : ''}
          <div class="card-actions btn-row">
            ${mapHtml}
            ${urlHtml}
            ${telHtml}
        ${qrHtml}
        ${(hasPass || showQr) ? `<button class="btn booking action-pass-bigcard-btn" type="button" data-title="${esc(item.title)}" data-date="${esc(item.date || '')}" data-time="${esc(timeLabel)}" data-loc="${esc(item.location || '')}" data-note="${esc(item.note || '')}" data-url="${esc(item.url || item.officialUrl || '')}">🎫 票證大字卡</button>` : ''}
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
  return `<div id="wxInteractiveHost" class="card weather-widget" data-block-id="weather" data-block-label="天氣預報" style="margin-bottom:10px;padding:10px 14px"></div>`;
}

function renderPinnedReminderBanner(events, reminders) {
  const nextImportant = events.find((e) => /br\d+|送機|接機|班機|入住|雪/i.test(`${e.title} ${e.note || ''}`));
  const topReminder = reminders[0];
  if (!nextImportant && !topReminder) return '';
  const text = nextImportant
    ? `📌 近期重點：${nextImportant.date || ''} ${nextImportant.time || ''} ${nextImportant.title}`
    : `🔔 提醒：${topReminder.text || topReminder.title || ''}`;
  return `<div class="card pinned-reminder-banner" data-block-id="reminders" data-block-label="近期重點" style="border-left:4px solid #38bdf8;margin-bottom:10px;font-weight:700;font-size:13.5px">${esc(text)}</div>`;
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

export function renderDailyTab(mountEl, cacheData, settings, keyword = '') {
  const calRange = getCalendarRange(settings.rollingDays || 30);
  const readOnly = isReadOnlyMode();
  const companion = isCompanionRole(settings) || readOnly;
  const hiddenIds = getHiddenEventIds();
  const dailyList = adaptDailyEvents(cacheData);
  const mountedL3 = Object.entries(BUILTIN_L3_FALLBACK).flatMap(([packId, arr]) =>
    arr.map((ev) => ({
      id: ev.id,
      title: ev.title,
      date: ev.startAt ? ev.startAt.slice(0, 10) : '',
      time: ev.startAt ? ev.startAt.slice(11, 16) : '',
      location: ev.location || '',
      note: ev.code ? `代碼：${ev.code}` : '',
      scope: ev.visibility === 'private' ? 'private' : 'shared',
      calendarType: ev.calendarType || (ev.visibility === 'private' ? 'personal' : 'family'),
      category: packId
    }))
  );
  const allAccessible = [...dailyList, ...mountedL3].filter((e) => {
    if (companion && (e.scope === 'private' || e.calendarType === 'personal')) return false;
    return true;
  });
  const hiddenEvents = allAccessible.filter((e) => hiddenIds.has(e.id));
  const combined = allAccessible.filter((e) => {
    if (hiddenIds.has(e.id)) return false;
    if (!keyword) return true;
    return `${e.title} ${e.location} ${e.note}`.toLowerCase().includes(keyword.toLowerCase());
  });
  const viewMode = getViewMode();
  const isPassOrStayEvent = (e) => {
    const t = `${e.title || ''} ${e.type || ''} ${e.location || ''} ${e.note || ''}`.toLowerCase();
    if (/晚餐|午餐|早餐|餐廳|燒肉|拉麵|壽司|美食|dinner|lunch|dining|food|裝備|檢查|打包|露營/.test(t)) return false;
    return Boolean(
      e.qrUrl || e.bookingRef || e.code ||
      /代碼|br\d+|wk\d+|flight|eva|長榮|航班|機票|新幹線|shinkansen|willer|巴士|接送|飯店|住宿|check-in|mimaru|hotel|stay/.test(t)
    );
  };
  const rangedEvents = filterEventsByRange(combined, calRange);
  const events = viewMode === 'detail' ? rangedEvents.filter(isPassOrStayEvent) : rangedEvents;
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

  const toolkitMounted = settings?.modules?.toolkit?.mounted;
  const toolkitQuickHtml = toolkitMounted ? `
    <div class="toolkit-quick-bar">
      <button type="button" class="sr-btn chip toolkit-jump-btn" data-subtab="packing">🧳 行前行李</button>
      <button type="button" class="sr-btn chip toolkit-jump-btn" data-subtab="finance">💴 旅費分攤</button>
      <button type="button" class="sr-btn chip toolkit-jump-btn" data-subtab="shopping">🛍️ 採購清單</button>
      <button type="button" class="sr-btn chip toolkit-jump-btn" data-subtab="cards">🪪 旅途大字卡</button>
    </div>` : '';

  const activePresetId = detectActivePresetId(settings?.modules);

  const rangeText = calRange.mode === 'custom'
    ? `自訂區間`
    : calRange.mode === '7' ? '未來 7 天' : calRange.mode === '14' ? '未來 14 天' : '未來 30 天';

  mountEl.innerHTML = `
    ${readOnly ? '<div class="smart-mount-banner" style="border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.1)"><span>👁️ <strong>唯讀分享模式</strong>：已自動隱藏私人行程與所有修訂／設定按鈕</span></div>' : ''}
    ${smartBannerHtml}
    ${toolkitQuickHtml}
    ${isMicroVisible(settings, 'daily', 'weather') ? renderWeatherWidget() : ''}
    ${isMicroVisible(settings, 'daily', 'reminders') ? renderPinnedReminderBanner(events, reminders) : ''}

    <div class="cal-range-bar chips">
      <div class="mode-menu-wrap">
        <button type="button" id="calRangeMenuBtn" class="sr-btn chip active" aria-expanded="false" aria-haspopup="menu">📅 ${esc(rangeText)} ▾</button>
        <div id="calRangeMenuPop" class="mode-menu-pop hidden" role="menu" style="left:0;right:auto">
          <button type="button" class="mode-menu-item ${calRange.mode === '7' ? 'active' : ''}" data-cal-mode="7">1 週（7 天）</button>
          <button type="button" class="mode-menu-item ${calRange.mode === '14' ? 'active' : ''}" data-cal-mode="14">2 週（14 天）</button>
          <button type="button" class="mode-menu-item ${calRange.mode === '30' ? 'active' : ''}" data-cal-mode="30">4 週（30 天）</button>
          <button type="button" class="mode-menu-item ${calRange.mode === 'custom' ? 'active' : ''}" data-cal-mode="custom">自訂起訖日</button>
        </div>
      </div>
      <span style="margin-left:auto;display:inline-flex;gap:6px;flex-wrap:wrap;align-items:center">
        <button type="button" id="layoutEditToggleBtn" class="sr-btn chip decider-only">✎ 調整版面</button>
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
        <button type="button" class="sr-btn chip ${viewMode === 'detail' ? 'active' : ''}" data-view-mode="${viewMode === 'detail' ? 'compact' : 'detail'}">🎫 旅遊票證大字卡</button>
      </span>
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
        ${isMicroVisible(settings, 'daily', 'keywords') ? `
          <div class="search-wrap" style="margin-bottom:0.65rem">
            <input id="tab-search-input" class="search-bar" type="text" inputmode="search" autocomplete="off" placeholder="地區 / 分類關鍵詞篩選..." value="${esc(keyword)}" />
            <div id="quickFilterChips" class="chips" style="margin-top:6px"></div>
          </div>` : ''}
        ${
          isMicroVisible(settings, 'daily', 'timeline')
            ? `${events.length ? (() => {
                 const wkEn = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
                 const todayStr = new Date().toISOString().slice(0, 10);
                 const groups = new Map();
                 events.forEach((e) => {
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
               })() : '<div class="card"><p class="muted">此區間目前無行程資料。</p></div>'}`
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
        <div id="v25DeskInspector" class="desk-inspector-card card" data-block-id="inspector" data-block-label="行程檢視器"></div>
        <div class="card" data-block-id="fx" data-block-label="多幣別速算" style="padding:12px 14px">
          <h3 style="margin-bottom:8px">💱 多幣別即時速算</h3>
          <div id="fxMultiList" class="fx-multi-list"></div>
          <div class="fx-add-row">
            <select id="fxAddCurrencySel" class="fx-val-input" style="text-align:left;flex:1" aria-label="新增幣別">
              <option value="EUR">🇪🇺 EUR 歐元</option>
              <option value="KRW">🇰🇷 KRW 韓元</option>
              <option value="MYR">🇲🇾 MYR 馬幣</option>
              <option value="HKD">🇭🇰 HKD 港幣</option>
              <option value="AUD">🇦🇺 AUD 澳幣</option>
              <option value="GBP">🇬🇧 GBP 英鎊</option>
            </select>
            <button id="fxAddCurrencyBtn" type="button" class="btn primary">＋ 新增</button>
          </div>
        </div>
        <div class="card" data-block-id="packing" data-block-label="必帶物品" style="padding:12px 14px">
          <h3>🎒 必帶物品抓取</h3>
          <p class="muted" style="margin-top:0.35rem">${packing.length ? packing.map(esc).join('、') : '尚無必帶物品'}</p>
          ${trashCount ? `<button id="restore-trash-btn" class="btn-sem btn-ghost" type="button" style="margin-top:0.6rem">♻️ 回收桶復原 (${trashCount})</button>` : ''}
        </div>
        <div class="card" data-block-id="share" data-block-label="行程摘要分享" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px 14px">
          <div>
            <strong style="font-size:13.5px">行程摘要分享</strong>
            <div class="muted" style="font-size:11.5px">複製或透過系統分享目前行程</div>
          </div>
          <button id="inspectorShareBtn" type="button" class="btn-share-ceramic" style="display:inline-flex;align-items:center;gap:6px">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l5 5-5 5"/><path d="M4 19v-2a7 7 0 0 1 7-7h9"/></svg>
            <span>分享</span>
          </button>
        </div>
        ${!readOnly && hiddenEvents.length ? `
          <details class="card" style="padding:12px 14px">
            <summary style="cursor:pointer;font-weight:700;font-size:13.5px">👁️ 已隱藏項目（${hiddenEvents.length}）— 不影響原行事曆</summary>
            <div style="display:grid;gap:6px;margin-top:8px">
              ${hiddenEvents.map((he) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;padding:6px 8px;border-radius:10px;background:rgba(15,23,42,0.04)">
                  <span>${esc(he.date || '')} ${esc(he.title)}</span>
                  <button type="button" class="sr-btn action-unhide-btn" data-id="${esc(he.id)}">恢復顯示</button>
                </div>`).join('')}
            </div>
          </details>
        ` : ''}
      </aside>
    </div>
  `;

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

  // 3D 陶瓷分享按鈕
  mountEl.querySelector('#inspectorShareBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const fab = document.getElementById('shareFab');
    if (fab) {
      fab.click();
      return;
    }
    const text = events.slice(0, 8).map((ev) => `${ev.date || ''} ${ev.time || ''} ${ev.title} (${ev.location || ''})`).join('\n');
    if (navigator.share) {
      navigator.share({ title: 'Life Travel Engine 行程摘要', text }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => alert('已複製行程摘要')).catch(() => {});
    }
  });

  // 日幣 / 多幣別速算小工具
  const fxIn = mountEl.querySelector('#fxAmountIn');
  const fxSel = mountEl.querySelector('#fxCurrencySel');
  const fxOut = mountEl.querySelector('#fxResultOut');
  const updateFx = () => {
    if (!fxIn || !fxSel || !fxOut) return;
    const amt = parseFloat(fxIn.value) || 0;
    const opt = fxSel.options[fxSel.selectedIndex];
    const rate = parseFloat(opt?.dataset?.rate || '0.215');
    fxOut.textContent = `≈ NT$ ${Math.round(amt * rate).toLocaleString()}`;
  };
  fxIn?.addEventListener('input', updateFx);
  fxSel?.addEventListener('change', updateFx);

  // 點擊空白處自動收合展開的卡片
  initOutsideClickCollapse({
    container: mountEl,
    cardSelector: '.puzzle-card',
    openClass: 'is-open'
  });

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
        const map = L.map(routeMapEl, { scrollWheelZoom: false }).setView(pts[0]?.coords || [35.68, 139.76], pts.length ? 6 : 4);
        addBaseTileLayer(L, map);
        const focusCardByEvId = (evId) => {
          const card = mountEl.querySelector(`.puzzle-card[data-ev-id="${CSS.escape(String(evId))}"]`);
          if (!card) return;
          mountEl.querySelectorAll('.puzzle-card.is-active').forEach((c) => c.classList.remove('is-active'));
          card.classList.add('is-active');
          if (window.innerWidth < 860) {
            mountEl.querySelectorAll('.puzzle-card.is-open').forEach((c) => { if (c !== card) c.classList.remove('is-open'); });
            card.classList.add('is-open');
          }
          if (typeof window.__syncDeskInspector === 'function') window.__syncDeskInspector(card);
        };
        const markers = [];
        pts.forEach((pt, i) => {
          const icon = L.divIcon({
            className: 'route-num-pin',
            html: `<div style="width:24px;height:24px;border-radius:999px;background:#0284c7;color:#fff;font:800 11px/24px system-ui;text-align:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)">${i + 1}</div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12]
          });
          const m = L.marker(pt.coords, { icon }).addTo(map)
            .bindPopup(`<b>${i + 1}. ${esc(pt.title)}</b><br><span style="font-size:11px;color:#475569">${esc(pt.loc)}${pt.date ? ' · ' + esc(pt.date) : ''}</span>`);
          m.on('click', () => {
            map.flyTo(pt.coords, 13, { duration: 0.45 });
            m.openPopup();
            focusCardByEvId(pt.evId);
          });
          markers.push({ marker: m, pt });
        });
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
    { id: 'fb-m-1', type: 'transit', title: '長榮航空 TPE → NRT', startAt: '2026-12-30T08:50:00+08:00', code: 'BR198', location: '成田國際機場', visibility: 'shared' },
    { id: 'fb-m-2', type: 'transit', title: 'WILLER EXPRESS 巴士', startAt: '2026-12-30T15:40:00+09:00', code: 'WK8207', location: '斑尾高原', visibility: 'shared' },
    { id: 'fb-m-3', type: 'stay', title: '斑尾高原飯店 Check-in', startAt: '2026-12-30T18:00:00+09:00', bookingRef: '45188422', location: 'Madarao Kogen Hotel', visibility: 'shared' },
    { id: 'fb-m-4', type: 'task', title: '雪具店租借裝備', startAt: '2026-12-31T08:30:00+09:00', location: '斑尾高原雪具中心', visibility: 'shared' },
    { id: 'fb-m-5', type: 'dining', title: '飯店雪場餐廳晚餐', startAt: '2026-12-31T18:30:00+09:00', location: '斑尾高原餐廳', visibility: 'shared' },
    { id: 'fb-m-6', type: 'transit', title: '北陸新幹線 飯山 → 東京', startAt: '2027-01-06T14:15:00+09:00', code: 'Hakutaka 560', location: '飯山駅', visibility: 'shared' },
    { id: 'fb-m-7', type: 'transit', title: '長榮航空 NRT → TPE', startAt: '2027-01-08T14:00:00+09:00', code: 'BR195', location: '桃園國際機場', visibility: 'shared' }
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

export async function renderTripTab(mountEl, cacheData, settings, keyword = '') {
  try {
    mountEl.innerHTML = `<div class="card"><p class="muted">載入旅遊行程 L3 中…</p></div>`;
    const companion = isCompanionRole(settings);
    const micro = getMicroModules();
    const registry = await loadPackRegistry();
    const rawEnabled = getEnabledPackIds(registry);
    const enabledIds = rawEnabled instanceof Set ? rawEnabled : new Set(Array.isArray(rawEnabled) ? rawEnabled : []);
    const l3Packs = (registry.packs || []).filter((p) => p.id !== 'daily' && enabledIds.has(p.id));

  if (l3Packs.length === 0) {
    mountEl.innerHTML = `
      <section class="card" style="text-align:center;padding:2rem 1rem">
        <h2 style="margin-bottom:0.5rem">🧳 目前未選擇任何旅遊行程</h2>
        <p class="muted" style="margin-bottom:1rem">請前往右側設定抽屜勾選要顯示的旅遊行程。</p>
        <button type="button" id="l3OpenSettingsBtn" class="btn-primary">開啟旅遊行程設定</button>
      </section>
    `;
    document.getElementById('l3OpenSettingsBtn')?.addEventListener('click', () => {
      document.getElementById('settings-drawer-btn')?.click();
    });
    return;
  }

  if (!l3Packs.some((p) => p.id === selectedL3PackId)) {
    selectedL3PackId = l3Packs[0].id;
  }
  const activePack = l3Packs.find((p) => p.id === selectedL3PackId) || l3Packs[0];

  let rawEvents = [];
  try {
    const res = await fetch(`./${activePack.file}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      rawEvents = Array.isArray(data) ? data : (Array.isArray(data.events) ? data.events : []);
    }
  } catch (_) {}
  if (rawEvents.length === 0 && BUILTIN_L3_FALLBACK[activePack.id]) {
    rawEvents = BUILTIN_L3_FALLBACK[activePack.id];
  }

  const kw = (keyword || '').trim().toLowerCase();
  const filtered = rawEvents
    .filter((ev) => isEventAllowed(ev, companion, micro))
    .filter((ev) => {
      if (!kw) return true;
      return `${ev.title || ''} ${ev.location || ''} ${ev.code || ''} ${ev.bookingRef || ''} ${ev.note || ''}`.toLowerCase().includes(kw);
    })
    .sort((a, b) => String(a.startAt || '').localeCompare(String(b.startAt || '')));

  const grouped = new Map();
  for (const ev of filtered) {
    const day = (ev.startAt || '未定日期').slice(0, 10);
    if (!grouped.has(day)) grouped.set(day, []);
    grouped.get(day).push(ev);
  }

  const switcherHtml = l3Packs.length === 1
    ? `<div class="card" style="margin-bottom:0.75rem"><strong>${esc(activePack.title || activePack.id)}</strong><div class="muted" style="font-size:0.82rem;margin-top:0.2rem">${esc(activePack.dateRange || '')}</div></div>`
    : `<div class="sr-pills" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:0.75rem">${l3Packs.map((p) => `<button type="button" class="sr-btn ${p.id === activePack.id ? 'active' : ''}" data-l3-pack="${esc(p.id)}">${esc(p.title || p.id)}</button>`).join('')}</div>`;

  const daysHtml = grouped.size === 0
    ? `<div class="card"><p class="muted">目前篩選條件下無符合的行程節點。</p></div>`
    : Array.from(grouped.entries()).map(([day, items], idx) => `
      <details class="card" style="margin-bottom:0.65rem" ${idx === 0 ? 'open' : ''}>
        <summary style="cursor:pointer;font-weight:700;display:flex;justify-content:space-between;align-items:center">
          <span class="mono">${esc(day)}</span>
          <span class="tag">${items.length} 項</span>
        </summary>
        <div class="puzzle-stack" style="margin-top:0.65rem">
          ${items.map((ev) => {
            const timeStr = ev.startAt ? ev.startAt.slice(11, 16) : '--:--';
            const refCode = ev.bookingRef || ev.code || '';
            return `
              <article class="puzzle-card">
                <div class="trip-card-top">
                  <div class="trip-title">${esc(ev.title || '未命名行程')}</div>
                  <div class="trip-time mono">${esc(timeStr)}</div>
                </div>
                <div class="trip-meta">
                  <span class="tag">${esc(ev.type || 'task')}</span>
                  ${ev.location ? `<span class="tag">📍 ${esc(ev.location)}</span>` : ''}
                  ${refCode ? `<button type="button" class="tag mono" data-copy-code="${esc(refCode)}" style="cursor:pointer;border:none">📋 ${esc(refCode)}</button>` : ''}
                </div>
                ${ev.note ? `<details style="margin-top:0.35rem"><summary class="muted" style="cursor:pointer;font-size:0.8rem">展開備註與地圖</summary><p class="trip-note" style="margin-top:0.3rem;margin-bottom:0.4rem">${esc(ev.note)}</p><div class="card-actions"><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.location || ev.title)}" target="_blank" rel="noopener noreferrer" class="btn-sem btn-map-nav" style="text-decoration:none">📍 Google Maps</a></div></details>` : (ev.location ? `<div class="card-actions" style="margin-top:0.35rem"><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.location)}" target="_blank" rel="noopener noreferrer" class="btn-sem btn-map-nav" style="text-decoration:none">📍 Google Maps</a></div>` : '')}
              </article>
            `;
          }).join('')}
        </div>
      </details>
    `).join('');

  mountEl.innerHTML = `
    <section class="hero-banner">
      <div class="p-bg-img" style="background:${getZeroAiBackdrop(1)}"></div>
      <div class="hero-mask-1"></div>
      <div class="hero-mask-2"></div>
      <div class="hero-content">
        <h2>旅遊行程 L3</h2>
        <p class="muted" style="color:rgba(255,255,255,0.85)">掛載卡包詳情 · 隱私與微模組即時連動</p>
      </div>
    </section>
    ${switcherHtml}
    ${daysHtml}
  `;

  mountEl.querySelectorAll('[data-l3-pack]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedL3PackId = btn.dataset.l3Pack;
      renderTripTab(mountEl, cacheData, settings, keyword);
    });
  });

  mountEl.querySelectorAll('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.dataset.copyCode;
      try { await navigator.clipboard.writeText(code); } catch (_) {}
      const orig = btn.textContent;
      btn.textContent = '✓ 已複製';
      setTimeout(() => { btn.textContent = orig; }, 1200);
    });
  });
  } catch (err) {
    mountEl.innerHTML = `<div class="card"><p class="muted">載入旅遊行程 L3 時發生錯誤：${esc(err?.message || '未知錯誤')}</p></div>`;
  }
}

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
      expLeafletMap = L.map(exploreMapEl, { scrollWheelZoom: false }).setView(validPts[0]?.coords || [35.68, 139.76], validPts.length ? 6 : 4);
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
          .bindPopup(`<b>${esc(it.name)}</b><br><span style="font-size:11px;color:#475569">${esc(it.packTitle)}</span>`);
        marker.on('click', () => {
          expLeafletMap.flyTo(coords, 14, { duration: 0.45 });
          marker.openPopup();
          const targetCard = mountEl.querySelector(`.exp-item[data-exp-idx="${idx}"]`);
          if (targetCard) {
            const folder = targetCard.closest('.exp-folder');
            if (folder?.classList.contains('is-collapsed')) folder.classList.remove('is-collapsed');
            mountEl.querySelectorAll('.exp-item.is-open').forEach((el) => { if (el !== targetCard) el.classList.remove('is-open'); });
            targetCard.classList.add('is-open');
          }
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

export function renderSystemTab(mountEl, cacheData, settings) {
  if (!isMicroVisible(settings, 'system', 'syncStatus')) {
    mountEl.innerHTML = '<div class="card"><p class="muted">系統診斷微模塊已隱藏</p></div>';
    return;
  }
  const syncInfo = cacheData.latestSync || {};
  mountEl.innerHTML = `
    <section class="card">
      <h2>🩺 系統診斷與 NAS 探測</h2>
      <p class="muted" style="margin-top:0.5rem">NAS 狀態：${syncInfo.pingOk ? 'Ping 正常' : '離線 / 2000ms 降級'}</p>
      <p class="muted">最後探測：${esc(syncInfo.checkedAt || '尚未探測')}</p>
      <p class="muted">latest.json：${syncInfo.latest ? esc(JSON.stringify(syncInfo.latest)) : '無快取資料'}</p>
    </section>
  `;
}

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
