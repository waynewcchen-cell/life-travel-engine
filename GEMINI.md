# Life Travel Engine — GEMINI.md

- **專案定位**：通用旅遊與生活 PWA 引擎（目前基準 **`v33.3`**，完全獨立於 `ny2027-c8k4m7` 與 `japan-coupons`）。
- **技術棧**：原生 HTML / CSS / Vanilla JS Modules + IndexedDB v3（singleton 防鎖死＋滾動上限）+ Service Worker（`life-engine-v33.3`，`dynamic-media-cache` 上限 25 張）。
- **分類與配圖 SSOT 稽核鐵律（v33.3）**：所有分類與配圖規則統一收斂於 `core/classification-rules.js`（輸出 `decisionTrace`），UI 層嚴禁另行覆寫類別或圖片。每次調整規則必須執行強制流程：**規則變更 → 重跑 `node scripts/audit-classification.mjs`（更新 `docs/audit-report.json` 與 `docs/AUDIT_REPORT.md`）→ 附帶稽核摘要**；GitHub Actions（`.github/workflows/audit-and-deploy.yml`）違規即阻斷。
- **同步與效能鐵律（v33.0）**：嚴禁 `setInterval` 背景輪詢；全面採用 `CalendarSyncProvider`（`GasCalendarProvider` `syncToken` 增量＋預留 `NasBidirectionalProvider` 插槽）、無痕 `extendedProperties.private`、純文字狀態樹（禁止 Base64/Blob）與 `AbortController` 監聽器回收。
- **Git 規範**：嚴禁在 `C:\Users\wayne\SynologyDrive\life-travel-engine` 建立 `.git`。
- **GitHub Pages 部署規範**：推送 GitHub Pages 一律複製專案至 `%TEMP%` 進行隔離操作，不得於 SynologyDrive 原目錄執行 Git 操作。
