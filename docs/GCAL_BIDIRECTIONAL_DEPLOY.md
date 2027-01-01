# Google Calendar 雙向同步 GAS 後端部署指南（v33.5 / GAS v5 全日曆版）

本指南對應專案內 [gcal-bidirectional-sync.gs](../nas-server/gcal-bidirectional-sync.gs)，採用 **Google Calendar API 進階服務（Advanced Calendar Service）**，支援**自動拉取帳號下全部日曆**（個人、家庭、工作、學校、共享日曆，預設自動略過系統國定假日 feed，可於 App 勾選納入）、`syncToken` 增量省流量拉取、`fields` 欄位遮罩、無痕 `extendedProperties.private`、跨日曆搬移（`primary` ↔ `family`）與 `etag` 409 衝突偵測。

---

## 步驟 1：貼上程式碼並啟用「Google Calendar API」進階服務
1. 開啟現有 Google Apps Script 專案（或至 https://script.google.com 新建專案）。
2. 將 [nas-server/gcal-bidirectional-sync.gs](../nas-server/gcal-bidirectional-sync.gs) 全文貼上覆蓋至 `Code.gs` 並儲存。
3. 在左側選單點選 **「服務 (+)」** → 搜尋並選取 **`Google Calendar API`** → 識別碼保持預設 **`Calendar`** → 點選「新增」。

## 步驟 2：設定安全 Bearer Token（不寫死在程式碼）
1. 在左側選單點選 **「專案設定（齒輪）」** → 捲至最下方 **「指令碼屬性（Script Properties）」** → 點選「新增指令碼屬性」。
2. 新增以下屬性：
   - `LTE_SYNC_TOKEN`：填入一組自訂高強度密鑰（例：`lte-prod-2027-xxxx`，稍後填入 App 設定抽屜）。
   - `LTE_FAMILY_CAL_ID`（選填，已預設填入）：`4736ems4v2llaa8mqqju826e7s@group.calendar.google.com`。

## 步驟 3：部署或更新 Web App
1. 右上角點選 **「部署」→「管理部署作業」**（若首次則選「新增部署作業」）。
2. 若為更新既有部署：點選右上角鉛筆圖示 → 版本選 **「新版本」** → 點選 **「部署」**（`/exec` 網址會維持不變！）。
3. 確認設定：
   - 執行身分：**我（您的 Google 帳號）**
   - 誰可以存取：**所有人**（實際存取由 `LTE_SYNC_TOKEN` Bearer Token 保護）

## 步驟 4：於 Life Travel Engine App 啟用與多裝置一鍵綁定
1. 開啟 App 右上角 **「⚙️ 設定」** → **「Google 行事曆雙向同步」**（或直接點頁面頂端 `🔑 填入同步金鑰` 按鈕）。
2. 填入 `LTE_SYNC_TOKEN`，點選 **「🔄 立即同步」** 即可拉取全部行事曆。
3. 若要在其他手機／平板快速啟用，可點選 **「🔗 複製綁定連結」**（產出含 `#lte_token=...` 的私密連結，hash 片段不會傳送至 GitHub 伺服器，在新裝置開啟後會自動存入本機並立即清除網址列）。
