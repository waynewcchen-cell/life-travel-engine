/**
 * travel-kit-framework/core/ui-interactions.js
 * 零建置共用互動核心模組（Zero-Build ES Module）
 *
 * 提供：
 * 1. 點擊任意空白處收合展開卡片（Outside-Click Collapse）
 * 2. 全螢幕檢視器 240ms 縮小飛回來源標題動畫（translate3d + scale + opacity）
 * 3. event.stopPropagation() 按鈕防誤觸輔助
 * 4. 圖片載入失敗自動退回 CSS 品牌漸層防破圖
 */

const DEFAULT_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const DEFAULT_DURATION_MS = 240;

/**
 * 包裝事件處理器，自動呼叫 event.stopPropagation() 防止卡片內按鈕／連結誤觸發展開或收合。
 * @param {Function} [handler]
 * @returns {(event: Event) => void}
 */
export function stopPropagationHandler(handler) {
  return function guardedHandler(event) {
    if (event && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
    if (typeof handler === 'function') {
      handler.call(this, event);
    }
  };
}

/**
 * 為容器內指定選擇器的互動元素（按鈕、連結等）批次綁定防誤觸冒泡阻斷。
 * @param {ParentNode} [root=document]
 * @param {string} [selector='[data-stop-propagation], button, a']
 * @returns {() => void} 解除綁定的清理函式
 */
export function guardInteractiveElements(
  root = document,
  selector = '[data-stop-propagation], button, a'
) {
  if (!root || typeof root.addEventListener !== 'function') {
    return () => {};
  }
  const onClick = (event) => {
    const target = event.target instanceof Element ? event.target.closest(selector) : null;
    if (target && root.contains(target)) {
      event.stopPropagation();
    }
  };
  root.addEventListener('click', onClick, false);
  return () => root.removeEventListener('click', onClick, false);
}

/**
 * 點擊任意空白處自動收合已展開的卡片。
 * @param {Object} [options]
 * @param {string} [options.cardSelector='.card.is-expanded, .card.is-open, [data-card][aria-expanded="true"]']
 * @param {string} [options.expandedClass='is-expanded']
 * @param {string[]} [options.ignoreSelectors=['.fullscreen-viewer', '[data-ignore-outside-collapse]']]
 * @param {(card: Element, event: Event) => void} [options.onCollapse]
 * @returns {() => void} 解除監聽的清理函式
 */
export function initOutsideClickCollapse({
  cardSelector = '.card.is-expanded, .card.is-open, [data-card][aria-expanded="true"]',
  expandedClass,
  openClass,
  ignoreSelectors = ['.fullscreen-viewer', '[data-ignore-outside-collapse]', '.leaflet-container', '.leaflet-popup', '.lte-fullscreen-overlay', '#settingsDrawer', '.bnav'],
  onCollapse,
} = {}) {
  const cls = openClass || expandedClass || 'is-expanded';
  const handlePointerDown = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    if (target.closest('input, select, textarea, button, a, label') || ignoreSelectors.some((sel) => target.closest(sel))) {
      return;
    }

    const expandedCards = document.querySelectorAll(cardSelector);
    if (!expandedCards.length) return;

    expandedCards.forEach((card) => {
      if (card.contains(target)) return;
      if (!card.classList.contains(cls)) return;
      card.classList.remove(cls);
      if (typeof onCollapse === 'function') onCollapse(card, event);
    });
  };
  document.addEventListener('pointerdown', handlePointerDown, true);
  return () => document.removeEventListener('pointerdown', handlePointerDown, true);
}

/**
 * 檢查使用者是否偏好減少動態效果。
 * @returns {boolean}
 */
function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * 計算從來源標題／元素到全螢幕檢視器內容區的位移與縮放參數。
 * @param {Element} sourceEl
 * @param {Element} targetEl
 * @returns {{ dx: number, dy: number, sx: number, sy: number }}
 */
function computeFlyTransform(sourceEl, targetEl) {
  const srcRect = sourceEl.getBoundingClientRect();
  const dstRect = targetEl.getBoundingClientRect();

  const srcCx = srcRect.left + srcRect.width / 2;
  const srcCy = srcRect.top + srcRect.height / 2;
  const dstCx = dstRect.left + dstRect.width / 2;
  const dstCy = dstRect.top + dstRect.height / 2;

  const dx = srcCx - dstCx;
  const dy = srcCy - dstCy;
  const sx = dstRect.width > 0 ? Math.max(0.08, Math.min(1, srcRect.width / dstRect.width)) : 0.25;
  const sy = dstRect.height > 0 ? Math.max(0.08, Math.min(1, srcRect.height / dstRect.height)) : 0.25;

  return { dx, dy, sx, sy };
}

/**
 * 開啟全螢幕檢視器，並可選用從來源標題飛入的過渡動畫。
 * @param {Object} options
 * @param {HTMLElement} options.viewerEl 全螢幕遮罩容器
 * @param {HTMLElement} [options.panelEl] 實際執行 transform 動畫的內容面板（預設為 viewerEl 第一個子元素或 viewerEl 本身）
 * @param {HTMLElement|null} [options.sourceEl] 觸發開啟的來源標題元素
 * @param {number} [options.durationMs=240]
 * @returns {Promise<void>}
 */
export function openFullscreenViewer({
  viewerEl,
  panelEl,
  sourceEl = null,
  durationMs = DEFAULT_DURATION_MS,
} = {}) {
  if (!viewerEl) return Promise.resolve();
  const target = panelEl || viewerEl.firstElementChild || viewerEl;

  viewerEl.hidden = false;
  viewerEl.setAttribute('aria-hidden', 'false');
  viewerEl.classList.add('is-active');

  if (prefersReducedMotion() || !sourceEl || typeof sourceEl.getBoundingClientRect !== 'function') {
    target.style.transform = 'translate3d(0, 0, 0) scale(1)';
    target.style.opacity = '1';
    return Promise.resolve();
  }

  const { dx, dy, sx, sy } = computeFlyTransform(sourceEl, target);
  target.style.transition = 'none';
  target.style.transformOrigin = 'center center';
  target.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
  target.style.opacity = '0';

  // 強制 reflow 以確保初始位置生效
  void target.offsetWidth;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      target.removeEventListener('transitionend', onEnd);
      target.style.transition = '';
      resolve();
    };
    const onEnd = (e) => {
      if (e.target === target) finish();
    };

    target.addEventListener('transitionend', onEnd);
    target.style.transition = `transform ${durationMs}ms ${DEFAULT_EASING}, opacity ${durationMs}ms ease`;
    target.style.transform = 'translate3d(0, 0, 0) scale(1)';
    target.style.opacity = '1';

    setTimeout(finish, durationMs + 40);
  });
}

/**
 * 關閉全螢幕檢視器：240ms 縮小飛回來源標題動畫（translate3d + scale + opacity）。
 * @param {Object} options
 * @param {HTMLElement} options.viewerEl 全螢幕遮罩容器
 * @param {HTMLElement} [options.panelEl] 實際執行 transform 動畫的內容面板
 * @param {HTMLElement|null} [options.sourceEl] 來源標題元素（動畫目標點）
 * @param {number} [options.durationMs=240]
 * @returns {Promise<void>}
 */
export function closeFullscreenViewer({
  viewerEl,
  panelEl,
  sourceEl = null,
  durationMs = DEFAULT_DURATION_MS,
} = {}) {
  if (!viewerEl) return Promise.resolve();
  const target = panelEl || viewerEl.firstElementChild || viewerEl;

  const finalize = () => {
    viewerEl.classList.remove('is-active');
    viewerEl.setAttribute('aria-hidden', 'true');
    viewerEl.hidden = true;
    target.style.transition = '';
    target.style.transform = '';
    target.style.opacity = '';
  };

  if (prefersReducedMotion()) {
    finalize();
    return Promise.resolve();
  }

  let endTransform = 'translate3d(0, 12px, 0) scale(0.92)';
  if (sourceEl && typeof sourceEl.getBoundingClientRect === 'function' && sourceEl.isConnected) {
    const { dx, dy, sx, sy } = computeFlyTransform(sourceEl, target);
    endTransform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      target.removeEventListener('transitionend', onEnd);
      finalize();
      resolve();
    };
    const onEnd = (e) => {
      if (e.target === target) finish();
    };

    target.style.transformOrigin = 'center center';
    target.addEventListener('transitionend', onEnd);
    target.style.transition = `transform ${durationMs}ms ${DEFAULT_EASING}, opacity ${durationMs}ms ease`;
    target.style.transform = endTransform;
    target.style.opacity = '0';

    setTimeout(finish, durationMs + 40);
  });
}

/**
 * 將容器退回為 CSS 品牌漸層防破圖佔位樣式。
 * @param {HTMLElement} containerEl
 * @param {Object} [options]
 * @param {string} [options.gradient='linear-gradient(135deg, var(--brand-primary, #1e3a5f) 0%, var(--brand-accent, #3b82f6) 100%)']
 * @param {string} [options.icon='✦']
 * @param {string} [options.label='']
 */
export function applyBrandGradientFallback(
  containerEl,
  {
    gradient = 'linear-gradient(135deg, var(--brand-primary, #1e3a5f) 0%, var(--brand-accent, #3b82f6) 100%)',
    icon = '✦',
    label = '',
  } = {}
) {
  if (!containerEl) return;
  containerEl.classList.add('media-fallback-active');
  containerEl.style.background = gradient;

  if (!containerEl.querySelector('.media-fallback-badge')) {
    const badge = document.createElement('div');
    badge.className = 'media-fallback-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.style.cssText =
      'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:rgba(255,255,255,0.92);pointer-events:none;text-align:center;padding:12px;';

    const iconSpan = document.createElement('span');
    iconSpan.className = 'media-fallback-icon';
    iconSpan.style.fontSize = '1.5rem';
    iconSpan.textContent = icon;
    badge.appendChild(iconSpan);

    if (label) {
      const labelSpan = document.createElement('span');
      labelSpan.className = 'media-fallback-label';
      labelSpan.style.cssText = 'font-size:0.75rem;font-weight:600;letter-spacing:0.04em;opacity:0.9;';
      labelSpan.textContent = label;
      badge.appendChild(labelSpan);
    }

    if (getComputedStyle(containerEl).position === 'static') {
      containerEl.style.position = 'relative';
    }
    containerEl.appendChild(badge);
  }
}

/**
 * 監聽圖片載入失敗事件，自動隱藏破圖並於父容器套用 CSS 品牌漸層補位。
 * @param {HTMLImageElement} imgEl
 * @param {Object} [options]
 * @param {HTMLElement} [options.containerEl]
 * @param {string} [options.gradient]
 * @param {string} [options.icon]
 * @param {string} [options.label]
 * @param {(img: HTMLImageElement) => void} [options.onFallback]
 */
export function attachImageFallback(imgEl, options = {}) {
  if (!imgEl) return;
  const container = options.containerEl || imgEl.parentElement;

  const triggerFallback = () => {
    if (imgEl.dataset.fallbackApplied === '1') return;
    imgEl.dataset.fallbackApplied = '1';
    imgEl.style.display = 'none';
    imgEl.setAttribute('aria-hidden', 'true');
    if (container) {
      applyBrandGradientFallback(container, options);
    }
    if (typeof options.onFallback === 'function') {
      options.onFallback(imgEl);
    }
  };

  imgEl.addEventListener('error', triggerFallback, { once: true });

  if (imgEl.getAttribute('src') && imgEl.complete && imgEl.naturalWidth === 0) {
    triggerFallback();
  }
}
