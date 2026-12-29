# Life Travel Engine — Project Status

- **Current Version**: `v25` (2026-12-25)
- **Architecture**: 2-tab convergence (`行程總覽` + `探索與地圖`), pluggable module slots, offline-first PWA (`life-engine-v25-static`, `dynamic-media-cache-v25` capped at 25 items).
- **v25 Whitelist Asset & Core Parity**:
  - Whitelist-copied `img/` (`bg-ski.jpg`, `bg-wave-desk.jpg`, `bg-wave-mob.jpg`, `mask-hero-land.png`, `mask-hero-skiers.png`, `default-*.jpg`, `img/auto/`) and `core/` (`auto-media.js`, `ui-interactions.js`, `sw-cache-template.js`); excluded `.env`, `docs/*.pdf`, `data.js`, and `.git`.
  - Desktop/mobile Japanese wave background (`bg-wave-desk.jpg` / `bg-wave-mob.jpg`) with gradient fallback, plus dark-mode colorful category card gradients (`ev-flight`, `ev-hotel`, `ev-transport`, `ev-food`, `ev-ski`, `ev-shop`, `ev-sight`, `ev-medical`, `cal-type-*`) with high-contrast text.

## v26 (2026-12-25)
- 移植「探索與地圖」互動式 Leaflet 地圖（`#exploreMap`、`.exp-map-box`、分類圓點標記、`.exp-folder` 資料夾折疊、手機版 sticky 飄浮可收合＋`ResizeObserver` 動態寫入 `--explore-map-offset`）。
- 移植「行程總覽」下方 `#tripRouteMap` 互動式路線與地點地圖（`IntersectionObserver` 懶載入 Leaflet、動態區域縮放按鈕、編號標記與虛線路徑、離線降級提示）。
- 補齊 3D 陶瓷質感「📤 分享」按鈕、日幣／多幣別速算小工具、卡片展開點擊空白處自動收合與暗模式粉彩高對比保留。
- 升版至 v26（`index.html`、`sw.js` `life-engine-v26` / `dynamic-media-cache-v26`）。

## v27 (2026-12-26)
- 修復 `openSettingsDrawer` 空值保護（`modCfg?.micro ?? {}`），確保設定抽屜可正常開啟無 `TypeError`。
- 靜默處理 NAS `profile` / `rules` 離線或 403 讀取失敗，維持 `dynamic-media-cache-v27` 上限 25 張與漸層保底。
- 修正暗模式（`html[data-sky="night"]`）卡片文字與 Maps 按鈕對比度。
- 升版至 v27。

## v27.1 (2026-12-26)
- 修復暗模式下私人／無漸層 `.puzzle-card` 標題對比（統一深底 `rgba(30, 41, 59, 0.94)` 配亮白字 `#f8fafc`）。
- 預設停用啟動時自動 NAS（`100.67.210.65:8765`）拉取，改為本機快取優先，消除啟動 403 紅字請求。
- 升版至 v27.1。

## v28 (2026-12-26)
- 完成雙軸語意色彩與暗模式高對比修正（私人卡片 `#1B1E3B` / `#E0E7FF`、家庭卡片 `#262018` / `#FEF3C7`、次要按鈕 `#334155` / `#F8FAFC`、主行動按鈕 `#38BDF8` / `#0F172A`）。
- 落實全域「零銳角（Zero-Sharp-Corner）」幾何規範（卡片/抽屜 `22px`、手機底抽屜頂部 `26px`、圖片橫幅與 Sticky 標頭 `16px`、代碼/備註框 `12px`、按鈕/標籤/輸入框 `9999px`、多行 `textarea` `16px`、內縮懸浮膠囊識別條）。
- 導入手風琴 CSS Grid 展開/收合動畫（`280ms`）、`requestAnimationFrame` + `290ms` 捲動視角補償、`align-items: start`、`.btn-tactile` 按鍵微互動與複製按鈕翡翠綠 `#10B981` 狀態回饋（`1400ms` 復原）。
- 統一卡片內距 `16px`、圖片橫幅固定高度 `128px`，並升版至 `v28`；維持 NAS 雙向同步與新分頁延後至 `2027/01/09` 後之規劃。

## v28.3 (2026-12-26)
- 實作 `beforeTop` 視覺錨點原地鎖定展開／閉合（`app.js`），徹底根治點按行程或點空白處閉合時跳回表頭的問題，並於桌機版（`>= 860px`）同步右側 `.desk-inspector`。
- 複製 `ny2027-c8k4m7` 本機圖庫（19 張）至 `img/` 並納入 `sw.js` `STATIC_ASSETS`（`life-engine-v28.3-static`），於 `ui-modules.js` 與 `styles.css` 實作關鍵字配圖對應與 `.p-bg-img` 右側羽化橫幅。
- 對齊 `.day-block` 與立體圓角 `.day-gutter`（`MM/DD`、英文星期 `SUN`–`SAT`、`TODAY` 徽章），維持暗模式深色高對比與零銳角規範。

## v30.0 (2026-12-26) — 滑雪 APP 視覺與跨裝置基線全面對齊
- **1:1 視覺與色彩學對齊**：完整移植 `ny2027-c8k4m7` `.map-layout` 透明雙欄、4 層景深 `.hero`、9 大類別粉彩卡片＋右側貼齊羽化配圖（`.p-bg-img`）、冰藍右側檢視器與輕鬆有生命力的 4 檔天色（含極光暮藍星夜）。
- **分層智慧按鈕引擎（桌機＋手機同步）**：主行動 1–2 顆（登機證／報到、Visit Japan Web、司機大字卡、雪況）＋ 次要膠囊（出發／目的地雙地圖、機場平面圖、官網）＋ 點擊代碼直接複製；報到櫃台資訊置於說明列；移除所有預設 Apple Maps。
- **「🎫 旅遊票證大字卡」真正篩選**：切至大字卡模式自動過濾為航班、交通、住宿或具票證代碼之行程，自動隱藏無票證日常事件（如露營、裝備檢查）並同步右側檢視器。
- **跨裝置工具與獨立版面編輯器**：
  - 行程總覽與探索與地圖皆改用 ArcGIS World Street Map 清爽底磚；探索頁星夜高對比同步對齊。
  - 多幣別即時雙向速算（TWD/JPY/USD/SGD＋可新增幣別，點選自動清空、金額記憶）。
  - 可擴充／排序之 3 日互動天氣表（點入直連官方預報網站）。
  - 4 層語意選圖＋學習記憶庫（`life_media_learning_v1`）＋過濾黑白老照的 Wikimedia 線上補圖。
  - `✎ 調整版面` 模式：桌機（`life_layout_desktop_v1`）與手機（`life_layout_mobile_v1`）獨立記憶區塊順序與隱藏／復原，內容偏好跨裝置共用。
- **快取與版本**：`sw.js` 升至 `life-engine-v30.0`（`dynamic-media-cache-v28` 維持上限 25 張）；NAS 雙向同步與新分頁維持延後至 `2027/01/09` 後。

## 未來模組化架構藍圖與行前開發邊界（2026-12-26 對齊）
- 完整規劃已寫入 [MODULAR_ROADMAP.md](./docs/MODULAR_ROADMAP.md)。
- **專案與時間邊界**：僅限 `life-travel-engine`（`ny2027-c8k4m7` 維持 v57 凍結）；行前純前端開發只到 `2026/12/29`（`12/30` 出發後停止），Synology DS923+ NAS 雙向寫入 API 與 Google OAuth 雙向寫入留待 `2027/01/09` 回國後接續。
- **部署與模型鐵律**：嚴禁於 `SynologyDrive` 內建 `.git`，部署一律於 `%TEMP%\life-travel-engine-deploy` 執行；版面/CSS/跨檔案/模組設計採 Neon Medium 級別模型，額度近 15% 即暫停回報。

## v31.5 (2026-12-26) — 階段 1～7 全面落地與 GitHub Pages 正式發布
- **網址正式上線**：啟用 GitHub Pages（`https://waynewcchen-cell.github.io/life-travel-engine/`），Service Worker 升級為 `Network-First`（`life-engine-v31.5`），避免舊快取卡版。
- **家庭照片客製圖示與 Hero 橫幅**：依家庭照片產製 `img/icon-192.png`、`img/icon-512.png` 與 `img/hero-family-banner.jpg`，更新 `manifest.json` 與頂部橫幅。
- **動態 4 格架構與設定抽屜**：預設完整 4 格（行程／探索／折價券／工具箱），移除獨立 `system` 分頁並收斂至右上角設定抽屜（獨立捲動條、開啟設定時底部導覽列可正常切換預覽、`ⓘ` 浮動說明、起始密碼 `0000`＋信任裝置記憶＋唯讀分享模式）。
- **行程與探索強化**：現地天氣列於最上方、點擊式情境模式選單、卡片軟隱藏（`hiddenIds` 免密碼恢復）、探索原地錨點鎖定、雙頁面互動地圖與卡片雙向連動、星盟金卡／長榮銀卡／一般櫃台詳盡說明與有效 NRT 平面圖連結。
- **原生折價券與工具箱四大微模組**：折價券含中國信託旅日優惠、內嵌日本折價券完整圖庫（附固定「← 返回頁面」列）與 JSON/CSV 雙匯出；工具箱涵蓋行前行李（情境範本回饋）、可點擊檢視之行程憑證夾、旅費均分＆手動分攤、採購清單連動折價券與三語大字卡。

## v32.6 (2026-12-27) — 模組瘦身、全景橫幅、Splitwise 多幣別分攤與折價券全巡檢
- **架構瘦身（`app.js` 淨減 438 行）**：移除 `v10`/`v14`/`v15` 歷史死碼與重複匯率區塊，抽離 `core/weather-widget.js`（新增 `📍 現地` 列於最上方）、`core/fx-widget.js`（移至工具箱）、`core/layout-editor.js`。
- **全景家庭橫幅與視覺修復**：套用選定 21:9 寬景海岸家庭照（`center 36%` 不裁頭），將「❄️ 雪況」移至左側避免遮臉；修復星夜模式下折價券卡片與右側檢視器對比度（全 4 檔天色皆清晰易讀）。
- **原生折價券 129 筆＋中國信託**：直接內建 `data/japan-coupons.js`，補齊品牌縮寫徽章與頂部對齊，實測巡檢 99 個外部連結並修補 4 個失效／歇業連結（三越伊勢丹、JR 名古屋高島屋、銀座四海、JINS、Drug PAPASU）。
- **Splitwise 級多幣別分攤**：起始直接顯示記帳欄、依原幣別分開累計「已墊／應攤」、分類花費佔比圖、自選最終清算幣別（`TWD / JPY / USD / SGD`）、最少轉帳結算與一鍵複製貼 LINE。
- **地圖 ↔ 卡片雙向連動**：行程與探索頁點擊地圖標記點自動置中放大並展開對應卡片；點擊行程卡片同步置中路線地圖。

## v32.10 (2026-12-27 02:12，本機預覽中、尚未部署) — 折價券原版品牌視覺 1:1 移植、全站高對比系統與實戰範本文件
- **本機預覽狀態**：本機目錄 `C:\Users\wayne\SynologyDrive\life-travel-engine` 已更新至 **`v32.10 · 12/27 02:12（本機預覽）`**（`http://localhost:8080`）；GitHub Pages 線上版目前停留在 **`v32.5`**（commit `04881bc`），待本機確認後再一次部署。
- **折價券無圖檔 1:1 移植原版視覺**：比對 `waynewcchen-cell/japan-coupons/index.html`，將 **43 組官方高清品牌 Logo（`BRAND_LOGO`）** 與 **46 組日式商店招牌橫幅（`BRAND_SIGN`）** 完整移植至 `data/japan-coupon-brands.js` 並串接 `core/feature-tabs.js`，讓所有 88 張電子券皆具清晰品牌圖像。
- **全站系統性健檢（4 天色對比 + 防爆字 + 輸入框保護 + 二波瘦身）**：
  - 於 `styles.css` 最底部建立全站統一高對比卡片系統（涵蓋行程、探索、折價券、工具箱、右側檢視器與設定抽屜）及防爆字按鈕規則。
  - 全站表單輸入框與點擊式選單保護（不掉焦、不需按住滑鼠才能輸入）。
  - 橫幅高度微調為人物佔高度約 90%（桌機 `clamp(240px, 24vw, 390px)` / `center 68%`，手機 `210px` / `78% 66%`）。
  - 清理 `app.js` 殘留舊版死碼（`v28.11`、`initMultiFx`、`renderTripTab`、`renderSystemTab`、`#fxAmountIn`），累計瘦身逾 600 行。
- **可重複套用實戰範本**：新增 `docs/COUPONS_AND_STYLE_PLAYBOOK.md`，完整記錄折價券三軌蒐集／三層視覺降級規範、21:9 橫幅生圖防走鐘鐵律、App Icon、四天色對比 CSS 與開新旅程快速啟動指令。

## v33.4 (2026-12-29) — 四層語意理解、P0 學習閉環、`needsReview` 佇列與 DS923+ NAS 雙向對接契約
*(註：為確保 PWA `sw.js` 版本單調遞增不回退，承接 `v33.3` 推進至 `v33.4`，涵蓋全部語意理解＋學習閉環＋NAS 對接契約升級。)*
- **四層語意判讀位階（[core/classification-rules.js](./core/classification-rules.js)、[db.js](./db.js) `DB_VERSION = 4`）**：
  - **P0 人工鎖定與學習規則（`learned_rules`）**：支援 `extendedProperties.private` 人工定案、`recurringEventId` 系列繼承與語意情境指紋（`computeSemanticFingerprint`：參與人｜時間脈絡｜場域｜核心活動）；使用者於 APP 修改類別時自動沉澱規則並將舊版標記 `supersededBy`。
  - **P1 語意情境理解與 GAS 語意掛鉤（[nas-server/gcal-bidirectional-sync.gs](./nas-server/gcal-bidirectional-sync.gs)）**：新增 `analyzeEventSemantics_()`（預留 `GEMINI_API_KEY`，未設定時降級為多維度語意情境評分器）將 `lte_category` / `lte_confidence` / `lte_needs_review` 寫回 `extendedProperties.private`，並新增可設每日觸發器的 `runDailySemanticAudit()`。
  - **P2 結構解析與 P3 低信心攔截（`needsReview`）**：信心度 `< 0.75` 或訊號衝突時標記 `needsReview: true`，於設定抽屜提供「🤔 待確認（有錯詢問）」面板，確認後即時寫入 `learned_rules`。
- **Synology DS923+ NAS 雙向對接窗口（[core/sync-engine.js](./core/sync-engine.js)、[docs/NAS_BRIDGE_CONTRACT.md](./docs/NAS_BRIDGE_CONTRACT.md)）**：
  - `NasBidirectionalProvider` 完整實作 4 大標準端點（`GET /api/lte/sync` 含 ETag、`POST /api/lte/upsert`、`POST /api/lte/rules/sync`、`GET /api/lte/audit/pending`），統一 `Authorization: Bearer <TOKEN>`。
  - 設定抽屜新增「同步模式切換（GAS 直連 / NAS 雙向樞紐，預設 GAS）」與「Synology NAS 同步端點（Tailscale URL，選填）」。
- **2027/01/11 後 Phase 2 Synology DS923+ NAS 導入必辦清單（正式列入）**：
  1. `life-travel-engine` 雙向日曆同步樞紐（Docker 部署 + Tailscale HTTPS）
  2. `learned_rules` 跨裝置規則庫雙向合併
  3. NAS 端排程語意分析與每日全區間稽核
  4. 收據憑證自動掛載（機票 PDF、訂房確認單、Square 收據、黑貓 QR）
- **版本與快取**：`sw.js` 升至 `life-engine-v33.4`，`index.html`、`app.js`、`GEMINI.md` 同步升至 `v33.4`。

## v33.3 (2026-12-29) — 分類與配圖 SSOT 規則引擎、全區間稽核腳本與 CI 阻斷門檻
- **規則 SSOT 與 `decisionTrace`（[core/classification-rules.js](./core/classification-rules.js)）**：
  - 收斂 `adapter.js` 與 `core/media-resolver.js` 的分散判斷至單一優先級規則表（`R01_AIRPORT_TRANSFER` → `R02_COURIER_LOGISTICS` → `R03_FLIGHT` → `R04_CAR_DETAILING` → `R05_MEDICAL_DENTAL` → `R06_HOME_TUTORING` → `R07_SAS_CCA_CAMPUS` → `R08_GROUND_TRANSIT` → `R09–R15` → `R99_FALLBACK`），每次解析輸出 `decisionTrace`（`matchedRuleId`、`priority`、`excludedBy`、`mediaKey`、`fallbackUsed`）。
  - 校園 CCA（Linus 平日 `15:00–17:30` 放學後 `Creative Mentors` / `Strings Exchange` / `Astronomy` / `Swimming Squad B` / `SAS` / `- S2`）統一命中 `R07_SAS_CCA_CAMPUS` 並採用 **SAS 校名建築圖**（`school-sas-campus.webp`）；明確排除 `@home` 與晚間 `>= 18:00`（如 `18:30 Linus Chinese class@home` 命中 `R06_HOME_TUTORING` → `school-tutoring-lesson.webp`）。
  - `ui-modules.js` 僅消費解析結果並寫入 `data-decision-rule`；`app.js` 側欄檢視器補入 `date`/`time` 確保側欄縮圖與主卡片 100% 一致。
- **全區間稽核與 CI 強制流程**：
  - 新增 [scripts/audit-classification.mjs](./scripts/audit-classification.mjs) 與 GitHub Actions [audit-and-deploy.yml](./.github/workflows/audit-and-deploy.yml)（違規即 `exit 1` 阻斷部署），建立強制流程：**規則變更 → 重跑稽核 → 附帶稽核摘要**。
  - **全區間稽核結果（`2026-12-19` ～ `2027-06-30` 展開週期事件＋快照＋L3 卡包，共 `195` 筆）**：**`PASS`（違規數 `0`）**；`R07_SAS_CCA_CAMPUS` 42 筆、`R06_HOME_TUTORING` 21 筆、`R03_FLIGHT` 24 筆、`R01_AIRPORT_TRANSFER` 4 筆、`R02_COURIER_LOGISTICS` 1 筆、`R05_MEDICAL_DENTAL` 7 筆；Fallback 54 筆（`27.69%`，全為休假／家庭聚會等通用事件）；SW 預快取缺檔 `0`、`setInterval = 0`。詳見 [docs/AUDIT_REPORT.md](./docs/AUDIT_REPORT.md) 與 [docs/audit-report.json](./docs/audit-report.json)。
- **快取與版本**：`sw.js` 升至 `life-engine-v33.3`（納入 `./core/classification-rules.js`），`index.html`、`app.js`、`GEMINI.md` 同步升至 `v33.3`。

## v33.1 (2026-12-29) — 深色模式 `<strong>` 對比修復、全航班 9 件行李對齊與接送機解析精準化
- **深色模式 `<strong>` / `<b>` 黑底黑字全局根治（`styles.css`）**：針對 `html[data-sky="night"]` 下 `#tabMountPoint .card`、`.desk-inspector-card`、`.flight-benefit-grid`、`.transfer-driver-card`、`.detail-card`、`.kv-row`、`.dispatch-box`、`.tip-box` 與 `#settingsDrawer` 強制覆寫為高對比 `#f8fafc`（標籤為 `#93c5fd`），本機無頭 Chrome 實測 22 個 `<strong>` 全數為 `rgb(248, 250, 252)`，零黑底黑字。
- **全航班行李額度對齊 9 件（`app.js`、`packs/L3-202701-madarao-ski.json`、`data/trip-snapshot.json`）**：全面修正為 B/Y 基本 6 件＋Tammy `SQ*G` (`594PWM`) +1＋Wayne 長榮銀卡 (`3320520361`) +1＋Linus 長榮銀卡 (`3330261712`) +1 ＝ **全家共 9 件免費托運**（大件／雪具超過 158cm 優先掛 `594PWM` 取得 Priority 橘標，報到時跨 PNR 合併辦理）；全專案 0 筆「7 件」或「無加件」殘留。
- **接送機解析器精準化（`adapter.js` `parseAirportTransfer`）**：優先提取「司機」後方姓名與電話（實測 `劉騰驤` / `0953-100134`，不再誤抓乘客 `陳先生 0975537357`）、自動去除車型尾端「謝謝」等贅字、完整顯示 `出發地 → 目的地`、剔除已提取與重複資訊後若無剩餘自動隱藏「精簡備註」列。
- **快取與版本**：`sw.js` 升版至 `life-engine-v33.1`，`index.html`、`app.js`、`GEMINI.md` 同步升至 `v33.1`。

## v33.0 (2026-12-29) — 生產級 Google Calendar 雙向同步架構（省流量＋低記憶體）
- **行動流量最佳化**：
  - 新增 [nas-server/gcal-bidirectional-sync.gs](./nas-server/gcal-bidirectional-sync.gs)（v4，Advanced Calendar Service）與 [docs/GCAL_BIDIRECTIONAL_DEPLOY.md](./docs/GCAL_BIDIRECTIONAL_DEPLOY.md)：支援 `syncToken` 增量拉取、`410 Gone` 自動降級重置、`fields` 欄位遮罩縮減傳輸量，以及無痕 `extendedProperties.private`（`lte_uid` / `lte_category` / `lte_timezone`）。
  - 全面移除 `setInterval` 背景輪詢（`core/calendar-provider.js` 改為 `AbortController` 事件驅動）；僅於編輯後 2 秒（Outbox 合併）、手動按鈕或 `visibilitychange` 距離上次同步 >180 秒時觸發，並提供「僅手動同步（省流量模式）」開關。
- **低記憶體（RAM）與 iOS Safari 防閃退控管**：
  - `db.js` 升版 `DB_VERSION = 3`（延續 singleton `_dbPromise`＋`onblocked`＋逾時防鎖死），新增 `events_base`、`sync_outbox`、`deleted_archive`（30 筆／30 天自動淘汰）與 `sync_logs`（50 筆自動淘汰）；`stripBinaryPayload()` 強制禁止 Base64／Blob 進入狀態樹。
  - 設定抽屜、衝突比對 Modal 與全螢幕預覽窗關閉時以 `AbortController` 解除監聽、清空動態 `innerHTML` 並呼叫 `URL.revokeObjectURL()`（不影響既有點擊空白處收合卡片邏輯）。
- **雙向同步與 UI**：
  - 新增 [core/sync-engine.js](./core/sync-engine.js)：抽離 `CalendarSyncProvider` 介面，實作 `GasCalendarProvider`（Bearer Token 驗證），預留 `NasBidirectionalProvider` 插槽供 2027/01/11 後接軌 DS923+。
  - 完整 CRUD＋跨日曆搬移（`primary` ↔ `family` `4736ems4v2llaa8mqqju826e7s@group.calendar.google.com`）＋全天／指定時段跨時區（`Asia/Taipei` / `Asia/Tokyo` / `Asia/Singapore`）轉換＋單例 3-Way Merge 409 衝突比對 Modal＋刪除 10 秒 Toast 復原與垃圾桶還原。
- **驗證與部署**：本機無頭 Chrome 實測 `MOUNT=11910`、JS Heap `2.69 MB`、`setInterval = 0`、`console.error = 0`；`sw.js` 與 `index.html` 升版至 `v33.0`。

## v32.38 (2026-12-29) — 修復 IndexedDB 並發開啟鎖死導致 `<main>` 空白
- 根因修復（`db.js`）：新增 singleton `_dbPromise`、`onblocked`、`onversionchange` 與 2.5 秒逾時降級回傳預設資料（`DEFAULT_SETTINGS` / `DEFAULT_CACHE_DATA`），徹底解決 iOS Safari / 跨分頁下 `Promise.all([loadSettings(), loadDashboardCache()])` 卡死在 `indexedDB.open()` 的問題。
- 修正 `app.js` 頁尾硬編碼版號（移除舊字樣 `v32.35（本機預覽）`），對齊 `v32.38`。
- 本機 Chrome 無頭實測通過：`PRE_R` → `POST_R`，`MOUNT=11910`，零 console error。
- `sw.js` 升版至 `life-engine-v32.38`、`index.html` 升版至 `v32.38`。

## v32.37 (2026-12-29) — 緊急修復 `ui-modules.js` 語法錯誤導致空白頁
- 修復 `ui-modules.js` 第 684 行 `enrichAndDedupeTransit(enrichAndDedupeFlights(...))` 少一個閉括號 `)` 造成的 `SyntaxError`（導致 `app.js` 模組載入中斷、`<main>` 空白）。
- `sw.js` 升版至 `life-engine-v32.37`、`index.html` 升版至 `v32.37`，強制手機端更新快取。

## v32.36 (2026-12-29) — 解析器與卡片排版根源重構（接送機／航班／物流／防截斷）
- **資料解析層（`adapter.js`、`core/media-resolver.js`、`ui-modules.js`）**：
  - 新增 `parseAirportTransfer()`、`isAirportTransferEvent()`、`isCourierOrLogisticsEvent()`、`splitNoteAndMeta()`、`sanitizeLocation()`。
  - **接送機解析**：嚴格優先於航班解析，杜絕 `06:30`／`竹北地址` 誤判為 `BR198` 出發時間與機場；結構化擷取司機姓名、可點擊 `tel:` 電話、車號／車型、乘車人數、上下車點與關聯航班，自動去重重複地址並將 `【網頁筆記】(timestamp)` 抽離至卡片最底部折疊小字 `<details class="meta-footnote">`。
  - **全航班通用解析**：對照 `ny2027-c8k4m7` / `eva-eticket-*.pdf` 統一 `BR226` / `BR198` / `BR195` / `BR215` 航廈、當地時間＋時區（`UTC+8`/`UTC+9`）、飛行時長、艙等與跨 PNR 座位；修正 `BR195`（`22G/21J/21K`）、`BR215`（`46H/46J/46K`）與 `BR198`（`21J`／另 2 位待確認）；移除誤植「`準時不廣播`」；電子機票按鈕統一顯示 `乘客 · PNR (末四碼)`（如 `Wayne · DL9GSQ (3483)`）；並支援未來航班（如 `SQ22`、`UA2785`）通用模板。
  - **物流／一般備註清洗**：`media-resolver.js` 將黑貓／宅急便／宅配排除於 `flight` 之外，左欄改標示 `📦 宅配物流`（不再誤掛 `✈️ T1 BR198`）；`sanitizeLocation` 清除末尾多餘冒號，移除 `shortLoc` `.slice(0, 16)` 硬截斷避免 `Victoria 御茶之水本店（Vict`；新增 `enrichAndDedupeTransit()` 合併 `12/30` 重複的 `Bus to 池袋站西口` 與 `WILLER WK8207`（`15:40` / `45188422`）。
- **卡片 UI 與快取**：
  - 新增 `.transfer-driver-card` 高對比派車資訊卡、`.meta-footnote` 與不截斷提示框樣式（深淺模式皆清晰）。
  - 同步更新 `packs/L3-202701-madarao-ski.json` 與 `data/trip-snapshot.json`；`sw.js` 升至 `life-engine-v32.36`、`index.html` 升至 `v32.36`。

## v32.16 (2026-12-27 12:00，本機預覽中) — 所有旅程卡片事後更換類別與手動事件原生整合
- **本機預覽狀態**：本機目錄 `C:\Users\wayne\SynologyDrive\life-travel-engine` 已更新至 **`v32.16 · 12/27 12:00（本機預覽）`**（`sw.js` 升版至 `life-engine-v32.16`）。
- **所有旅程卡片皆可事後更換類別**：
  - 桌機右側檢視器左上角新增 **`✏️ 修訂／換類別`** 膠囊按鈕，手機版卡片展開列 **`✏️ 修訂`** 同步改為完整修訂視窗（取代原簡易 `window.prompt`）。
  - 支援 9 大內建類別（餐飲、交通／接送、航班、滑雪、家庭／拜訪、住宿、醫療、公務／證件、其他／裝備）與 **`＋ 自訂新類別...`**（持久化於 `life_custom_ev_cats_v1`），類別與地點覆寫存於 `life_event_overrides_v1` 並納入 `core/data-store.js` JSON 快照匯出／匯入。
  - 更換類別後立即更新卡片色彩漸層（`data-type`）、類別圖示（`getCategoryIconSvg`）、自動清除該卡舊換圖學習快取並依新類別重跑配圖（`resolveEventBanner`）。
- **手動新增事件原生整合至日期時間軸**：將 `life_custom_events_v25` 併入 `renderDailyTab` 按日期與時間排序渲染，享完整卡片樣式、地圖、檢視器與編輯／刪除功能，並以 `MutationObserver` 確保 `＋ 新增事件` 按鈕在切換分頁或篩選後持續顯示。

## v32.17 (2026-12-27 12:48，已正式部署至 GitHub Pages) — iOS 表單欄位對齊修復與全面發布
- **iOS Safari 表單對齊修復**：`.v25-row2` 採 `minmax(0, 1fr)` 雙欄並限定 `min-width: 0`，統一輸入框／日期／時間／下拉選單為 `40px` 等高＋`-webkit-appearance: none`，移除多行標籤換行造成的垂直錯位。
- **正式發布**：移除「本機預覽」標記並升版至 `v32.17`（`sw.js` `life-engine-v32.17`），透過 `%TEMP%` 隔離 clone 推送至 `waynewcchen-cell/life-travel-engine`（GitHub Pages）。

## v32.18 (2026-12-27 13:10，已正式部署至 GitHub Pages) — 極簡單排表頭、高頻優先按鈕配置與 Google 全日曆同步升級
- **極簡通用行事曆表頭**：
  - 移除頂部橫幅的「❄️ 雪況」與「Life Travel Engine · 雙向行事曆 & 旅程包」標籤，還原清爽全景視覺。
  - 移除表頭的標題名稱、頂部版本號（版本號僅保留於頁尾）與冗長 `Offline · Cached` 文字膠囊，將低頻「👤 視角切換」收進設定抽屜。
  - 依使用頻率與重要性重排單排 Sticky 表頭：左側「品牌標記 ＋ 成員 ＋ **`＋ 新增`** 主按鈕」；右側「**`↻`（一鍵立即同步 Google 行事曆＋狀態燈點）** → **`☀️ 光線`** → **`⚙️ 設定`**」；下方篩選列依頻率排為「時間區間 → 情境模式 → 調整版面」。
- **Google 行事曆全同步升級**：
  - 前端 `pullCalendarFromGas` 擴大為拉取**過去 7 天～未來 180 天**並帶 `includeHidden=1`，點擊表頭 `↻` 立即觸發 Google 行事曆同步並於頁尾更新同步筆數；設定抽屜新增已同步日曆明細與舊版 Apps Script 偵測提示。
  - 升級 [nas-server/gcal-readonly-sync.gs](./nas-server/gcal-readonly-sync.gs) 至 **v3**（`CalendarApp.getAllCalendars()` 含隱藏與共同日曆、支援最長 365 天與回傳日曆清單），供使用者於 Google Apps Script 一鍵更新部署。
- **行動端修訂視窗優化**：`.v25-modal` 加上 Sticky 頂部關閉列與獨立流暢捲動（`max-height: 86dvh`、`overscroll-behavior: contain`）。

## v32.19 (2026-12-27 19:15，已正式部署至 GitHub Pages) — 現地定位快取免重複詢問
- **一次授權、不再重複跳窗**：於 [core/weather-widget.js](./core/weather-widget.js) 快取已授權之現地座標與天氣預報（`life_wx_local_cache_v1`）及授權狀態（`life_wx_geo_pref_v1`）。首次授權取得座標後，日後開啟網頁直接沿用已存座標靜默更新現地天氣，不再於啟動時反覆呼叫 `navigator.geolocation.getCurrentPosition()` 跳出權限視窗。
- **手動更新定位入口**：展開天氣預報抽屜可點擊「📍 重新取得現地定位」，於移動到新城市時手動重新定位。

## v32.20 (2026-12-27 21:15，已正式部署至 GitHub Pages) — 接送機／新幹線／晚餐／樂園分類與配圖修正、星夜檢視器對比修復、信用卡官方頁按鈕
- **接送機／新幹線／晚餐／主題樂園分類與配圖修復**：
  - 修正「接機／送機」因標題含航班編號而被誤判為飛機圖示與航班配圖的問題，改為優先歸類為 `transfer`（小巴／車輛圖示 ＋ `./img/banner-van.jpg`）。
  - 補齊 `Hakutaka`／新幹線關鍵字對應 `./img/banner-shinkansen.jpg`，避免落入 Wikimedia 誤抓書法圖片。
  - 調整餐飲與滑雪判定順序（`Dinner with Madarao group` 優先歸為 `dining` 餐飲與 `./img/scene-dining-jp.jpg`，不再誤判為滑雪）。
  - 新增內建第 10 類 **`🎡 景點／樂園 (attraction)`**，自動匹配哈利波特影城、迪士尼、teamLab 等樂園景點，並過濾 Wikimedia `logo/hbo/poster/calligraphy` 雜訊圖。
- **星夜模式右側檢視器對比修復**：修正 `#v25DeskInspector` 在星夜模式下淺冰藍底搭配白字的對比錯誤，全面改為深墨藍高對比文字。
- **折價券信用卡官方頁面直達**：為所有含外部連結之折價券（含中國信託 CTBC 旅日優惠）加上獨立 **`🌐 官方頁面`** 按鈕，點擊即可開啟活動官網。

## v32.21 (2026-12-27 21:25，本機預覽中、尚未部署) — 新增汽車／美容／學校才藝類別、擴充航班代碼、移除行程摘要分享方塊、補齊桌機隱藏按鈕
- **新增 3 大內建類別（共 13 類）**：
  - **`car`（`🚙 汽車／保養`）**：汽車美容（小美容、大美容、洗車、鍍膜）、檢修、換胎、驗車、監理所（優先於 `beauty`，避免竹北大遠百小美容誤判）。
  - **`beauty`（`💆 美容／護膚`）**：海洋拉娜（La Mer）、專櫃護膚、SPA、做臉、美髮、美甲、按摩。
  - **`school`（`🎓 學校／才藝`）**：`LINUS:` 課後輔導／社團（Creative Mentors、Swimming、String Exchange、Astronomy、Chinese Class、Viola Class）與 `SAS International Fair` 等學校／社交活動。
- **擴充航空航班代號**：支援通用航空公司兩碼代碼（`SQ`、`UA`、`NH`、`JL`、`CX`、`TR` 等），正確辨識 `1/11 SQ22 UA2785` 與 `TAMMY: <航班代號>`（仍排在接送機之後）。
- **移除「行程摘要分享」方塊**，並於桌機右側檢視器左上角補上 **`🙈 隱藏`** 按鈕（僅於頁面隱藏，不影響原 Google 行事曆，可隨時於右側「已隱藏項目」恢復）。
- **部署狀態**：依指示僅更新本機，**尚未推送至 GitHub Pages**。

## v32.22 (2026-12-27 21:40，本機預覽中、尚未部署) — SAS 2026–28 行事曆整合、移除重複選圖函式、強化唯讀隱私屏蔽
- **整合 SAS 2026–27 & 2027–28 Schoolwide Calendar**：新增 [data/sas-school-calendars.js](./data/sas-school-calendars.js)，提供工具箱內建 **`🏫 學校行事曆`** 離線查閱分頁（學年切換＋假期／長假／師資進修／家長會篩選），並用於輔助判斷「上課日放學後（14:30–20:30）」之社團／家教／才藝活動（含 Gmail 查獲之 `ACSIS`、`parkrun`、`Cross Country`、`Zombie Run`、`Corak Seni`、`Strings 7`）。
- **清除重複 `resolveEventBanner` 定義**：移除 `app.js` 內殘留之舊版 `v29.0` 選圖覆寫區塊，統一由最新版 4 層語意選圖負責。
- **強化 `?mode=readonly` 隱私屏蔽**：唯讀模式自動清空 `note`、隱藏票券代碼／訂位代號複製鈕、`🎫 票證／車票／住宿大字卡`、`qr-drawer` 與個人筆記／必帶物品輸入區，避免身分與票務識別資料外洩。
- **部署狀態**：依指示僅更新本機，**尚未推送至 GitHub Pages**。

## v32.23 (2026-12-27 21:50，本機預覽中、尚未部署) — 方案 A 結構化橫幅、HTML 標籤清洗、已隱藏快捷按鈕、地圖圖釘 Tooltip
- **方案 A（Flighty 風格）卡片橫幅**：未展開卡片不再傾倒 72 字備註，改以最多 3 顆精簡關鍵膠囊呈現（航班顯示航廈／班號／座位；交通顯示站牌／車廂座位／訂位代碼；住宿顯示入住時間／代碼；一般活動顯示短地點；唯讀模式自動隱藏座位與代碼）。
- **清除橫幅 HTML 亂碼**：於 [adapter.js](./adapter.js)、[ui-modules.js](./ui-modules.js) 與 [nas-server/gcal-readonly-sync.gs](./nas-server/gcal-readonly-sync.gs) 清洗 `<p>`、`<br>` 與 `&amp;`、`&nbsp;` 等 HTML 標籤與跳脫字元。
- **已隱藏卡片一鍵跳轉恢復**：篩選列在有隱藏項目時顯示 **`👁️ 已隱藏 (N)`** 按鈕，點擊自動展開並捲動至「已隱藏項目」面板按「恢復顯示」。
- **1/25 `SAS Inservice Day` 歸入 `school` 類別**並改善 `Creative Mentors` / `Inservice` 線上選圖關鍵字。
- **地圖圖釘 Hover Tooltip 與純提示點擊**：行程與探索地圖的圖釘滑鼠移入或點擊僅跳出名稱氣泡／Popup，不再自動放大地點、展開卡片或捲動頁面。

## v32.24 (2026-12-27 21:55，本機預覽中、尚未部署) — 地圖自由縮放不跳回、修復已隱藏項目展開、新增月曆模式、學校行事曆原版 PDF 檢視
- **修復地圖縮放跳回與頁面重設**：啟用 `scrollWheelZoom`、`touchZoom`、`dragging`、`doubleClickZoom` 與事件隔離；`syncGoogleCalendar` 僅在資料實際異動時重繪，`refreshV8` 於地圖已掛載時不強制覆蓋 DOM；點選卡片改採 `panTo` 不覆寫使用者縮放倍率。
- **修復「已隱藏項目」無法展開**：改用明確 JS 切換按鈕（`#hiddenPanelToggleBtn` ＋ `#hiddenPanelBody`）取代 `<details><summary>`，手機與桌機皆可穩定展開並按「恢復顯示」。
- **新增「☰ 條列 ／ 🗓️ 日曆」月曆模式**：提供 7 欄月曆網格（含上月／今天／下月切換、今日框、SAS 停課日「休」標記、各色行程圓點，點選日期於下方檢視當日卡片）。
- **學校行事曆支援原版 PDF 檢視**：新增 `☰ 條列 / 📄 原版 PDF` 切換（內嵌 `./docs/sas-2026-27.pdf`、`./docs/sas-2027-28.pdf`，亦支援現場挑選本機 PDF 預覽）。
- **部署狀態**：依指示僅更新本機，**尚未推送至 GitHub Pages**。

## v32.25 (2026-12-27 22:15，本機預覽中、尚未部署) — 行程頁「🏫 對照 SAS」快速抽屜、PDF 404 友善提示與圖庫規劃 Handoff
- **檢視旅程快速對照 SAS 行事曆**：於行程頁篩選列新增 **`🏫 對照 SAS`** 按鈕，點擊彈出覆蓋抽屜可即時切換 2026–27 / 2027–28 學年並篩選停課／長假／師資進修／家長會，免跳轉分頁即可邊看行程邊對照。
- **修正 PDF 未放置時顯示 404 錯誤框**：在工具箱學校行事曆分頁偵測 `./docs/sas-*.pdf`，若尚未放入檔案則自動顯示友善說明與「📂 開啟本機 PDF 檔」按鈕，不再出現原始 404 畫面。
- **Gemini 圖庫自動化 Handoff 文件**：新增 [docs/GEMINI_IMAGE_LIBRARY_HANDOFF.md](./docs/GEMINI_IMAGE_LIBRARY_HANDOFF.md)，彙整目前狀態、13 大類別、30 張本地圖庫體檢、15 個專屬圖庫缺口與可直接貼給 Gemini 討論的提示詞。
- **部署狀態**：依指示僅更新本機，**尚未推送至 GitHub Pages**。
