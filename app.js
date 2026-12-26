import {
  loadSettings,
  saveSettings,
  loadDashboardCache,
  saveDashboardCache,
  enqueuePendingOp
} from './db.js';
import { probeNas } from './sync.js';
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
  renderTripTab,
  renderExploreTab,
  renderSystemTab,
  renderPlaceholderSlotTab,
  setupMediaMemoryManager
} from './ui-modules.js';
import { renderCouponsTab, renderToolkitTab, openFullscreenModal } from './core/feature-tabs.js';

const el = {
  brandLogo: document.getElementById('brandLogo'),
  userPill: document.getElementById('user-pill'),
  statusBadge: document.getElementById('status-badge'),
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

function setStatusBadge(state) {
  el.statusBadge.className = 'status-badge';
  if (state === 'fresh') {
    el.statusBadge.classList.add('status-fresh');
    el.statusBadge.textContent = 'Fresh';
  } else if (state === 'syncing') {
    el.statusBadge.classList.add('status-syncing');
    el.statusBadge.textContent = 'Syncing';
  } else {
    el.statusBadge.classList.add('status-offline');
    el.statusBadge.textContent = 'Offline · Cached';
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
        <div style="font-size:12.5px;font-weight:800">🔗 唯讀分享連結</div>
        <div class="muted" style="font-size:11.5px">唯讀連結會自動隱藏私人行程與所有修訂／設定功能，方便分享給同行親友檢視。</div>
        <button type="button" id="copyReadOnlyUrlBtn" class="sr-btn active">📋 複製唯讀分享連結</button>
      </div>

      <div class="settings-group" style="padding:10px 12px;background:rgba(14,165,233,0.07);border-radius:16px;border:1px solid rgba(14,165,233,0.2)">
        <div style="font-size:12px;font-weight:800;margin-bottom:4px">🧩 模組與區塊即時開關</div>
        <div class="muted" style="font-size:11.5px">勾選或取消時，背景畫面與底部導覽列會<strong>立即同步變化</strong>；點 <strong>i</strong> 可看說明。</div>
      </div>

      ${treeHtml}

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

async function runBackgroundSync(force = false) {
  if (!force && localStorage.getItem('life_nas_auto_sync') !== '1') {
    setStatusBadge('offline');
    return;
  }
  setStatusBadge('syncing');
  const result = await probeNas(currentSettings.nasUrl, currentSettings.user);
  if (result.familyRules) currentCache.familyRules = result.familyRules;
  if (result.profile) currentCache.profile = result.profile;
  if (result.packsIndex) currentCache.packsIndex = result.packsIndex;
  currentCache.latestSync = {
    status: result.online ? 'fresh' : 'offline',
    checkedAt: result.checkedAt,
    pingOk: result.pingOk,
    latest: result.latest
  };
  await saveDashboardCache(currentCache);
  setStatusBadge(result.online ? 'fresh' : 'offline');
  renderActiveTab();
}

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

    const modeItem = e.target.closest('.mode-menu-item');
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
      const auth = await requirePin('修訂行程地點');
      if (!auth.ok) return;
      const id = editBtn.dataset.id;
      const newLoc = window.prompt('修訂地點（將自動重算多地圖連結）：');
      if (newLoc) {
        const target = (currentCache.rollingTrips || []).find((t) => t.id === id);
        if (target) target.location = newLoc.trim();
        await saveDashboardCache(currentCache);
        renderActiveTab();
      }
      return;
    }

    const trashBtn = e.target.closest('.action-trash-btn');
    if (trashBtn) {
      const auth = await requirePin('移除行程卡片');
      if (!auth.ok) return;
      const id = trashBtn.dataset.id;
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

  el.manualSyncBtn.addEventListener('click', runBackgroundSync);
  el.settingsDrawerBtn.addEventListener('click', openSettingsDrawer);
  window.addEventListener('lte-rerender-tab', () => renderActiveTab());
  el.shareFab.addEventListener('click', () => {
    const text = `Life Travel Engine (${currentSettings.user}) - ${activeTab}`;
    if (navigator.share) navigator.share({ title: 'Life Travel Engine', text }).catch(() => {});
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
    bindGlobalEvents();
    renderActiveTab();
    runBackgroundSync();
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

/* v10: Sync settingsBackdrop with settingsDrawer */
(() => {
  const drawer = document.getElementById('settingsDrawer');
  const backdrop = document.getElementById('settingsBackdrop');
  const btn = document.getElementById('settings-drawer-btn');
  if (!drawer || !backdrop) return;
  btn?.addEventListener('click', () => {
    setTimeout(() => backdrop.classList.toggle('hidden', drawer.classList.contains('hidden')), 0);
  });
  backdrop.addEventListener('click', () => {
    drawer.classList.add('hidden');
    backdrop.classList.add('hidden');
  });
})();

/* v15: Bind #v14DraftPanel events cleanly without reload or duplicate DOM */
import('./pack-engine.js').then(({ addDraftEvent, clearDraftQueue, setSyncPillV9 }) => {
  document.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('.v18-copy-code');
    if (copyBtn) {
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
      return;
    }
    const clearBtn = e.target.closest('#v17ClearDraftBtn');
    if (clearBtn) {
      e.preventDefault();
      e.stopPropagation();
      clearDraftQueue();
      setSyncPillV9('offline', '離線快取');
      const log = document.getElementById('mergeSimLog');
      if (log) log.textContent = '已清空本機測試草稿';
      if (typeof window.__refreshUnifiedTimeline === 'function') window.__refreshUnifiedTimeline();
      return;
    }
    const addBtn = e.target.closest('#v14AddDraftBtn');
    if (addBtn) {
      e.preventDefault();
      e.stopPropagation();
      const title = document.getElementById('draftTitleInput')?.value;
      const type = document.getElementById('draftTypeInput')?.value;
      const code = document.getElementById('draftCodeInput')?.value;
      addDraftEvent({ title, type, code, visibility: 'shared' });
      setSyncPillV9('offline', '待合併草稿');
      if (typeof window.__refreshUnifiedTimeline === 'function') window.__refreshUnifiedTimeline();
      return;
    }
    const simRem = e.target.closest('#v14SimRemoteBtn');
    const simLoc = e.target.closest('#v14SimLocalBtn');
    if (simRem || simLoc) {
      e.preventDefault();
      e.stopPropagation();
      const remoteNewer = Boolean(simRem);
      setSyncPillV9('syncing', '背景增量合併…');
      const localTs = '2026-12-25T10:55:00+08:00';
      const remoteTs = remoteNewer ? '2026-12-25T11:00:00+08:00' : '2026-12-25T10:30:00+08:00';
      const log = document.getElementById('mergeSimLog');
      if (log) log.textContent = `local=${localTs.slice(11, 19)} vs remote=${remoteTs.slice(11, 19)} → ${remoteNewer ? '遠端勝出' : '本機草稿勝出'}`;
      setTimeout(() => setSyncPillV9('ok', '已同步'), 250);
    }
  });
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

/* v25: Desktop Inspector, + Add Event Modal, Packing Gear, and Family Notes */
(() => {
  const NOTES_KEY = 'life_notes_v25';
  const GEAR_KEY = 'life_gear_v25';
  const CUSTOM_EV_KEY = 'life_custom_events_v25';

  const loadJson = (k, fb = {}) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || fb; } catch (_) { return fb; } };
  const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

  function ensureModal() {
    if (document.getElementById('v25AddModalBackdrop')) return;
    const wrap = document.createElement('div');
    wrap.id = 'v25AddModalBackdrop';
    wrap.className = 'v25-modal-backdrop hidden';
    wrap.innerHTML = `
      <div class="v25-modal" role="dialog" aria-label="新增行程事件">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="font-size:1rem">＋ 新增行程事件</strong>
          <button type="button" id="v25CloseModal" class="icon-btn">✕</button>
        </div>
        <input id="v25EvTitle" type="text" placeholder="事件名稱（例：機場報到 / 晚餐）" />
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem">
          <input id="v25EvDate" type="date" value="2026-12-25" />
          <input id="v25EvTime" type="time" value="09:00" />
        </div>
        <div class="wheel-picker-wrap" aria-label="3D 雙滾輪時間選擇器">
          <div id="v28WheelHour" class="wheel-col"></div>
          <div id="v28WheelMin" class="wheel-col"></div>
        </div>
        <select id="v25EvType">
          <option value="flight">✈️ 航班 (flight)</option>
          <option value="transport">🚆 交通 (transport)</option>
          <option value="hotel">🏨 住宿 (hotel)</option>
          <option value="food">🍜 餐飲 (food)</option>
          <option value="ski">🎿 滑雪 (ski)</option>
          <option value="family">💛 家庭 (family)</option>
          <option value="medical">🏥 醫療 (medical)</option>
        </select>
        <input id="v25EvLoc" type="text" placeholder="地點（用於 Google / Apple 地圖）" />
        <textarea id="v25EvNote" rows="2" placeholder="備註"></textarea>
        <button type="button" id="v25SaveEvBtn" class="btn-add-event-pill" style="padding:0.6rem">💾 儲存至時間軸</button>
      </div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.classList.add('hidden'); });
    document.getElementById('v25CloseModal').addEventListener('click', () => wrap.classList.add('hidden'));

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
        const [hh, mm] = hhmm.split(':');
        isSyncingWheel = true;
        hCol.scrollTop = (parseInt(hh, 10) || 0) * 32;
        const mIdx = Math.max(0, ['00', '15', '30', '45'].indexOf(mm));
        mCol.scrollTop = mIdx * 32;
        setTimeout(() => { isSyncingWheel = false; syncWheelToInput(); }, 220);
      };
      window.__scrollWheelTo(timeInput.value);
    }
    document.getElementById('v25SaveEvBtn').addEventListener('click', () => {
      const title = document.getElementById('v25EvTitle').value.trim();
      if (!title) return;
      const list = loadJson(CUSTOM_EV_KEY, []);
      list.unshift({
        id: `custom-${Date.now()}`,
        title,
        date: document.getElementById('v25EvDate').value,
        time: document.getElementById('v25EvTime').value,
        type: document.getElementById('v25EvType').value,
        location: document.getElementById('v25EvLoc').value.trim(),
        note: document.getElementById('v25EvNote').value.trim()
      });
      saveJson(CUSTOM_EV_KEY, list);
      wrap.classList.add('hidden');
      renderCustomEvents();
    });
  }

  function renderCustomEvents() {
    const stack = document.querySelector('.puzzle-stack');
    if (!stack) return;
    stack.querySelectorAll('.v25-custom-card').forEach((n) => n.remove());
    const list = loadJson(CUSTOM_EV_KEY, []);
    list.forEach((ev) => {
      const card = document.createElement('article');
      card.className = `puzzle-card p-node v25-custom-card ev-${ev.type}`;
      card.dataset.type = ev.type;
      card.dataset.evId = ev.id;
      card.dataset.loc = ev.location || ev.title;
      card.innerHTML = `
        <div class="trip-card-top">
          <div class="trip-title">${ev.title}</div>
          <div class="trip-time">${ev.date || ''} ${ev.time || ''}</div>
        </div>
        <div class="trip-meta"><span class="tag">${ev.type}</span>${ev.location ? `<span class="tag">📍 ${ev.location}</span>` : ''}</div>
        ${ev.note ? `<div class="trip-note">${ev.note}</div>` : ''}`;
      stack.prepend(card);
    });
  }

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
    const itemUrl = card.dataset.url || '';
    const itemTel = card.dataset.tel || '';
    const heroImg = card.dataset.hydratedImg || ((typeof window.resolveEventBanner === 'function')
      ? window.resolveEventBanner({ id: evId, title, location: loc, type: catType }, card.classList.contains('cal-type-personal') ? 'personal' : 'family')
      : './img/default-family.jpg');
    const iconSvg = (typeof window.getCategoryIconSvg === 'function')
      ? window.getCategoryIconSvg({ title, type: catType })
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
        </div>
        <button type="button" class="swap-img-pill inspector-rotate-btn" data-rotate-id="${evId}">🔄 換圖</button>
      </div>
      <div class="insp-body-clean">
        <div style="display:flex;align-items:center;gap:8px;font-size:1.1rem;font-weight:900;color:#1e235c;margin-bottom:4px">${iconSvg}<span>${title}</span></div>
        ${loc ? `<div style="font-size:0.84rem;color:#3d3630;margin-bottom:6px">📍 ${loc}</div>` : ''}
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
    const bar = document.querySelector('.cal-range-bar');
    if (bar && !document.getElementById('v25AddEventBtn')) {
      const btn = document.createElement('button');
      btn.id = 'v25AddEventBtn';
      btn.type = 'button';
      btn.className = 'btn-add-event-pill';
      btn.textContent = '＋ 新增事件';
      btn.addEventListener('click', () => document.getElementById('v25AddModalBackdrop').classList.remove('hidden'));
      bar.prepend(btn);
    }
    const first = document.querySelector('.puzzle-card');
    if (first && typeof window.__syncDeskInspector === 'function') {
      first.classList.add('is-active');
      window.__syncDeskInspector(first);
    }
    renderCustomEvents();
  }

  setTimeout(injectAddBtn, 350);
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

/* v28.11: Gear/Packing priority BEFORE stale imageUrl */
(() => {
  const orig = window.resolveEventBanner;
  window.resolveEventBanner = function (item = {}, calType = 'family') {
    const text = `${item.title || ''} ${item.category || ''} ${item.location || ''} ${item.type || ''}`.toLowerCase();
    if (/裝備|檢查|打包|行李|gear|packing/.test(text)) return './img/pass-madarao.jpg';
    return orig ? orig(item, calType) : './img/default-family.jpg';
  };
})();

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

  // 3. Multi-Currency Live Bidirectional Converter (TWD / JPY / USD / SGD + Addable)
  const FX_RATES_TO_TWD = {
    TWD: { flag: '🇹🇼', rate: 1 },
    JPY: { flag: '🇯🇵', rate: 0.215 },
    USD: { flag: '🇺🇸', rate: 32.5 },
    SGD: { flag: '🇸🇬', rate: 24.1 },
    EUR: { flag: '🇪🇺', rate: 34.8 },
    KRW: { flag: '🇰🇷', rate: 0.0235 },
    MYR: { flag: '🇲🇾', rate: 7.25 },
    HKD: { flag: '🇭🇰', rate: 4.18 },
    AUD: { flag: '🇦🇺', rate: 20.6 },
    GBP: { flag: '🇬🇧', rate: 41.2 }
  };
  const FX_STORE_KEY = 'life_fx_currencies_v1';
  const FX_BASE_KEY = 'life_fx_base_twd_v1';
  let fxList = ['TWD', 'JPY', 'USD', 'SGD'];
  try {
    const saved = JSON.parse(localStorage.getItem(FX_STORE_KEY) || 'null');
    if (Array.isArray(saved) && saved.length) fxList = saved;
  } catch (_) {}
  function getSavedBaseTwd() {
    const n = parseFloat(localStorage.getItem(FX_BASE_KEY) || '1000');
    return Number.isFinite(n) && n >= 0 ? n : 1000;
  }

  function initMultiFx() {
    const host = document.getElementById('fxMultiList');
    if (!host || host.dataset.bound === '1') return;
    host.dataset.bound = '1';

    function renderRows(baseTwd = getSavedBaseTwd()) {
      host.innerHTML = fxList.map((code) => {
        const info = FX_RATES_TO_TWD[code] || { flag: '💱', rate: 1 };
        const val = baseTwd / info.rate;
        const formatted = code === 'JPY' || code === 'KRW' || code === 'TWD' ? Math.round(val) : Number(val.toFixed(2));
        const canDel = !['TWD', 'JPY', 'USD', 'SGD'].includes(code);
        return `
          <div class="fx-multi-row" data-fx-code="${code}">
            <span class="fx-code">${info.flag} ${code}</span>
            <input class="fx-val-input" type="text" inputmode="decimal" autocomplete="off" data-fx-input="${code}" value="${formatted}" aria-label="${code} 金額" />
            ${canDel ? `<button type="button" class="fx-del-btn" data-fx-del="${code}" title="移除">✕</button>` : '<span></span>'}
          </div>`;
      }).join('');
    }

    ['mousedown', 'pointerdown', 'click'].forEach((evt) => {
      host.addEventListener(evt, (e) => {
        if (e.target.closest('input, select, button')) e.stopPropagation();
      });
    });

    host.addEventListener('focusin', (e) => {
      const inp = e.target.closest('[data-fx-input]');
      if (!inp) return;
      inp.dataset.prevVal = inp.value;
      inp.value = '';
    });

    host.addEventListener('focusout', (e) => {
      const inp = e.target.closest('[data-fx-input]');
      if (!inp) return;
      if (!inp.value.trim() && inp.dataset.prevVal !== undefined) {
        inp.value = inp.dataset.prevVal;
      }
    });

    host.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-fx-input]');
      if (!inp) return;
      const code = inp.dataset.fxInput;
      const cleaned = inp.value.replace(/[^0-9.]/g, '');
      const raw = parseFloat(cleaned);
      if (!Number.isFinite(raw)) return;
      const info = FX_RATES_TO_TWD[code] || { rate: 1 };
      const twd = raw * info.rate;
      try { localStorage.setItem(FX_BASE_KEY, String(twd)); } catch (_) {}
      host.querySelectorAll('[data-fx-input]').forEach((other) => {
        if (other === inp) return;
        const oCode = other.dataset.fxInput;
        const oInfo = FX_RATES_TO_TWD[oCode] || { rate: 1 };
        const v = twd / oInfo.rate;
        other.value = oCode === 'JPY' || oCode === 'KRW' || oCode === 'TWD' ? Math.round(v) : Number(v.toFixed(2));
      });
    });

    host.addEventListener('click', (e) => {
      const del = e.target.closest('[data-fx-del]');
      if (!del) return;
      fxList = fxList.filter((c) => c !== del.dataset.fxDel);
      localStorage.setItem(FX_STORE_KEY, JSON.stringify(fxList));
      renderRows(getSavedBaseTwd());
    });

    const addBtn = document.getElementById('fxAddCurrencyBtn');
    const addSel = document.getElementById('fxAddCurrencySel');
    if (addBtn && addSel && addBtn.dataset.bound !== '1') {
      addBtn.dataset.bound = '1';
      addBtn.addEventListener('click', () => {
        const code = addSel.value;
        if (code && !fxList.includes(code)) {
          fxList.push(code);
          localStorage.setItem(FX_STORE_KEY, JSON.stringify(fxList));
          renderRows(getSavedBaseTwd());
        }
      });
    }
    renderRows(getSavedBaseTwd());
  }

  // 4. Online Wikimedia Commons Auto-Media for Generic-Fallback Cards (e.g. 週末山林露營)
  const wikiCache = new Map();
  const ZH_TO_EN = [
    [/露營|營地|帳篷/, 'modern campsite tent pine forest landscape'],
    [/山林|登山|步道|健行/, 'green mountain forest trail scenic'],
    [/溫泉|泡湯/, 'japanese onsen hot spring'],
    [/海邊|沙灘|海灘/, 'tropical beach ocean coast'],
    [/咖啡|下午茶/, 'coffee cafe afternoon tea'],
    [/公園|野餐/, 'green nature park picnic']
  ];
  async function fetchWikiThumb(query) {
    if (wikiCache.has(query)) return wikiCache.get(query);
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=${encodeURIComponent(query)}&prop=imageinfo&iiprop=url&iiurlwidth=640&format=json&origin=*`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      const thumb = pages.find((p) => {
        const t = p.title || '';
        const u = p.imageinfo?.[0]?.thumburl || '';
        return u && !/\.svg$|\.tif$|\b18\d\d\b|\b19[0-7]\d\b|vintage|historic|b&w|black.?and.?white|army|military|soldiers|war/i.test(t);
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

  // Observe DOM updates from tab switches to initialize FX & auto-media cleanly
  const dailyObs = new MutationObserver(() => {
    initMultiFx();
    hydrateFallbackCardMedia();
  });
  dailyObs.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => { initMultiFx(); hydrateFallbackCardMedia(); }, 450);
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
    const t = cleanSemanticText(item);
    let color = '#64748b';
    let path = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h6"/>';
    if (/flight|eva|br\d+|長榮|航班|飛機|機票/.test(t)) {
      color = '#026aa2';
      path = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>';
    } else if (/transfer|transport|bus|willer|shinkansen|van|交通|接送|巴士|客運|新幹線|高鐵/.test(t)) {
      color = '#0d9488';
      path = '<rect x="4" y="5" width="16" height="11" rx="3"/><path d="M7 16v2M17 16v2M4 11h16M7.5 13.5h.01M16.5 13.5h.01"/>';
    } else if (/dining|food|ramen|sushi|餐廳|晚餐|午餐|下午茶|拉麵|燒肉|壽司/.test(t)) {
      color = '#ea580c';
      path = '<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c2 0 3 2 3 5s-1 5-3 5"/>';
    } else if (/stay|hotel|mimaru|住宿|飯店|民宿|check-in/.test(t)) {
      color = '#15803d';
      path = '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>';
    } else if (/裝備|檢查|打包|行李|gear|packing|option/.test(t)) {
      color = '#64748b';
      path = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h6"/>';
    } else if (/ski|madarao|滑雪|斑尾|雪具/.test(t)) {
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
    // Tier 1: Specific Venue / Institution (Dining & Hotel checked BEFORE generic resort name!)
    if (/flight|eva|br\d+|長榮|航班|飛機|機票/.test(t)) return './img/banner-eva.jpg';
    if (/shinkansen|新幹線/.test(t)) return './img/banner-shinkansen.jpg';
    if (/willer|bus|巴士|客運/.test(t)) return './img/pass-willer.jpg';
    if (/van|接送|包車|機場接送/.test(t)) return './img/banner-van.jpg';
    if (/餐廳|晚餐|午餐|下午茶|拉麵|燒肉|壽司|dining|food/.test(t)) {
      return /台灣|新竹|台北|竹北/.test(t) ? './img/scene-dining-tw.jpg' : './img/scene-dining-jp.jpg';
    }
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
      const fallback = window.resolveEventBanner({ id: evId, title, location: loc, type: activeCard?.dataset.type || '' }, activeCard?.classList.contains('cal-type-personal') ? 'personal' : 'family');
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

/* ===== v29.6: Interactive Weather Table (Add / Reorder / 3-Day Table / Click-Through to Official Site) ===== */
(() => {
  const WX_KEY = 'life_wx_places_v1';
  const WX_PRESETS = {
    local: { id: 'local', name: '📍 現地', summary: '定位取得中…', url: 'https://www.windy.com/', days: [['今日', '—', '點此定位'], ['明日', '—', '—'], ['後日', '—', '—']] },
    taipei: { id: 'taipei', name: '台北', summary: '16–21°C 多雲', url: 'https://www.cwa.gov.tw/V8/C/W/County/County.html?CID=63', days: [['今日', '16–21°C', '多雲'], ['明日', '17–22°C', '晴時多雲'], ['後日', '15–20°C', '短暫雨']] },
    madarao: { id: 'madarao', name: '斑尾高原', summary: '-4–1°C 降雪', url: 'https://www.snow-forecast.com/resorts/Madarao/6day/mid', days: [['今日', '-4–1°C', '降雪'], ['明日', '-6–-1°C', '大雪'], ['後日', '-5–0°C', '多雲時雪']] },
    zhubei: { id: 'zhubei', name: '新竹竹北', summary: '14–19°C 多雲', url: 'https://www.cwa.gov.tw/V8/C/W/Town/Town.html?TID=1000401', days: [['今日', '14–19°C', '多雲'], ['明日', '15–20°C', '晴'], ['後日', '14–18°C', '有雨']] },
    tokyo: { id: 'tokyo', name: '東京', summary: '3–11°C 晴', url: 'https://tenki.jp/forecast/3/16/4410/13101/', days: [['今日', '3–11°C', '晴'], ['明日', '4–12°C', '晴時多雲'], ['後日', '2–10°C', '多雲']] },
    singapore: { id: 'singapore', name: '新加坡', summary: '26–32°C 雷陣雨', url: 'https://www.weather.gov.sg/weather-forecast-4dayoutlook/', days: [['今日', '26–32°C', '午後雨'], ['明日', '26–31°C', '多雲'], ['後日', '25–32°C', '晴']] },
    kl: { id: 'kl', name: '吉隆坡', summary: '25–33°C 午後雷雨', url: 'https://www.met.gov.my/', days: [['今日', '25–33°C', '雷陣雨'], ['明日', '24–32°C', '多雲'], ['後日', '25–33°C', '晴']] },
    osaka: { id: 'osaka', name: '大阪', summary: '4–11°C 多雲', url: 'https://tenki.jp/forecast/6/30/6200/27100/', days: [['今日', '4–11°C', '多雲'], ['明日', '5–12°C', '晴'], ['後日', '4–10°C', '小雨']] }
  };

  let wxIds = ['local', 'taipei', 'madarao'];
  let wxOpen = false;
  try {
    const saved = JSON.parse(localStorage.getItem(WX_KEY) || 'null');
    if (Array.isArray(saved) && saved.length) {
      wxIds = saved.includes('local') ? ['local', ...saved.filter((x) => x !== 'local')] : ['local', ...saved];
    }
  } catch (_) {}

  const wmoDesc = (code) => {
    if (code === 0) return '晴朗';
    if (code <= 3) return '多雲';
    if (code <= 48) return '霧';
    if (code <= 67) return '有雨';
    if (code <= 77) return '降雪';
    if (code <= 82) return '陣雨';
    return '雷陣雨';
  };
  let localFetched = false;
  function fetchLocalWeather() {
    if (localFetched || !navigator.geolocation) return;
    localFetched = true;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const { latitude: lat, longitude: lon } = pos.coords;
        WX_PRESETS.local.url = `https://www.windy.com/${lat.toFixed(3)}/${lon.toFixed(3)}`;
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto&forecast_days=3`);
        const d = await r.json();
        if (d?.daily?.temperature_2m_min?.length >= 3) {
          const labels = ['今日', '明日', '後日'];
          WX_PRESETS.local.days = [0, 1, 2].map((i) => [
            labels[i],
            `${Math.round(d.daily.temperature_2m_min[i])}–${Math.round(d.daily.temperature_2m_max[i])}°C`,
            wmoDesc(d.daily.weathercode[i])
          ]);
          WX_PRESETS.local.summary = `${WX_PRESETS.local.days[0][1]} ${WX_PRESETS.local.days[0][2]}`;
          renderWxHost();
        }
      } catch {
        WX_PRESETS.local.summary = '離線或無法連線';
        renderWxHost();
      }
    }, () => {
      WX_PRESETS.local.summary = '未授權定位';
      renderWxHost();
    }, { timeout: 6000 });
  }
  fetchLocalWeather();

  function saveWx() {
    try { localStorage.setItem(WX_KEY, JSON.stringify(wxIds)); } catch (_) {}
  }

  function renderWxHost() {
    const host = document.getElementById('wxInteractiveHost');
    if (!host) return;
    const places = wxIds.map((id) => WX_PRESETS[id]).filter(Boolean);
    const titleStr = places.map((p) => p.name).join(' / ') || '天氣預報';
    const subStr = places.map((p) => `${p.name} ${p.summary}`).join(' ｜ ');

    host.innerHTML = `
      <div class="wx-hd-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;cursor:pointer" data-wx-toggle="1">
        <div>
          <div style="font-weight:800;font-size:14px">🌤️ ${titleStr} · 天氣預報 <span style="font-size:11.5px;opacity:.75">${wxOpen ? '▲ 收合表格' : '▼ 展開 3 日預報表'}</span></div>
          <div class="muted" style="font-size:12px;margin-top:2px">${subStr}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap" onclick="event.stopPropagation()">
          ${places.map((p) => `<a class="btn snow" href="${p.url}" target="_blank" rel="noopener noreferrer">${p.name} ↗</a>`).join('')}
        </div>
      </div>
      ${wxOpen ? `
        <div class="wx-drawer-body" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)" onclick="event.stopPropagation()">
          <table class="wx-table">
            <thead><tr><th>地點</th><th>今日</th><th>明日</th><th>後日</th><th>排序</th></tr></thead>
            <tbody>
              ${places.map((p, idx) => `
                <tr>
                  <td><a class="wx-cell-link" href="${p.url}" target="_blank" rel="noopener noreferrer"><strong>${p.name} ↗</strong></a></td>
                  ${p.days.map((d) => `<td><a class="wx-cell-link" href="${p.url}" target="_blank" rel="noopener noreferrer">${d[1]}<br><small>${d[2]}</small></a></td>`).join('')}
                  <td style="white-space:nowrap">
                    <button type="button" class="wx-ord-btn" data-wx-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                    <button type="button" class="wx-ord-btn" data-wx-dn="${idx}" ${idx === places.length - 1 ? 'disabled' : ''}>↓</button>
                    ${places.length > 1 ? `<button type="button" class="wx-ord-btn" data-wx-del="${p.id}">✕</button>` : ''}
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
          <div style="display:flex;gap:6px;margin-top:8px;align-items:center">
            <select id="wxAddSel" class="fx-val-input" style="text-align:left;max-width:180px">
              ${Object.values(WX_PRESETS).map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}
            </select>
            <button type="button" id="wxAddBtn" class="btn primary">＋ 新增地點</button>
          </div>
        </div>` : ''}
    `;

    host.querySelector('[data-wx-toggle]')?.addEventListener('click', () => {
      wxOpen = !wxOpen;
      renderWxHost();
    });
    host.querySelectorAll('[data-wx-up]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.wxUp);
      if (i > 0) { [wxIds[i - 1], wxIds[i]] = [wxIds[i], wxIds[i - 1]]; saveWx(); renderWxHost(); }
    }));
    host.querySelectorAll('[data-wx-dn]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.wxDn);
      if (i < wxIds.length - 1) { [wxIds[i + 1], wxIds[i]] = [wxIds[i], wxIds[i + 1]]; saveWx(); renderWxHost(); }
    }));
    host.querySelectorAll('[data-wx-del]').forEach((b) => b.addEventListener('click', () => {
      wxIds = wxIds.filter((x) => x !== b.dataset.wxDel);
      saveWx();
      renderWxHost();
    }));
    host.querySelector('#wxAddBtn')?.addEventListener('click', () => {
      const id = host.querySelector('#wxAddSel')?.value;
      if (id && !wxIds.includes(id)) {
        wxIds.push(id);
        saveWx();
        renderWxHost();
      }
    });
  }

  const wxObs = new MutationObserver(() => {
    const h = document.getElementById('wxInteractiveHost');
    if (h && !h.innerHTML.trim()) renderWxHost();
  });
  wxObs.observe(document.body, { childList: true, subtree: true });
  setTimeout(renderWxHost, 300);
})();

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
      if (cat) pushSug(cat, cat);
    });
    cards.forEach((c) => {
      const loc = (c.dataset.loc || '').split(/[→/｜]/)[0].trim();
      if (loc && loc.length <= 10) pushSug(`📍 ${loc}`, loc);
    });

    const curKw = (document.getElementById('tab-search-input')?.value || '').trim().toLowerCase();
    host.innerHTML = [
      `<button type="button" class="chip ${!curKw ? 'active' : ''}" data-qf="">全部 (${cards.length})</button>`,
      ...suggestions.slice(0, 8).map((s) => `<button type="button" class="chip ${curKw === s.query.toLowerCase() ? 'active' : ''}" data-qf="${s.query}">${s.label}</button>`)
    ].join('');

    host.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qf]');
      if (!btn) return;
      e.stopPropagation();
      const q = btn.dataset.qf || '';
      const inp = document.getElementById('tab-search-input');
      if (inp) inp.value = q;
      applyDailySearchFilter(q);
    });
  }

  const qfObs = new MutationObserver(renderQuickFilterChips);
  qfObs.observe(document.body, { childList: true, subtree: true });
  setTimeout(renderQuickFilterChips, 350);
})();

/* ===== v29.8: Viewport-Independent Layout Manager (Desktop vs Mobile Block Order & Hide/Restore) ===== */
(() => {
  function getLayoutKey() {
    return window.innerWidth >= 860 ? 'life_layout_desktop_v1' : 'life_layout_mobile_v1';
  }
  function loadLayoutPrefs() {
    try { return JSON.parse(localStorage.getItem(getLayoutKey()) || '{"order":{},"hidden":[]}'); }
    catch (_) { return { order: {}, hidden: [] }; }
  }
  function saveLayoutPrefs(prefs) {
    try { localStorage.setItem(getLayoutKey(), JSON.stringify(prefs)); } catch (_) {}
  }

  function applyLayoutPrefs() {
    const prefs = loadLayoutPrefs();
    const hiddenSet = new Set(Array.isArray(prefs.hidden) ? prefs.hidden : []);
    const blocks = Array.from(document.querySelectorAll('[data-block-id]'));
    if (!blocks.length) return;

    // Group blocks by parent container for independent per-column ordering
    const byParent = new Map();
    blocks.forEach((b) => {
      const p = b.parentElement;
      if (!byParent.has(p)) byParent.set(p, []);
      byParent.get(p).push(b);
    });

    byParent.forEach((list, parent) => {
      const colKey = parent.dataset.layoutCol || parent.id || 'root';
      const savedOrder = prefs.order?.[colKey];
      if (Array.isArray(savedOrder) && savedOrder.length) {
        const sorted = [...list].sort((a, b) => {
          const ia = savedOrder.indexOf(a.dataset.blockId);
          const ib = savedOrder.indexOf(b.dataset.blockId);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });
        sorted.forEach((el) => parent.appendChild(el));
      }
    });

    const hiddenItems = [];
    blocks.forEach((b) => {
      const id = b.dataset.blockId;
      const label = b.dataset.blockLabel || id;
      const isHidden = hiddenSet.has(id);
      b.style.display = isHidden ? 'none' : '';
      if (isHidden) hiddenItems.push({ id, label });

      if (!b.querySelector(':scope > .block-ctrl-bar')) {
        const bar = document.createElement('div');
        bar.className = 'block-ctrl-bar';
        bar.innerHTML = `
          <button type="button" class="block-ctrl-btn" data-blk-act="up" title="上移">↑</button>
          <button type="button" class="block-ctrl-btn" data-blk-act="dn" title="下移">↓</button>
          <button type="button" class="block-ctrl-btn" data-blk-act="hide" title="隱藏此區塊">👁️ 隱藏</button>`;
        bar.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-blk-act]');
          if (!btn) return;
          e.preventDefault();
          e.stopPropagation();
          const act = btn.dataset.blkAct;
          const curPrefs = loadLayoutPrefs();
          const parent = b.parentElement;
          const colKey = parent.dataset.layoutCol || parent.id || 'root';
          const siblings = Array.from(parent.querySelectorAll(':scope > [data-block-id]'));
          const ids = siblings.map((s) => s.dataset.blockId);
          const idx = ids.indexOf(id);

          if (act === 'up' && idx > 0) {
            [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
            curPrefs.order = curPrefs.order || {};
            curPrefs.order[colKey] = ids;
            saveLayoutPrefs(curPrefs);
            applyLayoutPrefs();
          } else if (act === 'dn' && idx >= 0 && idx < ids.length - 1) {
            [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
            curPrefs.order = curPrefs.order || {};
            curPrefs.order[colKey] = ids;
            saveLayoutPrefs(curPrefs);
            applyLayoutPrefs();
          } else if (act === 'hide') {
            curPrefs.hidden = Array.from(new Set([...(curPrefs.hidden || []), id]));
            saveLayoutPrefs(curPrefs);
            applyLayoutPrefs();
          }
        });
        b.appendChild(bar);
      }
    });

    const restoreBar = document.getElementById('hiddenBlocksBar');
    if (restoreBar) {
      restoreBar.classList.toggle('has-hidden', hiddenItems.length > 0);
      restoreBar.innerHTML = hiddenItems.length
        ? `<span style="font-size:12px;font-weight:800;align-self:center">已隱藏區塊：</span>` +
          hiddenItems.map((it) => `<button type="button" class="chip" data-restore-blk="${it.id}">＋ 顯示 ${it.label}</button>`).join('')
        : '';
    }
  }

  document.addEventListener('click', (e) => {
    const toggle = e.target.closest('#layoutEditToggleBtn');
    if (toggle) {
      e.stopPropagation();
      const on = document.body.classList.toggle('layout-edit-mode');
      toggle.classList.toggle('active', on);
      toggle.textContent = on ? '✓ 完成版面調整' : '✎ 調整版面';
      applyLayoutPrefs();
      return;
    }
    const rest = e.target.closest('[data-restore-blk]');
    if (rest) {
      e.stopPropagation();
      const id = rest.dataset.restoreBlk;
      const prefs = loadLayoutPrefs();
      prefs.hidden = (prefs.hidden || []).filter((x) => x !== id);
      saveLayoutPrefs(prefs);
      applyLayoutPrefs();
    }
  });

  let lastIsDesk = window.innerWidth >= 860;
  window.addEventListener('resize', () => {
    const isDesk = window.innerWidth >= 860;
    if (isDesk !== lastIsDesk) {
      lastIsDesk = isDesk;
      applyLayoutPrefs();
    }
  });

  const layoutObs = new MutationObserver(() => {
    const first = document.querySelector('[data-block-id]');
    if (first && !first.querySelector(':scope > .block-ctrl-bar')) {
      applyLayoutPrefs();
    }
  });
  layoutObs.observe(document.body, { childList: true, subtree: true });
  setTimeout(applyLayoutPrefs, 380);
})();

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
