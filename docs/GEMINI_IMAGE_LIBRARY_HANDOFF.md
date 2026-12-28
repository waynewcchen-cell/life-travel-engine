# Life Travel Engine — 進度彙整與專屬圖庫規劃 Handoff（供 Gemini 討論用）

> **更新時間**：2026-12-27（`life-travel-engine` **`v32.25` 本機預覽，尚未部署**；`ny2027-c8k4m7` **`v59` 已線上部署**）  
> **使用方式**：開新對話與 Gemini 討論「活動分類稽核」與「專屬圖庫自動化」時，可直接貼上本文件。

---

## 一、目前系統狀態與已完成功能

| 項目 | 狀態 |
| :--- | :--- |
| 表頭極簡化 & 按鈕依頻率重排 | ✅ 已完成（單排 Sticky：`成員` + `＋新增` ｜ `↻ 同步` + `光線` + `設定`） |
| 現地定位免重複詢問 | ✅ 已完成（授權後快取座標於 `life_wx_local_cache_v1`） |
| 事後更換類別（所有卡片） | ✅ 已完成（支援 13 內建類 + 自訂類別 + 即時換色／圖示／重跑選圖） |
| 唯讀分享模式（`?mode=readonly`） | ✅ 已強化（隱藏 `note`、訂位碼、座位、票證大字卡、`qr-drawer`、個人筆記與管理鈕） |
| 卡片橫幅（方案 A · Flighty 風格） | ✅ 已完成（最多 3 顆關鍵膠囊 + 清除 `<p>/<br>/&amp;` HTML 亂碼） |
| 地圖自由縮放 & Tooltip | ✅ 已完成（`scrollWheelZoom`/`touchZoom`、Hover/Click 僅顯示名稱不自動放大／開卡） |
| 月曆模式（`☰ 條列` / `🗓️ 日曆`） | ✅ 已完成（含 SAS 停課日「休」標記與當日卡片檢視） |
| 已隱藏卡片恢復面板 | ✅ 已修復（篩選列 `👁️ 已隱藏 (N)` 一鍵展開並捲動至按鈕面板） |
| SAS 學校行事曆（2026–27 / 2027–28） | ✅ 已建檔（工具箱分頁 + 行程頁 **`🏫 對照 SAS`** 快速抽屜 + 上課日放學後智慧判斷） |
| Google Calendar Apps Script | ⚠️ 腳本已升級為 **`nas-server/gcal-readonly-sync.gs` (v3)**（全帳號多日曆、過去 7 天～未來 180 天、HTML 清洗），**待於 Google Apps Script 後台重新部署版本** |

---

## 二、目前 13 大內建類別與優先順序（由高至低）

1. `transfer`（交通／接送）：接機、送機、接送、包車、新幹線（`Hakutaka`）、N'EX、高鐵、WILLER 巴士
2. `flight`（航班）：支援通用航空公司兩碼代碼（`BR/CI/JX/SQ/UA/NH/JL/CX/TR/TG/KE/OZ` 等，含 `TAMMY: <航班代號>`）
3. `car`（汽車／保養）：汽車美容（小美容、大美容、洗車、鍍膜）、檢修、換胎、驗車、監理所（**優先於 `beauty`**）
4. `beauty`（美容／護膚）：海洋拉娜（La Mer）、專櫃護膚、SPA、做臉、美髮、美甲、按摩
5. `school`（學校／才藝）：`LINUS:`、Creative Mentors、Swimming、String Exchange、Astronomy、Chinese Class、Viola Class、SAS International Fair、SAS Inservice Day、ACSIS、parkrun、Cross Country、Zombie Run、Strings 7（及上課日 14:30–20:30 之社團／課程）
6. `dining`（餐飲）：Dinner/Lunch/Breakfast、餐廳、燒肉、壽司、拉麵、火鍋、すき焼き、北斗、下午茶（**優先於 `ski`/`madarao`**）
7. `stay`（住宿）：飯店、民宿、MIMARU、Check-in/out
8. `attraction`（景點／樂園）：Harry Potter Studio Tour、迪士尼、USJ、teamLab、晴空塔、博物館、水族館
9. `option`（裝備／備忘）：裝備檢查、行李打包
10. `ski`（滑雪）：斑尾、Madarao、滑雪場、雪具
11. `medical`（醫療）：診所、醫院、牙醫、看診、疫苗
12. `civic`（公務／證件）：戶政、公證、銀行、簽證、護照
13. `family`（家庭／拜訪）：預設一般家庭聚會與親友拜訪

---

## 三、現有本地圖庫清查（`life-travel-engine/img/`，共 30 檔）

### 可直接沿用（規格良好 < 360 KB）
- **交通／航班**：`banner-eva.jpg` (22 KB)、`pass-eva.jpg` (25 KB)、`banner-van.jpg` (27 KB)、`scene-van.jpg` (31 KB)、`banner-shinkansen.jpg` (54 KB)、`pass-shinkansen.jpg` (104 KB)、`scene-nex.jpg` (84 KB)、`scene-thsr.jpg` (79 KB)、`pass-willer.jpg` (83 KB)
- **住宿／餐飲／醫療**：`pass-mimaru.jpg` (61 KB)、`scene-dining-jp.jpg` (239 KB)、`scene-dining-tw.jpg` (357 KB)、`scene-clinic.jpg` (190 KB)、`scene-dentist.png` (33 KB)
- **滑雪／特定地點**：`bg-ski.jpg` (91 KB)、`auto/costco-hsinchu.jpg` (97 KB)、`auto/kanda-ski-gear.jpg` (73 KB)、`auto/hotel-royal-hsinchu.jpg` (141 KB)、`auto/ev-1224-errand.jpg` (217 KB)、`auto/ev-kh-household.jpg` (136 KB)

### 待壓縮／待補齊之專屬圖庫缺口
- **過大需轉 WebP（640×360、< 45 KB）**：`default-family.jpg` (2.6 MB)、`default-visit.jpg` (2.7 MB)、`default-business.jpg` (2.3 MB)、`pass-madarao.jpg` (865 KB)
- **目前缺少專屬圖的常見重複活動（建議與 Gemini 共同規劃／生圖或挑照片）**：
  1. `car-wash.webp`（汽車小美容／洗車鍍膜）
  2. `car-service.webp`（汽車檢修／保養廠）
  3. `beauty-skincare.webp`（專櫃護膚／La Mer SPA）
  4. `school-swimming.webp`（室內游泳隊／Swimming Squad）
  5. `school-strings.webp`（中提琴／小提琴／Strings Exchange）
  6. `school-mentors.webp`（Creative Mentors／課後工作坊）
  7. `school-astronomy.webp`（天文社／望遠鏡觀星）
  8. `school-chinese.webp`（中文課）
  9. `school-fair.webp`（SAS International Fair／園遊會）
  10. `school-inservice.webp`（SAS 校園／師資進修日）
  11. `school-running.webp`（Cross Country / parkrun / Zombie Run）
  12. `attraction-harrypotter.webp`（東京哈利波特影城）
  13. `attraction-themepark.webp`（通用樂園／美術館／景點）
  14. `dining-sukiyaki.webp`（壽喜燒／日式聚餐）
  15. `flight-sq-ua.webp`（通用國際航班，避免非長榮航班都顯示長榮機身）

---

## 四、直接貼給 Gemini 開始整理圖庫的建議提示詞

```text
以下是我的 Life Travel Engine 進度與現有圖庫清單（如上）。
請協助我針對「過去 1 年 + 未來 1 年」的固定行事曆活動模式，完成以下工作：
1. 列出常見重複活動、建議歸類（從現有 13 類中選擇，或建議增減）。
2. 為每個活動模式指定專屬圖庫檔名（統一 16:9 WebP、640×360、< 45 KB，放在 img/library/）。
3. 確認哪些適合用我自己的實拍照、哪些適合 AI 生成統一風格插畫／寫實圖、哪些可由官方圖源補齊。
4. 最後幫我產出一份可直接匯入程式的 JSON 對照表（match regex → category → image path）。
```
