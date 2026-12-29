# Life Travel Engine — GEMINI.md

- **專案定位**：通用旅遊與生活 PWA 引擎（目前基準 **`v33.4`**，完全獨立於 `ny2027-c8k4m7` 與 `japan-coupons`）。
- **技術棧**：原生 HTML / CSS / Vanilla JS Modules + IndexedDB v4（singleton 防鎖死＋`learned_rules` 學習閉環＋滾動上限）+ Service Worker（`life-engine-v33.4`，`dynamic-media-cache` 上限 25 張）。
- **四層語意判讀與稽核鐵律（v33.4）**：`core/classification-rules.js` 為唯一 SSOT（P0 人工定案與 `learned_rules` → P1 語意情境理解 → P2 結構解析 → P3 低信心 `needsReview` 主動提問佇列）。每次調整規則必須執行：**規則變更 → 重跑 `node scripts/audit-classification.mjs` → 附帶稽核摘要**；GitHub Actions 違規即阻斷。
- **2027/01/11 後 Phase 2 Synology DS923+ NAS 導入必辦清單**（詳見 `docs/NAS_BRIDGE_CONTRACT.md`）：
  1. `life-travel-engine` 雙向日曆同步樞紐（`GET /api/lte/sync`、`POST /api/lte/upsert`）
  2. `learned_rules` 跨裝置規則庫雙向合併（`POST /api/lte/rules/sync`）
  3. NAS 端排程語意分析與每日稽核（`GET /api/lte/audit/pending`）
  4. 收據憑證自動掛載（機票 PDF、訂房確認單、Square 收據、黑貓 QR）
- **同步與效能鐵律（v33.0）**：嚴禁 `setInterval` 背景輪詢；全面採用 `CalendarSyncProvider`（`GasCalendarProvider` `syncToken` 增量＋預留 `NasBidirectionalProvider` 插槽）、無痕 `extendedProperties.private`、純文字狀態樹（禁止 Base64/Blob）與 `AbortController` 監聽器回收。
- **Git 規範**：嚴禁在 `C:\Users\wayne\SynologyDrive\life-travel-engine` 建立 `.git`。
- **GitHub Pages 部署規範**：推送 GitHub Pages 一律複製專案至 `%TEMP%` 進行隔離操作，不得於 SynologyDrive 原目錄執行 Git 操作。
