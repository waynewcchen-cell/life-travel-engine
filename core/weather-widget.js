/**
 * core/weather-widget.js
 * 3 日互動天氣預報（含「📍 現地」定位即時預報、增刪城市、上下排序、直連官方氣象站）
 */

const WX_KEY = 'life_wx_places_v1';
const WX_LOCAL_CACHE_KEY = 'life_wx_local_cache_v1';
const WX_GEO_PREF_KEY = 'life_wx_geo_pref_v1';
const WX_PRESETS = {
  local: { id: 'local', name: '📍 現地', summary: '尚未定位', url: 'https://www.windy.com/', days: [['今日', '—', '點此更新定位'], ['明日', '—', '—'], ['後日', '—', '—']] },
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
let localFetched = false;

try {
  const saved = JSON.parse(localStorage.getItem(WX_KEY) || 'null');
  if (Array.isArray(saved) && saved.length) {
    wxIds = saved.includes('local') ? ['local', ...saved.filter((x) => x !== 'local')] : ['local', ...saved];
  }
} catch (_) {}

function wmoDesc(code) {
  if (code === 0) return '晴朗';
  if (code <= 3) return '多雲';
  if (code <= 48) return '霧';
  if (code <= 67) return '有雨';
  if (code <= 77) return '降雪';
  if (code <= 82) return '陣雨';
  return '雷陣雨';
}

function saveWx() {
  try { localStorage.setItem(WX_KEY, JSON.stringify(wxIds)); } catch (_) {}
}

function readLocalCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(WX_LOCAL_CACHE_KEY) || 'null');
    return raw && typeof raw.lat === 'number' && typeof raw.lon === 'number' ? raw : null;
  } catch {
    return null;
  }
}

function writeLocalCache(patch) {
  try {
    const prev = readLocalCache() || {};
    localStorage.setItem(WX_LOCAL_CACHE_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch {}
}

function applyLocalWeatherState({ lat, lon, summary, days, url }) {
  if (typeof lat === 'number' && typeof lon === 'number') {
    WX_PRESETS.local.url = url || `https://www.windy.com/${lat.toFixed(3)}/${lon.toFixed(3)}`;
  }
  if (Array.isArray(days) && days.length >= 3) WX_PRESETS.local.days = days;
  if (summary) WX_PRESETS.local.summary = summary;
}

async function fetchWeatherByCoords(lat, lon) {
  const url = `https://www.windy.com/${lat.toFixed(3)}/${lon.toFixed(3)}`;
  WX_PRESETS.local.url = url;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto&forecast_days=3`);
    const d = await r.json();
    if (d?.daily?.temperature_2m_min?.length >= 3) {
      const labels = ['今日', '明日', '後日'];
      const days = [0, 1, 2].map((i) => [
        labels[i],
        `${Math.round(d.daily.temperature_2m_min[i])}–${Math.round(d.daily.temperature_2m_max[i])}°C`,
        wmoDesc(d.daily.weathercode[i])
      ]);
      const summary = `${days[0][1]} ${days[0][2]}`;
      applyLocalWeatherState({ lat, lon, summary, days, url });
      writeLocalCache({ lat, lon, summary, days, url, ts: Date.now() });
      renderWxHost();
    }
  } catch {
    if (!readLocalCache()?.days) {
      WX_PRESETS.local.summary = '離線或無法連線';
      renderWxHost();
    }
  }
}

function requestAndUpdateLocation({ manual = false } = {}) {
  if (!navigator.geolocation) return;
  if (!manual && localFetched) return;
  localFetched = true;
  if (manual) {
    WX_PRESETS.local.summary = '定位更新中…';
    renderWxHost();
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try { localStorage.setItem(WX_GEO_PREF_KEY, 'granted'); } catch {}
      const { latitude: lat, longitude: lon } = pos.coords;
      await fetchWeatherByCoords(lat, lon);
    },
    (err) => {
      if (err && err.code === 1) {
        try { localStorage.setItem(WX_GEO_PREF_KEY, 'denied'); } catch {}
        WX_PRESETS.local.summary = '未授權定位';
      } else if (!readLocalCache()) {
        WX_PRESETS.local.summary = '定位逾時';
      }
      renderWxHost();
    },
    { timeout: 6000, maximumAge: 600000 }
  );
}

function fetchLocalWeather() {
  const cached = readLocalCache();
  if (cached) {
    applyLocalWeatherState(cached);
    const isStale = !cached.ts || (Date.now() - cached.ts > 1800000);
    if (isStale && navigator.onLine !== false) {
      fetchWeatherByCoords(cached.lat, cached.lon);
    }
    return;
  }
  const pref = (() => {
    try { return localStorage.getItem(WX_GEO_PREF_KEY) || ''; } catch { return ''; }
  })();
  if (pref === 'denied') {
    WX_PRESETS.local.summary = '未授權定位（點定位可重試）';
    return;
  }
  requestAndUpdateLocation({ manual: false });
}

export function renderWxHost() {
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
        <div style="display:flex;gap:6px;margin-top:8px;align-items:center;flex-wrap:wrap">
          <button type="button" class="sr-btn" data-wx-relocate="1" title="移動到新城市時可手動更新現地座標">📍 重新取得現地定位</button>
          <span class="muted" style="font-size:12px;font-weight:700">快速新增城市：</span>
          ${Object.values(WX_PRESETS).filter((p) => !wxIds.includes(p.id)).map((p) => `<button type="button" class="sr-btn wx-add-pill" data-wx-add="${p.id}">＋ ${p.name}</button>`).join('') || '<span class="muted" style="font-size:12px">全部內建城市已加入</span>'}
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
  host.querySelector('[data-wx-relocate]')?.addEventListener('click', () => {
    requestAndUpdateLocation({ manual: true });
  });
  host.querySelectorAll('[data-wx-add]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.wxAdd;
    if (id && !wxIds.includes(id)) {
      wxIds.push(id);
      saveWx();
      renderWxHost();
    }
  }));
}

export function initWeatherWidget() {
  fetchLocalWeather();
  renderWxHost();
}
