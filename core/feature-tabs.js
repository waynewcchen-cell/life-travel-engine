/**
 * core/feature-tabs.js
 * Stage 4: 原生折價券分頁（直接內建完整 129 筆滑雪 APP 日本折價券資料＋圖片＋PDF 內嵌檢視附「← 返回」列＋中國信託優惠）
 * Stage 5: 旅途工具箱（行前行李＋憑證夾＋旅費均分＆手動分攤＋採購清單＋三語大字卡；全數改用點擊式膠囊選單與防失焦輸入）
 */
import { isMicroVisible } from '../module-registry.js';
import { requirePin, isReadOnlyMode } from './pin-guard.js';
import { getStoredList, setStoredList } from './data-store.js';
import { JAPAN_COUPONS_RAW, JAPAN_COUPONS_TRIP } from '../data/japan-coupons.js';
import { renderOfficialBrandCover } from '../data/japan-coupon-brands.js';
import { mountFxWidget } from './fx-widget.js';
import { SAS_CALENDARS } from '../data/sas-school-calendars.js';

const COUPON_MEDIA_BASE = 'https://waynewcchen-cell.github.io/japan-coupons/';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveCouponMedia(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('./')) return path;
  if (path.startsWith('img/')) return `${COUPON_MEDIA_BASE}${path}`;
  return `${COUPON_MEDIA_BASE}img/${path}`;
}

const CTBC_COUPON = {
  id: 'cpn-ctbc-jp',
  cat: '信用卡',
  name: '中國信託 CTBC 旅日信用卡優惠',
  deal: '日本實體消費加碼回饋 ＋ 精選藥妝／百貨最高 10%～17%',
  end: '2027-06-30',
  area: 'nationwide',
  stores: '日本實體通路、BIC CAMERA、松本清、免稅店',
  cond: '刷中國信託信用卡（LINE Pay 卡／ANA 聯名卡／商旅卡）',
  how: '出發前先至中國信託活動頁完成登錄',
  combo: '可與免稅 10% 併用',
  img: [],
  link: 'https://www.ctbcbank.com/twrbo/zh_tw/cc_index/cc_offer.html',
  tip: '建議於刷卡前確認當月回饋上限與登錄資格'
};

function getAllCoupons() {
  const custom = getStoredList('coupons_custom', []);
  const deletedIds = new Set(getStoredList('coupons_deleted', []));
  const base = [CTBC_COUPON, ...JAPAN_COUPONS_RAW];
  return [...custom, ...base].filter((c) => c && !deletedIds.has(c.id));
}

const PACKING_TEMPLATES = {
  ski: {
    label: '雪季',
    items: [
      { id: 'pk-passport', group: '證件與金融', name: '護照正本（全家人）', checked: false },
      { id: 'pk-vjw', group: '證件與金融', name: 'Visit Japan Web QR 截圖', checked: false },
      { id: 'pk-icoca', group: '證件與金融', name: '西瓜卡 / Apple Pay Suica 儲值', checked: false },
      { id: 'pk-goggles', group: '雪季裝備', name: '雪鏡、安全帽、防摔褲、護腕', checked: false },
      { id: 'pk-gloves', group: '雪季裝備', name: '防水雪手套 ＋ 內層保暖手套 ＋ 雪襪', checked: false },
      { id: 'pk-powerbank', group: '隨身與託運提醒', name: '行動電源（嚴禁託運，務必隨身手提）', checked: false },
      { id: 'pk-esim', group: '隨身與託運提醒', name: '日本 eSIM / 漫遊開通確認', checked: false }
    ]
  },
  family: {
    label: '親子',
    items: [
      { id: 'pk-fam-med', group: '親子常備', name: '兒童退燒藥、OK繃、體溫計', checked: false },
      { id: 'pk-fam-snack', group: '親子常備', name: '機上安撫零食、水壺、濕紙巾', checked: false },
      { id: 'pk-fam-coat', group: '親子常備', name: '備用換洗衣物（隨身包放一套）', checked: false }
    ]
  },
  drive: {
    label: '自駕',
    items: [
      { id: 'pk-drv-lic', group: '自駕證件', name: '台灣駕照正本 ＋ 日文譯本', checked: false },
      { id: 'pk-drv-etc', group: '自駕裝備', name: '手機車架、車充線、雪鏈/雪胎確認', checked: false }
    ]
  },
  business: {
    label: '商務',
    items: [
      { id: 'pk-biz-laptop', group: '商務裝備', name: '筆電、Type-C 充電器、萬國轉接頭', checked: false },
      { id: 'pk-biz-card', group: '商務裝備', name: '名片、公司識別證', checked: false }
    ]
  }
};

const DEFAULT_DOCS_CHECKLIST = [
  { id: 'doc-flight', label: '去回程電子機票（長榮 BR198 / BR197）', url: 'https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx', status: 'ready', summary: '長榮航空 TPE ↔ NRT 電子機票（桃園 T2 星盟金卡 19-20 號 / 銀卡 18 號）' },
  { id: 'doc-vjw', label: 'Visit Japan Web 入境與海關 QR', url: 'https://vjw-lp.digital.go.jp/zh-hant/', status: 'ready', summary: '抵達成田機場前先截圖備用，過海關一秒出示' },
  { id: 'doc-shinkansen', label: '北陸新幹線車票（東京 ↔ 飯山）', url: 'https://www.eki-net.com/en/jreast-train-reservation/Top/Index', status: 'ready', summary: 'JR East 新幹線電子票券／IC 卡綁定確認' },
  { id: 'doc-hotel', label: '飯店預訂憑證（MIMARU / 斑尾高原飯店）', url: '', status: 'ready', summary: '入住時出示預訂編號與全家人護照' },
  { id: 'doc-insurance', label: '旅平險 ＋ 雪地救援保單', url: '', status: 'pending', summary: '確認含海外突發疾病與滑雪運動救援條款' }
];

const DEFAULT_SHOPPING = [
  { id: 'shop-1', name: '兒童防風雪鏡備片 / 暖暖包', store: '唐吉訶德 Don Quijote', couponId: 'donki', qty: '2', bought: false },
  { id: 'shop-2', name: '合利他命 / 常備藥妝', store: '松本清 Matsukiyo', couponId: 'matsukiyo', qty: '1 批', bought: false }
];

const DEFAULT_CARDS = [
  {
    id: 'crd-taxi',
    title: '🚕 給司機看：前往斑尾高原飯店',
    localLang: '日本語',
    local: '斑尾高原ホテルまでお願いします。\n（長野県飯山市斑尾高原）',
    en: 'Please take us to Madarao Kogen Hotel (Madarao Kogen, Iiyama, Nagano).',
    zh: '請載我們前往斑尾高原飯店（Madarao Kogen Hotel）',
    tel: '+81-269-64-3311'
  },
  {
    id: 'crd-allergy',
    title: '🍽️ 飲食／過敏備忘',
    localLang: '日本語',
    local: '子供は生ものと辛いものが食べられません。\nよく火を通してください。',
    en: 'Our child does not eat raw food or spicy dishes. Please make sure the food is fully cooked.',
    zh: '兒童不吃生食、不吃太辣，請協助全熟料理',
    tel: ''
  },
  {
    id: 'crd-sos',
    title: '🆘 緊急聯絡與醫療求助',
    localLang: '日本語',
    local: '助けてください。救急車を呼んでください。\n警察 110 / 救急 119',
    en: 'Please help. Please call an ambulance. Police: 110 / Ambulance & Fire: 119.',
    zh: '報警 110｜救護車/火警 119｜台北駐日代表處緊急聯絡 +81-80-1009-7179',
    tel: '119'
  }
];

function loadPackingState() {
  const saved = getStoredList('packing', null);
  if (saved && Array.isArray(saved.items)) {
    if (!Array.isArray(saved.docs) || !saved.docs.length || saved.docs[0]?.path?.startsWith('02-docs-web/')) {
      saved.docs = DEFAULT_DOCS_CHECKLIST;
      setStoredList('packing', saved);
    }
    return saved;
  }
  const init = { tripType: 'ski', items: PACKING_TEMPLATES.ski.items.map((x) => ({ ...x })), docs: DEFAULT_DOCS_CHECKLIST };
  setStoredList('packing', init);
  return init;
}

/**
 * 全螢幕內嵌檢視器（頂部固定顯眼「← 返回頁面」列）
 */
export function openInAppViewer({ title, url, images = [], note = '' }) {
  document.querySelectorAll('.lte-viewer-overlay').forEach((n) => n.remove());
  const ov = document.createElement('div');
  ov.className = 'lte-viewer-overlay lte-fullscreen-overlay';
  ov.style.cssText = 'position:fixed;inset:0;z-index:2600;background:#0f172a;display:flex;flex-direction:column;';
  const isPdf = url && /\.pdf(\?|$)/i.test(url);
  const viewerContent = images.length
    ? `<div style="max-width:720px;margin:0 auto;padding:16px;display:grid;gap:12px">
        ${note ? `<div style="padding:10px 14px;border-radius:14px;background:#fef3c7;color:#92400e;font-size:13px;font-weight:700">${esc(note)}</div>` : ''}
        ${images.map((src) => `<img src="${esc(src)}" alt="${esc(title)}" style="width:100%;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,0.25);background:#fff" />`).join('')}
        ${url ? `<div style="text-align:center;margin-top:6px"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="btn booking">${isPdf ? '📄 開啟原始 PDF 檔' : '🌐 前往官方優惠網頁 ↗'}</a></div>` : ''}
      </div>`
    : (isPdf
      ? `<iframe src="${esc(url)}" title="${esc(title)}" style="width:100%;height:100%;border:0;display:block;background:#fff"></iframe>`
      : `<div style="max-width:560px;margin:32px auto;padding:22px;border-radius:20px;background:#fff;color:#0f172a;display:grid;gap:14px;text-align:center;box-shadow:0 12px 32px rgba(0,0,0,0.25)">
          <h2 style="margin:0;font-size:19px">${esc(title)}</h2>
          ${note ? `<div style="padding:12px 14px;border-radius:14px;background:#f1f5f9;color:#334155;font-size:13.5px;line-height:1.55;text-align:left">${esc(note)}</div>` : ''}
          ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener" class="btn booking" style="justify-content:center;padding:12px 18px;font-size:15px">🌐 開啟官方優惠頁面 ↗</a>` : ''}
          <div style="font-size:12px;color:#64748b">部分日本百貨官網禁止內嵌顯示，點上方按鈕可於新分頁直接開啟官方頁面</div>
        </div>`);

  ov.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:#0f172a;color:#f8fafc;border-bottom:1px solid rgba(148,163,184,0.25);flex-shrink:0">
      <button type="button" class="btn primary lte-vw-close" style="padding:7px 14px;font-weight:800">← 返回頁面</button>
      <strong style="font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;text-align:center">${esc(title)}</strong>
      ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="sr-btn" style="color:#f8fafc;border-color:rgba(255,255,255,0.3)">↗ 新視窗</a>` : '<span style="width:68px"></span>'}
    </div>
    <div style="flex:1;position:relative;background:#1e293b;overflow-y:auto;-webkit-overflow-scrolling:touch">
      ${viewerContent}
    </div>
  `;
  document.body.appendChild(ov);
  ov.querySelector('.lte-vw-close')?.addEventListener('click', () => ov.remove());
}

export function openFullscreenModal({ title, subtitle, bigText, enText, zhText, subText, qrCode, linkUrl, linkLabel }) {
  document.querySelectorAll('.lte-fullscreen-overlay').forEach((n) => n.remove());
  const ov = document.createElement('div');
  ov.className = 'lte-fullscreen-overlay';
  ov.style.cssText = 'position:fixed;inset:0;z-index:2500;background:rgba(15,23,42,0.92);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;';
  ov.innerHTML = `
    <div style="width:min(480px,96vw);background:#fff;color:#0f172a;border-radius:24px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,0.45);display:grid;gap:12px;text-align:center">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <button type="button" class="sr-btn active lte-fs-close">← 返回</button>
        <span style="font-size:12.5px;font-weight:800;color:#0284c7">${esc(subtitle || '全螢幕出示')}</span>
        <button type="button" class="icon-btn lte-fs-close" style="background:#e2e8f0;color:#0f172a">✕</button>
      </div>
      <h2 style="margin:0;font-size:20px;line-height:1.35">${esc(title)}</h2>
      <div style="padding:16px;border-radius:16px;background:#f8fafc;border:2px dashed #94a3b8;font-size:21px;font-weight:800;line-height:1.5;white-space:pre-wrap;word-break:break-word">${esc(bigText)}</div>
      ${enText ? `<div style="padding:10px 14px;border-radius:14px;background:#eff6ff;color:#1e3a8a;font-size:14px;font-weight:700;line-height:1.45;text-align:left"><strong>EN</strong> · ${esc(enText)}</div>` : ''}
      ${zhText ? `<div style="padding:10px 14px;border-radius:14px;background:#f1f5f9;color:#334155;font-size:13.5px;font-weight:600;line-height:1.45;text-align:left"><strong>中文</strong> · ${esc(zhText)}</div>` : ''}
      ${qrCode ? `<img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrCode)}" alt="QR" style="width:160px;height:160px;margin:0 auto;border-radius:12px;border:1px solid #e2e8f0" />` : ''}
      ${subText ? `<div style="font-size:12.5px;color:#475569;line-height:1.5">${esc(subText)}</div>` : ''}
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
        ${linkUrl ? `<a class="btn booking" href="${esc(linkUrl)}" target="_blank" rel="noopener" style="flex:1;justify-content:center">${esc(linkLabel || '🔗 開啟憑證連結')}</a>` : ''}
        <button type="button" class="btn-primary lte-fs-close" style="flex:1">← 返回頁面</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);
  ov.querySelectorAll('.lte-fs-close').forEach((b) => b.addEventListener('click', () => ov.remove()));
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}

/* ============================================================================
 * 階段 4：原生折價券分頁（直接內建 129 筆滑雪 APP 折價券＋中國信託優惠）
 * ========================================================================== */
export function renderCouponsTab(mountEl, cacheData, settings) {
  const readOnly = isReadOnlyMode();
  let selectedCat = '全部';
  let selectedArea = 'all';
  let favOnly = false;
  let searchKw = sessionStorage.getItem('life_coupon_prefill_kw') || '';
  if (searchKw) sessionStorage.removeItem('life_coupon_prefill_kw');

  const getFavs = () => {
    try { return new Set(JSON.parse(localStorage.getItem('life_coupon_favs_v1') || '[]')); }
    catch { return new Set(); }
  };
  const toggleFav = (id) => {
    const s = getFavs();
    if (s.has(id)) s.delete(id);
    else s.add(id);
    localStorage.setItem('life_coupon_favs_v1', JSON.stringify([...s]));
  };

  const getCouponImgOverrides = () => {
    try { return JSON.parse(localStorage.getItem('life_coupon_img_overrides_v1') || '{}') || {}; }
    catch { return {}; }
  };
  const setCouponImgOverride = (id, urlOrNull) => {
    const map = getCouponImgOverrides();
    if (urlOrNull) map[id] = urlOrNull;
    else delete map[id];
    try { localStorage.setItem('life_coupon_img_overrides_v1', JSON.stringify(map)); } catch {}
  };

  const openCouponSwapModal = (coupon) => {
    document.querySelectorAll('.lte-cpn-swap-modal').forEach((n) => n.remove());
    const overrides = getCouponImgOverrides();
    const curUrl = overrides[coupon.id] || '';
    const presets = [
      { label: '商務／信用卡', src: './img/default-business.jpg' },
      { label: '日本美食', src: './img/scene-dining-jp.jpg' },
      { label: '飯店住宿', src: './img/pass-mimaru.jpg' },
      { label: '雪場優惠', src: './img/pass-madarao.jpg' },
      { label: '機場／航空', src: './img/banner-eva.jpg' },
      { label: '新幹線交通', src: './img/banner-shinkansen.jpg' }
    ];
    const ov = document.createElement('div');
    ov.className = 'lte-cpn-swap-modal lte-fullscreen-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2650;background:rgba(15,23,42,0.72);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;';
    ov.innerHTML = `
      <div style="width:min(460px,96vw);background:#ffffff;color:#0f172a;border-radius:22px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,0.42);display:grid;gap:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <strong style="font-size:15.5px">🖼️ 更換折價券封面（${esc(coupon.name)}）</strong>
          <button type="button" class="sr-btn cpn-sw-close">✕ 關閉</button>
        </div>
        <div style="display:grid;gap:6px">
          <label style="font-size:12px;font-weight:700;color:#334155">1. 上傳本機圖片（自動壓縮省空間）</label>
          <input type="file" id="cpnSwapFileIn" accept="image/*" style="font-size:12.5px" />
        </div>
        <div style="display:grid;gap:6px">
          <label style="font-size:12px;font-weight:700;color:#334155">2. 或貼上圖片網址</label>
          <div style="display:flex;gap:6px">
            <input type="url" id="cpnSwapUrlIn" placeholder="https://..." value="${esc(curUrl.startsWith('data:') ? '' : curUrl)}" style="flex:1;padding:7px 12px;border-radius:9999px;border:1px solid #94a3b8" />
            <button type="button" id="cpnSwapUrlSave" class="sr-btn active">套用</button>
          </div>
        </div>
        <div>
          <div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:6px">3. 快速選用內建圖庫</div>
          <div class="swap-grid">
            ${presets.map((p) => `<button type="button" class="swap-thumb cpn-sw-preset ${curUrl === p.src ? 'is-cur' : ''}" data-src="${esc(p.src)}"><img src="${esc(p.src)}" alt="${esc(p.label)}" /><span>${esc(p.label)}</span></button>`).join('')}
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid #e2e8f0">
          <button type="button" id="cpnSwapResetBtn" class="sr-btn">↩ 還原原版封面／品牌招牌</button>
          <button type="button" class="sr-btn cpn-sw-close">完成</button>
        </div>
      </div>`;
    document.body.appendChild(ov);

    const close = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelectorAll('.cpn-sw-close').forEach((b) => b.addEventListener('click', close));
    ov.querySelectorAll('.cpn-sw-preset').forEach((b) => {
      b.addEventListener('click', () => {
        setCouponImgOverride(coupon.id, b.dataset.src);
        renderGridOnly();
        close();
      });
    });
    ov.querySelector('#cpnSwapUrlSave')?.addEventListener('click', () => {
      const u = ov.querySelector('#cpnSwapUrlIn')?.value.trim();
      if (!u) return;
      setCouponImgOverride(coupon.id, u);
      renderGridOnly();
      close();
    });
    ov.querySelector('#cpnSwapResetBtn')?.addEventListener('click', () => {
      setCouponImgOverride(coupon.id, null);
      renderGridOnly();
      close();
    });
    ov.querySelector('#cpnSwapFileIn')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 720;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          setCouponImgOverride(coupon.id, dataUrl);
          renderGridOnly();
          close();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  const CAT_DOT_COLORS = {
    '全部': '#0284c7',
    '信用卡': '#0f766e',
    '百貨': '#b45309',
    '免稅店': '#7c3aed',
    '美食・景點': '#ea580c',
    '電器': '#2563eb',
    '藥妝': '#db2777',
    '服飾': '#4f46e5',
    '運動・戶外': '#15803d',
    '其他・線上': '#475569'
  };

  const allCoupons = () => getAllCoupons();
  const areaLabels = { all: '🌏 全部地區', tokyo: '🗼 東京', nationwide: '🏪 全國連鎖', airport: '✈️ 機場免稅', other: '📍 其他地區' };
  const hotspots = ['池袋', '銀座', '新宿', '東京站', '神田', '成田', '羽田', '長野'];

  const renderGridOnly = () => {
    const grid = mountEl.querySelector('#cpnCardsGrid');
    const countEl = mountEl.querySelector('#cpnCountBadge');
    if (!grid) return;
    const favs = getFavs();
    const list = allCoupons().filter((c) => {
      if (favOnly && !favs.has(c.id)) return false;
      if (selectedCat !== '全部' && (c.cat || '其他') !== selectedCat) return false;
      if (selectedArea !== 'all' && (c.area || 'nationwide') !== selectedArea) return false;
      if (searchKw) {
        const hay = `${c.name} ${c.deal} ${c.stores || ''} ${c.cond || ''} ${c.how || ''} ${c.tip || ''} ${c.cat || ''}`.toLowerCase();
        if (!hay.includes(searchKw.toLowerCase())) return false;
      }
      return true;
    }).sort((a, b) => {
      const aHas = Array.isArray(a.img) && a.img.length > 0 ? 1 : 0;
      const bHas = Array.isArray(b.img) && b.img.length > 0 ? 1 : 0;
      return bHas - aHas;
    });
    if (countEl) countEl.textContent = `共 ${list.length} 張`;

    const imgOverrides = getCouponImgOverrides();
    grid.innerHTML = list.length ? list.map((c) => {
      const imgs = (Array.isArray(c.img) ? c.img : []).map(resolveCouponMedia).filter(Boolean);
      const customCover = imgOverrides[c.id] || '';
      const cover = customCover || imgs[0] || '';
      const linkUrl = resolveCouponMedia(c.link || '');
      const isPdf = linkUrl && /\.pdf(\?|$)/i.test(linkUrl);
      const isFav = favs.has(c.id);
      const fallbackBrandHtml = renderOfficialBrandCover(c, esc);
      return `
        <article class="card cpn-wallet-card" data-cpn-id="${esc(c.id)}" style="padding:0;overflow:hidden;display:flex;flex-direction:column;background:linear-gradient(180deg,#ffffff 0%,#eef6ff 100%);color:#0f172a;border:1px solid rgba(14,76,122,0.16);cursor:pointer;box-shadow:0 8px 24px rgba(15,23,42,0.12)">
          <div style="position:relative;height:142px;background:#ffffff;border-bottom:1px solid rgba(15,23,42,0.08);overflow:hidden;display:flex;align-items:center;justify-content:center">
            ${cover
              ? `<img src="${esc(cover)}" alt="${esc(c.name)}" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;object-position:top center" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><div style="display:none;width:100%;height:100%">${fallbackBrandHtml}</div>`
              : fallbackBrandHtml}
            ${!readOnly ? `<button type="button" class="cpn-swap-btn" data-id="${esc(c.id)}" aria-label="更換封面圖">🔄 換圖</button>` : ''}
            <button type="button" class="cpn-fav-btn" data-id="${esc(c.id)}" aria-label="收藏最愛" style="position:absolute;top:8px;right:8px;width:30px;height:30px;border-radius:9999px;border:0;background:rgba(15,23,42,0.65);color:${isFav ? '#fde047' : '#ffffff'};font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center">${isFav ? '★' : '☆'}</button>
            <span style="position:absolute;left:8px;bottom:8px;font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:9999px;background:rgba(15,23,42,0.78);color:#fff">${imgs.length ? '⊞ 離線券面' : '🌐 電子券'}</span>
            ${imgs.length > 1 ? `<span style="position:absolute;right:8px;bottom:8px;font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:9999px;background:rgba(15,23,42,0.78);color:#fff">${imgs.length} 頁</span>` : ''}
          </div>
          <div style="padding:12px 14px;display:grid;gap:6px;flex:1;font-size:12.5px;color:#334155">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <h3 style="margin:0;font-size:15.5px;font-weight:900;color:#0f172a;line-height:1.3">${esc(c.name)}</h3>
              ${c.end ? `<span class="mono" style="font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:9999px;background:#d1fae5;color:#065f46;white-space:nowrap">至 ${esc(c.end.replace(/-/g, '/'))}</span>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span style="font-size:12px;font-weight:900;padding:2px 8px;border-radius:8px;background:#fee2e2;color:#dc2626">${esc(c.cat || '優惠')}</span>
              <span style="font-size:13.5px;font-weight:900;color:#dc2626">${esc(c.deal)}</span>
            </div>
            ${c.stores ? `<div style="line-height:1.45"><strong style="color:#0f172a">地點</strong> ${esc(c.stores)}</div>` : ''}
            ${c.cond ? `<div style="line-height:1.45"><strong style="color:#0f172a">條件</strong> ${esc(c.cond)}</div>` : ''}
            ${c.how ? `<div style="line-height:1.45"><strong style="color:#0f172a">使用</strong> ${esc(c.how)}</div>` : ''}
            ${c.combo ? `<div style="line-height:1.45"><strong style="color:#0f172a">併用</strong> ${esc(c.combo)}</div>` : ''}
            ${c.tip ? `<div style="padding:7px 10px;border-radius:12px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:11.5px;line-height:1.45">💡 ${esc(c.tip)}</div>` : ''}
            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:auto;padding-top:6px;border-top:1px solid rgba(15,23,42,0.07)">
              <button type="button" class="btn booking cpn-view-btn" data-id="${esc(c.id)}" style="flex:1;justify-content:center">${imgs.length ? '🔍 開啟券面' : (isPdf ? '📄 開啟 PDF' : '🌐 開啟優惠頁')}</button>
              ${linkUrl ? `<a class="btn primary" href="${esc(linkUrl)}" target="_blank" rel="noopener noreferrer" style="justify-content:center">${isPdf ? '📄 官方 PDF' : '🌐 官方頁面'}</a>` : ''}
              <a class="btn map-nav" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}" target="_blank" rel="noopener">📍 門市地圖</a>
            </div>
          </div>
        </article>`;
    }).join('') : '<div class="card"><p class="muted">目前篩選條件下無折價券。</p></div>';

    const openCouponDetail = (id) => {
      const c = allCoupons().find((x) => x.id === id);
      if (!c) return;
      const imgs = (Array.isArray(c.img) ? c.img : []).map(resolveCouponMedia).filter(Boolean);
      const linkUrl = resolveCouponMedia(c.link || '');
      openInAppViewer({
        title: `${c.name} · ${c.deal}`,
        url: linkUrl,
        images: imgs,
        note: [c.stores && `地點：${c.stores}`, c.cond && `條件：${c.cond}`, c.how && `使用：${c.how}`, c.tip].filter(Boolean).join(' ｜ ')
      });
    };

    grid.querySelectorAll('.cpn-swap-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = allCoupons().find((x) => x.id === btn.dataset.id);
        if (target) openCouponSwapModal(target);
      });
    });
    grid.querySelectorAll('.cpn-fav-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFav(btn.dataset.id);
        renderGridOnly();
      });
    });
    grid.querySelectorAll('.cpn-view-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openCouponDetail(btn.dataset.id);
      });
    });
    grid.querySelectorAll('.cpn-wallet-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        openCouponDetail(card.dataset.cpnId);
      });
    });
  };

  const renderShell = () => {
    const list = allCoupons();
    const catCounts = { '全部': list.length };
    list.forEach((c) => {
      const k = c.cat || '其他';
      catCounts[k] = (catCounts[k] || 0) + 1;
    });
    const cats = ['全部', ...Array.from(new Set(list.map((c) => c.cat || '其他')))];
    mountEl.innerHTML = `
      <div id="cpnFilterCard" class="card cpn-filter-card" style="margin-bottom:12px;padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <h2 style="margin:0;font-size:17px">🎟️ 日本優惠券夾 <span id="cpnCountBadge" class="tag" style="vertical-align:middle">共 ${list.length} 張</span></h2>
            <div class="muted" style="font-size:12px;margin-top:2px">完整內建 ${esc(JAPAN_COUPONS_TRIP.label || '日本行')} 折價券 ＋ 中國信託旅日優惠（點擊卡片直接出示券面／PDF）</div>
          </div>
          ${!readOnly ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <button type="button" id="cpnAddToggleBtn" class="sr-btn active">＋ 新增</button>
              <button type="button" id="cpnImportBtn" class="sr-btn">📂 匯入</button>
              <div class="mode-menu-wrap">
                <button type="button" id="cpnExportMenuBtn" class="sr-btn">💾 匯出 ▾</button>
                <div id="cpnExportMenuPop" class="mode-menu-pop hidden" role="menu">
                  <button type="button" id="cpnExportJsonBtn" class="mode-menu-item">
                    <span>💾 匯出 JSON</span>
                    <small class="muted" style="font-weight:500;font-size:11px">完整備份／供其他裝置還原</small>
                  </button>
                  <button type="button" id="cpnExportCsvBtn" class="mode-menu-item">
                    <span>📊 匯出 CSV</span>
                    <small class="muted" style="font-weight:500;font-size:11px">Excel／試算表檢視整理</small>
                  </button>
                </div>
              </div>
            </div>
          ` : ''}
        </div>

        ${!readOnly ? `
          <div id="cpnAddPanel" class="hidden" style="margin-top:12px;padding:12px;border-radius:16px;background:rgba(14,165,233,0.08);display:grid;gap:8px">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px">
              <input id="cpnStoreIn" type="text" placeholder="店家名稱（如 Bic Camera）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnCatIn" type="text" placeholder="分類（百貨/藥妝/電器/信用卡）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnDiscountIn" type="text" placeholder="折扣內容（如 免稅10%+7%）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnUrlIn" type="url" placeholder="優惠頁或 PDF 連結（選填）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input id="cpnNoteIn" type="text" placeholder="使用條件／備註" style="flex:2;min-width:180px;padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <button type="button" id="cpnSaveNewBtn" class="sr-btn active">🔒 驗證並儲存</button>
            </div>
          </div>
        ` : ''}

        <div class="search-wrap" style="margin-top:10px">
          <input id="cpnSearchInput" class="search-bar" type="search" placeholder="搜尋店名、地點（如 池袋、銀座、Bic、中國信託）..." value="${esc(searchKw)}" />
        </div>
        <div class="chips" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">
          <button type="button" id="cpnFavFilterBtn" class="cpn-chip fav ${favOnly ? 'active' : ''}" aria-pressed="${favOnly ? 'true' : 'false'}">☆ 我的最愛</button>
          ${cats.map((cat) => `<button type="button" class="cpn-chip cpn-cat-btn ${selectedCat === cat ? 'active' : ''}" aria-pressed="${selectedCat === cat ? 'true' : 'false'}" data-cat="${esc(cat)}"><span class="dot" style="background:${CAT_DOT_COLORS[cat] || '#64748b'}"></span>${esc(cat)} <small style="opacity:0.75">(${catCounts[cat] || 0})</small></button>`).join('')}
        </div>
        <div class="chips" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">
          ${Object.entries(areaLabels).map(([k, lbl]) => `<button type="button" class="cpn-chip cpn-area-btn ${selectedArea === k ? 'active' : ''}" aria-pressed="${selectedArea === k ? 'true' : 'false'}" data-area="${k}">${lbl}</button>`).join('')}
          ${hotspots.map((h) => `<button type="button" class="cpn-chip cpn-hot-btn ${searchKw === h ? 'active' : ''}" aria-pressed="${searchKw === h ? 'true' : 'false'}" data-hot="${h}">📍 ${h}</button>`).join('')}
        </div>
      </div>

      <div id="cpnCardsGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px"></div>
    `;

    const filterCard = mountEl.querySelector('#cpnFilterCard');
    filterCard?.addEventListener('click', (e) => {
      const favBtn = e.target.closest('#cpnFavFilterBtn');
      if (favBtn) {
        e.stopPropagation();
        favOnly = !favOnly;
        favBtn.classList.toggle('active', favOnly);
        favBtn.setAttribute('aria-pressed', String(favOnly));
        renderGridOnly();
        return;
      }
      const catBtn = e.target.closest('.cpn-cat-btn');
      if (catBtn) {
        e.stopPropagation();
        const nextCat = catBtn.dataset.cat;
        selectedCat = (selectedCat === nextCat && nextCat !== '全部') ? '全部' : nextCat;
        filterCard.querySelectorAll('.cpn-cat-btn').forEach((b) => {
          const on = b.dataset.cat === selectedCat;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        renderGridOnly();
        return;
      }
      const areaBtn = e.target.closest('.cpn-area-btn');
      if (areaBtn) {
        e.stopPropagation();
        selectedArea = areaBtn.dataset.area;
        filterCard.querySelectorAll('.cpn-area-btn').forEach((b) => {
          const on = b.dataset.area === selectedArea;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        renderGridOnly();
        return;
      }
      const hotBtn = e.target.closest('.cpn-hot-btn');
      if (hotBtn) {
        e.stopPropagation();
        const h = hotBtn.dataset.hot;
        searchKw = searchKw === h ? '' : h;
        const inp = mountEl.querySelector('#cpnSearchInput');
        if (inp) inp.value = searchKw;
        filterCard.querySelectorAll('.cpn-hot-btn').forEach((b) => {
          const on = b.dataset.hot === searchKw;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        renderGridOnly();
        return;
      }
    });

    mountEl.querySelector('#cpnAddToggleBtn')?.addEventListener('click', () => {
      mountEl.querySelector('#cpnAddPanel')?.classList.toggle('hidden');
    });
    mountEl.querySelector('#cpnExportMenuBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      mountEl.querySelector('#cpnExportMenuPop')?.classList.toggle('hidden');
    });
    mountEl.querySelector('#cpnSearchInput')?.addEventListener('input', (e) => {
      searchKw = e.target.value;
      renderGridOnly();
    });
    mountEl.querySelector('#cpnSaveNewBtn')?.addEventListener('click', async () => {
      const auth = await requirePin('新增折價券');
      if (!auth.ok) return;
      const name = mountEl.querySelector('#cpnStoreIn').value.trim();
      if (!name) return alert('請輸入店家名稱');
      const custom = getStoredList('coupons_custom', []);
      custom.unshift({
        id: `cpn-${Date.now()}`,
        name,
        cat: mountEl.querySelector('#cpnCatIn').value.trim() || '自訂優惠',
        deal: mountEl.querySelector('#cpnDiscountIn').value.trim() || '免稅 / 折扣優惠',
        area: 'tokyo',
        link: mountEl.querySelector('#cpnUrlIn').value.trim(),
        tip: mountEl.querySelector('#cpnNoteIn').value.trim(),
        img: []
      });
      setStoredList('coupons_custom', custom);
      renderShell();
    });
    mountEl.querySelector('#cpnExportJsonBtn')?.addEventListener('click', () => {
      mountEl.querySelector('#cpnExportMenuPop')?.classList.add('hidden');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(allCoupons(), null, 2)], { type: 'application/json' }));
      a.download = 'coupons-backup.json';
      a.click();
    });
    mountEl.querySelector('#cpnExportCsvBtn')?.addEventListener('click', () => {
      mountEl.querySelector('#cpnExportMenuPop')?.classList.add('hidden');
      const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = ['name,cat,area,deal,end,stores,cond,how,tip', ...allCoupons().map((c) => [c.name, c.cat, c.area, c.deal, c.end, c.stores, c.cond, c.how, c.tip].map(escCsv).join(','))].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'coupons-backup.csv';
      a.click();
    });
    mountEl.querySelector('#cpnImportBtn')?.addEventListener('click', async () => {
      const auth = await requirePin('匯入折價券資料包');
      if (!auth.ok) return;
      const raw = window.prompt('請貼上折價券 JSON 陣列（欄位含 name,cat,deal,tip）：');
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        const arr = Array.isArray(parsed) ? parsed : (parsed.coupons || []);
        if (!arr.length) return alert('未解析到有效折價券');
        const custom = getStoredList('coupons_custom', []);
        setStoredList('coupons_custom', [...arr, ...custom]);
        renderShell();
      } catch (err) {
        alert(`匯入失敗：${err.message}`);
      }
    });

    renderGridOnly();
  };

  renderShell();
}

/* ============================================================================
 * 階段 5：旅途工具箱（四大微模組）
 * ========================================================================== */
export function renderToolkitTab(mountEl, cacheData, settings) {
  const readOnly = isReadOnlyMode();
  const availableSubtabs = [
    { id: 'packing', label: '🧳 行前與行李', show: isMicroVisible(settings, 'toolkit', 'packing') },
    { id: 'finance', label: '💴 旅費與分攤', show: isMicroVisible(settings, 'toolkit', 'finance') },
    { id: 'shopping', label: '🛍️ 採購清單', show: isMicroVisible(settings, 'toolkit', 'shopping') },
    { id: 'cards', label: '🪪 旅途大字卡', show: isMicroVisible(settings, 'toolkit', 'cards') },
    { id: 'schoolCal', label: '🏫 學校行事曆', show: true }
  ].filter((t) => t.show);

  if (!availableSubtabs.length) {
    mountEl.innerHTML = `<div class="card"><p class="muted">目前工具箱內所有子模塊皆已隱藏，請於右上角 ⚙️ 設定抽屜開啟。</p></div>`;
    return;
  }

  let activeSub = localStorage.getItem('life_toolkit_subtab') || availableSubtabs[0].id;
  if (!availableSubtabs.some((t) => t.id === activeSub)) activeSub = availableSubtabs[0].id;
  let packingToast = '';
  let finCur = 'JPY';
  let finCat = '餐飲';
  let finPayer = 'Wayne';
  let finSplitType = 'equal'; // 'equal' | 'exact'
  let finParticipants = null; // Set<string> or null (all members)
  let finDraftTitle = '';
  let finDraftAmt = '';
  let finFormOpen = true;
  let finFxOpen = false;
  let finSettleCur = localStorage.getItem('life_finance_settle_cur') || 'TWD';

  const render = () => {
    localStorage.setItem('life_toolkit_subtab', activeSub);
    const navHtml = `
      <div class="card" style="margin-bottom:10px;padding:10px 12px">
        <div class="chips">
          ${availableSubtabs.map((t) => `<button type="button" class="sr-btn chip tk-sub-btn ${t.id === activeSub ? 'active' : ''}" data-sub="${t.id}">${t.label}</button>`).join('')}
        </div>
      </div>`;

    let bodyHtml = '';
    if (activeSub === 'packing') bodyHtml = buildPackingHtml(readOnly, packingToast);
    else if (activeSub === 'finance') bodyHtml = buildFinanceHtml(readOnly, { finCur, finCat, finPayer, finSplitType, finParticipants, finDraftTitle, finDraftAmt, finFormOpen, finFxOpen, finSettleCur });
    else if (activeSub === 'shopping') bodyHtml = buildShoppingHtml(readOnly);
    else if (activeSub === 'cards') bodyHtml = buildCardsHtml(readOnly);
    else if (activeSub === 'schoolCal') {
      const yr = localStorage.getItem('life_sas_cal_year') || '2026-27';
      const kindFilter = localStorage.getItem('life_sas_cal_kind') || 'all';
      const rawSasView = localStorage.getItem('life_sas_cal_view') || 'list';
      const sasViewMode = rawSasView === 'pdf' ? 'pdf' : (rawSasView === 'calendar' ? 'calendar' : 'list');
      const cal = SAS_CALENDARS[yr] || SAS_CALENDARS['2026-27'];
      const pdfRel = yr === '2027-28' ? './docs/sas-2027-28.pdf' : './docs/sas-2026-27.pdf';
      const kindLabels = { all: '全部', holiday: '假期', break: '長假', inservice: '師資進修', conf: '家長會', late: '晚到', early: '早退', event: '活動' };
      const rows = cal.events.filter((ev) => kindFilter === 'all' || ev.kind === kindFilter);
      const badgeColors = {
        holiday: '#0f172a', break: '#991b1b', inservice: '#0e7490', conf: '#7c2d12',
        late: '#d97706', early: '#ca8a04', milestone: '#15803d', event: '#4f46e5', orientation: '#0d9488'
      };
      const defaultMonth = yr === '2027-28' ? '2027-08' : '2026-12';
      let calMonth = localStorage.getItem(`life_sas_cal_month_${yr}`) || defaultMonth;
      if (!/^\d{4}-\d{2}$/.test(calMonth)) calMonth = defaultMonth;
      const buildSasCalendarGridHtml = () => {
        const [yy, mm] = calMonth.split('-').map(Number);
        const firstDay = new Date(yy, mm - 1, 1);
        const startDow = firstDay.getDay();
        const daysInMonth = new Date(yy, mm, 0).getDate();
        const cells = [];
        for (let i = 0; i < startDow; i += 1) cells.push('<div class="mcal-cell is-empty"></div>');
        for (let d = 1; d <= daysInMonth; d += 1) {
          const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const matched = rows.filter((ev) => iso >= ev.start && iso <= ev.end);
          const hasNoSchool = matched.some((ev) => ev.noSchool);
          const pills = matched.slice(0, 2).map((ev) => `<span style="display:block;font-size:9.5px;line-height:1.25;padding:1px 4px;border-radius:4px;background:${badgeColors[ev.kind] || '#4f46e5'};color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px" title="${esc(ev.label)}">${esc(ev.label)}</span>`).join('');
          const more = matched.length > 2 ? `<span style="display:block;font-size:9px;opacity:.75;margin-top:1px">+${matched.length - 2}</span>` : '';
          cells.push(`<div class="mcal-cell" style="min-height:54px;padding:4px;border-radius:8px;border:1px solid var(--line);background:${hasNoSchool ? 'rgba(220,38,38,0.12)' : 'rgba(15,23,42,0.03)'};overflow:hidden"><div class="mono" style="font-size:11px;font-weight:800;${hasNoSchool ? 'color:#ef4444' : ''}">${d}</div>${pills}${more}</div>`);
        }
        return `
          <div style="display:grid;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <button type="button" class="sr-btn" id="sasCalPrevBtn">◀ 上個月</button>
              <strong class="mono" style="font-size:14px">${yy} / ${String(mm).padStart(2, '0')}</strong>
              <button type="button" class="sr-btn" id="sasCalNextBtn">下個月 ▶</button>
            </div>
            <div class="chips">
              ${Object.entries(kindLabels).map(([k, lbl]) => `<button type="button" class="sr-btn chip sas-kind-btn ${k === kindFilter ? 'active' : ''}" data-sas-kind="${k}">${lbl}</button>`).join('')}
            </div>
            <div class="mcal-grid mcal-dow"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
            <div class="mcal-grid">${cells.join('')}</div>
          </div>`;
      };
      bodyHtml = `
        <section class="card" style="display:grid;gap:10px;padding:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div>
              <h3 style="margin:0;font-size:16px">🏫 Singapore American School 行事曆</h3>
              <div class="muted" style="font-size:11.5px;margin-top:2px">${esc(cal.label)}（${esc(cal.updated)}）· 供查閱及輔助判斷上課日／課後活動</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${Object.keys(SAS_CALENDARS).map((k) => `<button type="button" class="sr-btn sas-yr-btn ${k === yr ? 'active' : ''}" data-sas-yr="${k}">${esc(SAS_CALENDARS[k].label)}</button>`).join('')}
              <button type="button" class="sr-btn sas-view-btn ${sasViewMode === 'calendar' ? 'active' : ''}" data-sas-view="calendar">📅 日曆</button>
              <button type="button" class="sr-btn sas-view-btn ${sasViewMode === 'list' ? 'active' : ''}" data-sas-view="list">☰ 條列</button>
              <button type="button" class="sr-btn sas-view-btn ${sasViewMode === 'pdf' ? 'active' : ''}" data-sas-view="pdf">📄 原版 PDF</button>
              <a class="sr-btn" href="${pdfRel}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">↗ 另開 PDF</a>
            </div>
          </div>
          ${sasViewMode === 'pdf' ? `
            <div style="display:grid;gap:8px">
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                <a class="btn primary" href="${pdfRel}" target="_blank" rel="noopener noreferrer">↗ 新視窗開啟 ${esc(cal.label)} PDF</a>
                <label class="sr-btn" style="cursor:pointer">📂 開啟本機 PDF 檔<input type="file" id="sasLocalPdfIn" accept="application/pdf" style="display:none" /></label>
                <span class="muted" style="font-size:11.5px">（將 PDF 放進 <code>docs/sas-${yr}.pdf</code> 即可離線永久內嵌）</span>
              </div>
              <div id="sasPdfMissingNotice" class="hidden" style="padding:18px;border-radius:12px;border:1px dashed var(--line-strong);background:rgba(15,23,42,0.04);font-size:13px;line-height:1.6">
                <strong>📭 尚未放入離線原版 PDF 檔</strong><br>
                請將檔案放到 <code>life-travel-engine/docs/sas-${yr}.pdf</code>，或直接點上方「<strong>📂 開啟本機 PDF 檔</strong>」立即預覽；亦可切回「<strong>📅 日曆</strong>」或「<strong>☰ 條列</strong>」查閱已完整建檔的假期、長假與進修日。
              </div>
              <iframe id="sasPdfFrame" src="${pdfRel}" title="SAS ${esc(cal.label)} PDF" style="width:100%;height:70vh;border:1px solid var(--line-strong);border-radius:12px;background:#f8fafc"></iframe>
            </div>
          ` : sasViewMode === 'calendar' ? buildSasCalendarGridHtml() : `
            <div class="chips">
              ${Object.entries(kindLabels).map(([k, lbl]) => `<button type="button" class="sr-btn chip sas-kind-btn ${k === kindFilter ? 'active' : ''}" data-sas-kind="${k}">${lbl}</button>`).join('')}
            </div>
            <div style="display:grid;gap:6px">
              ${rows.map((ev) => `
                <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:rgba(15,23,42,0.04);border-left:4px solid ${badgeColors[ev.kind] || '#64748b'}">
                  <span class="mono" style="font-size:12px;font-weight:800;white-space:nowrap;min-width:118px">${esc(ev.start === ev.end ? ev.start.slice(5) : `${ev.start.slice(5)} ~ ${ev.end.slice(5)}`)}</span>
                  <span style="flex:1;font-size:13px;font-weight:600">${esc(ev.label)}</span>
                  ${ev.noSchool ? '<span style="font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:#fee2e2;color:#991b1b;white-space:nowrap">停課</span>' : ''}
                </div>
              `).join('')}
            </div>
          `}
        </section>`;
    }

    mountEl.innerHTML = navHtml + bodyHtml;

    mountEl.querySelectorAll('.tk-sub-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSub = btn.dataset.sub;
        packingToast = '';
        render();
      });
    });

    if (activeSub === 'packing') bindPackingEvents(mountEl, render, readOnly, (msg) => { packingToast = msg; });
    else if (activeSub === 'finance') bindFinanceEvents(mountEl, render, readOnly, {
      getState: () => ({ finCur, finCat, finPayer, finSplitType, finParticipants, finDraftTitle, finDraftAmt }),
      setCur: (v) => { finCur = v; },
      setCat: (v) => { finCat = v; },
      setPayer: (v) => { finPayer = v; },
      setSplitType: (v) => { finSplitType = v; },
      setParticipants: (v) => { finParticipants = v; },
      setDraftTitle: (v) => { finDraftTitle = v; },
      setDraftAmt: (v) => { finDraftAmt = v; },
      setFormOpen: (v) => { finFormOpen = v; },
      setFxOpen: (v) => { finFxOpen = v; },
      setSettleCur: (v) => { finSettleCur = v; localStorage.setItem('life_finance_settle_cur', v); }
    });
    else if (activeSub === 'shopping') bindShoppingEvents(mountEl, render, readOnly);
    else if (activeSub === 'cards') bindCardsEvents(mountEl, render, readOnly);
    else if (activeSub === 'schoolCal') {
      mountEl.querySelectorAll('.sas-yr-btn').forEach((b) => b.addEventListener('click', () => {
        localStorage.setItem('life_sas_cal_year', b.dataset.sasYr);
        render();
      }));
      mountEl.querySelectorAll('.sas-view-btn').forEach((b) => b.addEventListener('click', () => {
        localStorage.setItem('life_sas_cal_view', b.dataset.sasView);
        render();
      }));
      mountEl.querySelectorAll('.sas-kind-btn').forEach((b) => b.addEventListener('click', () => {
        localStorage.setItem('life_sas_cal_kind', b.dataset.sasKind);
        render();
      }));
      const shiftSasMonth = (delta) => {
        const yr = localStorage.getItem('life_sas_cal_year') || '2026-27';
        const fallback = yr === '2027-28' ? '2027-08' : '2026-12';
        const cur = localStorage.getItem(`life_sas_cal_month_${yr}`) || fallback;
        const [yy, mm] = cur.split('-').map(Number);
        const d = new Date(yy, mm - 1 + delta, 1);
        const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        localStorage.setItem(`life_sas_cal_month_${yr}`, next);
        render();
      };
      mountEl.querySelector('#sasCalPrevBtn')?.addEventListener('click', () => shiftSasMonth(-1));
      mountEl.querySelector('#sasCalNextBtn')?.addEventListener('click', () => shiftSasMonth(1));
      const pdfFrame = mountEl.querySelector('#sasPdfFrame');
      const pdfNotice = mountEl.querySelector('#sasPdfMissingNotice');
      if (pdfFrame && pdfFrame.getAttribute('src')?.startsWith('./docs/')) {
        fetch(pdfFrame.getAttribute('src'), { method: 'HEAD' }).then((r) => {
          if (!r.ok) {
            pdfFrame.classList.add('hidden');
            pdfNotice?.classList.remove('hidden');
          }
        }).catch(() => {
          pdfFrame.classList.add('hidden');
          pdfNotice?.classList.remove('hidden');
        });
      }
      mountEl.querySelector('#sasLocalPdfIn')?.addEventListener('change', (e) => {
        const f = e.target.files?.[0];
        if (f && pdfFrame) {
          pdfNotice?.classList.add('hidden');
          pdfFrame.classList.remove('hidden');
          pdfFrame.src = URL.createObjectURL(f);
        }
      });
    }
  };

  render();
}

function buildPackingHtml(readOnly, toastMsg = '') {
  const st = loadPackingState();
  const done = st.items.filter((i) => i.checked).length;
  const pct = st.items.length ? Math.round((done / st.items.length) * 100) : 0;
  return `
    <div class="card" style="padding:14px;display:grid;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <h3 style="margin:0;font-size:16px">🧳 行前與行李檢查表</h3>
          <div class="muted" style="font-size:12px">已完成 ${done} / ${st.items.length} 項（${pct}%）${toastMsg ? ` · <strong style="color:#10b981">${esc(toastMsg)}</strong>` : ''}</div>
        </div>
        ${!readOnly ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span class="muted" style="font-size:11.5px;font-weight:700">一鍵套用範本：</span>
            <button type="button" class="sr-btn pk-tpl-btn" data-tpl="ski">❄️ 雪季</button>
            <button type="button" class="sr-btn pk-tpl-btn" data-tpl="family">👨‍👩‍👧 親子</button>
            <button type="button" class="sr-btn pk-tpl-btn" data-tpl="drive">🚗 自駕</button>
            <button type="button" class="sr-btn pk-tpl-btn" data-tpl="business">💼 商務</button>
          </div>
        ` : ''}
      </div>
      <div style="height:8px;border-radius:9999px;background:rgba(15,23,42,0.12);overflow:hidden">
        <div style="height:100%;width:${pct}%;background:#10b981;transition:width .2s"></div>
      </div>
      ${!readOnly ? `
        <div style="display:flex;gap:6px">
          <input id="pkNewInput" type="text" placeholder="輸入自訂打包項目（如：滑雪護膝）" style="flex:1;padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
          <button type="button" id="pkAddBtn" class="sr-btn active">＋ 加入</button>
        </div>
      ` : ''}
      <div style="display:grid;gap:6px">
        ${st.items.map((item) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:14px;background:rgba(15,23,42,0.05);${item.checked ? 'opacity:0.55;text-decoration:line-through' : ''}">
            <div class="pk-row-toggle" data-id="${esc(item.id)}" style="display:flex;align-items:center;gap:10px;font-size:13.5px;cursor:pointer;flex:1">
              <input type="checkbox" class="pk-cb" data-id="${esc(item.id)}" ${item.checked ? 'checked' : ''} ${readOnly ? 'disabled' : ''} style="width:20px;height:20px;flex-shrink:0" />
              <span><small class="tag">${esc(item.group || '裝備')}</small> ${esc(item.name)}</span>
            </div>
            ${!readOnly ? `<button type="button" class="sr-btn pk-del-btn" data-id="${esc(item.id)}" style="padding:3px 9px">✕</button>` : ''}
          </div>
        `).join('')}
      </div>
    </div>

    <div class="card" style="padding:14px;margin-top:10px;display:grid;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
        <h3 style="margin:0;font-size:15px">📄 行程憑證夾</h3>
        <span class="muted" style="font-size:11.5px">點擊「檢視憑證」可直接於站內開啟（附返回按鈕）</span>
      </div>
      ${(st.docs || DEFAULT_DOCS_CHECKLIST).map((d) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;border-radius:14px;background:rgba(15,23,42,0.05);font-size:13px">
          <div style="flex:1;min-width:180px">
            <strong>${esc(d.label)}</strong>
            ${d.summary ? `<div class="muted" style="font-size:11.5px;margin-top:2px">${esc(d.summary)}</div>` : ''}
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <button type="button" class="btn booking doc-view-btn" data-id="${esc(d.id)}" style="padding:5px 11px;font-size:12px">👁️ 檢視憑證</button>
            <button type="button" class="sr-btn doc-toggle-btn ${d.status === 'ready' ? 'active' : ''}" data-id="${esc(d.id)}" ${readOnly ? 'disabled' : ''}>
              ${d.status === 'ready' ? '✅ 已備妥' : '⏳ 待補齊'}
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function bindPackingEvents(mountEl, rerender, readOnly, setToast) {
  const stNow = loadPackingState();
  mountEl.querySelectorAll('.doc-view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = (stNow.docs || DEFAULT_DOCS_CHECKLIST).find((x) => x.id === btn.dataset.id);
      if (!d) return;
      if (d.url) {
        openInAppViewer({ title: d.label, url: d.url });
      } else {
        openFullscreenModal({
          title: d.label,
          subtitle: d.status === 'ready' ? '✅ 已備妥憑證' : '⏳ 待補齊憑證',
          bigText: d.summary || d.label,
          subText: '此為測試憑證預覽卡，實際出發前可貼上 PDF 或訂房憑證連結。'
        });
      }
    });
  });

  if (readOnly) return;
  const toggleItem = (id) => {
    const st = loadPackingState();
    const target = st.items.find((i) => i.id === id);
    if (target) target.checked = !target.checked;
    setStoredList('packing', st);
    rerender();
  };
  mountEl.querySelectorAll('.pk-cb').forEach((cb) => {
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', () => {
      const st = loadPackingState();
      const target = st.items.find((i) => i.id === cb.dataset.id);
      if (target) target.checked = cb.checked;
      setStoredList('packing', st);
      rerender();
    });
  });
  mountEl.querySelectorAll('.pk-row-toggle').forEach((row) => {
    row.addEventListener('click', () => toggleItem(row.dataset.id));
  });
  mountEl.querySelectorAll('.pk-del-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const st = loadPackingState();
      st.items = st.items.filter((i) => i.id !== btn.dataset.id);
      setStoredList('packing', st);
      rerender();
    });
  });
  mountEl.querySelector('#pkAddBtn')?.addEventListener('click', () => {
    const val = mountEl.querySelector('#pkNewInput').value.trim();
    if (!val) return;
    const st = loadPackingState();
    st.items.unshift({ id: `pk-${Date.now()}`, group: '自訂項目', name: val, checked: false });
    setStoredList('packing', st);
    setToast(`已新增「${val}」`);
    rerender();
  });
  mountEl.querySelectorAll('.pk-tpl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = PACKING_TEMPLATES[btn.dataset.tpl];
      if (!tpl) return;
      const st = loadPackingState();
      const existingNames = new Set(st.items.map((i) => i.name));
      let added = 0;
      tpl.items.forEach((t) => {
        if (!existingNames.has(t.name)) {
          st.items.push({ ...t, id: `${t.id}-${Date.now()}-${added}` });
          added += 1;
        }
      });
      setStoredList('packing', st);
      setToast(added > 0 ? `已加入「${tpl.label}」範本 ${added} 項` : `「${tpl.label}」範本項目皆已在清單中`);
      rerender();
    });
  });
  mountEl.querySelectorAll('.doc-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = loadPackingState();
      const d = (st.docs || []).find((x) => x.id === btn.dataset.id);
      if (d) d.status = d.status === 'ready' ? 'pending' : 'ready';
      setStoredList('packing', st);
      rerender();
    });
  });
}

function loadFinanceMembers() {
  try {
    const raw = JSON.parse(localStorage.getItem('life_finance_members_v2') || 'null');
    if (Array.isArray(raw) && raw.length) return raw;
  } catch {}
  const def = ['Wayne', 'Tammy'];
  localStorage.setItem('life_finance_members_v2', JSON.stringify(def));
  return def;
}

function saveFinanceMembers(list) {
  localStorage.setItem('life_finance_members_v2', JSON.stringify(list));
}

function computeSplitwiseBalances(expenses, members, toTwd) {
  const paid = {};
  const owed = {};
  const paidByCur = {};
  const splitByCur = {};
  const ensureMember = (m) => {
    if (!(m in paid)) paid[m] = 0;
    if (!(m in owed)) owed[m] = 0;
    if (!paidByCur[m]) paidByCur[m] = {};
    if (!splitByCur[m]) splitByCur[m] = {};
  };
  members.forEach(ensureMember);

  expenses.forEach((ex) => {
    const cur = ex.currency || 'JPY';
    const rawAmt = Number(ex.amount || 0);
    const twd = toTwd(ex);
    const payer = ex.payer === 'wayne' ? 'Wayne' : ex.payer === 'tammy' ? 'Tammy' : (ex.payer || members[0] || 'Wayne');
    ensureMember(payer);
    paid[payer] += twd;
    paidByCur[payer][cur] = (paidByCur[payer][cur] || 0) + rawAmt;

    if (ex.exactShares && typeof ex.exactShares === 'object' && Object.keys(ex.exactShares).length) {
      const rate = rawAmt > 0 ? twd / rawAmt : 1;
      Object.entries(ex.exactShares).forEach(([m, shareAmt]) => {
        ensureMember(m);
        const sVal = Number(shareAmt || 0);
        owed[m] += sVal * rate;
        splitByCur[m][cur] = (splitByCur[m][cur] || 0) + sVal;
      });
    } else {
      const parts = Array.isArray(ex.participants) && ex.participants.length ? ex.participants : members;
      const eachTwd = parts.length ? twd / parts.length : twd;
      const eachRaw = parts.length ? rawAmt / parts.length : rawAmt;
      parts.forEach((m) => {
        ensureMember(m);
        owed[m] += eachTwd;
        splitByCur[m][cur] = (splitByCur[m][cur] || 0) + eachRaw;
      });
    }
  });

  const allNames = Array.from(new Set([...members, ...Object.keys(paid), ...Object.keys(owed)]));
  const fmtCurMap = (map) => {
    const entries = Object.entries(map || {}).filter(([, v]) => v > 0.005);
    if (!entries.length) return '0';
    return entries.map(([c, v]) => `${c} ${(c === 'TWD' || c === 'JPY' ? Math.round(v) : Number(v.toFixed(2))).toLocaleString()}`).join(' ＋ ');
  };

  const net = allNames.map((name) => ({
    name,
    paid: Math.round(paid[name] || 0),
    owed: Math.round(owed[name] || 0),
    paidOrigText: fmtCurMap(paidByCur[name]),
    splitOrigText: fmtCurMap(splitByCur[name]),
    balance: Math.round((paid[name] || 0) - (owed[name] || 0))
  }));

  const debtors = net.filter((x) => x.balance < -1).map((x) => ({ name: x.name, amt: -x.balance })).sort((a, b) => b.amt - a.amt);
  const creditors = net.filter((x) => x.balance > 1).map((x) => ({ name: x.name, amt: x.balance })).sort((a, b) => b.amt - a.amt);
  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const payAmt = Math.min(debtors[i].amt, creditors[j].amt);
    if (payAmt >= 1) {
      transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(payAmt) });
    }
    debtors[i].amt -= payAmt;
    creditors[j].amt -= payAmt;
    if (debtors[i].amt < 1) i += 1;
    if (creditors[j].amt < 1) j += 1;
  }
  return { net, transfers };
}

function buildFinanceHtml(readOnly, { finCur, finCat, finPayer, finSplitType, finParticipants, finDraftTitle = '', finDraftAmt = '', finFormOpen = true, finFxOpen = false, finSettleCur = 'TWD' }) {
  const expenses = getStoredList('expenses', []);
  const members = loadFinanceMembers();
  const activePayer = members.includes(finPayer) ? finPayer : members[0];
  const activeParts = finParticipants instanceof Set && finParticipants.size ? finParticipants : new Set(members);
  const ledgerMode = localStorage.getItem('life_finance_ledger_mode') || 'group';
  const ratesToTwd = { TWD: 1, JPY: Number(localStorage.getItem('life_finance_jpy_rate') || 0.215), USD: 32.5, SGD: 24.2 };
  const toTwd = (ex) => Number(ex.amount || 0) * (ratesToTwd[ex.currency] || ratesToTwd.JPY);
  const fromTwd = (twd, cur) => {
    const val = twd / (ratesToTwd[cur] || 1);
    return cur === 'TWD' || cur === 'JPY' ? Math.round(val) : Number(val.toFixed(2));
  };
  const fmtMoney = (twd, cur) => `${cur} ${fromTwd(twd, cur).toLocaleString()}`;

  // 各原幣別獨立加總（不強制先換算）
  const totalsByCurrency = {};
  expenses.forEach((e) => {
    const c = e.currency || 'JPY';
    totalsByCurrency[c] = (totalsByCurrency[c] || 0) + Number(e.amount || 0);
  });
  const origSummaryStr = Object.entries(totalsByCurrency).length
    ? Object.entries(totalsByCurrency).map(([c, amt]) => `${c} ${Number(amt).toLocaleString()}`).join(' ＋ ')
    : '尚無支出';

  const totalTwd = Math.round(expenses.reduce((s, e) => s + toTwd(e), 0));
  const { net, transfers } = computeSplitwiseBalances(expenses, members, toTwd);
  const curOpts = ['JPY', 'TWD', 'USD', 'SGD'];
  const catOpts = ['餐飲', '交通', '住宿', '雪票教練', '購物', '其他'];
  const catColors = { '餐飲': '#ea580c', '交通': '#0d9488', '住宿': '#7c3aed', '雪票教練': '#0284c7', '購物': '#db2777', '其他': '#64748b' };

  const byCat = {};
  expenses.forEach((e) => {
    const c = e.category || '其他';
    byCat[c] = (byCat[c] || 0) + Math.round(toTwd(e));
  });
  const catBreakdown = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  const byDate = new Map();
  expenses.forEach((ex) => {
    const d = (ex.createdAt || '').slice(0, 10) || '未定日期';
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d).push(ex);
  });

  return `
    <div class="card" style="padding:12px 14px;margin-bottom:10px">
      <button type="button" id="toolkitFxToggleBtn" class="sr-btn" style="width:100%;display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:14px">
        <span>💱 多幣別即時速算</span>
        <span>${finFxOpen ? '▲ 收合' : '▼ 展開'}</span>
      </button>
      <div id="toolkitFxHost" class="${finFxOpen ? '' : 'hidden'}" style="margin-top:10px"></div>
    </div>

    <div class="card" style="padding:14px;display:grid;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <h3 style="margin:0;font-size:16px">💴 旅費彙整報表與分攤</h3>
          <div class="muted" style="font-size:12.5px;margin-top:2px">各幣別加總：<strong>${esc(origSummaryStr)}</strong> · 共 ${expenses.length} 筆</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <button type="button" class="sr-btn fin-ledger-btn ${ledgerMode === 'group' ? 'active' : ''}" data-lmode="group">👥 朋友分攤</button>
          <button type="button" class="sr-btn fin-ledger-btn ${ledgerMode === 'family' ? 'active' : ''}" data-lmode="family">🏠 家庭記帳</button>
          <button type="button" id="finExportBtn" class="sr-btn">📊 匯出 CSV</button>
        </div>
      </div>

      ${!readOnly ? `
        <div style="display:grid;gap:8px">
          <button type="button" id="finToggleFormBtn" class="sr-btn" style="justify-content:center;font-weight:800">${finFormOpen ? '▲ 收合記帳輸入欄' : '＋ 展開記帳輸入欄'}</button>
          ${finFormOpen ? `
            <div style="display:grid;gap:8px;padding:12px;border-radius:16px;background:rgba(14,165,233,0.08)">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
                <input id="finTitleIn" type="text" value="${esc(finDraftTitle)}" placeholder="支出項目（如 燒肉聚餐 / 包車）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
                <input id="finAmtIn" type="text" inputmode="decimal" value="${esc(finDraftAmt)}" placeholder="輸入金額（如 18000）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                <span class="muted" style="font-size:11.5px;font-weight:700">幣別：</span>
                ${curOpts.map((c) => `<button type="button" class="sr-btn fin-cur-pick ${finCur === c ? 'active' : ''}" data-val="${c}">${c}</button>`).join('')}
                <span class="muted" style="font-size:11.5px;font-weight:700;margin-left:6px">分類：</span>
                ${catOpts.map((c) => `<button type="button" class="sr-btn fin-cat-pick ${finCat === c ? 'active' : ''}" data-val="${c}">${c}</button>`).join('')}
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                <span class="muted" style="font-size:11.5px;font-weight:700">誰先墊付：</span>
                ${members.map((p) => `<button type="button" class="sr-btn fin-payer-pick ${activePayer === p ? 'active' : ''}" data-val="${esc(p)}">${esc(p)}</button>`).join('')}
                <button type="button" id="finQuickAddPayerBtn" class="sr-btn">＋ 新增墊付人</button>
              </div>
              ${ledgerMode === 'group' ? `
                <div style="display:grid;gap:6px;padding-top:4px;border-top:1px dashed rgba(15,23,42,0.12)">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                    <span class="muted" style="font-size:11.5px;font-weight:700">分攤方式：</span>
                    <button type="button" class="sr-btn fin-stype-pick ${finSplitType === 'equal' ? 'active' : ''}" data-val="equal">均分（可選參與者）</button>
                    <button type="button" class="sr-btn fin-stype-pick ${finSplitType === 'exact' ? 'active' : ''}" data-val="exact">✍️ 自訂每人金額</button>
                  </div>
                  ${finSplitType === 'equal' ? `
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                      <span class="muted" style="font-size:11.5px;font-weight:700">參與分攤：</span>
                      ${members.map((m) => `<button type="button" class="sr-btn fin-part-toggle ${activeParts.has(m) ? 'active' : ''}" data-name="${esc(m)}">${activeParts.has(m) ? '✓ ' : ''}${esc(m)}</button>`).join('')}
                    </div>
                  ` : `
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px">
                      ${members.map((m) => `
                        <div style="display:grid;gap:3px;font-size:11.5px;font-weight:700">
                          <span>${esc(m)} 分攤（${finCur}）</span>
                          <input type="text" inputmode="decimal" class="fin-exact-in" data-member="${esc(m)}" placeholder="輸入金額" style="padding:6px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
                        </div>
                      `).join('')}
                    </div>
                  `}
                </div>
              ` : ''}
              <div style="display:flex;justify-content:flex-end">
                <button type="button" id="finAddBtn" class="btn primary">✓ 儲存支出並更新報表</button>
              </div>
            </div>
          ` : ''}
        </div>
      ` : ''}

      ${expenses.length ? `
        <div style="padding:12px;border-radius:16px;background:rgba(15,23,42,0.04);display:grid;gap:10px">
          <div style="font-size:12.5px;font-weight:800">📊 分類花費佔比報表（依 ${esc(finSettleCur)} 估算）</div>
          <div style="display:flex;height:10px;border-radius:9999px;overflow:hidden;background:rgba(15,23,42,0.1)">
            ${catBreakdown.map(([c, amt]) => `<div style="width:${totalTwd ? Math.max(4, Math.round((amt / totalTwd) * 100)) : 0}%;background:${catColors[c] || '#0284c7'}"></div>`).join('')}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12px">
            ${catBreakdown.map(([c, amt]) => `<span class="tag" style="border-left:3px solid ${catColors[c] || '#0284c7'}">${esc(c)} ${fmtMoney(amt, finSettleCur)} (${totalTwd ? Math.round((amt / totalTwd) * 100) : 0}%)</span>`).join('')}
          </div>
        </div>
      ` : ''}

      ${ledgerMode === 'group' ? `
        <div style="padding:10px 12px;border-radius:14px;background:rgba(15,23,42,0.05);display:grid;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
            <span style="font-size:12.5px;font-weight:800">👥 參與旅伴名單</span>
            ${!readOnly ? `
              <div style="display:flex;gap:6px">
                <input id="finNewMemberIn" type="text" placeholder="新增朋友（如 Kevin）" style="width:145px;padding:5px 10px;border-radius:9999px;border:1px solid #cbd5e1;font-size:12px" />
                <button type="button" id="finAddMemberBtn" class="sr-btn active">＋ 加入</button>
              </div>
            ` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${members.map((m) => `
              <span class="tag" style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px">
                <strong>${esc(m)}</strong>
                ${!readOnly && members.length > 1 ? `<button type="button" class="fin-rm-member" data-name="${esc(m)}" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 2px;font-weight:800" title="移除">✕</button>` : ''}
              </span>`).join('')}
          </div>
        </div>

        ${expenses.length ? `
          <div style="padding:12px;border-radius:16px;background:rgba(16,185,129,0.09);border:1px solid rgba(16,185,129,0.3);display:grid;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
              <span style="font-size:13px;font-weight:800">⚖️ 最終結算報表（可自選結算幣別）</span>
              <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">
                ${curOpts.map((c) => `<button type="button" class="sr-btn fin-settle-cur-btn ${finSettleCur === c ? 'active' : ''}" data-scur="${c}" style="padding:3px 9px;font-size:11.5px">${c}</button>`).join('')}
                <button type="button" id="finCopySettleBtn" class="sr-btn active">📋 複製貼 LINE</button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px">
              ${net.map((n) => `
                <div style="padding:9px 11px;border-radius:12px;background:rgba(255,255,255,0.82);color:#0f172a;font-size:12px;display:grid;gap:3px">
                  <div style="font-weight:900;font-size:13px">${esc(n.name)}</div>
                  <div style="opacity:.85">已墊：<strong>${esc(n.paidOrigText)}</strong></div>
                  <div style="opacity:.85">應攤：<strong>${esc(n.splitOrigText)}</strong></div>
                  <div style="font-weight:900;margin-top:2px;color:${n.balance >= 0 ? '#059669' : '#dc2626'}">${n.balance >= 0 ? `清算應收 +${fmtMoney(n.balance, finSettleCur)}` : `清算應付 -${fmtMoney(Math.abs(n.balance), finSettleCur)}`}</div>
                </div>`).join('')}
            </div>
            ${transfers.length ? transfers.map((t) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;border-radius:12px;background:rgba(255,255,255,0.75);color:#0f172a;font-size:13px;font-weight:700">
                <span>👉 ${esc(t.from)} 應轉給 ${esc(t.to)}：<strong style="color:#059669">${fmtMoney(t.amount, finSettleCur)}</strong></span>
                ${!readOnly ? `<button type="button" class="sr-btn fin-settle-btn" data-from="${esc(t.from)}" data-to="${esc(t.to)}" data-amt="${t.amount}">✓ 標記已結清</button>` : ''}
              </div>
            `).join('') : '<div style="font-size:12.5px;font-weight:700;color:#059669">✅ 目前所有成員帳目已結清！</div>'}
          </div>
        ` : ''}
      ` : ''}

      <div style="display:grid;gap:10px">
        ${expenses.length ? Array.from(byDate.entries()).map(([dateStr, dayList]) => `
          <div style="display:grid;gap:6px">
            <div class="mono muted" style="font-size:11.5px;font-weight:800;padding-left:4px">📅 ${esc(dateStr)}</div>
            ${dayList.map((ex) => {
              const p = ex.payer === 'wayne' ? 'Wayne' : ex.payer === 'tammy' ? 'Tammy' : ex.payer;
              const shareDesc = ex.exactShares
                ? Object.entries(ex.exactShares).map(([k, v]) => `${k}:${v}`).join(' / ')
                : (Array.isArray(ex.participants) && ex.participants.length ? `分攤：${ex.participants.join('、')}` : '全員均分');
              return `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 12px;border-radius:12px;background:rgba(15,23,42,0.05);font-size:13px">
                  <div>
                    <strong>${esc(ex.title)}</strong>
                    <span class="tag">${esc(ex.category)}</span>
                    <span class="tag">${esc(p)} 墊付</span>
                    <div class="muted" style="font-size:11px;margin-top:2px">${esc(shareDesc)}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;text-align:right">
                    <strong class="mono">${esc(ex.currency)} ${Number(ex.amount).toLocaleString()}</strong>
                    ${!readOnly ? `<button type="button" class="sr-btn fin-del-btn" data-id="${esc(ex.id)}">✕</button>` : ''}
                  </div>
                </div>`;
            }).join('')}
          </div>
        `).join('') : '<p class="muted" style="margin:4px 0">上方可直接輸入支出，儲存後自動顯示各幣別加總與分攤結算報表。</p>'}
      </div>
    </div>
  `;
}

function bindFinanceEvents(mountEl, rerender, readOnly, ctrl) {
  const fxHost = mountEl.querySelector('#toolkitFxHost');
  mountFxWidget(fxHost);
  mountEl.querySelector('#toolkitFxToggleBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = !ctrl.getState().finFxOpen;
    ctrl.setFxOpen(next);
    fxHost?.classList.toggle('hidden', !next);
    const arrow = e.currentTarget.querySelector('span:last-child');
    if (arrow) arrow.textContent = next ? '▲ 收合' : '▼ 展開';
  });

  mountEl.querySelectorAll('.fin-settle-cur-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctrl.setSettleCur(btn.dataset.scur);
      rerender();
    });
  });

  mountEl.querySelectorAll('.fin-ledger-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      localStorage.setItem('life_finance_ledger_mode', btn.dataset.lmode);
      rerender();
    });
  });

  mountEl.querySelector('#finCopySettleBtn')?.addEventListener('click', async () => {
    const expenses = getStoredList('expenses', []);
    const members = loadFinanceMembers();
    const cur = ctrl.getState().finSettleCur || 'TWD';
    const rates = { TWD: 1, JPY: Number(localStorage.getItem('life_finance_jpy_rate') || 0.215), USD: 32.5, SGD: 24.2 };
    const toTwd = (ex) => Number(ex.amount || 0) * (rates[ex.currency] || rates.JPY);
    const fmt = (twd) => {
      const v = twd / (rates[cur] || 1);
      return `${cur} ${(cur === 'TWD' || cur === 'JPY' ? Math.round(v) : Number(v.toFixed(2))).toLocaleString()}`;
    };
    const { transfers } = computeSplitwiseBalances(expenses, members, toTwd);
    const lines = [
      `💴 旅費結算摘要（結算幣別：${cur}）`,
      ...(transfers.length ? transfers.map((t) => `👉 ${t.from} 轉給 ${t.to}：${fmt(t.amount)}`) : ['✅ 全員已結清！'])
    ].join('\n');
    try { await navigator.clipboard.writeText(lines); alert('✅ 已複製結算文字，可直接貼上 LINE 群組！'); }
    catch { window.prompt('請複製結算摘要：', lines); }
  });

  mountEl.querySelector('#finExportBtn')?.addEventListener('click', () => {
    const list = getStoredList('expenses', []);
    const csv = ['date,category,title,currency,amount,payer,participants', ...list.map((e) => `${(e.createdAt || '').slice(0, 10)},${e.category},"${e.title}",${e.currency},${e.amount},${e.payer},"${(e.participants || []).join('|')}"`)].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'travel-expenses.csv';
    a.click();
  });

  if (readOnly) return;

  mountEl.querySelector('#finToggleFormBtn')?.addEventListener('click', () => {
    ctrl.setFormOpen(!ctrl.getState().finFormOpen);
    rerender();
  });

  mountEl.querySelectorAll('.fin-settle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const from = btn.dataset.from;
      const to = btn.dataset.to;
      const amt = Number(btn.dataset.amt || 0);
      if (!amt) return;
      const list = getStoredList('expenses', []);
      list.unshift({
        id: `settle-${Date.now()}`,
        title: `結算轉帳（${from} → ${to}）`,
        amount: amt,
        currency: 'TWD',
        category: '其他',
        payer: from,
        participants: [to],
        exactShares: { [to]: amt },
        createdAt: new Date().toISOString()
      });
      setStoredList('expenses', list);
      rerender();
    });
  });

  mountEl.querySelector('#finAddMemberBtn')?.addEventListener('click', () => {
    const name = (mountEl.querySelector('#finNewMemberIn')?.value || '').trim();
    if (!name) return;
    const members = loadFinanceMembers();
    if (!members.includes(name)) {
      members.push(name);
      saveFinanceMembers(members);
      ctrl.setParticipants(new Set(members));
      rerender();
    }
  });
  mountEl.querySelectorAll('.fin-rm-member').forEach((btn) => {
    btn.addEventListener('click', () => {
      const members = loadFinanceMembers().filter((m) => m !== btn.dataset.name);
      if (members.length) {
        saveFinanceMembers(members);
        ctrl.setParticipants(new Set(members));
        rerender();
      }
    });
  });

  mountEl.querySelector('#finTitleIn')?.addEventListener('input', (e) => ctrl.setDraftTitle(e.target.value));
  mountEl.querySelector('#finAmtIn')?.addEventListener('input', (e) => ctrl.setDraftAmt(e.target.value));

  mountEl.querySelector('#finQuickAddPayerBtn')?.addEventListener('click', () => {
    const name = window.prompt('請輸入新墊付人／朋友姓名（如 Kevin）：');
    const trimmed = (name || '').trim();
    if (!trimmed) return;
    const members = loadFinanceMembers();
    if (!members.includes(trimmed)) {
      members.push(trimmed);
      saveFinanceMembers(members);
      ctrl.setParticipants(new Set(members));
    }
    ctrl.setPayer(trimmed);
    rerender();
  });

  mountEl.querySelectorAll('.fin-cur-pick').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    ctrl.setCur(b.dataset.val);
    mountEl.querySelectorAll('.fin-cur-pick').forEach((x) => x.classList.toggle('active', x === b));
  }));
  mountEl.querySelectorAll('.fin-cat-pick').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    ctrl.setCat(b.dataset.val);
    mountEl.querySelectorAll('.fin-cat-pick').forEach((x) => x.classList.toggle('active', x === b));
  }));
  mountEl.querySelectorAll('.fin-payer-pick').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    ctrl.setPayer(b.dataset.val);
    mountEl.querySelectorAll('.fin-payer-pick').forEach((x) => x.classList.toggle('active', x === b));
  }));
  mountEl.querySelectorAll('.fin-stype-pick').forEach((b) => b.addEventListener('click', () => {
    ctrl.setSplitType(b.dataset.val);
    rerender();
  }));
  mountEl.querySelectorAll('.fin-part-toggle').forEach((b) => b.addEventListener('click', () => {
    const members = loadFinanceMembers();
    const cur = ctrl.getState().finParticipants instanceof Set ? new Set(ctrl.getState().finParticipants) : new Set(members);
    const n = b.dataset.name;
    if (cur.has(n) && cur.size > 1) cur.delete(n);
    else cur.add(n);
    ctrl.setParticipants(cur);
    rerender();
  }));

  mountEl.querySelector('#finAddBtn')?.addEventListener('click', () => {
    const title = mountEl.querySelector('#finTitleIn').value.trim();
    const amtRaw = (mountEl.querySelector('#finAmtIn').value || '').replace(/[^0-9.]/g, '');
    const amount = Number(amtRaw);
    if (!title || !amount) return alert('請輸入支出項目與有效金額');
    const st = ctrl.getState();
    const members = loadFinanceMembers();
    const ledgerMode = localStorage.getItem('life_finance_ledger_mode') || 'group';
    let exactShares = null;
    let participants = members;
    if (ledgerMode === 'group' && st.finSplitType === 'exact') {
      exactShares = {};
      mountEl.querySelectorAll('.fin-exact-in').forEach((inp) => {
        const v = Number((inp.value || '').replace(/[^0-9.]/g, '') || 0);
        if (v > 0) exactShares[inp.dataset.member] = v;
      });
      if (!Object.keys(exactShares).length) return alert('請至少為一位成員輸入自訂分攤金額');
      participants = Object.keys(exactShares);
    } else if (ledgerMode === 'group') {
      participants = st.finParticipants instanceof Set && st.finParticipants.size ? Array.from(st.finParticipants) : members;
    }

    const list = getStoredList('expenses', []);
    list.unshift({
      id: `exp-${Date.now()}`,
      title,
      amount,
      currency: st.finCur,
      category: st.finCat,
      payer: members.includes(st.finPayer) ? st.finPayer : members[0],
      participants,
      exactShares,
      createdAt: new Date().toISOString()
    });
    setStoredList('expenses', list);
    ctrl.setDraftTitle('');
    ctrl.setDraftAmt('');
    rerender();
  });
  mountEl.querySelectorAll('.fin-del-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const list = getStoredList('expenses', []).filter((x) => x.id !== btn.dataset.id);
      setStoredList('expenses', list);
      rerender();
    });
  });
}

function buildShoppingHtml(readOnly) {
  let list = getStoredList('shopping', null);
  if (!Array.isArray(list)) {
    list = DEFAULT_SHOPPING;
    setStoredList('shopping', list);
  }
  const coupons = getAllCoupons();
  const topCoupons = coupons.slice(0, 12);
  return `
    <div class="card" style="padding:14px;display:grid;gap:10px">
      <div>
        <h3 style="margin:0;font-size:16px">🛍️ 採購／代購清單（連動折價券）</h3>
        <div class="muted" style="font-size:12px">採買時可直接點開關聯店家的折價券圖片／PDF</div>
      </div>
      ${!readOnly ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <input id="shopNameIn" type="text" placeholder="商品名稱（如 雪鏡/合利他命）" style="flex:2;min-width:150px;padding:7px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
          <input id="shopStoreIn" type="text" placeholder="預定店家（選填，如 唐吉訶德）" style="flex:1;min-width:130px;padding:7px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
          <button type="button" id="shopAddBtn" class="sr-btn active">＋ 加入</button>
        </div>
      ` : ''}
      <div style="display:grid;gap:6px">
        ${list.map((item) => {
          const linked = coupons.find((c) => c.id === item.couponId || (item.store && c.name?.includes(item.store)));
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:rgba(15,23,42,0.05);${item.bought ? 'opacity:0.55;text-decoration:line-through' : ''}">
              <div class="shop-row-toggle" data-id="${esc(item.id)}" style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:13.5px;flex:1">
                <input type="checkbox" class="shop-cb" data-id="${esc(item.id)}" ${item.bought ? 'checked' : ''} ${readOnly ? 'disabled' : ''} style="width:18px;height:18px" />
                <span><strong>${esc(item.name)}</strong> <small class="muted">${esc(item.store || '')}</small></span>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                ${linked ? `<button type="button" class="sr-btn active shop-cpn-btn" data-cpn="${esc(linked.id)}">🎟️ ${esc(linked.name)}</button>` : ''}
                ${!readOnly ? `<button type="button" class="sr-btn shop-del-btn" data-id="${esc(item.id)}">✕</button>` : ''}
              </div>
            </div>`;
        }).join('')}
      </div>
    </div>
  `;
}

function bindShoppingEvents(mountEl, rerender, readOnly) {
  const coupons = getAllCoupons();
  mountEl.querySelectorAll('.shop-cpn-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = coupons.find((x) => x.id === btn.dataset.cpn);
      if (!c) return;
      const imgs = (Array.isArray(c.img) ? c.img : []).map(resolveCouponMedia).filter(Boolean);
      openInAppViewer({ title: `${c.name} · ${c.deal}`, url: resolveCouponMedia(c.link || ''), images: imgs, note: c.tip || c.cond || '' });
    });
  });
  if (readOnly) return;
  mountEl.querySelectorAll('.shop-cb').forEach((cb) => {
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', () => {
      const list = getStoredList('shopping', DEFAULT_SHOPPING);
      const t = list.find((x) => x.id === cb.dataset.id);
      if (t) t.bought = cb.checked;
      setStoredList('shopping', list);
      rerender();
    });
  });
  mountEl.querySelectorAll('.shop-row-toggle').forEach((row) => {
    row.addEventListener('click', () => {
      const list = getStoredList('shopping', DEFAULT_SHOPPING);
      const t = list.find((x) => x.id === row.dataset.id);
      if (t) t.bought = !t.bought;
      setStoredList('shopping', list);
      rerender();
    });
  });
  mountEl.querySelector('#shopAddBtn')?.addEventListener('click', () => {
    const name = mountEl.querySelector('#shopNameIn').value.trim();
    if (!name) return;
    const store = mountEl.querySelector('#shopStoreIn')?.value.trim() || '';
    const list = getStoredList('shopping', DEFAULT_SHOPPING);
    list.unshift({ id: `shop-${Date.now()}`, name, store, couponId: '', bought: false });
    setStoredList('shopping', list);
    rerender();
  });
  mountEl.querySelectorAll('.shop-del-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const list = getStoredList('shopping', DEFAULT_SHOPPING).filter((x) => x.id !== btn.dataset.id);
      setStoredList('shopping', list);
      rerender();
    });
  });
}

function buildCardsHtml(readOnly) {
  let cards = getStoredList('cards', null);
  if (!Array.isArray(cards) || !cards[0]?.en) {
    cards = DEFAULT_CARDS;
    setStoredList('cards', cards);
  }
  return `
    <div class="card" style="padding:14px;display:grid;gap:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <h3 style="margin:0;font-size:16px">🪪 三語旅途大字卡（當地語言 ＋ EN ＋ 中文）</h3>
          <div class="muted" style="font-size:12px">支援任意當地語言（日語／泰語／韓語／馬來語等）、英文與中文，一鍵全螢幕出示</div>
        </div>
        ${!readOnly ? '<button type="button" id="crdAddToggleBtn" class="sr-btn active">＋ 新增大字卡</button>' : ''}
      </div>
      <div id="crdAddPanel" class="hidden" style="display:grid;gap:6px;padding:10px;border-radius:14px;background:rgba(14,165,233,0.08)">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <input id="crdTitleIn" type="text" placeholder="標題（如：🚕 前往飯店）" style="flex:2;min-width:150px;padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
          <input id="crdLangIn" type="text" placeholder="當地語言（如 日本語 / ไทย / 한국어）" value="日本語" style="flex:1;min-width:120px;padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
        </div>
        <input id="crdLocalIn" type="text" placeholder="當地語言內容（給司機／店員看的大字）" style="padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
        <input id="crdEnIn" type="text" placeholder="English（英文對照）" style="padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
        <input id="crdZhIn" type="text" placeholder="中文說明與電話" style="padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1" />
        <button type="button" id="crdSaveBtn" class="sr-btn active">儲存三語大字卡</button>
      </div>
      <div style="display:grid;gap:8px">
        ${cards.map((c) => {
          const localText = c.local || c.jp || '';
          const langLabel = c.localLang || '當地語言';
          return `
            <div style="padding:12px;border-radius:16px;background:rgba(15,23,42,0.05);display:grid;gap:6px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                <strong style="font-size:14.5px">${esc(c.title)} <span class="tag">${esc(langLabel)}</span></strong>
                <button type="button" class="btn booking crd-fs-btn" data-id="${esc(c.id)}">🔍 全螢幕出示</button>
              </div>
              <div style="font-size:14.5px;font-weight:800;white-space:pre-wrap">${esc(localText)}</div>
              ${c.en ? `<div style="font-size:12.5px;color:#0284c7;font-weight:600">EN · ${esc(c.en)}</div>` : ''}
              <div class="muted" style="font-size:12px">中文 · ${esc(c.zh)}${c.tel ? ` · 📞 ${esc(c.tel)}` : ''}</div>
            </div>`;
        }).join('')}
      </div>
    </div>
  `;
}

function bindCardsEvents(mountEl, rerender, readOnly) {
  const cards = getStoredList('cards', DEFAULT_CARDS);
  mountEl.querySelectorAll('.crd-fs-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = cards.find((x) => x.id === btn.dataset.id);
      if (!c) return;
      openFullscreenModal({
        title: c.title,
        subtitle: `三語大字卡 · ${c.localLang || '當地語言'} / EN / 中文`,
        bigText: c.local || c.jp || '',
        enText: c.en || '',
        zhText: `${c.zh || ''}${c.tel ? ` · 電話：${c.tel}` : ''}`
      });
    });
  });
  if (readOnly) return;
  mountEl.querySelector('#crdAddToggleBtn')?.addEventListener('click', () => {
    mountEl.querySelector('#crdAddPanel')?.classList.toggle('hidden');
  });
  mountEl.querySelector('#crdSaveBtn')?.addEventListener('click', () => {
    const title = mountEl.querySelector('#crdTitleIn').value.trim();
    const local = mountEl.querySelector('#crdLocalIn').value.trim();
    if (!title || !local) return alert('請填寫標題與當地語言內容');
    const list = getStoredList('cards', DEFAULT_CARDS);
    list.unshift({
      id: `crd-${Date.now()}`,
      title,
      localLang: mountEl.querySelector('#crdLangIn').value.trim() || '當地語言',
      local,
      en: mountEl.querySelector('#crdEnIn').value.trim(),
      zh: mountEl.querySelector('#crdZhIn').value.trim(),
      tel: ''
    });
    setStoredList('cards', list);
    rerender();
  });
}
