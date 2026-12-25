/**
 * travel-kit-framework/core/sw-cache-template.js
 * 可插拔 Service Worker 動態圖片 LRU 快取範本
 *
 * 遵循 GEMINI.md 第 5.1 節規範：
 * - 建立獨立動態圖片快取區 `dynamic-media-cache`
 * - 限制最多保留 25 張圖片，超過上限時依 LRU（Least Recently Used）自動淘汰最舊紀錄（行動端安全邊際）
 * - 支援經典 Service Worker 的 importScripts('./core/sw-cache-template.js') 載入方式
 */

const DYNAMIC_MEDIA_CACHE = 'dynamic-media-cache';
const MAX_DYNAMIC_MEDIA_ENTRIES = 25;

/**
 * 判斷請求是否屬於圖片／動態媒體資源。
 * @param {Request} request
 * @returns {boolean}
 */
function isMediaRequest(request) {
  if (!request || request.method !== 'GET') return false;
  if (request.destination === 'image') return true;
  try {
    const url = new URL(request.url);
    return /\.(?:webp|png|jpe?g|gif|svg|avif)(?:\?.*)?$/i.test(url.pathname) || url.pathname.includes('/img/');
  } catch {
    return false;
  }
}

/**
 * 依插入順序裁剪快取，維持不超過 maxEntries 張圖片（刪除最舊紀錄）。
 * @param {string} [cacheName=DYNAMIC_MEDIA_CACHE]
 * @param {number} [maxEntries=MAX_DYNAMIC_MEDIA_ENTRIES]
 * @returns {Promise<void>}
 */
async function trimDynamicMediaCache(
  cacheName = DYNAMIC_MEDIA_CACHE,
  maxEntries = MAX_DYNAMIC_MEDIA_ENTRIES
) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  const overflow = keys.length - maxEntries;
  if (overflow <= 0) return;

  const deletions = [];
  for (let i = 0; i < overflow; i += 1) {
    deletions.push(cache.delete(keys[i]));
  }
  await Promise.all(deletions);
}

/**
 * 將已命中或新抓取的圖片寫入快取尾端（代表最近使用），並執行 LRU 上限裁剪。
 * @param {Cache} cache
 * @param {Request} request
 * @param {Response} response
 * @param {string} cacheName
 * @param {number} maxEntries
 */
async function putWithLru(cache, request, response, cacheName, maxEntries) {
  if (!response || (!response.ok && response.type !== 'opaque')) return;
  // 先刪除再寫入，讓 Cache API 的 keys() 順序反映最新存取時間（LRU）
  await cache.delete(request);
  await cache.put(request, response.clone());
  await trimDynamicMediaCache(cacheName, maxEntries);
}

/**
 * 處理動態圖片請求（Cache-First + LRU 更新 + 上限 25 張淘汰）。
 * @param {Request} request
 * @param {Object} [options]
 * @param {string} [options.cacheName=DYNAMIC_MEDIA_CACHE]
 * @param {number} [options.maxEntries=MAX_DYNAMIC_MEDIA_ENTRIES]
 * @returns {Promise<Response>}
 */
async function handleDynamicMediaRequest(
  request,
  {
    cacheName = DYNAMIC_MEDIA_CACHE,
    maxEntries = MAX_DYNAMIC_MEDIA_ENTRIES,
  } = {}
) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  if (cached) {
    // 命中快取時非同步刷新 LRU 順序，不阻塞圖片回傳
    putWithLru(cache, request, cached, cacheName, maxEntries).catch(() => {});
    return cached;
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
      await putWithLru(cache, request, networkResponse, cacheName, maxEntries);
    }
    return networkResponse;
  } catch (err) {
    // 離線且未快取時回傳 504，交由前端 auto-media.js / attachImageFallback 退回 CSS 品牌漸層
    return new Response('', { status: 504, statusText: 'Offline Media Unavailable' });
  }
}

/**
 * 掛載至全域（供專案 sw.js 透過 importScripts 呼叫）：
 *
 * 範例（於專案 sw.js 內）：
 *   importScripts('./core/sw-cache-template.js');
 *   self.addEventListener('fetch', (event) => {
 *     if (self.TravelKitMediaCache.isMediaRequest(event.request)) {
 *       event.respondWith(self.TravelKitMediaCache.handleDynamicMediaRequest(event.request));
 *     }
 *   });
 */
if (typeof self !== 'undefined') {
  self.TravelKitMediaCache = {
    DYNAMIC_MEDIA_CACHE,
    MAX_DYNAMIC_MEDIA_ENTRIES,
    isMediaRequest,
    trimDynamicMediaCache,
    handleDynamicMediaRequest,
  };
}
