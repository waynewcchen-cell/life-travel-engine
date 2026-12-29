# Synology DS923+ NAS 雙向對接契約（Phase 2 Ready）

本文件定義 `life-travel-engine` 前端（`core/sync-engine.js` → `NasBidirectionalProvider`）與台灣 **Synology DS923+ NAS Docker 服務** 之標準 API 與 Canonical JSON Schema，確保 **2027/01/11 滑雪旅程結束後 Phase 2** 無縫接手深度語意分析與雙向 JSON 同步。

---

## 1. 認證與併發控制
- **驗證標頭**：所有請求一律攜帶 `Authorization: Bearer <LTE_SYNC_TOKEN>`（金鑰存於 NAS `.env` 與前端 `localStorage`，嚴禁寫死在程式碼）。
- **省流量條件請求**：`GET` 端點一律支援 `ETag` 與 `If-None-Match`；資料未異動回傳 `304 Not Modified`（近 0 KB 流量）。
- **樂觀鎖衝突偵測**：`POST /api/lte/upsert` 寫入前比對 `etag`；若遠端已更新則回傳 `HTTP 409` 與 `remoteEvent` 供前端觸發 3-Way Merge Modal。

---

## 2. 標準端點規格

| Method & Path | 用途 | 請求／回應摘要 |
| :--- | :--- | :--- |
| `GET /api/lte/sync` | 增量同步（支援 `If-None-Match`） | 回傳 `{ ok, version, generatedAt, fullSyncReset, nextSyncTokens, events: EventRecord[] }` |
| `POST /api/lte/upsert` | 單筆事件新增／修訂／跨日曆搬移 | 請求 `{ event, targetCalendarKey, forceOverwrite }`；回應 `{ ok, event }` 或 `409 { ok:false, status:409, remoteEvent }` |
| `POST /api/lte/rules/sync` | `learned_rules` 跨裝置規則庫雙向合併 | 請求 `{ rules: LearnedRule[] }`；依 `fingerprint` / `recurringEventId` 與 `revision` 合併，回傳最新有效規則集 |
| `GET /api/lte/audit/pending` | 讀取低信心待確認佇列（`needsReview`） | 回傳 `{ ok, count, items: NeedsReviewItem[] }` |

---

## 3. Canonical JSON Schema

### 3.1 `events_base`（嚴禁存入 Base64 圖片或 Blob）
```json
{
  "id": "gcal-xxxx",
  "gcalId": "xxxx",
  "recurringEventId": "series-id-optional",
  "etag": "\"3597110120565342\"",
  "calendarKey": "family",
  "title": "Linus: Creative Mentors - S2 (~2/16)",
  "date": "2027-01-12",
  "time": "15:15",
  "allDay": false,
  "timeZone": "Asia/Singapore",
  "location": "",
  "note": "",
  "category": "school_youth",
  "mediaKey": "school-sas-campus.webp",
  "confidence": 0.96,
  "needsReview": false,
  "syncState": "synced"
}
```

### 3.2 `learned_rules`（P0 人工學習閉環）
```json
{
  "ruleId": "lr-1798550000-a1b2",
  "fingerprint": "linus|after_school|general|creative mentors - s2",
  "recurringEventId": "_74rjic9j60s3gba36gqj2b9k...",
  "category": "school_youth",
  "mediaKey": "school-sas-campus.webp",
  "label": "校園與青少年",
  "sourceEventId": "gcal-xxxx",
  "revision": 1,
  "updatedAt": "2026-12-29T16:00:00.000Z",
  "supersededBy": ""
}
```

### 3.3 `needsReview`（P3 主動詢問佇列）
```json
{
  "eventId": "gcal-xxxx",
  "date": "2027-01-15",
  "title": "範例事件",
  "suggestedCategory": "social_gathering",
  "suggestedMediaKey": "social-group-dinner.webp",
  "confidence": 0.55,
  "reviewReason": "未命中明確語意規則（低信心待確認）",
  "fingerprint": "family|allday|general|範例事件"
}
```

---

## 4. 2027/01/11 後 Phase 2 Synology DS923+ NAS 導入必辦清單
1. **雙向日曆同步樞紐**：於 DS923+ 部署 Docker Node.js 服務實作 `GET /api/lte/sync` 與 `POST /api/lte/upsert`，透過 Tailscale HTTPS 提供全家庭裝置低延遲存取。
2. **`learned_rules` 跨裝置規則庫合併**：啟用 `POST /api/lte/rules/sync`，讓任一家庭成員在手機修正類別／配圖後自動同步至所有裝置與週期活動系列。
3. **NAS 端排程語意分析與每日稽核**：於 DS923+ 排程呼叫 Gemini API 進行深度語意理解，寫回 `extendedProperties.private` 並產出每日 `needsReview` 清單。
4. **收據憑證自動掛載**：由 NAS 監控 `SynologyDrive` 憑證收件匣（機票 PDF、訂房確認單、Square 收據、黑貓 QR），自動解析編號並掛載至對應行程卡片。
