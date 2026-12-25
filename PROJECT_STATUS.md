# PROJECT_STATUS.md

## 目前狀態
- **版本**：`life-engine-v23.1`
- **架構**：原生 HTML / CSS / Vanilla JS Modules + IndexedDB + Service Worker
- **已實作功能**：
  - `manifest.json` 與 `sw.js`（靜態殼與動態資料快取分離，`dynamic-media-cache` 上限 25 筆）
  - IndexedDB 0ms 首屏快取渲染與 `pendingOps` 離線草稿佇列（`db.js`）
  - 背景 2000ms `AbortController` 探測 NAS `test/ping.json` 與 `status/latest.json`（`sync.js`）
  - 完整移植《2027 新年假期》v53 視覺系統（4-mode 天光、4 層 Hero 遮罩、`#ambientCanvas` 結晶飄雪、`.puzzle-stack` 交錯堆疊、`.desk-inspector` 雙欄檢視器、`.day-gutter`、語意按鈕、`.share-fab`、精簡 `.bnav` 與無底框客製 SVG）
  - 宣告式模塊註冊表（`module-registry.js`）與雙層開關：支援 `daily`、`trip`、`explore`、`system`（預設卸載）分頁級掛載/卸載，以及各分頁內微模塊獨立顯示/隱藏（依 `wayne` / `tammy` 分別存於 IndexedDB）
  - 資料轉接層（`adapter.js`）：優先讀取 `family-rules.json`、`profile-{userId}.json` 與 `packs/index.json`（含 `scope` 標記、必帶物品抓取、家庭筆記、✏️ 修訂、🔄 零 AI 換圖與回收桶復原）
  - 階層式設定頁（使用者切換 `wayne` / `tammy`、滾動天數、模組開關、NAS URL）

## 部署備忘
- 推送 GitHub Pages 一律複製到 `%TEMP%` 隔離操作，嚴禁在 `C:\Users\wayne\SynologyDrive\life-travel-engine` 建立 `.git`。


## life-travel-engine 未來修訂事項（2027/01/09 後）
1. 區間設定改名為「行事曆」，支援固定週數選擇（如 1 週 / 2 週 / 4 週）及自訂起始與到期日。
2. 將設定與分頁中的「假期卡包（掛載）」統一更名為「旅遊行程」。

## v18.5 實機驗收與 GitHub 備份紀錄（2026/12/25）
- `life-travel-engine` v18.5 實機驗收通過，已建立 GitHub 倉庫 `https://github.com/waynewcchen-cell/life-travel-engine` 並推送至 `main` 分支（基準 commit `c007958c05f897b6a57572a481b7230279128ffd`，含 `ui-modules.js` 的 `enabledIds` `Set` 防呆修復）。

## v23.1 緊急修復 v23 模組語法中斷與防呆保護（2026/12/25）
- 修復 `ui-modules.js` 中 `renderPlaceholderSlotTab`、`renderWeatherWidget`、`renderPinnedReminderBanner` 與 `getViewMode` 誤置於 `renderDailyTab` 函式體內導致的 ES Module 語法錯誤，恢復主畫面與底部雙分頁導覽列完整渲染。
- 於 `app.js` 的 `renderActiveTab()` 加入 `try-catch` 防呆保護，避免單一區塊異常癱瘓整頁與底部導覽列。
- 更新版號為 `v23.1`（`APP_VERSION`、`index.html`、`sw.js` 快取名稱 `life-engine-v23.1`）。
- 鎖定 `life_view_mode` 單一來源並互斥切換容器 class（`view-compact` / `view-detail` 與 `data-view-mode`），於 `app.js` 綁定 `lte-rerender-tab` 與 `renderSeq` 渲染權杖消除非同步競態，並將 `sw.js` `self.clients.claim()` 移入 `waitUntil` 確保快取清理完成後才接管頁面；連續重整 4 次實測「行程總覽」與「探索與地圖」版面一致不跳動。

## v23 架構收斂雙分頁、可插拔擴充插槽與天氣／提醒移植（2026/12/25）
- 合併「行事曆」與「旅遊行程」為單一主分頁「行程總覽」，底部導覽列預設僅顯示「行程總覽」與「探索與地圖」。
- 於「行程總覽」控制列新增檢視模式切換（「日常精簡」vs.「旅遊票證大字卡」，存入 `localStorage` 的 `life_view_mode`）。
- 於 `module-registry.js` 預留 `coupons`（折價券）與 `finance`（財務與匯率）可插拔擴充插槽（預設未掛載）。
- 移植 `ny2027-c8k4m7` 頂部天氣方塊（台北 / 斑尾高原與外部預報連結）及近期重要行程置頂提醒橫幅。
- 更新版號為 `v23`（`APP_VERSION`、`index.html`、`sw.js` 快取名稱 `life-engine-v23`）。

## v22 深色卡片對比修正、25 張媒體快取、全螢幕憑證與三層零額度換圖（2026/12/25）
- 修正深色模式（`html[data-sky="night"]` 與 `@media (prefers-color-scheme: dark)`）下 `.trip-card`、`.puzzle-card`、`.cal-range-bar` 的深色半透明底色（`rgba(15, 28, 52, 0.88)`）與淺色文字、高對比按鈕。
- 於 `sw.js` 建立 `dynamic-media-cache-v22`，對外部圖片與媒體實施 FIFO 最多 25 張上限淘汰機制。
- 於 `ui-modules.js` 新增全螢幕憑證／確認碼／圖片預覽（高對比白底與關閉釋放記憶體）及三層選圖規則（場館/交通/航空關鍵字 → 活動類型 → 場景預設 `family`/`visit`/`business`）與純本機「🔄 換圖」按鈕。
- 更新版號為 `v22`（`APP_VERSION`、`index.html`、`sw.js` 快取名稱 `life-engine-v22`）。

## v21 重整防閃白、daily-30d 快取聯集合併與分頁命名統一（2026/12/25）
- 徹底消除重整閃白：在 `index.html` `<head>` 最上方加入內聯深色底色 `<style>`，並於預載入腳本依 `life_sky_mode` 立即設定 `document.documentElement.style.backgroundColor`。
- 修正舊快取遮蔽新版 `daily-30d.json`：於 `pack-engine.js` 將本機 fetch 到的 `daily-30d.json` 與 `localStorage` 快取依 `eventId`/`id` 進行聯集合併，確保保留 `ev-transfer-tpe-br198`、`ev-transfer-tpe-br195`、`ev-transfer-tpe-br215`。
- 統一分頁命名：於 `module-registry.js` 將第一個分頁標籤由「日常 30 天」更名為「行事曆」。
- 更新版號為 `v21`（`APP_VERSION`、`index.html`、`sw.js` 快取名稱 `life-engine-v21`）。

## v20 行事曆區間、命名統一與真實行程擴充（2026/12/25）
- 統一介面命名：將「區間設定」更名為「行事曆」，「假期卡包（掛載）」更名為「旅遊行程」。
- 首頁新增行事曆區間切換列（1 週 7 天、2 週 14 天、4 週 30 天、自訂起訖日），狀態保存於 `localStorage`（`life_cal_range`），即時過濾日常與已掛載旅遊行程。
- 支援 `calendarType`（`personal` 個人 / `family` 家庭共用）色彩徽章與左邊框語意，並依角色過濾私人行程。
- 擴充 `data/seed/daily-30d.json`，補入 2026-12-30（BR198 送機）、2027-01-08（BR195 接機）與 2027-01-10（BR215 返新加坡）真實行程測試資料。
- 更新版號為 `v20`（`APP_VERSION`、`index.html`、`sw.js` 快取名稱 `life-engine-v20`）。

## v19 視覺對齊與深色對比度修正（2026/12/25）
- 修正深色模式（`data-sky="night"`）下「探索與地圖」與首頁卡片中 Google Maps、Apple 地圖外部連結的按鈕層級與對比度。
- 新增 `index.html` 預載入深色背景防閃白腳本與 `appVerBadge` 深色模式適配，並更新版號為 `v19`（`APP_VERSION`、`index.html`、`sw.js` 快取名稱 `life-engine-v19`）。
- 完成 `data/seed/daily-30d.json`、`BUILTIN_L3_FALLBACK`（`L3-202701-madarao-ski`、`L3-202702-kl-bbcc`）與 `BUILTIN_EXPLORE_SPOTS` 資料欄位檢核。
