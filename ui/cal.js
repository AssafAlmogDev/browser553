// Calendar rules, shared by the reminders in the background and the calendar on screen.
(function (root) {
  const pad = (n) => String(n).padStart(2, '0'), key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, day = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const UNIT = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }, nDays = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  const rule = (e) => (e.kind === 'birthday' ? { every: 1, unit: 'year' } : !e.repeat || e.repeat === 'none' ? null : typeof e.repeat === 'string' ? { every: 1, unit: UNIT[e.repeat] || 'day' } : e.repeat);
  const reminders = (e) => (Array.isArray(e.reminders) ? e.reminders : [e.before || 0]);
  // Does the event fall on this day?
  function on(e, k) {
    if (k < e.date || (e.skip && e.skip.includes(k))) return false; const r = rule(e); if (k === e.date) return !(r && r.unit === 'week' && r.days && r.days.length && !r.days.includes(day(k).getDay()));
    if (!r || (r.until && k > r.until)) return !r && !!e.endDate && k <= e.endDate; const a = day(e.date), b = day(k), n = Math.max(1, r.every || 1), last = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate(), same = b.getDate() === Math.min(a.getDate(), last), months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    if (r.unit === 'day') return nDays(a, b) % n === 0;
    if (r.unit === 'week') { const w0 = new Date(a.getFullYear(), a.getMonth(), a.getDate() - a.getDay()), w = Math.floor(nDays(w0, b) / 7); return w % n === 0 && (r.days && r.days.length ? r.days.includes(b.getDay()) : a.getDay() === b.getDay()); }
    if (r.unit === 'month') return same && months % n === 0; return same && months % (12 * n) === 0;
  }
  const at = (k, time) => { const d = day(k), [h, m] = (time || root.B553_ALLDAY || '09:00').split(':').map(Number); d.setHours(h, m); return d; };
  // The first time it happens at or after `from`.
  function next(e, from) {
    const r = rule(e); if (!r) { const d = at(e.date, e.time); return d >= from ? d : null; }
    let d = day(key(from) < e.date ? e.date : key(from)); for (let i = 0; i < 4200; i++) { const k = key(d); if (r.until && k > r.until) return null; if (on(e, k) && (!e.endDate || r)) { const t = at(k, e.time); if (t >= from) return t; } d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); } return null;
  }
  // The next reminder after the moment `t`.
  function alert(e, t) { let best = null; for (const m of reminders(e)) { const o = next(e, new Date(t + m * 60000 + 1)); if (o) { const w = o.getTime() - m * 60000; if (!best || w < best.at) best = { at: w, when: o, before: m }; } } return best; }
  const ago = (m) => (m === 0 ? 'when it starts' : m % 10080 === 0 ? m / 10080 + (m === 10080 ? ' week' : ' weeks') + ' before' : m % 1440 === 0 ? m / 1440 + (m === 1440 ? ' day' : ' days') + ' before' : m % 60 === 0 ? m / 60 + (m === 60 ? ' hour' : ' hours') + ' before' : m + ' min before');
  function say(e) { const r = rule(e); if (!r || e.kind === 'birthday') return ''; const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; return 'every ' + (r.every > 1 ? r.every + ' ' + r.unit + 's' : r.unit) + (r.unit === 'week' && r.days && r.days.length ? ' on ' + r.days.map((d) => D[d]).join(', ') : '') + (r.until ? ' until ' + r.until : ''); }
  // "Dentist tomorrow 17:00 remind 30m", "gym every monday 7pm", "Mia birthday 4 may"
  function read(text, now = new Date()) {
    let s = ' ' + text.trim() + ' '; const e = { kind: 'event', time: '', reminders: null }, cut = (re, fn) => { s = s.replace(re, (...m) => { fn(m); return ' '; }); }, D = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']; let d = new Date(now.getFullYear(), now.getMonth(), now.getDate()), given = false;
    const plus = (n) => { d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); given = true; }, mins = (n, u) => Math.round(n * ({ m: 1, h: 60, d: 1440, w: 10080 }[u[0].toLowerCase()] || 1));
    cut(/\s(?:remind(?: me)?|alert)\s+(\d+(?:\.\d+)?)\s*(minutes?|mins?|m|hours?|h|days?|d|weeks?|w)(?:\s+before)?(?=\s)/i, (m) => { e.reminders = [mins(+m[1], m[2])]; });
    if (/\bbirthday\b/i.test(s)) { e.kind = 'birthday'; cut(/(?:'s|’s)?\s+birthday(?=\s)/i, () => {}); } if (/^\s*remind(?: me)?(?: to)?\s/i.test(s)) { e.kind = 'reminder'; s = s.replace(/^\s*remind(?: me)?(?: to)?\s/i, ' '); }
    cut(/\s(?:at\s+)?(\d{1,2}):(\d\d)\s*(am|pm)?(?=\s)/i, (m) => { let hh = +m[1] % 24; if (m[3]) hh = (hh % 12) + (/pm/i.test(m[3]) ? 12 : 0); e.time = pad(hh) + ':' + m[2]; }); if (!e.time) cut(/\s(?:at\s+)?(\d{1,2})\s*(am|pm)(?=\s)/i, (m) => { e.time = pad((+m[1] % 12) + (/pm/i.test(m[2]) ? 12 : 0)) + ':00'; }); if (!e.time) cut(/\sat\s+(\d{1,2})(?=\s)/i, (m) => { if (+m[1] < 24) e.time = pad(+m[1]) + ':00'; });
    cut(/\severy\s+(\d+)?\s*(day|week|month|year)s?(?=\s)/i, (m) => { e.repeat = { every: +m[1] || 1, unit: m[2].toLowerCase() }; }); cut(/\severy\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*(?=\s)/i, (m) => { const w = D.indexOf(m[1].toLowerCase()); e.repeat = { every: 1, unit: 'week', days: [w] }; plus((w - d.getDay() + 7) % 7); });
    cut(/\sin\s+(\d+)\s*(minutes?|mins?|hours?|h|days?|weeks?)(?=\s)/i, (m) => { const t = new Date(now.getTime() + mins(+m[1], m[2]) * 60000); d = new Date(t.getFullYear(), t.getMonth(), t.getDate()); given = true; if (/^[mh]/i.test(m[2])) e.time = pad(t.getHours()) + ':' + pad(t.getMinutes()); });
    cut(/\stoday(?=\s)/i, () => plus(0)); cut(/\stomorrow(?=\s)/i, () => plus(1)); cut(/\s(?:on\s+)?(\d{4})-(\d\d)-(\d\d)(?=\s)/, (m) => { d = new Date(+m[1], +m[2] - 1, +m[3]); given = true; });
    const md = (dd, mm) => { d = new Date(now.getFullYear(), mm, dd); if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d.setFullYear(d.getFullYear() + 1); given = true; }; cut(/\s(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?=\s)/i, (m) => md(+m[1], M.indexOf(m[2].toLowerCase()))); if (!given) cut(/\s(?:on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?=\s)/i, (m) => md(+m[2], M.indexOf(m[1].toLowerCase()))); if (!given) cut(/\s(?:on\s+)?(\d{1,2})[/.](\d{1,2})(?=\s)/, (m) => { if (+m[2] <= 12) md(+m[1], +m[2] - 1); });
    if (!given) cut(/\s(?:on\s+|next\s+)?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|sday|nesday|rsday|urday)?(?=\s)/i, (m) => plus((D.indexOf(m[1].slice(0, 3).toLowerCase()) - d.getDay() + 7) % 7 || 7));
    if (!given && e.time && at(key(d), e.time) < now) plus(1); e.date = key(d); e.title = s.replace(/\s+/g, ' ').trim(); return e;
  }
  const out = { on, next, alert, key, day, rule, reminders, say, ago, read, at }; if (typeof module !== 'undefined') module.exports = out; else root.Cal = out;
})(typeof window !== 'undefined' ? window : globalThis);
