import { classifyAndResolve } from './core/classification-rules.js';

const ZERO_AI_GRADIENTS = [
  'linear-gradient(135deg, #1e4e79 0%, #0e7490 100%)',
  'linear-gradient(135deg, #965600 0%, #d99400 100%)',
  'linear-gradient(135deg, #1d6b47 0%, #0d9488 100%)',
  'linear-gradient(135deg, #4338ca 0%, #026aa2 100%)'
];

export function getZeroAiBackdrop(index = 0) {
  return ZERO_AI_GRADIENTS[Math.abs(index) % ZERO_AI_GRADIENTS.length];
}

export function cleanCalendarNote(raw) {
  let s = String(raw || '');
  if (!s) return '';
  s = s.replace(/如要查看系統自動為您建立的活動詳細資訊[\s\S]*?(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/這項活動是根據您在\s*Gmail\s*中收到的電子郵件建立而成[。\s]*(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/To see detailed information for automatically created events[\s\S]*?(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/https?:\/\/g\.co\/calendar\S*/gi, '');
  s = s.replace(/https?:\/\/mail\.google\.com\/mail\S*/gi, '');
  // Convert HTML line breaks/paragraphs to spaces, strip all HTML tags, and decode common entities
  s = s.replace(/<br\s*\/?>/gi, ' · ');
  s = s.replace(/<\/?(?:p|div|li|tr|h[1-6])[^>]*>/gi, ' ');
  s = s.replace(/<[^>]+>/g, '');
  s = s
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
  s = s.replace(/(?:\s*·\s*)+/g, ' · ').replace(/^[\s·]+|[\s·]+$/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

export function sanitizeLocation(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/[\s　]*[：:;；]+[\s　]*$/g, '').trim();
  s = s.replace(/\s+/g, ' ');
  return s;
}

export function splitNoteAndMeta(raw) {
  const cleaned = cleanCalendarNote(raw);
  if (!cleaned) return { cleanNote: '', metaNote: '' };
  const metaParts = [];
  let rest = cleaned;
  // Extract 【網頁筆記】(timestamp) or trailing system timestamps into metaNote
  rest = rest.replace(/【網頁筆記】\s*[（(][^）)]+[）)]\s*/g, (m) => {
    metaParts.push(m.trim());
    return '';
  });
  rest = rest.replace(/\[(?:網頁筆記|系統同步|Auto-sync)\][^·|]*/gi, (m) => {
    metaParts.push(m.trim());
    return '';
  });
  rest = rest
    .replace(/(?:\s*[·|]\s*)+/g, ' · ')
    .replace(/^[\s·|：:]+|[\s·|：:]+$/g, '')
    .trim();
  return {
    cleanNote: rest,
    metaNote: metaParts.join(' · ')
  };
}

export function isCourierOrLogisticsEvent(ev) {
  return classifyAndResolve(ev).decisionTrace.matchedRuleId === 'R02_COURIER_LOGISTICS';
}

export function isAirportTransferEvent(ev) {
  return classifyAndResolve(ev).decisionTrace.matchedRuleId === 'R01_AIRPORT_TRANSFER';
}

export function parseAirportTransfer(ev) {
  const title = String(ev?.title || '').trim();
  const loc = sanitizeLocation(ev?.location || '');
  const { cleanNote, metaNote } = splitNoteAndMeta(ev?.note || '');
  const full = `${title} ${loc} ${cleanNote}`;

  const flightM = full.match(/\b((?:BR|CI|JX|SQ|UA|NH|JL|CX|TR|TG|KE|OZ|QF|BA)\s?\d{2,4})\b/i);
  const flightRef = flightM ? flightM[1].replace(/\s+/g, '').toUpperCase() : '';

  // 1. 優先從「司機」後方精準抓取真實司機姓名與司機電話（絕不誤抓乘客電話如陳先生 0975537357）
  const driverWithPhoneM = full.match(/司機[：:\s]*([\u4e00-\u9fa5A-Za-z]{2,8})\s*((?:\+?886[-\s]?|0)(?:9\d{2}[-\s]?\d{3}[-\s]?\d{3}|[2-8][-\s]?\d{3,4}[-\s]?\d{4}))/);
  let driverName = '';
  let phoneRaw = '';
  if (driverWithPhoneM) {
    driverName = driverWithPhoneM[1].trim();
    phoneRaw = driverWithPhoneM[2].trim();
  } else {
    const driverM = full.match(/司機[：:\s]*([\u4e00-\u9fa5A-Za-z]{2,8})/);
    driverName = driverM ? driverM[1].trim() : '';
    const afterDriver = driverM ? full.slice(driverM.index) : '';
    const drvPhoneM = afterDriver.match(/(?:\+?886[-\s]?|0)(?:9\d{2}[-\s]?\d{3}[-\s]?\d{3}|[2-8][-\s]?\d{3,4}[-\s]?\d{4})/);
    if (drvPhoneM) {
      phoneRaw = drvPhoneM[0].trim();
    } else {
      // 僅在無司機電話時退回一般電話，並排除乘客／聯絡人電話
      const strippedPax = full.replace(/(?:陳先生|林小姐|乘客|聯絡人|訂車人)[：:\s]*(?:\+?886[-\s]?|0)\d[\d-\s]{7,12}/g, '');
      const fbPhoneM = strippedPax.match(/(?:\+?886[-\s]?|0)(?:9\d{2}[-\s]?\d{3}[-\s]?\d{3}|[2-8][-\s]?\d{3,4}[-\s]?\d{4})/);
      phoneRaw = fbPhoneM ? fbPhoneM[0].trim() : '';
    }
  }
  const phoneTel = phoneRaw.replace(/[^\d+]/g, '');

  const plateM = full.match(/\b([A-Z]{2,3}-\d{4})\b/);
  const plate = plateM ? plateM[1] : '';

  const stripPolite = (s) => String(s || '')
    .replace(/[\s,，。!！]*(?:謝謝|感謝|辛苦了|麻煩您|麻煩了|請準時)+[\s,，。!！]*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const vehicleM = full.match(/(?:車號|車型|車輛)[：:\s]*[^·|，,；;\n]+/);
  let vehicle = '';
  if (vehicleM) {
    vehicle = stripPolite(
      vehicleM[0]
        .replace(/^(?:車號|車型|車輛)[：:\s]*/, '')
        .replace(plate, '')
        .replace(/[()（）]/g, ' ')
    );
  }
  if (!vehicle) {
    const brandM = full.match(/(黑(?:色)?賓士\s*VITO|賓士\s*V-?Class|Alphard|VITO|Benz|Toyota\s*Sienna|休旅車|九人座)/i);
    if (brandM) vehicle = stripPolite(brandM[1]);
  }

  const paxM = full.match(/(?:乘車人數|人數)[：:\s]*(\d+\s*(?:位|人)(?:大人|成人)?)/) || full.match(/(\d+\s*(?:位|人)(?:大人|成人)?)/);
  const pax = paxM ? paxM[1].trim() : '';

  // 2. 完整上下車路線：優先取「出發地／目的地」，其次取箭頭拆分
  let pickup = '';
  let dropoff = '';
  const origM = cleanNote.match(/出發地[：:\s]*([^\n·|]+?)(?=\s*(?:目的地|班機|出發時間|抵達|司機|車號|$))/);
  const destM = cleanNote.match(/目的地[：:\s]*([^\n·|]+?)(?=\s*(?:出發地|班機|出發時間|抵達|司機|車號|\d{1,2}月\d{1,2}日|$))/);
  if (origM) pickup = sanitizeLocation(origM[1]);
  if (destM) dropoff = sanitizeLocation(destM[1]);
  if (!pickup || !dropoff) {
    const routeSrc = loc.includes('→') ? loc : (title.includes('→') ? title : '');
    if (routeSrc) {
      const parts = routeSrc.split('→').map((p) => sanitizeLocation(p));
      if (!pickup) pickup = parts[0] || '';
      if (!dropoff) dropoff = parts[1] || '';
    }
  }
  if (!pickup && loc) pickup = loc;

  // 3. 真正精簡備註：徹底剔除已提取出的時間、起訖點、班機、司機、電話、車號、人數與禮貌贅字；若無剩餘則回傳空字串隱藏該列
  let residual = cleanNote;
  residual = residual
    .replace(/班機[：:\s]*[A-Z]{2}\s?\d{2,4}(?:\s*[（(][^）)]+[）)])?/gi, '')
    .replace(/出發時間[：:\s]*\d{1,2}:\d{2}(?:\s*[AP]M)?/gi, '')
    .replace(/出發地[：:\s]*[^\n·|]+?(?=\s*(?:目的地|班機|出發時間|司機|$))/g, '')
    .replace(/目的地[：:\s]*[^\n·|]+?(?=\s*(?:出發地|班機|出發時間|司機|\d{1,2}月\d{1,2}日|$))/g, '')
    .replace(/\d{1,2}月\d{1,2}日\s*[（(]?[A-Z]{2}\d{2,4}[）)]?\s*(?:T\d)?\s*\d{1,2}:\d{2}/gi, '')
    .replace(/(?:陳先生|林小姐|乘客|聯絡人|訂車人)\s*(?:\+?886[-\s]?|0)\d[\d-\s]{7,12}\s*(?:\d+\s*(?:位|人))?/g, '')
    .replace(/司機[：:\s]*[\u4e00-\u9fa5A-Za-z]{2,8}\s*(?:\+?886[-\s]?|0)?[\d-\s]{8,14}/g, '')
    .replace(/(?:車號|車型|車輛)[：:\s]*[A-Z0-9-]+\s*[（(]?[^）)\n·|]{0,20}[）)]?/gi, '')
    .replace(/[\s,，。!！]*(?:謝謝|感謝|辛苦了|麻煩您|麻煩了)+[\s,，。!！]*/g, ' ');

  const normAddr = (s) => String(s || '').replace(/[\s［\[\]］()（）/、,，·|]/g, '').toLowerCase();
  const pickNorm = normAddr(pickup);
  const dropNorm = normAddr(dropoff);

  const remainingParts = residual
    .split(/[·|｜;\n]+/)
    .map((s) => s.trim())
    .filter((s) => {
      if (!s) return false;
      const cleanedSeg = s.replace(/\s*(?:送機|接機)\s*$/g, '').trim();
      if (!cleanedSeg) return false;
      const segNorm = normAddr(cleanedSeg);
      if (pickNorm && segNorm.length >= 6 && (pickNorm.includes(segNorm) || segNorm.includes(pickNorm))) return false;
      if (dropNorm && segNorm.length >= 4 && (dropNorm.includes(segNorm) || segNorm.includes(dropNorm))) return false;
      if (plate && cleanedSeg.includes(plate)) return false;
      if (phoneRaw && cleanedSeg.includes(phoneRaw)) return false;
      if (driverName && cleanedSeg.includes(driverName)) return false;
      if (pax && cleanedSeg === pax) return false;
      return true;
    });

  return {
    title,
    transferTime: ev?.time || '',
    pickup: pickup || loc,
    dropoff,
    flightRef,
    driverName,
    phoneRaw,
    phoneTel,
    plate,
    vehicle,
    pax,
    extraNote: remainingParts.join(' · '),
    metaNote
  };
}

const DISPLAY_TZ_MODE_KEY = 'lte_v33_display_tz_mode';

const JAPAN_TZ_RE = /(?:東京|成田|羽田|飯山|斑尾|長野|新潟|妙高|輕井澤|越後湯澤|湯澤|大阪|京都|神戶|奈良|北海道|札幌|函館|福岡|沖繩|池袋|新宿|涉谷|渋谷|上野|銀座|秋葉原|六本木|品川|日本|Japan|Tokyo|Narita|Haneda|Madarao|Nagano|Niigata|Iiyama|Myoko|Karuizawa|Osaka|Kyoto|Hokkaido|Sapporo|Shinkansen|Hakutaka|Kagayaki|Victoria雪具|Snowsports|Snow\s*Sports|Harry\s*Potter|Studio\s*Tour\s*Tokyo|MIMARU|Willer|\bNRT\b|\bHND\b|\bKIX\b|\bCTS\b|\bFUK\b|\bJST\b|日本時間|UTC\+9|Asia\/Tokyo)/i;
const TAIWAN_TZ_RE = /(?:台灣|臺灣|台北|臺北|新北|桃園|中壢|新竹|竹北|台中|臺中|台南|臺南|高雄|宜蘭|花蓮|台東|臺東|基隆|嘉義|苗栗|彰化|高鐵|河堤小樹|陪你長大|捷寶新世紀|Taiwan|Taipei|Taoyuan|Hsinchu|Zhubei|Taichung|Tainan|Kaohsiung|Yilan|\bTPE\b|\bTSA\b|\bKHH\b|台灣時間|台北時間|Asia\/Taipei)/i;
const SINGAPORE_TZ_RE = /(?:新加坡|吉隆坡|樟宜|Singapore|Changi|Kuala\s*Lumpur|Malaysia|Woodlands|Orchard|Marina\s*Bay|\bSIN\b|\bKUL\b|\bSAS\b|Asia\/Singapore)/i;

const TZ_ABBR_MAP = {
  'Asia/Tokyo': 'JST',
  'Asia/Taipei': 'TPE',
  'Asia/Singapore': 'SGT',
  'Asia/Kuala_Lumpur': 'MYT',
  'America/Los_Angeles': 'PST',
  'America/New_York': 'EST',
  'Europe/London': 'GMT'
};

export function getDisplayTimeZoneMode() {
  try {
    return localStorage.getItem(DISPLAY_TZ_MODE_KEY) || 'smart';
  } catch {
    return 'smart';
  }
}

export function setDisplayTimeZoneMode(mode) {
  try {
    localStorage.setItem(DISPLAY_TZ_MODE_KEY, String(mode || 'smart'));
  } catch {}
}

function getDeviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei';
  } catch {
    return 'Asia/Taipei';
  }
}

function detectRegionTimeZone(text) {
  const s = String(text || '');
  if (!s) return '';
  if (JAPAN_TZ_RE.test(s)) return 'Asia/Tokyo';
  if (TAIWAN_TZ_RE.test(s)) return 'Asia/Taipei';
  if (SINGAPORE_TZ_RE.test(s)) return 'Asia/Singapore';
  return '';
}

export function resolveEventDisplayTimeZone(item = {}, mode = getDisplayTimeZoneMode()) {
  if (mode && mode !== 'smart' && mode !== 'device') return mode;
  const deviceTz = getDeviceTimeZone();
  if (mode === 'device') return deviceTz;

  // 1. Explicit non-UTC timezone saved by LTE metadata
  if (item.lteTimezone && item.lteTimezone !== 'UTC') {
    return item.lteTimezone;
  }

  const title = String(item.title || '');
  const loc = String(item.location || '');
  const note = String(item.note || item.notes || '');

  // 2. For flights/routes with arrow (origin → destination), match departure side first
  const routeSrc = title.includes('→') ? title : (loc.includes('→') ? loc : '');
  if (routeSrc) {
    const originPart = routeSrc.split('→')[0];
    const originTz = detectRegionTimeZone(originPart);
    if (originTz) return originTz;
  }

  // 3. Explicit departure/pickup line in note (e.g., "出發：成田機場 T1 20:20 JST" or "出發地：桃園機場第2航站")
  const depM = note.match(/(?:出發地?|起飛)[：:\s]*([^\n·|]+)/);
  if (depM) {
    const depTz = detectRegionTimeZone(depM[1]);
    if (depTz) return depTz;
  }

  // 4. Location, then title, then explicit timezone note
  const locTz = detectRegionTimeZone(loc);
  if (locTz) return locTz;

  const titleTz = detectRegionTimeZone(title);
  if (titleTz) return titleTz;

  const noteTzM = note.match(/(?:時區[：:\s]*[^\n]+|日本時間|台灣時間|台北時間|UTC\+9|\bJST\b)/i);
  if (noteTzM) {
    const noteTz = detectRegionTimeZone(noteTzM[0]);
    if (noteTz) return noteTz;
  }

  // 5. Fallback to device local timezone
  return deviceTz;
}

export function formatIsoInTimeZone(isoStr, timeZone) {
  if (!isoStr || typeof isoStr !== 'string') return null;
  // Require explicit timezone offset (Z or ±HH:MM) to safely convert instants
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(isoStr.trim())) return null;
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(dt);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const hh = map.hour === '24' ? '00' : (map.hour || '00');
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      time: `${hh}:${map.minute || '00'}`
    };
  } catch {
    return null;
  }
}

export function adaptDailyEvents(cacheData) {
  const nasEvents = Array.isArray(cacheData.nasCalendarEvents) && cacheData.nasCalendarEvents.length > 0 ? cacheData.nasCalendarEvents : null;
  const gasEvents = Array.isArray(cacheData.gcalEvents) && cacheData.gcalEvents.length > 0 ? cacheData.gcalEvents : null;
  const profileTrips = cacheData.profile?.upcomingTrips || cacheData.profile?.trips || [];
  const base = nasEvents || gasEvents || (Array.isArray(profileTrips) && profileTrips.length > 0 ? profileTrips : cacheData.rollingTrips || []);
  const tzMode = getDisplayTimeZoneMode();
  const deviceTz = getDeviceTimeZone();

  return base.map((item, idx) => {
    const isPriv = item.scope === 'private' || item.visibility === 'private' || item.calendarType === 'personal';
    const calName = item.calendarName || item.calendar || (isPriv ? '私人' : '共用');
    const calColor = item.calendarColor || (isPriv ? '#8e24aa' : '#039be5');
    const isAllDay = Boolean(item.allDay || (item.start && item.start.date && !item.start.dateTime) || item.time === '全天');

    let dateStr = item.date || '待定';
    let timeStr = item.time || '';
    let endDateStr = item.endDate || '';
    let endTimeStr = item.endTime || '';
    let displayTimeZone = '';
    let displayTzAbbr = '';
    let displayTzDiffers = false;

    if (!isAllDay && item.start && item.start.dateTime) {
      displayTimeZone = resolveEventDisplayTimeZone(item, tzMode);
      const startFmt = formatIsoInTimeZone(item.start.dateTime, displayTimeZone);
      if (startFmt) {
        dateStr = startFmt.date;
        timeStr = startFmt.time;
        displayTzAbbr = TZ_ABBR_MAP[displayTimeZone] || displayTimeZone.split('/').pop() || '';
        displayTzDiffers = Boolean(displayTimeZone && deviceTz && displayTimeZone !== deviceTz);
      }
      if (item.end && item.end.dateTime) {
        const endFmt = formatIsoInTimeZone(item.end.dateTime, displayTimeZone);
        if (endFmt) {
          endDateStr = endFmt.date !== dateStr ? endFmt.date : '';
          endTimeStr = endFmt.time;
        }
      }
    }

    return {
      id: item.id || `daily-${idx}`,
      gcalId: item.gcalId || '',
      etag: item.etag || '',
      date: dateStr,
      endDate: endDateStr,
      time: timeStr,
      endTime: endTimeStr,
      allDay: isAllDay,
      start: item.start || null,
      end: item.end || null,
      timeZone: item.timeZone || '',
      lteTimezone: item.lteTimezone || '',
      displayTimeZone,
      displayTzAbbr,
      displayTzDiffers,
      title: item.title || '未命名行程',
      location: sanitizeLocation(item.location || ''),
      category: item.category || item.type || '行程',
      calendarName: calName,
      calendarColor: calColor,
      calendarId: item.calendarId || item.calId || '',
      calendarKey: item.calendarKey || '',
      calendarScope: item.calendarScope || '',
      scope: isPriv ? 'private' : 'shared',
      note: cleanCalendarNote(item.note || item.notes || ''),
      packing: Array.isArray(item.packing) ? item.packing : [],
      qrUrl: item.qrUrl || item.ticketUrl || '',
      bgIndex: item.bgIndex ?? idx,
      coords: item.coords || null,
      source: item.source || '',
      syncState: item.syncState || ''
    };
  });
}

export function adaptTripPacks(cacheData) {
  const packs = cacheData.packsIndex?.packs || cacheData.packsIndex?.items || [];
  const base = Array.isArray(packs) && packs.length > 0 ? packs : cacheData.holidayPacks || [];
  return base.map((p, idx) => ({
    id: p.id || `pack-${idx}`,
    date: p.dateRange || p.date || '',
    time: p.time || '',
    title: p.title || p.name || '未命名卡包',
    location: p.location || '',
    category: `${p.itemCount ?? p.items ?? 0} 項`,
    status: p.status || 'Ready',
    scope: p.scope || 'shared',
    note: p.description || p.note || '',
    packing: Array.isArray(p.packing) ? p.packing : [],
    qrUrl: p.qrUrl || p.coverUrl || '',
    bgIndex: p.bgIndex ?? idx,
    coords: p.coords || null
  }));
}

export function adaptReminders(cacheData) {
  const rules = cacheData.familyRules?.rollingReminders || cacheData.familyRules?.rules || [];
  if (Array.isArray(rules) && rules.length > 0) {
    return rules.map((r) => (typeof r === 'string' ? r : r.title || '')).filter(Boolean);
  }
  return cacheData.familyNotes || ['行前確認護照效期、離線票券與家庭共用規範'];
}

export function extractPackingItems(events) {
  const set = new Set();
  events.forEach((ev) => {
    (ev.packing || []).forEach((item) => set.add(item));
  });
  return Array.from(set);
}

export function adaptExploreSpots(cacheData) {
  const spots = cacheData.profile?.exploreSpots || cacheData.packsIndex?.explore || [];
  if (Array.isArray(spots) && spots.length > 0) return spots;
  return [
    {
      id: 'exp-1',
      title: '東京車站一番街 · 伴手禮與寄物櫃',
      location: 'Tokyo Station',
      category: '探索 / 優惠',
      scope: 'shared',
      note: '出示電子優惠券可享免稅與指定櫃位折扣',
      bgIndex: 0
    },
    {
      id: 'exp-2',
      title: '輕井澤王子大飯店滑雪場',
      location: 'Karuizawa Prince Hotel Ski Resort',
      category: '雪場',
      scope: 'shared',
      note: '建議提前線上預約雪具租借與纜車券',
      bgIndex: 3
    }
  ];
}
