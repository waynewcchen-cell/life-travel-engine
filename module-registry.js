export const MODULE_REGISTRY = [
  {
    id: 'daily',
    label: '日常 30 天',
    icon: 'calendar',
    defaultMounted: true,
    microModules: [
      { id: 'reminders', label: '近期提醒' },
      { id: 'weather', label: '天氣方塊' },
      { id: 'keywords', label: '地區 / 分類篩選' },
      { id: 'timeline', label: '交錯行程卡片' },
      { id: 'routeMap', label: '路線地圖' }
    ]
  },
  {
    id: 'trip',
    label: '假期卡包 L3',
    icon: 'ticket',
    defaultMounted: true,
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
    id: 'system',
    label: '系統診斷',
    icon: 'diag',
    defaultMounted: false,
    microModules: [
      { id: 'syncStatus', label: 'NAS 探測與 latest.json' }
    ]
  }
];

export function getMountedTabs(settings) {
  return MODULE_REGISTRY.filter((tab) => settings.modules?.[tab.id]?.mounted !== false);
}

export function isMicroVisible(settings, tabId, microId) {
  return settings.modules?.[tabId]?.micro?.[microId] !== false;
}
