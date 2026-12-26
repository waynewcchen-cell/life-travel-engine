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
