/**
 * core/feature-tabs.js
 * Stage 4: 原生折價券分頁（對標滑雪 APP 豐富圖文、內嵌日本折價券/PDF 含明顯「← 返回」列、中國信託優惠、JSON+CSV 雙匯出）
 * Stage 5: 旅途工具箱（行前行李＋範本回饋、行程憑證夾可點擊檢視、旅費均分＆手動分攤、採購清單、三語大字卡）
 */
import { isMicroVisible } from '../module-registry.js';
import { requirePin, isReadOnlyMode } from './pin-guard.js';
import { getStoredList, setStoredList } from './data-store.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const DEFAULT_COUPONS = [
  {
    id: 'cpn-ctbc-jp',
    region: '日本全國 / 東京 / 長野',
    store: '中國信託 CTBC 旅日信用卡優惠',
    discount: '日本實體消費加碼回饋 ＋ 精選藥妝／百貨最高 10%～17%',
    code: 'CTBC-JP-2027',
    validFrom: '2026-12-01',
    validTo: '2027-06-30',
    category: '信用卡優惠',
    accent: 'linear-gradient(135deg,#0f766e,#065f46)',
    image: './img/default-business.jpg',
    storeUrl: 'https://www.ctbcbank.com/twrbo/zh_tw/cc_index/cc_offer.html',
    note: '刷中國信託信用卡（含 LINE Pay 卡／ANA 聯名卡／中油／商旅卡）登錄享日本實體通路、BIC CAMERA、松本清、免稅店加碼回饋（出發前請先確認活動登錄）'
  },
  {
    id: 'cpn-donki-jp',
    region: '日本全國 / 東京 / 長野',
    store: '唐吉訶德 Don Quijote',
    discount: '免稅 10% ＋ 滿額最高再折 7%',
    code: 'DONKI-TAXFREE-7',
    validFrom: '2026-01-01',
    validTo: '2027-12-31',
    category: '購物藥妝',
    accent: 'linear-gradient(135deg,#0284c7,#1d4ed8)',
    image: './img/scene-dining-jp.jpg',
    storeUrl: 'https://www.donki.com/en/',
    note: '結帳前出示條碼頁；單筆未稅滿 ¥10,000 折 5%、滿 ¥30,000 折 7%（菸酒與部分特價品除外）'
  },
  {
    id: 'cpn-bic-jp',
    region: '東京 / 日本全國',
    store: 'Bic Camera',
    discount: '免稅 10% ＋ 最高再折 7%',
    code: 'BIC-CAMERA-10P7',
    validFrom: '2026-01-01',
    validTo: '2027-12-31',
    category: '電器雪具',
    accent: 'linear-gradient(135deg,#dc2626,#ea580c)',
    image: './img/auto/kanda-ski-gear.jpg',
    storeUrl: 'https://www.biccamera.com/bc/main/',
    note: '相機、家電、鐘錶、運動用品適用 7% 折扣；藥妝與日用品適用 5% 折扣；Apple／遊戲主機等除外'
  },
  {
    id: 'cpn-matsukiyo-jp',
    region: '東京 / 日本全國',
    store: '松本清 Matsukiyo',
    discount: '免稅 10% ＋ 滿額再折 3%～7%',
    code: 'MATSUKIYO-7OFF',
    validFrom: '2026-01-01',
    validTo: '2027-12-31',
    category: '購物藥妝',
    accent: 'linear-gradient(135deg,#ca8a04,#eab308)',
    image: './img/default-visit.jpg',
    storeUrl: 'https://www.matsukiyococokara-online.com/',
    note: '未稅滿 ¥10,000 折 3%、滿 ¥30,000 折 5%、滿 ¥50,000 折 7%，請於結帳前出示'
  },
  {
    id: 'cpn-kanda-ski',
    region: '東京神田 / 御茶之水',
    store: '神田雪具街（Victoria / Murasaki / FUSO）',
    discount: '外國旅客免稅 10% ＋ 部分雪具 5% 優惠',
    code: 'KANDA-SKI-TAXFREE',
    validFrom: '2026-12-01',
    validTo: '2027-03-31',
    category: '滑雪裝備',
    accent: 'linear-gradient(135deg,#0f766e,#0284c7)',
    image: './img/pass-madarao.jpg',
    storeUrl: 'https://www.victoria.co.jp/',
    note: '購買雪鏡、雪衣褲、安全帽與護具請出示護照正本辦理免稅'
  }
];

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
  { id: 'doc-flight', label: '去回程電子機票（長榮 BR198 / BR197）', url: 'https://booking.evaair.com/flyeva/EVA/B2C/manage-your-trip/log_in.aspx', status: 'ready', summary: '長榮航空 TPE ↔ NRT 電子機票與訂位紀錄（桃園 T2 星盟金卡 19-20 號 / 銀卡 18 號）' },
  { id: 'doc-vjw', label: 'Visit Japan Web 入境與海關 QR', url: 'https://vjw-lp.digital.go.jp/zh-hant/', status: 'ready', summary: '抵達成田機場前先截圖備用，過海關一秒出示' },
  { id: 'doc-shinkansen', label: '北陸新幹線車票（東京 ↔ 飯山）', url: 'https://www.eki-net.com/en/jreast-train-reservation/Top/Index', status: 'ready', summary: 'JR East 新幹線電子票券／IC 卡綁定確認' },
  { id: 'doc-hotel', label: '飯店預訂憑證（MIMARU / 斑尾高原飯店）', url: '', status: 'ready', summary: '入住時出示預訂編號與全家人護照' },
  { id: 'doc-insurance', label: '旅平險 ＋ 雪地救援保單', url: '', status: 'pending', summary: '確認含海外突發疾病與滑雪運動救援條款' }
];

const DEFAULT_SHOPPING = [
  { id: 'shop-1', name: '兒童防風雪鏡備片 / 暖暖包', store: '唐吉訶德 Don Quijote', couponId: 'cpn-donki-jp', qty: '2', bought: false },
  { id: 'shop-2', name: '合利他命 / 常備藥妝', store: '松本清 Matsukiyo', couponId: 'cpn-matsukiyo-jp', qty: '1 批', bought: false }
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

function loadCoupons() {
  const saved = getStoredList('coupons', null);
  if (Array.isArray(saved) && saved.length) {
    // 確保中國信託優惠自動補齊於舊快取
    if (!saved.some((c) => c.id === 'cpn-ctbc-jp')) {
      const merged = [DEFAULT_COUPONS[0], ...saved];
      setStoredList('coupons', merged);
      return merged;
    }
    return saved;
  }
  setStoredList('coupons', DEFAULT_COUPONS);
  return [...DEFAULT_COUPONS];
}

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
 * 全螢幕內嵌檢視器（始終於頂部固定顯眼「← 返回」列，避免開啟 PDF/外部折價券頁無處返回）
 */
export function openInAppViewer({ title, url, htmlBody }) {
  document.querySelectorAll('.lte-viewer-overlay').forEach((n) => n.remove());
  const ov = document.createElement('div');
  ov.className = 'lte-viewer-overlay lte-fullscreen-overlay';
  ov.style.cssText = 'position:fixed;inset:0;z-index:2600;background:#0f172a;display:flex;flex-direction:column;';
  ov.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:#0f172a;color:#f8fafc;border-bottom:1px solid rgba(148,163,184,0.25);flex-shrink:0">
      <button type="button" class="btn primary lte-vw-close" style="padding:7px 14px;font-weight:800">← 返回頁面</button>
      <strong style="font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;text-align:center">${esc(title)}</strong>
      ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener" class="sr-btn" style="color:#f8fafc;border-color:rgba(255,255,255,0.3)">↗ 新視窗開啟</a>` : '<span style="width:68px"></span>'}
    </div>
    <div style="flex:1;position:relative;background:#fff;overflow:auto">
      ${url ? `<iframe src="${esc(url)}" title="${esc(title)}" style="width:100%;height:100%;border:0;display:block"></iframe>` : (htmlBody || '')}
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

function parseCsvCoupons(csvText) {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line, i) => {
    const cols = line.split(',').map((c) => c.trim());
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = cols[idx] || ''; });
    return {
      id: obj.id || `cpn-csv-${Date.now()}-${i}`,
      store: obj.store || obj.title || '未命名店家',
      region: obj.region || '日本',
      discount: obj.discount || '優惠折扣',
      code: obj.code || 'COUPON',
      category: obj.category || '購物',
      validTo: obj.validto || '2027-12-31',
      image: obj.image || '',
      storeUrl: obj.storeurl || '',
      note: obj.note || ''
    };
  });
}

/* ============================================================================
 * 階段 4：原生折價券分頁（含日本折價券完整庫內嵌檢視＋明顯返回鈕＋中信優惠＋JSON/CSV 雙匯出）
 * ========================================================================== */
export function renderCouponsTab(mountEl, cacheData, settings) {
  const readOnly = isReadOnlyMode();
  let coupons = loadCoupons();
  let autoFilter = isMicroVisible(settings, 'coupons', 'autoRegion');
  let selectedCat = '全部';
  let searchKw = '';

  const tripCorpus = (cacheData?.rollingTrips || [])
    .map((t) => `${t.title || ''} ${t.location || ''} ${t.note || ''}`)
    .join(' ')
    .toLowerCase();
  const detectedRegions = ['日本', '東京', '神田', '長野', '斑尾', '大阪', '北海道'].filter((r) =>
    tripCorpus.includes(r.toLowerCase()) || r === '日本' || r === '東京'
  );

  const render = () => {
    const cats = ['全部', ...Array.from(new Set(coupons.map((c) => c.category || '其他')))];
    const filtered = coupons.filter((c) => {
      if (selectedCat !== '全部' && (c.category || '其他') !== selectedCat) return false;
      if (autoFilter && detectedRegions.length) {
        const regText = `${c.region || ''} ${c.store || ''} ${c.note || ''}`;
        if (!detectedRegions.some((r) => regText.includes(r))) return false;
      }
      if (searchKw) {
        const hay = `${c.store} ${c.region} ${c.discount} ${c.code} ${c.note}`.toLowerCase();
        if (!hay.includes(searchKw.toLowerCase())) return false;
      }
      return true;
    });

    mountEl.innerHTML = `
      <div class="card" style="margin-bottom:12px;padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <h2 style="margin:0;font-size:17px">🎟️ 折價券</h2>
            <div class="muted" style="font-size:12px;margin-top:2px">偵測行程地區：${esc(detectedRegions.join('、'))} · 含中國信託旅日優惠與結帳條碼放大</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" id="cpnOpenSkiGalleryBtn" class="btn booking">🗾 開啟滑雪 APP 完整折價券圖庫</button>
            ${!readOnly ? `
              <button type="button" id="cpnAddToggleBtn" class="sr-btn active">＋ 新增</button>
              <button type="button" id="cpnImportBtn" class="sr-btn">📂 匯入</button>
              <button type="button" id="cpnExportJsonBtn" class="sr-btn">💾 匯出 JSON</button>
              <button type="button" id="cpnExportCsvBtn" class="sr-btn">📊 匯出 CSV</button>
            ` : ''}
          </div>
        </div>

        ${!readOnly ? `
          <div id="cpnAddPanel" class="hidden" style="margin-top:12px;padding:12px;border-radius:16px;background:rgba(14,165,233,0.08);display:grid;gap:8px">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px">
              <input id="cpnStoreIn" type="text" placeholder="店家名稱（如 Bic Camera）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnRegionIn" type="text" placeholder="適用地區（如 東京 / 日本）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnDiscountIn" type="text" placeholder="折扣內容（如 免稅10%+7%）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnCodeIn" type="text" placeholder="折扣碼 / 條碼字串" class="mono" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input id="cpnCatIn" type="text" placeholder="分類（信用卡/藥妝/電器/滑雪）" style="flex:1;min-width:130px;padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnUrlIn" type="url" placeholder="優惠頁或 PDF 連結（選填）" style="flex:1;min-width:160px;padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <input id="cpnNoteIn" type="text" placeholder="使用條件備註" style="flex:2;min-width:180px;padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              <button type="button" id="cpnSaveNewBtn" class="sr-btn active">🔒 驗證並儲存</button>
            </div>
          </div>
        ` : ''}

        <div class="chips" style="margin-top:10px">
          <button type="button" id="cpnAutoRegionBtn" class="sr-btn chip ${autoFilter ? 'active' : ''}">🎯 依行程地區自動篩選</button>
          ${cats.map((cat) => `<button type="button" class="sr-btn chip cpn-cat-btn ${selectedCat === cat ? 'active' : ''}" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}
        </div>
        <div class="search-wrap" style="margin-top:8px">
          <input id="cpnSearchInput" class="search-bar" type="search" placeholder="搜尋店家、中國信託、折扣內容或地區..." value="${esc(searchKw)}" />
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px">
        ${filtered.length ? filtered.map((c) => `
          <article class="card" style="padding:0;overflow:hidden;display:flex;flex-direction:column">
            <div style="position:relative;height:118px;background:${esc(c.accent || 'linear-gradient(135deg,#0284c7,#0f766e)')};overflow:hidden">
              ${c.image ? `<img src="${esc(c.image)}" alt="${esc(c.store)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;opacity:0.42" onerror="this.style.display='none'" />` : ''}
              <div style="position:absolute;inset:0;padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(180deg,rgba(15,23,42,0.18),rgba(15,23,42,0.72));color:#fff">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <span style="font-size:11px;font-weight:800;padding:3px 9px;border-radius:9999px;background:rgba(255,255,255,0.22);backdrop-filter:blur(6px)">${esc(c.category || '優惠')} · ${esc(c.region || '日本')}</span>
                  ${c.validTo ? `<span class="mono" style="font-size:10.5px;opacity:.9">期限 ${esc(c.validTo)}</span>` : ''}
                </div>
                <div>
                  <h3 style="margin:0;font-size:17px;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,0.4)">${esc(c.store)}</h3>
                  <div style="font-size:13.5px;font-weight:800;color:#fde047;margin-top:2px">${esc(c.discount)}</div>
                </div>
              </div>
            </div>
            <div style="padding:12px 14px;display:grid;gap:8px;flex:1">
              ${c.note ? `<div class="muted" style="font-size:12.5px;line-height:1.5">${esc(c.note)}</div>` : ''}
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:auto;padding-top:4px">
                <button type="button" class="btn booking cpn-show-btn" data-id="${esc(c.id)}" style="flex:1;justify-content:center">🔍 出示條碼 / 折扣碼</button>
                <a class="btn map-nav" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.store)}" target="_blank" rel="noopener">📍 門市地圖</a>
                ${c.storeUrl ? `<button type="button" class="btn-sec-pill cpn-open-url-btn" data-title="${esc(c.store)}" data-url="${esc(c.storeUrl)}">🌐 活動頁</button>` : ''}
                ${!readOnly ? `<button type="button" class="sr-btn cpn-del-btn" data-id="${esc(c.id)}" title="刪除折價券">🗑️</button>` : ''}
              </div>
            </div>
          </article>
        `).join('') : '<div class="card"><p class="muted">目前篩選條件下無折價券。</p></div>'}
      </div>
    `;

    mountEl.querySelector('#cpnOpenSkiGalleryBtn')?.addEventListener('click', () => {
      openInAppViewer({
        title: '日本折價券完整圖庫（含 PDF／條碼）',
        url: 'https://waynewcchen-cell.github.io/japan-coupons/'
      });
    });
    mountEl.querySelectorAll('.cpn-open-url-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        openInAppViewer({ title: btn.dataset.title, url: btn.dataset.url });
      });
    });
    mountEl.querySelector('#cpnAddToggleBtn')?.addEventListener('click', () => {
      mountEl.querySelector('#cpnAddPanel')?.classList.toggle('hidden');
    });
    mountEl.querySelector('#cpnAutoRegionBtn')?.addEventListener('click', () => {
      autoFilter = !autoFilter;
      render();
    });
    mountEl.querySelectorAll('.cpn-cat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCat = btn.dataset.cat;
        render();
      });
    });
    mountEl.querySelector('#cpnSearchInput')?.addEventListener('input', (e) => {
      searchKw = e.target.value;
      render();
    });
    mountEl.querySelector('#cpnSaveNewBtn')?.addEventListener('click', async () => {
      const auth = await requirePin('新增折價券');
      if (!auth.ok) return;
      const store = mountEl.querySelector('#cpnStoreIn').value.trim();
      if (!store) return alert('請輸入店家名稱');
      const item = {
        id: `cpn-${Date.now()}`,
        store,
        region: mountEl.querySelector('#cpnRegionIn').value.trim() || '日本',
        discount: mountEl.querySelector('#cpnDiscountIn').value.trim() || '免稅 / 折扣優惠',
        code: mountEl.querySelector('#cpnCodeIn').value.trim() || 'SHOW-PASS',
        category: mountEl.querySelector('#cpnCatIn').value.trim() || '購物藥妝',
        storeUrl: mountEl.querySelector('#cpnUrlIn').value.trim() || '',
        note: mountEl.querySelector('#cpnNoteIn').value.trim()
      };
      coupons = [item, ...coupons];
      setStoredList('coupons', coupons);
      render();
    });
    mountEl.querySelectorAll('.cpn-del-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const auth = await requirePin('刪除折價券');
        if (!auth.ok) return;
        coupons = coupons.filter((c) => c.id !== btn.dataset.id);
        setStoredList('coupons', coupons);
        render();
      });
    });
    mountEl.querySelectorAll('.cpn-show-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = coupons.find((x) => x.id === btn.dataset.id);
        if (!c) return;
        openFullscreenModal({
          title: c.store,
          subtitle: `${c.region} · ${c.discount}`,
          bigText: c.code,
          subText: c.note,
          qrCode: c.code,
          linkUrl: c.storeUrl || '',
          linkLabel: '🌐 前往官方優惠頁'
        });
      });
    });
    mountEl.querySelector('#cpnExportJsonBtn')?.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(coupons, null, 2)], { type: 'application/json' }));
      a.download = 'coupons-backup.json';
      a.click();
    });
    mountEl.querySelector('#cpnExportCsvBtn')?.addEventListener('click', () => {
      const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = ['store,region,category,discount,code,validTo,storeUrl,note', ...coupons.map((c) => [c.store, c.region, c.category, c.discount, c.code, c.validTo, c.storeUrl, c.note].map(escCsv).join(','))].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'coupons-backup.csv';
      a.click();
    });
    mountEl.querySelector('#cpnImportBtn')?.addEventListener('click', async () => {
      const auth = await requirePin('匯入折價券資料包');
      if (!auth.ok) return;
      const raw = window.prompt('請貼上折價券 JSON 陣列或 CSV 內容（首列需含 store,region,discount,code）：');
      if (!raw) return;
      try {
        let imported = [];
        if (raw.trim().startsWith('[') || raw.trim().startsWith('{')) {
          const parsed = JSON.parse(raw);
          imported = Array.isArray(parsed) ? parsed : (parsed.coupons || []);
        } else {
          imported = parseCsvCoupons(raw);
        }
        if (!imported.length) return alert('未解析到有效折價券資料');
        coupons = [...imported, ...coupons];
        setStoredList('coupons', coupons);
        render();
      } catch (err) {
        alert(`匯入失敗：${err.message}`);
      }
    });
  };

  render();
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
    { id: 'cards', label: '🪪 旅途大字卡', show: isMicroVisible(settings, 'toolkit', 'cards') }
  ].filter((t) => t.show);

  if (!availableSubtabs.length) {
    mountEl.innerHTML = `<div class="card"><p class="muted">目前工具箱內所有子模塊皆已隱藏，請於右上角 ⚙️ 設定抽屜開啟。</p></div>`;
    return;
  }

  let activeSub = localStorage.getItem('life_toolkit_subtab') || availableSubtabs[0].id;
  if (!availableSubtabs.some((t) => t.id === activeSub)) activeSub = availableSubtabs[0].id;
  let packingToast = '';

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
    else if (activeSub === 'finance') bodyHtml = buildFinanceHtml(readOnly);
    else if (activeSub === 'shopping') bodyHtml = buildShoppingHtml(readOnly);
    else if (activeSub === 'cards') bodyHtml = buildCardsHtml(readOnly);

    mountEl.innerHTML = navHtml + bodyHtml;

    mountEl.querySelectorAll('.tk-sub-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSub = btn.dataset.sub;
        packingToast = '';
        render();
      });
    });

    if (activeSub === 'packing') bindPackingEvents(mountEl, render, readOnly, (msg) => { packingToast = msg; });
    else if (activeSub === 'finance') bindFinanceEvents(mountEl, render, readOnly);
    else if (activeSub === 'shopping') bindShoppingEvents(mountEl, render, readOnly);
    else if (activeSub === 'cards') bindCardsEvents(mountEl, render, readOnly);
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
        <span class="muted" style="font-size:11.5px">點擊「檢視」可直接於站內開啟（附返回按鈕）</span>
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
          subText: '若您有雲端 PDF 或訂房網址，可點擊下方設定連結（未來將支援直接連結本機憑證檔）。'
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

function buildFinanceHtml(readOnly) {
  const expenses = getStoredList('expenses', []);
  const splitMode = localStorage.getItem('life_finance_split_mode') || 'equal';
  const splitCount = Number(localStorage.getItem('life_finance_split_n') || 3);
  const manualSplits = (() => {
    try { return JSON.parse(localStorage.getItem('life_finance_manual_splits') || '{"wayne":0,"tammy":0,"其他成員":0}'); }
    catch { return { wayne: 0, tammy: 0, '其他成員': 0 }; }
  })();
  const jpyRate = Number(localStorage.getItem('life_finance_jpy_rate') || 0.215);
  const toTwd = (ex) => {
    const amt = Number(ex.amount || 0);
    if (ex.currency === 'TWD') return amt;
    if (ex.currency === 'USD') return amt * 32.5;
    if (ex.currency === 'SGD') return amt * 24.2;
    return amt * jpyRate;
  };
  const totalTwd = Math.round(expenses.reduce((s, e) => s + toTwd(e), 0));
  const perPerson = splitCount > 0 ? Math.round(totalTwd / splitCount) : totalTwd;
  const manualSum = Object.values(manualSplits).reduce((s, v) => s + (Number(v) || 0), 0);
  const manualDiff = totalTwd - manualSum;

  const byPayer = {};
  expenses.forEach((e) => {
    const p = e.payer || 'wayne';
    byPayer[p] = (byPayer[p] || 0) + Math.round(toTwd(e));
  });

  return `
    <div class="card" style="padding:14px;display:grid;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <h3 style="margin:0;font-size:16px">💴 旅費紀錄與分攤</h3>
          <div class="muted" style="font-size:12px">累計約 <strong>NT$ ${totalTwd.toLocaleString()}</strong> · ${splitMode === 'equal' ? `均分每人約 <strong>NT$ ${perPerson.toLocaleString()}</strong>（÷ ${splitCount} 人）` : `手動分攤已分配 NT$ ${manualSum.toLocaleString()}（差額 NT$ ${manualDiff.toLocaleString()}）`}</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <button type="button" class="sr-btn fin-mode-btn ${splitMode === 'equal' ? 'active' : ''}" data-mode="equal">均分人數</button>
          <button type="button" class="sr-btn fin-mode-btn ${splitMode === 'manual' ? 'active' : ''}" data-mode="manual">手動輸入分攤</button>
          <button type="button" id="finExportBtn" class="sr-btn">📊 匯出 CSV</button>
        </div>
      </div>

      ${splitMode === 'equal' ? `
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 12px;border-radius:14px;background:rgba(15,23,42,0.05)">
          <label for="finSplitIn" style="font-size:13px;font-weight:700">分攤人數：</label>
          <input id="finSplitIn" type="text" inputmode="numeric" value="${splitCount}" style="width:76px;padding:6px 12px;border-radius:9999px;border:1px solid #cbd5e1;text-align:center;font-weight:700" />
          <button type="button" id="finSplitApplyBtn" class="sr-btn active">套用</button>
          <span class="muted" style="font-size:12px">（可直接輸入數字）</span>
        </div>
      ` : `
        <div style="display:grid;gap:8px;padding:10px 12px;border-radius:14px;background:rgba(14,165,233,0.08)">
          <div style="font-size:12.5px;font-weight:800">✍️ 手動輸入各成員應分攤金額（NT$）</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">
            ${Object.entries(manualSplits).map(([name, val]) => `
              <label style="display:grid;gap:4px;font-size:12px;font-weight:700">
                <span>${esc(name)}</span>
                <input type="text" inputmode="numeric" class="fin-manual-in" data-member="${esc(name)}" value="${val}" placeholder="輸入金額" style="padding:7px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
              </label>
            `).join('')}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
            <span class="muted" style="font-size:12px">尚餘未分配差額：<strong style="color:${manualDiff === 0 ? '#10b981' : '#f59e0b'}">NT$ ${manualDiff.toLocaleString()}</strong></span>
            <button type="button" id="finManualSaveBtn" class="sr-btn active">計算更新分攤</button>
          </div>
        </div>
      `}

      ${Object.keys(byPayer).length ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12px">
          ${Object.entries(byPayer).map(([p, amt]) => `<span class="tag">${esc(p)} 已墊付：NT$ ${amt.toLocaleString()}</span>`).join('')}
        </div>` : ''}

      ${!readOnly ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;padding:12px;border-radius:16px;background:rgba(14,165,233,0.08)">
          <input id="finTitleIn" type="text" placeholder="支出項目（如 晚餐/纜車票）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
          <input id="finAmtIn" type="text" inputmode="decimal" placeholder="輸入金額（如 12000）" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
          <select id="finCurIn" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1">
            <option value="JPY">JPY 日圓</option>
            <option value="TWD">TWD 台幣</option>
            <option value="USD">USD 美金</option>
            <option value="SGD">SGD 新幣</option>
          </select>
          <select id="finCatIn" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1">
            <option value="餐飲">🍽️ 餐飲</option>
            <option value="交通">🚆 交通/包車</option>
            <option value="住宿">🏨 住宿</option>
            <option value="雪票教練">⛷️ 雪票/教練</option>
            <option value="購物">🛍️ 購物</option>
          </select>
          <select id="finPayerIn" style="padding:8px 12px;border-radius:9999px;border:1px solid #cbd5e1">
            <option value="wayne">墊付：wayne</option>
            <option value="tammy">墊付：tammy</option>
            <option value="其他成員">墊付：其他成員</option>
          </select>
          <button type="button" id="finAddBtn" class="sr-btn active">＋ 記一筆</button>
        </div>
      ` : ''}

      <div style="display:grid;gap:6px">
        ${expenses.length ? expenses.map((ex) => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:rgba(15,23,42,0.05);font-size:13px">
            <div>
              <strong>${esc(ex.title)}</strong>
              <span class="tag">${esc(ex.category)}</span>
              <span class="tag">${esc(ex.payer)}</span>
              <div class="muted" style="font-size:11px">${esc((ex.createdAt || '').slice(0, 10))}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <strong class="mono">${esc(ex.currency)} ${Number(ex.amount).toLocaleString()}</strong>
              ${!readOnly ? `<button type="button" class="sr-btn fin-del-btn" data-id="${esc(ex.id)}">✕</button>` : ''}
            </div>
          </div>
        `).join('') : '<p class="muted" style="margin:4px 0">尚無旅費紀錄，隨時可記一筆。</p>'}
      </div>
    </div>
  `;
}

function bindFinanceEvents(mountEl, rerender, readOnly) {
  mountEl.querySelectorAll('.fin-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      localStorage.setItem('life_finance_split_mode', btn.dataset.mode);
      rerender();
    });
  });
  const applySplit = () => {
    const raw = (mountEl.querySelector('#finSplitIn')?.value || '').replace(/[^0-9]/g, '');
    const n = Math.max(1, Number(raw || 1));
    localStorage.setItem('life_finance_split_n', String(n));
    rerender();
  };
  mountEl.querySelector('#finSplitApplyBtn')?.addEventListener('click', applySplit);
  mountEl.querySelector('#finSplitIn')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') applySplit(); });

  mountEl.querySelector('#finManualSaveBtn')?.addEventListener('click', () => {
    const next = {};
    mountEl.querySelectorAll('.fin-manual-in').forEach((inp) => {
      const cleaned = (inp.value || '').replace(/[^0-9.]/g, '');
      next[inp.dataset.member] = Number(cleaned || 0);
    });
    localStorage.setItem('life_finance_manual_splits', JSON.stringify(next));
    rerender();
  });

  mountEl.querySelector('#finExportBtn')?.addEventListener('click', () => {
    const list = getStoredList('expenses', []);
    const csv = ['date,category,title,currency,amount,payer', ...list.map((e) => `${(e.createdAt || '').slice(0, 10)},${e.category},${e.title},${e.currency},${e.amount},${e.payer}`)].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'travel-expenses.csv';
    a.click();
  });

  if (readOnly) return;
  mountEl.querySelector('#finAddBtn')?.addEventListener('click', () => {
    const title = mountEl.querySelector('#finTitleIn').value.trim();
    const amtRaw = (mountEl.querySelector('#finAmtIn').value || '').replace(/[^0-9.]/g, '');
    const amount = Number(amtRaw);
    if (!title || !amount) return alert('請輸入支出項目與有效金額');
    const list = getStoredList('expenses', []);
    list.unshift({
      id: `exp-${Date.now()}`,
      title,
      amount,
      currency: mountEl.querySelector('#finCurIn').value,
      category: mountEl.querySelector('#finCatIn').value,
      payer: mountEl.querySelector('#finPayerIn').value,
      createdAt: new Date().toISOString()
    });
    setStoredList('expenses', list);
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
  const coupons = loadCoupons();
  return `
    <div class="card" style="padding:14px;display:grid;gap:10px">
      <div>
        <h3 style="margin:0;font-size:16px">🛍️ 採購／代購清單（連動折價券）</h3>
        <div class="muted" style="font-size:12px">採買時可直接點開關聯店家的折價券條碼</div>
      </div>
      ${!readOnly ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <input id="shopNameIn" type="text" placeholder="商品名稱（如 雪鏡/合利他命）" style="flex:2;min-width:150px;padding:7px 12px;border-radius:9999px;border:1px solid #cbd5e1" />
          <select id="shopCouponSel" style="flex:1;min-width:140px;padding:7px 10px;border-radius:9999px;border:1px solid #cbd5e1">
            <option value="">（無關聯折價券）</option>
            ${coupons.map((c) => `<option value="${esc(c.id)}">🎟️ ${esc(c.store)}</option>`).join('')}
          </select>
          <button type="button" id="shopAddBtn" class="sr-btn active">＋ 加入</button>
        </div>
      ` : ''}
      <div style="display:grid;gap:6px">
        ${list.map((item) => {
          const linked = coupons.find((c) => c.id === item.couponId);
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:rgba(15,23,42,0.05);${item.bought ? 'opacity:0.55;text-decoration:line-through' : ''}">
              <div class="shop-row-toggle" data-id="${esc(item.id)}" style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:13.5px;flex:1">
                <input type="checkbox" class="shop-cb" data-id="${esc(item.id)}" ${item.bought ? 'checked' : ''} ${readOnly ? 'disabled' : ''} style="width:18px;height:18px" />
                <span><strong>${esc(item.name)}</strong> <small class="muted">${esc(item.store || '')}</small></span>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                ${linked ? `<button type="button" class="sr-btn active shop-cpn-btn" data-cpn="${esc(linked.id)}">🎟️ ${esc(linked.store)}</button>` : ''}
                ${!readOnly ? `<button type="button" class="sr-btn shop-del-btn" data-id="${esc(item.id)}">✕</button>` : ''}
              </div>
            </div>`;
        }).join('')}
      </div>
    </div>
  `;
}

function bindShoppingEvents(mountEl, rerender, readOnly) {
  const coupons = loadCoupons();
  mountEl.querySelectorAll('.shop-cpn-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = coupons.find((x) => x.id === btn.dataset.cpn);
      if (!c) return;
      openFullscreenModal({ title: c.store, subtitle: c.discount, bigText: c.code, subText: c.note, qrCode: c.code });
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
    const couponId = mountEl.querySelector('#shopCouponSel').value;
    const linked = coupons.find((c) => c.id === couponId);
    const list = getStoredList('shopping', DEFAULT_SHOPPING);
    list.unshift({ id: `shop-${Date.now()}`, name, store: linked?.store || '', couponId, bought: false });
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
