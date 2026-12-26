export const MODULE_REGISTRY = [
  {
    id: 'daily',
    label: '行程總覽',
    icon: 'calendar',
    defaultMounted: true,
    locked: true,
    microModules: [
      { id: 'reminders', label: '近期提醒' },
      { id: 'weather', label: '天氣方塊' },
      { id: 'keywords', label: '地區 / 分類篩選' },
      { id: 'timeline', label: '交錯行程卡片' },
      { id: 'passes', label: '票證與大字卡' },
      { id: 'routeMap', label: '路線地圖' }
    ]
  },
  {
    id: 'explore',
    label: '探索與地圖',
    icon: 'compass',
    defaultMounted: true,
    microModules: [
      { id: 'keywords', label: '搜尋與標籤' },
      { id: 'leafletMap', label: '互動地圖' },
      { id: 'folders', label: '分類資料夾' }
    ]
  },
  {
    id: 'coupons',
    label: '折價券',
    icon: 'ticket',
    defaultMounted: false,
    familyOnly: true,
    microModules: [
      { id: 'autoRegion', label: '地區與日期自動篩選' },
      { id: 'couponList', label: '折價券清單與條碼放大' }
    ]
  },
  {
    id: 'toolkit',
    label: '工具箱',
    icon: 'toolbox',
    defaultMounted: false,
    microModules: [
      { id: 'packing', label: '🧳 行前與行李（含憑證）' },
      { id: 'finance', label: '💴 旅費與分攤' },
      { id: 'shopping', label: '🛍️ 採購 / 代購清單' },
      { id: 'cards', label: '🪪 旅途大字卡與緊急備忘' }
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

export function getMountedTabs(settings) {
  const norm = normalizeModulesConfig(settings?.modules);
  return MODULE_REGISTRY.filter((tab) => norm[tab.id]?.mounted !== false);
}

export function isMicroVisible(settings, tabId, microId) {
  return settings?.modules?.[tabId]?.micro?.[microId] !== false;
}
