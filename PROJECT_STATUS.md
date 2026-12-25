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
