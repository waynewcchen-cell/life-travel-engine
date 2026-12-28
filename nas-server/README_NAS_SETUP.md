# Synology DS923+ 24/7 自有雲自動化部署指南（方案三）

> **目標**：充分利用 DS923+ 24 小時開機特性，做到**零 AI 手動介入**、**極低記憶體（< 35 MB RAM）**、**外出極低流量（ETag 304 近 0 KB）**，以及**跨裝置自動同步**。

---

## 1. 架構與資源估算

| 元件 | 執行方式 | 記憶體佔用 | 外出手機流量 |
| :--- | :--- | :--- | :--- |
| `nas-server/server.mjs` | Node.js 18/20+ 內建模組（**零 `npm install`**） | 約 **25–35 MB** | 沒變動回傳 `304 Not Modified`（**< 0.3 KB**）；有變動僅傳 JSON（約 **3–12 KB**） |
| `nas-server/calendar-sync.mjs` | DSM 任務排程表每 15 分鐘自動執行一次 | 瞬時 ~25 MB，跑完即釋放（0 MB） | 僅在 NAS 端透過家裡固網抓取 Google Calendar，完全不耗手機流量 |
| 資料落地目錄 | `SynologyDrive/Travel/_engine-data/` | 純文字 JSON，全年度 < 1 MB | 同時自動受 Synology Drive 備份與版本控制保護 |

---

## 2. 取得 Google Calendar 私人 ICS 網址（免 OAuth 7 天過期）
1. 在電腦打開 Google Calendar → 左側點選要同步的行事曆右側 `⋮` → **「設定和共用」**。
2. 往下捲到「整合日曆」→ 複製 **「iCal 格式的私人網址」**（`https://calendar.google.com/calendar/ical/.../private-xxxx/basic.ics`）。
3. **安全提醒**：此網址等同讀取金鑰，**只放在 NAS 的 `nas-server/config.json`**，**絕不**提交到 GitHub 或貼到公開網頁。

---

## 3. DS923+ 一次性設定步驟（約 5 分鐘）

### 步驟 A：建立設定檔
將 `nas-server/config.example.json` 複製為 `nas-server/config.json`，填入：
- `dataDir`：NAS 上實際路徑（例如 `/volume1/homes/wayne/Drive/Travel/_engine-data`）
- `calendars[].icsUrl`：貼上剛才複製的 Google Calendar 私人 ICS 網址
- `pinSha256`：家庭 PIN 的 SHA-256 雜湊值（預設為 `0000` 的雜湊；改密碼後同步更新）

### 步驟 B：確認 DSM 已安裝 Node.js
在 DSM「套件中心」安裝 **Node.js v20**（無需安裝任何額外 npm 套件）。

### 步驟 C：設定「每 15 分鐘自動同步 Google 行事曆」排程
1. 開啟 DSM **控制台 → 任務排程表 → 新增 → 排程的任務 → 使用者定義指令碼**。
2. 排程設為：**每天，每 15 分鐘重複執行一次**。
3. 指令碼內容：
   ```bash
   /usr/local/bin/node /volume1/homes/wayne/Drive/life-travel-engine/nas-server/calendar-sync.mjs
   ```
4. 執行後會自動產出：
   - `daily-30d.json`（自動分類好的未來 60 天行程）
   - `events-readonly.json`（已自動剔除醫療／私事／財務個資的唯讀版）
   - `auto-explore-hints.json`（自動萃取非本地目的地，排除竹北／新加坡）

### 步驟 D：啟動 24/7 常駐 API 服務（`server.mjs`）
在 DSM **任務排程表 → 新增 → 觸發的任務 → 開機時**：
```bash
/usr/local/bin/node /volume1/homes/wayne/Drive/life-travel-engine/nas-server/server.mjs >> /volume1/homes/wayne/Drive/Travel/_engine-data/nas-server.log 2>&1 &
```

### 步驟 E：手機外出連線方式（二選一）
- **推薦（最安全）**：DS923+ 與手機皆安裝 **Tailscale**，於模組 App 設定抽屜輸入 NAS Tailscale IP（例如 `http://100.67.210.65:8765`）即可安全存取，完全不開公開 Port。
- **HTTPS 反向代理（若從 GitHub Pages HTTPS 頁面直接連線）**：在 DSM「登入入口網站 → 進階 → 反向代理伺服器」將 `https://travel-api.你的網域` 轉發至 `http://127.0.0.1:8765`（因瀏覽器安全政策，HTTPS 網頁只能呼叫 HTTPS API；本機 `localhost:8080` 則可直接呼叫 HTTP）。

---

## 4. 本機電腦快速測試（立即可驗證）
在 Windows PowerShell 測試啟動：
```powershell
node C:\Users\wayne\SynologyDrive\life-travel-engine\nas-server\server.mjs
```
接著開啟 `http://localhost:8080` → 設定抽屜 → NAS URL 填入 `http://localhost:8765` → 點 **「↻ 手動探測」**，即可在本機驗證 ETag `304` 省流量同步與跨裝置狀態讀寫。
