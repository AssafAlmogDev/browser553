'use strict';
// What the new tab page can joke about: the site you just left, how long you were there, your tabs, a popped out video.
// Kept in memory only and never for private tabs: nothing here is written down or sent.
const { net, powerMonitor } = require('electron'), { isOpen } = require('./pip');
const SITES = [['reddit', /(^|\.)reddit\.com$/], ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/], ['github', /(^|\.)(github\.com|github\.io|gitlab\.com)$/], ['ai', /(^|\.)(chatgpt\.com|claude\.ai|gemini\.google\.com|perplexity\.ai|copilot\.microsoft\.com|deepseek\.com|grok\.com)$/], ['wiki', /(^|\.)wikipedia\.org$/],
  ['stack', /(^|\.)(stackoverflow\.com|stackexchange\.com)$/], ['mail', /^(mail\.google\.com|outlook\.(live|office|office365)\.com|mail\.yahoo\.com|mail\.proton\.me)$/], ['docs', /^(docs|sheets|slides|drive)\.google\.com$/], ['maps', /^(maps\.google\.[a-z.]+|www\.openstreetmap\.org|www\.waze\.com)$/], ['shop', /(^|\.)(amazon\.[a-z.]+|ebay\.[a-z.]+|aliexpress\.com|temu\.com|shein\.com|etsy\.com|walmart\.com|bestbuy\.com|newegg\.com)$/],
  ['stream', /(^|\.)(netflix\.com|disneyplus\.com|primevideo\.com|max\.com|hulu\.com|crunchyroll\.com)$/], ['twitch', /(^|\.)twitch\.tv$/], ['music', /(^|\.)(spotify\.com|soundcloud\.com|music\.apple\.com|deezer\.com)$/], ['x', /(^|\.)(x\.com|twitter\.com|bsky\.app|threads\.(net|com))$/], ['insta', /(^|\.)(instagram\.com|pinterest\.[a-z.]+)$/], ['tiktok', /(^|\.)tiktok\.com$/], ['facebook', /(^|\.)facebook\.com$/],
  ['linkedin', /(^|\.)linkedin\.com$/], ['chat', /(^|\.)(web\.whatsapp\.com|discord\.com|web\.telegram\.org|messenger\.com|slack\.com)$/], ['games', /(^|\.)(steampowered\.com|steamcommunity\.com|epicgames\.com|roblox\.com|chess\.com|lichess\.org)$/], ['design', /(^|\.)(figma\.com|canva\.com)$/], ['learn', /(^|\.)(duolingo\.com|khanacademy\.org|coursera\.org|udemy\.com)$/]];
const hostOf = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.hostname : ''; } catch { return ''; } };
const siteOf = (u) => { const h = hostOf(u); if (!h) return ''; if (/^www\.google\./.test(h) && /^https?:\/\/[^/]+\/maps/.test(u)) return 'maps'; return SITES.find(([, r]) => r.test(h))?.[0] || h; };
const NAMES = { 'chatgpt.com': 'ChatGPT', 'claude.ai': 'Claude', 'gemini.google.com': 'Gemini', 'copilot.microsoft.com': 'Copilot', 'deepseek.com': 'DeepSeek', 'github.com': 'GitHub', 'github.io': 'GitHub', 'gitlab.com': 'GitLab', 'stackoverflow.com': 'Stack Overflow', 'stackexchange.com': 'Stack Exchange', 'mail.google.com': 'Gmail', 'mail.yahoo.com': 'Yahoo Mail', 'mail.proton.me': 'Proton Mail', 'docs.google.com': 'Google Docs', 'sheets.google.com': 'Google Sheets', 'slides.google.com': 'Google Slides', 'drive.google.com': 'Google Drive', 'ebay': 'eBay', 'aliexpress.com': 'AliExpress', 'bestbuy.com': 'Best Buy', 'disneyplus.com': 'Disney+', 'primevideo.com': 'Prime Video', 'soundcloud.com': 'SoundCloud', 'music.apple.com': 'Apple Music', 'x.com': 'X', 'bsky.app': 'Bluesky', 'web.whatsapp.com': 'WhatsApp', 'web.telegram.org': 'Telegram', 'steampowered.com': 'Steam', 'steamcommunity.com': 'Steam', 'epicgames.com': 'Epic Games', 'chess.com': 'Chess.com', 'khanacademy.org': 'Khan Academy' };
// What people call the site.
const nameOf = (u) => { const h = hostOf(u); for (const k of Object.keys(NAMES)) if (h === k || h.endsWith('.' + k) || (!k.includes('.') && h.split('.').includes(k))) return NAMES[k]; const p = h.split('.'), i = p.length > 2 && /^(co|com)$/.test(p.at(-2)) ? p.length - 3 : p.length - 2, s = p[Math.max(0, i)] || ''; return s[0]?.toUpperCase() + s.slice(1); };
const MIN = 60000, known = new Set(SITES.map(([k]) => k)), REST = { from: 45, long: 30, pip: 10, tabs: 60, other: 90, blocked: 180 }, CHANCE = { blocked: 0.2, from: 0.35, long: 0.9, pip: 0.8, tabs: 0.6, other: 0.35 };
class Mood {
  constructor(ctx) { this.ctx = ctx; this.spent = new Map(); this.said = new Map(); this.turn = new Map(); this.opened = []; this.born = Date.now(); this.timer = setInterval(() => this.look(), 30000); this.timer.unref?.(); }
  // Adds the time since the last look to the site that was in front then.
  look(now = Date.now()) {
    const was = this.now, gap = now - (this.at || now); this.at = now; if (was && gap > 0 && gap < 2 * MIN) { let o = this.spent.get(was); if (!o || now - o.last > 10 * MIN) this.spent.set(was, (o = { ms: 0 })); o.ms += gap; o.last = now; }
    for (const [k, o] of this.spent) if (now - o.last > 10 * MIN) this.spent.delete(k);
    const w = [...this.ctx.windows].find((x) => !x.win.isDestroyed() && !x.aiKey && x.win.isFocused()), t = w?.active; this.now = t && !w.isPrivate && !t.priv && this.ctx.settings.data.ntReact && (t.wc?.isCurrentlyAudible() || powerMonitor.getSystemIdleTime() < 300) ? siteOf(t.url) : '';
  }
  // A tab is being opened: remember what was in front of it.
  leave(w, t) { this.look(); const a = w.active, now = Date.now(); if (!a || a === t || w.isPrivate || a.priv || t.priv) return; t.cameFrom = { site: siteOf(a.url), name: nameOf(a.url), at: now, loud: a.wc && !a.wc.isDestroyed() && a.wc.isCurrentlyAudible() ? a : null }; if (/^browser553:\/\/newtab/.test(t.url)) this.opened = [...this.opened.filter((x) => now - x < MIN), now]; }
  async popped(w, from) {
    const open = (t) => Promise.race([isOpen(t.wc).catch(() => false), new Promise((r) => setTimeout(r, 400, false))]), soon = this.ctx.settings.data.autoPip && from?.loud;
    const l = w.tabs.filter((t) => t.wc && !t.wc.isDestroyed() && !t.priv && /^https?:/.test(t.url) && (t === from?.loud || t.autoPipped || t.wc.isCurrentlyAudible())).slice(0, 4);
    for (let i = 0; i < (soon ? 4 : 1); i++) { if ((await Promise.all(l.map(open))).some(Boolean)) return true; if (soon) await new Promise((r) => setTimeout(r, 120)); } return false;
  }
  // The one thing worth a word now, or nothing. The same thing isn't brought up again for a while.
  async now1(w) {
    const t = w.active, d = this.ctx.settings.data; if (!d.ntReact || !t || w.isPrivate || t.priv || !/^browser553:\/\/newtab/.test(t.url)) return null;
    const from = t.cameFrom && Date.now() - t.cameFrom.at < 15000 ? t.cameFrom : null, now = Date.now(), out = [], add = (key, kind, x = {}) => out.push({ key, kind, ...x }), site = from?.site, o = site && this.spent.get(site), mins = o ? Math.floor(o.ms / MIN) : 0, n = w.tabs.length, dl = this.ctx.downloads?.list || [];
    if (mins >= 30) add(known.has(site) ? 'long-' + site : 'long', 'long', { mins });
    if (await this.popped(w, from)) add('pip', 'pip'); if (!net.isOnline()) add('offline', 'other');
    if (this.opened.filter((x) => now - x < MIN).length >= 5) add('spree', 'other', { n: this.opened.length });
    if (n >= 100) add('tabs100', 'tabs', { n }); else if (n >= 50) add('tabs50', 'tabs', { n }); else if (n >= 30) add('tabs30', 'tabs', { n });
    if (known.has(site)) add('from-' + site, 'from');
    if (dl.some((x) => x.state === 'progressing' && !x.secret)) add('loading', 'other'); else if (dl.some((x) => x.state === 'completed' && !x.secret && x.item && now - x.at < 3 * MIN)) add('loaded', 'other');
    if (from?.loud && !out.some((x) => x.key === 'pip')) add('sound', 'other'); if (w.panesShown?.()) add('split', 'other');
    if ([...this.ctx.windows].filter((x) => !x.isPrivate).length >= 3) add('windows', 'other'); if ((w.closedAt || []).filter((x) => now - x < 2 * MIN).length >= 8) add('cleaned', 'other');
    if (now - this.born > 5 * 60 * MIN) add('hours', 'other', { n: Math.floor((now - this.born) / 60 / MIN) }); if (powerMonitor.isOnBatteryPower()) add('battery', 'other'); if (n === 1 && !from && now - this.born > 2 * MIN) add('alone', 'other');
    const b = this.ctx.adTotals?.data; if (b && b.ads >= 50 && b.trackers >= 50) add('blocked', 'blocked', { ads: b.ads, trackers: b.trackers });
    const pick = out.find((x) => now - (this.said.get(x.key) || 0) > REST[x.kind] * MIN && Math.random() < CHANCE[x.kind]); if (!pick) return null;
    this.said.set(pick.key, now); const turn = this.turn.get(pick.key) ?? Math.floor(Math.random() * 50); this.turn.set(pick.key, turn + 1); return { key: pick.key, n: pick.n || 0, mins: pick.mins || 0, site: known.has(site) ? from.name : '', ads: pick.ads, trackers: pick.trackers, turn };
  }
}
// Which days are the weekend (0 is Sunday). Windows names a place for its clock, such as Europe/Moscow, and that place has a country.
const OWN = { BD: [5, 6], IN: [6, 0] }, DAYS = { 'sat-sun': [6, 0], 'fri-sat': [5, 6], 'thu-fri': [4, 5], fri: [5], sat: [6], sun: [0] }; let found = {};
const weekendOf = (c) => { if (OWN[c]) return OWN[c]; try { const l = new Intl.Locale('und-' + c), w = (l.getWeekInfo ? l.getWeekInfo() : l.weekInfo).weekend.map((x) => x % 7); return w.length ? w : [6, 0]; } catch { return [6, 0]; } };
const countryOf = (zone, loc) => { if (/Jerusalem|Tel_Aviv/.test(zone)) return 'IL'; const has = (c) => { try { return (new Intl.Locale('und-' + c).getTimeZones() || []).includes(zone); } catch { return false; } }; if (loc && has(loc)) return loc; for (let i = 0; i < 676; i++) { const c = String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26)); if (has(c)) return c; } return loc; };
const weekend = (set, loc) => { if (DAYS[set]) return DAYS[set]; const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return (found[z] ||= weekendOf(countryOf(z, loc))); };
module.exports = { Mood, SITES, siteOf, nameOf, weekend, weekendOf, countryOf, DAYS };
