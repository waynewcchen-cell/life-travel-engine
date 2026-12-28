/**
 * data/sas-school-calendars.js
 * Singapore American School (SAS) Schoolwide Calendars: 2026–27 (Updated May 2026) & 2027–28 (Updated 19 Nov 2026)
 * Used for:
 *  1. Smart date-time context inference (identifying after-school clubs/tutoring on SAS school days)
 *  2. Offline-ready reference viewer inside Toolkit -> SAS 學校行事曆
 */

export const SAS_CALENDARS = {
  '2026-27': {
    label: '2026–27 學年',
    updated: 'Updated May 2026',
    schoolStart: '2026-08-12',
    schoolEnd: '2027-06-04',
    events: [
      { start: '2026-07-27', end: '2026-07-31', kind: 'orientation', label: 'New faculty orientation week', noSchool: true },
      { start: '2026-08-03', end: '2026-08-03', kind: 'inservice', label: 'First day for all educators', noSchool: true },
      { start: '2026-08-07', end: '2026-08-07', kind: 'event', label: 'Welcome Day (2:00–5:00 p.m.)', noSchool: true },
      { start: '2026-08-09', end: '2026-08-09', kind: 'holiday', label: 'National Day', noSchool: true },
      { start: '2026-08-10', end: '2026-08-10', kind: 'holiday', label: 'National Day (off in lieu)', noSchool: true },
      { start: '2026-08-11', end: '2026-08-11', kind: 'event', label: 'ES 1:1 Meet-the-Teacher / G6, G9 & new MS/HS first day', noSchool: false },
      { start: '2026-08-12', end: '2026-08-12', kind: 'milestone', label: 'First day of school for all students', noSchool: false },
      { start: '2026-09-07', end: '2026-09-07', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2026-09-14', end: '2026-09-18', kind: 'event', label: 'Classroom Without Walls (MS only)', noSchool: false },
      { start: '2026-09-21', end: '2026-09-21', kind: 'late', label: 'Faculty inservice morning (10:00 a.m. late start)', noSchool: false },
      { start: '2026-10-07', end: '2026-10-09', kind: 'conf', label: 'High school conferences', noSchool: false },
      { start: '2026-10-14', end: '2026-10-16', kind: 'conf', label: 'Middle school conferences', noSchool: false },
      { start: '2026-10-15', end: '2026-10-16', kind: 'conf', label: 'Elementary school conferences', noSchool: false },
      { start: '2026-10-19', end: '2026-10-23', kind: 'break', label: 'Fall break', noSchool: true },
      { start: '2026-11-08', end: '2026-11-08', kind: 'holiday', label: 'Deepavali', noSchool: true },
      { start: '2026-11-09', end: '2026-11-09', kind: 'holiday', label: 'Deepavali (off in lieu)', noSchool: true },
      { start: '2026-11-10', end: '2026-11-10', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2026-11-26', end: '2026-11-27', kind: 'holiday', label: 'Thanksgiving', noSchool: true },
      { start: '2026-11-30', end: '2026-11-30', kind: 'late', label: 'Faculty inservice morning (10:00 a.m. late start)', noSchool: false },
      { start: '2026-12-14', end: '2026-12-14', kind: 'early', label: 'Faculty inservice afternoon (12:00 p.m. early dismissal)', noSchool: false },
      { start: '2026-12-21', end: '2027-01-08', kind: 'break', label: 'Winter break', noSchool: true },
      { start: '2026-12-25', end: '2026-12-25', kind: 'holiday', label: 'Christmas', noSchool: true },
      { start: '2027-01-01', end: '2027-01-01', kind: 'holiday', label: "New Year's Day", noSchool: true },
      { start: '2027-01-25', end: '2027-01-25', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2027-02-05', end: '2027-02-08', kind: 'holiday', label: 'Chinese New Year', noSchool: true },
      { start: '2027-02-19', end: '2027-02-26', kind: 'event', label: 'Interim Semester (HS only)', noSchool: false },
      { start: '2027-03-01', end: '2027-03-01', kind: 'late', label: 'Faculty inservice morning (10:00 a.m. late start)', noSchool: false },
      { start: '2027-03-10', end: '2027-03-10', kind: 'holiday', label: 'Hari Raya Puasa*', noSchool: true },
      { start: '2027-03-18', end: '2027-03-19', kind: 'conf', label: 'High school conferences', noSchool: false },
      { start: '2027-03-19', end: '2027-03-19', kind: 'conf', label: 'Elementary school conferences', noSchool: false },
      { start: '2027-03-22', end: '2027-03-26', kind: 'break', label: 'Spring break', noSchool: true },
      { start: '2027-03-26', end: '2027-03-26', kind: 'holiday', label: 'Good Friday', noSchool: true },
      { start: '2027-04-12', end: '2027-04-12', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2027-04-23', end: '2027-04-23', kind: 'conf', label: 'Middle school conferences', noSchool: false },
      { start: '2027-05-01', end: '2027-05-01', kind: 'holiday', label: 'Labour Day', noSchool: true },
      { start: '2027-05-03', end: '2027-05-03', kind: 'holiday', label: 'Labour Day (off in lieu)', noSchool: true },
      { start: '2027-05-17', end: '2027-05-17', kind: 'holiday', label: 'Hari Raya Haji*', noSchool: true },
      { start: '2027-05-20', end: '2027-05-20', kind: 'holiday', label: 'Vesak Day*', noSchool: true },
      { start: '2027-06-04', end: '2027-06-04', kind: 'early', label: 'Last day of school (12:00 p.m. early dismissal)', noSchool: false }
    ]
  },
  '2027-28': {
    label: '2027–28 學年',
    updated: 'Updated 19 Nov 2026',
    schoolStart: '2027-08-12',
    schoolEnd: '2028-06-02',
    events: [
      { start: '2027-07-26', end: '2027-07-30', kind: 'orientation', label: 'New faculty orientation week', noSchool: true },
      { start: '2027-08-02', end: '2027-08-02', kind: 'inservice', label: 'First day for all educators', noSchool: true },
      { start: '2027-08-09', end: '2027-08-09', kind: 'holiday', label: 'National Day', noSchool: true },
      { start: '2027-08-10', end: '2027-08-10', kind: 'event', label: 'Welcome Day / Hopes & Dreams Day 1 (ES)', noSchool: false },
      { start: '2027-08-11', end: '2027-08-11', kind: 'event', label: 'G6, G9 & new MS/HS first day / Hopes & Dreams Day 2 (ES)', noSchool: false },
      { start: '2027-08-12', end: '2027-08-12', kind: 'milestone', label: 'First day of school for all students', noSchool: false },
      { start: '2027-09-06', end: '2027-09-06', kind: 'late', label: 'Faculty inservice morning (10:00 a.m. late start)', noSchool: false },
      { start: '2027-09-13', end: '2027-09-17', kind: 'event', label: 'Classroom Without Walls (MS only)', noSchool: false },
      { start: '2027-09-20', end: '2027-09-20', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2027-10-20', end: '2027-10-22', kind: 'conf', label: 'High school conferences', noSchool: false },
      { start: '2027-10-21', end: '2027-10-22', kind: 'conf', label: 'Lower/Upper ES & MS conferences', noSchool: false },
      { start: '2027-10-25', end: '2027-10-29', kind: 'break', label: 'Fall break', noSchool: true },
      { start: '2027-10-28', end: '2027-10-28', kind: 'holiday', label: 'Deepavali', noSchool: true },
      { start: '2027-11-01', end: '2027-11-01', kind: 'late', label: 'Faculty inservice morning (10:00 a.m. late start)', noSchool: false },
      { start: '2027-11-25', end: '2027-11-26', kind: 'holiday', label: 'Thanksgiving', noSchool: true },
      { start: '2027-11-29', end: '2027-11-29', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2027-12-13', end: '2027-12-13', kind: 'early', label: 'Faculty inservice afternoon (12:00 p.m. early dismissal)', noSchool: false },
      { start: '2027-12-13', end: '2027-12-16', kind: 'event', label: 'HS final assessment week (12:00 p.m. early dismissal)', noSchool: false },
      { start: '2027-12-17', end: '2027-12-17', kind: 'event', label: 'No school for high school students', noSchool: false },
      { start: '2027-12-20', end: '2028-01-07', kind: 'break', label: 'Winter break', noSchool: true },
      { start: '2027-12-25', end: '2027-12-25', kind: 'holiday', label: 'Christmas', noSchool: true },
      { start: '2027-12-27', end: '2027-12-27', kind: 'holiday', label: 'Christmas (off in lieu)', noSchool: true },
      { start: '2028-01-01', end: '2028-01-01', kind: 'holiday', label: "New Year's Day", noSchool: true },
      { start: '2028-01-03', end: '2028-01-03', kind: 'holiday', label: "New Year's Day (off in lieu)", noSchool: true },
      { start: '2028-01-26', end: '2028-01-28', kind: 'holiday', label: 'Chinese New Year', noSchool: true },
      { start: '2028-01-31', end: '2028-01-31', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2028-02-18', end: '2028-02-25', kind: 'event', label: 'Interim Semester (HS only)', noSchool: false },
      { start: '2028-02-27', end: '2028-02-27', kind: 'holiday', label: 'Hari Raya Puasa', noSchool: true },
      { start: '2028-02-28', end: '2028-02-28', kind: 'holiday', label: 'Hari Raya Puasa (off in lieu)', noSchool: true },
      { start: '2028-03-06', end: '2028-03-06', kind: 'late', label: 'Faculty inservice morning (10:00 a.m. late start)', noSchool: false },
      { start: '2028-03-16', end: '2028-03-17', kind: 'conf', label: 'ES & HS conferences', noSchool: false },
      { start: '2028-03-20', end: '2028-03-24', kind: 'break', label: 'Spring break', noSchool: true },
      { start: '2028-04-13', end: '2028-04-13', kind: 'inservice', label: 'Faculty inservice day', noSchool: true },
      { start: '2028-04-14', end: '2028-04-14', kind: 'holiday', label: 'Good Friday', noSchool: true },
      { start: '2028-04-21', end: '2028-04-21', kind: 'conf', label: 'Middle school conferences', noSchool: false },
      { start: '2028-05-01', end: '2028-05-01', kind: 'holiday', label: 'Labour Day', noSchool: true },
      { start: '2028-05-05', end: '2028-05-05', kind: 'holiday', label: 'Hari Raya Haji', noSchool: true },
      { start: '2028-05-09', end: '2028-05-09', kind: 'holiday', label: 'Vesak Day', noSchool: true },
      { start: '2028-05-29', end: '2028-06-01', kind: 'event', label: 'HS final assessment week (12:00 p.m. early dismissal)', noSchool: false },
      { start: '2028-06-02', end: '2028-06-02', kind: 'early', label: 'Last day of school (12:00 p.m. early dismissal; no HS)', noSchool: false }
    ]
  }
};

export function getSasDayInfo(dateStr) {
  const d = String(dateStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { inRange: false, isSchoolDay: false, events: [] };
  const dt = new Date(`${d}T00:00:00`);
  const day = dt.getDay();
  const isWeekend = day === 0 || day === 6;

  for (const cal of Object.values(SAS_CALENDARS)) {
    if (d >= cal.schoolStart && d <= cal.schoolEnd) {
      const hits = cal.events.filter((ev) => d >= ev.start && d <= ev.end);
      const blocked = hits.some((ev) => ev.noSchool);
      return { inRange: true, isSchoolDay: !isWeekend && !blocked, isWeekend, events: hits };
    }
  }
  return { inRange: false, isSchoolDay: false, isWeekend, events: [] };
}

export function isAfterSchoolActivityHint({ date, time, title, note }) {
  const info = getSasDayInfo(date);
  if (!info.isSchoolDay) return false;
  const hhmm = String(time || '').trim();
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return false;
  const mins = Number(m[1]) * 60 + Number(m[2]);
  if (mins < 14 * 60 + 30 || mins > 20 * 60 + 30) return false;
  const hay = `${title || ''} ${note || ''}`.toLowerCase();
  return /linus|class|club|practice|lesson|tutor|mentor|swim|viola|violin|string|astronomy|chinese|math|english|soccer|basket|tennis|coding|robot|chess|band|choir|orchestra|acsis|parkrun|cross\s*country|zombie\s*run|社團|家教|才藝|課後|補習|練習|課程/.test(hay);
}
