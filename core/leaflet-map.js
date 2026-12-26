/**
 * Shared Leaflet loader, tile layer helper, and coordinate resolver.
 * Supports lazy-loading Leaflet 1.9.4 and graceful offline fallback.
 */

let leafletPromise = null;

export function ensureLeaflet() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.L) return Promise.resolve(true);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve) => {
    if (!document.querySelector('link[data-leaflet-css]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
      link.setAttribute('data-leaflet-css', '1');
      document.head.appendChild(link);
    }
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
    sc.async = true;
    sc.onload = () => resolve(Boolean(window.L));
    sc.onerror = () => resolve(false);
    document.head.appendChild(sc);
  });
  return leafletPromise;
}

export function addBaseTileLayer(L, map) {
  // 1:1 對齊滑雪 APP（ny2027-c8k4m7）清爽街道地圖底磚（ArcGIS World Street Map）
  return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18,
    attribution: '&copy; Esri &middot; ArcGIS World Street Map'
  }).addTo(map);
}

const KNOWN_COORDS = [
  ['madarao', [36.8436, 138.2886]],
  ['斑尾', [36.8436, 138.2886]],
  ['iiyama', [36.8519, 138.3586]],
  ['飯山', [36.8519, 138.3586]],
  ['nagano', [36.6431, 138.1887]],
  ['長野', [36.6431, 138.1887]],
  ['narita', [35.7720, 140.3929]],
  ['nrt', [35.7720, 140.3929]],
  ['成田', [35.7720, 140.3929]],
  ['kanda', [35.6955, 139.7659]],
  ['神田', [35.6955, 139.7659]],
  ['mimaru', [35.6754, 139.7780]],
  ['八丁堀', [35.6754, 139.7780]],
  ['hatchobori', [35.6754, 139.7780]],
  ['haneda', [35.5494, 139.7798]],
  ['羽田', [35.5494, 139.7798]],
  ['shibuya', [35.6580, 139.7016]],
  ['澀谷', [35.6580, 139.7016]],
  ['shinjuku', [35.6896, 139.7006]],
  ['新宿', [35.6896, 139.7006]],
  ['ginza', [35.6712, 139.7665]],
  ['銀座', [35.6712, 139.7665]],
  ['ueno', [35.7141, 139.7774]],
  ['上野', [35.7141, 139.7774]],
  ['tokyo', [35.6812, 139.7671]],
  ['東京', [35.6812, 139.7671]],
  ['kyoto', [35.0116, 135.7681]],
  ['京都', [35.0116, 135.7681]],
  ['osaka', [34.6937, 135.5023]],
  ['大阪', [34.6937, 135.5023]],
  ['changi', [1.3644, 103.9915]],
  ['樟宜', [1.3644, 103.9915]],
  ['singapore', [1.3521, 103.8198]],
  ['新加坡', [1.3521, 103.8198]],
  ['klcc', [3.1579, 101.7116]],
  ['bbcc', [3.1404, 101.7096]],
  ['bukit bintang', [3.1466, 101.7115]],
  ['kuala lumpur', [3.1390, 101.6869]],
  ['吉隆坡', [3.1390, 101.6869]],
  ['taoyuan', [25.0797, 121.2342]],
  ['tpe', [25.0797, 121.2342]],
  ['桃園', [25.0797, 121.2342]],
  ['zhubei', [24.8387, 121.0077]],
  ['竹北', [24.8387, 121.0077]],
  ['hsinchu', [24.8039, 120.9647]],
  ['新竹', [24.8039, 120.9647]],
  ['yilan', [24.7570, 121.7530]],
  ['宜蘭', [24.7570, 121.7530]],
  ['taipei', [25.0478, 121.5170]],
  ['台北', [25.0478, 121.5170]]
];

export function resolveLocationCoords(name = '', item = null) {
  if (item && Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng))) {
    return [Number(item.lat), Number(item.lng)];
  }
  const lower = String(name || '').toLowerCase();
  for (const [key, coords] of KNOWN_COORDS) {
    if (lower.includes(key)) return coords;
  }
  return null;
}
