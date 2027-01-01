/**
 * life-travel-engine — Google Calendar 生產級雙向同步後端 (v4 / LTE v33.0)
 *
 * 必備前置設定（Apps Script 編輯器）：
 * 1. 左側「服務 (+)」→ 新增「Google Calendar API」（識別碼維持預設 `Calendar`）。
 * 2. 左側「專案設定」→「指令碼屬性」新增：
 *      - `LTE_SYNC_TOKEN`：自訂高強度 Bearer Token（前端設定抽屜填入相同 Token）
 *      - `LTE_FAMILY_CAL_ID`（選填）：預設 `4736ems4v2llaa8mqqju826e7s@group.calendar.google.com`
 * 3. 部署 → 新增部署作業 → 類型選「網頁應用程式」→ 執行身分「我」、存取權「所有人」→ 複製 `/exec` 網址。
 *
 * 省流量設計：
 * - `doGet` 採用 Advanced Calendar Service `Calendar.Events.list` + `syncToken` 增量同步（僅回傳異動與 `status: "cancelled"`）
 * - `fields` 遮罩僅取必要欄位，縮減 60%+ 傳輸量；遇 `410 Gone` 自動降級全量並回傳 `fullSyncReset: true`
 * - 無痕中繼資料寫入 `extendedProperties.private`（`lte_uid` / `lte_category` / `lte_timezone`），不汙染可見 `description`
 */

var DEFAULT_FAMILY_CAL_ID = '4736ems4v2llaa8mqqju826e7s@group.calendar.google.com';
var PRIVATE_KEYWORDS = ['看診', '牙醫', '診所', '公證', '銀行', '保險', '私事', '面試', '密碼', '[私]'];
var LIST_FIELDS = 'items(id,etag,status,summary,description,location,start,end,updated,colorId,extendedProperties),nextSyncToken,nextPageToken';

var GCAL_EVENT_COLORS = {
  '1': '#7986cb', '2': '#33b679', '3': '#8e24aa', '4': '#e67c73',
  '5': '#f6bf26', '6': '#f4511e', '7': '#039be5', '8': '#616161',
  '9': '#3f51b5', '10': '#0b8043', '11': '#d50000'
};

function getProp_(key, fallback) {
  try {
    var val = PropertiesService.getScriptProperties().getProperty(key);
    return val ? String(val).trim() : (fallback || '');
  } catch (_) {
    return fallback || '';
  }
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyBearer_(e, body) {
  var expected = getProp_('LTE_SYNC_TOKEN', '');
  if (!expected) return { ok: true, warning: 'TOKEN_NOT_CONFIGURED' };
  var provided = '';
  if (body && body.token) provided = String(body.token).trim();
  if (!provided && e && e.parameter && e.parameter.token) provided = String(e.parameter.token).trim();
  if (!provided && e && e.headers && (e.headers.Authorization || e.headers.authorization)) {
    provided = String(e.headers.Authorization || e.headers.authorization).replace(/^Bearer\s+/i, '').trim();
  }
  if (!provided || provided !== expected) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED' };
  }
  return { ok: true };
}

function resolveCalendarId_(calKey) {
  var familyId = getProp_('LTE_FAMILY_CAL_ID', DEFAULT_FAMILY_CAL_ID);
  if (!calKey || calKey === 'primary') return 'primary';
  if (calKey === 'family') return familyId;
  return String(calKey).trim();
}

function cleanGmailBoilerplate_(desc) {
  var s = String(desc || '');
  if (!s) return '';
  s = s.replace(/如要查看系統自動為您建立的活動詳細資訊[\s\S]*?(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/這項活動是根據您在\s*Gmail\s*中收到的電子郵件建立而成[。\s]*(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/To see detailed information for automatically created events[\s\S]*?(https?:\/\/mail\.google\.com\/\S+)?/gi, '');
  s = s.replace(/https?:\/\/g\.co\/calendar\S*/gi, '');
  s = s.replace(/https?:\/\/mail\.google\.com\/mail\S*/gi, '');
  return s.replace(/\s+\n/g, '\n').trim();
}

function isPrivate_(title, desc, calKey, calName) {
  if (calKey === 'primary') return true;
  if (/私人|個人|private/i.test(calName || '')) return true;
  var hay = (title || '') + ' ' + (desc || '');
  for (var i = 0; i < PRIVATE_KEYWORDS.length; i++) {
    if (hay.indexOf(PRIVATE_KEYWORDS[i]) !== -1) return true;
  }
  return false;
}

function normalizeEventItem_(raw, calId, calKey, calName, calColor, readonlyMode, writable) {
  var status = raw.status || 'confirmed';
  var privProps = (raw.extendedProperties && raw.extendedProperties.private) || {};
  var stableId = (calKey === 'primary' || calKey === 'family') ? raw.id : (calKey + '::' + raw.id);
  var base = {
    id: stableId,
    gcalId: raw.id,
    etag: raw.etag || '',
    status: status,
    calendarId: calId,
    calendarKey: calKey,
    calendarName: calName,
    calendarColor: GCAL_EVENT_COLORS[String(raw.colorId || '')] || calColor || '#039be5',
    writable: writable !== false,
    updated: raw.updated || '',
    lteUid: privProps.lte_uid || '',
    lteCategory: privProps.lte_category || '',
    lteTimezone: privProps.lte_timezone || '',
    source: 'google-calendar-v5'
  };

  if (status === 'cancelled') {
    return base;
  }

  var title = raw.summary || '未命名行程';
  var loc = raw.location || '';
  var cleanDesc = cleanGmailBoilerplate_(raw.description || '');
  var priv = isPrivate_(title, cleanDesc, calKey, calName);
  if (readonlyMode && priv) return null;

  var allDay = Boolean(raw.start && raw.start.date);
  var dateStr = '';
  var endDateStr = '';
  var timeStr = '全天';
  var endTimeStr = '';
  var timeZone = privProps.lte_timezone || (raw.start && raw.start.timeZone) || Session.getScriptTimeZone() || 'Asia/Taipei';

  if (allDay) {
    dateStr = String(raw.start.date).slice(0, 10);
    if (raw.end && raw.end.date) {
      // Google Calendar all-day end.date is exclusive; subtract 1 day for inclusive UI endDate
      var parts = String(raw.end.date).slice(0, 10).split('-');
      var endDt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) - 1));
      endDateStr = endDt.toISOString().slice(0, 10);
      if (endDateStr === dateStr) endDateStr = '';
    }
  } else if (raw.start && raw.start.dateTime) {
    var stStr = String(raw.start.dateTime);
    dateStr = stStr.slice(0, 10);
    timeStr = stStr.slice(11, 16);
    if (raw.end && raw.end.dateTime) {
      var etStr = String(raw.end.dateTime);
      endDateStr = etStr.slice(0, 10) !== dateStr ? etStr.slice(0, 10) : '';
      endTimeStr = etStr.slice(11, 16);
    }
  }

  base.title = title;
  base.location = loc;
  base.note = readonlyMode ? '' : cleanDesc;
  base.date = dateStr;
  base.endDate = endDateStr;
  base.time = timeStr;
  base.endTime = endTimeStr;
  base.allDay = allDay;
  base.timeZone = timeZone;
  base.start = raw.start || null;
  base.end = raw.end || null;
  base.scope = priv ? 'private' : 'shared';
  if (privProps.lte_category) base.category = privProps.lte_category;
  return base;
}

function listCalendarDelta_(calId, calKey, calName, calColor, syncToken, pastDays, futureDays, readonlyMode, writable) {
  var items = [];
  var pageToken = null;
  var nextSyncToken = '';
  var fullSyncReset = false;

  var runList = function (useToken) {
    items = [];
    pageToken = null;
    nextSyncToken = '';
    do {
      var opts = {
        fields: LIST_FIELDS,
        maxResults: 250,
        singleEvents: !useToken
      };
      if (useToken) {
        opts.syncToken = useToken;
        opts.showDeleted = true;
      } else {
        var now = new Date();
        opts.timeMin = new Date(now.getTime() - pastDays * 86400000).toISOString();
        opts.timeMax = new Date(now.getTime() + futureDays * 86400000).toISOString();
        opts.showDeleted = false;
      }
      if (pageToken) opts.pageToken = pageToken;
      var resp = Calendar.Events.list(calId, opts);
      var batch = (resp && resp.items) || [];
      for (var i = 0; i < batch.length; i++) {
        var norm = normalizeEventItem_(batch[i], calId, calKey, calName, calColor, readonlyMode, writable);
        if (norm) items.push(norm);
      }
      pageToken = resp && resp.nextPageToken ? resp.nextPageToken : null;
      if (resp && resp.nextSyncToken) nextSyncToken = resp.nextSyncToken;
    } while (pageToken);
  };

  if (syncToken) {
    try {
      runList(syncToken);
    } catch (err) {
      var msg = String(err && (err.message || err));
      if (msg.indexOf('410') !== -1 || msg.indexOf('400') !== -1 || /Sync token is no longer valid/i.test(msg)) {
        fullSyncReset = true;
        runList('');
      } else {
        throw err;
      }
    }
  } else {
    runList('');
  }

  return {
    calendarKey: calKey,
    calendarId: calId,
    calendarName: calName,
    calendarColor: calColor,
    writable: writable !== false,
    incremental: Boolean(syncToken && !fullSyncReset),
    fullSyncReset: fullSyncReset,
    nextSyncToken: nextSyncToken,
    events: items
  };
}

function listTargetCalendars_(familyId, readonlyMode, allCalendars, includeHidden, includeHolidays) {
  if (readonlyMode) {
    return [{ key: 'family', id: familyId, name: 'family', color: '#f6bf26', writable: false, owned: true, isPrimary: false }];
  }
  if (!allCalendars) {
    return [
      { key: 'family', id: familyId, name: 'family', color: '#f6bf26', writable: true, owned: true, isPrimary: false },
      { key: 'primary', id: 'primary', name: '個人', color: '#8e24aa', writable: true, owned: true, isPrimary: true }
    ];
  }

  var targets = [];
  var pageToken = null;
  try {
    do {
      var resp = Calendar.CalendarList.list({
        showHidden: includeHidden,
        maxResults: 250,
        pageToken: pageToken || undefined
      });
      var list = (resp && resp.items) || [];
      for (var i = 0; i < list.length; i++) {
        var cal = list[i];
        if (!cal || !cal.id) continue;
        var calId = String(cal.id);
        var owned = cal.accessRole === 'owner';
        var writable = owned || cal.accessRole === 'writer';
        var isSystemHoliday = /#holiday@group\.v\.calendar\.google\.com|weeknum@group\.v\.calendar\.google\.com|#contacts@group\.v\.calendar\.google\.com/i.test(calId);
        if (!includeHolidays && isSystemHoliday) continue;

        var isPrimary = Boolean(cal.primary);
        var key = isPrimary ? 'primary' : (calId === familyId ? 'family' : calId);
        var name = String(cal.summaryOverride || cal.summary || (isPrimary ? '個人' : calId)).trim();
        var color = cal.backgroundColor || (isPrimary ? '#8e24aa' : (key === 'family' ? '#f6bf26' : '#039be5'));
        targets.push({
          key: key,
          id: isPrimary ? 'primary' : calId,
          rawId: calId,
          name: name,
          color: color,
          writable: writable,
          owned: owned,
          isPrimary: isPrimary
        });
      }
      pageToken = resp && resp.nextPageToken ? resp.nextPageToken : null;
    } while (pageToken);
  } catch (_) {}

  if (!targets.length) {
    return [
      { key: 'family', id: familyId, name: 'family', color: '#f6bf26', writable: true, owned: true, isPrimary: false },
      { key: 'primary', id: 'primary', name: '個人', color: '#8e24aa', writable: true, owned: true, isPrimary: true }
    ];
  }

  // 排序：family 與具名日曆優先於 primary（重複邀請優先保留具名分類標籤）
  targets.sort(function (a, b) {
    var pa = a.key === 'family' ? 0 : (a.isPrimary ? 2 : (a.owned ? 1 : 3));
    var pb = b.key === 'family' ? 0 : (b.isPrimary ? 2 : (b.owned ? 1 : 3));
    return pa - pb;
  });
  return targets;
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  var auth = verifyBearer_(e, null);
  if (!auth.ok) return jsonOut_({ ok: false, status: 401, error: auth.error });

  var readonlyMode = params.mode === 'readonly';
  var allCalendars = params.allCalendars !== '0';
  var includeHidden = params.includeHidden !== '0';
  var includeHolidays = params.includeHolidays === '1';
  var pastDays = Math.min(Math.max(Number(params.pastDays || 14), 0), 90);
  var futureDays = Math.min(Math.max(Number(params.days || 180), 7), 365);

  var syncTokens = {};
  if (params.syncTokens) {
    try { syncTokens = JSON.parse(params.syncTokens); } catch (_) {}
  } else if (params.syncToken && params.calendarKey) {
    syncTokens[params.calendarKey] = params.syncToken;
  }

  var familyId = resolveCalendarId_(params.familyCalId || 'family');
  var targets = listTargetCalendars_(familyId, readonlyMode, allCalendars, includeHidden, includeHolidays);

  var allEvents = [];
  var nextSyncTokens = {};
  var calMeta = [];
  var anyFullReset = false;
  var seenFull = {};

  for (var i = 0; i < targets.length; i++) {
    var t = targets[i];
    try {
      var res = listCalendarDelta_(t.id, t.key, t.name, t.color, syncTokens[t.key] || '', pastDays, futureDays, readonlyMode, t.writable);
      var keptCount = 0;
      for (var j = 0; j < res.events.length; j++) {
        var ev = res.events[j];
        if (!res.incremental && ev.status !== 'cancelled' && ev.date && ev.title) {
          var dedupKey = ev.date + '|' + (ev.time || '') + '|' + ev.title;
          if (seenFull[dedupKey]) continue;
          seenFull[dedupKey] = true;
        }
        allEvents.push(ev);
        keptCount += 1;
      }
      if (res.nextSyncToken) nextSyncTokens[t.key] = res.nextSyncToken;
      if (res.fullSyncReset) anyFullReset = true;
      calMeta.push({
        key: t.key,
        id: t.rawId || t.id,
        name: t.name,
        color: t.color,
        writable: t.writable,
        owned: t.owned,
        count: keptCount,
        incremental: res.incremental,
        fullSyncReset: res.fullSyncReset
      });
    } catch (err) {
      calMeta.push({ key: t.key, id: t.rawId || t.id, name: t.name, error: String(err && (err.message || err)) });
    }
  }

  allEvents.sort(function (a, b) {
    var ka = (a.date || '9999-99-99') + ' ' + (a.time === '全天' ? '00:00' : (a.time || '99:99'));
    var kb = (b.date || '9999-99-99') + ' ' + (b.time === '全天' ? '00:00' : (b.time || '99:99'));
    return ka.localeCompare(kb);
  });

  return jsonOut_({
    ok: true,
    version: 5,
    generatedAt: new Date().toISOString(),
    fullSyncReset: anyFullReset,
    nextSyncTokens: nextSyncTokens,
    calendars: calMeta,
    count: allEvents.length,
    events: allEvents
  });
}

function analyzeEventSemantics_(payload) {
  var title = String(payload.title || payload.summary || '').trim();
  var loc = String(payload.location || '').trim();
  var desc = String(payload.note || payload.description || '').trim();
  var text = title + ' ' + loc + ' ' + desc;

  // 若已設定 GEMINI_API_KEY 指令碼屬性，可啟用 Gemini 語意理解；未設定時自動降級為多維度語意情境評分器
  var apiKey = getProp_('GEMINI_API_KEY', '');
  if (apiKey && text.length > 2) {
    try {
      var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=' + encodeURIComponent(apiKey);
      var prompt = 'Classify this calendar event into one category from [ground_transfer, flight, medical_prep, school_youth, lodging, themepark_ski, dining, shopping, sightseeing, personal_civic, work_meeting, social_gathering] and return strict JSON {"category":"...","confidence":0.0-1.0}: ' + text.slice(0, 260);
      var res = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        muteHttpExceptions: true,
        payload: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      if (res.getResponseCode() === 200) {
        var j = JSON.parse(res.getContentText());
        var rawTxt = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts[0].text || '';
        var m = rawTxt.match(/\{[\s\S]*\}/);
        if (m) {
          var parsed = JSON.parse(m[0]);
          if (parsed && parsed.category) {
            var conf = Math.max(0, Math.min(1, Number(parsed.confidence || 0.85)));
            return { category: String(parsed.category), confidence: conf, needsReview: conf < 0.75, source: 'gemini' };
          }
        }
      }
    } catch (_) {}
  }

  // 多維度語意情境評分器（低流量離線保底，與前端 SSOT 對齊）
  var cat = 'social_gathering';
  var confidence = 0.58;
  if (/(送機|接機|機場接送|黑貓|宅急便|宅配|kuroneko|yamato)/i.test(text)) { cat = 'ground_transfer'; confidence = 0.96; }
  else if (/\b(?:BR|CI|JX|SQ|UA|NH|JL|CX)\s?\d{2,4}\b/i.test(text)) { cat = 'flight'; confidence = 0.96; }
  else if (/(診所|醫院|牙醫|門診|成長科|clinic|dental)/i.test(text)) { cat = 'medical_prep'; confidence = 0.95; }
  else if (/(chinese\s*class|中文課|家教|@home)/i.test(text)) { cat = 'school_youth'; confidence = 0.94; }
  else if (/(creative\s*mentors|strings?\s*exchange|astronomy|swimming\s*squad|\bsas\b)/i.test(text)) { cat = 'school_youth'; confidence = 0.95; }
  else if (/(willer|新幹線|hakutaka|高鐵|bus)/i.test(text)) { cat = 'ground_transfer'; confidence = 0.92; }
  else if (/(mimaru|hotel|飯店|民宿|商旅|入住)/i.test(text)) { cat = 'lodging'; confidence = 0.90; }
  else if (/(madarao|斑尾|snowsports|滑雪)/i.test(text)) { cat = 'themepark_ski'; confidence = 0.90; }
  else if (/(dinner|lunch|聚餐|晚餐|燒肉|火鍋|涮涮鍋|壽喜燒)/i.test(text)) { cat = 'dining'; confidence = 0.88; }
  return { category: cat, confidence: confidence, needsReview: confidence < 0.75, source: 'heuristic' };
}

function buildResourceFromPayload_(payload) {
  var tz = payload.timeZone || 'Asia/Taipei';
  var sem = payload.category ? { category: String(payload.category), confidence: Number(payload.confidence || 0.99), needsReview: false } : analyzeEventSemantics_(payload);
  var resource = {
    summary: String(payload.title || '未命名行程').trim(),
    location: String(payload.location || '').trim(),
    description: String(payload.note || '').trim(),
    extendedProperties: {
      private: {
        lte_uid: String(payload.lteUid || payload.id || ''),
        lte_category: String(sem.category || ''),
        lte_timezone: tz,
        lte_confidence: String(sem.confidence),
        lte_needs_review: sem.needsReview ? '1' : '0'
      }
    }
  };

  if (payload.allDay) {
    var startDate = String(payload.date || '').slice(0, 10);
    var endInc = String(payload.endDate || startDate).slice(0, 10);
    var parts = endInc.split('-');
    var nextDay = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + 1)).toISOString().slice(0, 10);
    resource.start = { date: startDate, dateTime: null, timeZone: null };
    resource.end = { date: nextDay, dateTime: null, timeZone: null };
  } else {
    var d = String(payload.date || '').slice(0, 10);
    var st = String(payload.time || '09:00').slice(0, 5);
    var et = String(payload.endTime || '').slice(0, 5);
    var ed = String(payload.endDate || d).slice(0, 10);
    if (!et) {
      var hm = st.split(':');
      var endMin = (Number(hm[0]) || 9) * 60 + (Number(hm[1]) || 0) + 60;
      if (endMin >= 1440) {
        var dp = d.split('-');
        ed = new Date(Date.UTC(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]) + 1)).toISOString().slice(0, 10);
        endMin -= 1440;
      }
      et = String(Math.floor(endMin / 60)).padStart(2, '0') + ':' + String(endMin % 60).padStart(2, '0');
    }
    resource.start = { dateTime: d + 'T' + st + ':00', timeZone: tz, date: null };
    resource.end = { dateTime: ed + 'T' + et + ':00', timeZone: tz, date: null };
  }
  return resource;
}

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (_) {
    return jsonOut_({ ok: false, status: 400, error: 'INVALID_JSON' });
  }

  var auth = verifyBearer_(e, body);
  if (!auth.ok) return jsonOut_({ ok: false, status: 401, error: auth.error });

  var action = String(body.action || 'upsert').toLowerCase();
  var payload = body.event || {};
  var calKey = body.calendarKey || payload.calendarKey || 'primary';
  var calId = resolveCalendarId_(body.calendarId || calKey);
  var targetCalKey = body.targetCalendarKey || '';
  var targetCalId = targetCalKey ? resolveCalendarId_(body.targetCalendarId || targetCalKey) : '';

  try {
    if (action === 'delete') {
      if (!payload.gcalId) return jsonOut_({ ok: false, status: 400, error: 'MISSING_GCAL_ID' });
      var existing = null;
      try { existing = Calendar.Events.get(calId, payload.gcalId); } catch (_) {}
      Calendar.Events.remove(calId, payload.gcalId);
      return jsonOut_({ ok: true, action: 'delete', gcalId: payload.gcalId, calendarKey: calKey, backup: existing });
    }

    if (action === 'move') {
      if (!payload.gcalId || !targetCalId) return jsonOut_({ ok: false, status: 400, error: 'MISSING_MOVE_PARAMS' });
      var moved = Calendar.Events.move(calId, payload.gcalId, targetCalId);
      return jsonOut_({
        ok: true,
        action: 'move',
        event: normalizeEventItem_(moved, targetCalId, targetCalKey || calKey, targetCalKey || calKey, '#039be5', false)
      });
    }

    // Default: upsert (create or patch with etag 409 conflict detection)
    var resource = buildResourceFromPayload_(payload);
    if (!payload.gcalId) {
      var created = Calendar.Events.insert(resource, calId);
      return jsonOut_({
        ok: true,
        action: 'insert',
        event: normalizeEventItem_(created, calId, calKey, calKey === 'family' ? 'family' : '個人', calKey === 'family' ? '#f6bf26' : '#8e24aa', false)
      });
    }

    // Pre-check etag for 3-way merge conflict protection (unless forceOverwrite is true)
    if (payload.etag && !body.forceOverwrite) {
      var remote = Calendar.Events.get(calId, payload.gcalId);
      if (remote && remote.etag && remote.etag !== payload.etag) {
        return jsonOut_({
          ok: false,
          status: 409,
          error: 'CONFLICT',
          remoteEvent: normalizeEventItem_(remote, calId, calKey, calKey === 'family' ? 'family' : '個人', calKey === 'family' ? '#f6bf26' : '#8e24aa', false)
        });
      }
    }

    // If calendar changed during edit, move first then patch
    var activeCalId = calId;
    var activeCalKey = calKey;
    if (targetCalId && targetCalId !== calId) {
      Calendar.Events.move(calId, payload.gcalId, targetCalId);
      activeCalId = targetCalId;
      activeCalKey = targetCalKey || calKey;
    }

    var updated = Calendar.Events.patch(resource, activeCalId, payload.gcalId);
    return jsonOut_({
      ok: true,
      action: 'patch',
      event: normalizeEventItem_(updated, activeCalId, activeCalKey, activeCalKey === 'family' ? 'family' : '個人', activeCalKey === 'family' ? '#f6bf26' : '#8e24aa', false)
    });
  } catch (err) {
    return jsonOut_({ ok: false, status: 500, error: String(err && (err.message || err)) });
  }
}

/**
 * 可設定每日時間驅動觸發器（Time-driven Trigger）之定期全區間語意稽核函式
 * 掃描過去 7 天至未來 180 天（含展開後之週期活動），記錄無語意標記與低信心待確認事件數。
 */
function runDailySemanticAudit() {
  var familyId = resolveCalendarId_('family');
  var targets = [
    { key: 'family', id: familyId, name: 'family' },
    { key: 'primary', id: 'primary', name: '個人' }
  ];
  var untagged = 0;
  var lowConfidence = 0;
  var total = 0;
  for (var i = 0; i < targets.length; i++) {
    var t = targets[i];
    try {
      var res = listCalendarDelta_(t.id, t.key, t.name, '#039be5', '', 7, 180, false);
      for (var j = 0; j < res.events.length; j++) {
        var ev = res.events[j];
        if (ev.status === 'cancelled') continue;
        total += 1;
        if (!ev.lteCategory) {
          untagged += 1;
          var sem = analyzeEventSemantics_(ev);
          if (sem.needsReview) lowConfidence += 1;
        }
      }
    } catch (_) {}
  }
  var summary = {
    auditedAt: new Date().toISOString(),
    total: total,
    untagged: untagged,
    lowConfidence: lowConfidence
  };
  PropertiesService.getScriptProperties().setProperty('LTE_LAST_DAILY_AUDIT', JSON.stringify(summary));
  Logger.log('[runDailySemanticAudit] ' + JSON.stringify(summary));
  return summary;
}
