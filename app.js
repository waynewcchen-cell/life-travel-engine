import {
  loadSettings,
  saveSettings,
  loadDashboardCache,
  saveDashboardCache,
  enqueuePendingOp
} from './db.js';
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

const DEFAULT_GCAL_GAS_URL = 'https://script.google.com/macros/s/AKfycbyy7078Wa8IjYnpXklOvbnTa_LO4qazh5mN2Fib7ouaPhlprXTiC2P9-3rdvrIl8bP5/exec';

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
    } else {
      el.statusBadge.classList.add('status-offline');
      el.statusBadge.textContent = label || 'Offline · Cached';
    }
  }
  if (el.syncDot) {
    el.syncDot.className = `sync-dot ${state === 'fresh' ? 'fresh' : state === 'syncing' ? 'syncing' : 'offline'}`;
  }
  if (el.manualSyncBtn) {
    el.manualSyncBtn.classList.toggle('is-syncing', state === 'syncing');
  }
  if (el.syncPill) {
    el.syncPill.className = `sync-pill ${state === 'fresh' ? 'online' : state === 'syncing' ? 'syncing' : 'offline'}`;
    if (state === 'fresh') {
      el.syncPill.textContent = label || '已同步 Google 行事曆';
    } else if (state === 'syncing') {
      el.syncPill.textContent = label || '同步中…';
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

function closeSettingsDrawer() {
  el.settingsDrawer.classList.add('hidden');
  document.getElementById('settingsBackdrop')?.classList.add('hidden');
  document.body.classList.remove('drawer-open');
  document.querySelectorAll('.info-tip-pop').forEach((n) => n.remove());
}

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

function openSettingsDrawer() {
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

      <details class="settings-group" style="padding:10px 12px;background:rgba(2,132,199,0.06);border-radius:16px;border:1px solid rgba(2,132,199,0.22)">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:800">📅 Google 行事曆單向同步（Apps Script 測試）</summary>
        <div style="display:grid;gap:8px;margin-top:10px">
          <div class="setting-row">
            <label for="drawer-gas-url">Apps Script 單向讀取網址（唯讀不改原日曆）</label>
            <input id="drawer-gas-url" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${(localStorage.getItem('life_gcal_gas_url') || DEFAULT_GCAL_GAS_URL).replace(/"/g, '&quot;')}" />
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
            <button type="button" id="drawerSyncGasBtn" class="sr-btn active">🔄 立即單向同步</button>
            <button type="button" id="drawerClearGasBtn" class="sr-btn">↩ 切回範本行程</button>
          </div>
          <div id="drawerGasStatus" class="mono muted" style="font-size:11px;line-height:1.5">
            ${Array.isArray(currentCache.gcalEvents) && currentCache.gcalEvents.length
              ? `🟢 已匯入 ${currentCache.gcalEvents.length} 筆真實行事曆 · ${currentCache.gcalUpdatedAt ? new Date(currentCache.gcalUpdatedAt).toLocaleTimeString('zh-TW') : ''}`
                + (Array.isArray(currentCache.gcalCalendars) && currentCache.gcalCalendars.length
                  ? `<br>📚 已同步日曆：${currentCache.gcalCalendars.map((c) => `${c.name}(${c.count})`).join('、')}`
                  : '')
                + (currentCache.gcalScriptVersion && currentCache.gcalScriptVersion < 2
                  ? '<br><span style="color:#d97706">⚠️ 偵測到線上 Apps Script 仍為舊版（僅同步主日曆），請將新版 nas-server/gcal-readonly-sync.gs 貼入 Apps Script 並重新部署以同步全部日曆。</span>'
                  : '')
              : '⚪ 尚未同步（目前顯示測試範本行程）'}
          </div>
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
  el.settingsDrawer.classList.remove('hidden');
  document.getElementById('settingsBackdrop')?.classList.remove('hidden');
  document.body.classList.add('drawer-open');

  document.getElementById('close-drawer-btn').onclick = closeSettingsDrawer;
  const backdrop = document.getElementById('settingsBackdrop');
  if (backdrop) backdrop.onclick = closeSettingsDrawer;

  // ⓘ 浮動說明提示（hover + click）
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
  document.getElementById('drawerSyncGasBtn')?.addEventListener('click', async () => {
    const urlInput = document.getElementById('drawer-gas-url');
    const statusEl = document.getElementById('drawerGasStatus');
    const gasUrl = (urlInput?.value || '').trim();
    if (!gasUrl) {
      if (statusEl) statusEl.textContent = '⚠️ 請先貼上 Apps Script /exec 網址';
      return;
    }
    localStorage.setItem('life_gcal_gas_url', gasUrl);
    localStorage.removeItem('life_gcal_use_demo');
    if (statusEl) statusEl.textContent = '⏳ 正在單向讀取全部 Google 行事曆（過去 7 天～未來 180 天）…';
    const res = await syncGoogleCalendar({ force: true, gasUrlOverride: gasUrl });
    if (res.ok) {
      const calHint = Array.isArray(res.calendars) && res.calendars.length
        ? `<br>📚 已同步日曆：${res.calendars.map((c) => `${c.name}(${c.count})`).join('、')}`
        : '';
      const vHint = res.scriptVersion < 2
        ? '<br><span style="color:#d97706">⚠️ 線上 Apps Script 仍為舊版（僅同步主日曆），請更新部署 nas-server/gcal-readonly-sync.gs (v3) 以讀取全部日曆。</span>'
        : '';
      if (statusEl) statusEl.innerHTML = `🟢 同步成功！共匯入 ${res.events.length} 筆行程（未更動原日曆）${calHint}${vHint}`;
    } else {
      if (statusEl) statusEl.textContent = `❌ 讀取失敗（${res.reason}），請確認部署權限設為「所有人」`;
    }
  });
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

async function syncGoogleCalendar({ force = false, gasUrlOverride = '' } = {}) {
  if (localStorage.getItem('life_gcal_use_demo') === '1' && !gasUrlOverride) {
    return { ok: false, reason: 'DEMO_MODE', events: [] };
  }
  if (navigator.onLine === false) {
    setStatusBadge('offline', '離線快取');
    return { ok: false, reason: 'OFFLINE', events: [] };
  }
  const gasUrl = (gasUrlOverride || localStorage.getItem('life_gcal_gas_url') || DEFAULT_GCAL_GAS_URL).trim();
  if (!gasUrl) return { ok: false, reason: 'NO_GAS_URL', events: [] };
  const lastTs = currentCache?.gcalUpdatedAt ? Date.parse(currentCache.gcalUpdatedAt) : 0;
  const hasCached = Array.isArray(currentCache?.gcalEvents) && currentCache.gcalEvents.length > 0;
  if (!force && hasCached && (Date.now() - lastTs < 180000)) {
    setStatusBadge('fresh', `Google 行事曆 · ${currentCache.gcalEvents.length} 筆`);
    return { ok: true, cached: true, events: currentCache.gcalEvents, calendars: currentCache.gcalCalendars || [], scriptVersion: currentCache.gcalScriptVersion || 1 };
  }
  setStatusBadge('syncing', '同步 Google 行事曆…');
  const res = await pullCalendarFromGas(gasUrl, { readonly: isReadOnlyMode(), days: 180, pastDays: 7, includeHidden: true });
  if (res.ok) {
    currentCache.gcalEvents = res.events;
    currentCache.gcalUpdatedAt = res.generatedAt;
    currentCache.gcalCalendars = res.calendars || [];
    currentCache.gcalScriptVersion = res.scriptVersion || 1;
    await saveDashboardCache(currentCache);
    setStatusBadge('fresh', `Google 行事曆已同步 · ${res.events.length} 筆`);
    renderActiveTab();
  } else {
    setStatusBadge(hasCached ? 'fresh' : 'offline', hasCached ? `Google 快取 · ${currentCache.gcalEvents.length} 筆` : '離線快取');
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
      const auth = await requirePin('移除行程卡片');
      if (!auth.ok) return;
      const id = trashBtn.dataset.id;
      try {
        const customList = JSON.parse(localStorage.getItem('life_custom_events_v25') || '[]');
        const cIdx = Array.isArray(customList) ? customList.findIndex((t) => t.id === id) : -1;
        if (cIdx >= 0) {
          customList.splice(cIdx, 1);
          localStorage.setItem('life_custom_events_v25', JSON.stringify(customList));
          renderActiveTab();
          return;
        }
      } catch {}
      const idx = (currentCache.rollingTrips || []).findIndex((t) => t.id === id);
      if (idx >= 0) {
        const [removed] = currentCache.rollingTrips.splice(idx, 1);
        currentCache.trash = [...(currentCache.trash || []), removed];
        await saveDashboardCache(currentCache);
        renderActiveTab();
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
  el.shareFab.addEventListener('click', () => {
    const text = `行程摘要 (${currentSettings.user}) - ${activeTab}`;
    if (navigator.share) navigator.share({ title: '行程摘要', text }).catch(() => {});
    else navigator.clipboard?.writeText(text);
  });
}

async function init() {
  try {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
    if (el.brandLogo) el.brandLogo.innerHTML = BRAND_SVG;
    await ensurePinInitialized();
    [currentSettings, currentCache] = await Promise.all([loadSettings(), loadDashboardCache()]);
    currentSettings.modules = normalizeModulesConfig(currentSettings.modules);
    applySkyMode();
    startAmbientSnow();
    initWeatherWidget();
    initLayoutEditor();
    bindGlobalEvents();
    renderActiveTab();
    runBackgroundSync();
    // 若未切回測試範本且處於連線狀態，自動單向拉取最新 Google 行事曆（過去 7 天～未來 180 天，唯讀不異動原日曆）
    syncGoogleCalendar({ force: false }).catch(() => {});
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
    if (currentSettings && currentCache) renderActiveTab();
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

/* v9: SW controllerchange auto-reload once + APP_VERSION sync */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!sessionStorage.getItem('sw_reloaded_v9')) {
      sessionStorage.setItem('sw_reloaded_v9', '1');
      window.location.reload();
    }
  });
}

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
    if (e.target.closest('button, a, input, textarea, select, .trip-note, .qr-drawer, .card-actions, .btn-row, .p-det, .desk-inspector, #tripRouteMap, .leaflet-container, .lte-fullscreen-overlay')) {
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
        openCards.forEach((c) => c.classList.remove('is-open'));
        if (refCard) {
          const delta = refCard.getBoundingClientRect().top - beforeTop;
          if (Math.abs(delta) > 1) {
            window.scrollBy({ top: delta, behavior: 'instant' });
          }
        }
      }
      return;
    }
    if (window.innerWidth >= 860) {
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
      if (c !== card) c.classList.remove('is-open');
    });
    card.classList.toggle('is-open', !wasOpen);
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
  const MEDIA_LEARN_KEY = 'life_media_learning_v1';

  const LEGACY_TYPE_MAP = { transport: 'transfer', hotel: 'stay', food: 'dining' };
  const normType = (t) => {
    const s = String(t || '').trim();
    return LEGACY_TYPE_MAP[s.toLowerCase()] || s || 'option';
  };
  const BUILTIN_CAT_OPTIONS = [
    ['dining', '🍽️ 餐飲 (dining)'],
    ['transfer', '🚗 交通／接送 (transfer)'],
    ['flight', '✈️ 航班 (flight)'],
    ['attraction', '🎡 景點／樂園 (attraction)'],
    ['ski', '⛷️ 滑雪 (ski)'],
    ['family', '👨‍👩‍👦 家庭／拜訪 (family)'],
    ['stay', '🏨 住宿 (stay)'],
    ['medical', '🏥 醫療 (medical)'],
    ['civic', '🏛️ 公務／證件 (civic)'],
    ['option', '📌 其他／裝備 (option)']
  ];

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
        const list = loadJson(CUSTOM_EV_KEY, []);
        const newId = `custom-${Date.now()}`;
        list.unshift({
          id: newId,
          title,
          date: document.getElementById('v25EvDate').value || new Date().toISOString().slice(0, 10),
          time: document.getElementById('v25EvTime').value,
          type: chosenType,
          location: document.getElementById('v25EvLoc').value.trim(),
          note: document.getElementById('v25EvNote').value.trim()
        });
        saveJson(CUSTOM_EV_KEY, list);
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

      // Edit mode (all cards: custom + calendar/preset)
      const auth = await requirePin('修訂行程類別與地點');
      if (!auth.ok) return;
      const evId = modalState.evId;
      const newLoc = document.getElementById('v25EvLoc').value.trim();
      const typeChanged = chosenType !== normType(modalState.origType);
      const locChanged = newLoc !== String(modalState.origLoc || '').trim();

      if (modalState.isCustom) {
        const newTitle = document.getElementById('v25EvTitle').value.trim() || modalState.origTitle;
        const list = loadJson(CUSTOM_EV_KEY, []);
        const idx = list.findIndex((x) => x.id === evId);
        if (idx >= 0) {
          list[idx] = {
            ...list[idx],
            title: newTitle,
            date: document.getElementById('v25EvDate').value || list[idx].date,
            time: document.getElementById('v25EvTime').value,
            type: chosenType,
            location: newLoc,
            note: document.getElementById('v25EvNote').value.trim()
          };
          saveJson(CUSTOM_EV_KEY, list);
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
        const learned = loadJson(MEDIA_LEARN_KEY, {});
        if (evId) delete learned[`id:${evId}`];
        if (modalState.origTitle) delete learned[`title:${modalState.origTitle}`];
        saveJson(MEDIA_LEARN_KEY, learned);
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
    const bannerPayload = { id: evId, title, location: loc, type: catType, _explicitType: explicitType, _typeEdited: Boolean(explicitType || card.dataset.isCustom === '1') };
    const heroImg = card.dataset.hydratedImg || ((typeof window.resolveEventBanner === 'function')
      ? window.resolveEventBanner(bannerPayload, card.classList.contains('cal-type-personal') ? 'personal' : 'family')
      : './img/default-family.jpg');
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
    let infoNote = '';

    if (catType === 'flight' || /長榮|eva|br\d+/i.test(combined)) {
      const isFromTpe = /tpe\s*→|台北\s*→|桃園\s*→/i.test(combined);
      infoNote = isFromTpe
        ? '✈️ 桃園 T2 · 3F 出境大廳：\n★ 星空聯盟金卡（太太）：19–20 號皇璽桂冠／星盟金卡專屬（同行家人可併同優先報到）\n★ 長榮銀卡：18 號專屬 ｜ 一般經濟艙：16–17 自助託運／21–24 號櫃台'
        : '✈️ 成田 T1 南翼 · 4F 出境大廳 I 區（Zone I，起飛前 2.5h 開櫃、40m 關櫃）：\n★ 星空聯盟金卡（太太）：Zone I Star Alliance Gold 優先通道\n★ 長榮銀卡／一般經濟艙：Zone I 經濟艙櫃台與自助報到機';
      primaryBtns.push(`<button type="button" class="btn booking action-pass-bigcard-btn" data-title="${title}" data-date="${card.dataset.date || ''}" data-time="${badgeTime}" data-loc="${loc}" data-note="${noteText}" data-url="https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx">🎫 票證大字卡</button>`);
      primaryBtns.push(`<a class="btn booking" href="https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx" target="_blank" rel="noopener">✈️ 登機證／報到</a>`);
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
      primaryBtns.push(`<button type="button" class="btn booking action-pass-bigcard-btn" data-title="${title}" data-date="${card.dataset.date || ''}" data-time="${badgeTime}" data-loc="${loc}" data-note="${noteText}">🎫 住宿憑證大字卡</button>`);
      if (loc) primaryBtns.push(`<a class="btn map-nav" href="${mapUrl(loc)}" target="_blank" rel="noopener">📍 飯店地圖</a>`);
      primaryBtns.push(`<button type="button" class="btn booking" data-big-card-title="${title}" data-big-card-loc="${loc || title}">🚕 司機大字卡</button>`);
    } else if (catType === 'transfer') {
      primaryBtns.push(`<button type="button" class="btn booking action-pass-bigcard-btn" data-title="${title}" data-date="${card.dataset.date || ''}" data-time="${badgeTime}" data-loc="${loc}" data-note="${noteText}">🎫 車票大字卡</button>`);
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

    insp.innerHTML = `
      <div class="insp-photo">
        <img src="${heroImg}" alt="${title}" loading="lazy" decoding="async" onerror="this.src='./img/default-family.jpg'" />
        <div class="insp-tl-row">
          ${badgeTime ? `<span class="insp-badge tnum">${badgeTime}</span>` : ''}
          ${!readOnly ? `<button type="button" class="edit-time-pill inspector-edit-btn" data-edit-id="${escHtml(evId)}">✏️ 修訂／換類別</button>` : ''}
        </div>
        <button type="button" class="swap-img-pill inspector-rotate-btn" data-rotate-id="${evId}">🔄 換圖</button>
      </div>
      <div class="insp-body-clean">
        <div class="insp-title-row" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:1.12rem;font-weight:900;margin-bottom:4px">${iconSvg}<span>${title}</span>${catLabel ? `<span class="mpill blue" style="font-size:11px">🏷️ ${escHtml(catLabel)}</span>` : ''}</div>
        ${loc ? `<div class="insp-loc-row" style="font-size:0.86rem;font-weight:600;margin-bottom:8px">📍 ${loc}</div>` : ''}
        ${infoNote ? `<div class="insp-info-note">${infoNote}</div>` : ''}
        ${noteText ? `<div style="margin-bottom:10px">${copyCode ? `<button type="button" class="code-copy-pill v18-copy-code" data-copy-code="${copyCode}">📋 ${noteText}</button>` : `<div class="insp-info-note">${noteText}</div>`}</div>` : ''}
        ${primaryBtns.length ? `<div class="btn-row" style="margin-bottom:8px">${primaryBtns.join('')}</div>` : ''}
        ${secBtns.length ? `<div class="btn-row" style="margin-bottom:12px">${secBtns.join('')}</div>` : ''}
        <div style="margin-bottom:10px">
          <div style="font-size:0.82rem;font-weight:800;color:#1f1b18;margin-bottom:4px">🎒 必帶 / 準備物品</div>
          <div style="display:flex;gap:6px;margin-bottom:6px">
            <input id="v25GearInput" type="text" placeholder="手動新增必帶物品（如：行動電源、雨傘）" style="flex:1;padding:6px 12px;border-radius:9999px;border:1px solid rgba(14,76,122,0.22);background:#fff;color:#0f172a" />
            <button type="button" id="v25AddGearBtn" class="btn primary">＋ 新增</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:4px">
            ${gearList.map((g, i) => `<span class="mpill blue">${g} <button type="button" data-del-gear="${i}" style="border:none;background:none;cursor:pointer;color:#dc2626;font-weight:800">✕</button></span>`).join('')}
          </div>
        </div>
        <div>
          <div style="font-size:0.82rem;font-weight:800;color:#1f1b18;margin-bottom:4px">📝 家庭筆記</div>
          <textarea id="v25NoteInput" rows="3" placeholder="輸入臨時備忘、已取票、集合點或餐廳筆記..." style="width:100%;padding:8px 10px;border-radius:12px;border:1px solid rgba(14,76,122,0.22);background:#fff;color:#0f172a;margin-bottom:6px">${notes[evId] || ''}</textarea>
          <button type="button" id="v25SaveNoteBtn" class="btn booking">💾 儲存筆記</button>
        </div>
      </div>`;

    insp.querySelector('[data-rotate-id]')?.addEventListener('click', () => {
      if (typeof window.rotateEventMedia === 'function') window.rotateEventMedia(evId);
      syncDeskInspector(card);
    });
    insp.querySelector('[data-edit-id]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof window.__openEditEventModal === 'function') window.__openEditEventModal(evId);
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

  function injectAddBtn() {
    ensureModal();
    const insp = document.getElementById('v25DeskInspector');
    if (insp && !insp.innerHTML.trim()) {
      const first = document.querySelector('.puzzle-card');
      if (first && typeof window.__syncDeskInspector === 'function') {
        first.classList.add('is-active');
        window.__syncDeskInspector(first);
      }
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

/* v28.8: Shared 9-Category SVG Icons & Enhanced 3-Tier Banner Resolution */
window.getCategoryIconSvg = function getCategoryIconSvg(item = {}) {
  const t = `${item.type || ''} ${item.category || ''} ${item.title || ''}`.toLowerCase();
  let color = '#64748b';
  let path = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h6"/>';
  if (/flight|eva|br\d+|航班|飛機|機票/.test(t)) {
    color = '#026aa2';
    path = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>';
  } else if (/transfer|transport|bus|willer|shinkansen|van|交通|接送|巴士|客運|新幹線|高鐵/.test(t)) {
    color = '#0d9488';
    path = '<rect x="4" y="5" width="16" height="11" rx="3"/><path d="M7 16v2M17 16v2M4 11h16M7.5 13.5h.01M16.5 13.5h.01"/>';
  } else if (/stay|hotel|mimaru|住宿|飯店|民宿/.test(t)) {
    color = '#15803d';
    path = '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>';
  } else if (/dining|food|ramen|sushi|餐|食|拉麵|燒肉|壽司/.test(t)) {
    color = '#ea580c';
    path = '<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c2 0 3 2 3 5s-1 5-3 5"/>';
  } else if (/ski|madarao|滑雪|斑尾/.test(t)) {
    color = '#4338ca';
    path = '<path d="M3 19l6-10 4 6 3-4 5 8H3z"/>';
  } else if (/medical|clinic|dentist|醫療|診所|牙醫/.test(t)) {
    color = '#e11d48';
    path = '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M12 8v8M8 12h8"/>';
  } else if (/civic|戶政|公證|銀行|公務|證件/.test(t)) {
    color = '#7c3aed';
    path = '<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>';
  } else if (/family|visit|家庭|拜訪|聚會/.test(t)) {
    color = '#ca8a04';
    path = '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.2"/><path d="M16 14.5c2.5.4 4.5 2.4 4.5 5.5"/>';
  }
  return `<svg class="ico-svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
};

/* v32.8: Removed redundant v28.11 monkey-patch (superseded cleanly by v29.0/v29.4) */

/* v29.0: Enforce 3-Tier Keyword/Category Priority BEFORE stale imageUrl */
(() => {
  window.resolveEventBanner = function resolveEventBanner(item = {}, calType = 'family') {
    const text = `${item.title || ''} ${item.category || ''} ${item.location || ''} ${item.type || ''}`.toLowerCase();
    if (/裝備|檢查|打包|行李|gear|packing|option/.test(text)) return './img/pass-madarao.jpg';
    if (/flight|eva|br\d+|長榮|航班|飛機|機票/.test(text)) return './img/banner-eva.jpg';
    if (/shinkansen|新幹線/.test(text)) return './img/banner-shinkansen.jpg';
    if (/willer|bus|巴士|客運/.test(text)) return './img/pass-willer.jpg';
    if (/van|接送|包車|機場接送|transfer/.test(text)) return './img/banner-van.jpg';
    if (/ski|madarao|滑雪|斑尾|雪具/.test(text)) return './img/pass-madarao.jpg';
    if (/hotel|mimaru|stay|住宿|飯店|民宿|check-in/.test(text)) return './img/pass-mimaru.jpg';
    if (/medical|clinic|dentist|醫療|診所|牙醫/.test(text)) return /牙|dentist/.test(text) ? './img/scene-dentist.png' : './img/scene-clinic.jpg';
    if (/food|dining|ramen|sushi|餐|食|拉麵|燒肉|壽司|晚餐|午餐/.test(text)) return /台灣|新竹|台北|竹北/.test(text) ? './img/scene-dining-tw.jpg' : './img/scene-dining-jp.jpg';
    if (item.imageUrl || item.bannerUrl) return item.imageUrl || item.bannerUrl;
    return calType === 'personal' ? './img/default-visit.jpg' : './img/default-family.jpg';
  };
})();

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
    if (!navigator.onLine || navigator.connection?.saveData) return;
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
  const MEDIA_LEARN_KEY = 'life_media_learning_v1';
  const LOCAL_GALLERY = [
    './img/pass-madarao.jpg',
    './img/bg-ski.jpg',
    './img/banner-eva.jpg',
    './img/banner-shinkansen.jpg',
    './img/pass-willer.jpg',
    './img/banner-van.jpg',
    './img/pass-mimaru.jpg',
    './img/scene-dining-jp.jpg',
    './img/scene-dining-tw.jpg',
    './img/scene-clinic.jpg',
    './img/default-family.jpg',
    './img/default-visit.jpg'
  ];

  function loadMediaLearning() {
    try { return JSON.parse(localStorage.getItem(MEDIA_LEARN_KEY) || '{}'); } catch (_) { return {}; }
  }
  function saveMediaLearning(map) {
    try { localStorage.setItem(MEDIA_LEARN_KEY, JSON.stringify(map)); } catch (_) {}
  }

  // Strip L3-* pack IDs so pack names like "L3-202701-madarao-ski" never pollute icon/media matching
  function cleanSemanticText(item = {}) {
    const cleanCat = String(item.category || '').replace(/^L\d-[^\s]+/i, '');
    return `${item.title || ''} ${item.location || ''} ${item.type || ''} ${cleanCat}`.toLowerCase();
  }

  window.getCategoryIconSvg = function getCategoryIconSvg(item = {}) {
    const exp = String(item._explicitType || '').toLowerCase();
    const t = exp ? exp : cleanSemanticText(item);
    let color = '#64748b';
    let path = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h6"/>';
    if (exp === 'transfer' || exp === 'transport' || (!exp && /接機|送機|接送|包車|專車|transfer|transport|\bbus\b|willer|shinkansen|hakutaka|はくたか|n'ex|narita\s*express|van|交通|巴士|客運|新幹線|高鐵/.test(t))) {
      color = '#0d9488';
      path = '<rect x="4" y="5" width="16" height="11" rx="3"/><path d="M7 16v2M17 16v2M4 11h16M7.5 13.5h.01M16.5 13.5h.01"/>';
    } else if (exp === 'flight' || (!exp && /flight|eva|\bbr\s?\d+|長榮|航班|飛機|機票/.test(t))) {
      color = '#026aa2';
      path = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>';
    } else if (exp === 'dining' || exp === 'food' || (!exp && /dining|food|ramen|sushi|餐廳|晚餐|午餐|早餐|下午茶|拉麵|燒肉|壽司|すき焼き|しゃぶ|火鍋|dinner|lunch|breakfast|cafe/.test(t))) {
      color = '#ea580c';
      path = '<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c2 0 3 2 3 5s-1 5-3 5"/>';
    } else if (exp === 'stay' || exp === 'hotel' || (!exp && /stay|hotel|mimaru|住宿|飯店|民宿|check-in/.test(t))) {
      color = '#15803d';
      path = '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>';
    } else if (exp === 'attraction' || (!exp && /harry\s*potter|哈利波特|studio\s*tour|影城|樂園|disney|迪士尼|usj|環球影城|teamlab|晴空塔|skytree|東京鐵塔|tokyo\s*tower|水族館|動物園|博物館|美術館|展望台|觀光|景點|theme\s*park/.test(t))) {
      color = '#9333ea';
      path = '<circle cx="12" cy="11" r="7"/><circle cx="12" cy="11" r="2"/><path d="M7 20l5-9 5 9M5 20h14"/>';
    } else if (exp === 'option' || (!exp && /裝備|檢查|打包|行李|gear|packing|option/.test(t))) {
      color = '#64748b';
      path = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h6"/>';
    } else if (exp === 'ski' || (!exp && /ski|madarao|滑雪|斑尾|雪具/.test(t))) {
      color = '#4338ca';
      path = '<path d="M3 19l6-10 4 6 3-4 5 8H3z"/>';
    } else if (exp === 'medical' || (!exp && /medical|clinic|dentist|醫療|診所|牙醫/.test(t))) {
      color = '#e11d48';
      path = '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M12 8v8M8 12h8"/>';
    } else if (exp === 'civic' || (!exp && /civic|戶政|公證|銀行|公務|證件/.test(t))) {
      color = '#7c3aed';
      path = '<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>';
    } else if (exp === 'family' || (!exp && /family|visit|家庭|拜訪|聚會/.test(t))) {
      color = '#ca8a04';
      path = '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.2"/><path d="M16 14.5c2.5.4 4.5 2.4 4.5 5.5"/>';
    } else if (exp) {
      color = '#0284c7';
      path = '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>';
    }
    return `<svg class="ico-svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  };

  window.resolveEventBanner = function resolveEventBanner(item = {}, calType = 'family') {
    const learned = loadMediaLearning();
    const idKey = item.id || item.evId || '';
    const titleKey = (item.title || '').trim();
    const locKey = (item.location || '').trim();
    // Tier 0: User manually chosen / learned preference
    if (idKey && learned[`id:${idKey}`]) return learned[`id:${idKey}`];
    if (titleKey && learned[`title:${titleKey}`]) return learned[`title:${titleKey}`];
    if (locKey && learned[`loc:${locKey}`]) return learned[`loc:${locKey}`];

    const t = cleanSemanticText(item);
    // Explicit category override takes priority after Tier 0 so switching category visibly updates card photo
    if (item._typeEdited && item._explicitType) {
      const et = String(item._explicitType).toLowerCase();
      if (et === 'flight') return './img/banner-eva.jpg';
      if (et === 'transfer' || et === 'transport') {
        if (/shinkansen|新幹線|hakutaka|はくたか|nozomi|hayabusa|kagayaki/.test(t)) return './img/banner-shinkansen.jpg';
        if (/n'ex|成田特快|narita\s*express/.test(t)) return './img/scene-nex.jpg';
        if (/高鐵|thsr/.test(t)) return './img/scene-thsr.jpg';
        if (/willer|bus|巴士|客運/.test(t)) return './img/pass-willer.jpg';
        return './img/banner-van.jpg';
      }
      if (et === 'dining' || et === 'food') return /台灣|新竹|台北|竹北|高雄/.test(t) ? './img/scene-dining-tw.jpg' : './img/scene-dining-jp.jpg';
      if (et === 'stay' || et === 'hotel') return './img/pass-mimaru.jpg';
      if (et === 'attraction') return './img/default-visit.jpg';
      if (et === 'ski') return './img/pass-madarao.jpg';
      if (et === 'medical') return /牙醫|dentist/.test(t) ? './img/scene-dentist.png' : './img/scene-clinic.jpg';
      if (et === 'civic') return './img/default-business.jpg';
      if (et === 'family') return './img/default-family.jpg';
      if (et === 'option') return './img/default-visit.jpg';
    }
    // Tier 1: Specific Venue / Institution (Transfer/Shinkansen & Dining checked BEFORE flight & resort!)
    if (/接機|送機|接送|包車|專車|機場接送|\bvan\b/.test(t)) return './img/banner-van.jpg';
    if (/shinkansen|新幹線|hakutaka|はくたか|nozomi|hayabusa|kagayaki/.test(t)) return './img/banner-shinkansen.jpg';
    if (/n'ex|成田特快|narita\s*express/.test(t)) return './img/scene-nex.jpg';
    if (/高鐵|thsr/.test(t)) return './img/scene-thsr.jpg';
    if (/willer|\bbus\b|巴士|客運/.test(t)) return './img/pass-willer.jpg';
    if (/餐廳|晚餐|午餐|早餐|下午茶|拉麵|燒肉|壽司|すき焼き|北斗|hokuto|しゃぶ通|牛老大|翠園|鵝肉亭|德昌羊肉|dining|food|dinner|lunch|breakfast/.test(t)) {
      return /台灣|新竹|台北|竹北|高雄/.test(t) ? './img/scene-dining-tw.jpg' : './img/scene-dining-jp.jpg';
    }
    if (/flight|eva|\bbr\s?\d+|長榮|航班|飛機|機票/.test(t)) return './img/banner-eva.jpg';
    if (/飯店|民宿|住宿|check-in|mimaru|hotel|stay/.test(t)) return './img/pass-mimaru.jpg';
    if (/牙醫|dentist/.test(t)) return './img/scene-dentist.png';
    if (/診所|醫院|醫療|clinic|medical/.test(t)) return './img/scene-clinic.jpg';

    // Tier 2: Activity Core Meaning
    if (/裝備|檢查|打包|行李|雪具|gear|packing|ski|madarao|滑雪|斑尾/.test(t)) return './img/pass-madarao.jpg';

    // Tier 3: Generic Fallback (eligible for online Wikimedia color photo hydration)
    if (item.imageUrl || item.bannerUrl) return item.imageUrl || item.bannerUrl;
    return calType === 'personal' ? './img/default-visit.jpg' : './img/default-family.jpg';
  };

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
    if (kw && navigator.onLine && !navigator.connection?.saveData) {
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
      tierTag.textContent = url.startsWith('http') ? '學習記憶 · 線上' : '學習記憶 · 本地';
      const learned = loadMediaLearning();
      if (evId) learned[`id:${evId}`] = url;
      if (title) learned[`title:${title}`] = url;
      if (loc) learned[`loc:${loc}`] = url;
      saveMediaLearning(learned);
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
      const learned = loadMediaLearning();
      if (evId) delete learned[`id:${evId}`];
      if (title) delete learned[`title:${title}`];
      if (loc) delete learned[`loc:${loc}`];
      saveMediaLearning(learned);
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

/* ===== v30.0: Cross-Device Parity — Mobile Smart Actions Sync & Auto-Inspector Refresh ===== */
(() => {
  // Sync mobile inline .p-det smart buttons when expanding a card on < 860px
  document.addEventListener('click', (e) => {
    if (window.innerWidth >= 860) return;
    const card = e.target.closest('.puzzle-card.p-node');
    if (!card || e.target.closest('button, a, input, textarea, select')) return;
    setTimeout(() => {
      if (!card.classList.contains('is-open')) return;
      const detInner = card.querySelector('.p-det-inner');
      if (!detInner || detInner.dataset.smartSynced === '1') return;
      detInner.dataset.smartSynced = '1';
      const title = card.querySelector('.trip-title')?.textContent?.trim() || '';
      const loc = card.dataset.loc || '';
      const noteText = card.dataset.note || '';
      const catType = card.dataset.type || '';
      const combined = `${title} ${loc} ${noteText}`;
      const mapUrl = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
      const extra = [];
      if (catType === 'flight' || /長榮|eva|br\d+/i.test(combined)) {
        const isFromTpe = /tpe\s*→|台北\s*→|桃園\s*→/i.test(combined);
        extra.push(`<div class="insp-info-note" style="white-space:pre-line">${isFromTpe ? '✈️ 桃園 T2 3F：★ 星盟金卡（太太）19–20 號優先｜銀卡 18 號｜一般 16–17 自助／21–24 號' : '✈️ 成田 T1 南翼 4F I 區（Zone I）：★ 星盟金卡（太太）優先通道｜銀卡／一般經濟艙 I 區'}</div>`);
        extra.push(`<div class="btn-row" style="margin-bottom:6px">
          <a class="btn booking" href="https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx" target="_blank" rel="noopener">✈️ 登機證／報到</a>
          <a class="btn-sec-pill" href="${isFromTpe ? 'https://www.taoyuan-airport.com/map_t2' : 'https://www.narita-airport.jp/en/map'}" target="_blank" rel="noopener">🗺️ 機場平面圖</a>
        </div>`);
      } else if (catType === 'stay') {
        extra.push(`<div class="btn-row" style="margin-bottom:6px">
          <button type="button" class="btn booking" data-big-card-title="${title}" data-big-card-loc="${loc || title}">🚕 司機大字卡</button>
        </div>`);
      }
      if (extra.length) {
        const box = document.createElement('div');
        box.innerHTML = extra.join('');
        detInner.prepend(box);
      }
    }, 30);
  });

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
