'use strict';
// Tab groups: a name and a colour around some tabs. Nothing is ever grouped unless you, or an AI you allowed, ask for it.
const { Menu } = require('electron');
const COLORS = { blue: '#4c8dff', green: '#35a66a', yellow: '#d9a514', orange: '#ee7f2d', red: '#e0525a', pink: '#dd5fa5', purple: '#9160e8', grey: '#858b96' }, NAMES = Object.keys(COLORS);
const isWeb = (u) => /^https?:/i.test(u || ''), clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
// What a website is about, for sorting without an AI. Everything else is sorted by its own address.
const KINDS = [
  ['Video and music', /(^|\.)(youtube|youtu|vimeo|twitch|netflix|spotify|soundcloud|disneyplus|dailymotion|primevideo|music\.\w+)\./],
  ['Mail and chat', /^(mail|outlook|web\.whatsapp|web\.telegram|messages|chat\.google|teams|calendar)\.|(^|\.)(gmail|proton|slack|discord|messenger|telegram|whatsapp)\./],
  ['Social', /(^|\.)(facebook|instagram|x|twitter|reddit|tiktok|linkedin|pinterest|threads|bsky)\.(com|net|app)$/],
  ['Code', /(^|\.)(github|gitlab|bitbucket|stackoverflow|npmjs|pypi|codepen|replit|developer\.mozilla|huggingface)\.|^localhost$|^127\./],
  ['Documents', /^(docs|drive|sheets|slides|onedrive)\.|(^|\.)(notion|dropbox|overleaf|office)\./],
  ['Shopping', /(^|\.)(amazon|ebay|aliexpress|etsy|walmart|shein|temu|ikea|bestbuy|ksp|zap|ivory|bug)\.|(^|\.)(shop|store)\./],
  ['Maps and travel', /^maps\.|(^|\.)(booking|airbnb|skyscanner|tripadvisor|waze|expedia)\./],
  ['AI', /(^|\.)(chatgpt|openai|claude|gemini|perplexity|copilot|deepseek|mistral)\./],
  ['Reading', /(^|\.)(wikipedia|bbc|cnn|nytimes|ynet|haaretz|theguardian|medium|reuters)\./],
];
// news.bbc.co.uk → bbc.co.uk, and its name Bbc.
const domain = (h) => { if (/^[\d.]+$|^\[|^localhost$/.test(h)) return h; const p = h.replace(/^www\./, '').split('.'); return p.slice(Math.max(0, p.length > 2 && p.at(-2).length <= 3 ? p.length - 3 : p.length - 2)).join('.'); }, siteName = (d) => { if (/^[\d.]+$|^\[|^localhost$/.test(d)) return 'My own pages'; const n = d.split('.')[0]; return n[0].toUpperCase() + n.slice(1); };
const kindOf = (t) => { let h; try { h = new URL(t.shownUrl || t.url).hostname; } catch { return null; } if (!h) return null; return { host: domain(h), kind: KINDS.find(([, re]) => re.test(h))?.[0] || (/\/search\b|[?&]q=/.test(t.shownUrl) ? 'Searches' : null) }; };

const parts = {
  group(id) { return this.groups.find((g) => g.id === id) || null; },
  // Puts tabs in a group. A name that already exists in this window is used again.
  groupTabs(tabs, { name = '', color, id } = {}) {
    tabs = tabs.filter((t) => this.tabs.includes(t)); if (!tabs.length) return null; name = clean(name);
    let g = id ? this.group(id) : name ? this.groups.find((x) => x.name.toLowerCase() === name.toLowerCase()) : null;
    if (!g) { const used = this.groups.map((x) => x.color); g = { id: Math.max(0, ...this.groups.map((x) => x.id)) + 1, name, color: NAMES.includes(color) ? color : NAMES.find((c) => !used.includes(c)) || NAMES[this.groups.length % NAMES.length], folded: false }; this.groups.push(g); } else if (NAMES.includes(color)) g.color = color;
    for (const t of tabs) { t.pinned = false; t.group = g.id; } this.tidyGroups(); return g;
  },
  ungroup(tabs) { for (const t of tabs) t.group = null; this.tidyGroups(); },
  editGroup(id, o = {}) { const g = this.group(id); if (!g) return; if (o.name != null) g.name = clean(o.name); if (NAMES.includes(o.color)) g.color = o.color; if (o.folded != null) g.folded = !!o.folded; this.tidyGroups(); },
  // Tabs of one group always stand together, after the pinned ones. A group without tabs is gone.
  tidyGroups() {
    if (this.loading) return; // while a window is being put back together
    const out = [], had = new Set(), pins = this.tabs.filter((t) => t.pinned); for (const t of pins) t.group = null;
    for (const t of this.tabs) { if (t.pinned || had.has(t)) continue; for (const x of t.group ? this.tabs.filter((y) => y.group === t.group) : [t]) { had.add(x); out.push(x); } }
    this.tabs.splice(0, this.tabs.length, ...pins, ...out); this.groups = this.groups.filter((g) => this.tabs.some((t) => t.group === g.id)); for (const t of this.tabs) if (t.group && !this.group(t.group)) t.group = null; this.changed(); this.ctx.saveSession();
  },
  // Sorts by what the websites are for. A tab that is alone in its kind stays loose.
  sortTabs() {
    const free = this.tabs.filter((t) => !t.pinned && !t.group && isWeb(t.shownUrl)), by = new Map(), put = (k, t) => by.set(k, [...(by.get(k) || []), t]); let n = 0; const info = new Map(free.map((t) => [t, kindOf(t)])), hosts = {}; for (const x of info.values()) if (x) hosts[x.host] = (hosts[x.host] || 0) + 1;
    const same = {}; for (const d of Object.keys(hosts)) (same[siteName(d)] = same[siteName(d)] || []).push(d); const call = (d) => (same[siteName(d)].length > 1 ? d : siteName(d)); for (const [t, x] of info) if (x) put(hosts[x.host] >= 3 || !x.kind ? call(x.host) : x.kind, t); for (const [name, l] of by) if (l.length > 1 || this.groups.some((g) => g.name === name)) { this.groupTabs(l, { name }); n += l.length; }
    return { tabs: n, groups: [...by].filter(([, l]) => l.length > 1).map(([name, l]) => ({ name, tabs: l.map((t) => t.title) })) };
  },
  sleepGroup(id) { for (const t of this.tabs) if (t.group === id && !this.shown(t) && !t.asleep) t.sleep(true); },
  closeGroup(id) { for (const t of this.tabs.filter((x) => x.group === id)) this.removeTab(t); },
  groupMenu(t) {
    const others = this.groups.filter((g) => g.id !== t.group);
    return [{ label: 'New group with this tab', click: () => this.newGroup([t]) }, ...others.map((g) => ({ label: 'Move to ' + (g.name || 'the ' + g.color + ' group').replace(/&/g, '&&'), click: () => this.groupTabs([t], { id: g.id }) })), ...(t.group ? [{ label: 'Take out of the group', click: () => this.ungroup([t]) }] : []), { type: 'separator' }, { label: 'Sort all my tabs into groups', click: () => this.sorted() }, ...(this.groups.length ? [{ label: 'Remove all groups (tabs stay)', click: () => this.ungroup([...this.tabs]) }] : [])];
  },
  sorted() { const r = this.sortTabs(); this.send('toast', r.tabs ? `${r.tabs} tabs sorted into groups` : 'Nothing to sort: every tab is about something else'); return r; },
  newGroup(tabs) { const g = this.groupTabs(tabs); if (g) setTimeout(() => this.pop('group', { ...g, fresh: true }), 120); return g; },
  groupChipMenu(id) {
    const g = this.group(id); if (!g) return; const n = this.tabs.filter((t) => t.group === id);
    Menu.buildFromTemplate([{ label: 'Name and colour…', click: () => this.pop('group', { ...g }) }, { label: g.folded ? 'Unfold' : 'Fold', click: () => this.editGroup(id, { folded: !g.folded }) }, { label: 'New tab in this group', click: () => { this.editGroup(id, { folded: false }); this.addTab({ after: n.at(-1), group: id }); } }, { label: 'Put these tabs to sleep', click: () => this.sleepGroup(id) }, { type: 'separator' }, { label: 'Remove the group (tabs stay)', click: () => this.ungroup(n) }, { label: `Close ${n.length} tab${n.length > 1 ? 's' : ''}`, click: () => this.closeGroup(id) }]).popup({ window: this.win });
  },
};
module.exports = { parts, COLORS, NAMES };
