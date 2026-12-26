/**
 * core/layout-editor.js
 * 桌機與手機獨立版面順序與隱藏區塊管理（life_layout_desktop_v1 / life_layout_mobile_v1）
 */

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

export function applyLayoutPrefs() {
  const prefs = loadLayoutPrefs();
  const hiddenSet = new Set(Array.isArray(prefs.hidden) ? prefs.hidden : []);
  const blocks = Array.from(document.querySelectorAll('[data-block-id]'));
  if (!blocks.length) return;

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

let layoutBound = false;
export function initLayoutEditor() {
  if (layoutBound) return;
  layoutBound = true;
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
}
