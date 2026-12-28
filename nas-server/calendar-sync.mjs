#!/usr/bin/env node
/**
 * nas-server/calendar-sync.mjs
 * Synology DS923+ 24/7 定時自動化排程腳本（建議每 15 分鐘由 DSM 任務排程表執行）
 *
 * 零外部依賴、免 AI 手動介入：
 * 1. 從 config.json 設定的 Google Calendar Private ICS 網址抓取最新行事曆。
 * 2. 自動篩選滾動視窗（昨天 ～ 未來 60 天）、自動分類事件類型（flight/transfer/stay/dining/ski/medical/civic/family）。
 * 3. 自動判別私人／家庭可見度，同時輸出：
 *    - daily-30d.json         （完整版，供家庭裝置使用）
 *    - events-readonly.json   （去敏唯讀版，自動剔除私人／醫療／財務個資）
 *    - auto-explore-hints.json（自動萃取非本地目的地，排除竹北／新加坡，供探索頁自動推薦）
 *    - sync-meta.json         （同步時間與事件數統計）
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, 'config.json');

const PRIVATE_KEYWORDS = ['看診', '牙醫', '診所', '公證', '銀行', '保險', '私事', '面試', '密碼', '[私]'];
const LOCAL_KEYWORDS = ['竹北', '新竹', '新加坡', 'singapore', 'zhubei', 'hsinchu'];

function unfoldIcs(text) {
  return text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
}

function unescapeIcs(val) {
  return String(val || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDate(raw) {
  const s = String(raw || '').trim();
  // YYYYMMDD (all-day)
  if (/^\d{8}$/.test(s)) {
    const y = s.slice(0, 4), m = s.slice(4, 6), d = s.slice(6, 8);
    return { date: `${y}-${m}-${d}`, time: '', allDay: true, ms: Date.parse(`${y}-${m}-${d}T00:00:00+08:00`) };
  }
  // YYYYMMDDTHHMMSSZ or local
  const m = s.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] ? 'Z' : '+08:00'}`;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  // Convert to Asia/Taipei (+08:00) display string
  const local = new Date(dt.getTime() + 8 * 3600 * 1000);
  const yyyy = local.getUTCFullYear();
  const mm = String(local.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(local.getUTCDate()).padStart(2, '0');
  const hh = String(local.getUTCHours()).padStart(2, '0');
  const mi = String(local.getUTCMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${mi}`, allDay: false, ms: dt.getTime() };
}

function classifyEvent(title, loc, desc) {
  const hay = `${title} ${loc} ${desc}`.toLowerCase();
  if (/(flight|br\d+|ci\d+|jx\d+|nh\d+|jl\d+|機場|登機|航班|tpe|nrt|hnd|sin)/.test(hay)) return 'flight';
  if (/(新幹線|shinkansen|hakutaka|willer|巴士|接機|送機|高鐵|包車|租車|skyliner|n'ex|nex)/.test(hay)) return 'transfer';
  if (/(hotel|mimaru|lodge|飯店|民宿|住宿|check-in|入住|resort)/.test(hay)) return 'stay';
  if (/(ski|滑雪|雪場|斑尾|madarao|tangram|野澤|苗場|輕井澤)/.test(hay)) return 'ski';
  if (/(dinner|lunch|餐廳|晚餐|午餐|燒肉|壽司|火鍋|拉麵|居酒屋|美食|咖啡)/.test(hay)) return 'dining';
  if (/(診所|醫院|牙醫|看診|健檢|疫苗)/.test(hay)) return 'medical';
  if (/(公證|戶政|稅務|護照|簽證|銀行)/.test(hay)) return 'civic';
  return 'family';
}

function isPrivateEvent(title, desc, calMeta) {
  if (calMeta?.privacy === 'private') return true;
  const hay = `${title} ${desc}`;
  return PRIVATE_KEYWORDS.some((kw) => hay.includes(kw));
}

function parseIcsEvents(icsText, calMeta, windowStartMs, windowEndMs) {
  const lines = unfoldIcs(icsText).split(/\r?\n/);
  const events = [];
  let cur = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      cur = {};
      continue;
    }
    if (line === 'END:VEVENT' && cur) {
      const start = parseIcsDate(cur.DTSTART);
      if (start && start.ms >= windowStartMs && start.ms <= windowEndMs) {
        const title = unescapeIcs(cur.SUMMARY || '未命名行程');
        const location = unescapeIcs(cur.LOCATION || '');
        const notes = unescapeIcs(cur.DESCRIPTION || '').slice(0, 600);
        const type = classifyEvent(title, location, notes);
        const isPriv = isPrivateEvent(title, notes, calMeta);
        events.push({
          id: `gcal-${cur.UID || `${start.date}-${title.slice(0, 12)}`}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
          date: start.date,
          time: start.time || (start.allDay ? '全天' : ''),
          title,
          location,
          notes,
          type,
          calendar: calMeta.name || 'Google Calendar',
          visibility: isPriv ? 'private' : 'family',
          source: 'google-calendar-nas'
        });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).split(';')[0].toUpperCase();
    const val = line.slice(idx + 1);
    if (['UID', 'SUMMARY', 'LOCATION', 'DESCRIPTION', 'DTSTART', 'DTEND'].includes(key)) {
      cur[key] = val;
    }
  }
  return events;
}

async function main() {
  let config;
  try {
    config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  } catch {
    console.error('[calendar-sync] 找不到 nas-server/config.json，請先由 config.example.json 複製並填入 Google Calendar 私人 ICS 網址。');
    process.exit(1);
  }

  const dataDir = config.dataDir || path.resolve(__dirname, '../../Travel/_engine-data');
  await fs.mkdir(dataDir, { recursive: true });

  const now = Date.now();
  const windowStartMs = now - 24 * 3600 * 1000;
  const windowEndMs = now + (Number(config.windowDays || 60) * 24 * 3600 * 1000);

  const allEvents = [];
  for (const cal of config.calendars || []) {
    if (!cal.icsUrl) continue;
    try {
      const res = await fetch(cal.icsUrl);
      if (!res.ok) {
        console.warn(`[calendar-sync] 無法讀取 ${cal.name}: HTTP ${res.status}`);
        continue;
      }
      const text = await res.text();
      const parsed = parseIcsEvents(text, cal, windowStartMs, windowEndMs);
      allEvents.push(...parsed);
      console.log(`[calendar-sync] ${cal.name}: 抓取 ${parsed.length} 筆事件`);
    } catch (err) {
      console.warn(`[calendar-sync] 讀取 ${cal.name} 失敗:`, err.message);
    }
  }

  allEvents.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const generatedAt = new Date().toISOString();
  const readonlyEvents = allEvents
    .filter((ev) => ev.visibility !== 'private')
    .map(({ notes, ...safe }) => safe);

  // 自動萃取非本地目的地，供前端探索頁自動推薦（排除竹北／新加坡）
  const nonLocalPlaces = [...new Set(
    allEvents
      .map((e) => e.location)
      .filter((loc) => loc && !LOCAL_KEYWORDS.some((kw) => loc.toLowerCase().includes(kw)))
  )].slice(0, 30);

  await Promise.all([
    fs.writeFile(path.join(dataDir, 'daily-30d.json'), JSON.stringify({ generatedAt, events: allEvents }, null, 2), 'utf8'),
    fs.writeFile(path.join(dataDir, 'events-readonly.json'), JSON.stringify({ generatedAt, events: readonlyEvents }, null, 2), 'utf8'),
    fs.writeFile(path.join(dataDir, 'auto-explore-hints.json'), JSON.stringify({ generatedAt, destinations: nonLocalPlaces }, null, 2), 'utf8'),
    fs.writeFile(path.join(dataDir, 'sync-meta.json'), JSON.stringify({
      lastSyncAt: generatedAt,
      eventCount: allEvents.length,
      readonlyCount: readonlyEvents.length,
      nonLocalCount: nonLocalPlaces.length
    }, null, 2), 'utf8')
  ]);

  console.log(`[calendar-sync] 完成！共 ${allEvents.length} 筆（唯讀 ${readonlyEvents.length} 筆、非本地地點 ${nonLocalPlaces.length} 處）`);
}

main();
