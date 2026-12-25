# Life Travel Engine — GEMINI Handoff Guide (v28.5)

> 每次開啟新對話與 Gemini 討論 `life-travel-engine` 時，可直接貼上本文件作為背景知識。

## 1. 專案定位與雙模式架構
- **核心目標**：通用旅遊與生活 PWA 引擎，視覺與互動 1:1 對齊 `ny2027-c8k4m7`（2027 新年假期滑雪 APP）。
- **技術棧**：原生 HTML / CSS / Vanilla JS Modules + IndexedDB + Service Worker（零外部框架）。
- **雙角色模式**：
  - **Author（作者／家人）**：完整讀寫權限，支援 Google 行事曆雙向同步（`sync.js`）、私人／家庭行程切換、3D 雙滾輪時間選擇器與 `.desk-inspector` 編輯。
  - **Companion（同行者唯讀）**：透過 `?role=companion&start=YYYY-MM-DD&end=YYYY-MM-DD` 進入，自動鎖定固定日期區間、隱藏 `[data-visibility="private"]` 與 `.decider-only` 編輯按鈕。

## 2. 檔案職責
- `index.html`：4 層景深 `.hero`、Sticky Header、雙分頁（`行程總覽` / `探索與地圖`）、版本時間戳記（`v28.x · MM/DD HH:MM`）。
- `styles.css`：四時天色（`dawn/day/dusk/night`）、暗模式深色高對比卡片（一般 `#121E36`、私人 `#161D36`、家庭 `#241D15`）、零銳角幾何（`22px` / `16px` / `12px` / `9999px`）、`ny2027` 語意按鈕。
- `app.js`：`beforeTop` 視覺錨點原地鎖定展開／閉合（不跳表頭）、3D 雙滾輪時間選擇器（`isSyncingWheel` 220ms 保護）、Companion 網址參數解析。
- `ui-modules.js`：`.day-block` + `.day-gutter`（`MM/DD`、`SUN–SAT`、`TODAY`）、`.p-bg-img` 右側羽化配圖、探索頁 `.exp-map-box` + `--explore-map-offset`。
- `sw.js`：`life-engine-v28.3-static`（含 19 張本地圖庫）+ `dynamic-media-cache-v28`（LRU 上限 25 張）。

## 3. 嚴格開發規範
1. **Git 隔離**：嚴禁在 `C:\Users\wayne\SynologyDrive\life-travel-engine` 建立 `.git`，一律複製至 `%TEMP%\life-travel-engine-deploy` 進行 commit & push。
2. **禁止事項**：不隨意更動 JSON 資料結構、LocalStorage 鍵名，不新增多餘分頁，不在離線/`saveData` 時發送外部抓圖請求。
