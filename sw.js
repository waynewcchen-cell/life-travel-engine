const CACHE_VERSION = 'life-engine-v33.5';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DYNAMIC_MEDIA_CACHE = 'dynamic-media-cache-v28';
const DYNAMIC_MEDIA_LIMIT = 25;

const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css?v=33.5',
  './app.js',
  './module-registry.js',
  './adapter.js',
  './ui-modules.js',
  './core/auto-media.js',
  './core/classification-rules.js',
  './core/media-resolver.js',
  './core/ui-interactions.js',
  './core/leaflet-map.js',
  './core/pin-guard.js',
  './core/data-store.js',
  './core/calendar-provider.js',
  './core/sync-engine.js',
  './core/feature-tabs.js',
  './core/weather-widget.js',
  './core/fx-widget.js',
  './core/layout-editor.js',
  './data/japan-coupons.js',
  './data/japan-coupon-brands.js',
  './data/sas-school-calendars.js',
  './data/media-manifest.json',
  './data/trip-snapshot.json',
  './img/icon-192.png',
  './img/icon-512.png',
  './img/hero-family-banner.jpg',
  './img/bg-wave-desk.jpg',
  './img/bg-wave-mob.jpg',
  './img/bg-ski.jpg',
  './img/pass-eva.jpg',
  './img/banner-eva.jpg',
  './img/pass-shinkansen.jpg',
  './img/banner-shinkansen.jpg',
  './img/pass-willer.jpg',
  './img/pass-mimaru.jpg',
  './img/pass-madarao.jpg',
  './img/scene-van.jpg',
  './img/banner-van.jpg',
  './img/scene-thsr.jpg',
  './img/scene-nex.jpg',
  './img/scene-dining-jp.jpg',
  './img/scene-dining-tw.jpg',
  './img/scene-dentist.png',
  './img/scene-clinic.jpg',
  './img/default-family.jpg',
  './img/default-visit.jpg',
  './img/default-business.jpg',
  './db.js',
  './sync.js',
  './pack-engine.js',
  './packs/index.json',
  './packs/L3-202701-madarao-ski.json',
  './packs/L3-202702-kl-bbcc.json',
  './data/seed/daily-30d.json',
  './schemas/l3-pack.schema.json',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== DYNAMIC_MEDIA_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    const excess = keys.length - maxItems;
    for (let i = 0; i < excess; i += 1) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 禁止預抓或快取外部 PDF、Square 付款頁等非本機資源（維持 target="_blank" 按需開啟）
  if (/\.pdf(\?|$)/i.test(url.pathname) || /squareup\.com/i.test(url.hostname)) {
    return;
  }

  // 動態資料與 NAS API 請求不寫入靜態殼快取，直接走網路（惟 trip-snapshot.json 允許離線回退）
  if (url.pathname.endsWith('trip-snapshot.json')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }
  if (url.pathname.endsWith('.json') && !url.pathname.endsWith('manifest.json')) {
    return;
  }

  // 本機圖庫 webp 與橫幅：按需快取至 dynamic-media-cache（嚴格上限 25 筆）
  if (url.origin === self.location.origin && url.pathname.includes('/img/library/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(DYNAMIC_MEDIA_CACHE).then(async (cache) => {
              await cache.put(request, clone);
              await trimCache(DYNAMIC_MEDIA_CACHE, DYNAMIC_MEDIA_LIMIT);
            });
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // 靜態殼資源：Network-First（線上立即拿到最新版本，離線自動退回快取）
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // 外部媒體資源：Network-First 並寫入 dynamic-media-cache（上限 25 筆）
  if (request.destination === 'image' || request.destination === 'font') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(DYNAMIC_MEDIA_CACHE).then(async (cache) => {
              await cache.put(request, clone);
              await trimCache(DYNAMIC_MEDIA_CACHE, DYNAMIC_MEDIA_LIMIT);
            });
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
  }
});
