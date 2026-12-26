export const MODULE_REGISTRY = [
  {
    id: 'daily',
    label: '行程總覽',
    icon: 'calendar',
    defaultMounted: true,
    locked: true,
    desc: '核心行程與行事曆時間軸（日常與旅遊皆常駐固定顯示）。',
    microModules: [
      { id: 'reminders', label: '近期提醒', desc: '在頁面頂部置頂顯示即將到來的班機、接送或重要行程提醒。' },
      { id: 'weather', label: '天氣方塊', desc: '顯示可自訂城市的 3 日互動天氣預報，點擊直連官方氣象站。' },
      { id: 'keywords', label: '地區 / 分類篩選', desc: '提供關鍵字搜尋列與快速分類膠囊篩選行程卡片。' },
      { id: 'timeline', label: '交錯行程卡片', desc: '依日期分組呈現行程卡片，支援展開細節、地圖導航與軟隱藏。' },
      { id: 'passes', label: '票證與大字卡', desc: '支援切換「🎫 旅遊票證大字卡」模式與全螢幕 QR/代碼放大出示。' },
      { id: 'routeMap', label: '路線地圖', desc: '在行程下方自動繪製編號標記與虛線移動路徑的互動地圖。' }
    ]
  },
  {
    id: 'explore',
    label: '探索與地圖',
    icon: 'compass',
    defaultMounted: true,
    desc: '互動式地圖與周邊推薦資料夾（自動分析非本地旅遊地點）。',
    microModules: [
      { id: 'keywords', label: '搜尋與標籤', desc: '依地區、店名或分類標籤快速過濾探索景點。' },
      { id: 'leafletMap', label: '互動地圖', desc: '全區 Leaflet 地圖標記與手機版可收合浮動地圖。' },
      { id: 'folders', label: '分類資料夾', desc: '以可折疊資料夾整理餐飲、雪具、備案店家與觀光景點。' }
    ]
  },
  {
    id: 'coupons',
    label: '折價券',
    icon: 'ticket',
    defaultMounted: false,
    familyOnly: true,
    desc: '家人專用原生折價券分頁：依目的地與日期自動篩選，結帳一秒出示條碼（唯讀分享模式自動隱藏）。',
    microModules: [
      { id: 'autoRegion', label: '地區與日期自動篩選', desc: '自動比對行程目的地（如東京／長野）過濾適用折價券。' },
      { id: 'couponList', label: '折價券清單與條碼放大', desc: '支援手動新增、JSON/CSV 匯入與全螢幕放大條碼／折扣碼。' }
    ]
  },
  {
    id: 'toolkit',
    label: '工具箱',
    icon: 'toolbox',
    defaultMounted: false,
    desc: '收納旅途實用微模組：行前與行李、旅費與分攤、日本採購清單、旅途大字卡與緊急備忘。',
    microModules: [
      { id: 'packing', label: '🧳 行前與行李（含憑證）', desc: '依旅程類型生成打包清單，並集中檢視 02-docs-web/ 憑證狀態。' },
      { id: 'finance', label: '💴 旅費與分攤', desc: '旅費記帳、墊付人標記、人均分攤試算與匯出。' },
      { id: 'shopping', label: '🛍️ 採購 / 代購清單', desc: '記錄必買商品並直接關聯對應折價券，採買完打勾。' },
      { id: 'cards', label: '🪪 旅途大字卡與緊急備忘', desc: '飯店日文地址、過敏備註、雪具尺碼與緊急聯絡全螢幕大字出示。' }
    ]
  }
];

export const MODULE_PRESETS = [
  {
    id: 'daily-minimal',
    label: '🏠 日常極簡',
    desc: '僅顯示「行程總覽＋探索與地圖」（2 格）',
    mounted: { daily: true, explore: true, coupons: false, toolkit: false }
  },
  {
    id: 'domestic-light',
    label: '🚗 國內輕旅',
    desc: '掛載「行程＋探索＋工具箱」（3 格）',
    mounted: { daily: true, explore: true, coupons: false, toolkit: true }
  },
  {
    id: 'overseas-group',
    label: '✈️ 海外團體',
    desc: '全掛載「行程＋探索＋折價券＋工具箱」（4 格）',
    mounted: { daily: true, explore: true, coupons: true, toolkit: true }
  }
];

export function normalizeModulesConfig(rawModules = {}) {
  const normalized = {};
  for (const tab of MODULE_REGISTRY) {
    const existing = rawModules?.[tab.id] || {};
    const micro = {};
    for (const m of tab.microModules || []) {
      micro[m.id] = existing.micro?.[m.id] !== false;
    }
    normalized[tab.id] = {
      mounted: tab.locked ? true : (existing.mounted === undefined ? tab.defaultMounted : existing.mounted !== false),
      micro
    };
  }
  return normalized;
}

export function applyPresetToModules(rawModules, presetId) {
  const preset = MODULE_PRESETS.find((p) => p.id === presetId);
  const next = normalizeModulesConfig(rawModules);
  if (!preset) return next;
  for (const [tabId, isMounted] of Object.entries(preset.mounted)) {
    if (next[tabId]) {
      next[tabId].mounted = Boolean(isMounted);
    }
  }
  return next;
}

export function detectActivePresetId(rawModules) {
  const norm = normalizeModulesConfig(rawModules);
  for (const preset of MODULE_PRESETS) {
    const match = Object.entries(preset.mounted).every(
      ([tabId, val]) => Boolean(norm[tabId]?.mounted) === Boolean(val)
    );
    if (match) return preset.id;
  }
  return 'custom';
}

export function getMountedTabs(settings, readOnly = false) {
  const norm = normalizeModulesConfig(settings?.modules);
  return MODULE_REGISTRY.filter((tab) => {
    if (readOnly && tab.familyOnly) return false;
    return norm[tab.id]?.mounted !== false;
  });
}

export function isMicroVisible(settings, tabId, microId) {
  return settings?.modules?.[tabId]?.micro?.[microId] !== false;
}
