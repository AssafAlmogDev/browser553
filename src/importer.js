'use strict';
// Brings another browser's profile into Browser553. Reads its files, never changes them.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { app } = require('electron');
const { DatabaseSync } = require('node:sqlite');
const installExtension = (...a) => require('electron-chrome-web-store').installExtension(...a);

const SITE_DATA = ['Local Storage', 'IndexedDB', 'Local Extension Settings', 'Sync Extension Settings'];
const LOCAL = () => process.env.BROWSER553_FAKE_HOME || process.env.LOCALAPPDATA || '', ROAMING = () => process.env.BROWSER553_FAKE_HOME || process.env.APPDATA || '';
// key: [name, where profiles live, address of its extensions page, address of its password export]
const BROWSERS = {
  brave: ['Brave', () => path.join(LOCAL(), 'BraveSoftware/Brave-Browser/User Data'), 'brave://extensions', 'brave://password-manager/settings'],
  chrome: ['Google Chrome', () => path.join(LOCAL(), 'Google/Chrome/User Data'), 'chrome://extensions', 'chrome://password-manager/settings'],
  edge: ['Microsoft Edge', () => path.join(LOCAL(), 'Microsoft/Edge/User Data'), 'edge://extensions', 'edge://wallet/passwords'],
  opera: ['Opera', () => path.join(ROAMING(), 'Opera Software/Opera Stable'), 'opera://extensions', 'opera://password-manager/settings'],
  operagx: ['Opera GX', () => path.join(ROAMING(), 'Opera Software/Opera GX Stable'), 'opera://extensions', 'opera://password-manager/settings'],
  vivaldi: ['Vivaldi', () => path.join(LOCAL(), 'Vivaldi/User Data'), 'vivaldi://extensions', 'vivaldi://password-manager/settings'],
  chromium: ['Chromium', () => path.join(LOCAL(), 'Chromium/User Data'), 'chrome://extensions', 'chrome://password-manager/settings'],
  yandex: ['Yandex', () => path.join(LOCAL(), 'Yandex/YandexBrowser/User Data'), 'browser://extensions', 'browser://passwords'],
  firefox: ['Firefox', () => path.join(ROAMING(), 'Mozilla/Firefox/Profiles'), '', 'about:logins'],
  librewolf: ['LibreWolf', () => path.join(ROAMING(), 'librewolf/Profiles'), '', 'about:logins'],
  zen: ['Zen', () => path.join(ROAMING(), 'zen/Profiles'), '', 'about:logins'],
};
const isFox = (key) => ['firefox', 'librewolf', 'zen'].includes(key);
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const isId = (s) => /^[a-p]{32}$/.test(s);
// "brave|Default" -> folder. Only folders found by a scan of a known browser are accepted.
function source(id) {
  const [key, name = ''] = String(id).split('|');
  if (!Object.hasOwn(BROWSERS, key) || !profiles(key).includes(name)) throw new Error('Unknown profile');
  return { key, name, label: BROWSERS[key][0], fox: isFox(key), root: BROWSERS[key][1](), extPage: BROWSERS[key][2], pwPage: BROWSERS[key][3], dir: path.join(BROWSERS[key][1](), name) };
}
function profiles(key) {
  const root = BROWSERS[key][1](), has = (d) => fs.existsSync(path.join(root, d, isFox(key) ? 'places.sqlite' : 'Preferences'));
  let l = []; try { l = fs.readdirSync(root).filter((d) => (isFox(key) || /^(Default|Profile \d+)$/.test(d)) && has(d)); } catch {}
  if (!isFox(key) && has('')) l.unshift(''); // Opera keeps its first profile in the root folder
  return l;
}

async function dirSize(dir) {
  let n = 0;
  for (const e of await fsp.readdir(dir, { withFileTypes: true, recursive: true }).catch(() => [])) {
    if (e.isFile()) n += (await fsp.stat(path.join(e.parentPath, e.name)).catch(() => ({ size: 0 }))).size;
  }
  return n;
}

function extensionInfo(dir, id) {
  const versions = fs.readdirSync(path.join(dir, 'Extensions', id)).filter((v) => /^\d/.test(v))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const folder = versions.length && path.join(dir, 'Extensions', id, versions.at(-1));
  const m = folder && readJson(path.join(folder, 'manifest.json'));
  if (!m) return null;
  let name = m.name;
  const key = /^__MSG_(.+)__$/.exec(name);
  if (key) {
    for (const loc of [m.default_locale, 'en', 'en_US']) {
      const msgs = loc && readJson(path.join(folder, '_locales', loc, 'messages.json'));
      const hit = msgs && Object.keys(msgs).find((k) => k.toLowerCase() === key[1].toLowerCase());
      if (hit) { name = msgs[hit].message; break; }
    }
  }
  return { id, name, folder, mv: m.manifest_version, hasKey: !!m.key };
}
function listExtensions(dir) {
  let ids = [];
  try { ids = fs.readdirSync(path.join(dir, 'Extensions')).filter(isId); } catch {}
  return ids.map((id) => { try { return extensionInfo(dir, id); } catch { return null; } }).filter(Boolean);
}

function readBookmarks(dir) {
  const out = [];
  const root = readJson(path.join(dir, 'Bookmarks'));
  if (!root) return out;
  const walk = (node, folder) => {
    for (const c of node.children || []) {
      if (c.type === 'url') { if (/^(https?|file|javascript):/.test(c.url) && !c.url.startsWith('javascript:')) out.push({ title: c.name, url: c.url, folder }); }
      else walk(c, folder ? folder + ' / ' + c.name : c.name);
    }
  };
  for (const [key, node] of Object.entries(root.roots || {})) if (node && node.children) walk(node, key === 'bookmark_bar' ? '' : node.name);
  return out;
}

// Works on a copy, so it is safe while the other browser is open.
async function withCopy(src, fn) {
  const tmp = path.join(app.getPath('temp'), 'b553-import-' + crypto.randomUUID());
  let db;
  try {
    for (const x of ['', '-wal']) if (fs.existsSync(src + x)) await fsp.copyFile(src + x, tmp + x);
    db = new DatabaseSync(tmp);
    return fn(db);
  } finally {
    if (db) db.close();
    for (const x of ['', '-journal', '-wal', '-shm']) await fsp.rm(tmp + x, { force: true });
  }
}
async function readHistory(dir, fox) {
  const src = path.join(dir, fox ? 'places.sqlite' : 'History');
  if (!fs.existsSync(src)) return [];
  // Chromium counts microseconds from 1601; do the maths in SQL to stay in safe integers.
  return withCopy(src, (db) => db.prepare(fox
    ? "SELECT url, title, visit_count AS visits, last_visit_date/1000 AS last FROM moz_places WHERE hidden=0 AND last_visit_date IS NOT NULL AND url LIKE 'http%' ORDER BY last_visit_date DESC LIMIT 50000"
    : "SELECT url, title, visit_count AS visits, last_visit_time/1000 - 11644473600000 AS last FROM urls WHERE hidden=0 AND url LIKE 'http%' ORDER BY last_visit_time DESC LIMIT 50000").all());
}
function foxBookmarks(dir) {
  return withCopy(path.join(dir, 'places.sqlite'), (db) => {
    const all = new Map(db.prepare('SELECT b.id,b.type,b.parent,b.title,b.guid,p.url FROM moz_bookmarks b LEFT JOIN moz_places p ON p.id=b.fk').all().map((r) => [r.id, r]));
    const folder = (id) => { const out = []; for (let f = all.get(id), n = 0; f && n < 30; f = all.get(f.parent), n++) { if (f.guid === 'toolbar_____' || f.guid === 'root________') break; out.unshift({ menu________: 'Bookmarks menu', unfiled_____: 'Other bookmarks', mobile______: 'Mobile' }[f.guid] || f.title || 'Folder'); } return out.join(' / '); };
    return [...all.values()].filter((r) => r.type === 1 && /^(https?|file):/.test(r.url || '')).map((r) => ({ title: r.title || r.url, url: r.url, folder: folder(r.parent) }));
  });
}
// Firefox does not lock its cookies, so sign-ins can be copied directly.
function foxCookies(dir) {
  return withCopy(path.join(dir, 'cookies.sqlite'), (db) => db.prepare("SELECT host,name,value,path,expiry,isSecure,isHttpOnly,sameSite FROM moz_cookies WHERE originAttributes=''").all().map((c) => ({
    domain: c.host, hostOnly: !c.host.startsWith('.'), name: c.name, value: c.value, path: c.path, secure: !!c.isSecure, httpOnly: !!c.isHttpOnly,
    sameSite: { 0: 'no_restriction', 1: 'lax', 2: 'strict' }[c.sameSite] || 'unspecified', expirationDate: c.expiry > 1e11 ? c.expiry / 1000 : c.expiry })));
}
function parseBookmarksFile(html) {
  const out = [], path = []; let name = null;
  const text = (s) => s.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e])).trim();
  for (const m of html.matchAll(/<h3([^>]*)>([\s\S]*?)<\/h3>|<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>|<dl>|<\/dl>/gi)) {
    if (m[2] !== undefined) name = /personal_toolbar_folder="true"/i.test(m[1]) ? '' : text(m[2]);
    else if (m[3] !== undefined) { const url = text(m[3]); if (/^(https?|file):/i.test(url)) out.push({ title: text(m[4]) || url, url, folder: path.filter(Boolean).join(' / ') }); }
    else if (/^<dl/i.test(m[0])) { path.push(name || ''); name = null; } else path.pop();
  }
  return out;
}

async function scan() {
  const out = [];
  for (const [key, [label, root, extPage, pwPage]] of Object.entries(BROWSERS)) {
    const fox = isFox(key), state = fox ? null : readJson(path.join(root(), 'Local State')), names = state?.profile?.info_cache || {};
    for (const p of profiles(key)) {
      const dir = path.join(root(), p), many = profiles(key).length > 1;
      let bookmarks = 0; try { bookmarks = (fox ? await foxBookmarks(dir) : readBookmarks(dir)).length; } catch {}
      out.push({ id: key + '|' + p, browser: label, name: label + (many ? ' – ' + (names[p]?.name || p.replace(/^[a-z0-9]+\./, '') || 'Main') : ''), fox, extPage, pwPage, bookmarks, google: (!fox && key !== 'edge' && names[p]?.user_name) || '',
        history: fs.existsSync(path.join(dir, fox ? 'places.sqlite' : 'History')), extensions: fox ? [] : listExtensions(dir).map(({ id, name, mv }) => ({ id, name, mv })),
        siteData: !fox && SITE_DATA.some((d) => fs.existsSync(path.join(dir, d))), cookies: fox && fs.existsSync(path.join(dir, 'cookies.sqlite')) });
    }
  }
  return out;
}

// Chromium holds this file open for as long as the profile is in use.
async function inUse(dir) {
  const lock = path.join(dir, 'Local Storage', 'leveldb', 'LOCK');
  if (!fs.existsSync(lock)) return false;
  try { await (await fsp.open(lock, 'r+')).close(); return false; } catch { return true; }
}

async function importExtensions(dir, ses, extensionsPath, progress) {
  const result = { ok: [], failed: [] };
  for (const x of listExtensions(dir)) {
    progress(`Installing ${x.name}…`);
    try {
      if (x.mv < 3) throw new Error('uses the retired Manifest V2');
      try {
        await installExtension(x.id, { session: ses, extensionsPath });
      } catch (storeError) {
        // Not in the store any more: use the other browser's own copy.
        if (!x.hasKey) throw storeError;
        const dest = path.join(extensionsPath, x.id, path.basename(x.folder));
        await fsp.cp(x.folder, dest, { recursive: true });
        await fsp.rm(path.join(dest, '_metadata'), { recursive: true, force: true });
        await ses.extensions.loadExtension(dest);
      }
      result.ok.push(x.name);
    } catch (e) { result.failed.push(`${x.name}: ${e.message}`); }
  }
  return result;
}

const pendingDir = () => path.join(app.getPath('userData'), 'pending-site-data');
async function stageSiteData(dir) {
  if (await inUse(dir)) throw new Error('That browser is still open. Close it completely, then try again to copy site data.');
  let need = 0;
  for (const d of SITE_DATA) need += await dirSize(path.join(dir, d));
  const { bavail, bsize } = await fsp.statfs(app.getPath('userData'));
  if (bavail * bsize < need + 300e6) throw new Error('Not enough free disk space to copy site data.');
  const work = pendingDir() + '-work';
  await fsp.rm(work, { recursive: true, force: true });
  for (const d of SITE_DATA) {
    const src = path.join(dir, d);
    if (fs.existsSync(src)) await fsp.cp(src, path.join(work, d), { recursive: true, filter: (s) => path.basename(s) !== 'LOCK' });
  }
  await fsp.rm(pendingDir(), { recursive: true, force: true });
  await fsp.rename(work, pendingDir());
  return need;
}
// Must run before any session opens, because Chromium locks these folders.
function applySiteData(partition) {
  const from = pendingDir();
  if (!fs.existsSync(from)) return;
  const to = path.join(app.getPath('userData'), 'Partitions', partition);
  fs.mkdirSync(to, { recursive: true });
  for (const d of fs.readdirSync(from)) {
    const dest = path.join(to, d), old = dest + '.before-import';
    fs.rmSync(old, { recursive: true, force: true });
    if (fs.existsSync(dest)) fs.renameSync(dest, old);
    try { fs.renameSync(path.join(from, d), dest); fs.rmSync(old, { recursive: true, force: true }); }
    catch (e) { if (fs.existsSync(old) && !fs.existsSync(dest)) fs.renameSync(old, dest); console.error('Site data import:', e.message); }
  }
  fs.rmSync(from, { recursive: true, force: true });
}

async function setCookies(ses, cookies) {
  let ok = 0, failed = 0;
  const one = async (c) => {
    const secure = !!c.secure, host = String(c.domain).replace(/^\./, '');
    const d = { url: `http${secure ? 's' : ''}://${host}${c.path || '/'}`, name: c.name, value: c.value, path: c.path || '/', secure, httpOnly: !!c.httpOnly, sameSite: c.sameSite || 'unspecified' };
    if (!c.hostOnly) d.domain = c.domain;
    // Session cookies get 30 days, otherwise those sign-ins would vanish on restart.
    d.expirationDate = c.session ? Date.now() / 1000 + 30 * 86400 : c.expirationDate;
    try { await ses.cookies.set(d); ok++; } catch { failed++; }
  };
  for (let i = 0; i < cookies.length; i += 50) await Promise.all(cookies.slice(i, i + 50).map(one));
  await ses.cookies.flushStore();
  return { ok, failed };
}

// Listens on this PC only, with a one-time secret, and only while the Import page is waiting.
class Bridge {
  async start(ses, onDone, more = {}) {
    await this.stop();
    const token = crypto.randomBytes(24).toString('hex');
    this.server = http.createServer((req, res) => {
      const end = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      const given = Buffer.from(String(req.headers.authorization || '')), want = Buffer.from('Bearer ' + token);
      if (req.method !== 'POST' || req.url !== '/bridge' || !/^127\.0\.0\.1:/.test(req.headers.host || '')
        || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return end(403, {});
      const parts = []; let size = 0;
      req.on('data', (d) => { size += d.length; if (size > 64e6) req.destroy(); else parts.push(d); });
      req.on('end', async () => {
        try {
          const data = JSON.parse(Buffer.concat(parts));
          if (!Array.isArray(data.cookies)) throw new Error('bad data');
          const r = await setCookies(ses, data.cookies);
          end(200, r);
          onDone({ ...r, tabs: (data.tabs || []).filter((t) => /^https?:/.test(t.url)).slice(0, 500) });
        } catch { end(400, {}); }
      });
    });
    await new Promise((ok, no) => { this.server.once('error', no); this.server.listen(0, '127.0.0.1', ok); });
    const folder = path.join(app.getPath('userData'), 'Browser553 Bridge');
    fs.mkdirSync(folder, { recursive: true });
    const src = path.join(__dirname, '../extensions/bridge');
    for (const f of fs.readdirSync(src)) fs.writeFileSync(path.join(folder, f), fs.readFileSync(path.join(src, f)));
    fs.writeFileSync(path.join(folder, 'config.js'), `const BRIDGE = ${JSON.stringify({ port: this.server.address().port, token, until: Date.now() + 20 * 60e3, ...more })};\n`);
    return folder;
  }
  async stop() {
    if (!this.server) return;
    const s = this.server; this.server = null;
    s.closeAllConnections();
    await new Promise((r) => s.close(r));
  }
}

function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows;
}
function importPasswords(text, vault) {
  const [head, ...rows] = parseCSV(text);
  const col = (n) => (head || []).findIndex((h) => h.trim().toLowerCase() === n);
  const any = (...n) => n.map(col).find((i) => i >= 0) ?? -1;
  const u = any('url', 'login_uri', 'website', 'web site', 'login url'), n = any('username', 'login_username', 'user name', 'login', 'email'), p = any('password', 'login_password');
  if (u < 0 || n < 0 || p < 0) throw new Error('That file doesn’t look like a password export.');
  let count = 0;
  for (const r of rows) {
    let origin; try { origin = new URL(/^[a-z]+:/i.test(r[u]) ? r[u] : 'https://' + r[u]).origin; } catch { continue; }
    if (origin === 'null' || !r[p]) continue; // Android app entries have no website
    vault.put(origin, r[n], r[p]); count++;
  }
  vault.save();
  return count;
}

const rootOf = (key) => BROWSERS[key][1]();
module.exports = { rootOf, scan, source, readBookmarks, foxBookmarks, foxCookies, parseBookmarksFile, readHistory, importExtensions, stageSiteData, applySiteData, setCookies, Bridge, importPasswords, parseCSV };
