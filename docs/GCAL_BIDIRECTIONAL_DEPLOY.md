# Google Calendar 雙向同步 GAS 後端部署指南（v33.0）

本指南對應專案內 [gcal-bidirectional-sync.gs](../nas-server/gcal-bidirectional-sync.gs)，採用 **Google Calendar API 進階服務（Advanced Calendar Service）**，支援 `syncToken` 增量省流量拉取、`fields` 欄位遮罩、無痕 `extendedProperties.private`、跨日曆搬移（`primary` ↔ `family`）與 `etag` 409 衝突偵測。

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

## 步驟 3：部署為 Web App
1. 右上角點選 **「部署」→「管理部署作業」**（若首次則選「新增部署作業」）。
2. 類型選擇 **「網頁應用程式」**，設定：
   - 執行身分：**我（您的 Google 帳號）**
   - 誰可以存取：**所有人**（實際存取由 `LTE_SYNC_TOKEN` Bearer Token 保護）
3. 點選「部署」並完成 OAuth 授權，複製產出的 **`/exec` 網址**。

## 步驟 4：於 Life Travel Engine App 啟用
1. 開啟 App 右上角 **「⚙️ 設定」** → **「Google 行事曆雙向同步（v33.0）」**。
2. 填入 `/exec` 網址與 `LTE_SYNC_TOKEN`，確認 `family` Calendar ID（預設已填妥）。
3. 視行動網路需求選擇開啟或關閉 **「僅手動同步（省流量模式）」**，點選「立即同步」即可生效。
