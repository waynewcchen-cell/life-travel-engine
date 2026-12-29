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
  const text = `${ev?.title || ''} ${ev?.location || ''} ${ev?.note || ''}`;
  return /黑貓|ヤマト|宅急便|宅配|寄送|寄件|物流|貨運|kuroneko|yamato|takkyubin|courier/i.test(text);
}

export function isAirportTransferEvent(ev) {
  const titleLoc = `${ev?.title || ''} ${ev?.location || ''}`;
  if (isCourierOrLogisticsEvent(ev)) return false;
  return /(送機|接機|機場接送|專車接送|airport\s*(?:transfer|pickup|drop-?off))/i.test(titleLoc)
    || (/(送機|接機|接送)/i.test(titleLoc) && /\b(?:BR|CI|JX|SQ|UA|NH|JL|CX)\s?\d{2,4}\b|機場|T[1-5]/i.test(`${titleLoc} ${ev?.note || ''}`));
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

export function adaptDailyEvents(cacheData) {
  const nasEvents = Array.isArray(cacheData.nasCalendarEvents) && cacheData.nasCalendarEvents.length > 0 ? cacheData.nasCalendarEvents : null;
  const gasEvents = Array.isArray(cacheData.gcalEvents) && cacheData.gcalEvents.length > 0 ? cacheData.gcalEvents : null;
  const profileTrips = cacheData.profile?.upcomingTrips || cacheData.profile?.trips || [];
  const base = nasEvents || gasEvents || (Array.isArray(profileTrips) && profileTrips.length > 0 ? profileTrips : cacheData.rollingTrips || []);
  return base.map((item, idx) => {
    const isPriv = item.scope === 'private' || item.visibility === 'private' || item.calendarType === 'personal';
    const calName = item.calendarName || item.calendar || (isPriv ? '私人' : '共用');
    const calColor = item.calendarColor || (isPriv ? '#8e24aa' : '#039be5');
    return {
      id: item.id || `daily-${idx}`,
      date: item.date || '待定',
      time: item.time || '',
      title: item.title || '未命名行程',
      location: sanitizeLocation(item.location || ''),
      category: item.category || item.type || '行程',
      calendarName: calName,
      calendarColor: calColor,
      calendarId: item.calendarId || item.calId || '',
      calendarScope: item.calendarScope || '',
      scope: isPriv ? 'private' : 'shared',
      note: cleanCalendarNote(item.note || item.notes || ''),
      packing: Array.isArray(item.packing) ? item.packing : [],
      qrUrl: item.qrUrl || item.ticketUrl || '',
      bgIndex: item.bgIndex ?? idx,
      coords: item.coords || null,
      source: item.source || ''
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
