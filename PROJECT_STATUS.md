# PROJECT_STATUS.md

## 目前狀態
- **版本**：`life-engine-v5`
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

## 2027/01/09 回國後啟動待辦清單
- 微調「探索與地圖」分頁深色模式下 Google Maps 連結文字對比度。
