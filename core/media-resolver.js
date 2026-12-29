export const MEDIA_LEARN_KEY = 'life_media_learning_v1';
export const MEDIA_MANIFEST_URL = './data/media-manifest.json?v=32.33';
export const MANAGED_CAL_IDS_KEY = 'life_managed_cal_ids_v1';

export function loadManagedCalendarIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(MANAGED_CAL_IDS_KEY) || '[]');
    return Array.isArray(raw) ? raw.map((s) => String(s).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function saveManagedCalendarIds(list) {
  try {
    const clean = Array.from(new Set((Array.isArray(list) ? list : []).map((s) => String(s).trim()).filter(Boolean)));
    localStorage.setItem(MANAGED_CAL_IDS_KEY, JSON.stringify(clean));
  } catch {}
}

/**
 * Determine whether an event comes from a Managed core calendar or an External Shared calendar.
 * Managed = primary/personal, Family, built-in packs, manual adds, or user-whitelisted calendar IDs/names.
 */
export function resolveCalendarScope(ev = {}, whitelist = null) {
  if (ev.calendarScope === 'managed' || ev.calendarScope === 'external_shared') {
    return ev.calendarScope;
  }
  if (ev.isCustom || /^ev-daily-|^ev-transfer-|^ev-madarao-|^fb-m-|^fb-k-/.test(String(ev.id || ''))) {
    return 'managed';
  }
  const calId = String(ev.calendarId || '').trim();
  const calName = String(ev.calendarName || '').trim();
  if (calId.toLowerCase() === 'primary') return 'managed';
  if (/^(私人|個人|primary|手動新增)$/i.test(calName)) return 'managed';
  if (/family|家庭|weichung\s*chen/i.test(calName)) return 'managed';
  const list = Array.isArray(whitelist) ? whitelist : loadManagedCalendarIds();
  if (list.length > 0) {
    if (calId && list.includes(calId)) return 'managed';
    if (calName && list.includes(calName)) return 'managed';
  }
  // If no calendarName is present at all and event is explicitly private/personal, treat as managed
  if (!calName && (ev.calendarType === 'personal' || ev.scope === 'private')) return 'managed';
  // If calendarName is '共用' (legacy fallback when real calendarName absent), keep managed unless marked external
  if (calName === '共用' && !ev.source) return 'managed';
  return 'external_shared';
}

/**
 * Single source of truth for legacy -> canonical 16-category aliases.
 */
export const LEGACY_TYPE_ALIAS = {
  transfer: 'ground_transfer',
  transport: 'ground_transfer',
  transit: 'ground_transfer',
  car: 'vehicle_care',
  beauty: 'wellness',
  medical: 'medical_prep',
  option: 'medical_prep',
  school: 'school_youth',
  civic: 'personal_civic',
  family: 'social_gathering',
  food: 'dining',
  stay: 'lodging',
  hotel: 'lodging',
  attraction: 'sightseeing',
  ski: 'themepark_ski'
};

export const CATEGORY_META = {
  ground_transfer: {
    label: '地面接駁／交通',
    color: '#0d9488',
    iconPath: '<rect x="4" y="5" width="16" height="11" rx="3"/><path d="M7 16v2M17 16v2M4 11h16M7.5 13.5h.01M16.5 13.5h.01"/>',
    fallback: './img/banner-van.jpg'
  },
  flight: {
    label: '航班',
    color: '#026aa2',
    iconPath: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>',
    fallback: './img/default-business.jpg'
  },
  vehicle_care: {
    label: '汽車／保養',
    color: '#0369a1',
    iconPath: '<path d="M5 17h14l-1.5-6h-11L5 17z"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/><path d="M3 17h2M19 17h2M7.5 11l1.5-4h6l1.5 4"/>',
    fallback: './img/library/vehicle-car-detailing.webp'
  },
  wellness: {
    label: '美容／舒壓',
    color: '#db2777',
    iconPath: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>',
    fallback: './img/library/wellness-skincare-spa.webp'
  },
  medical_prep: {
    label: '醫療／行前備忘',
    color: '#e11d48',
    iconPath: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M12 8v8M8 12h8"/>',
    fallback: './img/library/civic-gushan-office.webp'
  },
  school_youth: {
    label: '學校／孩子成長',
    color: '#4f46e5',
    iconPath: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
    fallback: './img/library/school-sas-campus.webp'
  },
  business_work: {
    label: '商務／工作',
    color: '#334155',
    iconPath: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    fallback: './img/library/work-meeting.webp'
  },
  personal_civic: {
    label: '個人／家庭行政',
    color: '#7c3aed',
    iconPath: '<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>',
    fallback: './img/library/civic-gushan-office.webp'
  },
  milestone_reminder: {
    label: '生日／紀念日提醒',
    color: '#d97706',
    iconPath: '<path d="M12 3v3M8 6h8M5 11h14v9H5zM5 15h14"/><circle cx="12" cy="3" r="1"/>',
    fallback: './img/default-family.jpg'
  },
  social_gathering: {
    label: '社交／家庭聚餐',
    color: '#ca8a04',
    iconPath: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.2"/><path d="M16 14.5c2.5.4 4.5 2.4 4.5 5.5"/>',
    fallback: './img/default-family.jpg'
  },
  dining: {
    label: '日常餐飲',
    color: '#ea580c',
    iconPath: '<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c2 0 3 2 3 5s-1 5-3 5"/>',
    fallback: './img/scene-dining-tw.jpg'
  },
  lodging: {
    label: '住宿',
    color: '#15803d',
    iconPath: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>',
    fallback: './img/pass-mimaru.jpg'
  },
  performance: {
    label: '演出／藝文',
    color: '#a21caf',
    iconPath: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    fallback: './img/library/perf-concert-hall.webp'
  },
  sightseeing: {
    label: '觀光／展館',
    color: '#9333ea',
    iconPath: '<circle cx="12" cy="11" r="7"/><circle cx="12" cy="11" r="2"/><path d="M7 20l5-9 5 9M5 20h14"/>',
    fallback: './img/library/sight-harrypotter.webp'
  },
  themepark_ski: {
    label: '滑雪／主題樂園',
    color: '#4338ca',
    iconPath: '<path d="M3 19l6-10 4 6 3-4 5 8H3z"/>',
    fallback: './img/bg-ski.jpg'
  },
  shopping: {
    label: '購物／採買',
    color: '#0f766e',
    iconPath: '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>',
    fallback: './img/auto/costco-hsinchu.jpg'
  },
  external_shared: {
    label: '外部共享',
    color: '#64748b',
    iconPath: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01"/>',
    fallback: './img/library/external-shared-default.webp'
  }
};

export const BUILTIN_CAT_OPTIONS = Object.entries(CATEGORY_META).map(([id, meta]) => [id, `${meta.label} (${id})`]);

export function normalizeCanonicalType(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  return LEGACY_TYPE_ALIAS[low] || (CATEGORY_META[low] ? low : s);
}

export function getCategoryLabel(catId, customCats = []) {
  const norm = normalizeCanonicalType(catId);
  if (CATEGORY_META[norm]) return CATEGORY_META[norm].label;
  const hit = Array.isArray(customCats) ? customCats.find((c) => c.id === norm || c.id === catId) : null;
  return hit?.label || '行程';
}

export function loadMediaLearning() {
  try {
    const raw = JSON.parse(localStorage.getItem(MEDIA_LEARN_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function saveMediaLearning(map) {
  try {
    localStorage.setItem(MEDIA_LEARN_KEY, JSON.stringify(map || {}));
  } catch {}
}

/**
 * Supports both legacy string entries and Phase 1 { url, manualLock, updatedAt } entries.
 */
export function parseLearnedEntry(val) {
  if (!val) return null;
  if (typeof val === 'string') {
    return { url: val, manualLock: true, legacy: true };
  }
  if (typeof val === 'object' && typeof val.url === 'string' && val.url.trim()) {
    return { url: val.url.trim(), manualLock: val.manualLock !== false, updatedAt: val.updatedAt || 0 };
  }
  return null;
}

export function getManualLockedMedia(item = {}) {
  const learned = loadMediaLearning();
  const idKey = item.id || item.evId || '';
  const titleKey = String(item.title || '').trim();
  const locKey = String(item.location || '').trim();
  const candidates = [
    idKey ? learned[`id:${idKey}`] : null,
    titleKey ? learned[`title:${titleKey}`] : null,
    locKey ? learned[`loc:${locKey}`] : null
  ];
  for (const raw of candidates) {
    const entry = parseLearnedEntry(raw);
    if (entry && entry.manualLock) return entry;
  }
  return null;
}

export function hasManualLockForEvent(evId, title = '', loc = '') {
  const learned = loadMediaLearning();
  const keys = [
    evId ? `id:${evId}` : '',
    title ? `title:${String(title).trim()}` : '',
    loc ? `loc:${String(loc).trim()}` : ''
  ].filter(Boolean);
  return keys.some((k) => {
    const entry = parseLearnedEntry(learned[k]);
    return Boolean(entry && entry.manualLock);
  });
}

export function setManualLockedMedia(item = {}, url = '') {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return;
  const learned = loadMediaLearning();
  const record = { url: cleanUrl, manualLock: true, updatedAt: Date.now() };
  const idKey = item.id || item.evId || '';
  const titleKey = String(item.title || '').trim();
  const locKey = String(item.location || '').trim();
  if (idKey) learned[`id:${idKey}`] = record;
  if (titleKey) learned[`title:${titleKey}`] = record;
  if (locKey) learned[`loc:${locKey}`] = record;
  saveMediaLearning(learned);
}

export function clearManualLockedMedia(item = {}) {
  const learned = loadMediaLearning();
  const idKey = item.id || item.evId || '';
  const titleKey = String(item.title || '').trim();
  const locKey = String(item.location || '').trim();
  if (idKey) delete learned[`id:${idKey}`];
  if (titleKey) delete learned[`title:${titleKey}`];
  if (locKey) delete learned[`loc:${locKey}`];
  saveMediaLearning(learned);
}

/**
 * Only allow online image hydration on non-saveData Wi-Fi / ethernet / desktop connections.
 */
export function isOnlineHydrationAllowed() {
  if (typeof navigator === 'undefined') return false;
  if (!navigator.onLine) return false;
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!conn) return true; // Desktop browsers without NetworkInformation API
  if (conn.saveData) return false;
  const type = String(conn.type || '').toLowerCase();
  const eff = String(conn.effectiveType || '').toLowerCase();
  if (type === 'cellular' || type === 'bluetooth' || type === 'wimax') return false;
  if (type && type !== 'wifi' && type !== 'ethernet' && type !== 'unknown' && type !== 'none') return false;
  if (eff === 'slow-2g' || eff === '2g' || eff === '3g') return false;
  return true;
}

// Phase 1 transition flag: ./img/library/*.webp files are not yet provisioned locally.
// Keep false until library assets are actually placed in ./img/library/ to avoid 404/broken images.
const KNOWN_MISSING_LIBRARY = new Set();
let manifestCache = null;
let manifestLoadPromise = null;
let compiledCache = null;

function compileRegex(pattern) {
  if (!pattern) return null;
  try {
    return new RegExp(pattern, 'i');
  } catch {
    return null;
  }
}

function buildCompiledManifest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const categories = Array.isArray(raw.categories)
    ? [...raw.categories].sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
    : [];
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const entities = Array.isArray(raw.entities)
    ? raw.entities.map((e) => ({
        ...e,
        re: compileRegex(e.pattern)
      }))
    : [];
  const subRules = Array.isArray(raw.subRules)
    ? [...raw.subRules]
        .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
        .map((r) => ({
          ...r,
          re: compileRegex(r.pattern),
          excludeRe: compileRegex(r.excludePattern || r.exclude),
          excludeKeywords: Array.isArray(r.excludeKeywords)
            ? r.excludeKeywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
            : []
        }))
    : [];
  return {
    version: raw.version || '2.0.0',
    basePath: raw.spec?.basePath || './img/library/',
    availableFiles: Array.isArray(raw.availableFiles) ? new Set(raw.availableFiles) : null,
    categories,
    catMap,
    entities,
    subRules
  };
}

export function getMediaManifest() {
  return compiledCache;
}

export async function ensureMediaManifestLoaded() {
  if (compiledCache) return compiledCache;
  if (manifestLoadPromise) return manifestLoadPromise;
  manifestLoadPromise = fetch(MEDIA_MANIFEST_URL)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data) {
        manifestCache = data;
        compiledCache = buildCompiledManifest(data);
        if (typeof window !== 'undefined') {
          window.__mediaManifestLoaded = true;
          window.dispatchEvent(new CustomEvent('lte-media-manifest-ready', { detail: { version: compiledCache?.version } }));
        }
      }
      return compiledCache;
    })
    .catch(() => null);
  return manifestLoadPromise;
}

export function markLibraryImageMissing(src) {
  if (!src) return;
  KNOWN_MISSING_LIBRARY.add(src);
}

/**
 * Clean semantic text without L3-* pack IDs polluting keyword checks.
 */
export function cleanSemanticText(item = {}) {
  const cleanCat = String(item.category || '').replace(/^L\d-[^\s]+/i, '');
  return `${item.title || ''} ${item.location || ''} ${cleanCat}`.trim();
}

/**
 * Strict Phase 1 transition fallback map avoiding clinic signs & specific airline liveries.
 */
export function resolveSafeFallbackImage(categoryId, item = {}, matchedImage = '') {
  const cat = normalizeCanonicalType(categoryId) || 'social_gathering';
  const text = `${item.title || ''} ${item.location || ''} ${matchedImage || ''}`.toLowerCase();

  if (cat === 'ground_transfer') {
    if (/新幹線|shinkansen|hakutaka|はくたか|高鐵|thsr|banner-shinkansen/.test(text)) {
      return './img/banner-shinkansen.jpg';
    }
    if (/narita shuttle|wk8207|bus to 池袋|willer|利木津|limousine/.test(text)) {
      return './img/library/transfer-jp-ikebukuro.webp';
    }
    return './img/library/transfer-tw-private.webp';
  }
  if (cat === 'flight') {
    return './img/library/flight-generic.webp';
  }
  if (cat === 'medical_prep') {
    if (/牙醫|牙科|洗牙|矯正|植牙|齒顎|dentist|dental/.test(text)) {
      return './img/library/med-dentist-generic.webp';
    }
    return './img/library/med-clinic-generic.webp';
  }
  if (cat === 'dining') {
    if (/台灣|新竹|台北|竹北|高雄|羊肉|鵝肉|川菜|開飯|薄多義|dining-tw/.test(text)) {
      return './img/library/dining-tw-general.webp';
    }
    if (/拉麵|壽司|燒肉|居酒屋|日料|壽喜燒|すき焼き|sukiyaki|ramen|sushi|yakiniku|omakase|dining-jp/.test(text)) {
      return './img/library/dining-jp-general.webp';
    }
    return /[\u3040-\u30ff]/.test(text) ? './img/library/dining-jp-general.webp' : './img/library/dining-tw-general.webp';
  }
  if (cat === 'lodging') {
    if (/新竹老爺|hotel royal hsinchu|hotel-royal-hsinchu/.test(text)) {
      return './img/auto/hotel-royal-hsinchu.jpg';
    }
    return './img/library/lodging-generic.webp';
  }
  if (cat === 'themepark_ski') {
    if (/迪士尼|disney|usj|環球影城|teamlab|樂園|themepark-generic/.test(text)) {
      return './img/library/sight-harrypotter.webp';
    }
    return './img/bg-ski.jpg';
  }
  if (cat === 'shopping') {
    return './img/library/shop-mall-supermarket.webp';
  }
  if (cat === 'business_work') {
    return './img/library/work-meeting.webp';
  }
  if (cat === 'vehicle_care') {
    return './img/library/vehicle-car-detailing.webp';
  }
  if (cat === 'wellness') {
    return './img/library/wellness-skincare-spa.webp';
  }
  if (cat === 'personal_civic') {
    return './img/library/civic-gushan-office.webp';
  }
  if (cat === 'school_youth') {
    return './img/library/school-sas-campus.webp';
  }
  if (cat === 'performance') {
    return './img/library/perf-concert-hall.webp';
  }
  if (cat === 'sightseeing') {
    return './img/library/sight-harrypotter.webp';
  }
  if (cat === 'social_gathering') {
    if (cat === 'external_shared') {
    return './img/library/external-shared-default.webp';
  }
  return './img/library/social-group-dinner.webp';
  }
  if (cat === 'milestone_reminder') {
    return './img/library/milestone-reminder.webp';
  }
  if (cat === 'external_shared') {
    return './img/library/external-shared-default.webp';
  }
  return './img/library/social-group-dinner.webp';
}

const THEMEPARK_RE = /迪士尼|disney|usj|環球影城|teamlab|樂園/i;

function matchByManifest(text, manifest, forceCategory = '') {
  if (!manifest) return null;

  // 1. Entities (highest priority: exact entity / route lock)
  for (const ent of manifest.entities) {
    if (forceCategory && ent.category !== forceCategory) continue;
    if (ent.re && ent.re.test(text)) {
      return {
        category: ent.category,
        image: ent.image,
        focal: ent.focal || 'center',
        tier: 'entities',
        source: `entity:${ent.id}`,
        matchedRule: ent
      };
    }
  }

  // 2. SubRules (sorted by priority ascending, supporting excludePattern / exclude / excludeKeywords)
  const lowerText = String(text || '').toLowerCase();
  for (const rule of manifest.subRules) {
    if (forceCategory && rule.category !== forceCategory) continue;
    if (rule.re && rule.re.test(text)) {
      if (rule.excludeRe && rule.excludeRe.test(text)) continue;
      if (Array.isArray(rule.excludeKeywords) && rule.excludeKeywords.some((kw) => lowerText.includes(kw))) continue;
      return {
        category: rule.category,
        image: rule.noPhoto ? '' : rule.image,
        noPhoto: Boolean(rule.noPhoto),
        focal: rule.focal || 'center',
        tier: 'subRules',
        source: `subRule:${rule.category}/${rule.priority}`,
        matchedRule: rule
      };
    }
  }

  // 3. Category default
  if (forceCategory && manifest.catMap.has(forceCategory)) {
    const catObj = manifest.catMap.get(forceCategory);
    return {
      category: catObj.id,
      image: catObj.defaultImage,
      focal: catObj.focal || 'center',
      tier: 'categoryDefault',
      source: `category:${catObj.id}`,
      matchedRule: catObj
    };
  }

  return null;
}

/**
 * Resolve canonical category and safe banner image for any event item.
 */
export function resolveMediaMatch(item = {}, calType = 'family') {
  const manifest = compiledCache;
  const text = cleanSemanticText(item);
  const explicitRaw = item._explicitType || (item._typeEdited ? item.type : '');
  const explicitNorm = explicitRaw ? normalizeCanonicalType(explicitRaw) : '';

  // Determine canonical category first (used even when manualLock is active)
  let resolvedCat = '';
  let match = null;

  if (explicitNorm && CATEGORY_META[explicitNorm]) {
    // Handle attraction -> sightseeing, prioritizing themepark_ski if Disney/USJ/teamLab/樂園
    if (String(explicitRaw).toLowerCase() === 'attraction' && THEMEPARK_RE.test(text)) {
      resolvedCat = 'themepark_ski';
      match = matchByManifest(text, manifest, 'themepark_ski');
    } else {
      resolvedCat = explicitNorm;
      match = matchByManifest(text, manifest, explicitNorm);
    }
  } else {
    // Pre-manifest & architectural priority guardrails:
    // 1) Flights (IATA/ICAO code, route dash/arrow, airport codes) override generic/social
    const isGroundOrMeeting = /送機|接機|接送|包車|shuttle|bus|willer|高鐵|新幹線|thsr|shinkansen|hakutaka|黑貓|ヤマト|宅急便|宅配|寄送|寄件|物流|貨運|kuroneko|yamato|takkyubin|courier|會議|簡報|董事會|資安|公會|協會/i.test(text);
    const hasFlightCode = /\b(?:DL|BR|CI|JX|SQ|UA|NH|JL|CX|TR|TG|KE|OZ|QF|BA|AA|AF|KL|LH|EK|QR|ET|VN|PR|MU|CZ|CA|FM|HO|HX|MM|GK|IT|VZ|SL|FD|AK|D7|OD)\s?\d{2,4}\b/i.test(text);
    const hasAirportPair = /\b(?:TPE|TSA|KHH|NRT|HND|KIX|FUK|CTS|OKA|SIN|KUL|HKG|ICN|GMP|BKK|SGN|JFK|LAX|SFO|SEA|ORD|DFW|ATL|LHR|CDG|FRA|AMS|SYD|MEL|AKL)\b\s*[-→–—]\s*\b(?:TPE|TSA|KHH|NRT|HND|KIX|FUK|CTS|OKA|SIN|KUL|HKG|ICN|GMP|BKK|SGN|JFK|LAX|SFO|SEA|ORD|DFW|ATL|LHR|CDG|FRA|AMS|SYD|MEL|AKL)\b/i.test(text);
    const isCarDetailing = /小美容|大美容|洗車|鍍膜|打蠟|內裝清潔/i.test(text) && !/護膚|spa|做臉|按摩|海洋拉娜|la\s*mer|頂高機|檢修|修車|保養廠|換胎|驗車/i.test(text);
    const isMedicalDental = /兒科|成長科|小兒|耳鼻喉|皮膚科|眼科|復健科|診所|醫院|看診|門診|疫苗|體檢|牙醫|牙科|洗牙|矯正|植牙|齒顎|dentist|dental|clinic|hospital|pediatric/i.test(text);
    const isTutoring = /chinese\s*class|中文課|家教|課後輔導|補習|tutor|tutoring|mandarin\s*class/i.test(text);
    const isLinusWeekdayAfterSchool = (() => {
      if (!/\blinus\b/i.test(text)) return false;
      const dStr = String(item.date || '').slice(0, 10);
      const tStr = String(item.time || '').slice(0, 5);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr) || !/^\d{2}:\d{2}$/.test(tStr)) return false;
      const dt = new Date(`${dStr}T00:00:00`);
      const dow = dt.getDay();
      if (dow < 1 || dow > 5) return false;
      const [hh, mm] = tStr.split(':').map(Number);
      const mins = hh * 60 + mm;
      return mins >= 15 * 60 && mins < 18 * 60;
    })();

    if (!isGroundOrMeeting && (hasFlightCode || hasAirportPair)) {
      resolvedCat = 'flight';
      match = manifest ? matchByManifest(text, manifest, 'flight') : null;
    } else if (isCarDetailing) {
      resolvedCat = 'vehicle_care';
      match = { category: 'vehicle_care', image: 'vehicle-car-detailing.webp', noPhoto: false, focal: 'center', tier: 'subRules', source: 'subRule:vehicle_care/25', matchedRule: { image: 'vehicle-car-detailing.webp', pendingAsset: false, noPhoto: false } };
    } else if (isMedicalDental) {
      resolvedCat = 'medical_prep';
      match = manifest ? matchByManifest(text, manifest, 'medical_prep') : { category: 'medical_prep', image: /dental|牙醫|牙科/i.test(text) ? 'med-dentist-generic.webp' : 'med-clinic-generic.webp', focal: 'center', tier: 'subRules', source: 'subRule:medical_prep', matchedRule: { pendingAsset: false } };
    } else if (isTutoring) {
      resolvedCat = 'school_youth';
      match = manifest ? matchByManifest(text, manifest, 'school_youth') : { category: 'school_youth', image: 'school-tutoring-lesson.webp', focal: 'center', tier: 'subRules', source: 'subRule:school_youth/64.5', matchedRule: { pendingAsset: false } };
    } else if (isLinusWeekdayAfterSchool) {
      resolvedCat = 'school_youth';
      match = manifest ? matchByManifest(text, manifest, 'school_youth') : { category: 'school_youth', image: 'school-sas-campus.webp', focal: 'center', tier: 'subRules', source: 'rule:linus-weekday-afterschool-sas', matchedRule: null };
    } else {
      // Auto-detect by manifest priority (entities -> subRules)
      match = matchByManifest(text, manifest, '');
      if (match) {
        resolvedCat = match.category;
      } else if (item.type) {
        const typeNorm = normalizeCanonicalType(item.type);
        if (CATEGORY_META[typeNorm]) {
          resolvedCat = typeNorm;
          match = matchByManifest(text, manifest, typeNorm);
        }
      }
    }
  }

  if (!resolvedCat) {
    resolvedCat = calType === 'personal' ? 'personal_civic' : 'social_gathering';
    match = manifest ? matchByManifest(text, manifest, resolvedCat) : null;
  }

  const meta = CATEGORY_META[resolvedCat] || CATEGORY_META.social_gathering;
  const fallbackImage = resolveSafeFallbackImage(resolvedCat, item, match?.image || '');
  const libraryPath = match?.image ? `${manifest?.basePath || './img/library/'}${match.image}` : '';

  // Respect user manual lock: keep chosen image even when category is edited
  const locked = getManualLockedMedia(item);
  if (locked) {
    return {
      category: resolvedCat,
      label: meta.label,
      image: locked.url,
      suggestedImage: fallbackImage,
      libraryPath,
      fallbackImage,
      focal: match?.focal || 'center',
      tier: 'manualLock',
      source: 'manualLock',
      matchedRule: match?.matchedRule || null,
      manualLock: true,
      isFallback: false
    };
  }

  // External Shared Calendar Gate (runs immediately after manualLock):
  // Skip entities, subRules, and 16-category inference to prevent misleading photos on external org/work/holiday events.
  const calScope = item.calendarScope || resolveCalendarScope(item);
  if (calScope === 'external_shared' && !item._typeEdited) {
    const extImg = './img/library/external-shared-default.webp';
    return {
      category: 'external_shared',
      label: '外部共享',
      image: extImg,
      suggestedImage: extImg,
      libraryPath: extImg,
      fallbackImage: extImg,
      focal: 'center',
      tier: 'externalSharedGate',
      source: 'calendarScope:external_shared',
      matchedRule: null,
      manualLock: false,
      isFallback: false
    };
  }

  // Car detailing noPhoto gate (do not render any photo slot on card or inspector)
  if (match?.noPhoto || match?.matchedRule?.noPhoto) {
    return {
      category: resolvedCat,
      label: meta.label,
      image: '',
      suggestedImage: '',
      libraryPath: '',
      fallbackImage: '',
      noPhoto: true,
      focal: 'center',
      tier: match?.tier || 'subRules',
      source: match?.source || 'noPhoto:vehicle_care',
      matchedRule: match?.matchedRule || null,
      manualLock: false,
      isFallback: false
    };
  }

  // Phase 2+ deterministic tree: manualLock -> externalSharedGate -> entities -> subRules -> categoryDefault -> categorySafeFallback
  const isAvailable = manifest?.availableFiles
    ? manifest.availableFiles.has(match?.image)
    : (typeof window !== 'undefined' && window.__enableLibraryWebp === true);
  const isPendingSubRule = Boolean(!isAvailable && match?.tier === 'subRules' && match?.matchedRule?.pendingAsset);
  const pendingFallback = isPendingSubRule && match?.matchedRule?.fallbackImage
    ? `${manifest?.basePath || './img/library/'}${match.matchedRule.fallbackImage}`
    : fallbackImage;
  const useLibrary = Boolean(libraryPath && manifest && isAvailable && !KNOWN_MISSING_LIBRARY.has(libraryPath));
  const finalImage = useLibrary ? libraryPath : pendingFallback;
  const finalTier = useLibrary ? (match?.tier || 'categoryDefault') : (isPendingSubRule ? 'subRules' : 'categorySafeFallback');
  const finalSource = useLibrary
    ? (match?.source || `category:${resolvedCat}`)
    : (isPendingSubRule ? `${match.source} (pendingAsset)` : `safeFallback:${resolvedCat}`);

  return {
    category: resolvedCat,
    label: meta.label,
    image: finalImage,
    suggestedImage: pendingFallback,
    libraryPath,
    fallbackImage: pendingFallback,
    focal: match?.focal || (finalImage.includes('sight-harrypotter.webp') ? 'top' : 'center'),
    tier: finalTier,
    source: finalSource,
    matchedRule: match?.matchedRule || null,
    manualLock: false,
    isFallback: !useLibrary && !isPendingSubRule
  };
}

export function getCategoryIconSvg(item = {}) {
  const cat = CATEGORY_META[normalizeCanonicalType(item._explicitType || item.type || '')]
    ? normalizeCanonicalType(item._explicitType || item.type)
    : resolveMediaMatch(item).category;
  const meta = CATEGORY_META[cat];
  const color = meta?.color || '#0284c7';
  const path = meta?.iconPath || '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>';
  return `<svg class="ico-svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}
