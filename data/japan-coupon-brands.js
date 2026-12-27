/**
 * data/japan-coupon-brands.js
 * 1:1 移植自原版日本優惠券夾（japan-coupons）：
 * - BRAND_LOGO：43 個官方高清品牌 Logo（對應 https://waynewcchen-cell.github.io/japan-coupons/img/logos/<file>）
 * - BRAND_SIGN：46 個日系專屬招牌／暖簾配色橫幅
 */

export const COUPON_LOGO_BASE = 'https://waynewcchen-cell.github.io/japan-coupons/img/logos/';

export const BRAND_LOGO = {
  tokyu_dept:         ['tokyu_dept.png',         '東急百貨店',   'TOKYU DEPT.',      '#ffffff', '#182232'],
  matsuya_ginza:      ['matsuya_ginza.png',      '松屋銀座',     'MATSUYA GINZA',    '#ffffff', '#18181b'],
  takashimaya:        ['takashimaya.png',        '高島屋',       'TAKASHIMAYA',      '#ffffff', '#9e1124'],
  jr_nagoya_takashimaya: ['takashimaya.png',     'JR 名古屋高島屋', 'TAKASHIMAYA',   '#ffffff', '#9e1124'],
  oioi_0101:          ['oioi_0101.png',          '丸井百貨',     '0101 OIOI',        '#50645a', '#ffffff'],
  parco_jp:           ['parco_jp.png',           'PARCO',       'パルコ',            '#ffffff', '#151922'],
  mitsui:             ['mitsui.png',             '三井 Outlet',  'LaLaport',         '#ffffff', '#113a6e'],
  hankyu:             ['hankyu.png',             '阪急・阪神',   'HANKYU HANSHIN',   'linear-gradient(135deg,#7864aa,#5d4b8c)', '#ffffff'],
  nambaparks:         ['nambaparks.png',         '難波 PARKS',   'NAMBA CITY',       '#00a0ea', '#ffffff'],
  premium_outlets:    ['premium_outlets.png',    'PREMIUM',     'OUTLETS JAPAN',    '#ffffff', '#1c2838'],
  aeon:               ['aeon_mall.png',          '永旺 AEON',    'AEON RETAIL',      '#b40081', '#ffffff'],
  aeon_mall:          ['aeon_mall.png',          'AEON MALL',   '永旺夢樂城',        '#b40081', '#ffffff'],
  donki:              ['donki.png',              '唐吉訶德',     'DON QUIJOTE',      '#fde001', '#0e225c'],
  wamazing:           ['wamazing.png',           '完美行免稅',   'WAmazing',         'linear-gradient(135deg,#e31b6d,#b01053)', '#ffffff'],
  fasola:             ['fasola.png',             'Fa-So-La',    'NARITA DUTY FREE', '#ffffff', '#b81d38'],
  'tiat-haneda':      ['tiat-haneda.png',        '羽田免稅店',   'TIAT DUTY FREE',   '#ffffff', '#0c1a36'],
  kix_df:             ['kix_df.png',             'KIX 免稅店',   'KANSAI AIRPORT',   'linear-gradient(135deg,#0c4a7a,#082f52)', '#ffffff'],
  joshin:             ['joshin.png',             '上新電機',     'Joshin',           '#ff0000', '#ffffff'],
  daikoku:            ['daikoku.png',            '大國藥妝',     'DAIKOKU DRUG',     '#000099', '#ffffff'],
  fukutaro:           ['fukutaro.png',           '福太郎藥妝',   'FUKUTARO',         '#ffffff', '#0e3a78'],
  tomods:             ['tomods.png',             "Tomod's",     'トモズ藥妝',        '#1e445b', '#ffffff'],
  papasu:             ['papasu.png',             'Drug PAPASU', 'マツキヨ系藥妝',    '#ffffff', '#1c2430'],
  ozio_sundrug:       ['ozio_sundrug.png',       'OZIO 蜂王乳',  'SUNDRUG 限定',      '#e85a7b', '#ffffff'],
  abcmart_jp:         ['abcmart_jp.png',         'ABC-MART',    'GRAND STAGE',      '#f5d128', '#b50c12'],
  ysroad:             ['ysroad.png',             "Y's Road",    '單車專門店',        '#003d94', '#ffffff'],
  sanrio:             ['sanrio.png',             '三麗鷗',       'SANRIO SHOP',      '#ffffff', '#be123c'],
  tokyo_tower:        ['tokyo_tower.png',        '東京鐵塔',     'TOKYO TOWER',      '#ffffff', '#b91c1c'],
  sapporo_select:     ['sapporo_select.png',     '札幌電視塔',   'SAPPORO SELECT',   '#ffffff', '#0f5132'],
  seijo_laqua:        ['seijo_laqua.png',        '成城石井',     'SUPERMARKET',      '#ae1654', '#ffffff'],
  seiyu_sunshine:     ['seiyu_sunshine.png',     '西友超市',     'SEIYU SUNSHINE',   '#de0023', '#ffffff'],
  spa_laqua:          ['spa_laqua.png',          'Spa LaQua',   'TOKYO DOME CITY',  '#ffffff', '#143054'],
  rokkasen:           ['rokkasen.png',           '燒肉亭 六歌仙', 'ROKKASEN',         '#ffffff', '#8b1a1a'],
  yabaton_ginza:      ['yabaton_ginza.png',      '矢場とん',     '名古屋味噌豬排',    '#cf0b19', '#fff7d6'],
  ginza_shabutsu:     ['ginza_shabutsu.png',     '銀座 しゃぶ通', 'GINZA SHABU-TSU',  '#ccd6dd', '#132030'],
  madarao_wamazing:   ['madarao_wamazing.png',   '斑尾高原',     'MADARAO SKI',      '#ffffff', '#0d4478'],
  tangram_wamazing:   ['tangram_wamazing.png',   'Tangram 斑尾', 'TOKYU RESORT',     'linear-gradient(135deg,#1b3b7a,#0f2450)', '#ffffff'],
  keisei_skyliner:    ['keisei_skyliner.png',    'Skyliner',    '京成電鐵特快',      '#ffffff', '#122d6e'],
  'kkday-linshibi':   ['kkday-linshibi.png',     'KKday',       '林氏璧讀者碼',      'linear-gradient(135deg,#26b9c8,#158fa0)', '#ffffff'],
  bounce:             ['bounce.png',             'Bounce',      '行李寄放',          'linear-gradient(135deg,#3b4ce2,#2633b8)', '#ffffff'],
  miyoko:             ['miyoko.png',             '美黛子包車',   'MIYOKO JAPAN',     '#ffffff', '#881337'],
  bankenya:           ['bankenya.png',           '萬軒屋',       'BANKENYA',         '#3b3b3b', '#f4f4f5'],
  taxfree_2026_guide: ['taxfree_2026_guide.png', '2026 退稅新制', 'Visit Japan Web', '#ffffff', '#103b82']
};

export const BRAND_SIGN = {
  'cpn-ctbc-jp':            ['中國信託 CTBC', '旅日信用卡回饋', 'linear-gradient(145deg,#0f766e,#064e3b)', '#fde68a'],
  mistore:                  ['三越伊勢丹', 'MITSUKOSHI ISETAN', 'linear-gradient(145deg,#8f1d2c,#5a0f1a)', '#fce7c8'],
  laox:                     ['LAOX', '樂購仕免稅店', 'linear-gradient(145deg,#c9182b,#8a0f1d)', '#ffffff'],
  jins:                     ['JINS', 'EYEWEAR JAPAN', 'linear-gradient(145deg,#18181b,#2e2e36)', '#ffffff'],
  golf5:                    ['GOLF5', 'ALPEN GROUP', 'linear-gradient(145deg,#14532d,#1e7a44)', '#fde047'],
  mega_sports:              ['MEGA SPORTS', 'AEON MALL', 'linear-gradient(145deg,#1e3a8a,#2563eb)', '#ffffff'],
  'nippon-rentacar':        ['NIPPON', 'RENT-A-CAR', 'linear-gradient(145deg,#dc2626,#991b1b)', '#ffffff'],
  jr_rentacar:              ['JR 租車', 'JR RENT-A-CAR', 'linear-gradient(145deg,#15803d,#166534)', '#ffffff'],
  jdf_ginza:                ['JDF GINZA', 'JAPAN DUTY FREE', 'linear-gradient(145deg,#1e293b,#334155)', '#fde68a'],
  fuk_df:                   ['FUK 免稅', 'FUKUOKA AIRPORT', 'linear-gradient(145deg,#0369a1,#0c4a6e)', '#ffffff'],
  soradonki_cts:            ['SORADONKI', '新千歲機場店', 'linear-gradient(145deg,#facc15,#eab308)', '#142a66'],
  okinawa_dfs:              ['DFS', 'OKINAWA GALLERIA', 'linear-gradient(145deg,#991b1b,#450a0a)', '#fde68a'],
  karuizawa_psp:            ['輕井澤王子', 'PRINCE SHOPPING PLAZA', 'linear-gradient(145deg,#1e4d3b,#143528)', '#f3e8c8'],
  card_perks_2027:          ['CUBE・台新', '台灣旅日信用卡總表', 'linear-gradient(145deg,#0f3d7a,#1e5aa8)', '#fde68a'],
  card_perks_sg_amex:       ['YouTrip・AE', '新加坡刷卡總表', 'linear-gradient(145deg,#4c1d95,#0d9488)', '#ffffff'],
  'handmade-ikebukuro':     ['HANDMADE', 'GARDENS 池袋', 'linear-gradient(145deg,#be4b5c,#9d3646)', '#fff5f7'],
  maruya_ginza:             ['丸屋本店', 'MARUYA 銀座鰻魚飯', 'linear-gradient(145deg,#451a03,#78350f)', '#fde68a'],
  matsunami_asakusa:        ['松浪', '人形町 70 年大阪燒', 'linear-gradient(145deg,#1e3a5f,#10233d)', '#f8fafc'],
  tamatebako_shibuya:       ['玉手箱', '澀谷海鮮濱燒 BBQ', 'linear-gradient(145deg,#9a3412,#7c2d12)', '#fef3c7'],
  sunanoya_shinosaka:       ['Sunanoya', '新大阪壽司居酒屋', 'linear-gradient(145deg,#1e293b,#0f172a)', '#f8fafc'],
  gyubei_souan:             ['牛兵衛 草庵', 'GYUBEI SOUAN', 'linear-gradient(145deg,#7f1d1d,#450a0a)', '#fde68a'],
  fujiyama_tokyo:           ['FUJIYAMA', 'TOKYO 新宿壽司螃蟹', 'linear-gradient(145deg,#1d4ed8,#1e3a8a)', '#ffffff'],
  uesugi_ginza:             ['米澤牛 上杉', 'GINZA HONTEN', 'linear-gradient(145deg,#292524,#1c1917)', '#f5c56b'],
  ginza_shikai:             ['銀座四海', '帝王蟹＆和牛 BUFFET', 'linear-gradient(145deg,#0f4c81,#0a3154)', '#e0f2fe'],
  asakusa_kotaro:           ['淺草 孝太郎', '和牛壽喜燒', 'linear-gradient(145deg,#7c2d12,#431407)', '#ffedd5'],
  isshin_tansuke_meguro:    ['一心たん助', '目黑牛舌吃到飽', 'linear-gradient(145deg,#991b1b,#7f1d1d)', '#fef08a'],
  yakiniku_oboro_kichijoji: ['燒肉 朧', 'OBORO 吉祥寺', 'linear-gradient(145deg,#312e81,#1e1b4b)', '#e0e7ff'],
  sumibi_takumi:            ['炭火 たくみ', '東京石垣牛燒肉', 'linear-gradient(145deg,#571c1c,#2c0d0d)', '#fcd34d'],
  hanasato_roppongi:        ['花鄉 六本木', '日本料理・鐵板燒', 'linear-gradient(145deg,#831843,#500724)', '#fce7f3'],
  kuroshiro_takadanobaba:   ['くろしろ', '高田馬場 角煮丼屋', 'linear-gradient(145deg,#18181b,#27272a)', '#f4f4f5'],
  shinjukutei_ramen:        ['新宿亭', 'A5 和牛拉麵', 'linear-gradient(145deg,#b91c1c,#7f1d1d)', '#fef9c3'],
  ginza_happo_shinjuku:     ['銀座八芳', '新宿海鮮自助餐', 'linear-gradient(145deg,#0f766e,#115e59)', '#ccfbf1'],
  shingari_asakusa:         ['玄蕎麥', 'SHINGARI 淺草本店', 'linear-gradient(145deg,#3f3f46,#18181b)', '#f5e6c8'],
  ushihachi_ueno:           ['USHIHACHI 極', '上野和牛燒肉', 'linear-gradient(145deg,#1c1917,#44403c)', '#fbbf24'],
  kaiou_shibuya:            ['海王 KAIOU', '澀谷壽司天婦羅', 'linear-gradient(145deg,#0c4a6e,#082f49)', '#7dd3fc'],
  tk_taverna_amico:         ['AMICO', '札幌狸小路義式', 'linear-gradient(145deg,#9a3412,#7c2d12)', '#ffedd5'],
  tk_curry_shop_s:          ['CURRY エス', '札幌狸小路湯咖哩', 'linear-gradient(145deg,#b45309,#78350f)', '#fef3c7'],
  tk_yakiniku_fam:          ['焼肉 FAM', '札幌大通燒肉', 'linear-gradient(145deg,#991b1b,#450a0a)', '#fee2e2'],
  tk_dip_merry:             ['Dip & Merry', '札幌狸小路', 'linear-gradient(145deg,#be185d,#831843)', '#fce7f3'],
  tk_meer_lounge:           ['MEER LOUNGE', '札幌狸小路', 'linear-gradient(145deg,#0e7490,#155e75)', '#cffafe'],
  tk_lounge_valor:          ['Lounge Valor', '札幌狸小路', 'linear-gradient(145deg,#4c1d95,#2e1065)', '#ede9fe'],
  tk_shichifukujin:         ['七福神商店', '札幌魚串居酒屋', 'linear-gradient(145deg,#b91c1c,#7f1d1d)', '#fef3c7'],
  tk_gariya:                ['北海 がりや', '元祖北海魚串', 'linear-gradient(145deg,#1e3a8a,#172554)', '#dbeafe'],
  tk_kakikukeko:            ['牡蠣喰家来', '札幌薄野', 'linear-gradient(145deg,#115e59,#134e4a)', '#ccfbf1'],
  tk_sushitatsu:            ['鮨竜', '札幌狸小路壽司', 'linear-gradient(145deg,#1f2937,#111827)', '#fde68a'],
  tk_irorian:               ['いろりあん', '北海道海鮮居酒屋', 'linear-gradient(145deg,#7c2d12,#431407)', '#ffedd5'],
  tk_juppou:                ['十方夷第', '札幌居酒屋', 'linear-gradient(145deg,#365314,#1a2e05)', '#ecfccb']
};

export function renderOfficialBrandCover(c, escFn) {
  const lg = BRAND_LOGO[c.id];
  if (lg) {
    const [file, title, sub, bg, fg] = lg;
    return `<div style="display:flex;align-items:center;gap:12px;width:100%;height:100%;padding:10px 14px;background:${bg};color:${fg};box-sizing:border-box">
      <div style="width:108px;height:108px;flex:none;display:flex;align-items:center;justify-content:center">
        <img src="${COUPON_LOGO_BASE}${file}" alt="${escFn(c.name)} LOGO" style="max-width:100%;max-height:100%;object-fit:contain;display:block" onerror="this.style.display='none'" />
      </div>
      <div style="min-width:0;flex:1">
        <div style="font-size:17px;font-weight:900;line-height:1.25;color:${fg}">${escFn(title)}</div>
        <div style="font-size:11px;font-weight:700;opacity:0.78;letter-spacing:0.6px;margin-top:3px;color:${fg}">${escFn(sub)}</div>
      </div>
    </div>`;
  }
  const sg = BRAND_SIGN[c.id];
  if (sg) {
    const [title, sub, bg, fg] = sg;
    return `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;width:100%;height:100%;padding:12px 16px;background:${bg};color:${fg};box-sizing:border-box">
      <div style="font-size:${title.length >= 7 ? '19px' : '23px'};font-weight:900;letter-spacing:0.8px;line-height:1.2;color:${fg}">${escFn(title)}</div>
      ${sub ? `<div style="font-size:11.5px;font-weight:700;opacity:0.86;letter-spacing:1.2px;margin-top:5px;color:${fg}">${escFn(sub)}</div>` : ''}
    </div>`;
  }
  const short = String(c.name || '').replace(/[（(].*$/, '').trim().slice(0, 8);
  return `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;width:100%;height:100%;padding:12px 16px;background:linear-gradient(145deg,#1e3a5f,#0f172a);color:#ffffff;box-sizing:border-box">
    <div style="font-size:20px;font-weight:900;letter-spacing:0.5px">${escFn(short)}</div>
    <div style="font-size:11px;font-weight:700;opacity:0.8;margin-top:4px">${escFn(c.cat || 'COUPON')}</div>
  </div>`;
}
