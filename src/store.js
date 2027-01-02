'use strict';
// Everything Browser553 remembers: settings, bookmarks, session, history, passwords.
const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');
const { DatabaseSync } = require('node:sqlite');

const file = (name) => path.join(app.getPath('userData'), name);

class JsonFile {
  constructor(name, defaults) {
    this.path = file(name);
    this.data = defaults;
    try {
      const text = fs.readFileSync(this.path, 'utf8'), saved = JSON.parse(text); this.was = text;
      this.data = Array.isArray(defaults) ? saved : { ...defaults, ...saved };
      for (const k of ['buttons', 'reader']) if (defaults[k]) this.data[k] = { ...defaults[k], ...this.data[k] };
    } catch (e) {
      // Keep a damaged file for recovery instead of overwriting it.
      if (e.code !== 'ENOENT') { try { fs.copyFileSync(this.path, this.path + '.damaged'); } catch {} }
    }
  }
  save() {
    if (!this.timer) this.timer = setTimeout(() => this.write().catch(() => this.flush()), 400);
  }
  // Saving while you browse: the disk works in the background, and nothing is written when nothing changed.
  async write() { this.busy = true; try { await this.put(); } finally { this.busy = false; } }
  async put() {
    this.timer = null; const text = JSON.stringify(this.data), turn = this.turn = (this.turn || 0) + 1; if (text === this.was) return;
    const tmp = `${this.path}.${turn % 2}.tmp`; await fs.promises.writeFile(tmp, text); if (turn !== this.turn) return fs.promises.rm(tmp, { force: true });
    fs.renameSync(tmp, this.path); this.was = text;
  }
  flush() {
    clearTimeout(this.timer);
    this.timer = null; this.turn = (this.turn || 0) + 1;
    const tmp = this.path + '.tmp', text = JSON.stringify(this.data); if (text === this.was && fs.existsSync(this.path)) return;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, this.path); this.was = text;
  }
}

const DEFAULTS = {
  theme: 'event-horizon',
  customThemes: [],
  tabs: 'top',            // top | side
  radius: 14,
  compact: false,
  animations: true,
  font: 'system',
  shape: 'pill',          // pill | attached | box | line
  effect: 'none',
  bookmarksBar: true,
  pattern: 'stars',
  name: '',
  night: { on: false, level: 35, warm: 30, auto: false, from: '21:00', to: '07:00' },
  siteLook: 'off',        // websites in your own style: off | colours | pattern
  siteLookOff: [],        // websites that keep their own
  darkSites: 'theme',     // theme | light | dark
  search: 'google',
  engines: [],            // your own: { id, name, url } with %s where the words go
  sites: [],              // recognised sites: { id, name, alias, url, complete }
  restore: true,
  sleepMinutes: 15,
  freeze: true,
  shareSites: false,
  adblock: 'strong',      // off | standard | strong
  adblockOff: [],
  adAllow: [],            // { site, host }: this one company may load on this one site
  adLists: [],
  hidden: [],             // page parts you chose to hide: { host, sel }
  fingerprint: true,
  fingerprintOff: [],
  block3p: true,
  cookies3pOn: [],
  cookiesForget: [],      // sites whose cookies are deleted on exit
  cookiesForgetAll: false,
  streamLogins: [],       // sites whose sign-in the stream player may use
  cookiesKeep: [],        // kept even when all others are forgotten
  cookiesBlock: [],       // sites that may not make cookies at all
  privateWas: null,
  historyWas: -1,
  cleanLinks: true,
  gpc: true,
  httpsOnly: true,
  httpWarn: true,         // warn before a page without encryption
  certTrusted: {},        // sites you open although their certificate is wrong: host → the exact certificate you agreed to
  httpTrusted: [],        // sites where you turned that warning off
  dns: 'cloudflare',
  ip: 'direct',           // direct | tor | proxy
  proxy: '',
  historyDays: -1,       // 0 = never save, -1 = forever
  historyNever: [],
  parts: 6,
  torrentUpload: 200,
  torrentOk: false,
  hiddenExts: [],
  offExts: [],
  autoPip: true,
  pipButton: true,
  savePasswords: true,
  shortcuts: null,
  welcomed: false,
  introSeen: false,
  aiSideOpen: false,
  aiSideWidth: 380,
  aiPage: true,           // the AI beside the page gets the page you look at
  trTo: 'auto',           // the language pages are translated to
  trAuto: 'ask',          // off | ask | always
  trSites: [],            // always translated
  trKnow: ['en'],         // languages you read yourself
  slowTell: true,
  updateMode: 'tell',     // auto: download by itself | tell: a red dot and a short popup | off
  updateInstall: 'ask',   // ask | close: when you close the browser
  updateEvery: 1,         // hours
  updateSecs: 10,         // how long the popup stays, 0 = until you close it
  updateNotes: true,
  updateHello: true,
  ntRandom: 'off',        // off | patterns | all
  ntHelp: true,           // the introduction and bring-your-data buttons on a new tab
  // --- window and toolbar ---
  buttons: { pip: true, sound: true, clock: true, split: true, reader: true, tools: true, stats: false, palette: false, home: false, mask: false, puzzle: true, dl: true, named: true, star: true, cookie: true, shield: true, aiside: true, translate: true },
  uiSize: 100,            // percent
  tabWidth: 216,
  tabClose: 'hover',      // hover | always | never
  tabPlace: 'end',        // end | next
  tabCard: true,
  tabIconsOnly: false,
  tabWheel: true,
  tabDouble: 'new',       // what a double click on the empty tab bar does
  sideWidth: 228,
  lastTab: 'close',       // close | newtab
  progress: true,
  uiCss: '',              // your own styling for Browser553
  siteCss: [],            // your own styling for websites: { host, css }
  // --- start and new tab ---
  startup: 'restore',     // restore | newtab | pages
  startPages: [],
  homePage: '',
  newTabPage: '',
  ntHole: true,
  ntGreeting: true,
  ntReact: true,          // new tabs joke about what you are doing
  weekend: 'auto',        // auto | sat-sun | fri-sat | thu-fri | fri | sat | sun
  greetings: 'mix',       // mix | mine | plain
  myGreetings: [],
  ntClock: 'off',         // off | digital | big
  ntSeconds: false,
  ntSearch: true,
  ntTiles: 8,
  ntColumns: 4,
  ntEvents: true,
  ntNote: false,
  ntNoteText: '',
  ntBack: '',             // a picture as a data address
  ntDim: 25,
  // --- websites ---
  defaultZoom: 100,
  minFont: 0,
  smooth: true,
  spell: true,
  menuHide: [],           // parts of the right-click menu you don't want
  protectedIn: 'auto',    // auto | edge | chrome | brave | off
  protectedApp: true,
  protectedMore: [],
  protectedNever: [],
  ytHeal: true,
  permDefaults: {},       // permission: 'block' to never ask
  keys: {},               // action: shortcut
  devExts: [],            // extension folders you added yourself
  splitMode: 'row',
  splitGap: 8,
  // --- downloads ---
  downloadDir: '',
  downloadDirs: {},
  downloadAsk: true,
  asksWhere: false,
  uploadPanel: true,      // Browser553's own window when a site asks for a file
  ownCtrlK: ['chatgpt.com', 'claude.ai', 'github.com', 'notion.so', 'discord.com', 'slack.com'],
  downloadSort: false,
  downloadTwice: true,
  downloadUnzip: false,   // unpack archives when they are done, and remove the archive
  downloadLimit: 0,       // KB per second, 0 = no limit
  downloadOpen: false,
  // --- calendar ---
  calReminders: [0],
  calWeekStart: 'auto',
  calWeeks: false,
  calAllDay: '09:00',
  cal24: 'auto',
  ringSound: 'chime',     // none | chime | bell | digital | soft | urgent
  ringVolume: 60,
  ringStay: false,
  snooze: 10,
  // --- reader ---
  reader: { size: 19, width: 720, line: 1.7, font: 'serif', look: 'theme', voice: '', speed: 1, pictures: true },
  // --- prices ---
  priceRegion: 'auto',
  priceMoney: 'auto',
  priceHours: 6,
  priceShops: [],
  priceOff: [],           // shops left out, by name
  priceFrom: 'all',       // all, or a country: IL, US, …
  priceLang: '',          // only offers in this language: he, en, …
  priceWeb: true,         // also look in shops found on the web
  couponVotes: {},
  // --- tools and this PC ---
  toolOrder: [],
  toolHide: [],
  background: false,      // keep running for reminders when the window is closed
  startWithWindows: false,
  mcp: 'off',             // off | read | control
  mcpPort: 5553,
  mcpToken: '',
  mcpNever: [],
  mcpShow: 'front',       // front | split | back
  mcpAsk: 'risky',        // risky | always | never
  mcpPace: 600,
  mcpHuman: true,         // the AI's mouse, scrolling and typing move smoothly
  // The AI that runs on this PC
  aiModel: null,          // { source, model }
  aiFiles: [],            // model files you added
  aiServers: [],          // other AI apps, on this PC or your own network
  aiModelDir: '',         // where downloaded models go
  aiDir: '',              // the only folder the AI may use for files
  aiPromptOn: true,
  aiPrompt: '',           // empty = the usual one
  aiRules: [],
  aiCan: ['web', 'tools', 'files', 'visual'], // also: commands, agents
  aiThink: false,
  aiContext: 8192,
  aiTemp: 0.4,
  aiSteps: 30,
  aiGpu: true,
  aiKeep: true,           // keep chats, encrypted
  aiOutside: false,       // may use a licensed browser for Spotify and similar
  aiBounds: null,
  backupEvery: 0,         // days, 0 = off
  backupDir: '',
  backupPass: '',         // encrypted by Windows
  backupModels: false,    // also the AI models, which are very big
  backupLast: 0,
};

const SEARCH = {
  google: ['Google', 'https://www.google.com/search?q='],
  brave: ['Brave Search', 'https://search.brave.com/search?q='],
  duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/?q='],
  bing: ['Bing', 'https://www.bing.com/search?q='],
  ecosia: ['Ecosia', 'https://www.ecosia.org/search?q='],
  startpage: ['Startpage', 'https://www.startpage.com/sp/search?query='],
  qwant: ['Qwant', 'https://www.qwant.com/?q='],
  yahoo: ['Yahoo', 'https://search.yahoo.com/search?p='],
  mojeek: ['Mojeek', 'https://www.mojeek.com/search?q='],
  perplexity: ['Perplexity', 'https://www.perplexity.ai/search?q='],
  wikipedia: ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search='],
  youtube: ['YouTube', 'https://www.youtube.com/results?search_query='],
};

class History {
  constructor() {
    this.db = new DatabaseSync(file('history.db'));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS pages(url TEXT PRIMARY KEY, title TEXT, visits INTEGER DEFAULT 1, last INTEGER, icon TEXT);
      CREATE INDEX IF NOT EXISTS pages_last ON pages(last);`);
    this.q = {
      visit: this.db.prepare(`INSERT INTO pages(url,title,visits,last) VALUES(?,?,1,?)
        ON CONFLICT(url) DO UPDATE SET visits=visits+1, last=excluded.last`),
      merge: this.db.prepare(`INSERT INTO pages(url,title,visits,last) VALUES(?,?,?,?)
        ON CONFLICT(url) DO UPDATE SET visits=max(visits,excluded.visits), last=max(last,excluded.last)`),
      title: this.db.prepare('UPDATE pages SET title=? WHERE url=?'),
      icon: this.db.prepare('UPDATE pages SET icon=? WHERE url=?'),
      find: this.db.prepare(`SELECT url,title,visits,last,icon FROM pages
        WHERE url LIKE ? ESCAPE '\\' OR title LIKE ? ESCAPE '\\' ORDER BY visits*1.0/(1+(?-last)/864000000.0) DESC LIMIT ?`),
      recent: this.db.prepare(`SELECT url,title,visits,last,icon FROM pages
        WHERE url LIKE ? ESCAPE '\\' OR title LIKE ? ESCAPE '\\' ORDER BY last DESC LIMIT ? OFFSET ?`),
      top: this.db.prepare('SELECT url,title,visits,icon FROM pages ORDER BY visits DESC LIMIT 300'),
      del: this.db.prepare('DELETE FROM pages WHERE url=?'),
    };
  }
  like(s) { return '%' + String(s).replace(/[\\%_]/g, '\\$&') + '%'; }
  visit(url, title) { this.q.visit.run(url, title || '', Date.now()); }
  setTitle(url, title) { this.q.title.run(title, url); }
  setIcon(url, icon) { if (icon.length < 2000) this.q.icon.run(icon, url); }
  find(s, n = 6) { return this.q.find.all(this.like(s), this.like(s), Date.now(), n); }
  recent(s = '', offset = 0) { return this.q.recent.all(this.like(s), this.like(s), 100, offset); }
  top(n = 8) {
    // One tile per website, best page first.
    const seen = new Set(), out = [];
    for (const p of this.q.top.all()) {
      let u; try { u = new URL(p.url); } catch { continue; }
      if (seen.has(u.hostname)) continue;
      seen.add(u.hostname);
      out.push({ url: u.origin + '/', title: u.hostname.replace(/^www\./, ''), icon: p.icon });
      if (out.length >= n) break;
    }
    return out;
  }
  iconFor(host) { const r = this.db.prepare("SELECT icon FROM pages WHERE url LIKE ? ESCAPE '\\' AND icon IS NOT NULL ORDER BY last DESC LIMIT 1").get('%://' + host.replace(/[\\%_]/g, '\\$&') + '/%'); return r ? r.icon : null; }
  merge(rows) {
    this.db.exec('BEGIN');
    try { for (const r of rows) this.q.merge.run(r.url, r.title || '', r.visits || 1, r.last || 0); this.db.exec('COMMIT'); }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  remove(urls) { for (const u of [].concat(urls)) this.q.del.run(u); }
  since(ms) { this.db.prepare('DELETE FROM pages WHERE last>=?').run(Date.now() - ms); }
  olderThan(days) { if (days >= 0) this.db.prepare('DELETE FROM pages WHERE last<?').run(Date.now() - days * 86400e3); }
  site(host) {
    const all = this.db.prepare("SELECT url FROM pages WHERE url LIKE ? ESCAPE '\\'").all(this.like(host)).map((r) => r.url);
    const hit = all.filter((u) => { try { const h = new URL(u).hostname; return h === host || h.endsWith('.' + host); } catch { return false; } });
    this.remove(hit); return hit.length;
  }
  count() { return this.db.prepare('SELECT count(*) AS n FROM pages').get().n; }
  clear() { this.db.exec('DELETE FROM pages; VACUUM;'); }
}

// Passwords are encrypted with Windows' own per-user protection (DPAPI).
class Vault {
  constructor() {
    this.path = file('vault.bin');
    this.items = null;
  }
  load() {
    if (this.items) return this.items;
    if (!fs.existsSync(this.path)) return (this.items = []);
    // A decrypt failure must throw: treating it as empty would overwrite the vault on next save.
    return (this.items = JSON.parse(safeStorage.decryptString(fs.readFileSync(this.path))));
  }
  save() {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows encryption is unavailable, so passwords were not saved.');
    fs.writeFileSync(this.path + '.tmp', safeStorage.encryptString(JSON.stringify(this.items)));
    fs.renameSync(this.path + '.tmp', this.path);
  }
  forOrigin(origin) { return this.load().filter((p) => p.origin === origin); }
  put(origin, username, password) {
    const hit = this.load().find((p) => p.origin === origin && p.username === username);
    if (hit) hit.password = password;
    else this.items.push({ id: require('crypto').randomUUID(), origin, username, password });
  }
  remove(id) { this.items = this.load().filter((p) => p.id !== id); this.save(); }
}

module.exports = { JsonFile, History, Vault, DEFAULTS, SEARCH, file };
