// Auto-ported natively from japan-coupons (raw UTF-8)
const window = {};
// 優惠券資料。end = 有效期限最後一天（YYYY-MM-DD）；null 表示券面未標示期限。
// area: tokyo（東京有店）、airport（機場）、nationwide（全國連鎖）、other（東京以外）
window.TRIP = { start: "2026-12-30", end: "2027-01-08", label: "12/30–1/8 日本行", updated:"2026/12/17" };
// 有放標誌圖的券 id 清單；檔案放在 img/logo/<id>.png
window.LOGOS = [];

window.COUPONS = [
  // ===== 百貨 =====
  { id:"daimaru", cat:"百貨", name:"大丸・松坂屋", deal:"95 折（5% OFF）", end:"2027-08-31", area:"tokyo",
    stores:"大丸東京、松坂屋上野；另有心齋橋、梅田、京都、神戶、札幌、下關、松坂屋名古屋、靜岡",
    cond:"單筆含稅滿 ¥3,000；退稅含稅滿 ¥100,000 再送 ¥2,000 美食券", how:"出示券面，需護照（入境未滿 6 個月）", combo:"不可與其他優惠併用",
    img:["daimaru1.jpg","daimaru2.jpg"], link:"img/daimaru.pdf", tip:"部分專櫃不接受截圖，請點上方按鈕開啟內建 PDF 檔出示｜💳 新加坡Mastercard(需登錄mtr.mastercardservices.com)享現金回饋" },
  { id:"keio", cat:"百貨", name:"京王百貨店 新宿", deal:"5% OFF", end:"2027-03-31", area:"tokyo",
    stores:"京王百貨店新宿店", cond:"未稅滿 ¥3,000", how:"結帳出示，優待番號 76-35", combo:"", img:["keio.jpg"] },
  { id:"odakyu", cat:"百貨", name:"小田急百貨店 新宿", deal:"6% OFF", end:"2028-03-31", area:"tokyo",
    stores:"小田急百貨店新宿店", cond:"含稅 ¥1,000 以上商品", how:"結帳出示；可用現金、信用卡、銀聯、支付寶、微信", combo:"", img:["odakyu.jpg"] },
  { id:"tobu", cat:"百貨", name:"東武百貨店 池袋", deal:"5% OFF（需先換券）", end:"2027-09-30", area:"tokyo",
    stores:"東武百貨店池袋本店", cond:"單件未稅 ¥1,000 以上商品", how:"持本兌換券（8282）與護照到 2F 1 號區旅客服務台，換取 5% 優惠券", combo:"", img:["tobu.jpg"], tip:"就在池袋住處附近；館內 Montbell 專櫃可同時享 95 折＋免稅！兌換時留意付款方式限制（部分券限現金／銀聯）" },
  { id:"seibu", cat:"百貨", name:"西武・SOGO", deal:"5% OFF", end:"2027-12-31", area:"tokyo",
    stores:"西武池袋本店、福井店；SOGO 橫濱、千葉、廣島、大宮", cond:"未稅滿 ¥1,000", how:"出示 QR 與護照", combo:"", img:["seibu.jpg"], tip:"西武池袋本店就在池袋站" },
  { id:"takashimaya", cat:"百貨", name:"高島屋 Takashimaya", deal:"95 折（5% OFF）", end:null, area:"tokyo",
    stores:"新宿高島屋、日本橋高島屋、大阪難波、京都等全日本分店", cond:"單件未稅滿 ¥3,000（部分精品與食品除外）", how:"免稅櫃檯出示護照領取 Hello Kitty 外國人購物卡（免下載條碼，效期 1 個月）", combo:"不可與其他優惠併用", img:[], tip:"領卡後可重複使用" },
  { id:"mitsui", cat:"百貨", name:"三井 Outlet / LaLaport", deal:"最高 10% OFF 優惠券本 ＋ 贈品", end:null, area:"tokyo",
    stores:"三井 Mitsui Outlet Park、LaLaport（含台場 DiverCity 等）", cond:"依各設施與專櫃規定", how:"至綜合服務台出示 QR Code 兌換外國旅客優惠券本", combo:"依專櫃公告", link:"https://livejapan.com/public/operation/coupon/mitsui/zh-tw.html", img:[], tip:"💳 新加坡DBS Visa卡(至2027/7/31)滿¥5,000贈¥500購物券+最高10%折價本｜中信卡(至2027/6/30)亦贈¥500券+10%折價本｜HSBC SG Visa(至2027/11/30)贈10%折價本+休足時間｜💜 YouTrip Perks：開YouTrip App「Perks」查三井Outlet最新券(常態贈10%折價本+¥1,000購物券)，服務台出示QR+卡領取" },
  { id:"kintetsu", cat:"百貨", name:"近鐵百貨店", deal:"5% OFF", end:"2026-12-31", area:"other",
    stores:"近鐵百貨店（關西為主）", cond:"未稅滿 ¥2,000", how:"結帳出示", combo:"", img:["kintetsu.jpg"] },

  // ===== 免稅店 =====
  { id:"lotte", cat:"免稅店", name:"樂天免稅店 銀座", deal:"滿 ¥10,000 折 ¥1,000；滿 ¥20,000 折 ¥2,000", end:"2027-02-28", area:"tokyo",
    stores:"樂天免稅店銀座店", cond:"需於 60 天內從羽田或成田出境", how:"出示條碼 660000081779、護照與機票", combo:"", img:["lotte.jpg"] },
  { id:"jdf", cat:"免稅店", name:"Japan Duty Free（成田）", deal:"5% OFF", end:"2027-03-31", area:"airport",
    stores:"成田機場 Japan Duty Free 各店", cond:"", how:"出示優惠碼 a2833160a", combo:"", img:["jdf.jpg"], link:"https://duty-free-japan.jp/narita/en/content/coupon7999-20.html", tip:"💳 12/31前國泰CUBE JCB切「JCB冬日遊」機場免稅店享4%回饋", tip2027:"" },
  { id:"ana-narita", cat:"免稅店", name:"ANA DUTY FREE 成田 T1", deal:"5% OFF", end:"2027-03-31", area:"airport",
    stores:"成田機場第 1 航廈 ANA 免稅店", cond:"菸酒、化妝品等；白色戀人、獺祭等除外", how:"出示優惠碼 6600-5513", combo:"", img:["ana-narita.jpg"], tip:"💳 12/31前國泰CUBE JCB切「JCB冬日遊」機場免稅店享4%回饋", tip2027:"💳 刷台新卡＋專屬優惠券現折 5%（至 2027/3/31，可疊加玩旅刷 3.3%）" },
  { id:"ana-haneda", cat:"免稅店", name:"ANA DUTY FREE 羽田 T2/T3", deal:"5% OFF", end:"2027-03-31", area:"airport",
    stores:"羽田機場第 2、第 3 航廈 ANA 免稅店", cond:"部分品項除外；需事先線上預約", how:"出示優惠碼 6600-5513", combo:"", img:["ana-haneda.jpg"], tip:"💳 12/31前國泰CUBE JCB切「JCB冬日遊」機場免稅店享4%回饋", tip2027:"💳 刷台新卡＋專屬優惠券現折 5%（至 2027/3/31，可疊加玩旅刷 3.3%）" },
  { id:"tiat-haneda", cat:"免稅店", name:"羽田 TIAT DUTY FREE（線上預購）", deal:"免稅 ＋ 即時 5% OFF", end:null, area:"airport",
    stores:"羽田機場出境免稅店（事前線上訂購、機場取貨）", cond:"需透過指定連結完成事前預購", how:"點選連結預訂，結帳自動享 5% OFF", combo:"不可併用", link:"https://travelcontentsapp.com/coupon/haneda-airport-tiat-duty-free/", img:[], tip:"💳 12/31前國泰CUBE JCB切「JCB冬日遊」機場免稅店享4%回饋", tip2027:"" },
  { id:"aeon", cat:"免稅店", name:"永旺 AEON", deal:"免稅 10% ＋ 5% OFF", end:"2027-02-28", area:"nationwide",
    stores:"全日本 AEON 超市、AEON Style 與指定免稅商場", cond:"需符合免稅條件", how:"手機開啟電子優惠券畫面於結帳前出示", combo:"不可併用", img:[], tip:"採買超市零食、日用品很好用", link:"https://en.aeonmall.global/mall/makuharinewcity/coupons/5" },
  { id:"wamazing", cat:"免稅店", name:"完美行 WAmazing 線上免稅", deal:"免稅 ＋ 7% OFF（最高折 ¥10,000）", end:"2026-12-31", area:"airport",
    stores:"線上訂購，羽田／成田機場及指定車站自動取貨機領取", cond:"折扣前滿 ¥22,000（無名額上限）；特價品、家電與部分商品除外", how:"結帳輸入官方折扣碼 444JJA（需於取貨日前先預約）", combo:"不可併用", link:"https://tw.wamazing.com/kaimono/st/coupon-list", img:[], tip:"12/31 前下單享 7% OFF，可選 1/8 回程成田 T1 取貨免扛行李" },
  { id:"handmade-ikebukuro", cat:"美食・景點", name:"HANDMADE GARDENS 池袋", deal:"DIY 手作課程 8 折 ＋ 購物 95 折", end:null, area:"tokyo",
    stores:"東京池袋（LikeJapan 合作店）", cond:"依 LikeJapan 活動頁規定", how:"點選連結開啟 LikeJapan 頁面出示", combo:"不可併用", link:"https://app.likejapan.com/zh-hk/coupon/handmade-gardens", img:[], tip:"就在池袋住處周邊，適合親子室內行程備案" },
  { id:"donki", cat:"免稅店", name:"唐吉訶德（電子券）", deal:"免稅 + 5% OFF；未稅滿 ¥30,000 為 7%", end:null, area:"nationwide",
    stores:"唐吉訶德全國免稅店", cond:"未稅滿 ¥10,000，需免稅資格", how:"手機連網開啟電子券頁面（截圖無效），付款前出示", combo:"", link:"https://japanportal.donki-global.com/coupon/cp001_zhtw.html",
    tip:"打不出 7% 選項時，改用無痕／私密瀏覽開啟；12/31前刷台新Mastercard滿¥10,000回饋¥1,000｜💜 YouTrip Perks(至2027/10/1)：開YouTrip App「Perks」領唐吉專屬券(免稅10%+最高7%OFF)並刷YouTrip", img:[], tip2027:"打不出 7% 選項時，改用無痕／私密瀏覽開啟｜💜 YouTrip Perks(至2027/10/1)：開YouTrip App「Perks」領唐吉專屬券(免稅10%+最高7%OFF)並刷YouTrip" },

  // ===== 電器 =====
  { id:"bic", cat:"電器", name:"Bic Camera", deal:"家電 7%、藥妝日用品 5%、清酒 3%（免稅另計）", end:"2027-04-30", area:"tokyo",
    stores:"日本全國 Bic Camera（池袋本店、池袋西口店等）", cond:"折扣後免稅金額仍需滿 ¥5,000（未稅）", how:"結帳出示兩個條碼", combo:"", img:["bic.jpg"], tip:"池袋站周邊共 6 館（含東口本店、西口店、Outlet）；免退稅手續費；12/31前刷台新Mastercard滿¥30,000回饋¥2,000；國泰CUBE切趣旅行3.3%｜新加坡Mastercard(需登錄)享回饋；AE卡Explore Japan滿額可換專屬券", link:"https://www.biccamera.co.jp/taxfree/", tip2027:"池袋站周邊共 6 館（含東口本店、西口店、Outlet）；免退稅手續費；國泰CUBE切趣旅行3.3%｜新加坡Mastercard(需登錄)享回饋；AE卡Explore Japan滿額可換專屬券" },
  { id:"kojima", cat:"電器", name:"KOJIMA × Bic Camera", deal:"家電 7%、藥妝 5%、清酒 3%（免稅另計）", end:"2027-04-30", area:"nationwide",
    stores:"KOJIMA、Bic Camera 全國免稅門市", cond:"未稅滿 ¥5,000", how:"出示新版 Bic Camera / KOJIMA 通用條碼", combo:"不可併用", link:"https://livejapan.com/public/operation/coupon/biccamera/en.html", img:["kojima.jpg"], tip:"已更新為 2027/04/30 新版（與 Bic Camera 通用）" },
  { id:"yamada", cat:"電器", name:"山田電機 YAMADA", deal:"7% OFF（免稅另計）", end:"2027-03-31", area:"tokyo",
    stores:"山田電機指定免稅店（LABI 池袋等）", cond:"折扣後未稅滿 ¥5,000；Apple、遊戲主機、部分 Dyson 與 Panasonic 等除外", how:"結帳出示條碼", combo:"不可併用", img:["yamada.jpg"] },
  { id:"kitamura", cat:"電器", name:"北村相機", deal:"紅標商品 5% OFF", end:"2027-12-31", area:"tokyo",
    stores:"新宿北村寫真機店、北村相機難波 CITY 店", cond:"限貼紅色標籤商品、限免稅", how:"結帳前出示條碼", combo:"不可併用", img:["kitamura.jpg"] },
  { id:"edion", cat:"電器", name:"EDION 愛電王", deal:"家電／相機／手錶 7% OFF；藥妝／食品 5% OFF", end:"2027-12-31", area:"tokyo",
    stores:"全日本 132 間愛電王免稅門市（含東京秋葉原、大阪難波、京都、福岡等）", cond:"未稅滿 ¥5,000（免稅另計）", how:"結帳前出示 LIVE JAPAN 優惠券與護照", combo:"不可併用", link:"https://www.edion.co.jp/zh-CHT/store", img:["edion.jpg"], tip:"採 Global Blue 退稅，每筆收定額 ¥210 手續費；12/31前國泰CUBE JCB切冬日遊+App領券最高10.2%(上限400點)", tip2027:"採 Global Blue 退稅，每筆收定額 ¥210 手續費；國泰CUBE切趣旅行3.3%" },
  { id:"joshin", cat:"電器", name:"Joshin 上新電機", deal:"免稅 10% ＋ 8% OFF", end:"2027-12-31", area:"other",
    stores:"Joshin 指定免稅門市（大阪日本橋、SUPER KIDS LAND 本店、京都九條烏丸、三宮等）", cond:"折扣後未稅滿 ¥5,000（Apple、遊戲主機、DJI 等除外）", how:"結帳前點上方按鈕開啟 LIVE JAPAN 官方繁中電子券與護照出示", combo:"不可併用", link:"https://livejapan.com/public/operation/coupon/joshin/zh-tw.html", img:[], tip:"已更新為 LIVE JAPAN 2027/12/31 新版電子券（移除過期舊圖）；另刷海外 JCB 卡至 2027/3/31 亦有 5% OFF 活動" },

  // ===== 藥妝 =====
  { id:"fukutaro", cat:"藥妝", name:"福太郎藥妝 Fukutaro", deal:"免稅 10% ＋ 最高 8% OFF", end:"2027-04-30", area:"tokyo",
    stores:"東京、千葉地區指定免稅門市", cond:"限免稅結帳，達指定消費門檻", how:"結帳前出示優惠券畫面（結帳後不能補折）", combo:"不可併用", link:"https://matcha-jp.com/tw/coupon/143", img:[] },
  { id:"daikoku", cat:"藥妝", name:"大國藥妝 Daikoku Drug", deal:"3% / 5% / 8%（滿 1 / 3 / 5 萬，免稅另計）", end:null, area:"nationwide",
    stores:"全日本大國藥妝免稅店（東京池袋、新宿皆有分店）", cond:"限免稅結帳", how:"手機開啟樂吃購優惠券畫面出示給店員", combo:"不可併用", link:"https://www.letsgojp.com/coupon/336446/", img:[], tip:"另有官方全球旗艦店網購碼 04b2026（滿 ¥10,000 折 ¥1,200，至 2027/3/31）" },
  { id:"matsukiyo", cat:"藥妝", name:"松本清 matsukiyo", deal:"3% / 5% / 7%（滿 1 / 3 / 5 萬）", end:"2027-03-31", area:"nationwide",
    stores:"全國松本清（Outlet 等部分店除外）", cond:"店內商品滿 ¥10,000 起；高級化妝品、菸、雜誌、尿布等除外", how:"結帳前出示對應金額的 QR", combo:"不可併用", img:["drug1.jpg"], tip:"12/31前刷台新Mastercard滿¥20,000回饋¥2,000", tip2027:"台新Richart切玩旅刷3.3%／國泰CUBE切趣旅行3.3%" },
  { id:"sundrug", cat:"藥妝", name:"尚都樂客 Sundrug", deal:"3% / 5% / 7%（未稅滿 1 / 3 / 5 萬）", end:"2027-12-31", area:"nationwide",
    stores:"全國 Sundrug 免稅店", cond:"限免稅結帳；醫藥品、化妝品部分除外", how:"結帳前出示對應條碼", combo:"不可併用", img:["drug2.jpg"] },
  { id:"satudora", cat:"藥妝", name:"札幌藥妝 Satudora", deal:"5% OFF；未稅滿 ¥38,888 為 7%", end:null, area:"nationwide",
    stores:"札幌藥妝免稅店（北海道為主，東京也有分店）", cond:"", how:"結帳前出示護照與券", combo:"不可併用", img:["drug3.jpg"], link:"https://r.qrqrq.com/p6HcIp5H" },
  { id:"kokumin", cat:"藥妝", name:"國民藥妝 KOKUMIN", deal:"3% / 5% / 8%（滿 ¥5,500 / 1 萬 / 3 萬）", end:"2027-06-30", area:"nationwide",
    stores:"國民藥妝免稅店（Welcia 不適用）", cond:"未稅計；部分品牌化妝品、禮券除外", how:"出示對應條碼", combo:"不可併用", img:["drug4.jpg"] },
  { id:"tsuruha", cat:"藥妝", name:"鶴羽藥妝 Tsuruha", deal:"3% / 5% / 7%（含稅滿 1 / 3 / 5 萬）", end:null, area:"nationwide",
    stores:"全國鶴羽藥妝", cond:"", how:"結帳前出示對應 QR", combo:"不可併用", img:["drug5.jpg"], link:"https://www.taxfreeshops.jp/zhtw/tieup/9" },
  { id:"cosmos", cat:"藥妝", name:"科摩思 COSMOS", deal:"5% / 7% / 9%（滿 1 / 3 / 5 萬）", end:null, area:"tokyo",
    stores:"東京：歌舞伎町一丁目店、廣尾站店；大阪道頓堀、心齋橋南；福岡天神大丸前", cond:"限免稅；菸酒、儲值卡除外；一天限用一次", how:"結帳前出示條碼", combo:"不可併用", img:["drug6.jpg"] },
  { id:"welcia", cat:"藥妝", name:"Welcia 藥局", deal:"3% / 5% / 8%（未稅滿 1 / 3 / 5 萬）", end:"2027-03-31", area:"nationwide",
    stores:"Welcia、HAC、HAC XPRESS、金光藥品、とをしや 免稅店", cond:"限短期滯在外國遊客免稅結帳；處方藥、部分專櫃化妝品除外", how:"結帳出示對應條碼", combo:"不可併用", img:["drug7.jpg"], link:"https://store.welcia.co.jp/welcia/spot/list?category=01.02.06&c_d00087=1&lang=zh-cn&page=2" },
  { id:"cocokara", cat:"藥妝", name:"Cocokara Fine", deal:"3% / 5% / 7%（滿 1 / 3 / 5 萬）", end:"2027-03-31", area:"nationwide",
    stores:"Cocokara Fine 免稅店（部分店除外）", cond:"高級化妝品、菸酒、尿布等除外", how:"結帳前出示本頁面", combo:"不可併用", img:["drug8.jpg"], tip:"券面寫截圖、列印無效，請直接開這個頁面出示｜💳 新加坡Mastercard(需登錄mtr.mastercardservices.com)滿¥20,000享現金回饋" },
  { id:"sugi", cat:"藥妝", name:"杉藥局 SUGI", deal:"4% / 6% / 8%（滿 1 / 3 / 5 萬）", end:"2027-02-28", area:"nationwide",
    stores:"全國杉藥局", cond:"限免稅結帳；處方藥、化妝品、食品、POSA 卡除外", how:"結帳前出示對應條碼", combo:"不可併用", img:["drug9.jpg"] },
  { id:"akakabe", cat:"藥妝", name:"赤壁藥妝 Akakabe", deal:"3% / 5% / 8%（滿 1 / 3 / 5 萬）", end:null, area:"other",
    stores:"大阪：難波心齋橋、道頓堀、日本橋站前、新世界等", cond:"限免稅", how:"付款前出示", combo:"", img:["drug10.jpg"] },
  { id:"drug11", cat:"藥妝", name:"Drug Eleven", deal:"3% / 5% / 7%（含稅滿 1 / 3 / 5 萬）", end:"2027-02-28", area:"other",
    stores:"沖繩石垣 4 家、國際通店、福岡縣免稅店", cond:"限免稅", how:"出示護照與 QR", combo:"不可併用", img:["drug11.jpg"] },
  { id:"ohga", cat:"藥妝", name:"大賀藥局", deal:"每滿 ¥10,000（未稅）折 ¥500", end:"2028-12-31", area:"other",
    stores:"大賀藥局（福岡為主，沖繩除外）", cond:"限到店", how:"出示條碼", combo:"不可與積分卡等併用", img:["drug12.jpg"] },
  { id:"cosmed", cat:"藥妝", name:"Cosmetics and Medical", deal:"3% OFF；滿 5 萬 5% OFF（免稅另計）", end:null, area:"nationwide",
    stores:"Cosmetics and Medical 各店", cond:"滿 ¥10,000；SK-II、Albion、Elegance、Ignis 與食品除外", how:"付款時出示條碼", combo:"不可併用", img:["drug13.jpg"] },

  // ===== 服飾 =====
  { id:"aoyama", cat:"服飾", name:"洋服の青山", deal:"9 折（10% OFF）", end:"2027-06-30", area:"tokyo",
    stores:"免稅門市，如池袋東口總本店、上野御徒町店", cond:"未稅滿 ¥5,000（免稅條件）", how:"結帳出示", combo:"", img:["aoyama.jpg"], tip:"池袋東口有總本店", link:"https://www.y-aoyama.jp/tax/ch1/" },
  { id:"aoki", cat:"服飾", name:"AOKI 西裝", deal:"9 折（10% OFF）", end:"2027-03-31", area:"nationwide",
    stores:"AOKI 免稅門市", cond:"未稅滿 ¥5,000", how:"結帳出示", combo:"", img:["aoki.jpg"] },
  { id:"orihica", cat:"服飾", name:"ORIHICA（AOKI 旗下）", deal:"9 折（10% OFF）", end:"2027-03-31", area:"nationwide",
    stores:"ORIHICA 免稅門市", cond:"未稅滿 ¥5,000", how:"結帳出示", combo:"", img:["orihica.jpg"] },
  { id:"theory", cat:"服飾", name:"Theory", deal:"95 折 + 免稅", end:"2027-08-31", area:"tokyo",
    stores:"東京多家門市，如銀座 SIX、NEWoMan 新宿、上野", cond:"", how:"結帳出示", combo:"", img:["theory.jpg"] },
  { id:"samantha", cat:"服飾", name:"Samantha Thavasa", deal:"95 折 + 免稅", end:"2026-12-31", area:"tokyo",
    stores:"LUMINE 新宿、西銀座、台場、羽田機場等", cond:"未稅滿 ¥10,000", how:"結帳出示", combo:"", img:["samantha.jpg"] },
  { id:"tnoc", cat:"服飾", name:"TNOC（札幌狸小路）", deal:"95 折 + 免稅", end:"2027-08-04", area:"other",
    stores:"札幌狸小路店（唐吉訶德對面）", cond:"滿 ¥5,500", how:"結帳出示", combo:"", img:["tnoc.jpg"] },

  // ===== 運動・戶外 =====
  { id:"alpen", cat:"運動・戶外", name:"Alpen／Sports DEPO／Alpen Outdoors", deal:"95 折", end:"2027-12-31", area:"tokyo",
    stores:"Alpen 全國免稅店（含 Alpen TOKYO 新宿）", cond:"含稅滿 ¥5,500", how:"結帳出示", combo:"", img:["alpen.jpg"], warn:"內建圖片印有 2026/12/31 效期；2027/1/1 起請點上方 NAVITIME 連結出示新版券面", tip:"建議 12/30–12/31 住池袋時先去新宿旗艦店補貨；跨年後改點連結領新版", link:"https://japantravel.navitime.com/en/area/jp/guide/NTCalpengroup030-en/" },
  { id:"victoria", cat:"運動・戶外", name:"Victoria／L-Breath／Super Sports XEBIO", deal:"95 折", end:"2027-03-31", area:"tokyo",
    stores:"Victoria、L-Breath、Super Sports Xebio 免稅門市（含御茶水本店、新宿店）", cond:"未稅滿 ¥5,000", how:"結帳出示", combo:"", img:["victoria.jpg"], tip:"滑雪用品可以來這裡看，跨年後仍可用", link:"https://matcha-jp.com/en/coupon/67" },
  { id:"snowpeak", cat:"運動・戶外", name:"Snow Peak", deal:"滿 ¥10,000 送贈品；滿 3 萬 5%；滿 5 萬 7%", end:"2027-03-31", area:"tokyo",
    stores:"Snow Peak 表參道、LUMINE 新宿、LAND STATION 白馬等 15 店", cond:"免稅（未稅滿 ¥5,000）；特價品除外", how:"出示對應條碼與護照，限本人", combo:"不可併用", img:["snowpeak.jpg"] },
  { id:"briefing", cat:"運動・戶外", name:"BRIEFING 包袋", deal:"9 折", end:"2027-02-28", area:"tokyo",
    stores:"NEWoMan 新宿、六本木、表參道等", cond:"", how:"出示優惠碼 6600-5513", combo:"", img:["briefing.jpg"] },
  { id:"nikigolf", cat:"運動・戶外", name:"NIKI GOLF", deal:"免稅 10% + 10% OFF", end:"2027-04-30", area:"tokyo",
    stores:"上野阿美橫本店、中古中心阿美橫店、田園調布、大宮等", cond:"需符合退稅條件", how:"手機出示條碼給店員掃", combo:"不可殺價、不可併用", img:["nikigolf.jpg"] },

  // ===== 美食・景點 =====
  { id:"sanrio", cat:"美食・景點", name:"三麗鷗 Sanrio Shop", deal:"滿 ¥5,000 折 ¥500", end:null, area:"tokyo",
    stores:"Sanrio 池袋店、池袋 Sunshine City Alpa 店、新宿、上野、晴空塔、台場等", cond:"單筆未稅滿 ¥5,000；每日限用一次；特價品除外", how:"結帳前手機出示步步日本優惠券畫面", combo:"不可併用", link:"https://www.bubu-jp.com/archives/36015", img:[], tip:"池袋店與 Sunshine City 就在住處旁！" },
  { id:"takeya", cat:"美食・景點", name:"多慶屋（上野・御徒町）", deal:"最高 88 折", end:"2027-04-30", area:"tokyo",
    stores:"多慶屋御徒町本店", cond:"非日本發行 JCB 卡、未稅滿 ¥5,000 享 12%；其他付款滿 ¥5,000 享 5%、滿 ¥30,000 享 7%；最多折 ¥10,000", how:"結帳前出示", combo:"不可併用", img:["takeya.jpg"], link:"https://linshibi.com/?p=30709" },
  { id:"ichibangai", cat:"美食・景點", name:"東京車站一番街", deal:"滿 ¥5,500 折 ¥500（可併用免稅）", end:"2027-03-31", area:"tokyo",
    stores:"JR 東京車站八重洲口地下 1 樓（東京動漫人物街、東京禮物調色盤、伴手禮區）", cond:"單筆滿 ¥5,500；限外國旅客；限前 2,000 人", how:"結帳時用手機開電子券（需連網），可能要看護照", combo:"可併用免稅；不可與電子支付併用", img:["ichibangai.jpg"], link:"https://www.bubu-jp.com/archives/53257", tip:"1/3 出發或 1/8 回到東京車站時順路" },
  { id:"negishi", cat:"美食・景點", name:"根岸牛舌 Negishi", deal:"每組送迷你牛舌一盤", end:"2027-04-30", area:"tokyo",
    stores:"日本全國根岸（LINKS 梅田、新宿高島屋、Deli Kitchen 除外）", cond:"每組客人一盤", how:"手機出示券面", combo:"", img:["negishi.jpg"], link:"https://linshibi.com/?p=42950" },
  { id:"agingbeef", cat:"美食・景點", name:"Aging Beef 熟成和牛燒肉", deal:"9 折", end:"2027-05-31", area:"tokyo",
    stores:"澀谷、新宿三丁目、西日暮里本店、神田秋葉原、神樂坂飯田橋、橫濱、大宮、輕井澤", cond:"", how:"點餐時出示", combo:"不可併用", img:["agingbeef.jpg"], link:"https://linshibi.com/?p=52163" },
  { id:"sunshine", cat:"美食・景點", name:"陽光水族館／陽光 60 展望台", deal:"水族館折 ¥200（平日）；展望台折 ¥100", end:"2027-03-19", area:"tokyo",
    stores:"池袋 Sunshine City", cond:"水族館限平日、12/28–12/31 不可用；展望台 12/24–1/3 不可用；水族館 1/14 休館", how:"售票處出示", combo:"", img:["sunshine.jpg"],
    warn:"展望台 12/24–1/3 不適用；水族館限平日使用", tip:"要用的話只能排在 1/8 回東京後", link:"https://linshibi.com/?p=31658" },
  { id:"escon", cat:"美食・景點", name:"ES CON FIELD 球場漫步", deal:"同行全員免費", end:"2027-03-31", area:"other",
    stores:"北海道 ES CON FIELD", cond:"有舉辦球場漫步時", how:"報到處出示圖片", combo:"", img:["escon.jpg"] },

  // ===== 其他・線上 =====
  { id:"kkday-linshibi", cat:"其他・線上", name:"KKday（林氏璧讀者碼）", deal:"滿 NT$2,500 享 92 折（上限 $300）；滿 $13,000 折 $1,200", end:"2026-12-31", area:"nationwide",
    stores:"KKday 官網／App 線上預訂", cond:"限台灣會員；出發日可至 2027/06/30；機票與部分門票除外", how:"結帳輸入 KKLINSHIBI（92 折）或 LSB1200（滿 13,000 折 1,200）", combo:"不可併用", link:"https://linshibi.com/?p=8696", img:[] },
  { id:"nippon-rentacar", cat:"其他・線上", name:"Nippon Rent-A-Car 租車", deal:"一般 10% OFF；6 天以上 15% OFF", end:null, area:"nationwide",
    stores:"日本全國 Nippon Rent-A-Car", cond:"需透過英文官網輸入專屬優惠碼預訂", how:"一般租車碼 iUzM2RfVlJ（10%）；6 天以上長租碼 N5GAeKzEvh（15%）", combo:"不可併用", link:"https://livejapan.com/public/operation/coupon/nipponrentacar/en.html", img:[] },
  { id:"bounce", cat:"其他・線上", name:"Bounce 行李寄放", deal:"5% OFF", end:null, area:"tokyo",
    stores:"東京超過 1,400 個寄放據點（車站／商店）", cond:"線上預約寄放", how:"結帳輸入優惠碼 TOKYOCHEAPO5", combo:"", link:"https://usebounce.com/", img:[], tip:"退房後或轉乘時寄放滑雪大行李很實用" },
  { id:"miyoko", cat:"其他・線上", name:"美黛子包車", deal:"95 折", end:null, area:"nationwide",
    stores:"miyoko-jp.com", cond:"", how:"優惠碼 linshibi", combo:"", link:"https://miyoko-jp.com/", img:[] },
  { id:"bankenya", cat:"其他・線上", name:"萬軒屋 日本直送", deal:"滿 ¥10,000 95 折；滿 ¥15,000 9 折", end:null, area:"nationwide",
    stores:"bankenya.com", cond:"9 折最多折 ¥3,000", how:"優惠碼 linshibi／linshibi2025", combo:"", link:"https://www.bankenya.com/", img:[] },
  { id:"mistore", cat:"百貨", name:"三越伊勢丹 Mitsukoshi Isetan", deal:"95 折（5% OFF）＋ 免稅", end:null, area:"nationwide",
    stores:"日本全國三越・伊勢丹集團 21 家分店（新宿伊勢丹、日本橋三越、銀座三越、JR京都伊勢丹等）", cond:"單品未稅滿 ¥3,000（食品／餐廳／部分名牌除外）", how:"下載官方 MITSUKOSHI ISETAN JAPAN App 註冊並於免稅櫃檯啟用 95 折券，結帳出示 App 與護照", combo:"可併用免稅", link:"https://cp.mistore.jp/global/zh_hant/app.html", img:[], tip:"實體 Guest Card 已停發，改用官方 App 領取 95 折優惠券" },
  { id:"hankyu", cat:"百貨", name:"阪急・阪神百貨 Hankyu Hanshin", deal:"95 折（5% OFF）＋ 免稅", end:null, area:"other",
    stores:"阪急梅田總店、阪急男士館大阪／東京、阪神梅田總店、博多阪急、神戶阪急", cond:"單品含稅 ¥1,100 以上（食品／餐廳／特價品／部分名牌除外）", how:"憑護照至 B1F 海外旅客服務中心或 1F 服務中心領取 95 折優惠券，結帳前出示", combo:"可併用免稅", link:"https://website.hankyu-dept.co.jp/fl/chinese-01/honten/service/coupon.html", img:[] },
  { id:"meitetsu", cat:"百貨", name:"名鐵百貨 Meitetsu", deal:"免稅 ＋ 5% OFF", end:null, area:"other",
    stores:"名古屋車站名鐵百貨店", cond:"依券面與現場公告為準", how:"結帳前出示優惠券與護照", combo:"可併用免稅", link:"https://matcha-jp.com/en/japan-coupon", img:[] },
  { id:"nambaparks", cat:"百貨", name:"難波 CITY／PARKS／SkyO", deal:"外國旅客滿額折抵券", end:null, area:"other",
    stores:"大阪難波 CITY、難波 PARKS、難波 SkyO", cond:"依各檔期外國旅客優惠門檻為準", how:"至館內服務台出示護照或開啟優惠頁領取", combo:"", link:"https://nambaparks.com/", img:[] },
  { id:"premium_outlets", cat:"百貨", name:"Premium Outlets（御殿場／臨空城等）", deal:"外國旅客電子優惠券（E-coupon）", end:null, area:"nationwide",
    stores:"御殿場、臨空城、酒酒井、神戶三田、鳥栖、深谷花園等三菱地所・Simon 體系 Outlet", cond:"各品牌店舖折扣門檻不同", how:"掃描場內或服務中心 QR Code 領取電子優惠券，結帳前出示", combo:"各店獨立辦理免稅", link:"https://www.premiumoutlets.co.jp/en/gotemba/sp/gift/", img:[], tip:"可與三井 Outlet 互補；持有特定發卡地 JCB 卡另可留意滿額回饋活動" },
  { id:"laox", cat:"免稅店", name:"LAOX 樂購仕免稅店", deal:"免稅 10% ＋ 8% OFF", end:"2027-12-31", area:"nationwide",
    stores:"秋葉原本店、新宿東口、銀座、大阪道頓堀、心齋橋、成田／新千歲機場等分店", cond:"未稅滿 ¥5,000 以上免稅結帳（Apple、遊戲、藥品、部分名牌除外）", how:"結帳前點上方按鈕開啟 LIVE JAPAN 官方繁中電子券與護照出示", combo:"可併用免稅", link:"https://livejapan.com/public/operation/coupon/laox/zh-tw.html", img:[], tip:"已更新為 LIVE JAPAN 2027/12/31 繁中新版電子券（原圖片為 2026/10/31 舊版已移除）" },
  { id:"kix_df", cat:"免稅店", name:"KIX DUTY FREE 關西機場 T1", deal:"線上預約享 3% OFF", end:null, area:"airport",
    stores:"關西國際機場第一航廈出境免稅店", cond:"出境前透過官網線上預訂免稅品", how:"至 KIX DUTY FREE 官網預約並於出境後領取", combo:"", link:"https://www.kixdutyfree.jp/", img:[] },
  { id:"jdf_ginza", cat:"免稅店", name:"Japan Duty Free GINZA（銀座三越）", deal:"免稅 ＋ 5% OFF", end:null, area:"tokyo",
    stores:"東京銀座三越 8 樓市區機場型免稅店", cond:"市區購買、出境時於羽田／成田機場提領", how:"結帳前出示護照、機票資訊與觀光客優惠券", combo:"免關稅與消費稅", link:"https://japancoupons.com/", img:[] },
  { id:"golf5", cat:"運動・戶外", name:"GOLF5 高爾夫專門店", deal:"免稅 10% ＋ 5% OFF", end:"2027-12-31", area:"nationwide",
    stores:"日本全國 GOLF5 分店（Alpen 集團）", cond:"符合免稅門檻", how:"結帳前出示觀光客優惠券畫面與護照", combo:"可併用免稅", link:"https://japantravel.navitime.com/en/area/jp/guide/NTCalpengroup030-en/", img:[] },
  { id:"jr_rentacar", cat:"其他・線上", name:"JR Rent-A-Car（JR 租車）", deal:"10% OFF 租車優惠", end:null, area:"nationwide",
    stores:"日本全國 JR 車站旁租車據點", cond:"依 TAXFREESHOPS.JP 優惠券頁面條件為準", how:"透過優惠券頁面預約或取車時出示", combo:"", link:"https://www.taxfreeshops.jp/en/tieup/coupon", img:[] },
  { id:"fasola", cat:"免稅店", name:"Fa-So-La DUTY FREE（成田線上預購）", deal:"免稅價再享 5% OFF", end:null, area:"airport",
    stores:"成田機場 T1／T2／T3 出境區 Fa-So-La 免稅店", cond:"出境前於官網線上預訂（部分品牌除外）", how:"官網預訂並於出境審查後至指定櫃檯取貨付款", combo:"免稅價再 95 折", link:"https://www.fasola-shop.com/en/", img:[], tip:"💳 12/31前國泰CUBE JCB切「JCB冬日遊」機場免稅店享4%回饋", tip2027:"" },
  { id:"fuk_df", cat:"免稅店", name:"福岡機場免稅店 FUK Duty Free", deal:"線上預購指定商品 5% OFF", end:null, area:"airport",
    stores:"福岡機場國際線出境／入境免稅店", cond:"出境前於官網線上預訂", how:"官網預約後憑預約編號與護照領取", combo:"免稅價再 95 折", link:"https://dfree.fukuoka-airport.jp/?lang=1", img:[] },
  { id:"soradonki_cts", cat:"免稅店", name:"SORADONKI 新千歲機場店", deal:"免稅 10% ＋ 5%／7% OFF", end:null, area:"airport",
    stores:"北海道新千歲機場內唐吉訶德分店", cond:"未稅滿 ¥10,000 折 5%；滿 ¥30,000 折 7%", how:"結帳前出示唐吉訶德電子優惠券條碼與護照", combo:"可併用免稅", link:"https://livejapan.com/en/in-hokkaido/in-pref-hokkaido/in-sapporo_chitose/spot-lj0131472/", img:[] },
  { id:"okinawa_dfs", cat:"免稅店", name:"Okinawa Duty Free Galleria", deal:"線上帳號預訂享 20% OFF", end:null, area:"other",
    stores:"沖繩那霸市區 Galleria、那霸機場國內／國際線航廈", cond:"建立官網帳號並線上預訂", how:"於官網下單並依指示於門市或機場提領", combo:"", link:"https://okinawa.shopdutyfree.com/en/226/", img:[] },
  { id:"tokyu_dept", cat:"百貨", name:"東急百貨店 TOKYU", deal:"5% OFF（未稅滿 ¥3,000）", end:"2027-01-31", area:"nationwide",
    stores:"澀谷 Hikarie ShinQs、澀谷 Scramble Square（+Q Beauty／+Q Goods）、札幌店、新千歲機場店、吉祥寺店", cond:"單一櫃位未稅滿 ¥3,000", how:"結帳前出示官方 PDF 優惠券與護照", combo:"可併用免稅", link:"https://www.tokyu-dept.co.jp/global/info/2026/10/coupon.pdf", img:[] },
  { id:"aeon_mall", cat:"百貨", name:"AEON MALL 永旺夢樂城", deal:"滿 ¥5,500 折 ¥500（或贈品）", end:null, area:"nationwide",
    stores:"日本全國指定 AEON MALL（含旭川站前、LakeTown OUTLET 等）", cond:"含稅滿 ¥5,500，每人每日限兌換一次", how:"至館內服務台出示護照與本頁兌換", combo:"", link:"https://en.aeonmall.global/coupons/discount", img:[] },
  { id:"karuizawa_psp", cat:"百貨", name:"輕井澤王子購物廣場 Outlet", deal:"約 100 店適用 Coupon Book", end:null, area:"other",
    stores:"長野縣輕井澤車站旁輕井澤王子購物廣場", cond:"外國旅客限定", how:"抵達後至 Information Center 出示護照領取優惠券手冊", combo:"", link:"https://www.karuizawa-psp.jp/en", img:[] },
  { id:"mega_sports", cat:"運動・戶外", name:"MEGA SPORTS（AEON MALL 館內）", deal:"免稅 ＋ 5% OFF", end:"2027-02-28", area:"nationwide",
    stores:"AEON MALL 館內 MEGA SPORTS 運動戶外賣場", cond:"限免稅購物旅客，效期內可重複使用", how:"結帳前出示官方條碼頁與護照", combo:"可併用免稅", link:"https://en.aeonmall.global/mall/kyotokatsuragawa/coupons/270", img:[] },
  { id:"tomods", cat:"藥妝", name:"Tomod's 藥妝店", deal:"免稅 ＋ 3%／6%／8% OFF", end:"2026-12-31", area:"tokyo",
    stores:"東京及首都圈超過 250 家免稅分店", cond:"未稅滿 ¥6,000 折 3%；滿 ¥30,000 折 6%；滿 ¥50,000 折 8%", how:"結帳前出示手機券面與護照", combo:"可併用免稅", link:"https://matcha-jp.com/en/coupon/148", img:[], tip:"MATCHA 目前顯示至 2026/12/31；2027/1/1 後請點上方連結確認是否已自動展延" },
  { id:"papasu", cat:"藥妝", name:"Drug PAPASU 藥妝店", deal:"免稅 ＋ 最高 7% OFF", end:null, area:"tokyo",
    stores:"東京市區（上野、淺草、新宿、銀座等）どらっぐぱぱす分店", cond:"未稅滿 ¥50,000 享 7% OFF（依分級門檻）", how:"結帳前出示優惠券與護照", combo:"可併用免稅", link:"https://www.visa.com.sg/en_sg/visa-commercial-offers/drug-papasu/157798", img:[] },
  { id:"tokyo_tower", cat:"美食・景點", name:"東京鐵塔 TOKYO TOWER", deal:"海外 JCB 卡折扣／TOP DECK 網購省 ¥200", end:null, area:"tokyo",
    stores:"東京鐵塔 Foot Town 售票處與官方商店", cond:"出示日本境外發行 JCB 卡；TOP DECK 須線上預訂", how:"現場出示 JCB 卡或直接於官網線上購票", combo:"", link:"https://en.tokyotower.co.jp/fee/", img:[] },
  { id:"sapporo_select", cat:"美食・景點", name:"札幌電視塔／Sapporo Select 套票", deal:"景點套票最高省 ¥1,300（生日前後 3 天免費）", end:null, area:"other",
    stores:"札幌電視塔、藻岩山纜車、大倉山展望台纜車、羊之丘展望台等", cond:"A 方案 ¥3,000（原價 ¥4,300）；B 方案 ¥2,100（原價 ¥3,200）", how:"依官網說明於指定窗口購買套票", combo:"", link:"https://www.tv-tower.co.jp/en/price/", img:[] },
  { id:"rokkasen", cat:"美食・景點", name:"燒肉亭 六歌仙（新宿西口 2 號店）", deal:"結帳享 95 折（5% OFF）", end:"2027-08-30", area:"tokyo",
    stores:"新宿西口 2 號店（小瀧橋通店）", cond:"限小瀧橋通店使用，無人數限制", how:"結帳時出示手機優惠券畫面即可（不可併用其他優惠）", combo:"", link:"https://tokyo.letsgojp.com/coupon/310393/", img:[] },
  { id:"seijo_laqua", cat:"美食・景點", name:"成城石井 東京巨蛋 LaQua 店", deal:"現場免稅（Tax-Free 對應店）", end:null, area:"tokyo",
    stores:"東京巨蛋城 LaQua 1F（少數支援免稅之成城石井分店）", cond:"達免稅門檻出示護照辦理，LaQua 各店退稅分開計算", how:"結帳時出示護照辦理免稅（另有官方 App 不定期 5% OFF 券）", combo:"", link:"https://www.tokyo-dome.co.jp/en/travel/tax-free", img:[] },
  { id:"spa_laqua", cat:"美食・景點", name:"東京巨蛋天然溫泉 Spa LaQua", deal:"東京巨蛋城 App 入館費現折 ¥600", end:null, area:"tokyo",
    stores:"東京巨蛋城 LaQua 5F–9F", cond:"下載東京巨蛋城官方 App 並註冊會員（不限次數）", how:"入館結帳時出示 App 會員優惠券", combo:"", link:"https://www.tokyo-dome.co.jp/zh-CHT/spa/notice/appspatokuten20260207", img:[] },
  { id:"ozio_sundrug", cat:"藥妝", name:"OZIO 蜂王乳凝露（Sundrug 限定）", deal:"10% OFF（可併用 Sundrug 免稅券）", end:"2026-12-31", area:"nationwide", stores:"日本全國 Sundrug 尚都樂客免稅門市", cond:"指定蜂王乳凝露／EX／A 醇緊緻精華／QQ 潤白凝露系列", how:"免稅結帳時出示條碼，可與 Sundrug 免稅優惠券併用", combo:"可併用免稅＋Sundrug 券", img:[] },
  { id:"ysroad", cat:"運動・戶外", name:"Y's Road 日本連鎖腳踏車店", deal:"免稅 10% ＋ 5% OFF", end:"2027-07-31", area:"nationwide", stores:"新宿本館／車衣館／越野館、新橋、池袋、橫濱、名古屋等分店", cond:"限免稅購物旅客", how:"結帳前出示條碼與護照", combo:"可併用免稅", img:[] },
  { id:"madarao_wamazing", cat:"美食・景點", name:"斑尾高原滑雪場・完美行纜車票", deal:"早鳥雪票 NT$1,476 起（手機取票）", end:"2027-03-28", area:"other", stores:"長野縣斑尾高原滑雪場（2026–27 全山 1 日券原價 ¥9,000）", cond:"限線上預購，依完美行商品頁規範為準", how:"線上預訂後當日出示手機兌換券取票，免排隊購票", combo:"", link:"https://tw.wamazing.com/snow/resorts/madarao/items", img:[], tip:"💳 中信LINE Pay卡訂完美行滑雪滿額最高現折¥800" },
  { id:"tangram_wamazing", cat:"美食・景點", name:"Tangram 斑尾東急滑雪場・完美行纜車票", deal:"線上優惠雪票／斑尾全山共通券（手機取票）", end:"2027-03-28", area:"other", stores:"長野信濃町・妙高樽本交界（與斑尾高原山頂互通，緊鄰 1/3–1/8 住宿 Japan Snowsports）", cond:"限線上預購，依完美行商品頁規範為準", how:"線上預訂後當日出示手機兌換券取票，免排隊購票", combo:"", link:"https://tw.wamazing.com/snow/resorts/tangram/items", img:[], tip:"可選購與斑尾高原互通的全山共通券；💳 中信LINE Pay卡訂完美行滑雪滿額最高現折¥800" },
  { id:"card_perks_2027", cat:"其他・線上", name:"台灣信用卡優惠備忘（國泰 CUBE／台新黑狗／中國信託／富邦好市多）", deal:"最高 3.3%～10.2% 回饋與滿額現折", end:"2027-12-31", area:"nationwide", stores:"日本全國實體門市、免稅店、三井 Outlet", cond:"【國泰世華 CUBE 卡】\n• 切「趣旅行」：日本實體、交通卡、指定飯店最高 3.3% 無上限\n• 12/31 前 CUBE JCB 切「JCB 冬日遊」：實體 3.5%、機場免稅 4%、EDION 領券最高 10.2%（上限 400 點）\n\n【台新黑狗／Richart 卡】\n• 切「玩旅刷」：海外消費最高 3.3%（至 2027/12/31）\n• 12/31 前 Mastercard 加碼：Bic 滿 ¥3 萬回饋 ¥2 千、松本清滿 ¥2 萬回饋 ¥2 千、唐吉滿 ¥1 萬回饋 ¥1 千\n\n【中國信託】\n• 12/31 前 uniopen 卡：海外實體最高 11%（免登錄，月上限 $500／刷約 $6,250 封頂）\n• LINE Pay 卡：海外 2.8% 無上限（週二登錄最高 5%）；完美行滑雪滿額折 ¥800\n• 無印 JCB 卡：12/31 前免手續費＋4.5%；全中信卡三井 Outlet（至 2027/6/30）贈 ¥500 券＋折價本\n\n【富邦 Costco 好市多卡】\n• 海外一般 1% 好多金（日本 Costco 賣場 2%）\n• 鈦商／世界卡先至 Mastercard 海外回饋官網登錄，刷 Bic／EDION／唐吉／松本清／Suica 加值享加碼", how:"出發與消費當日務必在 CUBE App／Richart Life App 確認已切換正確權益方案", combo:"皆可與店家免稅及優惠券疊加", img:[], cond2027:"【國泰世華 CUBE 卡（2027/1/1～6/30）】\n• ⚠️ 12月「JCB冬日遊」已結束，請務必在 CUBE App 切回「趣旅行」\n• 切「趣旅行」：日本實體、交通卡、指定飯店最高 3.3% 無上限\n• CUBE JCB 指定門市 10% 現金回饋（至 2027/3/31，累積上限 ¥20,000）\n\n【台新黑狗／Richart 卡（2027 全年）】\n• 切「玩旅刷」：海外消費、Suica/ICOCA/PASMO 最高 3.3%（至 2027/12/31）\n• 2027/1/1～3/31 赴日用台新 Pay+ 綁 Richart 卡：新戶最高 19% 優惠＋10% 回饋\n• 成田／羽田 ANA DUTY FREE SHOP（至 2027/3/31）：刷台新卡＋優惠券現折 5%\n\n【中國信託（2027）】\n• 三井 Outlet（至 2027/6/30）：贈 ¥500 購物餐飲券＋最高 10% 折價本\n• uniopen／LINE Pay 卡 2027 新一季回饋請依中信最新公告為準\n\n【富邦 Costco 好市多卡】\n• 海外一般 1% 好多金（日本 Costco 賣場 2%）；鈦商／世界卡可查 Mastercard 海外回饋官網" },
  { id:"card_perks_sg_amex", cat:"其他・線上", name:"新加坡信用卡＆YouTrip／AE 優惠（UOB／DBS／HSBC／OCBC／Citi／YouTrip／Amex）", deal:"最高 6% 現金回饋／5 mpd／三井 ¥500 券／AE 贈品", end:"2027-07-31", area:"nationwide", stores:"日本全國實體門市、大丸松坂屋、Bic Camera、Cocokara Fine、三井 Outlet", cond:"【OCBC 365（2026/11 起升級）】\n• 月滿 S$800，海外餐飲／超市／陸上交通／加油一律 6%（月上限 S$160，扣 3.25% 費淨賺 2.75%）\n\n【YouTrip & YouTrip Perks】\n• 結帳選 JPY 一律 0% 外幣費＋批發匯率，一般購物首選\n• 開 App「Perks」領唐吉訶德（至 2027/10/1 免稅＋最高 7%）、三井 Outlet（查最新效期）及 Klook／Trip.com／Agoda／Booking 導購最高 5%～12% 回饋\n\n【HSBC 新加坡】\n• Live+ 卡：海外餐飲／購物／娛樂 5%（新戶最高 8%）\n• Revolution 卡：感應／線上旅遊購物 4 mpd（月上限 S$1,000）\n• TravelOne：外幣 2.4 mpd＋4 次貴賓室\n• HSBC Visa 三井 Outlet／DiverCity（至 2027/11/30）贈 10% 折價本＋休足時間；HSBC Mastercard Bic／東急（至 2027/3/31）最高 7%／5% OFF\n\n【UOB／DBS／Maybank／Mastercard】\n• UOB One（至 2027/1/31 需登錄）：外幣餐飲購物滿 S$2,000 最高 6%（上限 S$120）\n• UOB PRVI Miles（至 12/31）：海外實體滿 S$1,500 享 5 mpd（上限 S$4,000）\n• Maybank Horizon（至 2027/1/31）：日本外幣 3.2 mpd\n• DBS Takashimaya Amex（至 12/31）：日圓滿 S$1,000 享 5%（上限 S$150）；DBS Visa 三井 Outlet（至 2027/7/31）滿 ¥5,000 贈 ¥500 券＋折價本\n• Mastercard（需登錄 mtr.mastercardservices.com）：大丸、Bic、Cocokara Fine 滿 ¥2 萬回饋\n\n【American Express（AE 卡）】\n• Explore Japan（至 2027/1/31）：東京合作店單筆滿 ¥5,000 換原創贈品＋Bic Camera 專屬券\n\n【不建議日本主刷】\n• Citi Cash Back+（1.6%）與 DBS yuu（0.5%）因收 3.25% 外幣費，建議改刷 YouTrip／OCBC 365／HSBC Live+", how:"UOB One 與 Mastercard 務必消費前先上網登錄；AE 卡先於 Amex App 啟用 Amex Offers（日本與 JCB 合作，大多數實體店皆可刷 AE）", combo:"可與店家免稅及優惠券疊加", link:"https://www.americanexpress.com/en-sg/business/merchant/explore-japan-with-amex/", img:[], cond2027:"【OCBC 365（持續有效）】\n• 月滿 S$800，海外餐飲／超市／陸上交通／加油一律 6%（月上限 S$160，扣 3.25% 費淨賺 2.75%）\n\n【YouTrip & YouTrip Perks（持續有效）】\n• 結帳選 JPY 一律 0% 外幣費＋批發匯率，一般購物首選\n• 開 App「Perks」領唐吉訶德（至 2027/10/1 免稅＋最高 7%）、三井 Outlet（查最新效期）及 Klook／Trip.com／Agoda／Booking 導購回饋\n\n【HSBC 新加坡（持續有效）】\n• Live+ 卡：海外餐飲／購物／娛樂 5%（新戶最高 8%）\n• Revolution 卡：感應／線上旅遊購物 4 mpd（月上限 S$1,000）；TravelOne：外幣 2.4 mpd\n• HSBC Visa 三井 Outlet／DiverCity（至 2027/11/30）贈 10% 折價本＋休足時間；HSBC Mastercard Bic／東急（至 2027/3/31）最高 7%／5% OFF\n\n【UOB／DBS／Maybank／AE 卡（至 2027/1/31）】\n• UOB One（至 2027/1/31 需登錄）：外幣餐飲購物滿 S$2,000 最高 6%（上限 S$120）\n• Maybank Horizon（至 2027/1/31）：日本外幣 3.2 mpd\n• DBS Visa 三井 Outlet（至 2027/7/31）：滿 ¥5,000 贈 ¥500 券＋折價本\n• AE 卡 Explore Japan（至 2027/1/31）：東京合作店單筆滿 ¥5,000 換原創贈品＋Bic 專屬券" }
  ,{ id:"matsuya_ginza", cat:"百貨", name:"松屋銀座 Matsuya Ginza", deal:"免稅 + 95 折", end:"2027-02-28", area:"tokyo", stores:"松屋銀座（東京銀座）",
    cond:"結帳出示外國護照正本即享 95 折（免稅無手續費；部分精品／食品／特價品除外）。有效至 2027/2/28。另刷 JCB 卡亦有 95 折活動至 2027/3/31。",
    tip:"外國旅客服務櫃台在 3F。", link:"https://www.matsuyaginza.com/en/ginza/international/special-offers-20261015", img:[] }
  ,{ id:"oioi_0101", cat:"百貨", name:"丸井百貨 0101（OIOI）", deal:"免稅 + 季節性 9～95 折", end:"2027-12-31", area:"tokyo", stores:"新宿、澀谷、上野、錦糸町等丸井百貨",
    cond:"多數分店可合併免稅；不定期有「マルコとマルオの7日間」或台灣信用卡（JCB／中信／台新等）合作 9～95 折。",
    tip:"館內常有動漫快閃店與日系鞋包品牌，結帳前可先問服務台當期旅客活動。", link:"https://www.0101.co.jp/", img:[] }
  ,{ id:"parco_jp", cat:"百貨", name:"PARCO パルコ", deal:"免稅 + 不定期合作 95 折", end:"2027-12-31", area:"tokyo", stores:"澀谷、池袋、上野、吉祥寺等 PARCO",
    cond:"多數櫃位支援免稅；非全年常態 95 折，出發前可確認 JCB 或旅遊平台（Klook／完美行）當季合作券。",
    tip:"澀谷 PARCO 6F 集結任天堂、寶可夢、JUMP SHOP 等動漫旗艦店。", link:"https://parco.jp/", img:[] }
  ,{ id:"abcmart_jp", cat:"服飾", name:"ABC-MART / GRAND STAGE", deal:"免稅 + 指定觀光店 95 折", end:"2027-12-31", area:"nationwide", stores:"新宿、原宿等大型觀光旗艦店",
    cond:"大型觀光旗艦店支援免稅，部分門市不定期提供外國旅客 95 折優惠券（結帳前可先出示護照詢問）。",
    tip:"買日本限定配色 Nike／New Balance／ASICS 很划算。", link:"https://www.abc-mart.net/", img:[] }
  ,{ id:"taxfree_2026_guide", cat:"其他・線上", name:"2026/11 日本退稅新制＋小店省錢速查", deal:"必看！先付含稅・機場退款", end:"2027-12-31", area:"nationwide", stores:"日本全國免稅店、成田／羽田機場、超市小店",
    cond:"【2026/11/1 起退稅新制】\n• 結帳先付含稅全額（滿未稅 5,000 日圓），掃收據 QR 到退稅平台（如 J-TaxRefund）登記退款（建議選退回原信用卡）。\n• 回程成田／羽田等機場「託運行李前」先用 Visit Japan Web（連海關專用 Wi-Fi）或 KIOSK 掃護照查驗，顯示 GREEN 再託運！\n• 已取消消耗品 50 萬上限與密封袋，但離境前仍不可拆封（零食請分開結帳）。\n\n【在地小店省錢】\n• SmartNews（切日文版）領麥當勞／松屋／吉野家券\n• 拉麵小店用台灣全支付／玉山 Wallet／街口掃 PayPay 免 1.5% 手續費\n• 百貨地下街 19:00、超市 19:30～21:00 搶半額貼紙",
    tip:"記得：先過海關退稅確認 → 再託運行李！", link:"https://vjw-lp.digital.go.jp/zh-hant/", img:[] }
  ,{ id:"seiyu_sunshine", cat:"美食・景點", name:"西友超市 Sunshine 店（池袋）", deal:"滿額現折 500 日圓", end:"2027-03-31", area:"tokyo", stores:"西友超市 Sunshine 店（東京池袋）",
    cond:"透過樂吃購東京版優惠券專區領取，結帳出示即享 500 日圓折扣（就在池袋太陽城旁，買零食、飲料、水果超方便）。",
    tip:"建議與晚上 19:30～21:00 超市熟食半額時段搭配。", link:"https://tokyo.letsgojp.com/coupon/887146/", img:[] }
  ,{ id:"maruya_ginza", cat:"美食・景點", name:"MARUYA 本店 銀座 GLASSE（名古屋鰻魚飯）", deal:"免費贈送氣泡酒（可換無酒精飲品）", end:"2027-04-17", area:"tokyo", stores:"MARUYA 本店 銀座 GLASSE（東京銀座）",
    cond:"名古屋名店鰻魚三吃（ひつまぶし）；點餐或結帳出示樂吃購優惠券畫面贈氣泡酒一杯（可改換無酒精飲料）。",
    tip:"熱門時段建議提早到場或先預約；帶小朋友也可換無酒精飲料。", link:"https://tokyo.letsgojp.com/coupon/847936/", img:[] }
  ,{ id:"matsunami_asakusa", cat:"美食・景點", name:"松浪（人形町 70 年大阪燒老店）", deal:"點午間套餐免費贈送霜淇淋 1 份", end:"2027-08-01", area:"tokyo", stores:"松浪（東京人形町，創業 1951 年）",
    cond:"人形町傳承三代大阪燒老店（招牌蛤蜊松浪燒）；點購午間套餐時出示樂吃購優惠券畫面，免費招待霜淇淋 1 份。",
    tip:"距離東京車站／日本橋搭地鐵幾分鐘即達（非淺草）。", link:"https://tokyo.letsgojp.com/coupon/888228/", img:[] }
  ,{ id:"tamatebako_shibuya", cat:"美食・景點", name:"海鮮自助餐＆濱燒 BBQ 玉手箱（澀谷）", deal:"線上預付最高現折 5,500 日圓", end:"2027-05-31", area:"tokyo", stores:"海鮮自助餐＆濱燒 BBQ 玉手箱（東京澀谷）",
    cond:"透過 Gurunavi 外語版線上預付預約（預約至 2027/3/31、入店至 2027/5/31），每月前 100 組限定享最高現折 5,500 日圓優惠券。",
    tip:"須於預約時先完成線上信用卡預付。", link:"https://www.japaholic.com/tw/article/detail/943811", img:[] }
  ,{ id:"sunanoya_shinosaka", cat:"美食・景點", name:"壽司居酒屋 Sunanoya 新大阪店", deal:"線上預付最高現折 5,500 日圓", end:"2027-05-31", area:"other", stores:"壽司居酒屋 Sunanoya（大阪新大阪）",
    cond:"透過 Gurunavi 外語版線上預付預約（預約至 2027/3/31、入店至 2027/5/31），每月前 100 組限定享最高現折 5,500 日圓優惠券。",
    tip:"須於預約時先完成線上信用卡預付。", link:"https://www.japaholic.com/tw/article/detail/943811", img:[] }
  ,{ id:"tk_taverna_amico", cat:"美食・景點", name:"taverna la amico（札幌狸小路）", deal:"全單 9 折（10% OFF）", end:"2027-12-31", area:"other", stores:"taverna la amico（札幌狸小路）",
    cond:"透過 Klook 免費領取札幌狸小路餐廳折價券，點餐／結帳出示享 9 折優惠（義式披薩、義大利麵）。",
    tip:"不可與其他優惠併用。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_curry_shop_s", cat:"美食・景點", name:"CURRY SHOP エス（札幌狸小路湯咖哩）", deal:"每組免費贈印度拉西 1 杯", end:"2027-12-31", area:"other", stores:"CURRY SHOP エス（札幌狸小路）",
    cond:"透過 Klook 免費領取札幌狸小路餐廳折價券，點餐出示每組贈印度拉西（Indian Lassi）1 杯。",
    tip:"人氣札幌湯咖哩店。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_yakiniku_fam", cat:"美食・景點", name:"焼肉ダイナーハウス FAM 札幌大通店", deal:"全單 9 折（10% OFF）", end:"2027-12-31", area:"other", stores:"焼肉ダイナーハウス FAM（札幌大通／狸小路）",
    cond:"透過 Klook 免費領取折價券，點套餐或一份餐點＋一杯飲料出示享 9 折（不可與其他優惠併用）。",
    tip:"點餐時須先向店員出示憑證。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_dip_merry", cat:"美食・景點", name:"ディップ&メリー Dip & Merry（札幌狸小路）", deal:"全單 9 折（10% OFF）", end:"2027-12-31", area:"other", stores:"Dip & Merry（札幌狸小路）",
    cond:"札幌人氣收尾聖代／咖啡餐酒館；透過 Klook 免費領取折價券出示享 9 折。",
    tip:"適合飯後吃北海道聖代。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_meer_lounge", cat:"美食・景點", name:"OUTDOOR DINING MEER LOUNGE 狸小路店", deal:"Klook 合作餐飲優惠", end:"2027-12-31", area:"other", stores:"OUTDOOR DINING MEER LOUNGE（札幌狸小路）",
    cond:"戶外風格餐酒館／義大利麵創意料理；透過 Klook 免費領取札幌狸小路餐廳折價券使用。",
    tip:"點餐前請先出示憑證確認當期內容。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_lounge_valor", cat:"美食・景點", name:"ラウンジ ヴァローレ Lounge Valor（札幌）", deal:"全單 9 折（10% OFF）", end:"2027-12-31", area:"other", stores:"Lounge Valor（札幌狸小路周邊）",
    cond:"餐酒館／聖代／西式料理；透過 Klook 免費領取折價券出示享 9 折。",
    tip:"不可與其他優惠併用。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_shichifukujin", cat:"美食・景點", name:"さかなや 七福神商店（札幌狸小路）", deal:"全單 9 折（10% OFF）", end:"2027-12-31", area:"other", stores:"さかなや 七福神商店（札幌狸小路）",
    cond:"北海道海鮮居酒屋／串燒；透過 Klook 免費領取折價券出示享 9 折。",
    tip:"點餐前請先向店員出示憑證。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_gariya", cat:"美食・景點", name:"元祖北海魚串 がりや（札幌）", deal:"每人免費贈魚串 1 支", end:"2027-12-31", area:"other", stores:"元祖北海魚串 がりや（札幌狸小路周邊）",
    cond:"海鮮居酒屋／燒鳥串燒；透過 Klook 免費領取折價券出示，每位用餐者贈魚串 1 支。",
    tip:"點餐前請先向店員出示憑證。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_kakikukeko", cat:"美食・景點", name:"牡蠣喰家来 すすきの 3.4 店（札幌薄野）", deal:"滿 ¥2,000 享 9 折", end:"2027-12-31", area:"other", stores:"牡蠣喰家来 すすきの 3.4 店（札幌薄野）",
    cond:"北海道牡蠣海鮮居酒屋／牛腸鍋；消費滿 2,000 日圓出示 Klook 免費折價券享 9 折。",
    tip:"點餐前請先向店員出示憑證。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_sushitatsu", cat:"美食・景點", name:"鮨竜 狸小路店 Sushi-Tatsu（札幌）", deal:"全單 9 折（10% OFF）", end:"2027-12-31", area:"other", stores:"鮨竜 狸小路店（札幌狸小路）",
    cond:"北海道壽司、海鮮丼專賣；透過 Klook 免費領取折價券出示享 9 折。",
    tip:"點餐前請先向店員出示憑證。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_irorian", cat:"美食・景點", name:"北海道海鮮居酒屋 いろりあん すすきの南 3 条店", deal:"Klook 合作餐飲優惠", end:"2027-12-31", area:"other", stores:"北海道海鮮居酒屋 いろりあん（札幌薄野）",
    cond:"北海道海鮮居酒屋／燒鳥；透過 Klook 免費領取札幌狸小路餐廳折價券使用。",
    tip:"點餐前請先出示憑證確認當期內容。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"tk_juppou", cat:"美食・景點", name:"十方夷第 都ビル店（札幌）", deal:"滿 ¥5,000 享 9 折", end:"2027-12-31", area:"other", stores:"十方夷第 都ビル店（札幌狸小路周邊）",
    cond:"海鮮居酒屋／相撲鍋；消費滿 5,000 日圓出示 Klook 免費折價券享 9 折。",
    tip:"點餐前請先向店員出示憑證。", link:"https://www.klook.com/en-SG/activity/24463-free-sapporo-tanukikoji-coupon-hokkaido/", img:[] }
  ,{ id:"gyubei_souan", cat:"美食・景點", name:"牛兵衛 草庵（池袋西口／東京巨蛋／秋葉原）", deal:"套餐現折 1,000 日圓", end:"2027-10-20", area:"tokyo", stores:"池袋西口店、東京巨蛋飯店店、Yodobashi Akiba 店",
    cond:"嚴選整頭山形牛燒肉與和牛壽司；出示樂吃購優惠券畫面享套餐 1,000 日圓折扣（僅限上述三間分店）。",
    tip:"就在池袋西口，住池袋超順路。", link:"https://tokyo.letsgojp.com/coupon/802486/", img:[] }
  ,{ id:"fujiyama_tokyo", cat:"美食・景點", name:"FUJIYAMA TOKYO 新宿東口店（壽司＆螃蟹吃到飽）", deal:"螃蟹吃到飽套餐 9 折", end:"2027-06-01", area:"tokyo", stores:"新宿東口店等 FUJIYAMA TOKYO 全店",
    cond:"出示樂吃購優惠券畫面，點 Plan X（壽司＆帝王蟹＆松葉蟹吃到飽）或 Plan P（壽司＆松葉蟹吃到飽）享 9 折。",
    tip:"全店鋪皆可使用，手機提示畫面即可。", link:"https://tokyo.letsgojp.com/coupon/756840/", img:[] }
  ,{ id:"uesugi_ginza", cat:"美食・景點", name:"米澤牛上杉 銀座本店", deal:"午餐 95 折／晚餐 9 折", end:"2027-08-05", area:"tokyo", stores:"米澤牛上杉 銀座本店（東京銀座）",
    cond:"日本三大和牛米澤牛燒肉、牛排、肉壽司；內用出示樂吃購優惠券畫面享午餐 95 折、晚餐 9 折（不可與其他優惠併用）。",
    tip:"熱門時段建議先預約。", link:"https://tokyo.letsgojp.com/coupon/588017/", img:[] }
  ,{ id:"ginza_shikai", cat:"美食・景點", name:"銀座四海（帝王蟹＆A5 和牛海鮮 Buffet）", deal:"週末假日午餐每人現折 1,200 日圓", end:"2027-12-31", area:"tokyo", stores:"銀座ベルビア館 9F（東京銀座）",
    cond:"帝王蟹、A5 和牛、現握壽司約 200 種料理含飲料暢飲；週末及假日 12:00～16:00 入店選 2 小時套餐，出示樂吃購優惠券享優惠價 ¥12,000（每人省 ¥1,200）。",
    tip:"2026 年 8 月新開幕大型頂級 Buffet。", link:"https://tokyo.letsgojp.com/coupon/914206/", img:[] }
  ,{ id:"asakusa_kotaro", cat:"美食・景點", name:"和牛壽喜燒 淺草 孝太郎", deal:"免費贈送甜點阿芙佳朵 1 份", end:"2027-11-24", area:"tokyo", stores:"和牛壽喜燒 淺草 孝太郎（淺草站步行 2 分）",
    cond:"淺草和牛壽喜燒專賣（吧台座一人也 OK）；出示樂吃購優惠券畫面免費贈送甜點阿芙佳朵 1 份。",
    tip:"另有沙朗×肋眼御膳與飯後抹茶體驗。", link:"https://tokyo.letsgojp.com/coupon/917008/", img:[] }
  ,{ id:"isshin_tansuke_meguro", cat:"美食・景點", name:"燒肉一心たん助 目黑店（牛舌吃到飽）", deal:"限定「極」和牛＆牛舌套餐每人折 1,000 日圓", end:"2027-05-29", area:"tokyo", stores:"燒肉一心たん助 目黑店（東京目黑）",
    cond:"出示樂吃購優惠券畫面，目黑店限定「【極-KIWAMI-】仙台黑毛和牛＆夢幻 WAGYU 牛舌」每人現折 1,000 日圓（原價未稅 ¥14,980 → ¥13,980）。",
    tip:"12 款牛舌與和牛吃到飽名店，建議先預約。", link:"https://tokyo.letsgojp.com/coupon/862959/", img:[] }
  ,{ id:"yakiniku_oboro_kichijoji", cat:"美食・景點", name:"燒肉朧 吉祥寺店（生牛舌＆和牛吃到飽）", deal:"暢飲折 ¥300／滿 ¥5,000 再折 ¥500", end:"2027-09-01", area:"tokyo", stores:"燒肉朧 吉祥寺店（東京吉祥寺）",
    cond:"未冷凍極上生牛舌與黑毛和牛吃到飽；出示樂吃購優惠券畫面享①全員暢飲方案現折 300 日圓，或②吃到飽每組滿 5,000 日圓折 500 日圓（不可併用）。",
    tip:"每組每次限用一張。", link:"https://tokyo.letsgojp.com/coupon/892389/", img:[] }
  ,{ id:"sumibi_takumi", cat:"美食・景點", name:"炭火焼肉 たくみ（東京石垣牛燒肉）", deal:"用餐結帳 9 折（10% OFF）", end:"2027-09-08", area:"tokyo", stores:"炭火焼肉 たくみ（東京都內）",
    cond:"東京都內唯一整頭購入「石垣牛」燒肉＆涮涮鍋店；結帳出示樂吃購優惠券畫面享全單 9 折。",
    tip:"手機提示優惠券畫面即可使用。", link:"https://tokyo.letsgojp.com/coupon/897731/", img:[] }
  ,{ id:"hanasato_roppongi", cat:"美食・景點", name:"花鄉 六本木店（日本料理／鐵板燒）", deal:"免費招待飲品一杯", end:"2027-09-01", area:"tokyo", stores:"花鄉 六本木店（東京六本木）",
    cond:"六本木日本料理與鐵板燒餐廳；點餐時出示樂吃購優惠券畫面免費招待飲品一杯。",
    tip:"適合逛完六本木新城或看夜景順路用餐。", link:"https://tokyo.letsgojp.com/coupon/884207/", img:[] }
  ,{ id:"kuroshiro_takadanobaba", cat:"美食・景點", name:"角煮丼屋 くろしろ 總本店（高田馬場）", deal:"結帳金額 9 折（10% OFF）", end:"2027-12-31", area:"tokyo", stores:"新宿區高田馬場 4-17-17（JR 高田馬場站步行 4 分）",
    cond:"東京豚角煮丼專門店；內用出示樂吃購優惠券畫面享結帳金額 9 折（營業時間 11:00～15:00，週三公休）。",
    tip:"僅營業午餐時段，距離池袋／新宿都很近。", link:"https://tokyo.letsgojp.com/coupon/891670/", img:[] }
  ,{ id:"shinjukutei_ramen", cat:"美食・景點", name:"HALAL WAGYU RAMEN 新宿亭（A5 和牛拉麵）", deal:"樂吃購專屬優惠券", end:"2027-12-31", area:"tokyo", stores:"新宿三丁目店、銀座店、澀谷店、上野公園店、淺草店",
    cond:"米其林星級主廚監修 A5 和牛拉麵（清真友善）；出示樂吃購優惠券頁面享專屬優惠，支援線上訂位與多國語言菜單。",
    tip:"新宿、銀座、澀谷、上野皆有分店。", link:"https://tokyo.letsgojp.com/coupon/854541/", img:[] }
  ,{ id:"yabaton_ginza", cat:"美食・景點", name:"矢場豬排（矢場とん）東京銀座店", deal:"用餐結帳 9 折（10% OFF）", end:"2027-05-20", area:"tokyo", stores:"矢場豬排 東京銀座店（東京銀座）",
    cond:"名古屋味噌豬排超人氣名店；內用出示樂吃購優惠券畫面享結帳 9 折優惠。",
    tip:"銀座逛街吃味噌豬排直接省 10%。", link:"https://tokyo.letsgojp.com/coupon/653640/", img:[] }
  ,{ id:"ginza_happo_shinjuku", cat:"美食・景點", name:"海鮮自助餐 Dining 銀座八芳 新宿店", deal:"16:00 前來店免費延長 30 分鐘", end:"2027-09-30", area:"tokyo", stores:"海鮮自助餐 Dining 銀座八芳 新宿店（東京新宿）",
    cond:"新宿人氣海鮮與螃蟹自助餐；16:00 前入店出示樂吃購優惠券畫面享利用時間免費延長 30 分鐘。",
    tip:"適合下午茶時段或提早吃晚餐慢慢享用。", link:"https://tokyo.letsgojp.com/coupon/585531/", img:[] }
  ,{ id:"shingari_asakusa", cat:"美食・景點", name:"玄蕎麥 Shingari 淺草本店", deal:"結帳金額 9 折（10% OFF）", end:"2027-06-16", area:"tokyo", stores:"玄蕎麥 Shingari 淺草本店（東京淺草）",
    cond:"淺草人氣手打蕎麥麵店；結帳出示樂吃購優惠券畫面享 9 折優惠。",
    tip:"逛雷門與淺草寺順路用餐。", link:"https://tokyo.letsgojp.com/coupon/865673/", img:[] }
,{ id:"ushihachi_ueno", cat:"美食・景點", name:"上野 和牛焼肉 USHIHACHI 極（上野站步行 1 分）", deal:"早晚鳥套餐每人折 ¥500／預約贈鹽味牛舌", end:"2027-12-31", area:"tokyo", stores:"上野 7-2-4 FUNDES 上野 10F（JR 上野站旁）",
    cond:"黑毛和牛一頭買燒肉，全席禁菸有夜景；官網／Tabelog 優惠券享①18:30 前（或晚鳥時段）套餐預約每人折 500 日圓、②預約贈鹽味牛舌 1 份、③平日 19:00 前指定飲品半價。",
    tip:"帶小孩（未滿 20 歲）完全 OK，年末年初營業時間會調整。", link:"https://ushihachi-ueno.foodre.jp/", img:[] }
  ,{ id:"kaiou_shibuya", cat:"美食・景點", name:"海王 澀谷店（Kaiou 壽司＆天婦羅居酒屋）", deal:"17:30 前飲品半價／預約套餐折 ¥1,000", end:"2027-12-31", area:"tokyo", stores:"海王 澀谷店（澀谷站步行 2 分）",
    cond:"壽司與天婦羅居酒屋，有繁中菜單與中文店員；Hot Pepper／Tabelog 優惠券享①每日 17:30 前生啤／Highball／沙瓦半價、②線上預約暢飲套餐現折 1,000 日圓（¥4,500→¥3,500）、③8 人以上預約 1 名免費。",
    tip:"有包廂、分煙，建議透過 Tabelog 或 Hot Pepper 預約套用優惠。", link:"https://tabelog.com/tokyo/A1303/A130301/13311378/", img:[] }
  ,{ id:"ginza_shabutsu", cat:"美食・景點", name:"銀座 しゃぶ通 本店（Ginza Shabu-tsu）", deal:"Tabelog 指定套餐預約折 ¥500～¥1,500", end:"2027-12-31", area:"tokyo", stores:"東京都中央區銀座 6-9-15 鳥繁ビル B1（銀座本店）",
    cond:"創業 50 年元祖涮涮鍋吃到飽；Tabelog 指定套餐預約折 ¥500～¥1,500（みゆき折 ¥500、金春折 ¥1,000、A5 神戶＆松阪牛折 ¥1,500）。",
    warn:"暢飲已調漲至 ¥2,000，SAVOR JAPAN 舊暢飲券可能失效，請改以 Tabelog 預約套餐折扣為主",
    tip:"12/31 跨年聚餐餐廳（18:30–20:30）！以 Tabelog 預約套用套餐折扣最穩", link:"https://tw.savorjapan.com/0008100158/coupons", img:[] }
  ,{ id:"keisei_skyliner", cat:"其他・線上", name:"京成電鐵 Skyliner 外國人電子優惠票", deal:"單程省 ¥270（¥2,310）／來回省 ¥660（¥4,500）", end:"2027-03-12", area:"airport",
    stores:"成田機場 T1／T2・3 ⇄ 日暮里／京成上野（36 分鐘直達）", cond:"限訪日外國旅客事先於官網預購（乘車日前 30 天內）；兒童單程 ¥1,150、來回 ¥2,240", how:"於京成電鐵繁中官網線上刷卡購票，至成田機場櫃檯或支援機台換票（亦可選 Face Check-in Go）", combo:"另有 Skyliner＋Tokyo Subway Ticket 24/48/72H 優惠聯票", link:"https://www.keisei.co.jp/keisei/tetudou/skyliner/e-ticket/zht/", img:[], tip:"日暮里轉山手線直達池袋超快！注意京成電鐵 2027/3/13 起正價將調漲 ¥200" }
  ,{ id:"jins", cat:"服飾", name:"JINS 眼鏡", deal:"免稅 10% ＋ 5% OFF", end:"2027-08-31", area:"nationwide",
    stores:"全日本免稅 JINS 門市（池袋、銀座、東京站、新宿等）", cond:"限訪日外國旅客免稅結帳；特價品、JINS MEME 與部分配件除外", how:"點上方按鈕開啟 NAVITIME JINS 專屬優惠券頁面，結帳時出示條碼與護照", combo:"不可與其他折扣併用", link:"https://japantravel.navitime.com/en/area/jp/coupon/NTCjins004/", img:[], tip:"有現貨標準鏡片最快 30 分鐘取件；高度散光或客製鏡片需數天，建議行程前幾天先配" }
];
export const JAPAN_COUPONS_TRIP = window.TRIP || {};
export const JAPAN_COUPONS_RAW = Array.isArray(window.COUPONS) ? window.COUPONS : [];
