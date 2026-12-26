const ZERO_AI_GRADIENTS = [
  'linear-gradient(135deg, #1e4e79 0%, #0e7490 100%)',
  'linear-gradient(135deg, #965600 0%, #d99400 100%)',
  'linear-gradient(135deg, #1d6b47 0%, #0d9488 100%)',
  'linear-gradient(135deg, #4338ca 0%, #026aa2 100%)'
];

export function getZeroAiBackdrop(index = 0) {
  return ZERO_AI_GRADIENTS[Math.abs(index) % ZERO_AI_GRADIENTS.length];
}

export function adaptDailyEvents(cacheData) {
  const profileTrips = cacheData.profile?.upcomingTrips || cacheData.profile?.trips || [];
  const base = Array.isArray(profileTrips) && profileTrips.length > 0 ? profileTrips : cacheData.rollingTrips || [];
  return base.map((item, idx) => ({
    id: item.id || `daily-${idx}`,
    date: item.date || '待定',
    time: item.time || '',
    title: item.title || '未命名行程',
    location: item.location || '',
    category: item.category || '行程',
    scope: item.scope || 'shared',
    note: item.note || '',
    packing: Array.isArray(item.packing) ? item.packing : [],
    qrUrl: item.qrUrl || item.ticketUrl || '',
    docs: Array.isArray(item.docs) ? item.docs : [],
    bgIndex: item.bgIndex ?? idx,
    coords: item.coords || null
  }));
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
    docs: Array.isArray(p.docs) ? p.docs : [],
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
