# Life Travel Engine — 模組化架構藍圖與開發計畫（v31 定案）

> **文件狀態**：已與使用者對齊共識（2026-12-26 定案，持續迭代）  
> **目前版本基準**：`v30.1` → 進入 `v31` 模組化階段  
> **發布網址**：`https://waynewcchen-cell.github.io/life-travel-engine/`（由 `%TEMP%\life-travel-engine-deploy` 隔離推送）

---

## 一、 嚴格邊界與開發鐵律（必守）

1. **專案隔離**：僅限 `life-travel-engine`；`ny2027-c8k4m7`（滑雪 App）維持 `v57` 正式凍結，完全不更動。
2. **Git 隔離**：嚴禁在 `C:\Users\wayne\SynologyDrive` 內任何目錄建立 `.git`；所有 Git 與 GitHub Pages 推送一律於 `%TEMP%\life-travel-engine-deploy` 執行。
3. **資料儲存與同步策略**：
   - 統一資料目錄：`C:\Users\wayne\SynologyDrive\Travel\_engine-data\`（由 Synology Drive 自動同步至 NAS）。
   - **Offline-First 優先**：所有前端異動先寫入本機 IndexedDB / localStorage（旅途離線 100% 穩定），並提供一鍵匯出／匯入完整 JSON 快照，以及可選開啟的 **NAS 測試版雙向寫入開關**（連不上時自動靜默降級回 `pendingOps` 佇列）。
   - **Google OAuth 正式雙向寫入**：維持延後至 2027/01/09 回國後接續，行前以唯讀快照 ＋ 前端 `hiddenIds` 軟隱藏保障安全。
4. **模型紀律**：版面佈局、CSS 互動、跨檔案快照架構與模組設計使用 Neon Medium 級別模型推理；額度接近 15% 安全底線即暫停回報。

---

## 二、 底部導覽架構（2～4 格動態主分頁 ＋ 設定抽屜）

依循 NN/g 可見性原則與 Material Design 3 行動導覽準則：

| 底部主分頁 | 日常極簡 | 國內輕旅 | 海外團體 | 定位與核心功能 |
| :--- | :---: | :---: | :---: | :--- |
| **1. 行程（`daily`）** | ✅ | ✅ | ✅ | 時間軸、天氣、票證大字卡、**前端軟隱藏（`hiddenIds`）**、智慧掛載提醒、頂部工具箱快捷膠囊 |
| **2. 探索與地圖（`explore`）** | ✅ | ✅ | ✅ | 互動地圖、非本地（排除竹北／新加坡）地緣智慧推薦、手動單筆新增＋JSON/CSV 匯入 |
| **3. 折價券（`coupons`）** | — | — | ✅ | 原生內建、家人專用、依地區／日期自動篩選、結帳一秒出示條碼、手動＋JSON/CSV 匯入 |
| **4. 工具箱（`toolkit`）** | — | ✅ | ✅ | 整合型工具總管（內部 Segmented Tabs）：**🧳 行前與行李（含 `02-docs-web/` 憑證）**、**💴 旅費與分攤**、**🛍️ 採購／代購清單（連動折價券）**、**🪪 旅途大字卡／緊急備忘** |

- **系統與權限（原 `system`）**：不再佔用底部獨立分頁，完整收斂至右上角 **`⚙️ 設定抽屜`**（`decider-only` 控管），內含情境 Presets、分頁／微模組開關、PIN 鎖管理、NAS 狀態診斷與測試同步開關。

---

## 三、 權限保護（PIN Lock，相容滑雪 APP 機制）

- 一般檢視與展開卡片**免密碼**順暢瀏覽。
- 凡涉及**修改行程、解除隱藏、新增／刪除／匯入折價券或資料包、變更設定**，皆須通過 PIN 驗證。
- 本機不寫死明碼（以 SHA-256 雜湊存於 `localStorage`），解鎖後記住本機工作階段；若連接遠端 Apps Script / NAS API，會比照滑雪 APP 以 `{ ...payload, pin }` 傳送驗證，遇 `PIN_INVALID` 自動清除重試。

---

## 四、 7 階段開發順序

1. **階段 1**：藍圖定案、分頁骨架重構（`daily` / `explore` / `coupons` / `toolkit`）、設定抽屜整合（Presets ＋ 系統診斷）與 PIN 鎖底座。
2. **階段 2**：`daily` 前端軟隱藏（`hiddenIds`）＋ 旅程感知智慧掛載提醒 ＋ 頂部工具箱快捷膠囊。
3. **階段 3**：`C:\Users\wayne\SynologyDrive\Travel\_engine-data\` 標準資料層 ＋ Offline-First 匯出／匯入 ＋ 測試版 NAS 寫入通道。
4. **階段 4**：`coupons` 原生折價券分頁（自動地區篩選 ＋ 手動新增 ＋ JSON/CSV 匯入）。
5. **階段 5**：`toolkit` 旅途工具箱四大微模組（行前與行李、旅費與分攤、日本採購清單連動折價券、旅途大字卡／緊急備忘）。
6. **階段 6**：`explore` 非本地地緣智慧推薦 ＋ 手動／JSON／CSV 三軌匯入強化。
7. **階段 7**：方案 A 新版 ICON 產製、PWA 快取升版與 GitHub Pages 線上實測。
