import {
  loadSettings,
  saveSettings,
  loadDashboardCache,
  saveDashboardCache,
  enqueuePendingOp,
  getDeletedArchive,
  getSyncLogs,
  removeOutboxItem,
  getLearnedRules,
  upsertLearnedRule
} from './db.js';
import { classifyAndResolve, computeSemanticFingerprint } from './core/classification-rules.js';
import { setLearnedRulesCache } from './core/media-resolver.js';
import {
  GasCalendarProvider,
  NasBidirectionalProvider,
  createBidirectionalSyncEngine,
  getSyncConfig,
  saveSyncConfig,
  resetSyncTokens,
  computeEventDiff,
  DEFAULT_GCAL_GAS_URL,
  DEFAULT_FAMILY_CALENDAR_ID,
  SUPPORTED_TIMEZONES
} from './core/sync-engine.js';
import {
  parseAirportTransfer,
  isAirportTransferEvent,
  isCourierOrLogisticsEvent,
  splitNoteAndMeta,
  sanitizeLocation,
  getDisplayTimeZoneMode,
  setDisplayTimeZoneMode
} from './adapter.js';
import { probeNas } from './sync.js';
import {
  pullCalendarFromNas,
  pullCalendarFromGas,
  pullSharedStateFromNas,
  createAutoSyncController
} from './core/calendar-provider.js';
import {
  MODULE_REGISTRY,
  MODULE_PRESETS,
  normalizeModulesConfig,
  applyPresetToModules,
  detectActivePresetId,
  getMountedTabs
} from './module-registry.js';
import {
  requirePin,
  ensurePinInitialized,
  isUsingDefaultPin,
  isPinConfigured,
  isPinUnlocked,
  isReadOnlyMode,
  getReadOnlyShareUrl,
  lockPinSession,
  setupOrChangePin,
  resetPinToDefault
} from './core/pin-guard.js';
import { getZeroAiBackdrop } from './adapter.js';
import {
  BRAND_SVG,
  ICONS,
  renderDailyTab,
  renderExploreTab,
  setupMediaMemoryManager
} from './ui-modules.js';
import { renderCouponsTab, renderToolkitTab, openFullscreenModal } from './core/feature-tabs.js';
import { initWeatherWidget, renderWxHost } from './core/weather-widget.js';
import { initLayoutEditor, applyLayoutPrefs } from './core/layout-editor.js';
import {
  MEDIA_LEARN_KEY,
  BUILTIN_CAT_OPTIONS,
  normalizeCanonicalType,
  ensureMediaManifestLoaded,
  resolveMediaMatch,
  getCategoryIconSvg as resolveCategoryIconSvg,
  hasManualLockForEvent,
  setManualLockedMedia,
  clearManualLockedMedia,
  isOnlineHydrationAllowed,
  loadManagedCalendarIds,
  saveManagedCalendarIds,
  resolveCalendarScope
} from './core/media-resolver.js';

const el = {
  brandLogo: document.getElementById('brandLogo'),
  userPill: document.getElementById('user-pill'),
  headerAddEvBtn: document.getElementById('headerAddEvBtn'),
  statusBadge: document.getElementById('status-badge'),
  syncDot: document.getElementById('syncDot'),
  syncPill: document.getElementById('syncPill'),
  manualSyncBtn: document.getElementById('manual-sync-btn'),
  settingsDrawerBtn: document.getElementById('settings-drawer-btn'),
  tabMountPoint: document.getElementById('tabMountPoint'),
  bnavBar: document.getElementById('bnavBar'),
  settingsDrawer: document.getElementById('settingsDrawer'),
  shareFab: document.getElementById('shareFab')
};

let currentSettings = null;
let currentCache = null;
let activeTab = 'daily';
const tabScrollMap = {};
let searchKeyword = '';

function applySkyMode() {
  const mode = localStorage.getItem('life_sky_mode') || currentSettings?.skyMode || 'auto';
  const h = new Date().getHours();
  const sky = mode !== 'auto' ? mode : h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night';
  document.documentElement.setAttribute('data-sky', sky);
  document.documentElement.setAttribute('data-sky-mode', mode);
  const bgMap = { dawn: '#f5e4e1', day: '#d8e8f6', dusk: '#e8cfc0', night: '#071022' };
  const meta = document.getElementById('themeColorMeta');
  if (meta) meta.content = bgMap[sky] || '#d8e8f6';
  const btn = document.getElementById('skyToggleBtn');
  if (btn) {
    const iconMap = { auto: '🌗', dawn: '🌅', day: '☀️', dusk: '🌇', night: '🌙' };
    btn.textContent = iconMap[mode] || '🌗';
    btn.title = `光線模式：${mode}（點擊切換）`;
  }
}

(() => {
  const skyBtn = document.getElementById('skyToggleBtn');
  if (!skyBtn) return;
  const order = ['auto', 'dawn', 'day', 'dusk', 'night'];
  skyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const cur = localStorage.getItem('life_sky_mode') || 'auto';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    localStorage.setItem('life_sky_mode', next);
    applySkyMode();
  });
})();

function startAmbientSnow() {
  const canvas = document.getElementById('ambientCanvas');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  const ctx = canvas.getContext('2d');
  let w = (canvas.width = window.innerWidth);
  let h = (canvas.height = window.innerHeight);
  let rafId = 0;

  const flakes = Array.from({ length: 22 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 2.2 + Math.random() * 2.4,
    s: 0.3 + Math.random() * 0.55,
    a: Math.random() * Math.PI * 2
  }));

  const stars = Array.from({ length: 36 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h * 0.65,
    r: 0.8 + Math.random() * 1.4,
    p: Math.random() * Math.PI * 2
  }));

  window.addEventListener('resize', () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  });

  function drawHexFlake(x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const ang = (Math.PI / 3) * i;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.stroke();
    ctx.restore();
  }

  function tick(ts) {
    if (document.hidden || (navigator.connection && navigator.connection.saveData)) {
      rafId = 0;
      return;
    }
    ctx.clearRect(0, 0, w, h);
    const isNight = document.documentElement.getAttribute('data-sky') === 'night';

    if (isNight) {
      stars.forEach((st) => {
        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(ts * 0.0015 + st.p));
        ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    ctx.strokeStyle = isNight ? 'rgba(224, 242, 254, 0.48)' : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.1;
    flakes.forEach((f) => {
      f.y += f.s;
      f.a += 0.008;
      if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
      drawHexFlake(f.x, f.y, f.r, f.a);
    });

    rafId = requestAnimationFrame(tick);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !rafId && !(navigator.connection && navigator.connection.saveData)) {
      rafId = requestAnimationFrame(tick);
    }
  });

  rafId = requestAnimationFrame(tick);
}

function setStatusBadge(state, label = '') {
  if (el.statusBadge) {
    el.statusBadge.className = 'status-badge';
    if (state === 'fresh') {
      el.statusBadge.classList.add('status-fresh');
      el.statusBadge.textContent = label || 'Synced';
    } else if (state === 'syncing') {
      el.statusBadge.classList.add('status-syncing');
      el.statusBadge.textContent = label || 'Syncing';
    } else if (state === 'error') {
      el.statusBadge.classList.add('status-offline');
      el.statusBadge.textContent = label || 'Sync Error';
    } else {
      el.statusBadge.classList.add('status-offline');
      el.statusBadge.textContent = label || 'Offline · Cached';
    }
  }
  if (el.syncDot) {
    el.syncDot.className = `sync-dot ${state === 'fresh' ? 'fresh' : state === 'syncing' ? 'syncing' : state === 'error' ? 'err' : 'offline'}`;
  }
  if (el.manualSyncBtn) {
    el.manualSyncBtn.classList.toggle('is-syncing', state === 'syncing');
  }
  if (el.syncPill) {
    el.syncPill.className = `sync-pill ${state === 'fresh' ? 'ok' : state === 'syncing' ? 'syncing' : state === 'error' ? 'err' : 'offline'}`;
    if (state === 'fresh') {
      el.syncPill.textContent = label || '已同步 Google 行事曆';
    } else if (state === 'syncing') {
      el.syncPill.textContent = label || '同步中…';
    } else if (state === 'error') {
      el.syncPill.textContent = label || '同步驗證失敗';
    } else {
      el.syncPill.textContent = label || '離線快取';
    }
  }
}

function renderBnav() {
  const readOnly = isReadOnlyMode();
  const mounted = getMountedTabs(currentSettings, readOnly);
  if (!mounted.some((t) => t.id === activeTab)) {
    activeTab = mounted[0]?.id || 'daily';
  }
  el.bnavBar.innerHTML = mounted
    .map(
      (tab) => `
      <button type="button" data-tab="${tab.id}" aria-selected="${tab.id === activeTab}">
        <span>${ICONS[tab.icon] || ''}</span>
        <span class="bnav-lbl">${tab.label}</span>
      </button>`
    )
    .join('');
}

let renderSeq = 0;

function formatUserName(u) {
  const s = String(u || 'Wayne').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Wayne';
}

function renderActiveTab() {
  const token = ++renderSeq;
  const readOnly = isReadOnlyMode();
  document.documentElement.setAttribute('data-tab', activeTab);
  document.documentElement.toggleAttribute('data-readonly', readOnly);
  if (readOnly) {
    el.settingsDrawerBtn?.classList.add('hidden');
    el.manualSyncBtn?.classList.add('hidden');
    el.headerAddEvBtn?.classList.add('hidden');
    document.getElementById('roleToggleBtn')?.classList.add('hidden');
    el.userPill.textContent = '唯讀訪客';
  } else {
    el.userPill.textContent = formatUserName(currentSettings.user);
  }
  renderBnav();

  // 卸載分頁不建立任何 DOM
  el.tabMountPoint.innerHTML = '';
  el.tabMountPoint.dataset.renderToken = String(token);
  try {
    if (activeTab === 'daily') renderDailyTab(el.tabMountPoint, currentCache, currentSettings, searchKeyword);
    else if (activeTab === 'explore') renderExploreTab(el.tabMountPoint, currentCache, currentSettings, searchKeyword, token);
    else if (activeTab === 'coupons') renderCouponsTab(el.tabMountPoint, currentCache, currentSettings);
    else if (activeTab === 'toolkit') renderToolkitTab(el.tabMountPoint, currentCache, currentSettings);

    if (!readOnly && isUsingDefaultPin() && sessionStorage.getItem('life_dismiss_default_pin_alert') !== '1') {
      const alertBar = document.createElement('div');
      alertBar.className = 'default-pin-alert';
      alertBar.innerHTML = `
        <span>⚠️ 目前家庭修訂密碼仍為起始密碼 <strong>0000</strong>，建議立即設定個人密碼以保護行程與設定。</span>
        <span style="display:inline-flex;gap:6px">
          <button type="button" id="alertSetPinBtn" class="sr-btn active">🔑 立即設定密碼</button>
          <button type="button" id="alertDismissPinBtn" class="sr-btn">稍後提醒</button>
        </span>`;
      el.tabMountPoint.prepend(alertBar);
      alertBar.querySelector('#alertSetPinBtn')?.addEventListener('click', async () => {
        const res = await setupOrChangePin();
        if (res.ok) renderActiveTab();
      });
      alertBar.querySelector('#alertDismissPinBtn')?.addEventListener('click', () => {
        sessionStorage.setItem('life_dismiss_default_pin_alert', '1');
        alertBar.remove();
      });
    }
  } catch (err) {
    console.error('[renderActiveTab]', err);
    if (el.tabMountPoint) {
      el.tabMountPoint.innerHTML = `<div class="card"><p class="muted">頁面渲染異常，已自動保護導覽列。</p></div>`;
    }
  }

  const searchInput = document.getElementById('tab-search-input');
  if (searchInput && searchInput.dataset.liveBound !== '1') {
    searchInput.dataset.liveBound = '1';
    searchInput.addEventListener('input', (e) => {
      searchKeyword = e.target.value;
      const kw = searchKeyword.trim().toLowerCase();
      if (activeTab === 'daily') {
        document.querySelectorAll('.day-block').forEach((block) => {
          let visibleCount = 0;
          block.querySelectorAll('.puzzle-card').forEach((card) => {
            const hay = `${card.textContent || ''} ${card.dataset.loc || ''} ${card.dataset.note || ''}`.toLowerCase();
            const match = !kw || hay.includes(kw);
            card.style.display = match ? '' : 'none';
            if (match) visibleCount++;
          });
          block.style.display = visibleCount > 0 ? '' : 'none';
        });
      }
    });
  }
  setupMediaMemoryManager(el.tabMountPoint);
  renderWxHost();
  applyLayoutPrefs();
}

let drawerAc = null;
let conflictAc = null;
let undoToastTimer = null;

function revokeBlobImagesIn(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll('img[src^="blob:"]').forEach((img) => {
    try { URL.revokeObjectURL(img.src); } catch {}
    img.removeAttribute('src');
  });
}

function closeSettingsDrawer() {
  if (drawerAc) {
    drawerAc.abort();
    drawerAc = null;
  }
  revokeBlobImagesIn(el.settingsDrawer);
  el.settingsDrawer.classList.add('hidden');
  el.settingsDrawer.innerHTML = '';
  document.getElementById('settingsBackdrop')?.classList.add('hidden');
  document.body.classList.remove('drawer-open');
  document.querySelectorAll('.info-tip-pop').forEach((n) => n.remove());
}

function showUndoDeleteToast(archive, onRestored) {
  let toast = document.getElementById('v33UndoToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'v33UndoToast';
    toast.className = 'v33-undo-toast hidden';
    document.body.appendChild(toast);
  }
  if (undoToastTimer) clearTimeout(undoToastTimer);
  const title = archive?.snapshot?.title || '行程事件';
  toast.innerHTML = `<span>🗑️ 已刪除「${String(title).replace(/</g, '&lt;')}」（已存垃圾桶）</span><button type="button" id="v33UndoToastBtn" class="sr-btn active">↩ 復原</button>`;
  toast.classList.remove('hidden');
  const btn = document.getElementById('v33UndoToastBtn');
  if (btn) {
    btn.onclick = async () => {
      if (undoToastTimer) clearTimeout(undoToastTimer);
      toast.classList.add('hidden');
      toast.innerHTML = '';
      const res = await biSyncEngine.restoreFromArchive(archive.archiveId);
      if (res.ok && res.event) {
        onRestored?.(res.event);
      }
    };
  }
  undoToastTimer = setTimeout(() => {
    toast.classList.add('hidden');
    toast.innerHTML = '';
  }, 10000);
}

function closeConflictModal() {
  if (conflictAc) {
    conflictAc.abort();
    conflictAc = null;
  }
  const wrap = document.getElementById('v33ConflictModalBackdrop');
  if (wrap) {
    wrap.classList.add('hidden');
    const body = wrap.querySelector('.v33-conflict-body');
    if (body) body.innerHTML = '';
  }
}

function openConflictModal({ outboxItem, localEvent, remoteEvent }) {
  let wrap = document.getElementById('v33ConflictModalBackdrop');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'v33ConflictModalBackdrop';
    wrap.className = 'v25-modal-backdrop hidden';
    wrap.innerHTML = `
      <div class="v25-modal v33-conflict-modal" role="dialog" aria-label="3-Way Merge 同步衝突比對">
        <div class="v25-modal-head">
          <strong>⚠️ 偵測到 Google 日曆同步衝突（409）</strong>
          <button type="button" id="v33CloseConflict" class="icon-btn" aria-label="關閉">✕</button>
        </div>
        <div class="v33-conflict-body"></div>
      </div>`;
    document.body.appendChild(wrap);
  }
  if (conflictAc) conflictAc.abort();
  conflictAc = new AbortController();
  const { signal } = conflictAc;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const diffs = computeEventDiff({}, localEvent, remoteEvent);
  const rowsHtml = diffs.length
    ? diffs.map((d) => `<tr><td><strong>${esc(d.label)}</strong></td><td>${esc(d.local)}</td><td>${esc(d.remote)}</td></tr>`).join('')
    : '<tr><td colspan="3">內容一致，僅 etag 版本已更新。</td></tr>';

  const body = wrap.querySelector('.v33-conflict-body');
  body.innerHTML = `
    <p class="muted" style="font-size:12px;margin:0 0 8px">遠端 Google 日曆在此期間已被其他裝置修改，請選擇合併方式：</p>
    <table class="v33-diff-tbl">
      <thead><tr><th>欄位</th><th>📱 本機版本</th><th>☁️ Google 日曆</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">
      <button type="button" id="v33KeepLocalBtn" class="sr-btn active">📱 保留本機（覆寫雲端）</button>
      <button type="button" id="v33TakeRemoteBtn" class="sr-btn">☁️ 採用日曆</button>
      <button type="button" id="v33KeepBothBtn" class="sr-btn">📑 保留兩者</button>
    </div>`;

  wrap.classList.remove('hidden');
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeConflictModal(); }, { signal });
  document.getElementById('v33CloseConflict')?.addEventListener('click', closeConflictModal, { signal });

  document.getElementById('v33KeepLocalBtn')?.addEventListener('click', async () => {
    closeConflictModal();
    await biSyncEngine.enqueueUpsert({ ...localEvent, etag: remoteEvent.etag }, {
      targetCalendarKey: outboxItem?.targetCalendarKey || '',
      forceOverwrite: true
    });
    await biSyncEngine.flushOutbox();
  }, { signal });

  document.getElementById('v33TakeRemoteBtn')?.addEventListener('click', async () => {
    closeConflictModal();
    if (outboxItem?.eventId) await removeOutboxItem(outboxItem.eventId);
    const list = Array.isArray(currentCache.gcalEvents) ? [...currentCache.gcalEvents] : [];
    const idx = list.findIndex((e) => e.id === remoteEvent.id || e.gcalId === remoteEvent.id);
    if (idx >= 0) list[idx] = remoteEvent;
    else list.push(remoteEvent);
    currentCache.gcalEvents = list;
    await saveDashboardCache(currentCache);
    renderActiveTab();
  }, { signal });

  document.getElementById('v33KeepBothBtn')?.addEventListener('click', async () => {
    closeConflictModal();
    if (outboxItem?.eventId) await removeOutboxItem(outboxItem.eventId);
    const copy = {
      ...localEvent,
      id: `lte-copy-${Date.now()}`,
      gcalId: '',
      etag: '',
      title: `${localEvent.title || '未命名'}（本機副本）`
    };
    await biSyncEngine.enqueueUpsert(copy);
    await biSyncEngine.flushOutbox();
  }, { signal });
}

const gasSyncProvider = new GasCalendarProvider(getSyncConfig);
const nasBiSyncProvider = new NasBidirectionalProvider(() => ({
  ...getSyncConfig(),
  nasUrl: currentSettings?.nasUrl || ''
}));
window.__nasBiSyncProvider = nasBiSyncProvider;

const biSyncEngine = createBidirectionalSyncEngine({
  provider: gasSyncProvider,
  onEventsMerged: async (mergedEvents, pullRes) => {
    if (!currentCache) return;
    window.__gcalAuthError = '';
    currentCache.gcalEvents = mergedEvents;
    currentCache.gcalUpdatedAt = pullRes?.generatedAt || new Date().toISOString();
    if (pullRes?.calendars) currentCache.gcalCalendars = pullRes.calendars;
    if (pullRes?.version) currentCache.gcalScriptVersion = pullRes.version;
    await saveDashboardCache(currentCache);
    setStatusBadge('fresh', `雙向同步 · ${mergedEvents.length} 筆`);
    renderActiveTab();
  },
  onConflict: (conflictInfo) => openConflictModal(conflictInfo),
  onStatusChange: (state, msg) => setStatusBadge(state, msg)
});
window.__biSyncEngine = biSyncEngine;
window.__openTokenSettings = () => openSettingsDrawer({ focusToken: true });

function showFloatingTooltip(anchorEl, text) {
  document.querySelectorAll('.info-tip-pop').forEach((n) => n.remove());
  if (!text) return;
  const pop = document.createElement('div');
  pop.className = 'info-tip-pop';
  pop.textContent = text;
  document.body.appendChild(pop);
  const r = anchorEl.getBoundingClientRect();
  const left = Math.min(Math.max(10, r.left - 80), window.innerWidth - pop.offsetWidth - 12);
  const top = r.bottom + 8 + pop.offsetHeight > window.innerHeight ? Math.max(10, r.top - pop.offsetHeight - 8) : r.bottom + 8;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function infoTipHtml(desc) {
  if (!desc) return '';
  const safe = String(desc).replace(/"/g, '&quot;');
  return `<span class="info-tip-wrap"><button type="button" class="info-tip-btn" data-tip="${safe}" aria-label="說明">i</button></span>`;
}

function openSettingsDrawer({ focusToken = false } = {}) {
  if (isReadOnlyMode()) return;
  currentSettings.modules = normalizeModulesConfig(currentSettings.modules);
  const usingDefault = isUsingDefaultPin();
  const pinUnlocked = isPinUnlocked();
  const pinBadge = usingDefault
    ? '<span class="pill" style="background:#fef3c7;color:#92400e">⚠️ 起始密碼 0000</span>'
    : pinUnlocked
      ? '<span class="pill" style="background:#dcfce7;color:#166534">🔓 本機已信任</span>'
      : '<span class="pill" style="background:#e2e8f0;color:#475569">🔒 需首次驗證</span>';

  const latestSync = currentCache?.latestSync || {};
  const nasAuto = localStorage.getItem('life_nas_auto_sync') === '1';

  const treeHtml = MODULE_REGISTRY.map((tab) => {
    const modCfg = currentSettings.modules[tab.id] || { mounted: true, micro: {} };
    const microCfg = modCfg.micro ?? {};
    const microHtml = (tab.microModules || [])
      .map(
        (m) => `
        <label class="toggle-row">
          <span>${m.label}${infoTipHtml(m.desc)}</span>
          <input type="checkbox" data-micro="${tab.id}.${m.id}" ${microCfg[m.id] !== false ? 'checked' : ''} />
        </label>`
      )
      .join('');
    return `
      <div class="settings-group" data-group="${tab.id}">
        <label class="toggle-row">
          <strong>${tab.label}${tab.locked ? '（固定）' : ''}${tab.familyOnly ? ' · 家人專用' : ''}${infoTipHtml(tab.desc)}</strong>
          <input type="checkbox" data-mount="${tab.id}" ${modCfg.mounted !== false ? 'checked' : ''} ${tab.locked ? 'disabled' : ''} />
        </label>
        <div class="micro-indent ${modCfg.mounted === false ? 'hidden' : ''}">
          <label class="toggle-row" style="font-size:12px;color:#0284c7;font-weight:700">
            <span>全選子模塊</span>
            <input type="checkbox" data-select-all="${tab.id}" ${(tab.microModules || []).every((m) => microCfg[m.id] !== false) ? 'checked' : ''} />
          </label>
          ${microHtml}
        </div>
      </div>`;
  }).join('');

  el.settingsDrawer.innerHTML = `
    <div class="drawer-panel">
      <div class="trip-card-top settings-head" style="padding-bottom:10px;margin-bottom:10px;border-bottom:1px solid rgba(15,23,42,0.08)">
        <h2 style="margin:0;font-size:17px">⚙️ 系統、權限與即時模組</h2>
        <button id="close-drawer-btn" class="icon-btn" type="button">✕</button>
      </div>

      <div class="settings-group" style="display:grid;gap:8px;padding:12px;background:rgba(245,158,11,0.08);border-radius:16px;border:1px solid rgba(245,158,11,0.25)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span style="font-size:12.5px;font-weight:800">🔐 家庭修訂密碼（PIN）</span>
          ${pinBadge}
        </div>
        <div class="muted" style="font-size:11.5px">起始密碼為 0000；本機驗證過一次後自動記住，改密碼後可隨同步機制更新至已信任裝置。</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${pinUnlocked
            ? '<button type="button" id="pinLockNowBtn" class="sr-btn" style="flex:1">🔒 暫時上鎖</button>'
            : '<button type="button" id="pinUnlockBtn" class="sr-btn active" style="flex:1">🔓 驗證本機</button>'}
          <button type="button" id="pinChangeBtn" class="sr-btn" style="flex:1">🔑 更改密碼</button>
          <button type="button" id="pinResetBtn" class="sr-btn" title="重設回起始密碼 0000">重設 0000</button>
        </div>
      </div>

      <div class="settings-group" style="display:grid;gap:8px;padding:12px;background:rgba(16,185,129,0.08);border-radius:16px;border:1px solid rgba(16,185,129,0.25)">
        <div style="font-size:12.5px;font-weight:800">👁️ 視角切換與唯讀分享</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <button type="button" id="drawerRoleToggleBtn" class="sr-btn">${(document.documentElement.getAttribute('data-role') || 'decider') === 'companion' ? '👥 目前：同行者視角（點切決策者）' : '👤 目前：決策者視角（點切同行者）'}</button>
          <button type="button" id="copyReadOnlyUrlBtn" class="sr-btn active">📋 複製唯讀分享連結</button>
        </div>
        <div class="muted" style="font-size:11.5px">同行者視角與唯讀連結會自動隱藏私人行程與管理按鈕，方便分享給家人親友檢視。</div>
      </div>

      <div class="settings-group" style="padding:10px 12px;background:rgba(14,165,233,0.07);border-radius:16px;border:1px solid rgba(14,165,233,0.2)">
        <div style="font-size:12px;font-weight:800;margin-bottom:4px">🧩 模組與區塊即時開關</div>
        <div class="muted" style="font-size:11.5px">勾選或取消時，背景畫面與底部導覽列會<strong>立即同步變化</strong>；點 <strong>i</strong> 可看說明。</div>
      </div>

      ${treeHtml}

      <details class="settings-group" open style="padding:10px 12px;background:rgba(2,132,199,0.06);border-radius:16px;border:1px solid rgba(2,132,199,0.22)">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:800">📅 Google 行事曆雙向同步（v33.0 省流量架構）</summary>
        <div style="display:grid;gap:8px;margin-top:10px">
          <div class="setting-row">
            <label for="drawer-gas-url">Apps Script /exec 網址（支援 v4 雙向 syncToken）</label>
            <input id="drawer-gas-url" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${(getSyncConfig().gasUrl || DEFAULT_GCAL_GAS_URL).replace(/"/g, '&quot;')}" />
          </div>
          <div class="setting-row">
            <label for="drawer-gas-token">Bearer Token（對應 GAS 指令碼屬性 LTE_SYNC_TOKEN）</label>
            <input id="drawer-gas-token" type="password" placeholder="留空則僅相容無 Token 舊版 GAS" value="${getSyncConfig().bearerToken.replace(/"/g, '&quot;')}" />
          </div>
          <div class="setting-row">
            <label for="drawer-family-cal">家庭共用日曆 ID（family）</label>
            <input id="drawer-family-cal" type="text" value="${(getSyncConfig().familyCalId || DEFAULT_FAMILY_CALENDAR_ID).replace(/"/g, '&quot;')}" />
          </div>
          <div class="setting-row">
            <label for="drawer-sync-mode">同步模式切換（預設 GAS 直連；Phase 2 可切換 NAS 樞紐）</label>
            <select id="drawer-sync-mode">
              <option value="gas"${getSyncConfig().syncMode !== 'nas' ? ' selected' : ''}>☁️ GAS 直連（目前運作模式）</option>
              <option value="nas"${getSyncConfig().syncMode === 'nas' ? ' selected' : ''}>🖥️ Synology DS923+ NAS 雙向樞紐（Phase 2 預留）</option>
            </select>
          </div>
          <div class="setting-row">
            <label for="drawer-display-tz">🕒 行程顯示時區（免改 GAS 即時生效）</label>
            <select id="drawer-display-tz">
              <option value="smart"${getDisplayTimeZoneMode() === 'smart' ? ' selected' : ''}>🌐 智慧事件當地時區（日本顯示 JST、台灣維持 TPE）</option>
              <option value="device"${getDisplayTimeZoneMode() === 'device' ? ' selected' : ''}>📱 一律跟隨手機目前時區</option>
              <option value="Asia/Tokyo"${getDisplayTimeZoneMode() === 'Asia/Tokyo' ? ' selected' : ''}>🇯🇵 固定顯示日本時間 (UTC+9 JST)</option>
              <option value="Asia/Taipei"${getDisplayTimeZoneMode() === 'Asia/Taipei' ? ' selected' : ''}>🇹🇼 固定顯示台北時間 (UTC+8 TPE)</option>
              <option value="Asia/Singapore"${getDisplayTimeZoneMode() === 'Asia/Singapore' ? ' selected' : ''}>🇸🇬 固定顯示新加坡時間 (UTC+8 SGT)</option>
            </select>
          </div>
          <div class="setting-row">
            <label for="drawer-nas-bridge-url">Synology NAS 同步端點（Tailscale URL，選填）</label>
            <input id="drawer-nas-bridge-url" type="url" placeholder="https://ds923.tailxxxx.ts.net:8765" value="${(getSyncConfig().nasBridgeUrl || '').replace(/"/g, '&quot;')}" />
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer">
            <input type="checkbox" id="drawer-manual-only" ${getSyncConfig().manualOnly ? 'checked' : ''} />
            <span>📶 僅手動同步（省流量模式：不自動觸發前景同步與背景推送）</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer">
            <input type="checkbox" id="drawer-include-holidays" ${getSyncConfig().includeHolidays ? 'checked' : ''} />
            <span>🗓️ 同時拉取系統節慶假日日曆（預設已拉取全部個人／家庭／工作／學校日曆）</span>
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
            <button type="button" id="drawerSyncGasBtn" class="sr-btn active">🔄 立即同步</button>
            <button type="button" id="drawerFullResetSyncBtn" class="sr-btn">♻️ 強制全量重置</button>
            <button type="button" id="drawerCopyBindLinkBtn" class="sr-btn" title="複製含 #lte_token 的私密連結，於其他手機點開即可自動寫入本機並清除網址列">🔗 複製綁定連結</button>
            <button type="button" id="drawerReviewQueueBtn" class="sr-btn">🤔 待確認（有錯詢問）</button>
            <button type="button" id="drawerOpenArchiveBtn" class="sr-btn">🗑️ 垃圾桶還原</button>
            <button type="button" id="drawerViewSyncLogsBtn" class="sr-btn">📋 同步紀錄</button>
            <button type="button" id="drawerClearGasBtn" class="sr-btn">↩ 切回範本</button>
          </div>
          <div id="drawerArchiveBox" class="hidden" style="font-size:11.5px;padding:8px;border-radius:10px;background:rgba(15,23,42,0.06)"></div>
          <div id="drawerGasStatus" class="mono muted" style="font-size:11px;line-height:1.5">
            ${window.__gcalAuthError === 'UNAUTHORIZED'
              ? '🔴 同步驗證失敗（401 UNAUTHORIZED）：請於上方「Bearer Token」填入 GAS 的 LTE_SYNC_TOKEN 後點擊「立即同步」'
              : (Array.isArray(currentCache.gcalEvents) && currentCache.gcalEvents.length
                ? `🟢 已同步 ${currentCache.gcalEvents.length} 筆行事曆（v${currentCache.gcalScriptVersion || 1}）· ${currentCache.gcalUpdatedAt ? new Date(currentCache.gcalUpdatedAt).toLocaleTimeString('zh-TW') : ''}`
                  + (Array.isArray(currentCache.gcalCalendars) && currentCache.gcalCalendars.length
                    ? `<br>📚 日曆：${currentCache.gcalCalendars.map((c) => `${c.name}(${c.count ?? 0}${c.incremental ? '·增量' : ''})`).join('、')}`
                    : '')
                : '⚪ 尚未同步（請確認 Bearer Token 後點擊立即同步）')}
          </div>
        </div>
      </details>

      <details class="settings-group" style="padding:10px 12px;background:rgba(15,23,42,0.04);border-radius:16px;border:1px solid rgba(15,23,42,0.08)">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:800">🛡️ 受管配圖行事曆白名單（Managed vs. 外部共享）</summary>
        <div style="display:grid;gap:6px;margin-top:8px;font-size:12px">
          <div class="muted" style="font-size:11px;line-height:1.4">預設僅對「私人主行事曆（primary / Weichung chen）」與「Family 家庭行事曆」執行 16 類情境配圖；其餘外部共享行事曆自動套用低干擾預設圖。勾選可升級為受管配圖：</div>
          ${(() => {
            const managedList = loadManagedCalendarIds();
            const calEntries = new Map();
            (Array.isArray(currentCache.gcalCalendars) ? currentCache.gcalCalendars : []).forEach((c) => {
              if (c && c.name) calEntries.set(c.name, { name: c.name, id: c.id || c.name, count: c.count || 0 });
            });
            (Array.isArray(currentCache.gcalEvents) ? currentCache.gcalEvents : []).forEach((ev) => {
              const nm = ev?.calendarName;
              if (nm && !calEntries.has(nm)) calEntries.set(nm, { name: nm, id: ev.calendarId || nm, count: 0 });
            });
            if (calEntries.size === 0) return '<div class="muted" style="font-size:11px">尚無已同步的行事曆清單</div>';
            return Array.from(calEntries.values()).map((c) => {
              const autoManaged = /^(私人|個人|primary|手動新增)$/i.test(c.name) || /family|家庭|weichung\s*chen/i.test(c.name);
              const isChecked = autoManaged || managedList.includes(c.name) || managedList.includes(c.id);
              return `<label class="toggle-row" style="font-size:11.5px;gap:8px"><span>${c.name}${c.count ? ` (${c.count})` : ''}${autoManaged ? ' · <em class="muted">預設核心</em>' : ''}</span><input type="checkbox" data-managed-cal="${c.name}" ${isChecked ? 'checked' : ''} ${autoManaged ? 'disabled' : ''} /></label>`;
            }).join('');
          })()}
        </div>
      </details>

      <details class="settings-group" style="padding:10px 12px;background:rgba(15,23,42,0.04);border-radius:16px;border:1px solid rgba(15,23,42,0.08)">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:800">🔧 進階／NAS 連線與成員設定（一般免調）</summary>
        <div style="display:grid;gap:8px;margin-top:10px">
          <div class="setting-row">
            <label for="drawer-user">家庭成員</label>
            <select id="drawer-user">
              <option value="Wayne" ${String(currentSettings.user).toLowerCase() === 'wayne' ? 'selected' : ''}>Wayne</option>
              <option value="Tammy" ${String(currentSettings.user).toLowerCase() === 'tammy' ? 'selected' : ''}>Tammy</option>
            </select>
          </div>
          <div class="setting-row">
            <label for="drawer-nas">NAS URL（內網/Tailscale 測試用）</label>
            <input id="drawer-nas" type="url" value="${currentSettings.nasUrl}" />
          </div>
          <label class="toggle-row" style="font-size:12px">
            <span>啟動時自動探測 NAS（預設關閉，免等逾時）</span>
            <input id="drawer-nas-auto" type="checkbox" ${nasAuto ? 'checked' : ''} />
          </label>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <span class="mono muted" style="font-size:11px">${latestSync.pingOk ? '🟢 Online' : '⚪ 本機優先'} · ${latestSync.checkedAt ? new Date(latestSync.checkedAt).toLocaleTimeString('zh-TW') : '未探測'}</span>
            <button type="button" id="drawerProbeNasBtn" class="sr-btn">↻ 手動探測</button>
          </div>
        </div>
      </details>

      <button id="save-drawer-btn" class="btn-primary" type="button" style="margin-top:8px">✅ 確認並關閉設定</button>
    </div>
  `;
  if (drawerAc) drawerAc.abort();
  drawerAc = new AbortController();
  const dSig = { signal: drawerAc.signal };

  el.settingsDrawer.classList.remove('hidden');
  document.getElementById('settingsBackdrop')?.classList.remove('hidden');
  document.body.classList.add('drawer-open');

  document.getElementById('close-drawer-btn')?.addEventListener('click', closeSettingsDrawer, dSig);
  const backdrop = document.getElementById('settingsBackdrop');
  if (backdrop) backdrop.onclick = closeSettingsDrawer;

  // ⓘ 浮動說明提示（hover + click）
  el.settingsDrawer.querySelectorAll('[data-managed-cal]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const name = cb.dataset.managedCal;
      const cur = new Set(loadManagedCalendarIds());
      if (cb.checked) cur.add(name);
      else cur.delete(name);
      saveManagedCalendarIds(Array.from(cur));
      renderActiveTab();
    }, dSig);
  });

  el.settingsDrawer.querySelectorAll('.info-tip-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => showFloatingTooltip(btn, btn.dataset.tip));
    btn.addEventListener('mouseleave', () => document.querySelectorAll('.info-tip-pop').forEach((n) => n.remove()));
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      showFloatingTooltip(btn, btn.dataset.tip);
    });
  });

  // 視角切換（原表頭 👤 移入設定抽屜，讓表頭更簡潔）
  document.getElementById('drawerRoleToggleBtn')?.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-role') || 'decider';
    const next = cur === 'decider' ? 'companion' : 'decider';
    document.documentElement.setAttribute('data-role', next);
    localStorage.setItem('life_role_mode', next);
    if (typeof window.__refreshUnifiedTimeline === 'function') window.__refreshUnifiedTimeline();
    openSettingsDrawer();
  });

  // 唯讀分享連結
  document.getElementById('copyReadOnlyUrlBtn')?.addEventListener('click', async () => {
    const url = getReadOnlyShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      alert(`✅ 已複製唯讀分享連結：\n${url}`);
    } catch {
      window.prompt('請複製唯讀分享連結：', url);
    }
  });

  // PIN 控制鈕
  document.getElementById('pinUnlockBtn')?.addEventListener('click', async () => {
    const res = await requirePin('驗證本機權限');
    if (res.ok) openSettingsDrawer();
  });
  document.getElementById('pinLockNowBtn')?.addEventListener('click', () => {
    lockPinSession();
    openSettingsDrawer();
  });
  document.getElementById('pinChangeBtn')?.addEventListener('click', async () => {
    const res = await setupOrChangePin();
    if (res.ok) {
      openSettingsDrawer();
      renderActiveTab();
    }
  });
  document.getElementById('pinResetBtn')?.addEventListener('click', async () => {
    const ok = await requirePin('重設回起始密碼 0000');
    if (!ok.ok) return;
    await resetPinToDefault();
    openSettingsDrawer();
    renderActiveTab();
  });
  const saveDrawerGasInputs = () => {
    const gasUrl = (document.getElementById('drawer-gas-url')?.value || '').trim();
    const bearerToken = (document.getElementById('drawer-gas-token')?.value || '').trim();
    const familyCalId = (document.getElementById('drawer-family-cal')?.value || '').trim();
    const manualOnly = Boolean(document.getElementById('drawer-manual-only')?.checked);
    const includeHolidays = Boolean(document.getElementById('drawer-include-holidays')?.checked);
    const syncMode = document.getElementById('drawer-sync-mode')?.value === 'nas' ? 'nas' : 'gas';
    const nasBridgeUrl = (document.getElementById('drawer-nas-bridge-url')?.value || '').trim();
    saveSyncConfig({ gasUrl, bearerToken, familyCalId, manualOnly, includeHolidays, syncMode, nasBridgeUrl });
    return { gasUrl, bearerToken, familyCalId, manualOnly, includeHolidays, syncMode, nasBridgeUrl };
  };

  document.getElementById('drawer-manual-only')?.addEventListener('change', saveDrawerGasInputs, dSig);
  document.getElementById('drawer-include-holidays')?.addEventListener('change', saveDrawerGasInputs, dSig);
  document.getElementById('drawer-sync-mode')?.addEventListener('change', saveDrawerGasInputs, dSig);
  document.getElementById('drawer-nas-bridge-url')?.addEventListener('change', saveDrawerGasInputs, dSig);
  document.getElementById('drawer-display-tz')?.addEventListener('change', (e) => {
    setDisplayTimeZoneMode(e.target.value || 'smart');
    renderActiveTab();
  }, dSig);

  if (focusToken) {
    setTimeout(() => {
      const tokenEl = document.getElementById('drawer-gas-token');
      if (tokenEl) {
        tokenEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        tokenEl.focus();
      }
    }, 80);
  }

  document.getElementById('drawerCopyBindLinkBtn')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('drawerGasStatus');
    const { gasUrl, bearerToken } = saveDrawerGasInputs();
    if (!bearerToken) {
      if (statusEl) statusEl.textContent = '⚠️ 請先填入 Bearer Token，再產生多裝置綁定連結';
      return;
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    const hashParams = new URLSearchParams();
    hashParams.set('lte_token', bearerToken);
    if (gasUrl && gasUrl !== DEFAULT_GCAL_GAS_URL) {
      hashParams.set('lte_gas', gasUrl);
    }
    const bindUrl = `${base}#${hashParams.toString()}`;
    try {
      await navigator.clipboard.writeText(bindUrl);
      if (statusEl) statusEl.textContent = '🔗 已複製私密綁定連結（使用 #hash 傳遞，不會傳給伺服器，開啟後自動寫入本機並清除網址列）';
    } catch {
      window.prompt('請複製以下私密綁定連結（勿公開分享）：', bindUrl);
    }
  }, dSig);

  document.getElementById('drawerReviewQueueBtn')?.addEventListener('click', async () => {
    const box = document.getElementById('drawerArchiveBox');
    if (!box) return;
    const rules = await getLearnedRules();
    setLearnedRulesCache(rules);
    const pool = [...(currentCache?.gcalEvents || []), ...(currentCache?.rollingTrips || [])];
    const pending = pool
      .map((ev) => ({ ev, res: classifyAndResolve(ev, { calType: ev.scope === 'private' ? 'personal' : 'family', learnedRules: rules }) }))
      .filter((x) => x.res.needsReview);
    box.classList.remove('hidden');
    if (!pending.length) {
      box.innerHTML = `<div class="muted">✅ 目前無低信心待確認事件（已沉澱 ${rules.length} 條學習規則）。</div>`;
      return;
    }
    box.innerHTML = `<div style="font-weight:800;margin-bottom:6px">🤔 待確認（低信心 / 訊號衝突：${pending.length} 筆）</div>` + pending.slice(0, 15).map((x, idx) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 0;border-bottom:1px dashed rgba(100,116,139,0.2)">
        <span><strong>${String(x.ev.date || '')}</strong> ${String(x.ev.title || '').replace(/</g, '&lt;')} <span class="muted">(${Math.round(x.res.confidence * 100)}% · ${x.res.reviewReason})</span></span>
        <button type="button" class="sr-btn active v33-confirm-review-btn" data-idx="${idx}">✅ 確認並學習</button>
      </div>`).join('');
    box.querySelectorAll('.v33-confirm-review-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = pending[Number(btn.dataset.idx)];
        if (!item) return;
        await upsertLearnedRule({
          fingerprint: item.res.fingerprint,
          recurringEventId: item.ev.recurringEventId || '',
          category: item.res.category,
          mediaKey: item.res.mediaKey,
          sourceEventId: item.ev.id || ''
        });
        setLearnedRulesCache(await getLearnedRules());
        btn.closest('div')?.remove();
        renderActiveTab();
      }, dSig);
    });
  }, dSig);

  document.getElementById('drawerSyncGasBtn')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('drawerGasStatus');
    const { gasUrl } = saveDrawerGasInputs();
    if (!gasUrl) {
      if (statusEl) statusEl.textContent = '⚠️ 請先貼上 Apps Script /exec 網址';
      return;
    }
    localStorage.removeItem('life_gcal_use_demo');
    if (statusEl) statusEl.textContent = '⏳ 正在執行同步（含全部日曆）…';
    const res = await syncGoogleCalendar({ force: true, gasUrlOverride: gasUrl });
    if (res.ok) {
      const calHint = Array.isArray(res.calendars) && res.calendars.length
        ? `<br>📚 已同步日曆：${res.calendars.map((c) => `${c.name}(${c.count ?? 0}${c.incremental ? '·增量' : ''})`).join('、')}`
        : '';
      if (statusEl) statusEl.innerHTML = `🟢 同步成功！目前共 ${(res.mergedEvents || res.events || []).length} 筆行程${calHint}`;
    } else if (res.status === 401 || res.reason === 'UNAUTHORIZED') {
      if (statusEl) statusEl.textContent = '🔴 401 未授權：Bearer Token 不正確或空白，請核對 GAS 指令碼屬性 LTE_SYNC_TOKEN';
    } else {
      if (statusEl) statusEl.textContent = `❌ 同步失敗（${res.reason}），請確認 GAS 部署權限與 Bearer Token`;
    }
  }, dSig);

  document.getElementById('drawerFullResetSyncBtn')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('drawerGasStatus');
    saveDrawerGasInputs();
    localStorage.removeItem('life_gcal_use_demo');
    resetSyncTokens();
    if (statusEl) statusEl.textContent = '♻️ 已重置 syncToken，正在重新全量同步全部日曆…';
    const res = await syncGoogleCalendar({ force: true, forceFull: true });
    if (res.ok) {
      const calHint = Array.isArray(res.calendars) && res.calendars.length
        ? `<br>📚 已同步日曆：${res.calendars.map((c) => `${c.name}(${c.count ?? 0})`).join('、')}`
        : '';
      if (statusEl) statusEl.innerHTML = `🟢 全量同步完成（${(res.mergedEvents || res.events || []).length} 筆）${calHint}`;
    } else if (res.status === 401 || res.reason === 'UNAUTHORIZED') {
      if (statusEl) statusEl.textContent = '🔴 全量同步失敗（401 UNAUTHORIZED）：請核對 Bearer Token';
    } else {
      if (statusEl) statusEl.textContent = `❌ 全量同步失敗（${res.reason}）`;
    }
  }, dSig);

  document.getElementById('drawerOpenArchiveBtn')?.addEventListener('click', async () => {
    const box = document.getElementById('drawerArchiveBox');
    if (!box) return;
    const rows = await getDeletedArchive();
    box.classList.remove('hidden');
    if (!rows.length) {
      box.innerHTML = '<div class="muted">🗑️ 垃圾桶目前為空（最多保留 30 筆／30 天）。</div>';
      return;
    }
    box.innerHTML = `<div style="font-weight:800;margin-bottom:6px">🗑️ 近期刪除紀錄（${rows.length}/30）</div>` + rows.map((r) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 0;border-bottom:1px dashed rgba(100,116,139,0.2)">
        <span>${String(r.snapshot?.date || '')} ${String(r.snapshot?.title || '未命名').replace(/</g, '&lt;')}</span>
        <button type="button" class="sr-btn active v33-restore-arch-btn" data-arch-id="${r.archiveId}">↩ 還原</button>
      </div>`).join('');
    box.querySelectorAll('.v33-restore-arch-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await biSyncEngine.restoreFromArchive(btn.dataset.archId);
        if (res.ok && res.event) {
          currentCache.gcalEvents = [...(currentCache.gcalEvents || []), res.event];
          await saveDashboardCache(currentCache);
          renderActiveTab();
          btn.closest('div')?.remove();
        }
      }, dSig);
    });
  }, dSig);

  document.getElementById('drawerViewSyncLogsBtn')?.addEventListener('click', async () => {
    const box = document.getElementById('drawerArchiveBox');
    if (!box) return;
    const logs = await getSyncLogs();
    box.classList.remove('hidden');
    if (!logs.length) {
      box.innerHTML = '<div class="muted">📋 尚無同步紀錄（最多保留 50 筆）。</div>';
      return;
    }
    box.innerHTML = `<div style="font-weight:800;margin-bottom:6px">📋 同步紀錄（最新 ${Math.min(12, logs.length)} / ${logs.length} 筆）</div>` + logs.slice(0, 12).map((l) => `
      <div class="mono" style="font-size:10.5px;padding:2px 0;border-bottom:1px dashed rgba(100,116,139,0.16)">
        ${String(l.ts || '').slice(11, 19)} [${l.dir || ''}/${l.op || (l.incremental ? 'delta' : 'full')}] ${l.ok === false ? '❌ ' + (l.error || '') : '✅ ' + (l.title || `${l.deltaCount ?? 0}筆`)}
      </div>`).join('');
  }, dSig);
  document.getElementById('drawerClearGasBtn')?.addEventListener('click', async () => {
    localStorage.setItem('life_gcal_use_demo', '1');
    currentCache.gcalEvents = [];
    currentCache.gcalUpdatedAt = null;
    await saveDashboardCache(currentCache);
    renderActiveTab();
    const statusEl = document.getElementById('drawerGasStatus');
    if (statusEl) statusEl.textContent = '⚪ 已切回測試範本行程';
  });
  document.getElementById('drawerProbeNasBtn')?.addEventListener('click', async () => {
    await runBackgroundSync(true);
    openSettingsDrawer();
  });

  // 即時套用模組開關並重繪背景頁面
  const applyLiveModulesFromDrawer = async () => {
    const nextModules = normalizeModulesConfig(currentSettings.modules);
    el.settingsDrawer.querySelectorAll('[data-mount]').forEach((cb) => {
      if (nextModules[cb.dataset.mount] && !cb.disabled) {
        nextModules[cb.dataset.mount].mounted = cb.checked;
      }
    });
    el.settingsDrawer.querySelectorAll('[data-micro]').forEach((cb) => {
      const [tabId, microId] = cb.dataset.micro.split('.');
      if (nextModules[tabId]?.micro) {
        nextModules[tabId].micro[microId] = cb.checked;
      }
    });
    currentSettings = { ...currentSettings, modules: nextModules };
    await saveSettings(currentSettings);
    renderActiveTab();
  };

  el.settingsDrawer.querySelectorAll('[data-mount]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const group = cb.closest('.settings-group');
      const indent = group?.querySelector('.micro-indent');
      if (indent) indent.classList.toggle('hidden', !cb.checked);
      if (cb.checked && indent) {
        const micros = Array.from(indent.querySelectorAll('[data-micro]'));
        if (micros.length > 0 && micros.every((m) => !m.checked)) {
          micros.forEach((m) => { m.checked = true; });
        }
      }
      await applyLiveModulesFromDrawer();
    });
  });
  el.settingsDrawer.querySelectorAll('[data-micro]').forEach((cb) => {
    cb.addEventListener('change', applyLiveModulesFromDrawer);
  });
  el.settingsDrawer.querySelectorAll('[data-select-all]').forEach((allCb) => {
    allCb.addEventListener('change', async () => {
      const group = allCb.closest('.settings-group');
      group?.querySelectorAll('[data-micro]').forEach((m) => { m.checked = allCb.checked; });
      await applyLiveModulesFromDrawer();
    });
  });
  document.getElementById('save-drawer-btn').onclick = async () => {
    const auth = await requirePin('儲存成員與連線設定');
    if (!auth.ok) return;

    const nextUser = document.getElementById('drawer-user')?.value || currentSettings.user;
    const nextNas = document.getElementById('drawer-nas')?.value.trim() || currentSettings.nasUrl;
    const nextNasAuto = document.getElementById('drawer-nas-auto')?.checked;
    localStorage.setItem('life_nas_auto_sync', nextNasAuto ? '1' : '0');

    await applyLiveModulesFromDrawer();
    currentSettings = { ...currentSettings, user: nextUser, nasUrl: nextNas };
    await saveSettings(currentSettings);
    await enqueuePendingOp({ type: 'UPDATE_SETTINGS', payload: currentSettings });
    closeSettingsDrawer();
    renderActiveTab();
  };
}

let _tripSnapshotMeta = null;
async function loadTripSnapshotFallback() {
  if (_tripSnapshotMeta) return _tripSnapshotMeta;
  try {
    const res = await fetch('./data/trip-snapshot.json?v=33.5', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.snapshotAt) return null;
    // Read-only in memory only — never write snapshot payload to localStorage
    const snapEvents = Array.isArray(data.events)
      ? data.events.map((ev, idx) => ({
          id: ev.id || `snap-${idx}`,
          date: ev.date || '',
          endDate: ev.endDate || '',
          time: ev.time || '全天',
          endTime: ev.endTime || '',
          title: ev.title || '未命名行程',
          location: ev.location || '',
          category: ev.type || ev.category || '行程',
          type: ev.type || ev.category || '',
          calendarName: '共用',
          calendarColor: '#039be5',
          scope: 'shared',
          note: [ev.bookingRef ? `訂位代碼：${ev.bookingRef}` : '', ev.pnr ? `PNR：${ev.pnr}` : '', ev.seats ? `座位：${ev.seats}` : '', ev.amount || '', ev.icCardStatus || ''].filter(Boolean).join(' · '),
          source: 'trip-snapshot'
        }))
      : [];
    _tripSnapshotMeta = {
      snapshotAt: data.snapshotAt,
      eventCount: snapEvents.length,
      version: data.version || 'v33.5'
    };
    window.__tripSnapshotAt = data.snapshotAt;
    window.__tripSnapshotMeta = _tripSnapshotMeta;
    window.__tripSnapshotEvents = snapEvents;
    updateSnapshotBadgeLabel();
    return _tripSnapshotMeta;
  } catch {
    return null;
  }
}

function updateSnapshotBadgeLabel() {
  const pill = el.syncPill;
  if (!pill || !window.__tripSnapshotAt) return;
  const d = new Date(window.__tripSnapshotAt);
  if (Number.isNaN(d.getTime())) return;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const mmdd = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  if (pill.classList.contains('offline')) {
    pill.textContent = `離線快照 · ${mmdd} ${hh}:${mm}`;
  }
}

async function syncGoogleCalendar({ force = false, forceFull = false, gasUrlOverride = '' } = {}) {
  if (localStorage.getItem('life_gcal_use_demo') === '1' && !gasUrlOverride) {
    return { ok: false, reason: 'DEMO_MODE', events: [] };
  }
  const hasCached = Array.isArray(currentCache?.gcalEvents) && currentCache.gcalEvents.length > 0;
  if (navigator.onLine === false) {
    await loadTripSnapshotFallback();
    setStatusBadge('offline', window.__tripSnapshotAt ? `離線快照 · ${new Date(window.__tripSnapshotAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })}` : '離線快取');
    if (!hasCached) renderActiveTab();
    return { ok: false, reason: 'OFFLINE', events: [], snapshotFallback: true };
  }
  if (gasUrlOverride) saveSyncConfig({ gasUrl: gasUrlOverride });
  const cfg = getSyncConfig();
  const gasUrl = (cfg.gasUrl || DEFAULT_GCAL_GAS_URL).trim();
  if (!gasUrl) return { ok: false, reason: 'NO_GAS_URL', events: [] };
  if (!force && cfg.manualOnly) {
    return { ok: false, skipped: true, reason: 'MANUAL_ONLY', events: currentCache?.gcalEvents || [] };
  }

  // 優先使用 v33.x 雙向同步引擎（含預設 GAS 網址與 Token 驗證）
  const biRes = await biSyncEngine.syncNow({ readonly: isReadOnlyMode(), force, forceFull });
  if (biRes && biRes.ok && !biRes.throttled) {
    window.__gcalAuthError = '';
    return biRes;
  }
  if (biRes && (biRes.status === 401 || biRes.reason === 'UNAUTHORIZED')) {
    window.__gcalAuthError = 'UNAUTHORIZED';
    await loadTripSnapshotFallback();
    setStatusBadge('error', '需驗證 Token (401)');
    renderActiveTab();
    return biRes;
  }

  const lastTs = currentCache?.gcalUpdatedAt ? Date.parse(currentCache.gcalUpdatedAt) : 0;
  if (!force && hasCached && (Date.now() - lastTs < 180000)) {
    setStatusBadge('fresh', `Google 行事曆 · ${currentCache.gcalEvents.length} 筆`);
    return { ok: true, cached: true, events: currentCache.gcalEvents, calendars: currentCache.gcalCalendars || [], scriptVersion: currentCache.gcalScriptVersion || 1 };
  }
  setStatusBadge('syncing', '同步 Google 行事曆…');
  const res = await pullCalendarFromGas(gasUrl, {
    readonly: isReadOnlyMode(),
    days: 180,
    pastDays: 14,
    includeHidden: true,
    includeHolidays: Boolean(cfg.includeHolidays),
    bearerToken: cfg.bearerToken || ''
  });
  if (res.ok) {
    window.__gcalAuthError = '';
    const prevSig = JSON.stringify((currentCache.gcalEvents || []).map((e) => [e.id, e.date, e.time, e.title, e.location, e.category]));
    const nextSig = JSON.stringify((res.events || []).map((e) => [e.id, e.date, e.time, e.title, e.location, e.category]));
    currentCache.gcalEvents = res.events;
    currentCache.gcalUpdatedAt = res.generatedAt;
    currentCache.gcalCalendars = res.calendars || [];
    currentCache.gcalScriptVersion = res.scriptVersion || 1;
    await saveDashboardCache(currentCache);
    setStatusBadge('fresh', `Google 行事曆已同步 · ${res.events.length} 筆`);
    if (force || prevSig !== nextSig) {
      renderActiveTab();
    }
  } else if (res.status === 401 || res.reason === 'UNAUTHORIZED') {
    window.__gcalAuthError = 'UNAUTHORIZED';
    await loadTripSnapshotFallback();
    setStatusBadge('error', '需驗證 Token (401)');
    renderActiveTab();
  } else {
    await loadTripSnapshotFallback();
    const snapTs = window.__tripSnapshotAt ? ` · 快照 ${new Date(window.__tripSnapshotAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })}` : '';
    setStatusBadge(hasCached ? 'fresh' : 'offline', hasCached ? `Google 快取 · ${currentCache.gcalEvents.length} 筆${snapTs}` : `離線快照${snapTs}`);
    if (!hasCached) renderActiveTab();
  }
  return res;
}

async function runBackgroundSync(force = false) {
  if (!force && localStorage.getItem('life_nas_auto_sync') !== '1') {
    if (Array.isArray(currentCache?.gcalEvents) && currentCache.gcalEvents.length) {
      setStatusBadge('fresh', `Google 快取 · ${currentCache.gcalEvents.length} 筆`);
    } else {
      setStatusBadge('offline', '離線快取');
    }
    return;
  }
  setStatusBadge('syncing');
  const result = await probeNas(currentSettings.nasUrl, currentSettings.user);
  if (result.familyRules) currentCache.familyRules = result.familyRules;
  if (result.profile) currentCache.profile = result.profile;
  if (result.packsIndex) currentCache.packsIndex = result.packsIndex;

  let calSyncedCount = 0;
  let etagSavedTraffic = false;
  if (result.online) {
    const [calRes, stateRes] = await Promise.all([
      pullCalendarFromNas(currentSettings.nasUrl, { readonly: isReadOnlyMode(), force }),
      pullSharedStateFromNas(currentSettings.nasUrl, { force })
    ]);
    if (calRes.notModified) etagSavedTraffic = true;
    if (calRes.status === 200 && Array.isArray(calRes.data?.events) && calRes.data.events.length > 0) {
      currentCache.nasCalendarEvents = calRes.data.events;
      currentCache.nasCalendarUpdatedAt = calRes.data.generatedAt || new Date().toISOString();
      calSyncedCount = calRes.data.events.length;
    }
    if (stateRes.status === 200 && stateRes.data) {
      if (Array.isArray(stateRes.data.hiddenIds)) {
        try {
          const localIds = JSON.parse(localStorage.getItem('life_hidden_event_ids_v1') || '[]');
          const merged = [...new Set([...localIds, ...stateRes.data.hiddenIds])];
          localStorage.setItem('life_hidden_event_ids_v1', JSON.stringify(merged));
        } catch {}
      }
    }
  }

  currentCache.latestSync = {
    status: result.online ? 'fresh' : 'offline',
    checkedAt: result.checkedAt,
    pingOk: result.pingOk,
    latest: result.latest,
    calSyncedCount,
    etagSavedTraffic
  };
  await saveDashboardCache(currentCache);
  setStatusBadge(result.online ? 'fresh' : 'offline');
  renderActiveTab();
}

const nasAutoSync = createAutoSyncController({
  getConfig: () => ({
    enabled: localStorage.getItem('life_nas_auto_sync') === '1',
    nasUrl: currentSettings?.nasUrl || '',
    intervalMs: 300000 // 每 5 分鐘以 ETag 輕量檢查（未異動近 0 KB，背景分頁自動暫停）
  }),
  onSync: (force) => runBackgroundSync(force)
});
nasAutoSync.start();

function bindGlobalEvents() {
  // 全域輸入框保護：確保所有 input / textarea / select 點擊與輸入絕不被卡片收合或抽屜事件干擾
  ['mousedown', 'pointerdown', 'click'].forEach((evt) => {
    el.tabMountPoint.addEventListener(evt, (e) => {
      if (e.target.closest('input, select, textarea')) {
        e.stopPropagation();
      }
    }, false);
  });

  el.bnavBar.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    e.stopPropagation();
    tabScrollMap[activeTab] = window.scrollY;
    activeTab = btn.dataset.tab;
    searchKeyword = '';
    renderActiveTab();
    window.scrollTo(0, tabScrollMap[activeTab] || 0);
  });

  el.tabMountPoint.addEventListener('change', async (e) => {
    const presetSel = e.target.closest('#presetModeSel');
    if (presetSel && presetSel.value && presetSel.value !== 'custom') {
      currentSettings = { ...currentSettings, modules: applyPresetToModules(currentSettings.modules, presetSel.value) };
      await saveSettings(currentSettings);
      renderActiveTab();
    }
  });

  el.tabMountPoint.addEventListener('click', async (e) => {
    const qrBtn = e.target.closest('.qr-toggle-btn');
    if (qrBtn) {
      const card = qrBtn.closest('.puzzle-card');
      const drawer = card?.querySelector('.qr-drawer');
      if (!drawer) return;
      const expanded = qrBtn.getAttribute('aria-expanded') === 'true';
      qrBtn.setAttribute('aria-expanded', String(!expanded));
      drawer.classList.toggle('hidden', expanded);
      const img = drawer.querySelector('.qr-image');
      if (!expanded && img?.dataset.src && drawer.dataset.loaded !== 'true') {
        img.src = img.dataset.src;
        drawer.dataset.loaded = 'true';
      } else if (expanded && img) {
        img.removeAttribute('src');
        drawer.dataset.loaded = 'false';
      }
      return;
    }

    const bgBtn = e.target.closest('.action-bg-btn');
    if (bgBtn) {
      const banner = el.tabMountPoint.querySelector('.p-bg-img');
      if (banner) {
        const nextIdx = (Number(banner.dataset.idx || 0) + 1) % 4;
        banner.dataset.idx = String(nextIdx);
        banner.style.background = getZeroAiBackdrop(nextIdx);
      }
      return;
    }

    const hideBtn = e.target.closest('.action-hide-btn');
    if (hideBtn) {
      const id = hideBtn.dataset.id;
      try {
        const list = JSON.parse(localStorage.getItem('life_hidden_event_ids_v1') || '[]');
        if (!list.includes(id)) list.push(id);
        localStorage.setItem('life_hidden_event_ids_v1', JSON.stringify(list));
      } catch {}
      renderActiveTab();
      return;
    }

    const unhideBtn = e.target.closest('.action-unhide-btn');
    if (unhideBtn) {
      const id = unhideBtn.dataset.id;
      try {
        const list = JSON.parse(localStorage.getItem('life_hidden_event_ids_v1') || '[]').filter((x) => x !== id);
        localStorage.setItem('life_hidden_event_ids_v1', JSON.stringify(list));
      } catch {}
      renderActiveTab();
      return;
    }

    const modeBtn = e.target.closest('#presetModeBtn');
    if (modeBtn) {
      e.stopPropagation();
      const pop = document.getElementById('presetModePop');
      if (pop) {
        const willOpen = pop.classList.contains('hidden');
        pop.classList.toggle('hidden', !willOpen);
        modeBtn.setAttribute('aria-expanded', String(willOpen));
      }
      return;
    }

    const modeItem = e.target.closest('.mode-menu-item[data-preset]');
    if (modeItem) {
      e.stopPropagation();
      const pid = modeItem.dataset.preset;
      document.getElementById('presetModePop')?.classList.add('hidden');
      currentSettings = { ...currentSettings, modules: applyPresetToModules(currentSettings.modules, pid) };
      await saveSettings(currentSettings);
      renderActiveTab();
      return;
    }

    const nearbyCpnBtn = e.target.closest('.action-nearby-coupons-btn');
    if (nearbyCpnBtn) {
      e.stopPropagation();
      const loc = nearbyCpnBtn.dataset.loc || '';
      const kw = /成田|nrt/i.test(loc) ? '成田'
        : /羽田|hnd/i.test(loc) ? '羽田'
        : /神田|kanda/i.test(loc) ? '神田'
        : /銀座|ginza|八丁堀|mimaru/i.test(loc) ? '銀座'
        : /新宿|shinjuku/i.test(loc) ? '新宿'
        : /池袋|ikebukuro/i.test(loc) ? '池袋'
        : /斑尾|長野|飯山|madarao/i.test(loc) ? '長野'
        : /東京|tokyo/i.test(loc) ? '東京' : '';
      sessionStorage.setItem('life_coupon_prefill_kw', kw);
      activeTab = 'coupons';
      renderActiveTab();
      window.scrollTo(0, 0);
      return;
    }

    const passBigBtn = e.target.closest('.action-pass-bigcard-btn');
    if (passBigBtn) {
      e.stopPropagation();
      const title = passBigBtn.dataset.title || '旅遊票證';
      const date = passBigBtn.dataset.date || '';
      const time = passBigBtn.dataset.time || '';
      const loc = passBigBtn.dataset.loc || '';
      const note = passBigBtn.dataset.note || '';
      const url = passBigBtn.dataset.url || (/eva|br\d+|長榮/i.test(title) ? 'https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx' : (loc ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}` : ''));
      const codeMatch = note.match(/代碼[：:]\s*([A-Z0-9-]+)/i) || title.match(/\b(BR\d+|WK\d+)\b/i);
      const qrVal = codeMatch ? codeMatch[1] : `${title} ${date} ${time}`;
      openFullscreenModal({
        title,
        subtitle: `🎫 旅遊票證大字卡 · ${date} ${time}`,
        bigText: `${loc || title}${note ? `\n${note}` : ''}`,
        subText: '請於報到櫃台、登機口或飯店櫃檯直接出示此大字卡',
        qrCode: qrVal,
        linkUrl: url,
        linkLabel: /eva|br\d+|長榮/i.test(title) ? '✈️ 開啟長榮報到／登機證' : '📍 開啟地點地圖'
      });
      return;
    }

    const presetBtn = e.target.closest('.quick-preset-btn');
    if (presetBtn) {
      const pid = presetBtn.dataset.preset;
      currentSettings = { ...currentSettings, modules: applyPresetToModules(currentSettings.modules, pid) };
      await saveSettings(currentSettings);
      renderActiveTab();
      return;
    }

    if (e.target.closest('.dismiss-smart-btn')) {
      sessionStorage.setItem('life_dismiss_smart_mount', '1');
      e.target.closest('.smart-mount-banner')?.remove();
      return;
    }

    const toolkitJumpBtn = e.target.closest('.toolkit-jump-btn');
    if (toolkitJumpBtn) {
      localStorage.setItem('life_toolkit_subtab', toolkitJumpBtn.dataset.subtab || 'packing');
      activeTab = 'toolkit';
      renderActiveTab();
      window.scrollTo(0, 0);
      return;
    }

    const editBtn = e.target.closest('.action-edit-btn');
    if (editBtn) {
      e.stopPropagation();
      if (typeof window.__openEditEventModal === 'function') {
        window.__openEditEventModal(editBtn.dataset.id);
      }
      return;
    }

    const trashBtn = e.target.closest('.action-trash-btn');
    if (trashBtn) {
      e.stopPropagation();
      const auth = await requirePin('從 Google 日曆刪除並同步移除');
      if (!auth.ok) return;
      const id = trashBtn.dataset.id;
      const card = trashBtn.closest('.puzzle-card');
      const gcalList = Array.isArray(currentCache.gcalEvents) ? currentCache.gcalEvents : [];
      const gIdx = gcalList.findIndex((t) => t.id === id);
      if (gIdx >= 0) {
        const [removed] = gcalList.splice(gIdx, 1);
        currentCache.gcalEvents = gcalList;
        await saveDashboardCache(currentCache);
        const archive = await biSyncEngine.enqueueDelete(removed);
        renderActiveTab();
        showUndoDeleteToast(archive, async (restored) => {
          currentCache.gcalEvents = [...(currentCache.gcalEvents || []), restored];
          await saveDashboardCache(currentCache);
          renderActiveTab();
        });
        return;
      }
      try {
        const customList = JSON.parse(localStorage.getItem('life_custom_events_v25') || '[]');
        const cIdx = Array.isArray(customList) ? customList.findIndex((t) => t.id === id) : -1;
        if (cIdx >= 0) {
          const [removed] = customList.splice(cIdx, 1);
          localStorage.setItem('life_custom_events_v25', JSON.stringify(customList));
          const archive = await biSyncEngine.enqueueDelete(removed);
          renderActiveTab();
          showUndoDeleteToast(archive, (restored) => {
            const cur = JSON.parse(localStorage.getItem('life_custom_events_v25') || '[]');
            cur.unshift(restored);
            localStorage.setItem('life_custom_events_v25', JSON.stringify(cur));
            renderActiveTab();
          });
          return;
        }
      } catch {}
      const idx = (currentCache.rollingTrips || []).findIndex((t) => t.id === id);
      if (idx >= 0) {
        const [removed] = currentCache.rollingTrips.splice(idx, 1);
        currentCache.trash = [...(currentCache.trash || []), removed];
        await saveDashboardCache(currentCache);
        const archive = await biSyncEngine.enqueueDelete(removed);
        renderActiveTab();
        showUndoDeleteToast(archive, async (restored) => {
          currentCache.rollingTrips = [...(currentCache.rollingTrips || []), restored];
          await saveDashboardCache(currentCache);
          renderActiveTab();
        });
      } else if (card) {
        const archive = await biSyncEngine.enqueueDelete({
          id,
          title: card.querySelector('.trip-title')?.textContent?.trim() || '行程',
          date: card.dataset.date || '',
          time: card.dataset.time || '',
          location: card.dataset.loc || ''
        });
        showUndoDeleteToast(archive, () => renderActiveTab());
      }
      return;
    }

    if (e.target.closest('#restore-trash-btn')) {
      const auth = await requirePin('復原已移除行程');
      if (!auth.ok) return;
      if (currentCache.trash?.length) {
        currentCache.rollingTrips = [...(currentCache.rollingTrips || []), ...currentCache.trash];
        currentCache.trash = [];
        await saveDashboardCache(currentCache);
        renderActiveTab();
      }
    }
  });

  el.headerAddEvBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof window.__openAddEventModal === 'function') window.__openAddEventModal();
  });
  el.manualSyncBtn?.addEventListener('click', async () => {
    await syncGoogleCalendar({ force: true });
    if (localStorage.getItem('life_nas_auto_sync') === '1') {
      await runBackgroundSync(true);
    }
  });
  el.settingsDrawerBtn?.addEventListener('click', openSettingsDrawer);
  window.addEventListener('lte-rerender-tab', () => renderActiveTab());
  window.addEventListener('lte-media-manifest-ready', () => {
    if (activeTab === 'daily') renderActiveTab();
  });
  el.shareFab.addEventListener('click', () => {
    const text = `行程摘要 (${currentSettings.user}) - ${activeTab}`;
    if (navigator.share) navigator.share({ title: '行程摘要', text }).catch(() => {});
    else navigator.clipboard?.writeText(text);
  });
}

function consumeHashTokenBinding() {
  try {
    const rawHash = String(window.location.hash || '').replace(/^#/, '');
    if (!rawHash || (!rawHash.includes('lte_token=') && !rawHash.includes('lte_gas='))) return false;
    const params = new URLSearchParams(rawHash);
    const token = (params.get('lte_token') || '').trim();
    const gas = (params.get('lte_gas') || '').trim();
    if (!token && !gas) return false;
    const patch = {};
    if (token) patch.bearerToken = token;
    if (gas) patch.gasUrl = gas;
    saveSyncConfig(patch);
    localStorage.removeItem('life_gcal_use_demo');
    resetSyncTokens();
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    return true;
  } catch {
    return false;
  }
}

async function init() {
  try {
    const justBoundToken = consumeHashTokenBinding();
    if ('serviceWorker' in navigator) {
      const isLocalHost = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname);
      if (isLocalHost) {
        // Local preview: never register SW, and unregister any old SW + clear stale static caches
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => r.unregister().catch(() => {}));
        }).catch(() => {});
        if ('caches' in window) {
          caches.keys().then((keys) => {
            keys.filter((k) => k.startsWith('life-engine-')).forEach((k) => caches.delete(k).catch(() => {}));
          }).catch(() => {});
        }
      } else {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    }
    if (el.brandLogo) el.brandLogo.innerHTML = BRAND_SVG;
    await ensurePinInitialized();
    [currentSettings, currentCache] = await Promise.all([
      loadSettings(),
      loadDashboardCache(),
      ensureMediaManifestLoaded(),
      getLearnedRules().then((r) => setLearnedRulesCache(r)).catch(() => {})
    ]);
    currentSettings.modules = normalizeModulesConfig(currentSettings.modules);
    applySkyMode();
    startAmbientSnow();
    initWeatherWidget();
    initLayoutEditor();
    bindGlobalEvents();
    renderActiveTab();
    runBackgroundSync();
    // 啟用 v33.0 事件驅動雙向同步生命週期（僅於切回前景 >180s 或手動觸發，嚴禁 setInterval）
    biSyncEngine.startLifecycleHooks({ getReadOnly: isReadOnlyMode });
    if (justBoundToken || !getSyncConfig().manualOnly) {
      syncGoogleCalendar({ force: justBoundToken, forceFull: justBoundToken }).catch(() => {});
    }
  } catch (err) {
    if (el.tabMountPoint) {
      el.tabMountPoint.innerHTML = `<div class="card" style="color:#dc2626"><strong>啟動失敗</strong><pre style="white-space:pre-wrap;font-size:12px;margin-top:8px">${err?.stack || err?.message || err}</pre></div>`;
    }
    console.error('[init error]', err);
  }
}

init();


/* v6: Role switcher (decider / companion), tap-outside dismissal & low-interference sync pill */
(() => {
  const applyRole = (role) => {
    const r = role === 'companion' ? 'companion' : 'decider';
    document.documentElement.setAttribute('data-role', r);
    localStorage.setItem('life_role_mode', r);
    const btn = document.getElementById('roleToggleBtn');
    if (btn) {
      btn.textContent = r === 'companion' ? '👥' : '👤';
      btn.title = r === 'companion' ? '同行者視角（點擊切換決策者）' : '決策者視角（點擊切換同行者）';
    }
  };
  applyRole(localStorage.getItem('life_role_mode') || 'decider');
  document.getElementById('roleToggleBtn')?.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-role') || 'decider';
    applyRole(cur === 'decider' ? 'companion' : 'decider');
  });

  document.addEventListener('click', async (e) => {
    if (!e.target.closest('.trip-card.expanded')) {
      document.querySelectorAll('.trip-card.expanded').forEach((c) => c.classList.remove('expanded'));
    }
    if (!e.target.closest('.qr-drawer') && !e.target.closest('.qr-toggle-btn')) {
      document.querySelectorAll('.qr-drawer:not(.hidden)').forEach((d) => {
        d.classList.add('hidden');
        const img = d.querySelector('img');
        if (img) { img.removeAttribute('src'); img.src = ''; }
        d.dataset.loaded = 'false';
      });
      document.querySelectorAll('.qr-toggle-btn[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    }
  });
})();


/* v8: L3 Pack Registry & Mounter + True DOM Re-render + Tap-outside Settings Drawer */
import('./pack-engine.js').then(({ loadAndMergeTimeline, renderSettingsDrawerV7 }) => {
  const refreshV8 = async () => {
    const state = await loadAndMergeTimeline();
    window.__v7State = state;
    const drawer = document.getElementById('settingsDrawer');
    if (drawer) renderSettingsDrawerV7(drawer, state, refreshV8);
    if (currentSettings && currentCache && !document.querySelector('#tripRouteMap .leaflet-container, #exploreMap .leaflet-container')) {
      renderActiveTab();
    }
  };
  document.getElementById('roleToggleBtn')?.addEventListener('click', () => setTimeout(refreshV8, 0));
  document.addEventListener('click', async (e) => {
    const modePop = document.getElementById('presetModePop');
    if (modePop && !modePop.classList.contains('hidden') && !e.target.closest('.mode-menu-wrap')) {
      modePop.classList.add('hidden');
      document.getElementById('presetModeBtn')?.setAttribute('aria-expanded', 'false');
    }
    const calPop = document.getElementById('calRangeMenuPop');
    if (calPop && !calPop.classList.contains('hidden') && !e.target.closest('.mode-menu-wrap')) {
      calPop.classList.add('hidden');
      document.getElementById('calRangeMenuBtn')?.setAttribute('aria-expanded', 'false');
    }
    const expPop = document.getElementById('cpnExportMenuPop');
    if (expPop && !expPop.classList.contains('hidden') && !e.target.closest('.mode-menu-wrap')) {
      expPop.classList.add('hidden');
    }
    const drawer = document.getElementById('settingsDrawer');
    if (drawer && !drawer.classList.contains('hidden') && !e.target.closest('#settingsDrawer') && !e.target.closest('#settings-drawer-btn') && !e.target.closest('#bnavBar, .bnav, .info-tip-pop')) {
      closeSettingsDrawer();
    }
  });
  window.__refreshUnifiedTimeline = refreshV8;
  refreshV8();
});

/* v32.28: Removed automatic controllerchange window.location.reload() to prevent reload loops */

/* v18: Copy booking/ticket code with tactile emerald feedback (dead v10/v14/v15 legacy panels removed in v32.0) */
document.addEventListener('click', async (e) => {
  const copyBtn = e.target.closest('.v18-copy-code');
  if (!copyBtn) return;
  e.preventDefault();
  e.stopPropagation();
  const code = copyBtn.dataset.copyCode;
  try { await navigator.clipboard.writeText(code); } catch (_) {}
  const orig = copyBtn.textContent;
  copyBtn.textContent = '✓ 已複製';
  copyBtn.classList.add('is-copied');
  setTimeout(() => {
    copyBtn.textContent = orig;
    copyBtn.classList.remove('is-copied');
  }, 1400);
});

/* v24: Card expand/collapse, click-outside-to-collapse, and strict 3-tier media selection */
(() => {
  const MEDIA_ROTATE_KEY = 'life_media_rotate_v24';
  const ZH_EN_MAP = {
    '滑雪': 'skiing', '雪場': 'ski resort', '雪具': 'ski gear', '纜車': 'gondola',
    '飯店': 'hotel', '住宿': 'hotel', '溫泉': 'onsen', '拉麵': 'ramen',
    '燒肉': 'yakiniku', '壽司': 'sushi', '咖啡': 'cafe', '機場': 'airport',
    '車站': 'train station', '購物': 'shopping', '百貨': 'department store',
    '神社': 'shrine', '公園': 'park', '醫院': 'hospital', '藥妝': 'pharmacy'
  };

  function getRotateMap() {
    try { return JSON.parse(localStorage.getItem(MEDIA_ROTATE_KEY) || '{}'); } catch (_) { return {}; }
  }

  function toEnKeyword(text = '') {
    for (const [zh, en] of Object.entries(ZH_EN_MAP)) {
      if (text.includes(zh)) return en;
    }
    return text.trim();
  }

  // Strict 3-tier image selection: 1) location/venue -> 2) activity theme (shopping/ski-gear never falls back to hotel) -> 3) generic fallback
  window.selectEventMedia = function selectEventMedia(ev = {}) {
    const isSaveData = Boolean(navigator.connection && navigator.connection.saveData);
    if (!navigator.onLine || isSaveData) {
      return { mode: 'gradient', url: '', label: '離線／省流漸層' };
    }
    const rotateMap = getRotateMap();
    const idx = rotateMap[ev.id] || 0;
    const type = (ev.type || ev.category || '').toLowerCase();
    const venue = ev.venue || ev.location || ev.title || '';
    const isShopOrGear = /shop|shopping|gear|rental|購物|雪具|租借/.test(`${type} ${ev.title || ''}`);

    // Tier 1: Location / Venue
    const tier1 = Array.isArray(ev.venueImages) ? ev.venueImages : [];
    if (tier1.length > 0) {
      return { mode: 'image', url: tier1[idx % tier1.length], tier: 1 };
    }

    // Tier 2: Activity Theme (strictly forbid shopping/ski-gear falling back to hotel)
    const kw = toEnKeyword(ev.theme || ev.title || type);
    if (ev.domain) {
      const fav = `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(ev.domain)}`;
      return { mode: 'image', url: fav, tier: 2 };
    }
    if (!isShopOrGear && /hotel|stay|住宿|飯店/.test(`${type} ${ev.title || ''}`)) {
      return { mode: 'wikimedia', query: kw || 'hotel', tier: 2 };
    }
    if (kw) {
      return { mode: 'wikimedia', query: kw, tier: 2 };
    }

    // Tier 3: Generic fallback
    return { mode: 'gradient', url: '', tier: 3 };
  };

  window.rotateEventMedia = function rotateEventMedia(eventId) {
    if (!eventId) return 0;
    const map = getRotateMap();
    map[eventId] = (map[eventId] || 0) + 1;
    try { localStorage.setItem(MEDIA_ROTATE_KEY, JSON.stringify(map)); } catch (_) {}
    return map[eventId];
  };

  window.releaseVoucherTempRef = function releaseVoucherTempRef(imgEl) {
    if (imgEl && imgEl.src && imgEl.src.startsWith('blob:')) {
      try { URL.revokeObjectURL(imgEl.src); } catch (_) {}
      imgEl.removeAttribute('src');
    }
  };

  // Global click-outside-to-collapse & card expand with visual-anchor scroll-lock
  document.addEventListener('click', (e) => {
    if (e.target.closest('button, a, input, textarea, select, label, .trip-note, .qr-drawer, .card-actions, .btn-row, .p-det, .desk-inspector, .desk-inspector-card, #tripRouteMap, .leaflet-container, .lte-fullscreen-overlay, #settingsDrawer, .bnav')) {
      return;
    }
    const card = e.target.closest('.puzzle-card');
    if (!card) {
      const openCards = Array.from(document.querySelectorAll('.puzzle-card.is-open'));
      if (openCards.length) {
        const refCard = openCards.find((c) => {
          const r = c.getBoundingClientRect();
          return r.bottom > 0 && r.top < window.innerHeight;
        }) || openCards[0];
        const beforeTop = refCard ? refCard.getBoundingClientRect().top : 0;
        openCards.forEach((c) => {
          c.classList.remove('is-open');
          c.setAttribute('aria-expanded', 'false');
        });
        if (refCard) {
          const delta = refCard.getBoundingClientRect().top - beforeTop;
          if (Math.abs(delta) > 1) {
            window.scrollBy({ top: delta, behavior: 'instant' });
          }
        }
      }
      return;
    }
    const insp = document.getElementById('v25DeskInspector');
    const deskInspectorVisible = window.innerWidth >= 860 && Boolean(insp) && window.getComputedStyle(insp).display !== 'none' && insp.offsetParent !== null;
    if (deskInspectorVisible) {
      document.querySelectorAll('.puzzle-card.is-active').forEach((c) => c.classList.remove('is-active'));
      card.classList.add('is-active');
      if (typeof window.__syncDeskInspector === 'function') {
        window.__syncDeskInspector(card);
      }
      if (typeof window.__focusRouteMapByEvId === 'function' && card.dataset.evId) {
        window.__focusRouteMapByEvId(card.dataset.evId);
      }
      return;
    }
    const beforeTop = card.getBoundingClientRect().top;
    const wasOpen = card.classList.contains('is-open');
    document.querySelectorAll('.puzzle-card.is-open').forEach((c) => {
      if (c !== card) {
        c.classList.remove('is-open');
        c.setAttribute('aria-expanded', 'false');
      }
    });
    const nextOpen = !wasOpen;
    card.classList.toggle('is-open', nextOpen);
    card.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (nextOpen && typeof window.__syncMobileCardDet === 'function') {
      window.__syncMobileCardDet(card);
    }
    const delta = card.getBoundingClientRect().top - beforeTop;
    if (Math.abs(delta) > 1) {
      window.scrollBy({ top: delta, behavior: 'instant' });
    }
  });
})();

/* v25 / v32.16: Desktop Inspector, + Add/Edit Event & Category Modal, Packing Gear, and Family Notes */
(() => {
  const NOTES_KEY = 'life_notes_v25';
  const GEAR_KEY = 'life_gear_v25';
  const CUSTOM_EV_KEY = 'life_custom_events_v25';
  const EV_OVERRIDES_KEY = 'life_event_overrides_v1';
  const CUSTOM_CATS_KEY = 'life_custom_ev_cats_v1';

  const normType = (t) => normalizeCanonicalType(t) || 'medical_prep';

  const loadJson = (k, fb = {}) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || fb; } catch (_) { return fb; } };
  const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function getCustomCatsList() {
    const arr = loadJson(CUSTOM_CATS_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }
  function ensureCustomCatLocal(label) {
    const clean = String(label || '').trim();
    if (!clean) return null;
    const list = getCustomCatsList();
    const hit = list.find((c) => c.label === clean);
    if (hit) return hit.id;
    const id = `uc-${Date.now()}`;
    list.push({ id, label: clean });
    saveJson(CUSTOM_CATS_KEY, list);
    return id;
  }
  function buildTypeOptionsHtml(selectedVal = 'dining') {
    const cur = normType(selectedVal);
    const customList = getCustomCatsList();
    return BUILTIN_CAT_OPTIONS.map(([val, lbl]) => `<option value="${val}"${cur === val ? ' selected' : ''}>${lbl}</option>`).join('') +
      customList.map((c) => `<option value="${escHtml(c.id)}"${cur === c.id ? ' selected' : ''}>🏷️ ${escHtml(c.label)}</option>`).join('') +
      '<option value="__new__">＋ 自訂新類別...</option>';
  }

  let modalState = { mode: 'add', evId: '', isCustom: false, origTitle: '', origType: '', origLoc: '' };

  function ensureModal() {
    if (document.getElementById('v25AddModalBackdrop')) return;
    const wrap = document.createElement('div');
    wrap.id = 'v25AddModalBackdrop';
    wrap.className = 'v25-modal-backdrop hidden';
    wrap.innerHTML = `
      <div class="v25-modal" role="dialog" aria-label="新增或修訂行程事件">
        <div class="v25-modal-head">
          <strong id="v25ModalHeading" style="font-size:1rem">＋ 新增行程事件</strong>
          <button type="button" id="v25CloseModal" class="icon-btn" aria-label="關閉">✕</button>
        </div>
        <input id="v25EvTitle" type="text" placeholder="事件名稱（例：機場報到 / 晚餐）" />
        <div id="v25DateTimeRow" class="v25-row2">
          <div>
            <label for="v25EvDate" class="v25-lbl">日期</label>
            <input id="v25EvDate" type="date" value="${new Date().toISOString().slice(0, 10)}" />
          </div>
          <div>
            <label for="v25EvTime" class="v25-lbl">時間</label>
            <input id="v25EvTime" type="time" value="09:00" />
          </div>
        </div>
        <div class="v25-row2" style="align-items:center">
          <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;cursor:pointer">
            <input id="v25EvAllDay" type="checkbox" /> 全天事件
          </label>
          <div>
            <label for="v25EvTz" class="v25-lbl">時區</label>
            <select id="v25EvTz">
              ${SUPPORTED_TIMEZONES.map((z) => `<option value="${z.id}">${z.label}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label for="v25EvCal" class="v25-lbl">📅 目標日曆（修改時切換可跨日曆搬移）</label>
          <select id="v25EvCal">
            <option value="family">🏠 family（家庭共用）</option>
            <option value="primary">👤 primary（個人主日曆）</option>
          </select>
        </div>
        <div id="v25WheelWrap" class="wheel-picker-wrap" aria-label="3D 雙滾輪時間選擇器">
          <div id="v28WheelHour" class="wheel-col"></div>
          <div id="v28WheelMin" class="wheel-col"></div>
        </div>
        <div>
          <label for="v25EvType" class="v25-lbl">🏷️ 類別</label>
          <select id="v25EvType">${buildTypeOptionsHtml('dining')}</select>
          <input id="v25EvCustomType" type="text" class="hidden" placeholder="輸入新類別名稱（如：購物、咖啡）" style="margin-top:6px" />
          <div style="font-size:11.5px;color:var(--muted);margin-top:4px">💡 更換類別後會自動更新卡片色彩、圖示與配圖</div>
        </div>
        <input id="v25EvLoc" type="text" placeholder="地點（用於 Google 地圖；支援「出發地 → 目的地」）" />
        <textarea id="v25EvNote" rows="2" placeholder="備註"></textarea>
        <button type="button" id="v25SaveEvBtn" class="btn-add-event-pill" style="padding:0.6rem">💾 儲存至時間軸</button>
      </div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.classList.add('hidden'); });
    document.getElementById('v25CloseModal').addEventListener('click', () => wrap.classList.add('hidden'));

    const typeSel = document.getElementById('v25EvType');
    const customTypeIn = document.getElementById('v25EvCustomType');
    typeSel.addEventListener('change', () => {
      const show = typeSel.value === '__new__';
      customTypeIn.classList.toggle('hidden', !show);
      if (show) customTypeIn.focus();
    });

    // 3D Dual-Wheel Time Picker with isSyncingWheel 220ms guard
    let isSyncingWheel = false;
    const hCol = document.getElementById('v28WheelHour');
    const mCol = document.getElementById('v28WheelMin');
    const timeInput = document.getElementById('v25EvTime');
    if (hCol && mCol && timeInput) {
      hCol.innerHTML = Array.from({ length: 24 }, (_, i) => `<div class="wheel-opt" data-val="${String(i).padStart(2, '0')}">${String(i).padStart(2, '0')} 時</div>`).join('');
      mCol.innerHTML = ['00', '15', '30', '45'].map((m) => `<div class="wheel-opt" data-val="${m}">${m} 分</div>`).join('');
      const syncWheelToInput = () => {
        if (isSyncingWheel) return;
        const hIdx = Math.max(0, Math.min(23, Math.round(hCol.scrollTop / 32)));
        const mIdx = Math.max(0, Math.min(3, Math.round(mCol.scrollTop / 32)));
        const hVal = String(hIdx).padStart(2, '0');
        const mVal = ['00', '15', '30', '45'][mIdx];
        timeInput.value = `${hVal}:${mVal}`;
        hCol.querySelectorAll('.wheel-opt').forEach((el, idx) => el.classList.toggle('is-active', idx === hIdx));
        mCol.querySelectorAll('.wheel-opt').forEach((el, idx) => el.classList.toggle('is-active', idx === mIdx));
      };
      hCol.addEventListener('scroll', syncWheelToInput, { passive: true });
      mCol.addEventListener('scroll', syncWheelToInput, { passive: true });
      window.__scrollWheelTo = (hhmm = '09:00') => {
        const [hh, mm] = String(hhmm || '09:00').split(':');
        isSyncingWheel = true;
        hCol.scrollTop = (parseInt(hh, 10) || 0) * 32;
        const mIdx = Math.max(0, ['00', '15', '30', '45'].indexOf(mm));
        mCol.scrollTop = mIdx * 32;
        setTimeout(() => { isSyncingWheel = false; syncWheelToInput(); }, 220);
      };
      window.__scrollWheelTo(timeInput.value);
    }

    document.getElementById('v25SaveEvBtn').addEventListener('click', async () => {
      let chosenType = typeSel.value;
      if (chosenType === '__new__') {
        const customLabel = customTypeIn.value.trim();
        if (!customLabel) {
          alert('請輸入自訂類別名稱');
          customTypeIn.focus();
          return;
        }
        chosenType = ensureCustomCatLocal(customLabel) || 'option';
      } else {
        chosenType = normType(chosenType);
      }

      if (modalState.mode === 'add') {
        const title = document.getElementById('v25EvTitle').value.trim();
        if (!title) { alert('請輸入事件名稱'); return; }
        const allDay = Boolean(document.getElementById('v25EvAllDay')?.checked);
        const timeZone = document.getElementById('v25EvTz')?.value || 'Asia/Taipei';
        const calendarKey = document.getElementById('v25EvCal')?.value || 'family';
        const list = loadJson(CUSTOM_EV_KEY, []);
        const newId = `custom-${Date.now()}`;
        const newEv = {
          id: newId,
          lteUid: newId,
          title,
          date: document.getElementById('v25EvDate').value || new Date().toISOString().slice(0, 10),
          time: allDay ? '全天' : document.getElementById('v25EvTime').value,
          allDay,
          timeZone,
          calendarKey,
          calendarName: calendarKey === 'primary' ? '個人' : 'family',
          calendarColor: calendarKey === 'primary' ? '#8e24aa' : '#f6bf26',
          scope: calendarKey === 'primary' ? 'private' : 'shared',
          type: chosenType,
          category: chosenType,
          location: document.getElementById('v25EvLoc').value.trim(),
          note: document.getElementById('v25EvNote').value.trim()
        };
        list.unshift(newEv);
        saveJson(CUSTOM_EV_KEY, list);
        biSyncEngine.enqueueUpsert(newEv).catch(() => {});
        wrap.classList.add('hidden');
        window.dispatchEvent(new CustomEvent('lte-rerender-tab'));
        setTimeout(() => {
          const addedCard = document.querySelector(`.puzzle-card[data-ev-id="${CSS.escape(newId)}"]`);
          if (addedCard && typeof window.__syncDeskInspector === 'function') {
            document.querySelectorAll('.puzzle-card.is-active').forEach((c) => c.classList.remove('is-active'));
            addedCard.classList.add('is-active');
            window.__syncDeskInspector(addedCard);
          }
        }, 80);
        return;
      }

      // Edit mode (all cards: custom + calendar/preset + bidirectional upsert/move)
      const auth = await requirePin('修訂行程類別、地點或同步至 Google 日曆');
      if (!auth.ok) return;
      const evId = modalState.evId;
      const newLoc = document.getElementById('v25EvLoc').value.trim();
      const allDay = Boolean(document.getElementById('v25EvAllDay')?.checked);
      const timeZone = document.getElementById('v25EvTz')?.value || 'Asia/Taipei';
      const targetCalendarKey = document.getElementById('v25EvCal')?.value || 'family';
      const typeChanged = chosenType !== normType(modalState.origType);
      const locChanged = newLoc !== String(modalState.origLoc || '').trim();

      const gcalHit = (currentCache?.gcalEvents || []).find((x) => x.id === evId);
      if (gcalHit) {
        const updatedGcal = {
          ...gcalHit,
          title: document.getElementById('v25EvTitle').value.trim() || gcalHit.title,
          date: document.getElementById('v25EvDate').value || gcalHit.date,
          time: allDay ? '全天' : (document.getElementById('v25EvTime').value || gcalHit.time),
          allDay,
          timeZone,
          category: chosenType,
          location: newLoc,
          note: document.getElementById('v25EvNote').value.trim()
        };
        const origCalKey = gcalHit.calendarKey || (gcalHit.scope === 'private' ? 'primary' : 'family');
        biSyncEngine.enqueueUpsert(updatedGcal, {
          targetCalendarKey: targetCalendarKey !== origCalKey ? targetCalendarKey : ''
        }).catch(() => {});
      }

      if (typeChanged) {
        const fp = computeSemanticFingerprint({
          title: document.getElementById('v25EvTitle').value.trim() || modalState.origTitle,
          date: document.getElementById('v25EvDate').value || '',
          time: allDay ? '全天' : document.getElementById('v25EvTime').value,
          location: newLoc
        });
        await upsertLearnedRule({
          fingerprint: fp,
          recurringEventId: gcalHit?.recurringEventId || '',
          category: chosenType,
          sourceEventId: evId
        });
        setLearnedRulesCache(await getLearnedRules());
      }

      if (modalState.isCustom) {
        const newTitle = document.getElementById('v25EvTitle').value.trim() || modalState.origTitle;
        const list = loadJson(CUSTOM_EV_KEY, []);
        const idx = list.findIndex((x) => x.id === evId);
        if (idx >= 0) {
          list[idx] = {
            ...list[idx],
            title: newTitle,
            date: document.getElementById('v25EvDate').value || list[idx].date,
            time: allDay ? '全天' : document.getElementById('v25EvTime').value,
            allDay,
            timeZone,
            calendarKey: targetCalendarKey,
            type: chosenType,
            category: chosenType,
            location: newLoc,
            note: document.getElementById('v25EvNote').value.trim()
          };
          saveJson(CUSTOM_EV_KEY, list);
          biSyncEngine.enqueueUpsert(list[idx], { targetCalendarKey }).catch(() => {});
        }
      }

      const overrides = loadJson(EV_OVERRIDES_KEY, {});
      overrides[evId] = {
        ...(overrides[evId] || {}),
        type: chosenType,
        location: newLoc,
        updatedAt: Date.now()
      };
      saveJson(EV_OVERRIDES_KEY, overrides);

      if (currentCache && Array.isArray(currentCache.rollingTrips)) {
        const target = currentCache.rollingTrips.find((t) => t.id === evId);
        if (target) {
          target.location = newLoc;
          target.type = chosenType;
          target.category = chosenType;
          await saveDashboardCache(currentCache);
        }
      }

      if (typeChanged || locChanged) {
        if (hasManualLockForEvent(evId, modalState.origTitle, modalState.origLoc)) {
          // Respect manualLock: keep user's chosen image, only update category and show gentle hint
          setTimeout(() => {
            const toast = document.createElement('div');
            toast.style.cssText = 'position:fixed;bottom:76px;left:50%;transform:translateX(-50%);z-index:9999;background:#0f172a;color:#fff;padding:8px 14px;border-radius:999px;font-size:12px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,0.25);max-width:90vw;text-align:center;';
            toast.textContent = '已更新分類；偵測到你曾手動鎖定配圖，已保留原圖（可點「換圖 → 還原預設」改套新建議圖）';
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 3800);
          }, 120);
        }
      }

      wrap.classList.add('hidden');
      window.dispatchEvent(new CustomEvent('lte-rerender-tab'));
      setTimeout(() => {
        const updatedCard = document.querySelector(`.puzzle-card[data-ev-id="${CSS.escape(String(evId))}"]`);
        if (updatedCard && typeof window.__syncDeskInspector === 'function') {
          document.querySelectorAll('.puzzle-card.is-active').forEach((c) => c.classList.remove('is-active'));
          updatedCard.classList.add('is-active');
          window.__syncDeskInspector(updatedCard);
        }
      }, 80);
    });
  }

  window.__openAddEventModal = function openAddEventModal() {
    ensureModal();
    modalState = { mode: 'add', evId: '', isCustom: true, origTitle: '', origType: '', origLoc: '' };
    document.getElementById('v25ModalHeading').textContent = '＋ 新增行程事件';
    const titleIn = document.getElementById('v25EvTitle');
    titleIn.value = '';
    titleIn.readOnly = false;
    titleIn.style.opacity = '';
    document.getElementById('v25DateTimeRow').style.display = 'grid';
    document.getElementById('v25WheelWrap').style.display = '';
    document.getElementById('v25EvNote').style.display = '';
    document.getElementById('v25EvDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('v25EvTime').value = '09:00';
    if (typeof window.__scrollWheelTo === 'function') window.__scrollWheelTo('09:00');
    const typeSel = document.getElementById('v25EvType');
    typeSel.innerHTML = buildTypeOptionsHtml('dining');
    const customTypeIn = document.getElementById('v25EvCustomType');
    customTypeIn.value = '';
    customTypeIn.classList.add('hidden');
    document.getElementById('v25EvLoc').value = '';
    document.getElementById('v25EvNote').value = '';
    document.getElementById('v25SaveEvBtn').textContent = '💾 儲存至時間軸';
    document.getElementById('v25AddModalBackdrop').classList.remove('hidden');
  };

  window.__openEditEventModal = function openEditEventModal(evId) {
    ensureModal();
    const card = document.querySelector(`.puzzle-card[data-ev-id="${CSS.escape(String(evId))}"]`);
    const customList = loadJson(CUSTOM_EV_KEY, []);
    const customObj = Array.isArray(customList) ? customList.find((x) => x.id === evId) : null;
    const isCustom = Boolean(customObj || card?.dataset.isCustom === '1');
    const title = customObj?.title || card?.querySelector('.trip-title')?.textContent?.trim() || '行程事件';
    const dateVal = customObj?.date || card?.dataset.date || new Date().toISOString().slice(0, 10);
    const rawTime = customObj?.time || card?.dataset.time || '09:00';
    const timeVal = /^\d{2}:\d{2}$/.test(rawTime) ? rawTime : '09:00';
    const curType = normType(card?.dataset.type || customObj?.type || 'option');
    const curLoc = card?.dataset.loc ?? customObj?.location ?? '';
    const curNote = customObj?.note ?? card?.dataset.note ?? '';

    modalState = { mode: 'edit', evId: String(evId), isCustom, origTitle: title, origType: curType, origLoc: curLoc };
    document.getElementById('v25ModalHeading').textContent = '✏️ 修訂行程（更換類別／地點）';
    const titleIn = document.getElementById('v25EvTitle');
    titleIn.value = title;
    titleIn.readOnly = !isCustom;
    titleIn.style.opacity = isCustom ? '' : '0.82';
    document.getElementById('v25DateTimeRow').style.display = isCustom ? 'grid' : 'none';
    document.getElementById('v25WheelWrap').style.display = isCustom ? '' : 'none';
    document.getElementById('v25EvNote').style.display = isCustom ? '' : 'none';
    if (isCustom) {
      document.getElementById('v25EvDate').value = dateVal;
      document.getElementById('v25EvTime').value = timeVal;
      if (typeof window.__scrollWheelTo === 'function') window.__scrollWheelTo(timeVal);
      document.getElementById('v25EvNote').value = curNote;
    }
    const typeSel = document.getElementById('v25EvType');
    typeSel.innerHTML = buildTypeOptionsHtml(curType);
    const customTypeIn = document.getElementById('v25EvCustomType');
    customTypeIn.value = '';
    customTypeIn.classList.add('hidden');
    document.getElementById('v25EvLoc').value = curLoc;
    document.getElementById('v25SaveEvBtn').textContent = '💾 儲存修訂並更新卡片';
    document.getElementById('v25AddModalBackdrop').classList.remove('hidden');
  };

  window.__buildSmartEventInfoHtml = function buildSmartEventInfoHtml({ title: t, loc: l, noteText: n, metaNote: mn, timeStr: tm, catType: ct, readOnly: ro }) {
    const cleanLoc = sanitizeLocation(l || '');
    const split = splitNoteAndMeta(n || '');
    const cleanNote = split.cleanNote;
    const metaNote = mn || split.metaNote || '';
    const comb = `${t || ''} ${cleanLoc} ${cleanNote}`;
    const metaHtml = (!ro && metaNote)
      ? `<details class="meta-footnote"><summary>系統同步備註</summary><div class="meta-footnote-body">${escHtml(metaNote)}</div></details>`
      : '';

    // 1. Airport Transfer Parser (STRICTLY before flight parser so transfer time/address never misparse as flight!)
    if (isAirportTransferEvent({ title: t, location: cleanLoc, note: cleanNote })) {
      const tr = parseAirportTransfer({ title: t, time: tm || '', location: cleanLoc, note: cleanNote });
      const routeText = tr.pickup && tr.dropoff
        ? `${escHtml(tr.pickup)} → ${escHtml(tr.dropoff)}`
        : escHtml(tr.pickup || cleanLoc || '待確認上下車地點');
      const driverCardRows = [];
      if (tr.driverName || tr.phoneRaw || tr.plate || tr.vehicle || tr.pax) {
        driverCardRows.push(`<div class="transfer-driver-card">
          ${tr.driverName ? `<div class="td-item"><span class="td-lbl">司機</span><strong class="td-val">${escHtml(tr.driverName)}</strong></div>` : ''}
          ${tr.phoneRaw ? `<div class="td-item"><span class="td-lbl">電話</span><a class="transfer-tel-link" href="tel:${escHtml(tr.phoneTel)}">📞 ${escHtml(tr.phoneRaw)}</a></div>` : ''}
          ${(tr.plate || tr.vehicle) ? `<div class="td-item"><span class="td-lbl">車輛</span><span class="td-val">${tr.plate ? `<code>${escHtml(tr.plate)}</code> ` : ''}${escHtml(tr.vehicle)}</span></div>` : ''}
          ${tr.pax ? `<div class="td-item"><span class="td-lbl">人數</span><span class="td-val">${escHtml(tr.pax)}</span></div>` : ''}
        </div>`);
      }
      return `<div class="flight-benefit-grid transfer-card-grid">
        <div class="fb-row"><span class="fb-lbl">🚐 接送任務</span><span class="fb-val"><strong>${escHtml(tr.title)}</strong>${tr.transferTime ? ` · 接送時間 <strong class="tnum">${escHtml(tr.transferTime)}</strong>` : ''}</span></div>
        <div class="fb-row"><span class="fb-lbl">📍 上下車路線</span><span class="fb-val">${routeText}</span></div>
        ${(!ro && driverCardRows.length) ? `<div class="fb-row"><span class="fb-lbl">👤 派車資訊</span><span class="fb-val">${driverCardRows.join('')}</span></div>` : ''}
        ${(!ro && tr.flightRef) ? `<div class="fb-row"><span class="fb-lbl">🧭 關聯航班</span><span class="fb-val"><strong>${escHtml(tr.flightRef)}</strong> · <code>DL9GSQ</code>（Wayne / Linus） · <code>594PWM</code>（Tammy）</span></div>` : ''}
        ${!ro ? `<div class="fb-row"><span class="fb-lbl">🧳 行李提醒</span><span class="fb-val">全家共 <strong>9 件</strong>免費托運（基本 6 件＋SQ*G +1＋Wayne/Linus 長榮銀卡各 +1）；大件／雪具（超過 158cm）優先掛 Tammy <code>SQ*G</code>（<code>594PWM</code>）取得 <strong>Priority 橘標</strong>，報到時跨 PNR 合併辦理</span></div>` : ''}
        ${(!ro && tr.extraNote) ? `<div class="fb-row"><span class="fb-lbl">📝 精簡備註</span><span class="fb-val">${escHtml(tr.extraNote)}</span></div>` : ''}
      </div>${metaHtml}`;
    }

    // 2. Courier / Logistics Parser (never treat as flight!)
    if (isCourierOrLogisticsEvent({ title: t, location: cleanLoc, note: cleanNote })) {
      const recM = comb.match(/(?:收據|單號|追蹤)[：:\s]*(\d{8,14})/);
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">📦 物流任務</span><span class="fb-val"><strong>${escHtml(t)}</strong></span></div>
        ${recM && !ro ? `<div class="fb-row"><span class="fb-lbl">🧾 收據／單號</span><span class="fb-val"><code>${escHtml(recM[1])}</code></span></div>` : ''}
        ${cleanLoc ? `<div class="fb-row"><span class="fb-lbl">📍 寄件地點</span><span class="fb-val">${escHtml(cleanLoc)}</span></div>` : ''}
        ${(!ro && cleanNote) ? `<div class="fb-row"><span class="fb-lbl">📝 寄件備註</span><span class="fb-val">${escHtml(cleanNote)}</span></div>` : ''}
      </div>${metaHtml}`;
    }

    // 3. Universal Flight Parser (BR198 / BR195 / BR215 / BR226 + future flights SQ22 / UA2785 etc.)
    const isGroundOrMeeting = /高鐵|新幹線|thsr|shinkansen|hakutaka|willer|巴士|bus|會議|簡報|董事會|資安|公會|協會/i.test(comb);
    const hasFlightCode = /\b(?:dl|br|ci|jx|sq|ua|nh|jl|cx|tr|tg|ke|oz|qf|ba|aa|af|kl|lh|ek|qr)\s?\d{2,4}\b/i.test(comb);
    if (ct === 'flight' || (!isGroundOrMeeting && (/長榮|eva/i.test(comb) || hasFlightCode))) {
      const fltM = comb.match(/\b((?:DL|BR|CI|JX|SQ|UA|NH|JL|CX|TR|TG|KE|OZ|QF|BA|AA|AF|KL|LH|EK|QR)\s?\d{2,4})\b/i);
      const fltCode = fltM ? fltM[1].replace(/\s+/g, '').toUpperCase() : '';
      const isFromTpe = /tpe\s*→|台北\s*→|桃園\s*→|br198|br215/i.test(comb) && !/nrt\s*→|成田\s*→|br195/i.test(comb);
      const isFromNrt = /nrt\s*→|成田\s*→|br195/i.test(comb);
      const isFromSin = /sin\s*→|新加坡\s*→|樟宜\s*→|br226/i.test(comb);
      if (ro) {
        return `<div class="flight-benefit-grid"><div class="fb-row"><span class="fb-lbl">航站</span><span class="fb-val">${isFromNrt ? '成田 T1 南翼 · 4F 出境大廳 I 區' : (isFromSin ? '新加坡樟宜 T3 · 2F Row 8' : '桃園 T2 · 3F 出境大廳')}</span></div></div>`;
      }
      const EVA_SPECS = {
        BR226: { route: 'SIN T3 → TPE T2', time: '13:15 (UTC+8) → 17:50 (UTC+8)', dur: '04:35', cabin: 'Y / B 經濟艙', seats: 'Tammy 67J (Y) · Wayne 46J (B) · Linus 46K (B)' },
        BR198: { route: 'TPE T2 → NRT T1', time: '08:50 (UTC+8) → 12:55 (UTC+9)', dur: '03:05', cabin: 'Y / B 經濟艙', seats: 'Tammy 21J (Y) · Wayne/Linus PDF 未列待確認 (B)' },
        BR195: { route: 'NRT T1 → TPE T2', time: '20:20 (UTC+9) → 23:25 (UTC+8)', dur: '04:05', cabin: 'B 經濟艙', seats: 'Tammy 22G · Wayne 21J · Linus 21K' },
        BR215: { route: 'TPE T2 → SIN T3', time: '09:35 (UTC+8) → 14:30 (UTC+8)', dur: '04:55', cabin: 'B 經濟艙', seats: 'Tammy 46H · Wayne 46J · Linus 46K' }
      };
      const spec = EVA_SPECS[fltCode];
      if (!spec) {
        return `<div class="flight-benefit-grid">
          <div class="fb-row"><span class="fb-lbl">✈️ 航班</span><span class="fb-val"><strong>${escHtml(fltCode || t)}</strong>${cleanLoc ? `<br>${escHtml(cleanLoc)}` : ''}</span></div>
          ${tm ? `<div class="fb-row"><span class="fb-lbl">🕒 當地時間</span><span class="fb-val tnum">${escHtml(tm)}（請依電子機票核對時區與跨日 +1）</span></div>` : ''}
          ${cleanNote ? `<div class="fb-row"><span class="fb-lbl">📝 航班備註</span><span class="fb-val">${escHtml(cleanNote)}</span></div>` : ''}
        </div>${metaHtml}`;
      }
      const counterText = isFromNrt
        ? '成田 T1 南翼星盟金卡櫃台 ＋ <strong>Star Alliance Gold Track</strong> 快速安檢；<strong>Zone 1</strong> 優先登機（跨 PNR 併辦依現場核驗）'
        : isFromSin
          ? '新加坡樟宜 T3 · 2F 出境大廳 Row 8（起飛前約 2.5 小時開櫃）'
          : '桃園 T2 <strong>15 號</strong>星盟金卡櫃台（<strong>18 號</strong>銀卡櫃台備援）；跨 PNR 併辦與 <strong>Zone 1</strong> 優先登機依現場核驗';
      const loungeText = isFromNrt
        ? 'Tammy <strong>SQ*G</strong> 依星盟規則可攜 1 名同航班同行者進 <strong>United Club</strong>（3F 31 號門旁）或 <strong>ANA Lounge</strong>（第 5 衛星樓 4F 51 號門旁）；外站成田 T1 無長榮銀卡貴賓室'
        : isFromSin
          ? '樟宜 T3 跨 PNR 攜伴與長榮銀卡資格建議報到時向櫃台核驗'
          : 'Tammy <strong>SQ*G</strong> 依星盟規則可攜 1 名同航班同行者進 <strong>The STAR</strong>（4F · 04:30–23:30）<br>Wayne/Linus 長榮銀卡本人限進 <strong>The CLUB</strong>（4F · 05:30–10:00 / 16:00–21:30，不可攜伴）';
      const eticketLinks = [
        { label: 'Wayne · DL9GSQ (3483)', file: './docs/EVA Air Electronic Ticket-EMD Receipt for CHEN WEI CHUNG DL9GSQ.pdf' },
        { label: 'Linus · DL9GSQ (3484)', file: './docs/EVA Air Electronic Ticket-EMD Receipt for CHEN HSIN DL9GSQ.pdf' },
        { label: 'Tammy · 594PWM (1926)', file: './docs/EVA Air Electronic Ticket-EMD Receipt for LIN HAOFAN 594PWM.pdf' }
      ].map((a) => `<a class="btn-sec-pill" href="${encodeURI(a.file)}" target="_blank" rel="noopener noreferrer">📄 ${a.label}</a>`).join(' ');
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">🧭 航段與時區</span><span class="fb-val"><strong>${fltCode}</strong> · ${spec.route}<br>時間：<strong class="tnum">${spec.time}</strong>（飛行 ${spec.dur}）｜${spec.cabin}</span></div>
        <div class="fb-row"><span class="fb-lbl">💺 PNR 與座位</span><span class="fb-val">${spec.seats}<br><code>DL9GSQ</code>：Wayne（<code>695 2466533483</code> / BR 銀卡 <code>3320520361</code>）· Linus（<code>695 2466533484</code> / BR 銀卡 <code>3330261712</code>）<br><code>594PWM</code>：Tammy（<code>695 2466751926</code> / <code>SQ*G</code>）</span></div>
        <div class="fb-row"><span class="fb-lbl">🧳 行李與橘標</span><span class="fb-val"><strong>B/Y 艙</strong>每人基本 2 件（3 人共 6 件）＋ Tammy 新航金卡（<strong>SQ*G</strong> / <code>594PWM</code>）<strong>+1 件</strong> ＋ Wayne 長榮銀卡（<code>3320520361</code>）<strong>+1 件</strong> ＋ Linus 長榮銀卡（<code>3330261712</code>）<strong>+1 件</strong> ＝ <strong>全家共 9 件免費托運</strong>（大件／雪具超過 158cm 優先掛 Tammy <code>594PWM</code> 取得 <strong>Priority 橘標</strong>，報到時跨 PNR 合併辦理）</span></div>
        <div class="fb-row"><span class="fb-lbl">🪪 報到與通關</span><span class="fb-val">${counterText}</span></div>
        <div class="fb-row"><span class="fb-lbl">🛋️ 貴賓室參考</span><span class="fb-val">${loungeText}</span></div>
        <div class="fb-row"><span class="fb-lbl">📎 電子機票</span><span class="fb-val" style="display:flex;flex-wrap:wrap;gap:4px">${eticketLinks}</span></div>
      </div>${metaHtml}`;
    }
    if (/(hakutaka\s*560|e66043)/i.test(comb) && !ro) {
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">🚄 列車與時間</span><span class="fb-val"><strong>Hakutaka 560</strong> · 飯山 12:13 → 東京 13:52 (UTC+9)</span></div>
        <div class="fb-row"><span class="fb-lbl">🎟️ 訂位與座位</span><span class="fb-val">訂位代號 <code>E66043</code>（Eki-net 會員 <code>411598833</code>）<br>指定席 <strong>5號車 15-A、15-B、15-C</strong>（3 位大人）</span></div>
        <div class="fb-row"><span class="fb-lbl">💳 付款資訊</span><span class="fb-val"><strong>26,070 JPY</strong>（VISA <code>2302</code> 已付）</span></div>
        <div class="fb-row"><span class="fb-lbl">⚠️ IC 卡狀態</span><span class="fb-val" style="color:#fbbf24;font-weight:700">⚠️ IC 卡尚未綁定（Unregistered），上車前務必至 Eki-net 綁定 3 張交通 IC 卡進站</span></div>
      </div>${metaHtml}`;
    }
    if (/(hakutaka\s*559|e06409)/i.test(comb) && !/hakutaka\s*560|e66043/i.test(comb) && !ro) {
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">🚄 列車與時間</span><span class="fb-val"><strong>Hakutaka 559</strong> · 東京 10:33 → 飯山 12:17 (UTC+9)</span></div>
        <div class="fb-row"><span class="fb-lbl">🎟️ 訂位與座位</span><span class="fb-val">訂位代號 <code>E06409</code>（Eki-net 會員 <code>411598833</code>）<br>指定席 <strong>10號車 4-A、4-B、4-C</strong>（3 位大人）</span></div>
        <div class="fb-row"><span class="fb-lbl">💳 付款資訊</span><span class="fb-val"><strong>27,270 JPY</strong>（VISA <code>2302</code> 已付）</span></div>
        <div class="fb-row"><span class="fb-lbl">⚠️ IC 卡狀態</span><span class="fb-val" style="color:#fbbf24;font-weight:700">⚠️ IC 卡尚未綁定（Unregistered），上車前務必至 Eki-net 綁定 3 張交通 IC 卡免取票進站</span></div>
      </div>${metaHtml}`;
    }
    if (/(wk8207|bus\s*to\s*池袋|willer|成田.*池袋.*巴士)/i.test(comb) && !ro) {
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">🚌 班次與站牌</span><span class="fb-val"><strong>WILLER WK8207</strong> · <strong>15:40</strong> 成田機場 T1 一樓 3 號巴士站發車 → <strong>17:20</strong> 池袋站西口 (7) 號站牌抵達</span></div>
        <div class="fb-row"><span class="fb-lbl">🎟️ 預約與行李</span><span class="fb-val">預約號碼 <code>45188422</code> · 3 位成人（每人限 1 件行李箱）</span></div>
        <div class="fb-row"><span class="fb-lbl">💳 付款資訊</span><span class="fb-val"><strong>5,700 JPY</strong> 已付</span></div>
        <div class="fb-row"><span class="fb-lbl">📱 確認單</span><span class="fb-val"><button type="button" class="btn booking action-pass-bigcard-btn" data-title="WILLER WK8207 成田→池袋" data-date="2026-12-30" data-time="15:40–17:20" data-loc="成田 T1 1F 3號站 → 池袋西口(7)號站" data-note="預約號碼 45188422 · 3位成人 · 5,700 JPY 已付">📱 QR 碼確認單</button></span></div>
      </div>${metaHtml}`;
    }
    if (/mimaru|tokyo\s*stay/i.test(comb)) {
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">🏨 飯店資訊</span><span class="fb-val"><strong>MIMARU Tokyo Ikebukuro</strong><br>東京都豊島區池袋 2-61-1 · TEL <a href="tel:0359278877">03-5927-8877</a></span></div>
        ${ro ? '' : `<div class="fb-row"><span class="fb-lbl">🔑 訂位與金額</span><span class="fb-val">訂位代號 <code>T84DDD460DA5D</code>（Tammy Lin / <code>+6585335150</code>）<br>金額 <strong>SGD 2,897.78</strong> 已付</span></div>`}
        <div class="fb-row"><span class="fb-lbl">🛏️ 房型與時段</span><span class="fb-val">One-Bedroom Japanese Apartment (Non-Smoking)<br><strong>15:00</strong> 入住 ／ <strong>11:00</strong> 退房</span></div>
        <div class="fb-row"><span class="fb-lbl">📎 住客規範</span><span class="fb-val"><a class="btn-sec-pill" href="https://mimaruhotels.com/manual/usage_policy_new.pdf" target="_blank" rel="noopener noreferrer">📄 住客規範 PDF</a></span></div>
      </div>${metaHtml}`;
    }
    if (/(民宿晚餐|dine\s*with\s*us)/i.test(comb) && !ro) {
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">🍽️ 活動名稱</span><span class="fb-val"><strong>民宿晚餐（Dine with us 5 January 2027）</strong></span></div>
        <div class="fb-row"><span class="fb-lbl">🧾 發票與金額</span><span class="fb-val">Square 發票 <code>#02126</code> · <strong>¥26,100</strong></span></div>
        <div class="fb-row"><span class="fb-lbl">⏰ 繳費期限</span><span class="fb-val"><strong>2026/12/30</strong></span></div>
        <div class="fb-row"><span class="fb-lbl">💳 付款連結</span><span class="fb-val"><a class="btn booking" href="https://app.squareup.com/pay-invoice/invtmp:79cd8963-2f53-47b4-bf07-7d77f4516400" target="_blank" rel="noopener noreferrer">💳 前往 Square 付款</a></span></div>
      </div>${metaHtml}`;
    }
    if (/(japan\s*snowsports|斑尾民宿|私人滑雪課)/i.test(comb) && !ro) {
      return `<div class="flight-benefit-grid">
        <div class="fb-row"><span class="fb-lbl">⛷️ 供應商</span><span class="fb-val"><strong>Japan Snowsports（斑尾民宿與滑雪課）</strong></span></div>
        <div class="fb-row"><span class="fb-lbl">🧾 住宿＋課程</span><span class="fb-val">發票 <code>#01936</code> · <strong>¥335,000</strong>（Visa <code>2302</code> 已付）</span></div>
        <div class="fb-row"><span class="fb-lbl">🧾 私人滑雪課</span><span class="fb-val">發票 <code>#02113</code> · <strong>¥63,000</strong>（Visa <code>1503</code> 已付 · 附收據 PDF 入口）</span></div>
      </div>${metaHtml}`;
    }
    const plain = typeof window.__buildSmartEventInfoNote === 'function'
      ? window.__buildSmartEventInfoNote({ title: t, loc: cleanLoc, noteText: cleanNote, catType: ct, readOnly: ro })
      : '';
    return (plain ? `<div class="insp-info-note mob-info-note" style="white-space:pre-line">${escHtml(plain)}</div>` : '') + metaHtml;
  };

  window.__buildSmartEventInfoNote = function buildSmartEventInfoNote({ title: t, loc: l, noteText: n, catType: ct, readOnly: ro }) {
    const comb = `${t || ''} ${l || ''} ${n || ''}`;
    if (isAirportTransferEvent({ title: t, location: l, note: n }) || isCourierOrLogisticsEvent({ title: t, location: l, note: n })) {
      return '';
    }
    if (ct === 'flight' || (!/接機|送機|接送|包車|黑貓|宅急便|宅配/.test(comb) && /長榮|eva|\b(br|ci|jx|sq|ua|nh|jl)\s*\d{1,4}\b/i.test(comb))) {
      const isFromTpe = /tpe\s*→|台北\s*→|桃園\s*→|br198|br215/i.test(comb) && !/nrt\s*→|成田\s*→|br195/i.test(comb);
      const isFromNrt = /nrt\s*→|成田\s*→|br195/i.test(comb);
      if (ro) {
        return isFromNrt ? '✈️ 成田 T1 南翼 · 4F 出境大廳 I 區' : '✈️ 桃園 T2 · 3F 出境大廳';
      }
      const isTargetEva = /\b(br198|br195|br215)\b/i.test(comb);
      const baggageLine = '🧳 托運行李（計件制）：B/Y 艙每人基本 2 件（3 人共 6 件）＋ Tammy 新航金卡（SQ*G / 594PWM）+1 件 ＋ Wayne 長榮銀卡（3320520361）+1 件 ＋ Linus 長榮銀卡（3330261712）+1 件 ＝ 全家共 9 件免費托運（大件／雪具超過 158cm 優先掛 594PWM 取得 Priority 橘標，報到時跨 PNR 合併辦理）。';
      if (isFromTpe) {
        return [
          '✈️ 桃園 T2 · 3F 出境大廳（新航金卡／長榮銀卡權益）：',
          baggageLine,
          '🪪 報到與通關：桃園 T2 15 號星盟金卡櫃台（18 號銀卡櫃台備援）；Zone 1 優先登機依現場核驗。',
          '🛋️ 貴賓室參考：Tammy SQ*G 可攜 1 名同航班同行者進 The STAR（04:30–23:30）、Wayne/Linus 銀卡本人限進 The CLUB（05:30–10:00 / 16:00–21:30，不可攜伴）。'
        ].join('\n');
      }
      if (isFromNrt || isTargetEva) {
        return [
          '✈️ 成田 T1 南翼 · 4F 出境大廳 I 區（起飛前 2.5h 開櫃、40m 關櫃）：',
          baggageLine,
          '🪪 報到與通關：成田 T1 南翼星盟金卡櫃台與 Star Alliance Gold Track 快速安檢；Zone 1 優先登機依現場核驗。',
          '🛋️ 貴賓室參考：Tammy SQ*G 可攜 1 名同航班同行者進 United Club（3F 31 號門旁）或 ANA Lounge（第 5 衛星樓 4F 51 號門旁）。'
        ].join('\n');
      }
      return `✈️ ${t}\n${baggageLine}`;
    }
    if (/mimaru|tokyo\s*stay/i.test(comb)) {
      const orderMatch = String(n || '').match(/(?:訂購單號|訂房編號|確認碼|預約編號|Order|Ref)[：:\s]*([A-Z0-9-]{4,20})/i);
      const orderNo = orderMatch ? orderMatch[1] : '待核對訂房確認信';
      return [
        '🏨 MIMARU TOKYO IKEBUKURO（池袋西口步行約 5 分鐘）',
        ro ? '• 入住／退房：15:00 入住 ／ 11:00 退房' : `• 訂購單號：${orderNo}`,
        '• 入住／退房：15:00 入住 ／ 11:00 退房（可提前寄放行李）',
        '• 房型：公寓式家庭房（附簡易廚房／餐桌／獨立衛浴）',
        '• 家庭備註：12/30 抵達先寄放行李或直接 check-in；確認加床／嬰兒備品與垃圾分類規定。'
      ].join('\n');
    }
    if (/hakutaka\s*560|北陸新幹線.*飯山/i.test(comb)) {
      return [
        '🚄 北陸新幹線 Hakutaka 560（飯山 → 東京）',
        ro ? '• 指定席：建議提早 15–20 分鐘至飯山站新幹線月台' : '• 預約代號：E66043 ｜ 指定席座位：15-A, 15-B, 15-C',
        '• IC 卡綁定：綁定 Suica／PASMO（手機 Wallet 或實體卡），出發前核對每位乘車人綁定完成，刷卡直接進站免換紙票。',
        '• 月台／轉乘備註：飯山站新幹線月台（建議提早 15–20 分鐘抵站並放置雪具／大件行李於末排座位後或專屬行李區）；抵達東京站後依指示轉乘 JR 或地鐵。'
      ].join('\n');
    }
    return '';
  };

  window.__syncDeskInspector = function syncDeskInspector(card) {
    const insp = document.getElementById('v25DeskInspector');
    if (!insp || !card) return;
    const evId = card.dataset.evId || card.querySelector('.trip-title')?.textContent?.trim() || 'event';
    const title = card.querySelector('.trip-title')?.textContent?.trim() || '行程詳情';
    const dateStr = card.dataset.date || '';
    const timeStr = card.dataset.time || card.querySelector('.c-time')?.textContent?.trim() || '';
    const loc = card.dataset.loc || '';
    const noteText = card.dataset.note || '';
    const catType = card.dataset.type || '';
    const explicitType = card.dataset.explicitType || '';
    const catLabel = card.dataset.catLabel || '';
    const itemUrl = card.dataset.url || '';
    const itemTel = card.dataset.tel || '';
    const readOnly = isReadOnlyMode();
    const bannerPayload = { id: evId, title, date: dateStr, time: timeStr, location: loc, type: catType, calendarName: card.dataset.calName || '', calendarScope: card.dataset.calendarScope || '', _explicitType: explicitType, _typeEdited: Boolean(explicitType || card.dataset.isCustom === '1') };
    const heroImg = card.dataset.hydratedImg || card.dataset.mediaFile || ((typeof window.resolveEventBanner === 'function')
      ? window.resolveEventBanner(bannerPayload, card.classList.contains('cal-type-personal') ? 'personal' : 'family')
      : './img/library/external-shared-default.webp');
    const iconSvg = (typeof window.getCategoryIconSvg === 'function')
      ? window.getCategoryIconSvg(bannerPayload)
      : '';
    const notes = loadJson(NOTES_KEY, {});
    const gears = loadJson(GEAR_KEY, {});
    const gearList = Array.isArray(gears[evId]) ? gears[evId] : [];
    const badgeTime = [dateStr ? dateStr.slice(5).replace('-', '/') : '', timeStr].filter(Boolean).join(' · ');

    // Tiered Smart Action Resolver (Flighty / Apple Wallet / Wanderlog style)
    const combined = `${title} ${loc} ${noteText}`;
    const codeMatch = noteText.match(/代碼[：:]\s*([A-Z0-9-]+)/i) || title.match(/\b(BR\d+|WK\d+)\b/i);
    const copyCode = codeMatch ? codeMatch[1] : '';

    // Parse origin -> destination from title or location
    let origLoc = '';
    let destLoc = '';
    const routeSrc = loc.includes('→') ? loc : (title.includes('→') ? title : '');
    if (routeSrc) {
      const parts = routeSrc.split('→').map((s) => s.replace(/^.*?(?:航空|新幹線|巴士)\s*/, '').trim());
      origLoc = parts[0] || '';
      destLoc = parts[1] || '';
    }
    const mapUrl = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
    const primaryBtns = [];
    const secBtns = [];
    const cardNoPhoto = card.dataset.noPhoto === '1';
    const infoHtml = (typeof window.__buildSmartEventInfoHtml === 'function')
      ? window.__buildSmartEventInfoHtml({ title, loc, noteText, metaNote: card.dataset.metaNote || '', timeStr, catType, dateStr, readOnly })
      : '';
    let infoNote = '';
    const safeNote = readOnly ? '' : noteText;
    const safeCopyCode = readOnly ? '' : copyCode;
    const isStructuredCard = infoHtml.includes('flight-benefit-grid');

    if (!isAirportTransferEvent({ title, location: loc, note: noteText }) && !isCourierOrLogisticsEvent({ title, location: loc, note: noteText }) && (catType === 'flight' || (!/接機|送機|接送|包車/.test(combined) && /長榮|eva|\b(br|ci|jx|sq|ua|nh|jl)\s*\d{1,4}\b/i.test(combined)))) {
      const isFromTpe = /tpe\s*→|台北\s*→|桃園\s*→|br198|br215/i.test(combined) && !/nrt\s*→|成田\s*→|br195/i.test(combined);
      if (!readOnly) {
        primaryBtns.push(`<button type="button" class="btn booking action-pass-bigcard-btn" data-title="${title}" data-date="${card.dataset.date || ''}" data-time="${badgeTime}" data-loc="${loc}" data-note="${safeNote}" data-url="https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx">🎫 票證大字卡</button>`);
        primaryBtns.push(`<a class="btn booking" href="https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx" target="_blank" rel="noopener">✈️ 登機證／報到</a>`);
      }
      if (/nrt|東京|成田|日本/i.test(combined)) {
        primaryBtns.push(`<a class="btn primary" href="https://vjw-lp.digital.go.jp/zh-hant/" target="_blank" rel="noopener">🇯🇵 Visit Japan Web</a>`);
      }
      const origQ = origLoc === 'TPE' ? 'Taoyuan International Airport Terminal 2' : (origLoc === 'NRT' ? 'Narita International Airport Terminal 1' : origLoc);
      const destQ = destLoc === 'NRT' ? 'Narita International Airport Terminal 1' : (destLoc === 'TPE' ? 'Taoyuan International Airport Terminal 2' : destLoc);
      if (origQ) secBtns.push(`<a class="btn map-nav" href="${mapUrl(origQ)}" target="_blank" rel="noopener">🛫 出發地圖</a>`);
      if (destQ) secBtns.push(`<a class="btn map-nav" href="${mapUrl(destQ)}" target="_blank" rel="noopener">🏁 目的地圖</a>`);
      const floorUrl = isFromTpe
        ? 'https://www.taoyuan-airport.com/map_t2'
        : 'https://www.narita-airport.jp/en/map';
      secBtns.push(`<a class="btn-sec-pill" href="${floorUrl}" target="_blank" rel="noopener">🗺️ 機場平面圖</a>`);
    } else if (catType === 'stay') {
      if (!readOnly) {
        primaryBtns.push(`<button type="button" class="btn booking action-pass-bigcard-btn" data-title="${title}" data-date="${card.dataset.date || ''}" data-time="${badgeTime}" data-loc="${loc}" data-note="${safeNote}">🎫 住宿憑證大字卡</button>`);
      }
      if (loc) primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(loc)}" target="_blank" rel="noopener">📍 飯店地圖</a>`);
      primaryBtns.push(`<button type="button" class="btn booking" data-big-card-title="${title}" data-big-card-loc="${loc || title}">🚕 司機大字卡</button>`);
    } else if (catType === 'transfer') {
      if (!readOnly) {
        primaryBtns.push(`<button type="button" class="btn booking action-pass-bigcard-btn" data-title="${title}" data-date="${card.dataset.date || ''}" data-time="${badgeTime}" data-loc="${loc}" data-note="${safeNote}">🎫 車票大字卡</button>`);
      }
      if (origLoc && destLoc) {
        primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(origLoc)}" target="_blank" rel="noopener">🛫 出發地圖</a>`);
        primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(destLoc)}" target="_blank" rel="noopener">🏁 目的地圖</a>`);
      } else if (loc) {
        primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(loc)}" target="_blank" rel="noopener">📍 站牌地圖</a>`);
      }
      if (/willer/i.test(combined)) {
        secBtns.push(`<a class="btn-sec-pill" href="https://willer-travel.com/en/" target="_blank" rel="noopener">🌐 WILLER 官網</a>`);
      }
      if (/新幹線|shinkansen/i.test(combined)) {
        secBtns.push(`<a class="btn-sec-pill" href="https://traininfo.jreast.co.jp/train_info/e/shinkansen.aspx" target="_blank" rel="noopener">🚄 JR 運行時刻</a>`);
      }
    } else if (catType === 'ski') {
      primaryBtns.push(`<a class="btn snow" href="https://www.snow-forecast.com/resorts/Madarao/6day/mid" target="_blank" rel="noopener">❄️ 斑尾雪況</a>`);
      if (loc) primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(loc)}" target="_blank" rel="noopener">⛷️ 雪場地圖</a>`);
      secBtns.push(`<a class="btn-sec-pill" href="https://www.madarao.jp/ski" target="_blank" rel="noopener">🌐 雪場官網</a>`);
    } else if (catType === 'dining') {
      if (loc) primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(loc)}" target="_blank" rel="noopener">🍽️ 餐廳地圖</a>`);
    } else if (catType === 'option') {
      // Pure gear/checklist: intentionally zero map buttons
    } else {
      if (loc) primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(loc)}" target="_blank" rel="noopener">📍 景點地圖</a>`);
    }
    if (/東京|tokyo|成田|nrt|羽田|新宿|銀座|池袋|澀谷|上野|神田|斑尾|長野|日本|mimaru/i.test(combined)) {
      secBtns.push(`<button type="button" class="btn-sec-pill action-nearby-coupons-btn" data-loc="${loc || title}">🎟️ 附近折價券</button>`);
    }
    if (itemUrl) secBtns.push(`<a class="btn-sec-pill" href="${itemUrl}" target="_blank" rel="noopener">🌐 官網</a>`);
    if (itemTel) secBtns.push(`<a class="btn-sec-pill" href="tel:${itemTel}">📞 電話</a>`);

    let bookingGroups = [];
    try {
      if (card.dataset.bookingGroups) {
        const parsed = JSON.parse(card.dataset.bookingGroups);
        if (Array.isArray(parsed)) bookingGroups = parsed;
      }
    } catch {}
    const bookingGroupsHtml = (!readOnly && bookingGroups.length)
      ? `<div class="insp-booking-groups">${bookingGroups.map((g) => `
          <div class="insp-pnr-group">
            <span class="insp-pnr-badge tnum">PNR ${escHtml(g.pnr)}</span>
            <div class="insp-pax-list">${(g.passengers || []).map((p) => `<span class="mpill green tnum">${escHtml(p.name)} <strong>${escHtml(p.seat)}</strong></span>`).join('')}</div>
          </div>`).join('')}
        </div>`
      : '';
    const focalAnchor = card.dataset.focal || (heroImg.includes('sight-harrypotter.webp') ? 'top' : 'center');
    const cardCalScope = card.dataset.calendarScope || 'managed';
    const isExtShared = cardCalScope === 'external_shared';
    const packingSummary = insp.dataset.packingSummary || '尚無必帶物品';
    const trashCountNum = Number(insp.dataset.trashCount || 0);
    insp.dataset.calendarScope = cardCalScope;
    insp.dataset.type = catType || '';

    insp.innerHTML = `
      <div class="insp-photo" data-focal="${escHtml(focalAnchor)}" data-calendar-scope="${escHtml(cardCalScope)}" data-photo-collapsed="${(isExtShared || cardNoPhoto) ? '1' : '0'}" data-no-photo="${cardNoPhoto ? '1' : '0'}">
        ${cardNoPhoto ? '' : `<img src="${heroImg}" alt="${title}" loading="lazy" decoding="async" onerror="this.src='./img/library/external-shared-default.webp'" />`}
        <div class="insp-tl-row">
          ${badgeTime ? `<span class="insp-badge tnum">${badgeTime}</span>` : ''}
          ${isExtShared ? `<span class="mpill ext-shared">外部共享</span><button type="button" class="edit-time-pill insp-toggle-bg-btn" data-toggle-bg="1">🖼️ 顯示底圖</button>` : ''}
          ${!readOnly ? `<button type="button" class="edit-time-pill inspector-edit-btn" data-edit-id="${escHtml(evId)}">✏️ 修訂／換類別</button><button type="button" class="edit-time-pill inspector-hide-btn" data-hide-id="${escHtml(evId)}" title="僅於頁面隱藏，不影響原 Google 行事曆">🙈 隱藏</button>` : ''}
        </div>
        ${cardNoPhoto ? '' : `<button type="button" class="swap-img-pill inspector-rotate-btn" data-rotate-id="${evId}">🔄 換圖</button>`}
      </div>
      <div class="insp-body-clean">
        <div class="insp-title-row" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:1.12rem;font-weight:900;margin-bottom:4px">${iconSvg}<span>${title}</span>${catLabel ? `<span class="mpill blue" style="font-size:11px">🏷️ ${escHtml(catLabel)}</span>` : ''}</div>
        ${loc ? `<div class="insp-loc-row" style="font-size:0.86rem;font-weight:600;margin-bottom:8px">📍 ${loc}</div>` : ''}
        ${infoHtml || (infoNote ? `<div class="insp-info-note">${infoNote}</div>` : '')}
        ${bookingGroupsHtml}
        ${(!isStructuredCard && safeNote) ? `<div style="margin-bottom:10px">${safeCopyCode ? `<button type="button" class="code-copy-pill v18-copy-code" data-copy-code="${safeCopyCode}">📋 ${safeNote}</button>` : `<div class="insp-info-note" style="white-space:pre-line;word-break:break-word">${safeNote}</div>`}</div>` : ''}
        ${primaryBtns.length ? `<div class="btn-row" style="margin-bottom:8px">${primaryBtns.join('')}</div>` : ''}
        ${secBtns.length ? `<div class="btn-row" style="margin-bottom:12px">${secBtns.join('')}</div>` : ''}
        ${readOnly ? '<div class="insp-info-note" style="font-size:11.5px">🔒 唯讀分享模式已自動隱蔽票券代碼、座位、個人備註與編輯功能。</div>' : `
        <div style="margin-bottom:10px">
          <div class="insp-sec-label" style="font-size:0.82rem;font-weight:800;margin-bottom:4px">🎒 必帶 / 準備物品</div>
          <div style="display:flex;gap:6px;margin-bottom:6px">
            <input id="v25GearInput" class="insp-field" type="text" placeholder="手動新增必帶物品（如：行動電源、雨傘）" style="flex:1;padding:6px 12px;border-radius:9999px" />
            <button type="button" id="v25AddGearBtn" class="btn primary">＋ 新增</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:4px">
            ${gearList.map((g, i) => `<span class="mpill blue">${g} <button type="button" data-del-gear="${i}" style="border:none;background:none;cursor:pointer;color:#dc2626;font-weight:800">✕</button></span>`).join('')}
          </div>
        </div>
        <div>
          <div class="insp-sec-label" style="font-size:0.82rem;font-weight:800;margin-bottom:4px">📝 家庭筆記</div>
          <textarea id="v25NoteInput" class="insp-field" rows="3" placeholder="輸入臨時備忘、已取票、集合點或餐廳筆記..." style="width:100%;padding:8px 10px;border-radius:12px;margin-bottom:6px">${notes[evId] || ''}</textarea>
          <button type="button" id="v25SaveNoteBtn" class="btn booking">💾 儲存筆記</button>
        </div>
        <div class="insp-packing-footer" data-block-id="packing" data-block-label="必帶物品">
          <div class="insp-sec-label" style="font-size:0.82rem;font-weight:800;margin-bottom:4px">🎒 必帶物品抓取</div>
          <p class="muted" style="margin:0;font-size:0.78rem;line-height:1.45">${escHtml(packingSummary)}</p>
          ${trashCountNum ? `<button id="restore-trash-btn" class="btn-sem btn-ghost" type="button" style="margin-top:6px">♻️ 回收桶復原 (${trashCountNum})</button>` : ''}
        </div>`}
      </div>`;

    insp.querySelector('[data-toggle-bg]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const photoBox = insp.querySelector('.insp-photo');
      if (!photoBox) return;
      const collapsed = photoBox.dataset.photoCollapsed === '1';
      photoBox.dataset.photoCollapsed = collapsed ? '0' : '1';
      e.currentTarget.textContent = collapsed ? '收合底圖' : '🖼️ 顯示底圖';
    });

    insp.querySelector('[data-rotate-id]')?.addEventListener('click', () => {
      if (typeof window.rotateEventMedia === 'function') window.rotateEventMedia(evId);
      syncDeskInspector(card);
    });
    insp.querySelector('[data-edit-id]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof window.__openEditEventModal === 'function') window.__openEditEventModal(evId);
    });
    insp.querySelector('[data-hide-id]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        const list = JSON.parse(localStorage.getItem('life_hidden_event_ids_v1') || '[]');
        if (!list.includes(evId)) list.push(evId);
        localStorage.setItem('life_hidden_event_ids_v1', JSON.stringify(list));
      } catch {}
      window.dispatchEvent(new CustomEvent('lte-rerender-tab'));
    });
    insp.querySelector('#v25AddGearBtn')?.addEventListener('click', () => {
      const val = insp.querySelector('#v25GearInput').value.trim();
      if (!val) return;
      const all = loadJson(GEAR_KEY, {});
      all[evId] = [...(all[evId] || []), val];
      saveJson(GEAR_KEY, all);
      syncDeskInspector(card);
    });
    insp.querySelectorAll('[data-del-gear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const all = loadJson(GEAR_KEY, {});
        all[evId] = (all[evId] || []).filter((_, idx) => idx !== Number(btn.dataset.delGear));
        saveJson(GEAR_KEY, all);
        syncDeskInspector(card);
      });
    });
    insp.querySelector('#v25SaveNoteBtn')?.addEventListener('click', () => {
      const all = loadJson(NOTES_KEY, {});
      all[evId] = insp.querySelector('#v25NoteInput').value;
      saveJson(NOTES_KEY, all);
      const btn = insp.querySelector('#v25SaveNoteBtn');
      btn.textContent = '✓ 已儲存';
      setTimeout(() => { btn.textContent = '💾 儲存筆記'; }, 1200);
    });
  };

  let _injectBusy = false;
  function updateFooterVersionText() {
    const verEl = document.getElementById('appVerText');
    if (!verEl) return;
    let syncStr = '';
    try {
      const ts = currentCache?.gcalUpdatedAt;
      if (ts) {
        const d = new Date(ts);
        if (!Number.isNaN(d.getTime())) {
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          syncStr = ` · 同步 ${hh}:${mm}`;
        }
      }
    } catch {}
    const nextVer = `v33.5 · 2027/01/01${syncStr}`;
    if (verEl.textContent !== nextVer) {
      verEl.textContent = nextVer;
    }
  }

  function injectAddBtn() {
    if (_injectBusy) return;
    _injectBusy = true;
    try {
      ensureModal();
      updateFooterVersionText();
      const insp = document.getElementById('v25DeskInspector');
      if (insp && !insp.innerHTML.trim()) {
        const first = document.querySelector('.puzzle-card');
        if (first && typeof window.__syncDeskInspector === 'function') {
          first.classList.add('is-active');
          window.__syncDeskInspector(first);
        }
      }
    } finally {
      _injectBusy = false;
    }
  }

  const addBtnObs = new MutationObserver(() => injectAddBtn());
  addBtnObs.observe(document.body, { childList: true, subtree: true });
  setTimeout(injectAddBtn, 250);
})();

/* v28.5: Companion Read-Only Fixed Date-Range Mode (?role=companion&start=YYYY-MM-DD&end=YYYY-MM-DD) */
(() => {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('role') === 'companion') {
      document.documentElement.setAttribute('data-role', 'companion');
      const start = params.get('start');
      const end = params.get('end');
      if (start && end) {
        localStorage.setItem('life_cal_range_v1', JSON.stringify({ mode: 'custom', startDate: start, endDate: end }));
      }
    }
  } catch (_) {}
})();

/* v32.26: Removed dead duplicate v28.8 window.getCategoryIconSvg (unified in core/media-resolver.js) */

/* v32.8: Removed redundant v28.11 monkey-patch (superseded cleanly by v29.0/v29.4) */

/* v32.22: Removed dead duplicate v29.0 resolveEventBanner (single source of truth is v29.4/v32.21 below) */

/* ===== v29.3: Sky Label Sync, Icon Click Tooltip, Multi-Currency Live FX & Online Wikimedia Fallback ===== */
(() => {
  // 1. Sky Button Label Sync (ny2027-c8k4m7 Parity)
  const SKY_META = {
    dawn: { ico: '🌅', text: '晨曦' },
    day: { ico: '☀️', text: '白晝' },
    dusk: { ico: '🌇', text: '黃昏' },
    night: { ico: '☾', text: '星夜' }
  };
  function updateSkyBtnLabel() {
    const btn = document.getElementById('skyToggleBtn');
    if (!btn) return;
    const mode = localStorage.getItem('life_sky_mode') || 'auto';
    const cur = document.documentElement.getAttribute('data-sky') || 'day';
    const meta = SKY_META[cur] || SKY_META.day;
    btn.innerHTML = `${meta.ico} <span>${meta.text}</span>${mode === 'auto' ? '<span class="sky-dot">自動</span>' : ''}`;
  }
  updateSkyBtnLabel();
  const skyObs = new MutationObserver(updateSkyBtnLabel);
  skyObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sky'] });
  document.getElementById('skyToggleBtn')?.addEventListener('click', () => setTimeout(updateSkyBtnLabel, 30));

  // 2. Category Icon Click Tooltip (Mobile & Desktop)
  document.addEventListener('click', (e) => {
    const ico = e.target.closest('.c-ico-clean');
    if (!ico) return;
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll('.c-ico-clean.show-tip').forEach((el) => {
      if (el !== ico) el.classList.remove('show-tip');
    });
    ico.classList.toggle('show-tip');
    clearTimeout(ico._tipTimer);
    ico._tipTimer = setTimeout(() => ico.classList.remove('show-tip'), 1800);
  });

  // 3. Multi-Currency Converter moved to core/fx-widget.js (Toolkit -> Finance) in v32.0

  // 4. Online Wikimedia Commons Auto-Media for Generic-Fallback Cards (e.g. 週末山林露營)
  const wikiCache = new Map();
  const ZH_TO_EN = [
    [/汽車美容|小美容|大美容|洗車|鍍膜/i, 'car wash detailing modern'],
    [/汽車保養|汽車檢修|驗車|換胎|機油|車廠/i, 'auto repair garage car service'],
    [/護膚|海洋拉娜|la\s*mer|spa|做臉|專櫃/i, 'luxury skincare spa facial salon'],
    [/swimming|游泳/i, 'indoor swimming pool lanes'],
    [/string\s*exchange|viola|violin|cello|中提琴|小提琴|弦樂/i, 'classical viola violin music lesson'],
    [/astronomy|天文/i, 'astronomy telescope night sky'],
    [/international\s*fair|school\s*fair|園遊會|校慶/i, 'school festival outdoor fair'],
    [/chinese\s*class|中文課/i, 'classroom students learning workshop'],
    [/creative\s*mentors/i, 'students mentoring creative workshop classroom'],
    [/inservice|in-service|faculty/i, 'school campus teachers building'],
    [/harry\s*potter|哈利波特|studio\s*tour/i, 'Warner Bros Studio Tour Tokyo Hogwarts'],
    [/disney|迪士尼/i, 'Tokyo Disneyland castle'],
    [/teamlab/i, 'teamLab Planets Tokyo digital art'],
    [/skytree|晴空塔/i, 'Tokyo Skytree tower'],
    [/露營|營地|帳篷/, 'modern campsite tent pine forest landscape'],
    [/山林|登山|步道|健行/, 'green mountain forest trail'],
    [/溫泉|泡湯/, 'japanese onsen hot spring'],
    [/海邊|沙灘|海灘/, 'tropical beach ocean coast'],
    [/咖啡|下午茶/, 'coffee cafe afternoon tea'],
    [/公園|野餐/, 'green nature park picnic']
  ];
  async function fetchWikiThumb(query) {
    if (wikiCache.has(query)) return wikiCache.get(query);
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=${encodeURIComponent(query)}&prop=imageinfo&iiprop=url&iiurlwidth=640&format=json&origin=*`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      const thumb = pages.find((p) => {
        const t = p.title || '';
        const u = p.imageinfo?.[0]?.thumburl || '';
        return u && !/\.svg$|\.tif$|\.pdf$|\b18\d\d\b|\b19[0-7]\d\b|vintage|historic|b&w|black.?and.?white|army|military|soldiers|war|logo|wordmark|hbo|poster|calligraphy|scroll|manuscript|大觀/i.test(t);
      })?.imageinfo?.[0]?.thumburl || null;
      wikiCache.set(query, thumb);
      return thumb;
    } catch (_) {
      return null;
    }
  }

  async function hydrateFallbackCardMedia() {
    if (!isOnlineHydrationAllowed()) return;
    const cards = document.querySelectorAll('.puzzle-card[data-needs-media="1"]');
    for (const card of cards) {
      if (card.dataset.mediaHydrated === '1') continue;
      card.dataset.mediaHydrated = '1';
      const title = card.querySelector('.trip-title')?.textContent?.trim() || '';
      const loc = card.dataset.loc || '';
      const combined = `${title} ${loc}`;
      let q = '';
      for (const [re, en] of ZH_TO_EN) {
        if (re.test(combined)) { q = en; break; }
      }
      if (!q && loc) q = `${loc} landscape`;
      if (!q) continue;
      const thumb = await fetchWikiThumb(q);
      if (thumb) {
        const bgEl = card.querySelector('.p-bg-img');
        if (bgEl) bgEl.style.backgroundImage = `url('${thumb}')`;
        card.dataset.hydratedImg = thumb;
        if (card.classList.contains('is-active')) {
          const inspImg = document.querySelector('#v25DeskInspector .insp-photo img');
          if (inspImg) inspImg.src = thumb;
        }
      }
    }
  }

  // Observe DOM updates from tab switches to hydrate fallback auto-media cleanly
  const dailyObs = new MutationObserver(() => {
    hydrateFallbackCardMedia();
  });
  dailyObs.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => { hydrateFallbackCardMedia(); }, 450);
})();

/* ===== v29.4: Learning Media Memory + Strict 4-Tier Semantic Resolution + Clean Icon & Stable Multi-FX ===== */
(() => {
  window.getCategoryIconSvg = function getCategoryIconSvg(item = {}) {
    return resolveCategoryIconSvg(item);
  };

  window.resolveEventBanner = function resolveEventBanner(item = {}, calType = 'family') {
    return resolveMediaMatch(item, calType).image;
  };
  window.resolveMediaMatch = resolveMediaMatch;

  // Open Interactive Swap-Image Modal (Keyword Search + Next Batch + Local Gallery + Learning Memory + Reset)
  const SWAP_ZH_DICT = [
    [/露營|營地|帳篷/, 'campsite tent pine forest landscape'],
    [/山林|登山|步道|健行/, 'green mountain forest trail'],
    [/雪山|滑雪|斑尾|雪具/, 'ski resort snow mountain'],
    [/長榮|飛機|航班|機場/, 'passenger airplane airport runway'],
    [/新幹線|火車|高鐵/, 'japan shinkansen bullet train'],
    [/巴士|客運|公車/, 'coach bus highway japan'],
    [/飯店|住宿|民宿|旅館/, 'modern hotel room interior'],
    [/拉麵|燒肉|壽司|晚餐|餐廳|美食/, 'japanese restaurant food dish'],
    [/溫泉|泡湯/, 'japanese onsen hot spring'],
    [/咖啡|下午茶/, 'afternoon tea coffee cafe'],
    [/診所|醫院|牙醫/, 'modern medical clinic'],
    [/公園|海邊|沙灘/, 'scenic nature park beach']
  ];
  const LOCAL_GALLERY_META = [
    { url: './img/pass-madarao.jpg', label: '斑尾滑雪' },
    { url: './img/bg-ski.jpg', label: '雪山景觀' },
    { url: './img/banner-eva.jpg', label: '長榮航班' },
    { url: './img/banner-shinkansen.jpg', label: '北陸新幹線' },
    { url: './img/pass-willer.jpg', label: 'WILLER 巴士' },
    { url: './img/banner-van.jpg', label: '機場接送' },
    { url: './img/pass-mimaru.jpg', label: '住宿飯店' },
    { url: './img/scene-dining-jp.jpg', label: '日式餐飲' },
    { url: './img/scene-dining-tw.jpg', label: '台式聚餐' },
    { url: './img/scene-clinic.jpg', label: '醫療診所' },
    { url: './img/default-family.jpg', label: '家庭通用' },
    { url: './img/default-visit.jpg', label: '戶外／拜訪' }
  ];

  async function searchSwapCandidates(keyword, offset = 0) {
    const kw = String(keyword || '').trim();
    const localHits = LOCAL_GALLERY_META.filter((it) => !kw || it.label.includes(kw) || it.url.toLowerCase().includes(kw.toLowerCase()));
    const onlineHits = [];
    if (kw && isOnlineHydrationAllowed()) {
      let enQ = kw;
      for (const [re, en] of SWAP_ZH_DICT) {
        if (re.test(kw)) { enQ = en; break; }
      }
      try {
        const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=12&gsroffset=${offset}&gsrsearch=${encodeURIComponent(enQ)}&prop=imageinfo&iiprop=url&iiurlwidth=640&format=json&origin=*`;
        const res = await fetch(apiUrl);
        if (res.ok) {
          const data = await res.json();
          const pages = Object.values(data?.query?.pages || {});
          pages.forEach((p) => {
            const t = p.title || '';
            const u = p.imageinfo?.[0]?.thumburl || '';
            if (u && !/\.svg$|\.tif$|\.pdf$|\b18\d\d\b|\b19[0-7]\d\b|vintage|historic|b&w|black.?and.?white|army|military|soldiers|war/i.test(t)) {
              onlineHits.push({ url: u, label: t.replace(/^File:/i, '').replace(/\.[^.]+$/, '').slice(0, 20), isOnline: true });
            }
          });
        }
      } catch (_) {}
    }
    return { localHits, onlineHits: onlineHits.slice(0, 9) };
  }

  function openSwapImgModal(activeCard, evId) {
    const title = activeCard?.querySelector('.trip-title')?.textContent?.trim() || '';
    const loc = activeCard?.dataset.loc || '';
    const inspImg = document.querySelector('#v25DeskInspector .insp-photo img');
    let curSrc = inspImg?.getAttribute('src') || '';
    let searchOffset = 0;

    let modal = document.getElementById('v30SwapImgModal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'v30SwapImgModal';
    modal.className = 'big-card-backdrop';
    modal.innerHTML = `
      <div class="swap-modal-card" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <strong style="font-size:1rem;color:#0f172a">🔄 換圖挑選（${title || '行程圖片'}）</strong>
          <button type="button" id="swapCloseBtn" class="btn-sec-pill">✕ 關閉</button>
        </div>
        <div class="swap-preview">
          <img id="swapPreviewImg" src="${curSrc}" alt="目前圖片" />
          <span id="swapTierTag" class="swap-tier-tag">${curSrc.startsWith('http') ? 'Wikimedia 線上' : '本地精選'}</span>
        </div>
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
          <input id="swapKwInput" type="text" value="${title}" placeholder="輸入中／英文關鍵字（例：露營、雪山、ramen）" style="flex:1;min-width:160px;padding:6px 12px;border-radius:9999px;border:1px solid rgba(14,76,122,0.28);background:#fff;color:#0f172a" />
          <button type="button" id="swapSearchBtn" class="btn primary">🔍 搜尋</button>
          <button type="button" id="swapNextBatchBtn" class="btn snow">🔄 換一批</button>
          <button type="button" id="swapResetBtn" class="btn-sec-pill">↩️ 還原預設</button>
        </div>
        <div class="swap-kw-chips">
          ${['露營', '雪山', '長榮', '新幹線', '巴士', '飯店', '拉麵', '溫泉'].map((k) => `<button type="button" class="swap-kw-chip" data-swap-kw="${k}">${k}</button>`).join('')}
        </div>
        <div id="swapStatusMsg" style="font-size:12px;color:#475569;margin-top:8px">載入候選圖片中…</div>
        <div id="swapGridHost" class="swap-grid"></div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', () => modal.remove());
    modal.querySelector('#swapCloseBtn').addEventListener('click', () => modal.remove());

    const kwInput = modal.querySelector('#swapKwInput');
    const gridHost = modal.querySelector('#swapGridHost');
    const statusMsg = modal.querySelector('#swapStatusMsg');
    const previewImg = modal.querySelector('#swapPreviewImg');
    const tierTag = modal.querySelector('#swapTierTag');

    function applyChosenUrl(url) {
      curSrc = url;
      previewImg.src = url;
      tierTag.textContent = url.startsWith('http') ? '手動鎖定 · 線上' : '手動鎖定 · 本地';
      setManualLockedMedia({ id: evId, title, location: loc }, url);
      if (inspImg) inspImg.src = url;
      if (activeCard) {
        const bg = activeCard.querySelector('.p-bg-img');
        if (bg) bg.style.backgroundImage = `url('${url}')`;
        activeCard.dataset.hydratedImg = url;
        activeCard.dataset.needsMedia = '0';
      }
      gridHost.querySelectorAll('.swap-thumb').forEach((b) => b.classList.toggle('is-cur', b.dataset.pickUrl === url));
    }

    async function runSearch(resetOffset = true) {
      if (resetOffset) searchOffset = 0;
      const kw = kwInput.value.trim();
      statusMsg.textContent = `正在搜尋「${kw || '全部本地圖庫'}」…`;
      const { localHits, onlineHits } = await searchSwapCandidates(kw, searchOffset);
      const all = [...onlineHits, ...localHits];
      statusMsg.textContent = all.length
        ? `找到 ${onlineHits.length} 張線上彩色圖 ＋ ${localHits.length} 張本地精選（點擊縮圖立即套用並記住偏好）`
        : '無符合結果，請換個關鍵字或點選下方快選詞';
      gridHost.innerHTML = all.map((it) => `
        <button type="button" class="swap-thumb ${curSrc === it.url ? 'is-cur' : ''}" data-pick-url="${it.url}">
          <img src="${it.url}" alt="${it.label}" loading="lazy" decoding="async" />
          <span>${it.isOnline ? '🌐 ' : '📁 '}${it.label}</span>
        </button>`).join('');
    }

    gridHost.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-pick-url]');
      if (!b) return;
      applyChosenUrl(b.dataset.pickUrl);
    });
    modal.querySelector('#swapSearchBtn').addEventListener('click', () => runSearch(true));
    kwInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); runSearch(true); } });
    modal.querySelector('#swapNextBatchBtn').addEventListener('click', () => {
      searchOffset += 8;
      runSearch(false);
    });
    modal.querySelectorAll('[data-swap-kw]').forEach((b) => {
      b.addEventListener('click', () => {
        kwInput.value = b.dataset.swapKw;
        runSearch(true);
      });
    });
    modal.querySelector('#swapResetBtn').addEventListener('click', () => {
      clearManualLockedMedia({ id: evId, title, location: loc });
      const fallback = window.resolveEventBanner({ id: evId, title, location: loc, type: activeCard?.dataset.type || '', _explicitType: activeCard?.dataset.explicitType || '', _typeEdited: Boolean(activeCard?.dataset.explicitType || activeCard?.dataset.isCustom === '1') }, activeCard?.classList.contains('cal-type-personal') ? 'personal' : 'family');
      curSrc = fallback;
      previewImg.src = fallback;
      tierTag.textContent = '已還原自動選圖';
      if (inspImg) inspImg.src = fallback;
      if (activeCard) {
        const bg = activeCard.querySelector('.p-bg-img');
        if (bg) bg.style.backgroundImage = `url('${fallback}')`;
        delete activeCard.dataset.hydratedImg;
      }
      statusMsg.textContent = '已清除此事件的手動選圖記憶，還原為自動 3 層選圖。';
    });

    runSearch(true);
  }

  document.addEventListener('click', (e) => {
    const rotBtn = e.target.closest('.inspector-rotate-btn');
    if (!rotBtn) return;
    e.preventDefault();
    e.stopPropagation();
    const activeCard = document.querySelector('.puzzle-card.is-active') || document.querySelector('.puzzle-card.is-open');
    const evId = rotBtn.dataset.rotateId || activeCard?.dataset.evId || '';
    openSwapImgModal(activeCard, evId);
  });

  // FX inputs are already rendered as type="text" inputmode="decimal" directly in renderRows
})();

/* v32.0: Interactive Weather Table extracted to core/weather-widget.js */

/* ===== v29.7: Delegated Live Search (Never Loses Focus) + Dynamic Quick-Filter Chips ===== */
(() => {
  function applyDailySearchFilter(rawVal = '') {
    const kw = String(rawVal || '').trim().toLowerCase();
    document.querySelectorAll('.day-block').forEach((block) => {
      let vis = 0;
      block.querySelectorAll('.puzzle-card').forEach((card) => {
        const hay = `${card.textContent || ''} ${card.dataset.loc || ''} ${card.dataset.note || ''} ${card.dataset.catLabel || ''}`.toLowerCase();
        const ok = !kw || hay.includes(kw);
        card.style.display = ok ? '' : 'none';
        if (ok) vis++;
      });
      block.style.display = vis > 0 ? '' : 'none';
    });
    document.querySelectorAll('#quickFilterChips [data-qf]').forEach((btn) => {
      const q = (btn.dataset.qf || '').toLowerCase();
      btn.classList.toggle('active', (!kw && !q) || (kw && q === kw));
    });
  }

  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'tab-search-input') {
      applyDailySearchFilter(e.target.value);
    }
  });

  ['mousedown', 'pointerdown', 'click'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      if (e.target && e.target.id === 'tab-search-input') {
        e.stopPropagation();
      }
    }, true);
  });

  function renderQuickFilterChips() {
    const host = document.getElementById('quickFilterChips');
    if (!host || host.dataset.built === '1') return;
    const cards = Array.from(document.querySelectorAll('.day-block .puzzle-card'));
    if (!cards.length) return;
    host.dataset.built = '1';

    const suggestions = [];
    const seen = new Set();
    const pushSug = (label, query) => {
      const key = query.toLowerCase();
      if (!label || !query || seen.has(key)) return;
      seen.add(key);
      suggestions.push({ label, query });
    };

    cards.forEach((c) => {
      const cat = c.dataset.catLabel || '';
      if (cat && !/裝備|公務|工務/.test(cat)) pushSug(cat, cat);
    });
    cards.forEach((c) => {
      const loc = (c.dataset.loc || '').split(/[→/｜]/)[0].trim();
      if (loc && loc.length <= 10) pushSug(`📍 ${loc}`, loc);
    });

    const curKw = (document.getElementById('tab-search-input')?.value || '').trim().toLowerCase();
    host.innerHTML = suggestions.slice(0, 8)
      .map((s) => `<button type="button" class="chip ${curKw === s.query.toLowerCase() ? 'active' : ''}" data-qf="${s.query}">${s.label}</button>`)
      .join('');

    host.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qf]');
      if (!btn) return;
      e.stopPropagation();
      const q = btn.dataset.qf || '';
      const inp = document.getElementById('tab-search-input');
      const isSame = inp && inp.value.trim().toLowerCase() === q.toLowerCase();
      const nextQ = isSame ? '' : q;
      if (inp) inp.value = nextQ;
      applyDailySearchFilter(nextQ);
    });
  }

  const qfObs = new MutationObserver(renderQuickFilterChips);
  qfObs.observe(document.body, { childList: true, subtree: true });
  setTimeout(renderQuickFilterChips, 350);
})();

/* v32.0: Viewport-Independent Layout Manager extracted to core/layout-editor.js */

/* v29.9: Full-Screen Taxi / Hotel Front-Desk Big Card Modal */
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-big-card-title]');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  let modal = document.getElementById('v29BigCardModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'v29BigCardModal';
    modal.className = 'big-card-backdrop';
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);
  }
  modal.innerHTML = `
    <div class="big-card-sheet" onclick="event.stopPropagation()">
      <div style="font-size:0.9rem;font-weight:800;color:#0f766e;margin-bottom:8px">🚕 計程車司機 ／ 🏨 飯店櫃檯大字卡</div>
      <div style="font-size:1.75rem;font-weight:900;color:#0f172a;line-height:1.25;margin-bottom:10px">${btn.dataset.bigCardTitle}</div>
      <div style="font-size:1.15rem;font-weight:700;color:#334155;margin-bottom:18px">📍 ${btn.dataset.bigCardLoc}</div>
      <button type="button" class="btn primary" style="width:100%;justify-content:center" onclick="document.getElementById('v29BigCardModal').remove()">✕ 關閉大字卡</button>
    </div>`;
});

/* ===== v30.0 / v32.29: Cross-Device Parity — Mobile Accordion Details, Packing Gear, Family Notes & external_shared Compact Header ===== */
(() => {
  const NOTES_KEY = 'life_notes_v25';
  const GEAR_KEY = 'life_gear_v25';
  const esc = (s) => String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const loadJson = (k, fb) => {
    try { return JSON.parse(localStorage.getItem(k) || '') ?? fb; } catch { return fb; }
  };
  const saveJson = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  };
  const isReadOnly = () => {
    try {
      const p = new URLSearchParams(window.location.search);
      return p.get('mode') === 'readonly' || p.get('role') === 'companion' || document.documentElement.getAttribute('data-role') === 'companion';
    } catch { return false; }
  };

  window.__syncMobileCardDet = function syncMobileCardDet(card) {
    if (!card) return;
    const detInner = card.querySelector('.p-det-inner');
    if (!detInner) return;

    const evId = card.dataset.evId || card.querySelector('.trip-title')?.textContent?.trim() || 'event';
    const title = card.querySelector('.trip-title')?.textContent?.trim() || '';
    const dateStr = card.dataset.date || '';
    const timeStr = card.dataset.time || card.querySelector('.c-time')?.textContent?.trim() || '';
    const loc = card.dataset.loc || '';
    const noteText = card.dataset.note || '';
    const catType = card.dataset.type || '';
    const isExtShared = (card.dataset.calendarScope || 'managed') === 'external_shared';
    const readOnly = isReadOnly();
    const badgeTime = [dateStr ? dateStr.slice(5).replace('-', '/') : '', timeStr].filter(Boolean).join(' · ');
    const insp = document.getElementById('v25DeskInspector');
    const packingSummary = insp?.dataset.packingSummary || '尚無必帶物品';

    // 1. One-time smart actions & external_shared compact single-line header
    if (detInner.dataset.smartSynced !== '1') {
      detInner.dataset.smartSynced = '1';
      const combined = `${title} ${loc} ${noteText}`;
      const extra = [];
      if (isExtShared) {
        extra.push(`<div class="mob-ext-header" data-calendar-scope="external_shared">
          <span class="mpill ext-shared">外部共享</span>
          <span class="mob-ext-title">${esc(badgeTime)}${card.dataset.calName ? ` · ${esc(card.dataset.calName)}` : ''}</span>
        </div>`);
      }
      const smartHtml = (typeof window.__buildSmartEventInfoHtml === 'function')
        ? window.__buildSmartEventInfoHtml({ title, loc, noteText, metaNote: card.dataset.metaNote || '', timeStr: card.dataset.time || '', catType, dateStr, readOnly })
        : '';
      if (smartHtml) {
        extra.push(smartHtml);
      }
      if (!isAirportTransferEvent({ title, location: loc, note: noteText }) && !isCourierOrLogisticsEvent({ title, location: loc, note: noteText }) && (catType === 'flight' || (!/接機|送機|接送|包車/.test(combined) && /長榮|eva|\bbr\d+/i.test(combined)))) {
        const isFromTpe = /tpe\s*→|台北\s*→|桃園\s*→|br198|br215/i.test(combined) && !/nrt\s*→|成田\s*→|br195/i.test(combined);
        extra.push(`<div class="btn-row" style="margin-bottom:6px">
          <a class="btn booking" href="https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx" target="_blank" rel="noopener">✈️ 登機證／報到</a>
          <a class="btn-sec-pill" href="${isFromTpe ? 'https://www.taoyuan-airport.com/map_t2' : 'https://www.narita-airport.jp/en/map'}" target="_blank" rel="noopener">🗺️ 機場平面圖</a>
        </div>`);
      } else if (catType === 'stay' || catType === 'lodging') {
        extra.push(`<div class="btn-row" style="margin-bottom:6px">
          <button type="button" class="btn booking" data-big-card-title="${esc(title)}" data-big-card-loc="${esc(loc || title)}">🚕 司機大字卡</button>
        </div>`);
      }
      if (extra.length) {
        const box = document.createElement('div');
        box.className = 'mob-smart-top';
        box.innerHTML = extra.join('');
        detInner.prepend(box);
      }
    }

    // 2. Sync interactive Packing Gear + Family Notes + Packing Summary footer (skip in readonly)
    if (readOnly) return;
    let toolsEl = detInner.querySelector('.mob-det-tools');
    if (!toolsEl) {
      toolsEl = document.createElement('div');
      toolsEl.className = 'mob-det-tools';
      detInner.appendChild(toolsEl);
    }
    const notes = loadJson(NOTES_KEY, {});
    const gears = loadJson(GEAR_KEY, {});
    const gearList = Array.isArray(gears[evId]) ? gears[evId] : [];
    const safeUid = String(evId).replace(/[^a-zA-Z0-9_-]/g, '_');

    toolsEl.innerHTML = `
      <div class="mob-det-sec">
        <div class="insp-sec-label">🎒 必帶 / 準備物品</div>
        <div class="mob-gear-row">
          <input type="text" class="insp-field mob-gear-input" id="mobGearIn_${safeUid}" placeholder="新增必帶物品（如：行動電源、雨傘）" />
          <button type="button" class="btn primary mob-add-gear-btn">＋ 新增</button>
        </div>
        ${gearList.length ? `<div class="mob-gear-tags">${gearList.map((g, i) => `<span class="mpill blue">${esc(g)} <button type="button" class="mob-del-gear-btn" data-del-gear="${i}" aria-label="移除">✕</button></span>`).join('')}</div>` : ''}
      </div>
      <div class="mob-det-sec">
        <div class="insp-sec-label">📝 家庭筆記</div>
        <textarea class="insp-field mob-note-input" id="mobNoteIn_${safeUid}" rows="2" placeholder="輸入臨時備忘、已取票、集合點或餐廳筆記...">${esc(notes[evId] || '')}</textarea>
        <button type="button" class="btn booking mob-save-note-btn">💾 儲存筆記</button>
      </div>
      <div class="insp-packing-footer mob-packing-footer">
        <div class="insp-sec-label">🎒 必帶物品抓取</div>
        <p class="mob-packing-text">${esc(packingSummary)}</p>
      </div>
    `;

    toolsEl.querySelector('.mob-add-gear-btn')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const input = toolsEl.querySelector('.mob-gear-input');
      const val = input ? input.value.trim() : '';
      if (!val) return;
      const all = loadJson(GEAR_KEY, {});
      all[evId] = [...(Array.isArray(all[evId]) ? all[evId] : []), val];
      saveJson(GEAR_KEY, all);
      syncMobileCardDet(card);
    });
    toolsEl.querySelectorAll('.mob-del-gear-btn').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const all = loadJson(GEAR_KEY, {});
        all[evId] = (Array.isArray(all[evId]) ? all[evId] : []).filter((_, idx) => idx !== Number(btn.dataset.delGear));
        saveJson(GEAR_KEY, all);
        syncMobileCardDet(card);
      });
    });
    toolsEl.querySelector('.mob-save-note-btn')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const ta = toolsEl.querySelector('.mob-note-input');
      const all = loadJson(NOTES_KEY, {});
      all[evId] = ta ? ta.value : '';
      saveJson(NOTES_KEY, all);
      const b = ev.currentTarget;
      b.textContent = '✓ 已儲存';
      setTimeout(() => { b.textContent = '💾 儲存筆記'; }, 1200);
    });
  };

  // Auto-refresh right inspector when viewMode or date range re-renders the list
  const inspSyncObs = new MutationObserver(() => {
    const insp = document.getElementById('v25DeskInspector');
    if (insp && !insp.innerHTML.trim()) {
      const first = document.querySelector('.day-block .puzzle-card');
      if (first && typeof window.__syncDeskInspector === 'function') {
        first.classList.add('is-active');
        window.__syncDeskInspector(first);
      }
    }
  });
  inspSyncObs.observe(document.body, { childList: true, subtree: true });
})();
