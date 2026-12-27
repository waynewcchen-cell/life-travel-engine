# Life Travel Engine — 折價券資料蒐集與視覺風格（含照片）實戰範本

> **適用範圍**：`life-travel-engine` 未來新增任何國家／地區旅程（日本、韓國、歐洲、新加坡、國內旅遊等）時，作為**折價券資料建置**與**網站視覺／照片／天色對比設計**的標準作業範本（Playbook）。
> **最後更新**：2026-12-27

---

## 一、折價券資料蒐集與建置範本

### 1. 資料蒐集三來源（三軌並行）
1. **官方離線券面圖／PDF**（最優先，無網路也能直接出示給店員掃碼）
   - 來源：百貨／電器／藥妝官方繁中活動頁、LIVE JAPAN、樂吃購、林氏璧讀者專屬券。
   - 存放位置：券面圖檔放 `img/`（或引用既有靜態圖庫），PDF 憑證放 `img/<id>.pdf` 並於卡片內建全螢幕檢視器開啟（上方固定 `← 返回頁面` 導覽列）。
2. **官方即時電子券連結（`img: []`）**
   - 適用對象：唐吉訶德、完美行、AEON、三井 Outlet 等「禁止截圖、須現場開啟網頁」的電子券。
   - 必須保留可點擊的 `link` 官方網址，並在 `how` 註明「需連網開啟、截圖無效」。
3. **信用卡與海外支付疊加回饋**
   - 來源：台灣信用卡（中國信託 CTBC、國泰 CUBE、台新 Richart）、新加坡卡別（Mastercard 登錄回饋、DBS Visa、HSBC SG Visa、YouTrip Perks）。
   - 做法：同時建立獨立卡片（如 `cpn-ctbc-jp`）並將疊加回饋寫入各店家的 `tip` / `tip2027` 欄位。

---

### 2. 標準折價券資料格式（可直接複製套用）

資料存放於 `data/japan-coupons.js`（未來其他地區可建 `data/<region>-coupons.js`），每筆折價券遵循以下結構：

```js
// 範本 A：有離線券面圖 + 內建 PDF（如百貨、電器、藥妝）
{
  id: "daimaru",                              // 唯一識別碼（英文小寫＋連字號/底線）
  cat: "百貨",                                 // 分類：百貨 | 免稅店 | 電器 | 藥妝 | 服飾 | 運動・戶外 | 美食・景點 | 交通・旅遊 | 信用卡
  name: "大丸・松坂屋",                         // 顯示店名
  deal: "95 折（5% OFF）",                     // 一眼看懂的折扣幅度（會以醒目紅字顯示）
  end: "2027-08-31",                          // 有效期限最後一天（YYYY-MM-DD）；無期限填 null
  area: "tokyo",                              // 地區鍵：tokyo | airport | nationwide | other（依旅程替換）
  stores: "大丸東京、松坂屋上野；另有心齋橋、梅田、京都、札幌", // 適用分店（同時供關鍵字與行程附近比對）
  cond: "單筆含稅滿 ¥3,000；退稅滿 ¥100,000 再送 ¥2,000 美食券", // 使用門檻
  how: "出示券面，需護照（入境未滿 6 個月）",      // 結帳出示方式
  combo: "不可與其他優惠併用",                   // 併用規則
  img: ["daimaru1.jpg", "daimaru2.jpg"],      // 離線券面圖檔（支援多頁）
  link: "img/daimaru.pdf",                    // 官網電子券連結或內建 PDF 路徑
  tip: "部分專櫃不接受截圖，請開啟內建 PDF 出示｜💳 新加坡 Mastercard 享現金回饋"
}

// 範本 B：純電子券（無離線圖檔，靠 BRAND_LOGO 或 BRAND_SIGN 顯示視覺）
{
  id: "donki",
  cat: "免稅店",
  name: "唐吉訶德（電子券）",
  deal: "免稅 + 5% OFF；未稅滿 ¥30,000 為 7%",
  end: null,
  area: "nationwide",
  stores: "唐吉訶德全國免稅店",
  cond: "未稅滿 ¥10,000，需免稅資格",
  how: "手機連網開啟電子券頁面（截圖無效），付款前出示",
  combo: "",
  img: [],
  link: "https://japanportal.donki-global.com/coupon/cp001_zhtw.html",
  tip: "打不出 7% 選項時，改用無痕瀏覽開啟｜💜 YouTrip Perks 另享專屬券"
}

// 範本 C：信用卡／銀行旅外優惠
{
  id: "cpn-ctbc-jp",
  cat: "信用卡",
  name: "中國信託 CTBC 旅日信用卡優惠",
  deal: "日本實體消費加碼回饋 ＋ 精選藥妝／百貨最高 10%～17%",
  end: "2027-06-30",
  area: "nationwide",
  stores: "日本實體通路、BIC CAMERA、松本清、免稅店",
  cond: "刷中國信託信用卡（LINE Pay 卡／ANA 聯名卡／商旅卡）",
  how: "出發前先至中國信託活動頁完成登錄",
  combo: "可與免稅 10% 併用",
  img: [],
  link: "https://www.ctbcbank.com/",
  tip: "建議於刷卡前確認當月回饋上限與登錄資格"
}
```

---

### 3. 無離線圖檔（`img: []`）的三層視覺降級規範

為了避免電子券卡片變成「只有純文字、缺乏辨識度」，系統依序採用 **三層視覺渲染**（實作於 `data/japan-coupon-brands.js` 與 `core/feature-tabs.js`）：

1. **第一層（離線券面圖）**：`img` 陣列非空 → 直接顯示離線券面圖，左上角標示 `離線券面`，多頁券右下角標示 `N 頁`。
2. **第二層（`BRAND_LOGO` 官方高清品牌 Logo）**：`img` 為空但 `id` 在 `BRAND_LOGO` 表中 → 載入對應品牌 PNG Logo，搭配品牌識別底色。
   ```js
   // data/japan-coupon-brands.js 範本
   // 格式：id: ['檔名.png', '中文店名', '英文/日文副標', '底色或漸層', '文字色']
   export const BRAND_LOGO = {
     donki:  ['donki.png',  '唐吉訶德',    'DON QUIJOTE', '#fde001', '#0e225c'],
     mitsui: ['mitsui.png', '三井 Outlet', 'LaLaport',    '#ffffff', '#113a6e'],
     aeon:   ['aeon_mall.png', '永旺 AEON', 'AEON RETAIL', '#b40081', '#ffffff']
   };
   ```
3. **第三層（`BRAND_SIGN` 日式暖簾／商店招牌橫幅）**：無離線圖也無獨立 Logo PNG 時 → 以高質感品牌配色漸層＋粗體店招呈現，確保每張卡片都有清楚的視覺焦點；若 Logo 圖載入失敗也會自動降級至此層。
   ```js
   // 格式：id: ['主招牌文字', '副標', '背景漸層', '文字色']
   export const BRAND_SIGN = {
     'cpn-ctbc-jp': ['中國信託 CTBC', '旅日信用卡回饋', 'linear-gradient(145deg,#0f766e,#064e3b)', '#fde68a'],
     mistore:       ['三越伊勢丹', 'MITSUKOSHI ISETAN', 'linear-gradient(145deg,#8f1d2c,#5a0f1a)', '#fce7c8']
   };
   ```

---

### 4. 折價券上架前必做檢查（QA Checklist）
- [ ] **連結全面驗證**：用腳本（如 Python `urllib` / `requests`）檢查所有 `link` 的 HTTP 狀態碼，汰換 `404` 或已歇業門市（例如名鐵百貨 2026/02/28 歇業 → 替換為 JR 名古屋高島屋）。
- [ ] **UTF-8 純文字匯入**：從外部 Repo 或檔案同步時，務必使用原始 UTF-8（禁止逐行 Base64 拼接插入多餘換行，以免 JS 字串語法錯誤導致全站空白）。
- [ ] **匯出與備份**：匯出按鈕收斂為單一點擊式選單（`💾 匯出 ▾` → 讓使用者選 JSON 完整備份或 CSV 試算表），避免畫面上出現令人困惑的技術縮寫按鈕。
- [ ] **隱私與分享**：折價券分頁不標註「家人專用」，在唯讀分享連結（`?mode=readonly`）下同樣可正常瀏覽、使用與搜尋。

---

## 二、視覺風格與照片設計範本

### 1. 上方全景橫幅（Hero Banner）設計與生圖鐵律

#### A. 構圖與視覺原則
- **畫幅比例**：**21:9 超寬全景**（建議 `1493×640` 或以上，檔名 `img/hero-family-banner.jpg`）。
- **風格基調**：延續清透、明亮、遠眺景深的日系繪本／動畫水彩感（如海岸公路、山海遠景、雪山晴空），讓頁首具備通透感。
- **人物位置**：家庭成員**全身入鏡**，集中在畫面**右側約 65%–85%** 區域，頭頂預留至少 15% 天空留白，腳下預留步道空間；**左側 0%–55% 保留純風景**，供膠囊標題與「雪況／天氣」按鈕放置，**絕不讓按鈕貼在人臉上**。

#### B. AI 生圖防「臉部走鐘」鐵律
1. **永遠從原始真實照片出發**：每次調整構圖或風格，都必須重新餵入「原始清晰家庭合照」作為唯一臉部參考，**嚴禁拿上一張 AI 生成圖連續二次生圖**（會越修越不像）。
2. **明確排除干擾物**：Prompt 中明確寫出「不要手持相機、不要墨鏡、表情自然微笑揮手」，並先在本機看圖確認臉部相似度後，再寫入網頁。

#### C. 響應式裁切 CSS 範本（人物佔橫幅高度約 90%、不切頭、不貼臉）
```css
/* 桌機版：確保人物從頭到腳完整入鏡且高度約佔 90% */
.hero {
  height: clamp(240px, 24vw, 390px);
  position: relative;
  overflow: hidden;
}
.hero-bg {
  background-image: url('./img/hero-family-banner.jpg');
  background-size: cover;
  background-position: center 68%; /* 微微下移焦點，保護頭頂不被切掉 */
}

/* 左側放標題與雪況按鈕，避開右側人物臉部 */
.hero .wrap {
  display: flex;
  justify-content: flex-start;
  align-items: flex-end;
  gap: 10px;
}

/* 手機版：焦點右移鎖定人物主體 */
@media (max-width: 640px) {
  .hero { height: 210px; }
  .hero-bg { background-position: 78% 66%; }
}
```

---

### 2. App Icon（PWA 桌面圖示）設計範本
- **檔案規格**：同時產出 `img/icon-192.png`（192×192）與 `img/icon-512.png`（512×512），於 `manifest.json` 與 `index.html`（`icon` + `apple-touch-icon`）引用，更新圖示時加上版本參數（如 `?v=31.5`）破除瀏覽器快取。
- **構圖原則**：
  - 延續既有家族旅遊 App 的圓潤插畫辨識度，但更換場景與服裝以區分不同 App（例如滑雪 App 用雪裝、生活旅遊引擎用輕裝旅遊風）。
  - 因手機桌面圖示極小，構圖須**緊湊居中**、人物比例放大、背景簡潔，四角預留約 12% 安全邊距以防 iOS／Android 圓角裁切。

---

### 3. 四檔天色（晨曦 / 白晝 / 黃昏 / 星夜）高對比設計範本

過去常見痛點是「星夜模式卡片變深底黑字」或「亮色天色下按鈕看不見」。統一解法如下（置於 `styles.css` **最底部**以確保覆蓋所有舊規則）：

```css
/* 全站卡片統一高對比：4 檔天色（含星夜）一律保持白冰藍底＋深藍黑字 */
#tabMountPoint .card:not(.weather-widget):not(.pinned-reminder-banner):not(.p-node),
#tabMountPoint .desk-inspector-card,
#tabMountPoint .cpn-wallet-card,
#tabMountPoint .exp-item {
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.97) 0%, rgba(240, 248, 255, 0.95) 100%) !important;
  color: #0f172a !important;
  border: 1px solid rgba(14, 76, 122, 0.18) !important;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12) !important;
}

/* 設定抽屜與所有表單輸入框：一律白底深字＋清晰邊框 */
#settingsDrawer,
#settingsDrawer .drawer-panel,
#settingsDrawer input,
#settingsDrawer select {
  background: #ffffff !important;
  color: #0f172a !important;
}

/* 全站按鈕防爆字：長文字自動換行、絕不超出按鈕邊框 */
.btn, .sr-btn, .btn-sec-pill, .btn-sem, .chip, .tag {
  max-width: 100%;
  box-sizing: border-box;
  white-space: normal;
  word-break: break-word;
  line-height: 1.3;
  height: auto;
  min-height: 32px;
}
```

---

### 4. 語意按鈕色彩與命名統一表（全站一致）

| 功能類型 | 統一色彩 | 圖示範例 | 命名規範（具名，避免籠統） |
| :--- | :--- | :--- | :--- |
| **地圖定位** | 翡翠綠（`#059669`） | 📍 | `出發地圖`、`目的地圖`、`飯店地圖`、`餐廳地圖`、`門市地圖`（**不用**「Google 地圖」） |
| **票證／券面／主要動作** | 琥珀橘（`#d97706`） | 🎫 / 🔍 | `車票大字卡`、`開啟券面`、`儲存筆記` |
| **外部官網／次要資訊** | 天藍（`#0284c7`） | 🌐 / 📄 | `航空官網`、`航廈平面圖`、`開啟電子券` |
| **折價券／聯動入口** | 玫瑰粉／柔和底 | 🎟️ | `附近折價券` |

---

## 三、未來開新旅程時的快速啟動指令範本

未來要為新目的地（例如「2027 暑假歐洲行」或「新加坡／韓國行」）建置折價券與視覺風格時，可直接複製以下指令給 AI 執行：

> 「請依 [docs/COUPONS_AND_STYLE_PLAYBOOK.md](./COUPONS_AND_STYLE_PLAYBOOK.md) 範本，為【目的地與日期】建置：
> 1. 折價券資料包（含離線券面、電子券、適用信用卡回饋），所有無離線圖檔的項目皆補齊 `BRAND_LOGO` 或 `BRAND_SIGN`，並執行 HTTP 連結存活檢查。
> 2. 依我提供的原始家庭合照重新生成 21:9 全景橫幅（人物全身在右側、左側留風景放按鈕、不切頭、不要相機）與緊湊構圖 App Icon。
> 3. 全站維持四天色高對比卡片、防爆字按鈕與統一語意按鈕色彩，先更新本機預覽（`localhost:8080`）確認後再部署。」
