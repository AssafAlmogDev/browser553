'use strict';
// One encrypted file with everything in it, so that bringing it back gives you the same browser again: your settings, tabs, sign-ins and passwords,
// but also what websites, extensions and Browser553 itself keep on the disk.
// scrypt turns the password into a key, AES-256-GCM encrypts and also notices any change to the file.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib'), { promisify } = require('util');
const scrypt = promisify(crypto.scrypt), gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const MAGIC = Buffer.from('B553BAK1'), N = 2 ** 17, OPT = { N, r: 8, p: 1, maxmem: 300 * 1024 * 1024 };
async function seal(data, password) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = await scrypt(password.normalize('NFKC'), salt, 32, OPT), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(MAGIC); const body = Buffer.concat([c.update(await gzip(Buffer.from(JSON.stringify(data)))), c.final()]); return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}
async function unseal(b, password) {
  if (b.length < 60 || !b.subarray(0, 8).equals(MAGIC)) throw new Error('That isn’t a Browser553 backup.');
  const key = await scrypt(password.normalize('NFKC'), b.subarray(8, 24), 32, OPT), d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(24, 36)); d.setAAD(MAGIC); d.setAuthTag(b.subarray(36, 52));
  let raw; try { raw = Buffer.concat([d.update(b.subarray(52)), d.final()]); } catch { throw new Error('Wrong password, or the file is damaged.'); }
  return JSON.parse(await gunzip(raw));
}
const FILES = ['bookmarks', 'permissions', 'neverSave', 'prices'];
async function collect(ctx) {
  const out = { made: Date.now(), settings: ctx.settings.data, planner: ctx.planner.store.data, passwords: ctx.vault.load().map(({ origin, username, password }) => ({ origin, username, password })), cookies: await ctx.session.cookies.get({}), history: ctx.history.q.recent.all('%', '%', 1e6, 0), docs: await ctx.docs.all() };
  for (const k of FILES) out[k] = ctx[k].data; return out;
}
async function restore(ctx, d, importer) {
  const n = {}; for (const k of FILES) if (d[k]) { ctx[k].data = d[k]; ctx[k].save(); }
  if (d.settings) { ctx.settings.data = { ...ctx.settings.data, ...d.settings, priceFrom: d.settings.priceFrom === 'il' ? 'IL' : d.settings.priceFrom || 'all', backupPass: ctx.settings.data.backupPass }; ctx.settings.save(); } if (d.planner) { ctx.planner.store.data = d.planner; ctx.planner.changed(); }
  for (const p of d.passwords || []) ctx.vault.put(p.origin, p.username, p.password); if (d.passwords?.length) ctx.vault.save(); n.passwords = d.passwords?.length || 0;
  ctx.history.merge(d.history || []); n.history = d.history?.length || 0; n.cookies = (await importer.setCookies(ctx.session, d.cookies || [])).ok; n.docs = await ctx.docs.putAll(d.docs || []); n.bookmarks = d.bookmarks?.length || 0; return n;
}

// ---- the exact copy ----
// The file is a row of sealed 1 MB pieces. Each has its own number, and the last one says it is the last, so nothing can be changed, swapped or cut off unnoticed.
const MAGIC2 = Buffer.from('B553BAK2'), PIECE = 1 << 20, { Transform } = require('stream'), { pipeline } = require('stream/promises'), { app, safeStorage } = require('electron');
const nonce = (iv, n) => { const b = Buffer.alloc(12); iv.copy(b, 0, 0, 8); b.writeUInt32BE(n, 8); return b; }, aad = (n, last) => { const b = Buffer.alloc(13); MAGIC2.copy(b); b.writeUInt32BE(n, 8); b[12] = last ? 1 : 0; return b; };
const sealer = (key, iv) => { let n = 0, have = Buffer.alloc(0); const one = (b, last) => { const c = crypto.createCipheriv('aes-256-gcm', key, nonce(iv, n)); c.setAAD(aad(n++, last)); const e = Buffer.concat([c.update(b), c.final()]), h = Buffer.alloc(5); h.writeUInt32BE(e.length); h[4] = last ? 1 : 0; return Buffer.concat([h, c.getAuthTag(), e]); };
  return new Transform({ transform(b, _e, cb) { have = have.length ? Buffer.concat([have, b]) : b; while (have.length > PIECE) { this.push(one(have.subarray(0, PIECE), false)); have = have.subarray(PIECE); } cb(); }, flush(cb) { this.push(one(have, true)); cb(); } }); };
const opener = (key, iv) => { let n = 0, have = [], size = 0, done = false; const bad = () => new Error('Wrong password, or the file is damaged.');
  return new Transform({ transform(b, _e, cb) { have.push(b); size += b.length; try { for (;;) { if (size < 21) break; if (have[0].length < 21) have = [Buffer.concat(have)]; const len = have[0].readUInt32BE(0); if (done || len > PIECE) throw bad(); if (size < 21 + len) break; const all = Buffer.concat(have), last = all[4] === 1, d = crypto.createDecipheriv('aes-256-gcm', key, nonce(iv, n)); d.setAAD(aad(n++, last)); d.setAuthTag(all.subarray(5, 21)); let out; try { out = Buffer.concat([d.update(all.subarray(21, 21 + len)), d.final()]); } catch { throw bad(); } this.push(out); done = last; have = [all.subarray(21 + len)]; size = have[0].length; } cb(); } catch (e) { cb(e); } }, flush(cb) { cb(done && !size ? null : bad()); } }); };
// Left out: copies the browser makes again by itself, and the few files only this Windows account can read. What is inside those travels separately.
const SKIP = /^(Cache|Code Cache|GPUCache|GrShaderCache|ShaderCache|GPUPersistentCache|Dawn\w+Cache|Shared Dictionary|Crashpad|blob_storage|update|tor|restore-new|before-restore|restore\.bin|Local State|lockfile|Network|vault\.bin|session-cookies\.bin|ai-chats\.bin|ai-keys\.bin|errors\.log|history\.db.*|VideoDecodeStats|DIPS.*|declarative_performance.*|.*\.(tmp|damaged)|adblock.*\.bin|tor-download.*)$/i, SKIPIN = /^(Cache|Code Cache|GPUCache|Dawn\w+Cache|Shared Dictionary|blob_storage|Network|Service Worker|VideoDecodeStats|WebrtcVideoStats|DIPS.*|declarative_performance.*|shared_proto_db)$/i;
async function* walk(dir, rel = '') { for (const e of await fs.promises.readdir(path.join(dir, rel), { withFileTypes: true }).catch(() => [])) { const r = rel ? rel + '/' + e.name : e.name, deep = r.split('/'); if (deep.length === 1 ? SKIP.test(e.name) : deep[0] === 'Partitions' && deep.length === 3 && SKIPIN.test(e.name)) continue; if (e.name === 'LOCK' || e.name === 'LOG' || e.name === 'LOG.old') continue; if (e.isDirectory()) yield* walk(dir, r); else if (e.isFile()) yield r; } }
const head = (o) => { const j = Buffer.from(JSON.stringify(o)), b = Buffer.alloc(4); b.writeUInt32BE(j.length); return Buffer.concat([b, j]); };
async function* pack(ctx, o) {
  const dir = app.getPath('userData'), extra = { ...(await collect(ctx)), v: 2, home: dir, chats: ctx.agent?.chats || [], aiKeys: ctx.llm?.keys || {}, hadAuto: !!ctx.settings.data.backupPass }; yield head(extra);
  const hist = path.join(app.getPath('temp'), 'b553-history-' + crypto.randomUUID() + '.db'), send = async function* (full, p) { let f; try { f = await fs.promises.open(full, 'r'); } catch { return; } try { let left = (await f.stat()).size; yield head({ p, size: left }); while (left > 0) { const b = Buffer.alloc(Math.min(left, PIECE)), { bytesRead } = await f.read(b, 0, b.length); if (!bytesRead) { yield Buffer.alloc(left > 64 * PIECE ? 0 : left); if (left > 64 * PIECE) throw new Error('A file changed while it was copied. Try again.'); left = 0; } else { yield b.subarray(0, bytesRead); left -= bytesRead; } } } finally { await f.close(); } };
  try { ctx.history.db.exec(`VACUUM INTO '${hist.replace(/'/g, "''")}'`); yield* send(hist, 'history.db'); } finally { await fs.promises.rm(hist, { force: true }); }
  const list = []; for await (const r of walk(dir)) if (o.models || !r.startsWith('ai/')) list.push(r); let n = 0;
  // Websites may write while they are copied. A database that changed meanwhile is copied again; the later copy counts.
  const groups = new Map(); for (const r of list) { const d = path.posix.dirname(r); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(r); }
  for (const [d, l] of groups) { const db = l.some((r) => r.endsWith('/CURRENT')), see = async () => JSON.stringify((await fs.promises.readdir(path.join(dir, d)).catch(() => [])).filter((x) => /^(CURRENT|MANIFEST|.*\.(ldb|sst))/.test(x))); let files = l;
    for (let i = 0; i < 4; i++) { const was = db && (await see()); if (i) { yield head({ reset: d }); files = (await fs.promises.readdir(path.join(dir, d))).filter((x) => !/^LO(CK|G)/.test(x)).map((x) => d + '/' + x); } for (const r of files) { yield* send(path.join(dir, r), r); if (!i && o.tell && ++n % 40 === 0) o.tell(n / list.length); } if (!db || was === (await see())) break; } }
  yield head({ end: true });
}
async function write(ctx, file, password, o = {}) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(8), key = await scrypt(password.normalize('NFKC'), salt, 32, OPT), out = fs.createWriteStream(file + '.tmp'); if (ctx.saveSession) ctx.saveSession(true); for (const f of [ctx.settings, ctx.bookmarks, ctx.permissions, ctx.neverSave, ctx.extSeen, ctx.prices, ctx.permTimes, ctx.downloads.store, ctx.planner.store]) if (f?.timer) f.flush(); ctx.session.flushStorageData(); await new Promise((r) => setTimeout(r, 300));
  try { out.write(Buffer.concat([MAGIC2, salt, iv])); await pipeline(pack(ctx, o), zlib.createGzip({ level: 4 }), sealer(key, iv), out); await fs.promises.rename(file + '.tmp', file); } catch (e) { out.destroy(); await fs.promises.rm(file + '.tmp', { force: true }).catch(() => {}); throw e; }
  return { size: (await fs.promises.stat(file)).size, name: path.basename(file) };
}
// Reads a backup from start to end. The first part goes to `first`; files go into the folder, if there is one.
async function read(file, password, first, into) {
  const f = await fs.promises.open(file, 'r'), h = Buffer.alloc(32); try { await f.read(h, 0, 32, 0); } finally { await f.close(); }
  if (h.subarray(0, 8).equals(MAGIC)) { first(await unseal(await fs.promises.readFile(file), password)); return { old: true }; } if (!h.subarray(0, 8).equals(MAGIC2)) throw new Error('That isn’t a Browser553 backup.');
  const key = await scrypt(password.normalize('NFKC'), h.subarray(8, 24), 32, OPT), open = opener(key, h.subarray(24, 32)), un = zlib.createGunzip(); let ended = false, files = 0;
  const eat = async (src) => {
    const it = src[Symbol.asyncIterator](); let buf = Buffer.alloc(0); const more = async () => { const x = await it.next(); if (x.done) throw new Error('The backup isn’t complete.'); buf = buf.length ? Buffer.concat([buf, x.value]) : x.value; }, take = async (n) => { if (buf.length < n) { const l = [buf]; let have = buf.length; while (have < n) { const x = await it.next(); if (x.done) throw new Error('The backup isn’t complete.'); l.push(x.value); have += x.value.length; } buf = Buffer.concat(l); } const r = buf.subarray(0, n); buf = buf.subarray(n); return r; }, json = async () => JSON.parse(await take((await take(4)).readUInt32BE(0)));
    first(await json()); const root = into && path.resolve(into); const safe = (p) => { const x = path.resolve(root, p); if (!x.startsWith(root + path.sep)) throw new Error('That backup isn’t safe to open.'); return x; };
    for (;;) { const e = await json(); if (e.end) { ended = true; break; } if (e.reset) { if (root) await fs.promises.rm(safe(e.reset), { recursive: true, force: true }); continue; }
      let out = null; if (root) { const p = safe(e.p); await fs.promises.mkdir(path.dirname(p), { recursive: true }); out = await fs.promises.open(p, 'w'); files++; } try { let left = e.size; while (left > 0) { if (!buf.length) await more(); const b = buf.subarray(0, left); if (out) await out.write(b); left -= b.length; buf = buf.subarray(b.length); } } finally { await out?.close(); } }
    for (;;) if ((await it.next()).done) break;
  };
  await pipeline(fs.createReadStream(file, { start: 32 }), open, un, eat); if (!ended) throw new Error('The backup isn’t complete.'); return { files };
}
// Puts everything ready next to your profile. It takes its place when the browser starts again, because websites' data can't be replaced while it runs.
async function stage(ctx, file, password) {
  const dir = app.getPath('userData'), to = path.join(dir, 'restore-new'); let d; await fs.promises.rm(to, { recursive: true, force: true }); await fs.promises.mkdir(to, { recursive: true });
  try { const r = await read(file, password, (x) => { d = x; }, to); if (r.old) { await fs.promises.rm(to, { recursive: true, force: true }); throw new Error('This backup is from an older version, which didn’t save everything. Use “Add to what I have”.'); }
    const { made, home, chats, aiKeys, cookies, passwords } = d, keep = { made, home, chats, aiKeys, cookies, passwords: passwords, pass: d.hadAuto ? password : '' }; if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows encryption is unavailable.'); await fs.promises.writeFile(path.join(to, 'restore.bin'), safeStorage.encryptString(JSON.stringify(keep))); await fs.promises.writeFile(path.join(to, 'ready'), '1'); return { files: r.files, cookies: cookies.length, passwords: passwords.length };
  } catch (e) { await fs.promises.rm(to, { recursive: true, force: true }).catch(() => {}); throw e; }
}
// At the very start, before anything of the profile is open. If something can't be moved, everything goes back to how it was.
function swapIn(dir) {
  const from = path.join(dir, 'restore-new'), was = path.join(dir, 'before-restore'); if (!fs.existsSync(path.join(from, 'ready'))) { if (fs.existsSync(was) && !fs.existsSync(path.join(dir, 'restore.bin'))) fs.rmSync(was, { recursive: true, force: true }); fs.rmSync(from, { recursive: true, force: true }); return false; }
  // The browser that asked for this may still be closing.
  const lock = path.join(dir, 'lockfile'), free = () => { if (!fs.existsSync(lock)) return true; try { fs.closeSync(fs.openSync(lock, 'r+')); return true; } catch { return false; } }; for (let i = 0; !free(); i++) { if (i > 40) return false; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); }
  fs.rmSync(was, { recursive: true, force: true }); fs.mkdirSync(was); const moved = [], mv = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.renameSync(a, b); moved.push([a, b]); }, noAi = !fs.existsSync(path.join(from, 'ai'));
  try {
    fs.rmSync(path.join(from, 'ready')); const KEEP = /^(Local State|lockfile|restore-new|before-restore|tor|Crashpad|update|errors\.log|adblock.*\.bin)$/i;
    for (const e of fs.readdirSync(dir)) if (!KEEP.test(e) && !(e === 'ai' && noAi)) mv(path.join(dir, e), path.join(was, e)); for (const e of fs.readdirSync(from)) mv(path.join(from, e), path.join(dir, e)); fs.rmSync(from, { recursive: true, force: true }); return true;
  } catch (e) { for (const [a, b] of moved.reverse()) try { fs.renameSync(b, a); } catch {} fs.rmSync(from, { recursive: true, force: true }); console.error('Restore:', e); return false; }
}
// Sign-ins, passwords and AI chats are locked to one Windows account, so they are locked again for this one.
async function finish(ctx, importer) {
  const f = path.join(app.getPath('userData'), 'restore.bin'); if (!fs.existsSync(f)) return; const d = JSON.parse(safeStorage.decryptString(fs.readFileSync(f)));
  ctx.vault.items = []; for (const p of d.passwords) ctx.vault.put(p.origin, p.username, p.password); ctx.vault.save(); await ctx.session.clearStorageData({ storages: ['cookies'] }); const r = await importer.setCookies(ctx.session, d.cookies); await ctx.session.cookies.flushStore();
  if (d.chats?.length) fs.writeFileSync(path.join(app.getPath('userData'), 'ai-chats.bin'), safeStorage.encryptString(JSON.stringify(d.chats))); if (d.aiKeys && Object.keys(d.aiKeys).length) fs.writeFileSync(path.join(app.getPath('userData'), 'ai-keys.bin'), safeStorage.encryptString(JSON.stringify(d.aiKeys))); if (d.pass) { ctx.settings.data.backupPass = safeStorage.encryptString(d.pass).toString('base64'); ctx.settings.save(); }
  const now = app.getPath('userData'); if (d.home && d.home !== now) for (const s of [ctx.extSeen, ctx.settings, ctx.docs?.meta]) if (s?.data) { const a = JSON.stringify(d.home).slice(1, -1), t = JSON.stringify(s.data); if (t.includes(a)) { s.data = JSON.parse(t.split(a).join(JSON.stringify(now).slice(1, -1))); s.save(); } }
  fs.rmSync(f, { force: true }); ctx.restored = { made: d.made, cookies: r.ok, passwords: d.passwords.length };
}
module.exports = { seal, unseal, collect, restore, write, read, stage, swapIn, finish };
