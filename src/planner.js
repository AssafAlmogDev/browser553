'use strict';
// Events, birthdays, reminders, alarms and timers. Fires notifications while Browser553 is running.
const { Notification } = require('electron'), { randomUUID } = require('crypto');
const Cal = require('../ui/cal'), { next, key } = Cal, DAY = 86400e3;
const COLORS = ['', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'gray'], hm = (t) => (/^\d\d:\d\d$/.test(t || '') ? t : ''), dk = (d) => (/^\d{4}-\d\d-\d\d$/.test(d || '') && !isNaN(Cal.day(d)) ? d : '');
const clean = (e) => {
  if (!dk(e.date)) throw new Error('Pick a date first.');
  const kind = ['event', 'birthday', 'reminder', 'task'].includes(e.kind) ? e.kind : 'event', r = kind === 'birthday' ? null : Cal.rule(e), num = (x, a, b) => Math.max(a, Math.min(b, Math.round(+x) || 0));
  return { id: e.id || randomUUID(), title: String(e.title || '').trim().slice(0, 120) || 'Untitled', date: e.date, endDate: dk(e.endDate) > e.date ? e.endDate : '', time: hm(e.time), end: hm(e.end), kind, color: COLORS.includes(e.color) ? e.color : '', place: String(e.place || '').slice(0, 200),
    repeat: r ? { every: num(r.every, 1, 99) || 1, unit: ['day', 'week', 'month', 'year'].includes(r.unit) ? r.unit : 'day', days: r.unit === 'week' && Array.isArray(r.days) ? r.days.filter((d) => d >= 0 && d < 7) : [], until: dk(r.until) } : 'none',
    reminders: [...new Set(Cal.reminders(e).map((m) => num(m, 0, 525600)))].sort((a, b) => b - a).slice(0, 10), sound: e.sound !== false, stay: !!e.stay, note: String(e.note || '').slice(0, 2000), skip: Array.isArray(e.skip) ? e.skip.filter(dk).slice(-400) : [], ticked: Array.isArray(e.ticked) ? e.ticked.filter(dk).slice(-400) : [], fired: e.fired || Date.now() };
};
class Planner {
  constructor(ctx, store) {
    this.ctx = ctx; this.store = store; const d = store.data; d.snoozes = d.snoozes || []; d.alarms = d.alarms || [];
    // Events from before reminders could be customised.
    d.events = d.events.map((e) => (e.fired ? e : clean({ ...e, fired: e.done || Date.now() }))); this.plan();
  }
  get d() { return this.store.data; }
  view() { return { ...this.d, now: Date.now() }; }
  changed() { this.store.save(); this.plan(); this.ctx.broadcast('planner', this.view()); }
  alarm(a, t) { if (!a.on) return null; const n = next({ date: '2020-01-01', time: a.time, repeat: { every: 1, unit: 'week', days: a.days.length ? a.days : [0, 1, 2, 3, 4, 5, 6] } }, new Date(t + 1)); return n && n.getTime(); }
  // One timer for whichever thing is due first.
  plan() {
    clearTimeout(this.timer); const now = Date.now(); let due = Infinity;
    for (const t of this.d.timers) if (t.end) due = Math.min(due, t.end); for (const s of this.d.snoozes) due = Math.min(due, s.at); for (const a of this.d.alarms) due = Math.min(due, this.alarm(a, a.fired) || Infinity);
    for (const e of this.d.events) { const a = Cal.alert(e, e.fired); if (a) due = Math.min(due, a.at); }
    if (due < Infinity) this.timer = setTimeout(() => this.check(), Math.max(0, Math.min(due - now, 3600e3)));
  }
  check() {
    const now = Date.now(), d = this.d; let hit = false;
    for (const t of d.timers) if (t.end && t.end <= now) { this.fire(t.label || 'Timer', 'Time’s up', { stay: true }); t.end = t.again ? now + t.total : 0; t.left = t.total; hit = true; }
    for (const s of d.snoozes.filter((x) => x.at <= now)) { this.fire(s.title, s.body, s); hit = true; } d.snoozes = d.snoozes.filter((x) => x.at > now);
    for (const a of d.alarms) { const t = this.alarm(a, a.fired); if (t && t <= now) { if (now - t < 600e3) this.fire(a.label || 'Alarm', a.time, { stay: true }); a.fired = now; if (!a.days.length) a.on = false; hit = true; } }
    for (const e of d.events) {
      const a = Cal.alert(e, e.fired); if (!a || a.at > now) continue; const late = now - a.when.getTime(), day = key(a.when) === key(new Date()) ? 'Today' : key(a.when) === key(new Date(now + DAY)) ? 'Tomorrow' : a.when.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
      // Stay quiet about old repeats missed while the PC was off, but do mention one-time ones.
      if (late < DAY || !Cal.rule(e)) this.fire(e.kind === 'birthday' ? `${e.title}’s birthday` : e.title, `${late > 60000 ? 'You missed this: ' : ''}${day}${e.time ? ' at ' + e.time : ''}${e.place ? '\n' + e.place : ''}${e.note ? '\n' + e.note : ''}`, { sound: e.sound, stay: e.stay }); e.fired = now; hit = true;
    }
    if (hit) this.changed(); else this.plan();
  }
  fire(title, body, o = {}) {
    this.fired = { title, body }; const s = this.ctx.settings.data;
    if (Notification.isSupported() && !this.ctx.testDir) { const n = new Notification({ title, body, icon: this.ctx.icon, silent: true, timeoutType: o.stay ? 'never' : 'default' }); n.on('click', () => this.ctx.openPlanner()); n.show(); (this.shown = this.shown || []).push(n); this.shown.splice(0, this.shown.length - 5); }
    this.ctx.ring({ title, body, sound: o.sound !== false && s.ringSound !== 'none', stay: !!(o.stay || s.ringStay) });
  }
  do(what, a = {}) {
    const d = this.d, t = d.timers.find((x) => x.id === a.id), e = d.events.find((x) => x.id === a.id);
    if (what === 'save') { const n = clean({ ...a, fired: Date.now() }), o = next(n, new Date(Date.now() - 60000)); if (o && n.reminders.length && n.reminders.every((m) => o.getTime() - m * 60000 < Date.now())) n.fired = o.getTime() - Math.min(...n.reminders) * 60000 - 1; /* too late for the reminder: say it now */ d.events = [...d.events.filter((x) => x.id !== n.id), n]; }
    if (what === 'remove') d.events = d.events.filter((x) => x.id !== a.id);
    if (what === 'skip' && e && dk(a.date)) e.skip = [...(e.skip || []), a.date];
    if (what === 'tick' && e && dk(a.date)) e.ticked = e.ticked?.includes(a.date) ? e.ticked.filter((x) => x !== a.date) : [...(e.ticked || []), a.date];
    if (what === 'move' && e && dk(a.date)) { e.date = a.date; e.fired = Date.now(); }
    if (what === 'snooze') d.snoozes.push({ title: String(a.title).slice(0, 120), body: String(a.body || '').slice(0, 500), at: Date.now() + Math.max(1, Math.min(10080, +a.minutes || 10)) * 60000, stay: true });
    if (what === 'alarm') { const n = { id: a.id || randomUUID(), time: hm(a.time) || '07:00', days: Array.isArray(a.days) ? a.days.filter((x) => x >= 0 && x < 7) : [], label: String(a.label || '').slice(0, 60), on: a.on !== false, fired: Date.now() }; d.alarms = [...d.alarms.filter((x) => x.id !== n.id), n].sort((x, y) => x.time.localeCompare(y.time)); }
    if (what === 'alarm-drop') d.alarms = d.alarms.filter((x) => x.id !== a.id);
    if (what === 'timer') { const total = Math.max(1, Math.min(8640000, +a.seconds || 0)) * 1000; d.timers.push({ id: randomUUID(), label: String(a.label || '').slice(0, 60), again: !!a.again, total, left: total, end: Date.now() + total }); }
    if (what === 'pause' && t && t.end) { t.left = Math.max(0, t.end - Date.now()); t.end = 0; }
    if (what === 'resume' && t && !t.end) t.end = Date.now() + (t.left || t.total);
    if (what === 'reset' && t) { t.end = 0; t.left = t.total; } if (what === 'more' && t) { if (t.end) t.end += 60000; else t.left += 60000; }
    if (what === 'drop') d.timers = d.timers.filter((x) => x.id !== a.id);
    const w = d.watch;
    if (what === 'watch-go') { if (w.start) { w.sum += Date.now() - w.start; w.start = 0; } else w.start = Date.now(); }
    if (what === 'watch-lap') w.laps.unshift(w.sum + (w.start ? Date.now() - w.start : 0));
    if (what === 'watch-reset') d.watch = { start: 0, sum: 0, laps: [] };
    if (what === 'cities') d.cities = (Array.isArray(a.list) ? a.list : []).filter((z) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } }).slice(0, 12);
    if (what === 'import') { let n = 0; for (const x of ics(String(a.text))) try { d.events.push(clean(x)); n++; } catch {} a.n = n; }
    this.changed(); return { ...this.view(), n: a.n };
  }
  ics() {
    const esc = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), f = (k, t) => k.replaceAll('-', '') + (t ? 'T' + t.replace(':', '') + '00' : ''), W = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], F = { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Browser553//EN', ...this.d.events.flatMap((e) => { const r = Cal.rule(e); return ['BEGIN:VEVENT', 'UID:' + e.id, 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), `DTSTART${e.time ? '' : ';VALUE=DATE'}:${f(e.date, e.time)}`, ...(e.time && e.end ? ['DTEND:' + f(e.date, e.end)] : []), 'SUMMARY:' + esc(e.title), ...(e.note ? ['DESCRIPTION:' + esc(e.note)] : []), ...(e.place ? ['LOCATION:' + esc(e.place)] : []), ...(r ? [`RRULE:FREQ=${F[r.unit]};INTERVAL=${r.every}${r.days?.length ? ';BYDAY=' + r.days.map((x) => W[x]).join() : ''}${r.until ? ';UNTIL=' + f(r.until, '23:59') : ''}`] : []), ...e.reminders.flatMap((m) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title), `TRIGGER:-PT${m}M`, 'END:VALARM']), 'END:VEVENT']; }), 'END:VCALENDAR', ''].join('\r\n');
  }
}
// Reads calendars exported from Google, Outlook or Apple.
function ics(text) {
  const out = [], lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), W = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], un = (s) => s.replace(/\\n/gi, '\n').replace(/\\([\\;,])/g, '$1'); let e = null, al = false;
  const when = (v) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?/.exec(v); if (!m) return ['', '']; if (m[7]) { const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])); return [key(d), String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')]; } return [`${m[1]}-${m[2]}-${m[3]}`, m[4] ? m[4] + ':' + m[5] : '']; };
  for (const l of lines) { const i = l.indexOf(':'), k = l.slice(0, i).split(';')[0].toUpperCase(), v = l.slice(i + 1);
    if (l === 'BEGIN:VEVENT') e = { reminders: [] }; else if (!e) continue; else if (l === 'END:VEVENT') { if (!e.reminders.length) e.reminders = [0]; out.push(e); e = null; } else if (l === 'BEGIN:VALARM') al = true; else if (l === 'END:VALARM') al = false;
    else if (al) { const m = k === 'TRIGGER' && /^-P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(v); if (m) e.reminders.push((+m[1] || 0) * 10080 + (+m[2] || 0) * 1440 + (+m[3] || 0) * 60 + (+m[4] || 0)); }
    else if (k === 'SUMMARY') e.title = un(v); else if (k === 'DESCRIPTION') e.note = un(v); else if (k === 'LOCATION') e.place = un(v); else if (k === 'DTSTART') [e.date, e.time] = when(v); else if (k === 'DTEND') [, e.end] = when(v);
    else if (k === 'RRULE') { const r = Object.fromEntries(v.split(';').map((x) => x.split('='))); e.repeat = { every: +r.INTERVAL || 1, unit: { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[r.FREQ] || 'day', days: (r.BYDAY || '').split(',').map((x) => W.indexOf(x)).filter((x) => x >= 0), until: r.UNTIL ? when(r.UNTIL)[0] : '' }; } }
  return out;
}
module.exports = { Planner, next, key, ics, EMPTY: { events: [], timers: [], alarms: [], snoozes: [], watch: { start: 0, sum: 0, laps: [] }, cities: ['Europe/London', 'America/New_York', 'Asia/Tokyo'] } };
