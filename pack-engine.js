export const APP_VERSION = 'v23.1';
export const APP_BUILD_DATE = '12/25';
const VALID_TYPES = new Set(['transit', 'stay', 'dining', 'ticket', 'task']);
const VALID_VIS = new Set(['private', 'shared']);
const PACK_ID_RE = /^(daily|L3-\d{6}-[a-z0-9-]+)$/;
const MICRO_LIST = [
  { id: 'transit', label: '🚆 交通 (transit)' },
  { id: 'stay', label: '🏨 住宿 (stay)' },
  { id: 'dining', label: '🍽️ 餐飲 (dining)' },
  { id: 'task', label: '✅ 任務清單 (task)' }
];

export function validateL3Event(ev) {
  if (!ev || typeof ev !== 'object') return false;
  const req = ['id', 'packId', 'type', 'title', 'startAt', 'endAt', 'code', 'visibility', 'updatedAt', 'updatedBy'];
  for (const k of req) {
    if (typeof ev[k] !== 'string' || (k !== 'code' && !ev[k].trim())) return false;
  }
  return PACK_ID_RE.test(ev.packId) && VALID_TYPES.has(ev.type) && VALID_VIS.has(ev.visibility);
}

export function getDayRange() {
  const v = Number(localStorage.getItem('life_day_range') || 30);
  return v === 14 ? 14 : 30;
}

export function setDayRange(days) {
  localStorage.setItem('life_day_range', days === 14 ? '14' : '30');
}

export function getMicroModules() {
  try {
    const raw = localStorage.getItem('life_micro_modules');
    if (raw) return { transit: true, stay: true, dining: true, task: true, ...JSON.parse(raw) };
  } catch (_) {}
  return { transit: true, stay: true, dining: true, task: true };
}

export function setMicroModule(type, enabled) {
  const cur = getMicroModules();
  cur[type] = Boolean(enabled);
  localStorage.setItem('life_micro_modules', JSON.stringify(cur));
}

export async function loadPackRegistry() {
  try {
    const res = await fetch('./packs/index.json');
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('life_pack_registry_cache', JSON.stringify(data));
      return data;
    }
  } catch (_) {}
  const cached = localStorage.getItem('life_pack_registry_cache');
  return cached ? JSON.parse(cached) : { version: 'v8', packs: [] };
}

export function getEnabledPackIds(registry) {
  const raw = localStorage.getItem('life_enabled_packs');
  if (raw) {
    try { return JSON.parse(raw); } catch (_) {}
  }
  return (registry.packs || []).filter((p) => p.defaultEnabled).map((p) => p.packId);
}

export function setPackEnabled(packId, enabled, registry) {
  const cur = new Set(getEnabledPackIds(registry));
  if (enabled) cur.add(packId);
  else cur.delete(packId);
  localStorage.setItem('life_enabled_packs', JSON.stringify([...cur]));
}

const packMemoryCache = new Map();

export function getDraftQueue() {
  try {
    const raw = localStorage.getItem('life_draft_queue');
    return raw ? JSON.parse(raw) : [];
  } catch (_) { return []; }
}

export function clearDraftQueue() {
  localStorage.removeItem('life_draft_queue');
}

export function addDraftEvent({ title, type, code, startAt, visibility }) {
  const now = new Date().toISOString();
  const ev = {
    id: `draft-${Date.now()}`,
    packId: 'daily',
    type: VALID_TYPES.has(type) ? type : 'task',
    title: (title || '未命名草稿').trim(),
    startAt: startAt || '2026-12-31T10:00:00+08:00',
    endAt: startAt || '2026-12-31T11:00:00+08:00',
    code: (code || 'DRAFT').trim(),
    visibility: VALID_VIS.has(visibility) ? visibility : 'private',
    updatedAt: now,
    updatedBy: 'wayne-local',
    isDraft: true
  };
  const q = getDraftQueue();
  q.push(ev);
  localStorage.setItem('life_draft_queue', JSON.stringify(q));
  return ev;
}

export function setSyncPillV9(mode, text) {
  const el = document.getElementById('syncPill');
  if (!el) return;
  el.className = 'sync-pill ' + mode;
  el.textContent = text;
}

export async function loadAndMergeTimeline() {
  const registry = await loadPackRegistry();
  const enabledIds = new Set(getEnabledPackIds(registry));

  for (const key of packMemoryCache.keys()) {
    if (!enabledIds.has(key)) packMemoryCache.delete(key);
  }

  let daily = [];
  try {
    const r = await fetch('./data/seed/daily-30d.json', { cache: 'no-store' });
    if (r.ok) daily = await r.json();
  } catch (_) {}

  let cachedDaily = [];
  try {
    const raw = localStorage.getItem('life_daily_cache');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) cachedDaily = parsed;
    }
  } catch (_) {}

  const dailyMap = new Map();
  for (const ev of cachedDaily) {
    const key = ev && (ev.eventId || ev.id);
    if (key) dailyMap.set(key, ev);
  }
  for (const ev of (Array.isArray(daily) ? daily : [])) {
    const key = ev && (ev.eventId || ev.id);
    if (key) dailyMap.set(key, ev);
  }
  const mergedDaily = [...dailyMap.values()];
  try {
    if (mergedDaily.length > 0) localStorage.setItem('life_daily_cache', JSON.stringify(mergedDaily));
  } catch (_) {}

  const packEvents = [];
  for (const p of registry.packs || []) {
    if (!enabledIds.has(p.packId)) continue;
    let list = packMemoryCache.get(p.packId);
    if (!list) {
      try {
        const r = await fetch(p.file);
        if (r.ok) {
          list = await r.json();
          packMemoryCache.set(p.packId, list);
        }
      } catch (_) { list = []; }
    }
    if (Array.isArray(list)) packEvents.push(...list);
  }

  const merged = [...mergedDaily, ...packEvents, ...getDraftQueue()]
    .filter(validateL3Event)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  return { registry, enabledIds, events: merged, dayRange: getDayRange(), micro: getMicroModules() };
}

export function renderTimelineV8(mountEl, state) {
  if (!mountEl) return;
  mountEl.querySelectorAll('img').forEach((img) => { img.removeAttribute('src'); img.src = ''; });
  const role = document.documentElement.getAttribute('data-role') || 'decider';
  const micro = state.micro || getMicroModules();
  const baseDate = new Date('2026-12-25T00:00:00+08:00').getTime();
  const maxMs = baseDate + state.dayRange * 86400000;

  const visibleEvents = state.events.filter((ev) => {
    if (role === 'companion' && ev.visibility === 'private') return false;
    if (micro[ev.type] === false) return false;
    const t = new Date(ev.startAt).getTime();
    return Number.isNaN(t) ? true : t <= maxMs;
  });

  mountEl.innerHTML = `
    <div id="v8TimelineList" style="display:grid;gap:10px;padding:8px 0">
      ${visibleEvents.length === 0 ? '<div style="padding:16px;text-align:center;color:#64748b">目前篩選條件下無行程</div>' : visibleEvents.map((ev) => `
        <article class="trip-card ev-type-${ev.type}" data-ev-id="${ev.id}" data-visibility="${ev.visibility}" style="padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.94);color:#0f172a;border:1px solid rgba(15,23,42,.08)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span class="mono" style="font-size:12px;color:#334155">${ev.startAt.slice(5, 16).replace('T', ' ')}</span>
            ${ev.code ? `<span class="mono" style="font-size:11.5px;font-weight:700;padding:2px 7px;border-radius:6px;background:rgba(15,23,42,.08);color:#0f172a">${ev.code}</span>` : ''}
          </div>
          <div style="font-size:14.5px;font-weight:800;margin-top:4px;color:#0f172a">${ev.title}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px">
            <span class="mono" style="font-size:11px;color:#475569">${ev.packId} · <span style="padding:1px 5px;border-radius:4px;background:rgba(15,23,42,.06);color:#334155">${ev.visibility}</span>${ev.isDraft ? ' · <span style="color:#0369a1">草稿</span>' : ''}</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
            <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.location || ev.title)}" target="_blank" rel="noopener noreferrer" style="padding:4px 9px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0284c7;font-size:11.5px;text-decoration:none;font-weight:600">Google Maps</a>
            <a href="https://maps.apple.com/?q=${encodeURIComponent(ev.location || ev.title)}" target="_blank" rel="noopener noreferrer" style="padding:4px 9px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:11.5px;text-decoration:none;font-weight:600">Apple Maps</a>
            ${(ev.bookingRef || ev.code) ? `<button type="button" class="v18-copy-code" data-copy-code="${ev.bookingRef || ev.code}" style="padding:4px 9px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:11.5px;cursor:pointer;font-weight:600">📋 複製代碼</button>` : ''}
          </div>
        </article>
      `).join('')}
    </div>`;
}

export function renderSettingsDrawerV7(drawerEl, state, onChange) {
  if (!drawerEl) return;
  const { registry, enabledIds, dayRange, micro } = state;
  drawerEl.innerHTML = `
    <div class="settings-head" style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid rgba(15,23,42,.1)">
      <strong style="font-size:14px">⚙️ 階層式設定 v20</strong>
      <button type="button" id="closeSettingsV7" class="icon-btn" aria-label="關閉設定">✕</button>
    </div>
    <div style="padding:12px 14px;display:grid;gap:14px">
      <div>
        <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:6px">📅 行事曆</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="sr-btn ${dayRange === 7 ? 'active' : ''}" data-days="7">1 週 (7 天)</button>
          <button type="button" class="sr-btn ${dayRange === 14 ? 'active' : ''}" data-days="14">2 週 (14 天)</button>
          <button type="button" class="sr-btn ${dayRange === 30 ? 'active' : ''}" data-days="30">4 週 (30 天)</button>
        </div>
      </div>
      <div>
        <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:6px">🎒 旅遊行程</div>
        <div style="display:grid;gap:8px">
          ${(registry.packs || []).map((p) => `
            <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid rgba(15,23,42,.1);border-radius:10px;cursor:pointer">
              <div>
                <div style="font-size:13px;font-weight:700">${p.title}</div>
                <div class="mono" style="font-size:11px;color:#64748b">${p.packId} · ${p.dateRange}</div>
              </div>
              <input type="checkbox" data-pack-id="${p.packId}" ${enabledIds.has(p.packId) ? 'checked' : ''} />
            </label>
          `).join('')}
        </div>
      </div>
      <div>
        <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:6px">🧩 微模組開關</div>
        <div style="display:grid;gap:6px">
          ${MICRO_LIST.map((m) => `
            <label style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;border:1px solid rgba(15,23,42,.08);border-radius:8px;font-size:12.5px;cursor:pointer">
              <span>${m.label}</span>
              <input type="checkbox" data-micro-id="${m.id}" ${micro[m.id] !== false ? 'checked' : ''} />
            </label>
          `).join('')}
        </div>
      </div>
      <div>
        <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:6px">🎨 行事曆色彩圖例</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;font-size:11.5px;color:#475569">
          <span class="ev-type-transit" style="padding:2px 8px;border-radius:6px;background:#f8fafc">交通</span>
          <span class="ev-type-stay" style="padding:2px 8px;border-radius:6px;background:#f8fafc">住宿</span>
          <span class="ev-type-dining" style="padding:2px 8px;border-radius:6px;background:#f8fafc">餐飲</span>
          <span class="ev-type-task" style="padding:2px 8px;border-radius:6px;background:#f8fafc">任務</span>
        </div>
      </div>
      <div>
        <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:6px">📝 離線草稿佇列與合併模擬器（2027/01/09 預演）</div>
        <div style="display:grid;gap:6px;padding:8px 10px;border:1px solid rgba(15,23,42,.1);border-radius:10px;background:#f8fafc">
          <input id="draftTitleIn" type="text" placeholder="草稿標題（如：Kanda 雪具試穿）" style="padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px" />
          <div style="display:flex;gap:6px">
            <select id="draftTypeIn" style="flex:1;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px">
              <option value="task">task</option><option value="transit">transit</option><option value="stay">stay</option><option value="dining">dining</option>
            </select>
            <input id="draftCodeIn" type="text" placeholder="代碼 (如 CHK-02)" class="mono" style="flex:1;padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px" />
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" id="addDraftBtn" class="sr-btn active" style="flex:1">＋ 加入離線草稿</button>
            <button type="button" id="clearDraftsBtn" class="sr-btn" style="flex:1">🗑️ 清空草稿</button>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" id="simRemoteWinBtn" class="sr-btn" style="flex:1">模擬遠端較新</button>
            <button type="button" id="simLocalWinBtn" class="sr-btn" style="flex:1">模擬本機較新</button>
          </div>
          <div id="mergeSimLog" class="mono" style="font-size:11px;color:#475569;line-height:1.35"></div>
        </div>
      </div>
    </div>`;

  drawerEl.querySelector('#closeSettingsV7')?.addEventListener('click', () => {
    drawerEl.classList.add('hidden');
    document.getElementById('settingsBackdrop')?.classList.add('hidden');
  });
  drawerEl.querySelector('#addDraftBtn')?.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const title = drawerEl.querySelector('#draftTitleIn')?.value;
    const type = drawerEl.querySelector('#draftTypeIn')?.value;
    const code = drawerEl.querySelector('#draftCodeIn')?.value;
    addDraftEvent({ title, type, code, visibility: 'shared' });
    setSyncPillV9('offline', '待合併草稿');
    onChange();
  });
  drawerEl.querySelector('#clearDraftsBtn')?.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    clearDraftQueue();
    setSyncPillV9('ok', '已同步');
    onChange();
  });
  const runSim = (remoteNewer) => {
    setSyncPillV9('syncing', '背景增量合併…');
    const localTs = '2026-12-25T08:40:00+08:00';
    const remoteTs = remoteNewer ? '2026-12-25T08:45:00+08:00' : '2026-12-25T08:30:00+08:00';
    const winner = remoteTs > localTs ? '遠端勝出 (Remote Wins)' : '本機草稿勝出 (Draft Wins)';
    const log = drawerEl.querySelector('#mergeSimLog');
    if (log) log.textContent = `local=${localTs.slice(11, 19)} vs remote=${remoteTs.slice(11, 19)} → ${winner}`;
    setTimeout(() => setSyncPillV9('ok', '已同步'), 250);
  };
  drawerEl.querySelector('#simRemoteWinBtn')?.addEventListener('click', () => runSim(true));
  drawerEl.querySelector('#simLocalWinBtn')?.addEventListener('click', () => runSim(false));
  drawerEl.querySelectorAll('button[data-days]').forEach((btn) => {
    btn.addEventListener('click', () => { setDayRange(Number(btn.dataset.days)); onChange(); });
  });
  drawerEl.querySelectorAll('input[data-pack-id]').forEach((chk) => {
    chk.addEventListener('change', () => { setPackEnabled(chk.dataset.packId, chk.checked, registry); onChange(); });
  });
  drawerEl.querySelectorAll('input[data-micro-id]').forEach((chk) => {
    chk.addEventListener('change', () => { setMicroModule(chk.dataset.microId, chk.checked); onChange(); });
  });
}
