/**
 * core/classification-rules.js — Life Travel Engine 規則單一事實來源（SSOT）
 *
 * 所有類別判斷與 3 層配圖規則統一收斂於此模組，杜絕 adapter.js / media-resolver.js / ui-modules.js 分散判斷。
 * 每次呼叫 `classifyAndResolve(item, ctx)` 必回傳標準化結果與完整 `decisionTrace`：
 *   - matchedRuleId: 命中的規則 ID
 *   - priority: 優先級數值（由小到大嚴格互斥）
 *   - excludedBy: 被排除的規則與原因清單
 *   - mediaKey: 最終配圖檔名／路徑鍵
 *   - fallbackUsed: 是否落入兜底規則
 */

const FLIGHT_CODE_RE = /\b(?:DL|BR|CI|JX|SQ|UA|NH|JL|CX|TR|TG|KE|OZ|QF|BA|AA|AF|KL|LH|EK|QR|ET|VN|PR|MU|CZ|CA|FM|HO|HX|MM|GK|IT|VZ|SL|FD|AK|D7|OD)\s?\d{2,4}\b/i;
const AIRPORT_PAIR_RE = /\b(?:TPE|TSA|KHH|NRT|HND|KIX|FUK|CTS|OKA|SIN|KUL|HKG|ICN|GMP|BKK|SGN|JFK|LAX|SFO|SEA|ORD|DFW|ATL|LHR|CDG|FRA|AMS|SYD|MEL|AKL)\b\s*[-→–—]\s*\b(?:TPE|TSA|KHH|NRT|HND|KIX|FUK|CTS|OKA|SIN|KUL|HKG|ICN|GMP|BKK|SGN|JFK|LAX|SFO|SEA|ORD|DFW|ATL|LHR|CDG|FRA|AMS|SYD|MEL|AKL)\b/i;

export const AIRPORT_TRANSFER_RE = /(?:送機|接機|機場接送|專車接送|airport\s*(?:transfer|pickup|drop-?off))/i;
export const COURIER_LOGISTICS_RE = /(?:黑貓|ヤマト|宅急便|宅配|寄送|寄件|物流|貨運|kuroneko|yamato|takkyubin|courier)/i;
export const GROUND_TRANSIT_RE = /(?:willer|wk8207|新幹線|shinkansen|hakutaka|はくたか|高鐵|thsr|n'ex|narita\s*express|skyliner|機場巴士|shuttle|接駁車|包車|\bbus\b)/i;
export const HOME_VENUE_RE = /(?:@home|在家|家裡|居家)/i;
export const TUTORING_RE = /(?:chinese\s*class|中文課|家教|課後輔導|補習|\btutor\b|tutoring|mandarin\s*class)/i;
export const SAS_CCA_KEYWORD_RE = /(?:creative\s*mentors|strings?\s*exchange|astronomy|swimming\s*squad\s*b|aquatics|corak\s*seni|\bsas\b.*(?:club|squad|cca|s2)|-\s*s2\b)/i;
export const MEDICAL_DENTAL_RE = /(?:兒科|成長科|小兒|耳鼻喉|皮膚科|眼科|復健科|診所|醫院|看診|門診|疫苗|體檢|牙醫|牙科|洗牙|矯正|植牙|齒顎|dentist|dental|clinic|hospital|pediatric)/i;
export const CAR_DETAILING_RE = /(?:小美容|大美容|洗車|鍍膜|打蠟|內裝清潔)/i;
export const CAR_DETAILING_EXCLUDE_RE = /(?:護膚|spa|做臉|按摩|海洋拉娜|la\s*mer|頂高機|檢修|修車|保養廠|換胎|驗車)/i;
export const LODGING_RE = /(?:mimaru|hotel|飯店|商旅|民宿|旅館|入住|check-?in|tokyo\s*stay|city\s*suites)/i;
export const SKI_RE = /(?:madarao|斑尾|japan\s*snowsports|滑雪|雪場|ski\s*trip|snowboard|纜車)/i;
export const DINING_RE = /(?:dinner|lunch|breakfast|聚餐|晚餐|午餐|早餐|燒肉|壽司|火鍋|拉麵|涮涮鍋|壽喜燒|しゃぶ|すき焼き|鵝肉|羊肉|餐廳|下午茶|咖啡|dining)/i;
export const SHOPPING_RE = /(?:好市多|costco|神田雪具|victoria|御茶之水|murasaki|買雪衣|買雪具|雪衣褲|採買|購物|百貨|藥妝|shopping)/i;
export const SIGHTSEEING_RE = /(?:harry\s*potter|哈利波特|studio\s*tour|teamlab|影城|迪士尼|disney|usj|美術館|博物館|水族館|展望台)/i;
export const CIVIC_ADMIN_RE = /(?:戶政|公證|監理所|監理站|開戶|銀行|國泰世華|兆豐銀行|護照|簽證|稅務|報廢)/i;
export const MEETING_WORK_RE = /(?:會議|簡報|董事會|資安|公會|協會|meeting|conference|standup)/i;

function parseTimeWindow(item) {
  const dStr = String(item?.date || '').slice(0, 10);
  const tStr = String(item?.time || '').slice(0, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr) || !/^\d{2}:\d{2}$/.test(tStr)) {
    return { valid: false, dow: -1, mins: -1 };
  }
  const dt = new Date(`${dStr}T00:00:00`);
  const [hh, mm] = tStr.split(':').map(Number);
  return { valid: true, dow: dt.getDay(), mins: hh * 60 + mm };
}

/**
 * SSOT 規則清單（由 priority 小至大嚴格互斥評估）
 */
export const CLASSIFICATION_RULES = [
  {
    id: 'R01_AIRPORT_TRANSFER',
    priority: 10,
    category: 'ground_transfer',
    exclude: (ctx) => COURIER_LOGISTICS_RE.test(ctx.text) ? 'matched_courier_logistics' : '',
    match: (ctx) => AIRPORT_TRANSFER_RE.test(ctx.titleLoc) || (/接送/.test(ctx.titleLoc) && (FLIGHT_CODE_RE.test(ctx.text) || /機場|T[1-5]/i.test(ctx.text))),
    resolveMedia: (ctx) => (/桃園|竹北|新竹|台北|高雄|台灣/.test(ctx.text) ? 'transfer-tw-private.webp' : 'transfer-jp-ikebukuro.webp'),
    fallbackChain: ['transfer-tw-private.webp', 'transfer-jp-ikebukuro.webp']
  },
  {
    id: 'R02_COURIER_LOGISTICS',
    priority: 20,
    category: 'ground_transfer',
    exclude: () => '',
    match: (ctx) => COURIER_LOGISTICS_RE.test(ctx.text),
    resolveMedia: () => 'transfer-jp-ikebukuro.webp',
    fallbackChain: ['transfer-jp-ikebukuro.webp']
  },
  {
    id: 'R03_FLIGHT',
    priority: 30,
    category: 'flight',
    exclude: (ctx) => {
      if (AIRPORT_TRANSFER_RE.test(ctx.text)) return 'excluded_airport_transfer';
      if (COURIER_LOGISTICS_RE.test(ctx.text)) return 'excluded_courier_logistics';
      if (GROUND_TRANSIT_RE.test(ctx.text)) return 'excluded_ground_transit';
      if (MEETING_WORK_RE.test(ctx.text)) return 'excluded_work_meeting';
      return '';
    },
    match: (ctx) => FLIGHT_CODE_RE.test(ctx.text) || AIRPORT_PAIR_RE.test(ctx.text),
    resolveMedia: () => 'flight-generic.webp',
    fallbackChain: ['flight-generic.webp']
  },
  {
    id: 'R04_CAR_DETAILING',
    priority: 40,
    category: 'vehicle_care',
    exclude: (ctx) => CAR_DETAILING_EXCLUDE_RE.test(ctx.text) ? 'excluded_non_detailing' : '',
    match: (ctx) => CAR_DETAILING_RE.test(ctx.text),
    resolveMedia: () => 'vehicle-car-detailing.webp',
    fallbackChain: ['vehicle-car-detailing.webp']
  },
  {
    id: 'R05_MEDICAL_DENTAL',
    priority: 50,
    category: 'medical_prep',
    exclude: () => '',
    match: (ctx) => MEDICAL_DENTAL_RE.test(ctx.text),
    resolveMedia: (ctx) => (/牙醫|牙科|洗牙|矯正|植牙|dental|dentist/i.test(ctx.text) ? 'med-dentist-generic.webp' : 'med-clinic-generic.webp'),
    fallbackChain: ['med-clinic-generic.webp', 'med-dentist-generic.webp']
  },
  {
    id: 'R06_HOME_TUTORING',
    priority: 60,
    category: 'school_youth',
    exclude: () => '',
    match: (ctx) => TUTORING_RE.test(ctx.text) || (/\blinus\b/i.test(ctx.text) && HOME_VENUE_RE.test(ctx.text)),
    resolveMedia: () => 'school-tutoring-lesson.webp',
    fallbackChain: ['school-tutoring-lesson.webp']
  },
  {
    id: 'R07_SAS_CCA_CAMPUS',
    priority: 70,
    category: 'school_youth',
    exclude: (ctx) => {
      if (HOME_VENUE_RE.test(ctx.text)) return 'excluded_at_home';
      if (TUTORING_RE.test(ctx.text)) return 'excluded_home_tutoring';
      if (ctx.tw.valid && ctx.tw.mins >= 18 * 60) return 'excluded_evening_non_campus';
      return '';
    },
    match: (ctx) => {
      const hasLinusOrSas = /\b(?:linus|sas)\b/i.test(ctx.text);
      const hasCcaKw = SAS_CCA_KEYWORD_RE.test(ctx.text);
      if (!hasLinusOrSas && !hasCcaKw) return false;
      const inAfterSchool = ctx.tw.valid && ctx.tw.dow >= 1 && ctx.tw.dow <= 5 && ctx.tw.mins >= 15 * 60 && ctx.tw.mins <= 17 * 60 + 30;
      return Boolean((inAfterSchool && (hasLinusOrSas || hasCcaKw)) || (hasCcaKw && hasLinusOrSas));
    },
    resolveMedia: () => 'school-sas-campus.webp',
    fallbackChain: ['school-sas-campus.webp']
  },
  {
    id: 'R08_GROUND_TRANSIT',
    priority: 80,
    category: 'ground_transfer',
    exclude: () => '',
    match: (ctx) => GROUND_TRANSIT_RE.test(ctx.text),
    resolveMedia: (ctx) => (/台灣高鐵|thsr|高鐵左營|高鐵新竹/.test(ctx.text) ? 'transfer-tw-private.webp' : 'transfer-jp-ikebukuro.webp'),
    fallbackChain: ['transfer-jp-ikebukuro.webp', 'transfer-tw-private.webp']
  },
  {
    id: 'R09_SKI_SNOW',
    priority: 90,
    category: 'themepark_ski',
    exclude: (ctx) => (DINING_RE.test(ctx.titleLoc) || SHOPPING_RE.test(ctx.titleLoc)) ? 'excluded_dining_or_shopping_title' : '',
    match: (ctx) => SKI_RE.test(ctx.titleLoc),
    resolveMedia: () => 'lodging-generic.webp',
    fallbackChain: ['lodging-generic.webp']
  },
  {
    id: 'R10_LODGING',
    priority: 100,
    category: 'lodging',
    exclude: (ctx) => (GROUND_TRANSIT_RE.test(ctx.titleLoc) || AIRPORT_TRANSFER_RE.test(ctx.titleLoc)) ? 'excluded_transit_title' : '',
    match: (ctx) => LODGING_RE.test(ctx.titleLoc),
    resolveMedia: (ctx) => (/mimaru|池袋/i.test(ctx.text) ? 'hotel-mimaru-ikebukuro.webp' : 'lodging-generic.webp'),
    fallbackChain: ['hotel-mimaru-ikebukuro.webp', 'lodging-generic.webp']
  },
  {
    id: 'R11_SIGHTSEEING',
    priority: 110,
    category: 'sightseeing',
    exclude: () => '',
    match: (ctx) => SIGHTSEEING_RE.test(ctx.text),
    resolveMedia: (ctx) => (/harry\s*potter|哈利波特/i.test(ctx.text) ? 'sight-harrypotter.webp' : 'milestone-reminder.webp'),
    fallbackChain: ['sight-harrypotter.webp', 'milestone-reminder.webp']
  },
  {
    id: 'R12_SHOPPING',
    priority: 120,
    category: 'shopping',
    exclude: () => '',
    match: (ctx) => SHOPPING_RE.test(ctx.titleLoc),
    resolveMedia: () => 'shop-mall-supermarket.webp',
    fallbackChain: ['shop-mall-supermarket.webp']
  },
  {
    id: 'R13_DINING',
    priority: 130,
    category: 'dining',
    exclude: () => '',
    match: (ctx) => DINING_RE.test(ctx.titleLoc),
    resolveMedia: (ctx) => {
      if (/火鍋|しゃぶ|涮涮鍋|牛老大/i.test(ctx.text)) return 'dining-hotpot.webp';
      if (/東京|銀座|新宿|池袋|日本|斑尾|madarao|tokyo|ginza|shabu|hokuto|北斗|民宿晚餐/i.test(ctx.text)) return 'dining-jp-general.webp';
      return 'dining-tw-general.webp';
    },
    fallbackChain: ['dining-jp-general.webp', 'dining-tw-general.webp']
  },
  {
    id: 'R14_CIVIC_ADMIN',
    priority: 140,
    category: 'personal_civic',
    exclude: () => '',
    match: (ctx) => CIVIC_ADMIN_RE.test(ctx.text),
    resolveMedia: () => 'civic-gushan-office.webp',
    fallbackChain: ['civic-gushan-office.webp']
  },
  {
    id: 'R15_WORK_MEETING',
    priority: 150,
    category: 'work_meeting',
    exclude: () => '',
    match: (ctx) => MEETING_WORK_RE.test(ctx.text),
    resolveMedia: () => 'work-meeting.webp',
    fallbackChain: ['work-meeting.webp']
  }
];

export const CONFIDENCE_REVIEW_THRESHOLD = 0.75;

/**
 * 語意特徵與情境指紋萃取器（參與人｜時間脈絡｜場域｜活動核心性質）
 * 供 P0 `learned_rules` 學習閉環與跨裝置規則合併使用。
 */
export function computeSemanticFingerprint(item = {}) {
  const title = String(item.title || item.summary || '').trim();
  const loc = String(item.location || '').trim();
  const text = `${title} ${loc}`.toLowerCase();
  const tw = parseTimeWindow(item);

  const actor = /\blinus\b|寶吉/.test(text) ? 'linus'
    : /\btammy\b/.test(text) ? 'tammy'
      : /\bwayne\b/.test(text) ? 'wayne'
        : 'family';

  const slot = !tw.valid ? 'allday'
    : tw.mins < 12 * 60 ? 'morning'
      : tw.mins < 15 * 60 ? 'early_afternoon'
        : tw.mins <= 17 * 60 + 30 ? 'after_school'
          : 'evening';

  const venue = HOME_VENUE_RE.test(text) ? 'home'
    : /\bsas\b|school|campus|pool/.test(text) ? 'campus'
      : /機場|t[1-5]|airport|車站|站牌/.test(text) ? 'transit_hub'
        : /診所|醫院|牙醫|clinic|hospital/.test(text) ? 'medical'
          : 'general';

  const coreTitle = title
    .replace(/\([^)]*\)|（[^）]*）/g, '')
    .replace(/\b\d{1,2}[:/]\d{2}\b|\b\d{4}-\d{2}-\d{2}\b/g, '')
    .replace(/^(?:linus|tammy|wayne)\s*[:：-]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 36);

  return `${actor}|${slot}|${venue}|${coreTitle}`;
}

/**
 * 單一入口：四層語意判讀位階（P0 人工鎖定與學習規則 → P1 語意情境理解 → P2 結構提取 → P3 低信心攔截 needsReview）
 */
export function classifyAndResolve(item = {}, { calType = 'family', basePath = './img/library/', learnedRules = [] } = {}) {
  const title = String(item.title || item.summary || '').trim();
  const loc = String(item.location || '').trim();
  const note = String(item.note || item.description || '').trim();
  const fingerprint = computeSemanticFingerprint(item);
  const recurringId = String(item.recurringEventId || '').trim();
  const ctx = {
    item,
    title,
    loc,
    titleLoc: `${title} ${loc}`.trim(),
    text: `${title} ${loc} ${note}`.trim(),
    tw: parseTimeWindow(item)
  };

  // === P0: 人工定案（extendedProperties.private）與 learned_rules（含 recurringEventId 系列繼承） ===
  if (item.lteCategory && item.lteConfidence && Number(item.lteConfidence) >= 0.99) {
    const mk = item.lteMediaKey || 'milestone-reminder.webp';
    return {
      category: item.lteCategory,
      mediaKey: mk,
      image: `${basePath}${mk}`,
      confidence: 1.0,
      needsReview: false,
      reviewReason: '',
      fingerprint,
      isFallback: false,
      decisionTrace: {
        layer: 'P0',
        matchedRuleId: 'P0_EXTENDED_PROP_LOCK',
        priority: 0,
        excludedBy: [],
        mediaKey: mk,
        confidence: 1.0,
        fallbackUsed: false
      }
    };
  }

  if (Array.isArray(learnedRules) && learnedRules.length > 0) {
    const activeRules = learnedRules.filter((r) => r && !r.supersededBy);
    const hitRule = activeRules.find((r) =>
      (recurringId && r.recurringEventId && r.recurringEventId === recurringId)
      || (r.fingerprint && r.fingerprint === fingerprint)
    );
    if (hitRule) {
      const mk = hitRule.mediaKey || 'milestone-reminder.webp';
      return {
        category: hitRule.category || 'social_gathering',
        mediaKey: mk,
        image: mk.startsWith('./') || mk.startsWith('http') ? mk : `${basePath}${mk}`,
        confidence: 0.99,
        needsReview: false,
        reviewReason: '',
        fingerprint,
        isFallback: false,
        decisionTrace: {
          layer: 'P0',
          matchedRuleId: `P0_LEARNED:${hitRule.ruleId}@r${hitRule.revision || 1}`,
          priority: 1,
          excludedBy: [],
          mediaKey: mk,
          confidence: 0.99,
          fallbackUsed: false
        }
      };
    }
  }

  // === P1: 語意情境與多維度活動內涵評分（嚴格互斥優先級） ===
  const excludedBy = [];
  const matchedCandidates = [];
  for (const rule of CLASSIFICATION_RULES) {
    const excludeReason = rule.exclude ? rule.exclude(ctx) : '';
    if (excludeReason) {
      excludedBy.push({ ruleId: rule.id, reason: excludeReason });
      continue;
    }
    if (rule.match(ctx)) {
      matchedCandidates.push(rule);
    }
  }

  if (matchedCandidates.length > 0) {
    const winner = matchedCandidates[0];
    const mediaKey = winner.resolveMedia(ctx);
    // 若同時命中多個互斥領域（非同類），酌降信心分數；若低於門檻則標記 needsReview
    const distinctCats = [...new Set(matchedCandidates.map((r) => r.category))];
    const hasConflict = distinctCats.length > 1 && winner.priority >= 90;
    const confidence = hasConflict ? 0.68 : (winner.priority <= 80 ? 0.96 : 0.88);
    const needsReview = confidence < CONFIDENCE_REVIEW_THRESHOLD;
    return {
      category: winner.category,
      mediaKey,
      image: `${basePath}${mediaKey}`,
      confidence,
      needsReview,
      reviewReason: needsReview ? `訊號衝突（同時命中 ${distinctCats.join(' / ')}）` : '',
      fingerprint,
      isFallback: false,
      decisionTrace: {
        layer: needsReview ? 'P3' : 'P1',
        matchedRuleId: winner.id,
        priority: winner.priority,
        excludedBy,
        mediaKey,
        confidence,
        fallbackChain: winner.fallbackChain,
        fallbackUsed: false
      }
    };
  }

  // === P3: 兜底與低信心主動攔截（needsReview） ===
  const fbCat = calType === 'personal' ? 'personal_civic' : 'social_gathering';
  const fbMedia = calType === 'personal' ? 'milestone-reminder.webp' : 'social-group-dinner.webp';
  const isKnownBenignAllDay = /break|holiday|christmas|off\b|休假|聚會|來訪/i.test(ctx.text);
  const confidence = isKnownBenignAllDay ? 0.78 : 0.55;
  const needsReview = confidence < CONFIDENCE_REVIEW_THRESHOLD;
  return {
    category: fbCat,
    mediaKey: fbMedia,
    image: `${basePath}${fbMedia}`,
    confidence,
    needsReview,
    reviewReason: needsReview ? '未命中明確語意規則（低信心待確認）' : '',
    fingerprint,
    isFallback: true,
    decisionTrace: {
      layer: needsReview ? 'P3' : 'P1',
      matchedRuleId: 'R99_FALLBACK',
      priority: 999,
      excludedBy,
      mediaKey: fbMedia,
      confidence,
      fallbackChain: [fbMedia],
      fallbackUsed: true
    }
  };
}
