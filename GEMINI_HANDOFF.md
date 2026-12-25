# Life Travel Engine — GEMINI Handoff Guide (v30.0)

> 每次開啟新對話與 Gemini 討論 `life-travel-engine` 時，可直接貼上本文件作為背景知識。

## 1. 專案定位與基線狀態（v30.0 · 2026-12-26）
- **核心目標**：通用日常行事曆＋旅遊卡包 PWA 引擎，視覺與互動已 1:1 對齊 `ny2027-c8k4m7`（v56）。
- **技術棧**：原生 HTML / CSS / Vanilla JS Modules + IndexedDB + Service Worker（零外部框架）。
- **雙角色模式**：
  - **Author（作者／家人）**：完整讀寫、3D 雙滾輪時間選擇器、個人＋家庭共用行事曆、`✎ 調整版面`。
  - **Companion（同行者唯讀）**：透過 `?role=companion&start=YYYY-MM-DD&end=YYYY-MM-DD` 鎖定固定日期區間，隱藏 `[data-visibility="private"]` 與 `.decider-only`。

## 2. 已完成的 v30.0 核心能力
- **版面與視覺**：4 層景深 `.hero`、4 檔輕鬆色彩學天色（含極光暮藍星夜）、`.map-layout` 透明雙欄、9 大類別無底框 SVG 圖示（Hover/Click 顯示類別氣泡）、右側貼齊羽化配圖（`.p-bg-img`）、冰藍右側檢視器。
- **分層智慧按鈕（桌機＋手機同步）**：主行動 1–2 顆（登機證／報到、Visit Japan Web、司機大字卡、雪況）＋ 次要膠囊（出發／目的地雙地圖、機場平面圖、官網）＋ 點代碼直接複製；報到櫃台資訊置於說明列；無預設 Apple Maps。
- **篩選與搜尋**：
  - 原地關鍵詞篩選（事件委派不跳出焦點）＋ 動態快速篩選建議膠囊（`#quickFilterChips`）。
  - `🎫 旅遊票證大字卡` 自動過濾出航班、交通、住宿或具票證代碼之事件。
- **4 層語意選圖與學習記憶**：第 0 順位使用者換圖記憶（`life_media_learning_v1`）→ 第 1 順位機構／餐飲／飯店 → 第 2 順位活動意涵 → 第 3 順位過濾黑白老照之 Wikimedia 線上補圖（離線/`saveData` 零外部請求）。
- **跨裝置工具與版面記憶**：
  - 內容共用：ArcGIS World Street Map（行程＋探索雙頁）、多幣別即時雙向速算（TWD/JPY/USD/SGD＋新增幣別，點選自動清空）、3 日可排序互動天氣表（直連官方氣象網）。
  - 版面獨立：`✎ 調整版面`（`↑`/`↓`/`👁️ 隱藏`/一鍵復原），桌機（`life_layout_desktop_v1`）與手機（`life_layout_mobile_v1`）獨立記憶。

## 3. 嚴格開發規範與後續規劃
1. **Git 隔離**：`C:\Users\wayne\SynologyDrive\life-travel-engine` 嚴禁建立 `.git`，一律透過 `%TEMP%\life-travel-engine-deploy` commit & push 至 `origin/main`。
2. **快取上限**：`sw.js`（`life-engine-v30.0`）維持 `dynamic-media-cache-v28` 上限 25 張。
3. **2027/01/09 後規劃**：接通 Synology DS923+ / Google Calendar 雙向同步 API、將學習記憶庫與個人行事曆跨裝置同步、評估新分頁擴充。
