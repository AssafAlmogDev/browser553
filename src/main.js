'use strict';
const fs = require('fs');
const path = require('path');
const { nativeImage, Notification, app, protocol, session, net, ipcMain, dialog, shell, clipboard, nativeTheme, BrowserWindow, Menu, desktopCapturer, systemPreferences, webContents } = require('electron');
const { ElectronChromeExtensions } = require('electron-chrome-extensions');
const { JsonFile, History, Vault, DEFAULTS, SEARCH, file } = require('./store');
const { Browser553Window, earlyWindow, isInternal, isWeb } = require('./window');
const { NAMES } = require('./groups');
const { nightNow, nightCSS } = require('./night'), { siteLook } = require('./sitelook');
const { frame, NEXT, hasNext } = require('./pipframe'), { pip } = require('./pip'), { Mood, weekend, DAYS: WEEKENDS } = require('./mood');
const importer = require('./importer');
const privacy = require('./privacy');
const { Tor, proxyFor } = require('./tor');
const { Torrents } = require('./torrents');
const { Downloads } = require('./downloads');
const { Planner, EMPTY } = require('./planner');
const { Icons } = require('./icons'), { Files, kindOf, untar } = require('./files'), { Docs } = require('./docs'), { Prices, COUNTRIES, LANGS } = require('./prices'), { Mcp } = require('./mcp');
const protect = require('./protect'), more = require('./more'), system = require('./system');
const Themes = require('../ui/themes');

const UI = path.join(__dirname, '../ui');
const PARTITION = 'persist:browser553';
const HOME = 'browser553://newtab/';

app.setName('Browser553');
let blocked = false;
if (process.env.BROWSER553_DATA) app.setPath('userData', process.env.BROWSER553_DATA);
else {
  // The browser used to be called Mallow. Bring that profile along once.
  const base = process.env.BROWSER553_APPDATA || app.getPath('appData'), now = path.join(base, 'Browser553'), old = path.join(base, 'Mal' + 'low');
  try {
    if (!fs.existsSync(path.join(now, 'settings.json')) && fs.existsSync(path.join(old, 'settings.json'))) {
      if (fs.existsSync(now)) fs.renameSync(now, now + '-empty-' + Date.now());
      fs.renameSync(old, now);
    }
    const p = path.join(now, 'Partitions'), was = path.join(p, 'mal' + 'low'); if (fs.existsSync(was) && !fs.existsSync(path.join(p, 'browser553'))) fs.renameSync(was, path.join(p, 'browser553'));
  } catch { blocked = true; }
  // Windows refuses to move the folder while the old version is open. Stop here, before an empty profile is made.
  app.setPath('userData', blocked ? path.join(app.getPath('temp'), 'browser553-wait') : now);
}
// A backup that waits to be put back takes its place now, before anything is open.
if (!blocked) try { require('./backup').swapIn(app.getPath('userData')); } catch (e) { console.error('Restore:', e); }
let early = {}; try { early = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8')); } catch {}
// Tabs of one website can share a process. That saves memory, but on heavy sites such as Reddit every tab then waits for the others: twice as slow.
if (early.shareSites === true) app.commandLine.appendSwitch('process-per-site');
app.commandLine.appendSwitch('disk-cache-size', String(600 * 1024 * 1024)); // a roomier cache makes repeat visits faster
if (early.smooth === false) app.commandLine.appendSwitch('disable-smooth-scrolling');
// Keep browsing and write unexpected errors to a file, instead of Electron's blocking popup.
const logError = (e) => { console.error(e); try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), `${new Date().toISOString()} ${(e && e.stack) || e}\n`); } catch {} };
process.on('uncaughtException', logError);
process.on('unhandledRejection', logError);
app.setAppUserModelId('com.browser553.browser');
// Sites check this string; without the app names they treat Browser553 as the Chromium it is.
app.userAgentFallback = app.userAgentFallback.replace(/\s(Electron|Browser553|browser553)\/\S+/g, '');
protocol.registerSchemesAsPrivileged([{ scheme: 'browser553', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

if (blocked) app.whenReady().then(() => { if (!process.env.BROWSER553_APPDATA) dialog.showErrorBox('Close the old browser first', 'Mallow is still open. Close it, then open Browser553 again so your settings and sign-ins move over.'); app.exit(5); });
else if (!app.requestSingleInstanceLock() || require('./updater').swapping(app.getPath('userData'))) { app.quit(); } else {
  try { importer.applySiteData('browser553'); } catch (e) { console.error('Site data import:', e); }
  app.whenReady().then(start);
}

const ctx = {
  testDir: process.env.BROWSER553_DATA && process.env.BROWSER553_DOWNLOADS, windows: new Set(), tabs: new Map(), usingMedia: new Set(), icon: path.join(UI, 'icon.png'),
searchUrl: (q) => { const [, u] = engine(), w = encodeURIComponent(q); return u.includes('%s') ? u.replace('%s', () => w) : u + w; },
};
const settings = () => ctx.settings.data;
const engine = () => { const s = settings(), mine = s.engines.find((e) => e.id === s.search); return mine ? [mine.name, mine.url] : SEARCH[s.search] || SEARCH.google; };
ctx.downloads = new Downloads(ctx); ctx.mood = new Mood(ctx);
ctx.torrents = new Torrents(ctx);
ctx.files = new Files(ctx);

// ---------- helpers ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const serveUI = (ses, isPrivate) => async (req) => {
  const u = new URL(req.url);
  if (u.hostname === 'icon') return ctx.icons.serve(req, u, ses(), isPrivate);
  if (u.hostname === 'file') return serveFile(req, u);
  // Drawings the AI made: scripts run, but closed off from the internet and from everything else.
  if (u.hostname === 'sketch') { const s = /^browser553:\/\/ai\//.test(req.referrer || 'browser553://ai/') && ctx.agent?.sketch(u.pathname.slice(1)); return s ? new Response(s, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'" } }) : new Response('', { status: 404 }); }
  if (/^https?:/.test(req.headers.get('origin') || '') || /^https?:/.test(req.referrer || '')) return new Response('', { status: 404 });
  const name = path.extname(u.pathname) ? u.pathname.slice(1) : u.hostname + '.html';
  if (!/^[\w-]+\.(html|js|css|svg|png)$/.test(name)) return new Response('Not found', { status: 404 });
  try {
    return new Response(await fs.promises.readFile(path.join(UI, name)), { headers: {
      'Content-Type': MIME[path.extname(name)], 'Cache-Control': 'no-cache',
      'Content-Security-Policy': `default-src 'self'; img-src * data: blob: crx:; style-src 'self' 'unsafe-inline'; media-src 'self' browser553: blob: http://127.0.0.1:* http: https:; connect-src 'self' browser553: ${['view', 'work', 'paint', 'tool', 'note'].includes(u.hostname) ? '* data: blob:' : u.hostname === 'torrent' ? 'http://127.0.0.1:*' : ''}; worker-src 'self' blob:; frame-src ${u.hostname === 'view' ? 'blob: browser553://file' : u.hostname === 'ai' ? 'browser553://sketch' : "'none'"}; object-src 'none'; base-uri 'none'`,
    } });
  } catch { return new Response('Not found', { status: 404 }); }
};
// Files you downloaded, opened in the built-in viewer.
// A player asks for a video in pieces, and jumps around in it. Without pieces, most videos don't start at all.
const PLAYS = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', ogv: 'video/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', wav: 'audio/wav' };
async function piece(file, req) {
  let st; try { st = await fs.promises.stat(file); } catch { return new Response('', { status: 404 }); } const size = st.size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''), h = { 'Content-Type': PLAYS[path.extname(file).slice(1).toLowerCase()], 'Accept-Ranges': 'bytes' }; let a = 0, b = size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, size - +m[2]); if (a > b) return new Response('', { status: 416, headers: { ...h, 'Content-Range': `bytes */${size}` } }); h['Content-Range'] = `bytes ${a}-${b}/${size}`; }
  h['Content-Length'] = String(Math.max(0, b - a + 1)); if (req.method === 'HEAD' || !size) return new Response(null, { status: 200, headers: h });
  return new Response(require('stream').Readable.toWeb(fs.createReadStream(file, { start: a, end: b, highWaterMark: 262144 })), { status: h['Content-Range'] ? 206 : 200, headers: h });
}
async function serveFile(req, u) {
  // Only Browser553's own pages may read your files; websites get nothing.
  const from = req.headers.get('origin'); if ((from && !/^browser553:\/\/(view|file|work|paint|tool)$/.test(from)) || (req.referrer && /^https?:/.test(req.referrer))) return new Response('', { status: 404 });
 
  const id = u.pathname.split('/')[1], d = ctx.files.map.has(id) ? { path: ctx.files.map.get(id) } : ctx.downloads.list.find((x) => String(x.id) === id && x.state === 'completed');
  if (!d || !/^browser553:\/\/(view|file|work|paint|tool)\//.test(req.referrer || 'browser553://view/')) return new Response('', { status: 404 });
  const r = PLAYS[path.extname(d.path).slice(1).toLowerCase()] ? await piece(d.path, req) : await net.fetch(require('url').pathToFileURL(d.path).href, { headers: req.headers, bypassCustomProtocolHandlers: true });
  const h = new Headers(r.headers); h.set('Access-Control-Allow-Origin', from || 'browser553://view'); h.set('Vary', 'Origin'); h.set('Cache-Control', 'no-store'); h.set('X-Content-Type-Options', 'nosniff'); if (/\.pdf$/i.test(d.path)) h.set('Content-Type', 'application/pdf'); else h.set('Content-Security-Policy', /\.x?html?$/i.test(d.path) ? 'sandbox allow-scripts allow-popups allow-modals allow-forms' : 'sandbox');
  return new Response(r.body, { status: r.status, headers: h });
}
// Your own names for sites: "coolthing.com" can open localhost:3000, and "org.coolthing.com" the real one.
// scope: site = everything on that website, path = everything under that folder, page = only that exact page.
const siteByAlias = (h) => settings().sites.find((x) => x.alias && x.alias === h.toLowerCase());
const folder = (x) => { const u = new URL(x.url); return u.origin + (u.pathname.endsWith('/') ? u.pathname : u.pathname + '/'); };
const tidy = (url, q) => { const u = new URL(url); return u.origin + u.pathname.replace(/\/$/, '') + (q ? u.search : ''); };
ctx.siteFor = (url) => {
  try {
    const o = new URL(url).origin, near = settings().sites.filter((x) => !x.app && new URL(x.url).origin === o), rank = { page: 0, path: 1, site: 2 };
    return near.filter((x) => (x.scope === 'page' ? tidy(x.url, x.query !== false) === tidy(url, x.query !== false) : x.scope === 'path' ? (url + '/').startsWith(folder(x)) : true)).sort((a, b) => rank[a.scope || 'site'] - rank[b.scope || 'site'] || b.url.length - a.url.length)[0] || null;
  } catch { return null; }
};
function fromAlias(s) {
  const m = /^(?:https?:\/\/)?([^\s?#:@]+)([?#].*)?$/i.exec(s); if (!m) return null;
  if (/^org\./i.test(m[1]) && siteByAlias(m[1].slice(4).split('/')[0])) return 'https://' + m[1].slice(4) + (m[2] || (m[1].includes('/') ? '' : '/'));
  // The longest name wins, so "cool/mail" beats "cool".
  const parts = m[1].replace(/\/$/, '').split('/'); for (let n = parts.length; n > 0; n--) {
    const x = siteByAlias(parts.slice(0, n).join('/')); if (!x) continue; if (x.app) { if (n === parts.length && !m[2]) return x.url; continue; } const rest = parts.slice(n).join('/') + (m[1].endsWith('/') && parts.length > n ? '/' : ''), q = m[2] || '';
    if (!rest && !q) return x.url; if (x.scope === 'page') return rest ? null : x.url.split(/[?#]/)[0] + q; return x.scope === 'path' ? folder(x) + rest + q : new URL(x.url).origin + '/' + rest + q;
  } return null;
}
function toUrl(text) {
  const s = String(text).trim();
  if (!s) return HOME;
  if (/^magnet:\?/i.test(s)) return 'browser553://torrent/?m=' + encodeURIComponent(s);
  if (/^[0-9a-f]{40}$/i.test(s)) return 'browser553://torrent/?m=' + encodeURIComponent('magnet:?xt=urn:btih:' + s);
  if (/^ipfs:\/\//i.test(s)) return 'https://ipfs.io/ipfs/' + s.slice(7);
  if (/^ipns:\/\//i.test(s)) return 'https://ipfs.io/ipns/' + s.slice(7);
  if (/^https?:\/\/\S+\.m3u8([?#]\S*)?$/i.test(s)) return 'browser553://view/?u=' + encodeURIComponent(s);
  if (/^https?:\/\/\S+\.torrent([?#]\S*)?$/i.test(s)) return 'browser553://torrent/?u=' + encodeURIComponent(s);
  const named = fromAlias(s); if (named) return named;
  if (/^[a-z2-7]{56}\.onion([/:?#]|$)/i.test(s) || /^([\w-]+\.)+onion([/:?#]\S*)?$/i.test(s)) return 'http://' + s;
  if (/^[a-z]:[\\/]/i.test(s) && fs.existsSync(s)) { try { return ctx.files.url(s); } catch {} }
  if (/^file:/i.test(s)) { try { return ctx.files.url(require('url').fileURLToPath(s)); } catch {} }
  if (/^(https?|file|browser553|chrome-extension|view-source|data|about):/i.test(s)) return s;
  if (/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\])(:\d+)?(\/.*)?$/i.test(s)) return 'http://' + s;
  if (!/\s/.test(s) && /^[^/?#]+\.[a-z\u00a1-\uffff]{2,}(:\d+)?([/?#].*)?$/i.test(s) && !s.includes('@')) return 'https://' + s;
  return ctx.searchUrl(s);
}
ctx.wanted = new Map();
// "Keep history" off means nothing new is written. What was there stays until you delete it.
ctx.trimHistory = () => { if (settings().historyDays > 0) ctx.history.olderThan(settings().historyDays); };
ctx.setupQuiet = (ses) => { ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false)); ses.setPermissionCheckHandler(() => false); ses.on('will-download', (_e, item) => item.cancel()); ses.setProxy(proxyFor(settings().ip, ctx.tor.port, settings().proxy)); };
ctx.normalWindow = () => focusedNormal();
const winOf = (wc) => {
  if (ctx.aiWin && ctx.aiWin.webContents === wc) return focusedNormal();
  for (const w of ctx.windows) if (w.win.webContents === wc || (w.overlay && w.overlay.webContents === wc) || (w.side && w.side.webContents === wc) || w.tabs.some((t) => t.wc === wc)) return w; const last = ctx.tabs.get(wc.id); if (last) return last.win.win.isDestroyed() ? focusedNormal() : last.win; // a page that is closing may still save
  return null;
};
const focused = () => [...ctx.windows].find((w) => w.win.isFocused()) || [...ctx.windows].at(-1);
ctx.loginsFor = (url) => { try { return isWeb(url) ? ctx.vault.forOrigin(new URL(url).origin) : []; } catch { return []; } };
ctx.newTabUrl = () => (isWeb(settings().newTabPage) ? settings().newTabPage : HOME);
ctx.newWindow = ({ isPrivate, tor, urls = [HOME], tabs, groups, active = 0, bounds, show = true, ai } = {}) => {
  const w = new Browser553Window(ctx, { isPrivate: isPrivate || tor, tor, bounds, show }); if (typeof ai === 'string') w.aiKey = ai;
  if (tabs && tabs.length) { if (Array.isArray(groups)) w.groups = groups.filter((g) => g && g.id > 0 && tabs.some((t) => t.group === g.id)).map((g) => ({ id: +g.id, name: String(g.name || '').slice(0, 40), color: NAMES.includes(g.color) ? g.color : 'blue', folded: !!g.folded })); const kept = w.groups; w.loading = true; tabs.forEach((t) => w.addTab({ ...t, active: false, asleep: true })); w.loading = false; w.groups = kept; if (kept.length) w.tidyGroups(); w.activate(w.tabs[active] || w.tabs[0]); }
  else urls.forEach((url) => w.addTab({ url }));
  return w;
};
ctx.privateSession = () => {
  if (!ctx.privSes) { ctx.privSes = session.fromPartition('browser553-private'); setupSession(ctx.privSes, true); }
  return ctx.privSes;
};
ctx.torSession = () => {
  if (!ctx.torSes) { ctx.torSes = session.fromPartition('browser553-tor'); setupSession(ctx.torSes, true); ctx.applyNetwork(); }
  return ctx.torSes;
};
ctx.windowClosed = (w) => {
  if (w.tor && ctx.torSes && ![...ctx.windows].some((x) => x.tor)) { ctx.torSes.clearStorageData(); ctx.torSes.clearCache(); }
  // Closing the last private window or tab forgets everything it did.
  ctx.tidyPrivate();
  // The small AI window belongs to the browser, so it doesn't stay behind alone.
  if (!ctx.windows.size && ctx.aiWin) ctx.aiWin.close();
};
ctx.tidyPrivate = () => { if (ctx.privSes && ![...ctx.windows].some((x) => (x.isPrivate && !x.tor) || x.tabs.some((t) => t.priv))) { ctx.privSes.clearStorageData(); ctx.privSes.clearCache(); } };
ctx.saveSession = (now) => {
  if (ctx.quitting) return;
  clearTimeout(ctx.sessionTimer);
  const save = () => {
    const wins = [...ctx.windows].filter((w) => !w.isPrivate && !w.closing && w.tabs.length);
    if (!wins.length) return;
    const kept = (w) => { const l = w.tabs.filter((t) => !t.priv); return l.length ? l : [{ url: HOME, title: '', icon: null, pinned: false }]; }; // private tabs are never written down
    ctx.sessionFile.data = { windows: wins.map((w) => ({
      bounds: w.win.getNormalBounds(), active: Math.max(0, kept(w).indexOf(w.active)),
      tabs: kept(w).map((t) => ({ url: /^browser553:\/\/(error|away)/.test(t.url) ? t.shownUrl : t.url, title: t.title, icon: t.icon && t.icon.length < 4000 ? t.icon : null, pinned: t.pinned, ...(t.group ? { group: t.group } : {}) })), ...(w.groups.length ? { groups: w.groups } : {}), ...(w.aiKey ? { ai: w.aiKey } : {}),
    })) };
    ctx.sessionFile.flush();
  };
  if (now) save(); else ctx.sessionTimer = setTimeout(save, 1500);
};

// ---------- shortcuts ----------
// name: [what it says in settings, usual keys, what it does]
const nav = (w) => w.active.wc.navigationHistory;
const ACTIONS = {
  newTab: ['New tab', 'ctrl+t', (w) => w.addTab()], sortTabs: ['Sort my tabs into groups', '', (w) => w.sorted()], closeTab: ['Close tab', 'ctrl+w', (w) => w.removeTab(w.active)], reopen: ['Reopen closed tab', 'ctrl+shift+t', (w) => w.reopen()],
  newWindow: ['New window', 'ctrl+n', () => ctx.newWindow()], privateWindow: ['Private window', 'ctrl+shift+n', () => ctx.newWindow({ isPrivate: true })], aiWindow: ['New window for an AI', '', (w) => CMD.mcpSeat(w, 'new')], aiHere: ['Give this window to an AI', '', (w) => CMD.mcpSeat(w, 'here')], nextTab: ['Next tab', 'ctrl+tab', (w) => w.step(1)], prevTab: ['Previous tab', 'ctrl+shift+tab', (w) => w.step(-1)],
  address: ['Go to the address box', 'ctrl+l', (w) => { w.win.webContents.focus(); w.send('focus-omnibox'); }], palette: ['Command palette', 'ctrl+k', (w) => w.pop('palette')], tools: ['Tools', 'ctrl+shift+space', (w) => w.pop('tools')],
  find: ['Find on page', 'ctrl+f', (w) => { w.win.webContents.focus(); w.send('find'); }], reload: ['Reload', 'ctrl+r', (w) => w.active.refresh()], hardReload: ['Reload everything', 'ctrl+shift+r', (w) => w.active.refresh(true)],
  back: ['Back', 'alt+arrowleft', (w) => nav(w).goBack()], forward: ['Forward', 'alt+arrowright', (w) => nav(w).goForward()], home: ['Home', 'alt+home', (w) => CMD.home(w)],
  bookmark: ['Bookmark this page', 'ctrl+d', (w) => toggleBookmark(w)], history: ['History', 'ctrl+h', (w) => w.open('library/#history')], downloads: ['Downloads', 'ctrl+j', (w) => w.open('library/#downloads')], settings: ['Settings', 'ctrl+,', (w) => w.open('settings/')], print: ['Print', 'ctrl+p', (w) => w.active.wc.print()], savePage: ['Save page as PDF', 'ctrl+s', (w) => ctx.savePage(w.active, 'pdf')], openFile: ['Open a file', 'ctrl+o', (w) => CMD.fileOpen(w)],
  split: ['Split screen on or off', 'ctrl+\\', (w) => CMD.split(w)], reader: ['Clean reading', 'ctrl+shift+a', (w) => CMD.reader(w)], pip: ['Pop out video', 'alt+p', (w) => popOut(w)], ai: ['AI', 'ctrl+shift+y', (w) => w.open('ai/')], aiSide: ['AI beside the page', 'alt+s', (w) => w.aiSide()], translate: ['Translate this page', 'alt+t', (w) => CMD.translateFlip(w)], slowTabs: ['Find slow tabs', '', (w) => w.open('stats/#tabs')], checkUpdate: ['Check for a new version', '', (w) => CMD.appUpdateCheck(w).then((v) => w.send('toast', v.error || (v.newer ? 'Version ' + v.v + ' is here' : 'You have the newest version')))], aiTop: ['AI on top of everything', 'alt+a', () => ctx.agent.float()], night: ['Night mode', 'ctrl+shift+l', () => saveSettings({ night: { ...settings().night, on: !settings().night.on } })],
  mixer: ['Sound mixer', 'ctrl+shift+m', (w) => w.pop('mixer')], exts: ['Extensions', 'ctrl+shift+e', (w) => w.pop('exts')], time: ['Clock and calendar', 'ctrl+shift+k', (w) => w.pop('time')], mute: ['Mute this tab', 'ctrl+m', (w) => w.active.wc.setAudioMuted(!w.active.wc.isAudioMuted())], shot: ['Picture of the page', 'ctrl+shift+s', (w) => ctx.takeShot(w)],
  zoomIn: ['Zoom in', 'ctrl+=', (w) => zoom(w, 1)], zoomOut: ['Zoom out', 'ctrl+-', (w) => zoom(w, -1)], zoomReset: ['Normal zoom', 'ctrl+0', (w) => zoom(w, 0)], fullscreen: ['Full screen', 'f11', (w) => w.full()], devtools: ['Developer tools', 'f12', (w) => w.active.wc.toggleDevTools()], hide: ['Hide something on this page', '', (w) => isWeb(w.active.url) && w.active.pick()],
};
ctx.ACTIONS = ACTIONS;
let SHORTCUTS = {};
function readKeys() {
  SHORTCUTS = { 'f6': ACTIONS.address[2], 'f5': ACTIONS.reload[2], 'ctrl++': ACTIONS.zoomIn[2], 'ctrl+shift+i': ACTIONS.devtools[2] };
  for (let i = 1; i <= 9; i++) SHORTCUTS['ctrl+' + i] = (w) => w.activate(i === 9 ? w.tabs.at(-1) : w.tabs[i - 1]);
  const mine = settings().keys; for (const [k, [, usual, fn]] of Object.entries(ACTIONS)) if (!(k in mine) && usual) SHORTCUTS[usual] = fn;
  for (const [k, keys] of Object.entries(mine)) if (ACTIONS[k] && keys) SHORTCUTS[keys] = ACTIONS[k][2];
}
// The place on the keyboard counts, not the letter: Ctrl+W works in Hebrew, Russian, Arabic or any other layout.
const plainKey = (k) => { if (k.key === ' ') return 'space'; const c = k.key.toLowerCase(); if (c.length > 1 || /[a-z0-9]/.test(c)) return c; const m = /^(?:Key([A-Z])|Digit(\d))$/.exec(k.code || ''); if (m && (m[1] || k.control)) return (m[1] || m[2]).toLowerCase(); return { BracketLeft: '[', BracketRight: ']', Backslash: '\\', Slash: '/', Comma: ',', Period: '.', Semicolon: ';', Quote: "'", Minus: '-', Equal: c === '+' ? '+' : '=', Backquote: '`' }[k.code] || c; };
const siteIn = (url, l) => { try { const h = new URL(url).hostname; return l.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; } };
ctx.wireShortcuts = (wc, w) => wc.on('before-input-event', (e, k) => {
  if (k.type !== 'keyDown') return;
  // The keyboard may still be in the page behind the upload window: Ctrl+V belongs to the window then.
  if (w.overlayKind === 'upload' && wc !== w.overlay?.webContents && k.control && !k.alt && plainKey(k) === 'v') { e.preventDefault(); w.overlay.webContents.send('browser553:upload-paste'); return; }
  // AltGr types characters on many keyboards and must not trigger shortcuts.
  if (k.control && k.alt) return;
  const mods = (k.control ? 'ctrl+' : '') + (k.alt ? 'alt+' : '') + (k.shift && k.key !== '+' ? 'shift+' : ''), key = plainKey(k), fn = SHORTCUTS[mods + key];
  // Some sites have their own search on Ctrl+K.
  if (fn && mods + key === 'ctrl+k' && w.active && wc === w.active.wc && siteIn(w.active.url, settings().ownCtrlK)) return;
  // An opened text file has its own find and replace.
  if (fn && fn === SHORTCUTS['ctrl+f'] && w.active && wc === w.active.wc && /^browser553:\/\/view\//.test(w.active.url)) { e.preventDefault(); wc.executeJavaScript('!!globalThis.b553find&&(b553find(),true)').catch(() => false).then((own) => { if (!own) fn(w); }); return; }
  if (fn && w.active) { e.preventDefault(); fn(w); }
});
ctx.wirePopup = (win) => {
  const wc = win.webContents;
  wc.on('did-navigate', () => { const css = nightCSS(settings().night); if (css) wc.insertCSS(css, { cssOrigin: 'user' }).catch(() => {}); });
  wc.on('will-frame-navigate', (e) => { if (isInternal(e.url)) e.preventDefault(); });
  wc.setWindowOpenHandler(({ url }) => { if (isWeb(url)) { const w = focusedNormal(); if (w) w.addTab({ url }); } return { action: 'deny' }; });
};
const focusedNormal = () => [...ctx.windows].filter((w) => !w.isPrivate).find((w) => w.win.isFocused()) || [...ctx.windows].find((w) => !w.isPrivate && !w.aiKey) || [...ctx.windows].find((w) => !w.isPrivate);
const STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];
const zoomNow = (w) => Math.round(w.active.wc.getZoomFactor() * 100);
// d: 1 bigger, -1 smaller, 0 reset, or { to: percent }
function zoom(w, d) {
  const now = zoomNow(w), to = typeof d === 'object' ? Math.max(25, Math.min(500, +d.to || 100)) : d === 0 ? 100 : d > 0 ? STEPS.find((s) => s > now + 1) || 500 : [...STEPS].reverse().find((s) => s < now - 1) || 25;
  w.active.wc.setZoomFactor(to / 100); w.changed(); w.pop('zoom', { percent: to }); return to;
}
ctx.saveSettings = saveSettings; ctx.zoom = zoom; ctx.zoomNow = zoomNow;
async function popOut(w) {
  const r = await pip(w.active.wc, 'toggle');
  if (!r) w.send('toast', 'No video found on this page. Start one, then try again.');
  return r;
}
function toggleBookmark(w) {
  const t = w.active, b = ctx.bookmarks.data, i = b.findIndex((x) => x.url === t.url);
  if (!isWeb(t.url)) return;
  if (i >= 0) b.splice(i, 1); else b.push({ title: t.title || t.url, url: t.url, folder: '', icon: t.icon });
  bookmarksChanged();
  w.send('toast', i >= 0 ? 'Bookmark removed' : 'Bookmark saved');
}
function bookmarksChanged() { ctx.bookmarks.save(); broadcast('bookmarks', ctx.bookmarks.data); for (const w of ctx.windows) w.changed(); }

// ---------- settings ----------
ctx.broadcast = broadcast; ctx.openPlanner = () => { const w = focusedNormal(); if (w) { w.win.show(); w.open('time/'); } };
// `only`: just the pages on that host ("ui" is the window itself).
function broadcast(name, data, only) {
  if (only && only !== 'ui') { if (only === 'ai') { if (ctx.aiWin) ctx.aiWin.webContents.send('browser553:' + name, data); for (const w of ctx.windows) if (w.side) w.side.webContents.send('browser553:' + name, data); } for (const w of ctx.windows) for (const t of w.tabs) if (t.wc && t.wc.getURL().startsWith(`browser553://${only}/`)) t.wc.send('browser553:' + name, data); return; }
  if (ctx.aiWin) ctx.aiWin.webContents.send('browser553:' + name, data);
  for (const w of ctx.windows) {
    w.send(name, data);
    if (w.overlay) w.overlay.webContents.send('browser553:' + name, data); if (w.side) w.side.webContents.send('browser553:' + name, data);
    for (const t of w.tabs) if (t.wc && isInternal(t.wc.getURL())) t.wc.send('browser553:' + name, data);
  }
}
const publicSettings = () => ({ ...settings(), weekendDays: weekend(settings().weekend, app.getLocaleCountryCode()), backupPass: !!settings().backupPass, mcpToken: undefined, privateWas: !!settings().privateWas, iconKey: ctx.icons.key, actions: Object.fromEntries(Object.entries(ACTIONS).map(([k, [label, usual]]) => [k, { label, usual, keys: settings().keys[k] ?? usual }])), pick: undefined, nightCSS: nightCSS(settings().night), nightNow: nightNow(settings().night), engineName: engine()[0], builtInEngines: Object.entries(SEARCH).map(([id, [name]]) => ({ id, name })) });
const CHECK = {
  theme: (v) => typeof v === 'string', customThemes: (v) => Array.isArray(v) && v.every(Themes.valid), tabs: (v) => ['top', 'side'].includes(v),
  radius: (v) => v >= 0 && v <= 28, pattern: (v) => Themes.PATTERNS.some(([k]) => k === v), font: (v) => v in Themes.FONTS, shape: (v) => ['pill', 'attached', 'box', 'line'].includes(v), effect: (v) => Themes.EFFECTS.some(([k]) => k === v), name: (v) => typeof v === 'string' && v.length <= 40,
  weekend: (v) => v === 'auto' || Object.hasOwn(WEEKENDS, v), siteLook: (v) => ['off', 'colours', 'pattern'].includes(v), siteLookOff: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), darkSites: (v) => ['theme', 'light', 'dark'].includes(v), search: (v) => Object.hasOwn(SEARCH, v) || settings().engines.some((e) => e.id === v), engines: (v) => Array.isArray(v) && v.every((e) => e.id && e.name && /^https?:\/\/\S+/.test(e.url)),
  sites: (v) => Array.isArray(v) && v.every((x) => { try { return /^(https?|browser553):/.test(x.url) && !!new URL(x.url) && /^[\w./-]*$/.test(x.alias); } catch { return false; } }),
  sleepMinutes: (v) => [0, 1, 5, 15, 30, 60].includes(v), adblock: (v) => ['off', 'standard', 'strong'].includes(v), dns: (v) => Object.hasOwn(DNS, v), ip: (v) => ['direct', 'tor', 'proxy'].includes(v), proxy: (v) => v === '' || /^(socks5|socks4|https?):\/\/[\w.-]+:\d+$/i.test(v),
  certTrusted: (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => typeof x === 'string'), httpTrusted: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), streamLogins: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), adLists: (v) => Array.isArray(v) && v.every((u) => /^https:\/\//.test(u)), historyDays: (v) => [-1, 0, 1, 7, 30, 90, 365].includes(v), parts: (v) => v >= 1 && v <= 16, torrentUpload: (v) => v >= 1 && v <= 100000,
  aiSideWidth: (v) => v >= 300 && v <= 900, trTo: (v) => v === 'auto' || /^[a-z]{2,3}(-(CN|TW))?$/.test(v), trAuto: (v) => ['off', 'ask', 'always'].includes(v), trSites: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), trKnow: (v) => Array.isArray(v) && v.every((x) => /^[a-z]{2,3}(-(CN|TW))?$/.test(x)), ntRandom: (v) => ['off', 'patterns', 'all'].includes(v),
  night: (v) => v && typeof v === 'object', adblockOff: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), adAllow: (v) => Array.isArray(v) && v.every((x) => typeof x.site === 'string' && typeof x.host === 'string'), shortcuts: (v) => v === null || Array.isArray(v),
  buttons: (v) => v && Object.values(v).every((x) => typeof x === 'boolean'), uiSize: (v) => v >= 80 && v <= 150, tabWidth: (v) => v >= 60 && v <= 400, sideWidth: (v) => v >= 140 && v <= 420, tabClose: (v) => ['hover', 'always', 'never'].includes(v), tabPlace: (v) => ['end', 'next'].includes(v), tabDouble: (v) => ['new', 'max', 'reopen', 'none'].includes(v), lastTab: (v) => ['close', 'newtab'].includes(v),
  uiCss: (v) => typeof v === 'string' && v.length < 50000, siteCss: (v) => Array.isArray(v) && v.every((x) => typeof x.host === 'string' && typeof x.css === 'string'), startup: (v) => ['restore', 'newtab', 'pages'].includes(v), startPages: (v) => Array.isArray(v) && v.every(isWeb), homePage: (v) => v === '' || isWeb(v), newTabPage: (v) => v === '' || isWeb(v),
  greetings: (v) => ['mix', 'mine', 'plain'].includes(v), myGreetings: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length < 200), ntClock: (v) => ['off', 'digital', 'big'].includes(v), ntTiles: (v) => v >= 0 && v <= 24, ntColumns: (v) => v >= 2 && v <= 8, ntBack: (v) => v === '' || (/^data:image\//.test(v) && v.length < 8e6), ntDim: (v) => v >= 0 && v <= 90, ntNoteText: (v) => typeof v === 'string' && v.length < 5000,
  defaultZoom: (v) => v >= 50 && v <= 200, minFont: (v) => v >= 0 && v <= 24, menuHide: Array.isArray, protectedIn: (v) => ['auto', 'off', 'edge', 'chrome', 'brave'].includes(v), protectedMore: Array.isArray, protectedNever: Array.isArray, permDefaults: (v) => v && typeof v === 'object', keys: (v) => v && Object.entries(v).every(([k, x]) => k in ACTIONS && /^([a-z]+\+)*\S+$|^$/.test(x)), devExts: () => false,
  splitMode: (v) => ['row', 'col', 'grid', 'main'].includes(v), splitGap: (v) => v >= 2 && v <= 30, downloadDir: () => false, downloadDirs: () => false, downloadLimit: (v) => v >= 0 && v <= 1e6, calReminders: (v) => Array.isArray(v) && v.length < 11 && v.every((x) => x >= 0 && x <= 525600), calWeekStart: (v) => ['auto', '0', '1', '6'].includes(v), calAllDay: (v) => /^\d\d:\d\d$/.test(v), cal24: (v) => ['auto', '12', '24'].includes(v),
  ringSound: (v) => ['none', 'chime', 'bell', 'digital', 'soft', 'urgent'].includes(v), ringVolume: (v) => v >= 0 && v <= 100, snooze: (v) => v >= 1 && v <= 1440, reader: (v) => v && typeof v === 'object', priceRegion: (v) => v === 'auto' || v === 'other' || COUNTRIES.includes(v), priceLang: (v) => v === '' || LANGS.includes(v), priceMoney: (v) => v === 'auto' || /^[A-Z]{3}$/.test(v), privateWas: () => false, historyWas: (v) => [-1, 1, 7, 30, 90, 365].includes(v), uploadPanel: (v) => typeof v === 'boolean', asksWhere: () => false, ownCtrlK: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), priceOff: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), priceFrom: (v) => v === 'all' || COUNTRIES.includes(v), couponVotes: () => false, priceHours: (v) => v >= 1 && v <= 168, priceShops: (v) => Array.isArray(v) && v.every((x) => x.name && /^https:\/\/\S+%s/.test(x.url)),
  toolOrder: Array.isArray, toolHide: Array.isArray, mcp: (v) => ['off', 'read', 'control'].includes(v), mcpPort: (v) => v >= 1024 && v <= 65535, mcpToken: () => false, aiModel: (v) => v === null || (v && typeof v.source === 'string' && typeof v.model === 'string'), aiFiles: Array.isArray, aiServers: (v) => Array.isArray(v) && v.every(require('./llm').nearby), aiModelDir: () => false, aiDir: () => false, aiPrompt: (v) => typeof v === 'string' && v.length < 20000, aiRules: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length < 500) && v.length < 60, aiCan: (v) => Array.isArray(v) && v.every((x) => ['web', 'tools', 'files', 'visual', 'commands', 'agents'].includes(x)), aiContext: (v) => v >= 2048 && v <= 262144, aiTemp: (v) => v >= 0 && v <= 2, aiSteps: (v) => v >= 3 && v <= 200, aiBounds: () => false, mcpShow: (v) => ['front', 'split', 'back'].includes(v), mcpAsk: (v) => ['risky', 'always', 'never'].includes(v), mcpPace: (v) => v >= 0 && v <= 5000, mcpHuman: (v) => typeof v === 'boolean', mcpNever: Array.isArray, updateMode: (v) => ['auto', 'tell', 'off'].includes(v), updateInstall: (v) => ['ask', 'close'].includes(v), updateEvery: (v) => [1, 3, 12, 24].includes(v), updateSecs: (v) => [0, 6, 10, 20].includes(v), backupEvery: (v) => [0, 1, 7, 30].includes(v), backupDir: () => false, backupPass: () => false, backupLast: () => false,
};
const DEEP = new Set(['night', 'buttons', 'reader']); // changed one part at a time
function saveSettings(patch) {
  const before = settings();
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULTS)) continue;
    if (CHECK[k] ? CHECK[k](v) : typeof v === typeof DEFAULTS[k]) ctx.settings.data = { ...settings(), [k]: DEEP.has(k) ? { ...before[k], ...v } : v };
  }
  ctx.settings.save();
  applyLook();
  if (before.adblock !== settings().adblock || before.adLists !== settings().adLists) shieldKit.load(before.adLists !== settings().adLists);
  if (['ip', 'proxy'].some((k) => before[k] !== settings()[k])) ctx.applyNetwork();
  if (before.dns !== settings().dns) applyDns();
  if (before.historyDays !== settings().historyDays) ctx.trimHistory();
  if (before.torrentUpload !== settings().torrentUpload) ctx.torrents.send({ cmd: 'limit', upload: ctx.torrents.limit() });
  if (before.pipButton !== settings().pipButton) setPipButton();
  if (before.keys !== settings().keys) readKeys();
  if (before.mcp !== settings().mcp || before.mcpPort !== settings().mcpPort) ctx.mcp.apply();
  if (before.calAllDay !== settings().calAllDay) { globalThis.B553_ALLDAY = settings().calAllDay; ctx.planner.plan(); }
  if (before.background !== settings().background || before.startWithWindows !== settings().startWithWindows) system.tray(ctx);
  if (before.splitGap !== settings().splitGap) for (const w of ctx.windows) w.layout();
  return publicSettings();
}
// What a website gets of your style. Tor windows give nothing away, and a site you switched it off for keeps its own.
ctx.lookFor = (url, wc) => { const s = settings(); if (s.siteLook === 'off' || ctx.tabs.get(wc.id)?.win.tor) return null; let h; try { h = new URL(url).hostname; } catch { return null; } return s.siteLookOff.includes(h) ? null : siteLook(s); };
function applyLook() {
  const s = settings(), t = Themes.find(s);
  nativeTheme.themeSource = s.darkSites === 'theme' ? (Themes.isDark(t) ? 'dark' : 'light') : s.darkSites;
  broadcast('settings', publicSettings());
  const night = JSON.stringify([s.night, nightNow(s.night)]), look = JSON.stringify([s.siteLook, s.siteLookOff, siteLook(s)?.id]), relook = look !== ctx.lastSiteLook; ctx.lastSiteLook = look;
  for (const w of ctx.windows) {
    w.win.setTitleBarOverlay(w.overlayColors());
    w.win.setBackgroundColor(t.bg);
    for (const tab of w.tabs) if (tab.view) {
      if (!w.fullscreenTab && !w.bare) tab.view.setBorderRadius(s.radius);
      tab.view.setBackgroundColor(t.card);
      if (night !== ctx.lastNight) tab.night();
      if (relook && isWeb(tab.url)) tab.wc.send('browser553:look', ctx.lookFor(tab.url, tab.wc));
    }
  }
  ctx.lastNight = night;
}

// ---------- network privacy ----------
let shieldKit;
const DNS = { off: null, cloudflare: 'https://cloudflare-dns.com/dns-query', quad9: 'https://dns.quad9.net/dns-query', mullvad: 'https://dns.mullvad.net/dns-query', adguard: 'https://dns.adguard-dns.com/dns-query' };
function applyDns() { const u = DNS[settings().dns]; app.configureHostResolver(u ? { secureDnsMode: 'automatic', secureDnsServers: [u], enableBuiltInResolver: true } : { secureDnsMode: 'off' }); }
ctx.rtc = (w) => (settings().ip === 'direct' && !(w && w.tor) ? 'default_public_interface_only' : 'disable_non_proxied_udp');
ctx.applyNetwork = async () => {
  const s = settings(), port = ctx.tor.port;
  for (const [ses, mode] of [[ctx.session, s.ip], [ctx.privSes, s.ip], [ctx.torSes, 'tor'], [session.defaultSession, s.ip]]) if (ses) { await ses.setProxy(proxyFor(mode, port, s.proxy)); await ses.closeAllConnections(); }
  for (const w of ctx.windows) for (const t of w.tabs) if (t.wc) t.wc.setWebRTCIPHandlingPolicy(ctx.rtc(w));
};
ctx.torNeeded = () => settings().ip === 'tor' || [...ctx.windows].some((w) => w.tor);

// ---------- extensions ----------
const pipExtDir = path.join(__dirname, '../extensions/browser553-pip');
async function loadPipExtension() {
  // Extensions must live in a real folder, so copy it out of the packaged app.
  const dest = path.join(app.getPath('userData'), 'Browser553 PiP');
  fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(pipExtDir)) { const now = fs.readFileSync(path.join(pipExtDir, f)), to = path.join(dest, f); let was; try { was = fs.readFileSync(to); } catch {} if (!was?.equals(now)) fs.writeFileSync(to, now); }
  ctx.pipExt = await ctx.session.extensions.loadExtension(dest);
  setPipButton();
}
async function setPipButton() {
  if (!ctx.pipExt) return;
  const loaded = !!ctx.session.extensions.getExtension(ctx.pipExt.id);
  if (settings().pipButton && !loaded) ctx.pipExt = await ctx.session.extensions.loadExtension(path.join(app.getPath('userData'), 'Browser553 PiP'));
  if (!settings().pipButton && loaded) ctx.session.extensions.removeExtension(ctx.pipExt.id);
}

// ---------- sessions: permissions, downloads ----------
const ASK = { camera: 'use your camera', microphone: 'use your microphone', media: 'use your camera or microphone', geolocation: 'know your location', notifications: 'send notifications', 'clipboard-read': 'read your clipboard', midi: 'use MIDI devices', 'window-management': 'manage windows', 'idle-detection': 'know when you are away', openExternal: 'open another app', fileSystem: 'edit files you choose' };
const FREE = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'keyboardLock', 'mediaKeySystem', 'storage-access', 'top-level-storage-access', 'speaker-selection']);
const originOf = (u) => { try { return new URL(u).origin; } catch { return ''; } };
// An extension's own picture, read from its files. Not its crx: address: in tabs that would tell websites which extensions you have.
const extIcons = new Map();
function extIcon(x) {
  const key = x.id + x.version; if (extIcons.has(key)) return extIcons.get(key);
  const a = (x.manifest.action || x.manifest.browser_action || {}).default_icon, all = { ...(typeof a === 'string' ? { 16: a } : a), ...x.manifest.icons }, sizes = Object.keys(all).map(Number).sort((p, q) => p - q), size = sizes.find((n) => n >= 32) || sizes.at(-1); let out = null;
  if (size) { const f = path.join(x.path, all[size]), img = f.startsWith(path.resolve(x.path) + path.sep) ? nativeImage.createFromPath(f) : null; if (img && !img.isEmpty()) out = img.resize({ width: 32, height: 32, quality: 'best' }).toDataURL(); }
  extIcons.set(key, out); return out;
}
const offIcon = (seen, id) => { try { return extIcon({ id, version: seen.version, path: seen.path, manifest: JSON.parse(fs.readFileSync(path.join(seen.path, 'manifest.json'), 'utf8').replace(/^\uFEFF/, '')) }); } catch { return null; } };
function setupSession(s, isPrivate) {
  s.protocol.handle('browser553', serveUI(() => s, isPrivate));
  const memory = isPrivate ? {} : ctx.permissions.data;
  // Camera and microphone are remembered separately. Older answers covered both at once.
  const known = (origin, p) => { const v = memory[origin + ' ' + p] ?? (p === 'camera' || p === 'microphone' ? memory[origin + ' media'] : undefined); return v ?? (settings().permDefaults[p] === 'block' ? false : undefined); };
  s.setPermissionCheckHandler((wc, perm, origin, d) => {
    if (/^chrome-extension:/.test(origin) || FREE.has(perm)) return true;
    if (isInternal(origin)) return ['media', 'clipboard-read', 'fileSystem', 'display-capture'].includes(perm);
    if (perm === 'media') return (d.mediaType === 'video' ? ['camera'] : d.mediaType === 'audio' ? ['microphone'] : ['camera', 'microphone']).every((p) => known(originOf(origin), p) === true);
    if (!(perm in ASK)) return perm === 'background-sync' || perm === 'accessibility-events';
    return known(originOf(origin), perm) === true;
  });
  s.setPermissionRequestHandler(async (wc, perm, cb, d) => {
    const origin = originOf(d.requestingUrl || (wc && wc.getURL()));
    if (/^chrome-extension:/.test(d.requestingUrl || '') || FREE.has(perm)) return cb(true);
    if (wc && isInternal(wc.getURL())) { if (perm === 'media') ctx.usingMedia.add(wc.id); return cb(['media', 'clipboard-read', 'fileSystem', 'display-capture'].includes(perm)); }
    if (perm === 'openExternal' && /^magnet:/i.test(d.externalURL || '')) { cb(false); const t = wc && ctx.tabs.get(wc.id); if (t) t.win.addTab({ url: toUrl(d.externalURL), after: t }); return; }
    if (!(perm in ASK) || !wc) return cb(false);
    const key = origin + ' ' + perm, remember = perm !== 'openExternal';
    const parts = perm === 'media' ? (d.mediaTypes || ['video', 'audio']).map((m) => (m === 'video' ? 'camera' : 'microphone')) : [perm], had = parts.map((p) => known(origin, p));
    if (remember && parts.length && (had.includes(false) || had.every(Boolean))) { const yes = !had.includes(false); if (yes && perm === 'media') ctx.usingMedia.add(wc.id); return cb(yes); }
    const tab = ctx.tabs.get(wc.id);
    if (!tab) return cb(false);
    let what = ASK[perm];
    if (perm === 'media' && d.mediaTypes) what = d.mediaTypes.length === 2 ? 'use your camera and microphone' : d.mediaTypes[0] === 'video' ? 'use your camera' : 'use your microphone';
    if (perm === 'openExternal') what = `open an app on your PC (${String(d.externalURL).slice(0, 60)})`;
    const r = await tab.win.ask(`${origin.replace(/^https?:\/\//, '')} wants to ${what}`, ['Allow', 'Block'], { tab, key });
    if (r && remember) { for (const p of parts) memory[origin + ' ' + p] = r === 'Allow'; ctx.permLog(origin, parts); if (!isPrivate) ctx.permissions.save(); }
    if (r === 'Allow' && perm === 'media') ctx.usingMedia.add(wc.id);
    cb(r === 'Allow');
  });
  s.setDisplayMediaRequestHandler(async (req, cb) => {
    const wc = req.frame && webContents.fromFrame(req.frame), w = (wc && winOf(wc)) || focused();
    if (!w) return cb({}); const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 200 }, fetchWindowIcons: false }).catch(() => []);
    // A panel with pictures of every screen and window. Closing it means no.
    w.share?.(null); w.share = (id, sound) => { w.share = null; const x = sources.find((y) => y.id === id); w.hideOverlay(); try { cb(x ? { video: x, ...(req.audioRequested && sound && x.id.startsWith('screen') ? { audio: 'loopback' } : {}) } : {}); } catch {} if (x && wc && !wc.isDestroyed()) ctx.usingMedia.add(wc.id); };
    let host = ''; try { const u = new URL(req.securityOrigin || (wc && wc.getURL())); host = u.protocol === 'browser553:' ? '' : u.host; } catch {}
    w.pop('share', { host, sound: !!req.audioRequested, list: sources.map((x) => ({ id: x.id, name: x.name, screen: x.id.startsWith('screen'), pic: x.thumbnail.isEmpty() ? '' : x.thumbnail.toDataURL() })) });
  });
  s.on('will-download', (_e, item, wc) => {
    const t = wc && ctx.tabs.get(wc.id), url = item.getURL(), name = item.getFilename();
    // A tab opened only to start a download would stay blank.
    if (t && !wc.getURL() && t.win.tabs.length > 1) setImmediate(() => t.win.removeTab(t));
    const w = (t && t.win) || focused();
    if (w && /^https?:/.test(url) && (/\.torrent$/i.test(name) || item.getMimeType() === 'application/x-bittorrent')) { item.cancel(); return void w.addTab({ url: 'browser553://torrent/?u=' + encodeURIComponent(url) }); }
    if (w && /^https?:/.test(url) && /\.m3u8$/i.test(name)) { item.cancel(); return void w.addTab({ url: 'browser553://view/?u=' + encodeURIComponent(url) }); }
    // "Save as" left a note about what to do with this one.
    const want = ctx.wanted.get(url); ctx.wanted.delete(url);
    ctx.downloads.take(item, wc, s, want);
  });
  shieldKit.guard(s); ctx.watchCookies(s);
}

// ---------- commands the interface can call ----------
const bridge = new importer.Bridge();
const anyTab = (id) => { for (const w of ctx.windows) for (const t of w.tabs) if (t.id === id) return t; return null; };
function tabInfo(t) {
  const out = { title: t.title, url: t.hush ? '' : t.shownUrl, asleep: t.asleep, frozen: !!t.frozen, blocked: t.blocked || 0 };
  if (t.wc) {
    const pids = new Set(t.wc.mainFrame.framesInSubtree.map((f) => f.osProcessId)); pids.add(t.wc.getOSProcessId());
    out.mb = Math.round(app.getAppMetrics().filter((m) => pids.has(m.pid)).reduce((n, m) => n + (m.memory.privateBytes || m.memory.workingSetSize), 0) / 1024);
    out.shared = [...ctx.windows].flatMap((w) => w.tabs).filter((x) => x !== t && x.wc && x.wc.getOSProcessId() === t.wc.getOSProcessId()).length;
  }
  return out;
}
// Security updates: Electron carries Chromium's fixes, so a newer Electron is the update.
const buildInfo = (() => { try { return JSON.parse(fs.readFileSync(path.join(process.resourcesPath, 'update-root.json'), 'utf8')); } catch { return null; } })();
async function checkUpdate(now) {
  const st = ctx.updates.data;
  if (now || Date.now() - (st.checked || 0) > 86400e3) try {
    const r = await ctx.session.fetch('https://registry.npmjs.org/electron/latest'); const v = (await r.json()).version;
    if (/^\d+\.\d+\.\d+$/.test(v)) { st.latest = v; st.checked = Date.now(); ctx.updates.save(); }
  } catch { if (now) return { error: 'Could not check. Are you online?' }; }
  const newer = !!st.latest && st.latest.localeCompare(process.versions.electron, undefined, { numeric: true }) > 0;
  return { newer, latest: st.latest, current: process.versions.electron, can: !!buildInfo && fs.existsSync(path.join(buildInfo.root, 'scripts/update.cmd')) };
}
function runUpdate() {
  if (!buildInfo) return;
  require('child_process').spawn('cmd.exe', ['/c', 'start', 'Browser553 update', 'cmd', '/c', path.join(buildInfo.root, 'scripts', 'update.cmd')], { detached: true, stdio: 'ignore', cwd: buildInfo.root }).unref();
  app.quit();
}
const addBookmarks = (list) => {
  const have = new Set(ctx.bookmarks.data.map((b) => b.url + '\n' + b.folder)), add = list.filter((b) => !have.has(b.url + '\n' + b.folder));
  ctx.bookmarks.data.push(...add); bookmarksChanged(); return { n: add.length };
};
const removeCookies = async (l) => { for (const c of [].concat(l)) await ctx.session.cookies.remove(`http${c.secure ? 's' : ''}://${c.domain.replace(/^\./, '')}${c.path}`, c.name); await ctx.session.cookies.flushStore(); };
// Mutes or lowers one tab. Runs in every frame, because players often live inside frames.
const setVolume = (t, v) => { t.volume = v; if (t.wc) for (const f of t.wc.mainFrame.framesInSubtree) f.executeJavaScript(`globalThis[Symbol.for('b553.volume')]?.(${v})`).catch(() => {}); };
ctx.setVolume = setVolume;
// Is there a Google sign-in here? YouTube keeps its own copy, so check both.
ctx.putCookie = async (ses, c, old) => {
  if (!c.name && !c.value) throw new Error('Give the cookie a name.');
  const host = String(c.domain || '').trim().replace(/^\./, ''); if (!/^[\w.-]+$/.test(host)) throw new Error('That website name is not valid.');
  const r = { url: `http${c.secure ? 's' : ''}://${host}${c.path || '/'}`, name: c.name, value: c.value, path: c.path || '/', secure: !!c.secure, httpOnly: !!c.httpOnly, sameSite: c.sameSite || 'unspecified', ...(c.hostOnly ? {} : { domain: '.' + host }), ...(c.expirationDate ? { expirationDate: +c.expirationDate } : {}) };
  if (r.sameSite === 'no_restriction' && !r.secure) throw new Error('Cookies shared with every site must be “secure only”.');
  await ses.cookies.set(r);
  if (old && (old.name !== c.name || old.path !== r.path || old.domain.replace(/^\./, '') !== host || !!old.hostOnly !== !!c.hostOnly)) await ses.cookies.remove(`http${old.secure ? 's' : ''}://${old.domain.replace(/^\./, '')}${old.path}`, old.name);
};
ctx.googleIn = async () => { const has = async (domain) => (await ctx.session.cookies.get({ domain })).some((c) => /^(SID|__Secure-[13]PSID)$/.test(c.name)); return await has('google.com') && await has('youtube.com'); };
const tabCmd = (fn) => (w, id, ...a) => { const t = w.tabs.find((x) => x.id === id); if (t) return fn(w, t, ...a); };
const CMD = {
  settings: () => publicSettings(), save: (_w, p) => saveSettings(p || {}),
  state: (w) => w.state(), slot: (w, r) => w.setSlot(r), bookmarks: () => ctx.bookmarks.data,
  newTab: (w, url) => { w.addTab(url ? { url: toUrl(url) } : {}); }, activate: tabCmd((w, t) => w.activate(t)), closeTab: tabCmd((w, t) => w.removeTab(t)),
  aiSide: (w, on) => w.aiSide(on), aiSlot: (w, r) => w.setSideSlot(r), aiPage: (w) => w.pageInfo(),
  moveTab: (w, id, to) => w.move(id, to), groupMenu: (w, id) => w.groupChipMenu(id), groupEdit: (w, id, o) => w.editGroup(id, o || {}), groupTab: (w, tab, id) => { const t = w.tabs.find((x) => x.id === tab); if (t) w.groupTabs([t], { id }); }, groupNew: (w, id) => { const t = w.tabs.find((x) => x.id === id) || w.active; if (t) w.newGroup([t]); }, groupClose: (w, id, tabs) => (tabs ? w.closeGroup(id) : w.ungroup(w.tabs.filter((t) => t.group === id))), groupSort: (w) => w.sorted(), tabMenu: tabCmd((w, t) => w.tabMenu(t)), mute: tabCmd((w, t) => { if (t.wc) { t.wc.setAudioMuted(!t.wc.isAudioMuted()); w.changed(); } }),
  // Middle click: open it behind the page you are on.
  behind: (w, what, x) => {
    const t = w.active, h = t?.wc?.navigationHistory; if (!t) return; let url = '';
    if (what === 'newTab' || what === 'go') url = x ? toUrl(x) : ctx.newTabUrl(); else if (what === 'open') url = 'browser553://' + x; else if (what === 'home') url = settings().homePage || ctx.newTabUrl(); else if (what === 'reload') url = t.url; else if (h && (what === 'back' || what === 'forward')) url = h.getEntryAtIndex(h.getActiveIndex() + (what === 'back' ? -1 : 1))?.url || '';
    if (url) w.addTab({ url, active: false, after: t });
  },
  // The small switch on a new tab: makes only this tab private. It always starts off.
  tabPrivate: (w, on) => { const t = w.active, i = w.tabs.indexOf(t); if (on == null) return { on: t.priv, window: w.isPrivate }; if (w.isPrivate || !!on === t.priv) return; w.addTab({ priv: !!on, url: isWeb(t.shownUrl) ? t.shownUrl : HOME, index: i }); w.removeTab(t); },
  go: (w, text) => { ctx.mcp?.yours(w.active); const u = toUrl(text), mine = ctx.apps.of(u); w.hideOverlay(); if (mine) return ctx.apps.open(w, mine); if (ctx.handOff(w.active, u, true)) return; if (w.active.hung) return w.active.restartPage(u); w.active.unfreeze(u); w.active.wc.loadURL(u).catch(() => {}); w.active.wc.focus(); },
  back: (w) => w.active.wc.navigationHistory.goBack(), forward: (w) => w.active.wc.navigationHistory.goForward(),
  reload: (w) => { const a = w.active; if (a.loading && !a.hung) a.wc.stop(); else a.refresh(); },
  bookmark: (w) => toggleBookmark(w), pip: (w) => { w.hideOverlay(); return popOut(w); }, open: (w, page) => { w.hideOverlay(); w.open(String(page)); },
  newWindow: (w, kind) => { w.hideOverlay(); if (kind === 'tor') { if (ctx.tor.state === 'on') ctx.newWindow({ tor: true }); else w.open('tor/?window=1'); } else ctx.newWindow({ isPrivate: !!kind }); }, zoom: (w, d) => { const wc = w.active.wc; zoom(w, d); return Math.round(wc.getZoomFactor() * 100); },
  zoomNow: (w) => zoomNow(w), print: (w) => { w.hideOverlay(); w.active.wc.print(); },
  find: (w, text, o) => { if (text) w.active.wc.findInPage(text, o); else w.active.wc.stopFindInPage('clearSelection'); },
  findStop: (w) => { w.active.wc.stopFindInPage('keepSelection'); w.active.wc.focus(); },
  answer: (w, id, choice) => w.answer(id, choice),
  overlay: (w, kind, rect, data) => w.showOverlay(kind, rect, data), overlaySize: (w, h) => w.sizeOverlay(h), overlayHide: (w) => w.hideOverlay(),
  suggest: (w, q) => {
    q = String(q).trim();
    if (!q) return [];
    const low = q.toLowerCase(), hit = (x) => (x.title || '').toLowerCase().includes(low) || (x.url || '').toLowerCase().includes(low);
    const tabs = w.tabs.filter((t) => t !== w.active && !isInternal(t.url) && hit(t)).slice(0, 3).map((t) => ({ kind: 'tab', id: t.id, title: t.title, url: t.url, icon: t.icon }));
    const marks = ctx.bookmarks.data.filter(hit).slice(0, 3).map((b) => ({ kind: 'bookmark', title: b.title, url: b.url, icon: b.icon }));
    const past = ctx.history.find(q, 6).map((h) => ({ kind: 'history', title: h.title, url: h.url, icon: h.icon }));
    const near = settings().sites.filter((x) => (x.alias + ' ' + x.name).toLowerCase().includes(low)).slice(0, 3).map((x) => ({ kind: 'site', title: x.name, url: x.url, note: x.alias }));
    const seen = new Set(), list = [...near, ...tabs, ...marks, ...past].filter((x) => !seen.has(x.url) && seen.add(x.url)).slice(0, 7);
    const direct = toUrl(q);
    if (isWeb(direct)) ctx.warm(direct);
    return [direct === ctx.searchUrl(q) ? { kind: 'search', title: q, note: engine()[0], url: direct } : { kind: 'go', title: q, url: direct }, ...list];
  },
  folderMenu: (w, folder) => {
    const build = (f) => {
      const all = ctx.bookmarks.data, subs = [...new Set(all.filter((b) => b.folder.startsWith(f + ' / ')).map((b) => f + ' / ' + b.folder.slice(f.length + 3).split(' / ')[0]))];
      return [...subs.map((x) => ({ label: x.split(' / ').at(-1), submenu: build(x) })), ...all.filter((b) => b.folder === f).map((b) => ({ label: (b.title || b.url).slice(0, 60).replace(/&/g, '&&'), click: () => w.addTab({ url: b.url, after: w.active }) }))];
    };
    Menu.buildFromTemplate(build(folder)).popup({ window: w.win });
  },
  siteMenu: (w) => {
    const t = w.active; let u; try { u = new URL(t.shownUrl); } catch { return; }
    if (!isWeb(u.href)) return;
    const mem = w.active.hush ? {} : ctx.permissions.data;
    const perm = (label, p) => ({ label, type: 'checkbox', enabled: !w.active.hush, checked: mem[u.origin + ' ' + p] === true, click: (m) => { mem[u.origin + ' ' + p] = m.checked; ctx.permissions.save(); t.wc.reload(); } });
    const toggle = (label, key, enabled) => { const l = settings()[key], no = l.includes(u.hostname); return { label, type: 'checkbox', enabled, checked: enabled && !no, click: () => { saveSettings({ [key]: no ? l.filter((h) => h !== u.hostname) : [...l, u.hostname] }); t.wc.reload(); } }; };
    Menu.buildFromTemplate([
      { label: u.protocol === 'https:' && !ctx.certPassed(u.href) ? `${u.hostname} — secure connection` : `${u.hostname} — not secure`, enabled: false }, { type: 'separator' },
      { label: `Block ads and trackers here${t.blocked ? ` (${t.blocked} blocked)` : ''}`, type: 'checkbox', enabled: settings().adblock !== 'off', checked: settings().adblock !== 'off' && !ctx.adRule(u.href), click: () => CMD.adSite(w, !!ctx.adRule(u.href)) },
      settings().siteLook !== 'off' && { label: 'Use my style here', type: 'checkbox', checked: !settings().siteLookOff.includes(u.hostname), click: () => { const l = settings().siteLookOff; saveSettings({ siteLookOff: l.includes(u.hostname) ? l.filter((h) => h !== u.hostname) : [...l, u.hostname] }); } },
      toggle('Hide my fingerprint here', 'fingerprintOff', settings().fingerprint), toggle('Block other companies’ cookies here', 'cookies3pOn', settings().block3p),
      { label: 'Forget cookies when I close the browser', type: 'checkbox', checked: settings().cookiesForget.includes(u.hostname), enabled: !w.active.hush, click: () => { const l = settings().cookiesForget; saveSettings({ cookiesForget: l.includes(u.hostname) ? l.filter((h) => h !== u.hostname) : [...l, u.hostname] }); } },
      { label: 'This site’s cookies', click: () => w.send('pop', { kind: 'cookies' }) },
      { label: 'Show parts I hid here', enabled: settings().hidden.some((x) => x.host === u.hostname), click: () => { CMD.unhide(w, u.hostname); t.wc.reload(); } }, { type: 'separator' },
      perm('Camera', 'camera'), perm('Microphone', 'microphone'), perm('Location', 'geolocation'), perm('Notifications', 'notifications'), { label: 'All permissions', click: () => w.open('library/#permissions') }, { type: 'separator' },
      { label: 'Forget this site (cookies and data)', click: async () => { await t.wc.session.clearData({ origins: [u.origin] }); t.wc.reload(); } },
    ].filter(Boolean)).popup({ window: w.win });
  },
  fill: (w) => {
    const t = w.active, wc = t.wc, origin = originOf(t.url), list = ctx.loginsFor(t.url);
    const fill = (p) => { if (originOf(wc.getURL()) === origin) wc.mainFrame.send('browser553:fill', { username: p.username, password: p.password }); };
    if (list.length === 1) fill(list[0]);
    else if (list.length) Menu.buildFromTemplate(list.map((p) => ({ label: p.username || '(no username)', click: () => fill(p) }))).popup({ window: w.win });
  },
  mood: (w) => ctx.mood.now1(w), newtab: () => ({ top: settings().shortcuts || ctx.history.top(8), blocked: ctx.blocked || 0 }),
  history: (_w, q, offset) => ctx.history.recent(q || '', offset || 0), historyRemove: (_w, urls) => ctx.history.remove(urls), historyClear: () => ctx.history.clear(),
  historySince: (_w, ms) => ctx.history.since(+ms), historySite: (_w, host) => ctx.history.site(String(host)), historyCount: () => ctx.history.count(), historyTitle: (_w, url, title) => ctx.history.setTitle(url, String(title).slice(0, 300)),
  // --- cookies ---
  cookies: async (_w, q) => { const l = await ctx.session.cookies.get({}); q = String(q || '').toLowerCase(); return l.filter((c) => !q || (c.domain + ' ' + c.name).toLowerCase().includes(q)).map(({ name, value, domain, hostOnly, path: p, secure, httpOnly, session: ses, expirationDate, sameSite }) => ({ name, value, domain, hostOnly, path: p, secure, httpOnly, session: ses, expirationDate, sameSite })); },
  cookieSave: async (_w, c, old) => {
    if (!c.name && !c.value) throw new Error('Give the cookie a name.');
    await ctx.putCookie(ctx.session, c, old);
  },
  cookieRemove: (_w, l) => removeCookies(l),
  cookieImport: async (_w, text) => { let l; try { l = JSON.parse(text); } catch { throw new Error('That isn’t a cookie list. It should be the JSON text that “Copy all” gives you.'); } return importer.setCookies(ctx.session, [].concat(l).filter((c) => c && c.domain && c.name !== undefined)); },
  bookmarkRemove: (_w, url) => { ctx.bookmarks.data = ctx.bookmarks.data.filter((b) => b.url !== url); bookmarksChanged(); },
  downloads: () => ctx.downloads.view(),
  downloadDo: (w, id, what) => {
    if (what === 'show' || what === 'open' || what === 'view') {
      const d = ctx.downloads.list.find((x) => x.id === id); if (!d) return;
      if (what === 'show') shell.showItemInFolder(d.path);
      else if (d.state === 'completed') { if (what === 'open') return shell.openPath(d.path); w.addTab({ url: `browser553://view/?d=${d.id}&n=${encodeURIComponent(d.name)}` }); }
    } else ctx.downloads.act(id, what);
  },
  passwords: () => ctx.vault.load().map(({ id, origin, username }) => ({ id, origin, username })),
  passwordCopy: (_w, id) => { const p = ctx.vault.load().find((x) => x.id === id); if (!p) return; clipboard.writeText(p.password); setTimeout(async () => { if ((await clipboard.readText().catch(() => '')) === p.password) clipboard.clear(); }, 30000); },
  passwordSave: (w, p) => {
    let origin; try { origin = new URL(/^https?:/i.test(p.site) ? p.site : 'https://' + p.site).origin; } catch { throw new Error('That website address isn’t valid.'); }
    if (!p.password) throw new Error('Type a password first.');
    ctx.vault.put(origin, String(p.username || ''), String(p.password)); ctx.vault.save(); w.changed();
  },
  passwordRemove: (w, id) => { ctx.vault.remove(id); w.changed(); },
  extensions: () => {
    const on = ctx.session.extensions.getAllExtensions().map((x) => { const m = x.manifest, o = m.options_page || (m.options_ui && m.options_ui.page) || null; ctx.extSeen.data[x.id] = { name: x.name, version: x.version, path: x.path, action: !!(m.action || m.browser_action) }; return { id: x.id, name: x.name, version: x.version, on: true, action: !!(m.action || m.browser_action), builtin: !!ctx.pipExt && x.id === ctx.pipExt.id, options: o, shown: !settings().hiddenExts.includes(x.id), icon: extIcon(x), permissions: [...(m.permissions || []), ...(m.host_permissions || [])].filter((p) => typeof p === 'string') }; });
    ctx.extSeen.save();
    return [...on, ...settings().offExts.filter((id) => ctx.extSeen.data[id] && !on.some((x) => x.id === id)).map((id) => ({ id, ...ctx.extSeen.data[id], icon: offIcon(ctx.extSeen.data[id], id), on: false, shown: false, permissions: [] }))];
  },
  extensionShow: (_w, id, on) => { saveSettings({ hiddenExts: on ? settings().hiddenExts.filter((x) => x !== id) : [...new Set([...settings().hiddenExts, id])] }); },
  extensionOn: async (_w, id, on) => {
    const seen = ctx.extSeen.data[id];
    if (on) { if (seen) await ctx.session.extensions.loadExtension(seen.path); saveSettings({ offExts: settings().offExts.filter((x) => x !== id) }); }
    else { CMD.extensions(); ctx.session.extensions.removeExtension(id); saveSettings({ offExts: [...new Set([...settings().offExts, id])] }); }
  },
  extensionOpen: (w, id) => { w.hideOverlay(); w.send('ext-open', id); },
  pipId: () => ctx.pipExt && ctx.pipExt.id,
  memory: () => Math.round(app.getAppMetrics().reduce((n, p) => n + (p.memory.privateBytes || p.memory.workingSetSize), 0) / 1024),
  sleepAll: async (w) => { let n = 0; for (const t of w.tabs) if (await t.sleep()) n++; return n; },
  copy: (_w, text) => clipboard.writeText(String(text)),
  clearData: async (_w) => { await ctx.session.clearStorageData(); await ctx.session.clearCache(); },
  // --- recognised sites ---
  siteHere: (w) => { const t = w.active, u = t.shownUrl; if (!isWeb(u)) return { fresh: true, site: ctx.apps.of(t.url) }; const x = ctx.siteFor(u); return { url: u, title: t.title, site: x || null }; },
  siteSave: async (w, x, sure) => {
    const id = x.id || require('crypto').randomUUID(), app = x.app ? ctx.appFrom(x.app) : undefined; let url; try { url = app ? 'browser553://app/?id=' + id : new URL(toUrl(x.url)).href; } catch { throw new Error('That address isn’t valid.'); }
    if (app && !String(x.alias || '').trim()) throw new Error('Write what you want to type to open it.');
    if (!app && !isWeb(url)) throw new Error('That address isn’t valid.');
    const scope = ['site', 'path', 'page'].includes(x.scope) ? x.scope : 'site'; if (x.query === false) url = url.split('?')[0];
    const alias = String(x.alias || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
    if (alias && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(\/[\w.-]+)*$/.test(alias)) throw new Error('Use only letters, numbers, dots, dashes and / in the name.');
    if (alias.startsWith('org.')) throw new Error('Names can’t start with “org.”, because that opens the original site.');
    const others = settings().sites.filter((o) => o.id !== x.id), clash = alias && others.find((o) => o.alias === alias), host = alias.split('/')[0];
    if (!sure && clash) return { used: `You already use ${alias} for ${clash.name}. Use it here instead?`, ok: false };
    if (!sure && host.includes('.') && (app || new URL(url).hostname !== host)) {
      const real = settings().ip === 'direct' ? await Promise.race([ctx.session.resolveHost(host).then((r) => r.endpoints.length > 0, () => false), new Promise((r) => setTimeout(r, 3000, false))]) : false;
      if (real) return { used: `${host} is already a real website. If you use it anyway, type org.${host} to reach the real one.`, ok: false };
    }
    const site = { id, ...(app ? { app } : {}), name: String(x.name || '').trim().slice(0, 60) || (app ? path.basename(app.path) : new URL(url).hostname), alias, url, complete: x.complete !== false, scope, query: x.query !== false, show: x.show !== false, zoom: +x.zoom >= 25 && +x.zoom <= 500 ? +x.zoom : 0, mute: !!x.mute, night: x.night === false ? false : true };
    saveSettings({ sites: [...others.map((o) => (o === clash ? { ...o, alias: '' } : o)), site] });
    for (const v of ctx.windows) { v.changed(); if (v.active && v.active.wc) ctx.applySite(v.active); }
    return { ok: true };
  },
  siteRemove: (_w, id) => { saveSettings({ sites: settings().sites.filter((x) => x.id !== id) }); for (const v of ctx.windows) v.changed(); },
  unsaved: (w, on) => { (ctx.from || w.active).unsaved = !!on; },
  shareChoose: (w, id, sound) => w.share?.(id, sound),
  mediaState: () => ({ microphone: systemPreferences.getMediaAccessStatus('microphone'), camera: systemPreferences.getMediaAccessStatus('camera') }),
  mediaSettings: (_w, k) => shell.openExternal(k === 'camera' ? 'ms-settings:privacy-webcam' : 'ms-settings:privacy-microphone'),
  // --- sound ---
  mixer: () => [...ctx.windows].flatMap((v) => v.tabs.filter((t) => t.wc && (t.wc.isCurrentlyAudible() || t.heard || t.wc.isAudioMuted())).map((t) => ({ id: t.id, title: t.title, icon: t.hush ? null : t.icon, url: t.hush ? '' : t.shownUrl, playing: t.wc.isCurrentlyAudible(), muted: t.wc.isAudioMuted(), volume: t.volume ?? 1 }))),
  volume: (_w, id, v) => { const t = anyTab(id); if (t) setVolume(t, Math.max(0, Math.min(1, +v || 0))); },
  muteAny: (_w, id, on) => { const t = anyTab(id); if (t && t.wc) { t.wc.setAudioMuted(!!on); t.win.changed(); } },
  goTab: (_w, id) => { const t = anyTab(id); if (t) { t.win.activate(t); t.win.win.focus(); } },
  // --- memory ---
  tabInfo: tabCmd((_w, t) => tabInfo(t)),
  // --- torrents ---
  torrentAdd: async (_w, m, u) => {
    if (m) { if (!/^magnet:\?/i.test(m)) throw new Error('That isn’t a magnet link.'); return ctx.torrents.add(m); }
    if (!isWeb(u)) throw new Error('That isn’t a torrent link.');
    const r = await ctx.session.fetch(u); if (!r.ok) throw new Error('The website answered ' + r.status + '.');
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > 20e6 || b[0] !== 0x64) throw new Error('That file isn’t a torrent.');
    return ctx.torrents.add(b);
  },
  torrentFile: async (w) => { const r = await dialog.showOpenDialog(w.win, { filters: [{ name: 'Torrent', extensions: ['torrent'] }], properties: ['openFile'] }); return r.canceled ? null : ctx.torrents.add(await fs.promises.readFile(r.filePaths[0])); },
  torrent: (_w, hash) => ctx.torrents.jobs.get(hash) || null, torrentsAll: () => [...ctx.torrents.jobs.values()],
  torrentKeep: async (_w, hash, files, on) => {
    const j = ctx.torrents.jobs.get(hash); if (!j) return;
    if (on) { const need = files.reduce((n, i) => n + (j.files[i] ? j.files[i].size - j.files[i].got : 0), 0), { bavail, bsize } = await fs.promises.statfs(ctx.torrents.dir); if (bavail * bsize < need + 100e6) throw new Error('Not enough free disk space for this.'); }
    ctx.torrents.send({ cmd: 'keep', hash, files, on });
  },
  torrentWatch: (_w, hash, file) => { ctx.torrents.send({ cmd: 'watch', hash, file }); return file == null ? null : ctx.torrents.url(hash, file); },
  torrentPause: (_w, hash, on) => ctx.torrents.send({ cmd: 'pause', hash, on }), torrentRemove: (_w, hash) => ctx.torrents.send({ cmd: 'remove', hash }),
  torrentShow: (_w, hash, i) => { const f = ctx.torrents.jobs.get(hash)?.files[i]; const p = f && path.resolve(ctx.torrents.dir, f.path); if (p && p.startsWith(path.resolve(ctx.torrents.dir)) && fs.existsSync(p)) shell.showItemInFolder(p); else shell.openPath(ctx.torrents.dir); },
  // --- tor, updates, planner, insecure pages ---
  tor: () => ctx.tor.info(), torStart: () => ctx.tor.start().then(() => ctx.tor.info(), () => ctx.tor.info()), torStop: () => ctx.tor.stop(), torWindow: (_w, url) => { if (ctx.tor.state === 'on') ctx.newWindow({ tor: true, urls: [isWeb(url) ? url : HOME] }); },
  // Open a site whose certificate is wrong. Only from the warning itself, and only for the certificate that was shown there.
  certOpen: (w, url, always) => {
    const t = w.active, h = new URL(url).hostname, bad = ctx.badCerts.get(h); if (!bad || bad.revoked || !t.url.startsWith('browser553://error/') || new URL(t.url).searchParams.get('url') !== url) return false;
    ctx.certOnce.set(h, bad.print); if (always === true && !w.isPrivate) saveSettings({ certTrusted: { ...settings().certTrusted, [h]: bad.print } }); t.wc.loadURL(url).catch(() => {}); return true;
  },
  insecure: (w, url, always) => { const h = new URL(url).hostname; shieldKit.httpAllowed.add(h); if (always === true && !settings().httpTrusted.includes(h)) saveSettings({ httpTrusted: [...settings().httpTrusted, h] }); w.active.wc.loadURL(url.replace(/^https:/, 'http:')).catch(() => {}); },
  update: () => checkUpdate(true), updateRun: () => runUpdate(),
  planner: () => ctx.planner.view(), plan: (_w, what, a) => ctx.planner.do(String(what), a || {}),
  unhide: (_w, host) => saveSettings({ hidden: settings().hidden.filter((x) => x.host !== host) }),
  adRefresh: () => shieldKit.load(true),
  // The ad blocker button.
  adTotals: () => ({ ...ctx.adTotals.data }), adInfo: (w) => { const t = w.active, s = settings(), web = isWeb(t.shownUrl), site = web ? shieldKit.domain(t.shownUrl) || new URL(t.shownUrl).hostname : ''; return { site, level: s.adblock, on: web && !ctx.adRule(t.shownUrl), pause: Math.max(0, (ctx.adPause || 0) - Date.now()), here: t.blocked || 0, all: ctx.blocked || 0, total: { ...ctx.adTotals.data }, list: [...(t.blocks || [])].sort((a, b) => b[1] - a[1]).slice(0, 60), allow: s.adAllow.filter((x) => x.site === site).map((x) => x.host), off: s.adblockOff, hid: s.hidden.filter((x) => web && x.host === new URL(t.shownUrl).hostname).length, at: shieldKit.listsAt() }; },
  adSite: (w, on) => { const t = w.active; if (!isWeb(t.shownUrl)) return; const site = shieldKit.domain(t.shownUrl) || new URL(t.shownUrl).hostname, rest = settings().adblockOff.filter((d) => { const h = new URL(t.shownUrl).hostname; return !(h === d || h.endsWith('.' + d)); }); saveSettings({ adblockOff: on ? rest : [...rest, site] }); t.wc.reloadIgnoringCache(); },
  adHost: (w, host, on) => { const t = w.active, site = shieldKit.domain(t.shownUrl) || new URL(t.shownUrl).hostname; saveSettings({ adAllow: [...settings().adAllow.filter((x) => !(x.site === site && x.host === host)), ...(on ? [{ site, host: String(host) }] : [])] }); t.wc.reloadIgnoringCache(); },
  adBack: (w, d) => { saveSettings({ adblockOff: settings().adblockOff.filter((x) => x !== d) }); },
  adPause: (w, min) => { clearTimeout(ctx.adTimer); ctx.adPause = min ? Date.now() + min * 60000 : 0; const show = () => { for (const v of ctx.windows) v.changed(); }; if (min) ctx.adTimer = setTimeout(show, min * 60000 + 100); show(); if (isWeb(w.active.shownUrl)) w.active.wc.reloadIgnoringCache(); }, about: () => ({ version: app.getVersion(), chromium: process.versions.chrome, electron: process.versions.electron, blocker: !!ctx.blocker }),
  pop: (w, kind) => w.pop(kind),
  // --- import ---
  importScan: () => importer.scan(),
  importFrom: async (w, id, want) => {
    const { dir, fox } = importer.source(id), out = {}, say = (t) => broadcast('import-progress', t);
    const step = async (key, label, fn) => { if (!want[key]) return; say(label); try { out[key] = await fn(); } catch (e) { out[key] = { error: e.message }; } };
    await step('bookmarks', 'Copying bookmarks…', async () => addBookmarks(fox ? await importer.foxBookmarks(dir) : importer.readBookmarks(dir)));
    await step('history', 'Copying history…', async () => { const h = await importer.readHistory(dir, fox); ctx.history.merge(h); ctx.trimHistory(); return { n: h.length }; });
    if (fox) await step('cookies', 'Copying sign-ins…', async () => importer.setCookies(ctx.session, await importer.foxCookies(dir)));
    else {
      await step('extensions', 'Installing extensions…', () => importer.importExtensions(dir, ctx.session, path.join(app.getPath('userData'), 'Extensions'), say));
      await step('siteData', 'Copying site data…', async () => ({ bytes: await importer.stageSiteData(dir) }));
    }
    return out;
  },
  importBookmarksFile: async (w) => {
    const r = await dialog.showOpenDialog(w.win, { title: 'Choose a bookmarks file', filters: [{ name: 'Bookmarks', extensions: ['html', 'htm'] }], properties: ['openFile'] });
    return r.canceled ? null : addBookmarks(importer.parseBookmarksFile(await fs.promises.readFile(r.filePaths[0], 'utf8')));
  },
  bridgeStart: async (_w, open) => { ctx.bridgeDir = await bridge.start(ctx.session, async (r) => {
    ctx.braveTabs = r.tabs; const google = await ctx.googleIn();
    broadcast('bridge', { ok: r.ok, failed: r.failed, tabs: r.tabs.length, google }); bridge.stop();
    if (google) for (const v of ctx.windows) if (!v.isPrivate) for (const t of v.tabs) if (t.wc && /^https:\/\/([\w-]+\.)*(youtube|google)\.[a-z.]+\//.test(t.url) && !/^https:\/\/accounts\./.test(t.url)) t.wc.reload();
  }, { auto: !ctx.noAuto, open: open || '' }); return ctx.bridgeDir; },
  bridgeStop: () => bridge.stop(), bridgeShow: () => { if (ctx.bridgeDir) shell.showItemInFolder(path.join(ctx.bridgeDir, 'manifest.json')); },
  braveTabs: (w) => { const l = ctx.braveTabs || []; l.forEach((t) => w.addTab({ ...t, active: false, asleep: true })); ctx.braveTabs = []; return l.length; },
  passwordsImport: async (w) => {
    const r = await dialog.showOpenDialog(w.win, { title: 'Choose the passwords file', filters: [{ name: 'CSV', extensions: ['csv'] }], properties: ['openFile'] });
    if (r.canceled) return null;
    ctx.csv = r.filePaths[0];
    const n = importer.importPasswords(await fs.promises.readFile(ctx.csv, 'utf8'), ctx.vault); w.changed();
    return { n, file: path.basename(ctx.csv) };
  },
  passwordsDeleteFile: async () => { if (ctx.csv) { await fs.promises.rm(ctx.csv, { force: true }); ctx.csv = null; } },
  restart: () => { for (const w of ctx.windows) { ctx.saveSession(true); break; } for (const w of ctx.windows) if (!w.canClose()) return; ctx.leaving = true; app.relaunch(); app.quit(); },
};
require('./bring')(ctx, CMD, { importer, broadcast }); require('./translate')(ctx, CMD, { saveSettings }); require('./slow')(ctx, CMD); require('./detect')(ctx, CMD, { broadcast }); require('./media')(ctx, CMD, { broadcast }); require('./pack')(ctx, CMD, { broadcast }); require('./turn')(ctx, CMD, { broadcast });
more(ctx, CMD, { toUrl, saveSettings, isWeb, isInternal, focusedNormal, focused, anyTab, zoom, popOut, bookmarksChanged, broadcast, importer, addBookmarks, readKeys, PARTITION, ASK, settings, HOME });
// Pages that show things from outside (files, articles, torrents, shops) may only use what they need. If one of them is ever tricked,
// it still can't reach passwords, cookies, backups, extensions, the AI key or a waiting upload.
const COMMON = ['settings', 'behind', 'newTab', 'go', 'reload', 'copy'], LIMITED = {
  view: [...COMMON, 'copyPng', 'open', 'fileApp', 'fileInfo', 'fileMake', 'fileNew', 'filePaint', 'fileSave', 'fileShow', 'fileText', 'fileUnzip', 'fileUrl', 'fileZip', 'filesDropped', 'fileAdd', 'filesOpen', 'streamAsk', 'streamUse', 'streamReset', 'unsaved'],
  reader: [...COMMON, 'article', 'docSave', 'reader', 'save'], torrent: [...COMMON, 'save', 'torrent', 'torrentAdd', 'torrentFile', 'torrentKeep', 'torrentPause', 'torrentRemove', 'torrentShow', 'torrentWatch', 'torrentsAll'],
  work: [], app: ['settings', 'copy', 'appInfo', 'appStart', 'appStop', 'appInput', 'appShow'], away: [...COMMON, 'awayHere', 'awayOpen', 'open', 'protected', 'save'], prices: [...COMMON, 'couponVote', 'coupons', 'open', 'priceAdd', 'priceCheck', 'priceCompare', 'priceDrop', 'priceTarget', 'prices', 'save'],
}, MAYSAVE = { reader: /^reader$/, torrent: /^torrent/, away: /^protected/, prices: /^price/ };
ctx.mayCall = (url, cmd, args) => { const h = new URL(url).hostname, l = LIMITED[h]; if (!l) return true; if (cmd === 'go' && ctx.apps.of(toUrl(args[0]))) return false; return l.includes(cmd) && (cmd !== 'save' || (args[0] && Object.keys(args[0]).every((k) => MAYSAVE[h]?.test(k)))); };
ipcMain.handle('browser553', async (e, cmd, ...args) => {
  const f = e.senderFrame;
  if (!f || f.parent || !isInternal(f.url) || /^browser553:\/\/(file|icon|sketch)\//.test(f.url)) throw new Error('Not allowed');
  if (ctx.early?.id === e.sender.id) await ctx.early.waiting; // its window is still getting ready
  const w = winOf(e.sender);
  if (!w) return; if (!Object.hasOwn(CMD, cmd)) return logError(new Error(`${f.url.slice(0, 60)} asked for “${String(cmd).slice(0, 40)}”, which doesn’t exist`));
  if (!ctx.mayCall(f.url, cmd, args)) throw new Error('This page isn’t allowed to do that.');
  ctx.from = ctx.tabs.get(e.sender.id) || null; try { return CMD[cmd](w, ...args); } finally { ctx.from = null; } // the page that asks isn't always the one in front
});
ipcMain.on('browser553:popped', (e) => { const f = e.senderFrame, next = f && hasNext(f.url) ? () => { try { if (!f.isDestroyed()) f.executeJavaScript(NEXT, true).catch(() => {}); } catch {} } : null; ctx.pipFrame = frame(process.pid, BrowserWindow.getAllWindows().filter((x) => !x.isDestroyed()).map((x) => x.getNativeWindowHandle().readBigUInt64LE()), next); });
ipcMain.on('browser553:drm', async (e) => {
  const t = ctx.tabs.get(e.sender.id), b = protect.chosen(settings()); if (!t || !b || t.hush || settings().protectedIn === 'off') return; const h = new URL(t.url).hostname; if (settings().protectedNever.includes(h)) return;
  const r = await t.win.ask(`${h} plays protected video or music, which only works in some browsers. Open it in ${b.name}?`, ['Open in ' + b.name, 'Always for this site', 'Not here'], { tab: t, key: 'drm' });
  if (r === 'Not here') saveSettings({ protectedNever: [...settings().protectedNever, h] }); else if (r === 'Always for this site') { saveSettings({ protectedMore: [...settings().protectedMore, h] }); ctx.handOff(t, t.url, true); } else if (r) protect.open(t.url, settings());
});
// YouTube had to be restarted. If another ad blocker is running as well, that is almost always the reason.
ipcMain.on('browser553:yt', async (e) => {
  ctx.healed = (ctx.healed || 0) + 1; const t = ctx.tabs.get(e.sender.id); if (!t || ctx.askedYt) return; const x = ctx.session.extensions.getAllExtensions().find((k) => /blockify|ad ?block|ublock|adguard|ghostery/i.test(k.name)); if (!x) return; ctx.askedYt = true;
  const r = await t.win.ask(`YouTube keeps getting stuck because “${x.name.slice(0, 40)}” blocks ads too. Browser553 already does that. Turn the extension off and reload this page once?`, ['Turn it off', 'Keep it'], { tab: t, key: 'yt', sticky: true }); if (r === 'Turn it off') { await CMD.extensionOn(t.win, x.id, false); if (t.wc) t.wc.reload(); }
});
ipcMain.on('browser553:login-seen', async (e, d) => {
  const f = e.senderFrame, t = ctx.tabs.get(e.sender.id);
  if (!f || f.parent || !t || t.hush || !settings().savePasswords || typeof d.password !== 'string' || !d.password || d.password.length > 500) return;
  const origin = originOf(f.url), username = String(d.username || '').slice(0, 300);
  if (!/^https:/.test(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(origin)) return;
  const known = ctx.vault.forOrigin(origin).find((p) => p.username === username);
  if ((known && known.password === d.password) || ctx.neverSave.data[origin]) return;
  const r = await t.win.ask(`${known ? 'Update' : 'Save'} the password for ${username || 'this account'} on ${new URL(origin).host}?`, [known ? 'Update' : 'Save', 'Not now', 'Never here'], { tab: t, key: 'pw ' + origin, sticky: true });
  if (r === 'Save' || r === 'Update') { ctx.vault.put(origin, username, d.password); ctx.vault.save(); t.win.changed(); }
  if (r === 'Never here') { ctx.neverSave.data[origin] = true; ctx.neverSave.save(); }
});

// ---------- start ----------
// Older settings used on/off for the ad blocker and different page addresses.
function migrate() {
  const s = settings(), old = 'mal' + 'low://';
  if (s.restore === false) { s.startup = 'newtab'; s.restore = true; }
  if (typeof s.adblock === 'boolean') s.adblock = s.adblock ? 'strong' : 'off';
  const fix = (o) => JSON.parse(JSON.stringify(o).replaceAll(old, 'browser553://'));
  ctx.sessionFile.data = fix(ctx.sessionFile.data); ctx.settings.save();
}
async function start() {
  Menu.setApplicationMenu(null); ctx.settings = new JsonFile('settings.json', DEFAULTS); { const d = ctx.settings.data; if (d.updateTell === false) d.updateMode = 'off'; delete d.updateTell; if (d.priceFrom === 'il') d.priceFrom = 'IL'; if (d.priceHeb) d.priceLang = 'he'; delete d.priceHeb; } // older versions knew only Israel and Hebrew
  if (!ctx.settings.data.asksWhere) { ctx.settings.data.asksWhere = true; ctx.settings.data.downloadAsk = true; ctx.settings.save(); }
  protocol.handle('browser553', serveUI(() => ctx.session, false));
  ElectronChromeExtensions.handleCRXProtocol(session.defaultSession); // before the first window: a page only knows the addresses that existed when it opened, and extensions' pictures have their own
  ctx.sessionFile = new JsonFile('session.json', { windows: [] });
  { const s = ctx.settings.data, l = ctx.sessionFile.data.windows || [], back = s.startup === 'restore' && s.restore && l.length, hid = process.argv.includes('--background') && !!s.background; if (!hid) ctx.early = earlyWindow(ctx, back ? l[0].bounds : undefined); }
  ctx.bookmarks = new JsonFile('bookmarks.json', []);
  ctx.permissions = new JsonFile('permissions.json', {});
  ctx.extSeen = new JsonFile('extensions.json', {});
  ctx.updates = new JsonFile('updates.json', {});
  ctx.neverSave = new JsonFile('never-save.json', {});
  ctx.prices = new JsonFile('prices.json', []); ctx.permTimes = new JsonFile('permission-times.json', {});
  migrate();
  ctx.history = new History();
  ctx.trimHistory();
  ctx.planner = new Planner(ctx, new JsonFile('planner.json', structuredClone(EMPTY)));
  ctx.vault = new Vault();
  ctx.docs = new Docs(ctx); ctx.icons = new Icons(ctx); ctx.downloads.open(); globalThis.B553_ALLDAY = settings().calAllDay; readKeys();
  ctx.session = session.fromPartition(PARTITION);
  ctx.tor = new Tor(ctx);
  shieldKit = privacy(ctx);
ctx.plainOnly = (...a) => shieldKit.plainOnly(...a);
  applyDns();
  setupSession(ctx.session, false);
  await ctx.tidyCookies().catch(() => {}); await require('./backup').finish(ctx, importer).catch(logError); await ctx.bringSession().catch(logError);
  await ctx.applyNetwork(); // before the first page, so nothing slips out
  const s = settings(), old = ctx.sessionFile.data.windows || [];
  nativeTheme.themeSource = s.darkSites === 'theme' ? (Themes.isDark(Themes.find(s)) ? 'dark' : 'light') : s.darkSites;
  setInterval(() => ctx.trimHistory(), 3600e3);
  ctx.lastNight = JSON.stringify([s.night, nightNow(s.night)]);

  const tabOf = (wc) => ctx.tabs.get(wc.id);
  for (const type of ['frame', 'service-worker']) ctx.session.registerPreloadScript({ id: 'b553-ext-' + type, type, filePath: path.join(__dirname, 'preload-ext.js') });
  ctx.extensions = new ElectronChromeExtensions({
    session: ctx.session,
    createTab: async (d) => {
      const w = focusedNormal() || ctx.newWindow();
      const t = w.addTab({ url: d.url || HOME, active: d.active !== false, index: d.index });
      t.wake();
      return [t.wc, w.win];
    },
    selectTab: (wc) => { const t = !ctx.addingTab && tabOf(wc); if (t) t.win.activate(t); },
    removeTab: (wc) => { const t = tabOf(wc); if (t) t.win.removeTab(t); },
    createWindow: async (d) => ctx.newWindow({ urls: [].concat(d.url || HOME) }).win,
    removeWindow: async (win) => { if (!win.isDestroyed()) win.close(); },
  });
  // A frame can be gone by the time the extension part looks at it. That must not stop the page itself.
  const nav = ctx.extensions.api?.webNavigation || {}; for (const k of Object.keys(nav)) if (/^on[A-Z]/.test(k) && typeof nav[k] === 'function') { const f = nav[k]; nav[k] = (...a) => { try { return f(...a); } catch {} }; }

  const urls = system.fromArgs(ctx, process.argv.slice(1)), quietly = process.argv.includes('--background') && !!s.background;
  if (s.startup === 'pages' && s.startPages.length) ctx.newWindow({ urls: s.startPages, show: !quietly });
  else if (s.startup === 'restore' && s.restore && old.length) old.forEach((w) => ctx.newWindow({ ...w, show: !quietly })); else ctx.newWindow({ urls: s.welcomed ? [HOME] : ['browser553://welcome/'] });
  if (s.welcomed && !s.introSeen && !quietly && !process.env.BROWSER553_DATA) focused().addTab({ url: 'browser553://welcome/' }); // once, for people who already used an older version
  urls.forEach((url) => focused().addTab({ url }));

  ctx.priceTool = new Prices(ctx); ctx.mcp = new Mcp(ctx); ctx.mcp.apply(); ctx.mcp.restore(); require('./agent')(ctx, CMD, { saveSettings }); system.tray(ctx); ctx.autoBackup(); require('./updater')(ctx, CMD, { broadcast, root: buildInfo?.root }); if (settings().aiSideOpen) for (const w of ctx.windows) if (!w.isPrivate) w.aiSide(true, true);
  // Everything below can wait until your first page is there. A website does not wait: the ad blocker comes first then.
  await Promise.race([new Promise((r) => setTimeout(r, 1500)), Promise.all([...ctx.windows].map((w) => w.active?.wc).filter((wc) => wc && isInternal(wc.getURL() || HOME) && wc.isLoading()).map((wc) => new Promise((r) => { wc.once('did-finish-load', r); wc.once('destroyed', r); wc.once('did-start-navigation', (_e, u) => { if (isWeb(u)) r(); }); })))]);
  await loadPipExtension().catch((e) => console.error('PiP extension:', e.message));
  shieldKit.load();
  if (settings().ip === 'tor') ctx.tor.start().catch(() => {});
  for (const d of settings().devExts) await ctx.session.extensions.loadExtension(d, { allowFileAccess: true }).catch((e) => console.error('Extension', d, e.message));
  require('electron-chrome-web-store').installChromeWebStore({
    session: ctx.session,
    beforeInstall: async (d) => {
      const r = await dialog.showMessageBox((focused() || {}).win, { type: 'question', message: `Add “${d.localizedName}” to Browser553?`, detail: 'Extensions can read and change the pages you visit. Only add ones you trust.', buttons: ['Add', 'Cancel'], defaultId: 0, cancelId: 1 });
      return { action: r.response === 0 ? 'allow' : 'deny' };
    },
  }).catch((e) => console.error('Web store:', e.message)).then(() => { for (const id of settings().offExts) if (ctx.session.extensions.getExtension(id)) { CMD.extensions(); ctx.session.extensions.removeExtension(id); } });
  setTimeout(async () => { const u = await checkUpdate(); const w = focusedNormal(); if (u.newer && u.can && w && await w.ask(`Security update ready (${u.latest}). It takes a few minutes and reopens Browser553.`, ['Update now', 'Later'], { key: 'update' }) === 'Update now') runUpdate(); }, process.env.BROWSER553_DATA ? 1e9 : 60000);

  setInterval(() => {
    const set = settings().sleepMinutes, tight = set > 5 && require('os').freemem() / require('os').totalmem() < .1, min = tight ? 5 : set, now = JSON.stringify([settings().night, nightNow(settings().night)]);
    if (now !== ctx.lastNight) applyLook(); // scheduled night mode turned on or off
    if (min) for (const w of ctx.windows) for (const t of w.tabs) if (t.view && t !== w.active && !t.pinned && Date.now() - t.lastActive > min * 60000) t.sleep();
  }, 30000);
}
ctx.badCerts = new Map(); ctx.certOnce = new Map();
// True while a site is open only because you said so.
ctx.certPassed = (url) => { try { const h = new URL(url).hostname, b = ctx.badCerts.get(h); return /^https:/.test(url) && !!b && (ctx.certOnce.get(h) === b.print || settings().certTrusted[h] === b.print); } catch { return false; } };
app.on('certificate-error', (e, _wc, url, error, cert, done) => {
  let h; try { h = new URL(url).hostname; } catch { return; }
  const bad = { print: cert.fingerprint, ends: cert.validExpiry * 1000, starts: cert.validStart * 1000, revoked: /REVOKED|PINNED/.test(error) }; ctx.badCerts.set(h, bad);
  if (!bad.revoked && (ctx.certOnce.get(h) === bad.print || (ctx.settings && settings().certTrusted[h] === bad.print))) { e.preventDefault(); done(true); }
});
app.on('second-instance', (_e, argv) => {
  const w = focused(), urls = system.fromArgs(ctx, argv.slice(1));
  if (!w) return; if (!w.win.isVisible()) w.win.show();
  urls.forEach((url) => w.addTab({ url }));
  if (w.win.isMinimized()) w.win.restore();
  w.win.focus();
});
app.on('before-quit', (e) => {
  if (!ctx.leaving) { for (const w of ctx.windows) if (!w.canClose()) { e.preventDefault(); ctx.quitting = false; return; } ctx.leaving = true; }
  ctx.saveSession(true); ctx.quitting = true; ctx.apps.stopAll(); ctx.downloads.keep(true); if (ctx.mcp) ctx.mcp.stop(); ctx.agent?.quit();
  // Give torrents and "forget on exit" cookies a moment to clean up.
  if (ctx.cleaned) return;
  e.preventDefault(); ctx.cleaned = true;
  if (ctx.torrents.proc) ctx.torrents.quit();
  const tidy = (async () => {
    await Promise.all([...ctx.windows].map((w) => w.lastSaves())); for (const w of ctx.windows) w.kept = true;
    await ctx.tidyCookies(); await ctx.keepSession(); await ctx.session.cookies.flushStore();
    if (ctx.torrents.proc) await new Promise((r) => ctx.torrents.proc.once('exit', r));
  })().catch(logError);
  Promise.race([tidy, new Promise((r) => setTimeout(r, 2500))]).then(() => { if (ctx.tor.proc) ctx.tor.proc.kill(); app.quit(); });
});
app.on('window-all-closed', () => app.quit());
ctx.logError = logError;
app.on('will-quit', () => { ctx.uploadClean?.(); try { ctx.adTotals?.flush(); } catch {} for (const f of [ctx.settings, ctx.bookmarks, ctx.permissions, ctx.neverSave, ctx.extSeen, ctx.updates, ctx.prices, ctx.permTimes, ctx.downloads.store, ctx.planner && ctx.planner.store]) if (f && (f.timer || f.busy)) f.flush(); if (ctx.history) ctx.history.db.close(); });

module.exports = { ctx, CMD, saveSettings, toUrl };
