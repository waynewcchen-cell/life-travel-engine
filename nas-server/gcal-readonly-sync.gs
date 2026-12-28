/**
 * life-travel-engine — Google Calendar 全日曆單向唯讀同步腳本（v3：全部日曆＋長區間＋原生日曆色彩）
 *
 * 支援功能：
 * 1. 自動讀取帳號下「全部」Google 日曆（含主日曆、家庭共用、私人、工作、已訂閱之共同日曆；預設包含暫時隱藏的日曆，可由 includeHidden=0 排除）。
 * 2. 自動略過非本人擁有的系統假日／週數／聯絡人生日日曆（可由 includeHolidays=1 納入）。
 * 3. 預設拉取過去 7 天至未來 180 天（最多支援未來 365 天、過去 90 天）。
 * 4. 自動帶出原生日曆名稱（calendarName）、16 進位色彩（calendarColor）、結束日期／時間，並回傳已同步日曆清單（calendars）與版本號（version: 3）。
 * 5. 自動清除 Gmail 系統自動建立活動的冗長提示文字與連結，避免航班／交通卡片跑版。
 * 6. 嚴格唯讀（僅 doGet），絕不修改或刪除原行事曆；支援 ?mode=readonly 隱藏私人行程。
 */

var PRIVATE_KEYWORDS = ['看診', '牙醫', '診所', '公證', '銀行', '保險', '私事', '面試', '密碼', '[私]'];

var GCAL_EVENT_COLORS = {
  '1': '#7986cb', '2': '#33b679', '3': '#8e24aa', '4': '#e67c73',
  '5': '#f6bf26', '6': '#f4511e', '7': '#039be5', '8': '#616161',
  '9': '#3f51b5', '10': '#0b8043', '11': '#d50000'
};

function cleanGmailBoilerplate_(desc) {
  var s = String(desc || '');
  if (!s) return '';
  s = s.replace(/如要查看系統自動為您建立的活動詳細資訊[\s\S]*?(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/這項活動是根據您在\s*Gmail\s*中收到的電子郵件建立而成[。\s]*(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/To see detailed information for automatically created events[\s\S]*?(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/https?:\/\/g\.co\/calendar\S*/gi, '');
  s = s.replace(/https?:\/\/mail\.google\.com\/mail\S*/gi, '');
  s = s.replace(/<br\s*\/?>/gi, ' · ');
  s = s.replace(/<\/?(?:p|div|li|tr|h[1-6])[^>]*>/gi, ' ');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'");
  return s.replace(/(?:\s*·\s*)+/g, ' · ').replace(/^[\s·]+|[\s·]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
}

function classifyEvent_(title, loc, cleanDesc) {
  var hay = (title + ' ' + loc + ' ' + cleanDesc).toLowerCase();
  if (/(bus|巴士|客運|新幹線|shinkansen|hakutaka|はくたか|willer|接機|送機|接送|高鐵|包車|租車|skyliner|n\'ex|\bnex\b)/.test(hay)) return 'transfer';
  if (/(flight|長榮|華航|星宇|新航|聯合|國泰|全日空|日航|機場|登機|航班|\b(br|ci|jx|sq|ua|nh|jl|cx|tr|tg|ke|oz|mm|gk|it|lj|ze|tw|7c|vn|mh|ak|pr|ek|qr|tk|lh|af|kl|ba|aa|dl|ac|qf|nz)\s*\d{1,4}\b|\btpe\b|\bnrt\b|\bhnd\b|\bkhh\b)/.test(hay)) return 'flight';
  if (/(汽車美容|小美容|大美容|洗車|鍍膜|汽車保養|汽車檢修|車檢|驗車|換胎|輪胎|機油|車廠|監理|car\s*wash|auto\s*detail)/.test(hay)) return 'car';
  if (/(護膚|海洋拉娜|la\s*mer|spa|做臉|專櫃|沙龍|美髮|剪髮|美甲|美睫|按摩|skincare|facial|salon|beauty)/.test(hay)) return 'beauty';
  if (/(linus\s*:|creative\s*mentors|swimming|string\s*exchange|astronomy|chinese\s*class|viola\s*class|violin|piano|cello|after[\s-]*school|international\s*fair|\bsas\b|inservice|in-service|faculty\s*inservice|acsis|parkrun|cross\s*country|zombie\s*run|corak\s*seni|strings\s*7|school|pta|parent[\s-]*teacher|學校|校慶|園遊會|親師|家長會|社團|才藝|課後|補習|游泳|天文|中提琴|小提琴|弦樂|中文課)/.test(hay)) return 'school';
  if (/(dinner|lunch|breakfast|餐廳|晚餐|午餐|早餐|燒肉|壽司|火鍋|拉麵|居酒屋|すき焼き|しゃぶ|美食|咖啡)/.test(hay)) return 'dining';
  if (/(hotel|mimaru|lodge|飯店|民宿|住宿|check-in|入住|resort)/.test(hay)) return 'stay';
  if (/(harry\s*potter|哈利波特|studio\s*tour|影城|樂園|disney|迪士尼|usj|環球影城|teamlab|晴空塔|skytree|東京鐵塔|水族館|動物園|博物館|美術館|展望台|觀光|景點|theme\s*park)/.test(hay)) return 'attraction';
  if (/(ski|滑雪|雪場|斑尾|madarao|tangram|野澤|苗場|輕井澤)/.test(hay)) return 'ski';
  if (/(診所|醫院|牙醫|看診|健檢|疫苗)/.test(hay)) return 'medical';
  if (/(公證|戶政|稅務|護照|簽證|銀行)/.test(hay)) return 'civic';
  return 'family';
}

function isPrivate_(title, desc, calName) {
  var hay = title + ' ' + desc + ' ' + calName;
  if (/私人|個人|private/i.test(calName || '')) return true;
  for (var i = 0; i < PRIVATE_KEYWORDS.length; i++) {
    if (hay.indexOf(PRIVATE_KEYWORDS[i]) !== -1) return true;
  }
  return false;
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  var days = Math.min(Math.max(Number(params.days || 180), 7), 365);
  var pastDays = Math.min(Math.max(Number(params.pastDays || 7), 0), 90);
  var includeHidden = params.includeHidden !== '0';
  var includeHolidays = params.includeHolidays === '1';
  var readonlyMode = params.mode === 'readonly';

  var now = new Date();
  var start = new Date(now.getTime() - pastDays * 24 * 3600 * 1000);
  var end = new Date(now.getTime() + days * 24 * 3600 * 1000);
  var tz = Session.getScriptTimeZone() || 'Asia/Taipei';

  var calendars = CalendarApp.getAllCalendars();
  // 將自訂／共用具名日曆排在主日曆之前，讓重複邀請優先保留具名分類標籤
  calendars.sort(function (a, b) {
    var aDef = a.isMyPrimaryCalendar && a.isMyPrimaryCalendar() ? 1 : 0;
    var bDef = b.isMyPrimaryCalendar && b.isMyPrimaryCalendar() ? 1 : 0;
    return aDef - bDef;
  });

  var out = [];
  var calSummaries = [];
  var seen = {};

  for (var c = 0; c < calendars.length; c++) {
    var cal = calendars[c];
    try {
      var isHidden = Boolean(cal.isHidden && cal.isHidden());
      if (!includeHidden && isHidden) continue;

      var calName = cal.getName() || '主日曆';
      var calId = cal.getId ? cal.getId() : '';
      var owned = Boolean(cal.isOwnedByMe && cal.isOwnedByMe());
      var isHolidayFeed = /#holiday@group\.v\.calendar\.google\.com|weeknum@group\.v\.calendar\.google\.com/i.test(calId)
        || (!owned && /holidays|節日|假日|week numbers|週數/i.test(calName));
      if (!includeHolidays && isHolidayFeed) continue;

      var calColor = cal.getColor() || '#039be5';
      var rawEvents = cal.getEvents(start, end);
      var addedForCal = 0;

      for (var i = 0; i < rawEvents.length; i++) {
        var ev = rawEvents[i];
        var title = ev.getTitle() || '未命名行程';
        var loc = ev.getLocation() || '';
        var cleanDesc = cleanGmailBoilerplate_(ev.getDescription() || '');
        var priv = isPrivate_(title, cleanDesc, calName);
        if (readonlyMode && priv) continue;

        var st = ev.getStartTime();
        var et = ev.getEndTime();
        var allDay = Boolean(ev.isAllDayEvent && ev.isAllDayEvent());
        var dateStr = Utilities.formatDate(st, tz, 'yyyy-MM-dd');
        var endDateStr = et ? Utilities.formatDate(allDay ? new Date(et.getTime() - 1000) : et, tz, 'yyyy-MM-dd') : dateStr;
        var timeStr = allDay ? '全天' : Utilities.formatDate(st, tz, 'HH:mm');
        var endTimeStr = (!allDay && et) ? Utilities.formatDate(et, tz, 'HH:mm') : '';
        var evColorId = String(ev.getColor ? (ev.getColor() || '') : '');
        var finalColor = GCAL_EVENT_COLORS[evColorId] || calColor || '#039be5';

        var dedupKey = dateStr + '|' + timeStr + '|' + title;
        if (seen[dedupKey]) continue;
        seen[dedupKey] = true;

        out.push({
          id: 'gcal-' + ev.getId().replace(/[^a-zA-Z0-9_-]/g, '_') + '-' + dateStr,
          date: dateStr,
          endDate: endDateStr !== dateStr ? endDateStr : '',
          time: timeStr,
          endTime: endTimeStr,
          allDay: allDay,
          title: title,
          location: loc,
          category: classifyEvent_(title, loc, cleanDesc),
          calendarId: calId,
          calendarName: calName,
          calendarColor: finalColor,
          scope: priv ? 'private' : 'shared',
          note: readonlyMode ? '' : cleanDesc,
          source: 'google-calendar-gas'
        });
        addedForCal += 1;
      }

      calSummaries.push({
        name: calName,
        color: calColor,
        count: addedForCal,
        owned: owned,
        hidden: isHidden
      });
    } catch (_) {}
  }

  out.sort(function (a, b) {
    return (a.date + ' ' + (a.time === '全天' ? '00:00' : a.time)).localeCompare(b.date + ' ' + (b.time === '全天' ? '00:00' : b.time));
  });

  var payload = {
    ok: true,
    version: 3,
    generatedAt: new Date().toISOString(),
    rangeDays: days,
    pastDays: pastDays,
    calendars: calSummaries,
    count: out.length,
    events: out
  };

  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
