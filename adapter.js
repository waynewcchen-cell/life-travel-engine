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
      location: item.location || '',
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
