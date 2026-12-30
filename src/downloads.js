'use strict';
// Download manager. Large files are fetched as several pieces at once when the server allows it.
const fs = require('fs');
const path = require('path');
const { app, net, dialog } = require('electron');
const crypto = require('crypto');
const { JsonFile } = require('./store');
const MIN = 4e6, PIECE = 1e6;

const fetchPart = (ses, url, headers, onData, signal) => new Promise((ok, no) => {
  const r = net.request({ url, session: ses, useSessionCookies: true, credentials: 'include', redirect: 'follow', cache: 'no-store' });
  for (const [k, v] of Object.entries(headers)) if (v) r.setHeader(k, v);
  const stop = () => { r.abort(); done(no, new Error('stopped')); };
  // Finish writing what already arrived before reporting back. Otherwise a retry or resume could start from the wrong place.
  let chain = Promise.resolve(), over = false;
  const done = (f, v) => { if (over) return; over = true; if (signal) signal.removeEventListener('abort', stop); chain.then(() => f(v), (e) => no(e)); };
  if (signal) { if (signal.aborted) return stop(); signal.addEventListener('abort', stop, { once: true }); }
  r.on('response', (res) => {
    let waiting = 0;
    if (!onData.accept(res)) { r.abort(); return done(no, Object.assign(new Error('Server answered ' + res.statusCode), { status: res.statusCode })); }
    res.on('data', (d) => {
      if (over) return;
      // Do not read faster than the disk can write.
      if (++waiting > 32) res.pause?.();
      chain = chain.then(() => onData(d)).then(() => { if (--waiting < 8) res.resume?.(); });
      chain.catch((e) => { r.abort(); done(no, e); });
    });
    res.on('end', () => done(ok));
    res.on('aborted', () => done(no, new Error('Connection lost')));
    res.on('error', (e) => done(no, e));
  });
  r.on('error', (e) => done(no, e));
  r.end();
});
const head = (res, n) => { const v = res.headers[n]; return Array.isArray(v) ? v[0] : v; };

const GROUPS = { Pictures: 'png jpg jpeg gif webp avif svg bmp ico tif tiff heic psd raw', Videos: 'mp4 webm mkv mov avi m4v wmv flv ts 3gp ogv', Music: 'mp3 m4a flac ogg opus wav aac wma mid', Documents: 'pdf doc docx odt txt md rtf xls xlsx csv ods ppt pptx odp epub mobi json xml html', Programs: 'exe msi msix appx apk bat cmd ps1 jar iso', Archives: 'zip rar 7z tar gz tgz bz2 xz' };
const groupOf = (name) => { const e = path.extname(name).slice(1).toLowerCase(); return Object.keys(GROUPS).find((g) => GROUPS[g].split(' ').includes(e)) || 'Other'; };
const UNZIP = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i;
const hashOf = (p) => new Promise((ok, no) => { const h = crypto.createHash('sha256'), r = fs.createReadStream(p); r.on('data', (d) => h.update(d)); r.on('end', () => ok(h.digest('hex'))); r.on('error', no); });

class Downloads {
  constructor(ctx) { this.ctx = ctx; this.list = []; }
  // Remember finished and unfinished downloads after a restart.
  open() {
    this.store = new JsonFile('downloads.json', []); this.list = this.store.data.map((d) => ({ ...d, state: d.state === 'progressing' ? (d.segs ? 'paused' : 'interrupted') : d.state, ses: this.ctx.session, error: d.state === 'progressing' && !d.segs ? 'Browser553 was closed' : d.error }));
  }
  keep(now) { if (!this.store) return; this.store.data = this.list.filter((d) => !d.secret).slice(0, 2000).map(({ item, ses, stop, fh, want0, ...d }) => ({ ...d, segs: d.segs && d.state !== 'completed' ? d.segs.map(({ at, end }) => ({ at, end })) : null })); if (now) this.store.flush(); else this.store.save(); }
  get dir() { const d = this.ctx.settings.data.downloadDir; return this.ctx.testDir || (d && fs.existsSync(d) ? d : app.getPath('downloads')); }
  // Where a file of this kind goes.
  dirFor(name) {
    const s = this.ctx.settings.data, g = groupOf(name), own = s.downloadDirs[g]; if (own && fs.existsSync(own)) return own; if (!s.downloadSort) return this.dir;
    const d = path.join(this.dir, g); try { fs.mkdirSync(d, { recursive: true }); return d; } catch { return this.dir; }
  }
  view() { return this.list.map((d) => ({ id: d.id, group: d.unzipped ? 'Archives' : groupOf(d.name), zip: !d.unzipped && UNZIP.test(d.name), unzip: !!d.unzip, unzipped: !!d.unzipped, unzipping: !!d.unzipping, at: d.at || 0, folder: path.dirname(d.path), from: d.from || '', same: d.same || null, gone: d.state === 'completed' && !!d.gone, name: d.name, state: d.state, got: d.got, total: d.total, speed: d.state === 'progressing' ? d.speed || 0 : 0, parts: d.parts || 1, error: d.error || null })); }
  push(force) {
    const now = Date.now();
    for (const d of this.list) if (d.state === 'progressing' && now - (d.markAt || 0) >= 1000) { d.speed = d.markAt ? ((d.got - d.markGot) * 1000) / (now - d.markAt) : 0; d.markAt = now; d.markGot = d.got; }
    if (force) this.keep();
    if (!force && now - (this.last || 0) < 250) return;
    this.last = now; this.ctx.broadcast('downloads', this.view());
  }
  free(name, dir) {
    const safe = path.basename(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'download', ext = path.extname(safe);
    dir = dir || this.dirFor(safe); let to = path.join(dir, safe);
    for (let i = 1; fs.existsSync(to) || fs.existsSync(to + '.part') || this.list.some((x) => x.path === to && x.state === 'progressing'); i++) to = path.join(dir, `${path.basename(safe, ext)} (${i})${ext}`);
    return to;
  }
  // Called for every download Chromium starts.
  take(item, wc, ses, opt = {}) {
    const s = this.ctx.settings.data, to = opt.temp ? opt.temp : this.free(opt.name || item.getFilename());
    item.setSavePath(to);
    const d = { id: Date.now() + Math.random(), at: Date.now(), name: path.basename(to), path: to, state: 'progressing', got: 0, total: item.getTotalBytes(), item, ses, parts: 1, secret: ses !== this.ctx.session, unzip: s.downloadUnzip && !opt.after && !opt.temp && UNZIP.test(to), from: wc && !wc.isDestroyed() ? wc.getURL().slice(0, 500) : '', src: item.getURL().slice(0, 4000), after: opt.after };
    item.on('updated', () => { if (d.item) { d.got = item.getReceivedBytes(); this.push(); } });
    item.once('done', (_e, state) => { if (!d.item) return; d.state = state; d.got = item.getReceivedBytes(); d.item = null; if (state === 'completed') this.finish(d); this.push(true); });
    this.list.unshift(d); this.push(true);
    this.begin(d, item, wc, s, opt).catch((e) => console.error('Fast download:', e.message));
  }
  // Questions first (already have it? where to?), then the fast part.
  async begin(d, item, wc, s, opt) {
    const t = wc && this.ctx.tabs.get(wc.id), w = (t && t.win) || this.ctx.normalWindow();
    const old = s.downloadTwice && !opt.after && w && this.list.find((x) => x !== d && x.state === 'completed' && x.src && x.src === d.src && !/^(blob|data):/.test(d.src) && fs.existsSync(x.path));
    const ask = (s.downloadAsk || opt.ask) && !opt.temp && w && (!this.ctx.testDir || this.ctx.testSave);
    if (old || ask) {
      item.pause(); d.state = 'paused';
      if (old) { const r = await w.ask(`You already downloaded ${old.name}.`, ['Open it', 'Download again', 'Cancel'], { key: 'dup' + d.id, sticky: true }); if (r !== 'Download again') { this.drop(d); if (r === 'Open it') this.ctx.openDownload(w, old.id); return; } }
      if (ask) { const r = await (this.ctx.testSave || ((v, o) => dialog.showSaveDialog(v, o)))(w.win, { defaultPath: d.path }); if (r.canceled) return this.drop(d); d.to = r.filePath; d.name = path.basename(d.to); }
      if (d.state !== 'paused' || !d.item) return; d.state = 'progressing'; item.resume(); this.push(true);
    }
    await this.split(d, item, wc);
  }
  drop(d) { this.list = this.list.filter((x) => x !== d); if (d.item) { const i = d.item; d.item = null; i.cancel(); } this.push(true); }
  async finish(d) {
    try {
      if (d.to && d.to !== d.path) { await fs.promises.rename(d.path, d.to).catch(async () => { await fs.promises.copyFile(d.path, d.to); await fs.promises.rm(d.path, { force: true }); }); d.path = d.to; } d.to = null;
      if (d.after) { const f = d.after; d.after = null; await f(d); }
      if (d.unzip) await this.unzip(d);
      // The same file under another name or address?
      const twins = d.unzipped ? [] : this.list.filter((x) => x !== d && !x.unzipped && x.state === 'completed' && x.got === d.got && d.got > 1024 && x.path !== d.path && fs.existsSync(x.path));
      if (twins.length && d.got < 4e9) { const mine = await hashOf(d.path); for (const x of twins) if (await hashOf(x.path) === mine) { d.same = x.name; break; } }
    } catch (e) { d.error = e.message; if (d.after === null) d.state = 'interrupted'; }
    this.push(true); this.ctx.downloaded?.(d);
  }
  // Unpacks into a folder next to it. The archive is only removed after everything came out; if not, it stays and a half-filled folder doesn't.
  async unzip(d) {
    const { untar, freeName, RISKY } = require('./files'), from = d.path, dir = path.dirname(from); let to = null; d.unzipping = true; this.push(true);
    try {
      if (/\.zip$/i.test(from)) { const f = await fs.promises.open(from, 'r'), b = Buffer.alloc(8); try { await f.read(b, 0, 8, 0); } finally { await f.close(); } if (b.readUInt32LE(0) === 0x04034b50 && b.readUInt16LE(6) & 1) throw new Error('It has a password'); }
      to = freeName(from.replace(/(\.tar)?\.\w+$/i, '')); await untar(from, to); const l = await fs.promises.readdir(to, { withFileTypes: true }); if (!l.length) throw new Error('Nothing was in it');
      // One folder inside: no need for a folder in a folder.
      if (l.length === 1 && l[0].isDirectory()) { const tmp = to + '.b553'; await fs.promises.rename(to, tmp); const real = freeName(path.join(dir, l[0].name)); await fs.promises.rename(path.join(tmp, l[0].name), real); await fs.promises.rmdir(tmp); to = real; }
      // Programs keep the mark that they came from the internet, so Windows still warns before running them.
      const mark = async (p) => { for (const e of await fs.promises.readdir(p, { withFileTypes: true })) { const q = path.join(p, e.name); if (e.isDirectory()) await mark(q); else if (RISKY.test(e.name)) await fs.promises.writeFile(q + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n').catch(() => {}); } }; await mark(to);
      await fs.promises.rm(from, { force: true }); d.path = to; d.name = path.basename(to); d.unzipped = true; d.error = null;
    } catch (e) { if (to) await fs.promises.rm(to, { recursive: true, force: true }).catch(() => {}); d.error = `Could not unzip: ${e.message.replace(/\.$/, '').toLowerCase()}. The file is still there.`; }
    d.unzip = false; d.unzipping = false;
  }
  async split(d, item, wc) {
    const n = this.ctx.settings.data.parts, chain = item.getURLChain(), url = chain[0];
    if (n < 2 || !/^https?:/.test(url) || d.total < MIN || !d.item) return;
    item.pause();
    const referer = wc && !wc.isDestroyed() && /^https?:/.test(wc.getURL()) ? new URL(wc.getURL()).origin + '/' : '';
    const base = { 'Accept-Encoding': 'identity', Referer: referer };
    let tag = null;
    const probe = () => {}; probe.accept = (res) => {
      const m = /^bytes 0-0\/(\d+)$/.exec(head(res, 'content-range') || ''), etag = head(res, 'etag'), strong = etag && !etag.startsWith('W/') ? etag : null;
      // Only continue if this is certainly the same file, and the server can prove it stays the same.
      if (res.statusCode !== 206 || !m || +m[1] !== d.total || (item.getETag() && etag !== item.getETag())) return false;
      tag = strong || head(res, 'last-modified') || null; return !!tag;
    };
    try { await Promise.race([fetchPart(d.ses, url, { ...base, Range: 'bytes=0-0' }, probe), new Promise((_r, no) => setTimeout(no, 6000, new Error('slow')))]); } catch { tag = null; }
    if (d.state !== 'progressing' || !d.item) return;
    if (!tag) { item.resume(); return; }
    d.item = null; item.cancel();
    Object.assign(d, { url, base, tag, want: n, segs: null }); d.got = 0;
    await this.fetchAll(d);
  }
  async fetchAll(d) {
    const tmp = d.path + '.part'; let fh;
    d.state = 'progressing'; d.error = null; d.markAt = 0; d.stop = new AbortController();
    try {
      const { bavail, bsize } = await fs.promises.statfs(path.dirname(d.path));
      if (!d.segs && bavail * bsize < d.total + 50e6) throw new Error('Not enough free disk space');
      if (!d.segs) { fh = await fs.promises.open(tmp, 'w+'); await fh.truncate(d.total); const size = Math.max(PIECE, Math.ceil(d.total / d.want)); d.segs = []; for (let a = 0; a < d.total; a += size) d.segs.push({ at: a, end: Math.min(d.total, a + size) - 1 }); }
      else fh = await fs.promises.open(tmp, 'r+');
      let live = 0;
      const work = async () => {
        for (;;) {
          let s = d.segs.find((x) => !x.busy && x.at <= x.end);
          if (!s) {
            // Nothing left: help the slowest connection by taking half of what it has to do.
            const big = d.segs.filter((x) => x.busy).sort((a, b) => b.end - b.at - (a.end - a.at))[0];
            if (!big || big.end - big.at < PIECE * 2) return;
            const mid = Math.floor((big.at + big.end) / 2) + 1; s = { at: mid, end: big.end }; big.end = mid - 1; d.segs.push(s);
          }
          s.busy = true; d.parts = ++live;
          let tries = 0;
          try {
            while (s.at <= s.end) {
              const local = new AbortController(), kill = () => local.abort(); d.stop.signal.addEventListener('abort', kill, { once: true });
              const from = s.at;
              const write = async (b) => {
                await this.slow(b.length);
                const room = s.end - s.at + 1; if (room <= 0) return;
                const c = b.length > room ? b.subarray(0, room) : b, pos = s.at;
                await fh.write(c, 0, c.length, pos); s.at += c.length; d.got += c.length; // only count what is really on disk
                this.push();
                if (s.at > s.end) queueMicrotask(kill);
              };
              write.accept = (res) => res.statusCode === 206 && (head(res, 'content-range') || '').startsWith(`bytes ${from}-`);
              try { await fetchPart(d.ses, d.url, { ...d.base, Range: `bytes=${s.at}-${s.end}`, 'If-Range': d.tag }, write, local.signal); }
              catch (e) {
                if (d.stop.signal.aborted) throw e;
                if (s.at <= s.end) { if (s.at > from) tries = 0; if (e.code === 'ENOSPC' || ++tries > 4) throw e; await new Promise((r) => setTimeout(r, 500 * tries)); }
              } finally { d.stop.signal.removeEventListener('abort', kill); }
            }
          } finally { s.busy = false; live--; d.parts = Math.max(1, live); }
        }
      };
      // If the server allows fewer connections than asked, the ones that work finish the job.
      const r = await Promise.allSettled(Array.from({ length: d.want }, work));
      if (d.stop.signal.aborted) throw new Error('stopped');
      if (d.segs.some((s) => s.at <= s.end)) await work();
      if (d.segs.some((s) => s.at <= s.end)) throw r.find((x) => x.reason)?.reason || new Error('Incomplete');
      await fh.sync(); await fh.close(); fh = null;
      await fs.promises.rename(tmp, d.path);
      // Same "came from the internet" mark other browsers set, so Windows can warn before running it.
      await fs.promises.writeFile(d.path + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n').catch(() => {});
      d.state = 'completed'; d.got = d.total; d.segs = null; this.finish(d);
    } catch (e) {
      if (fh) await fh.close().catch(() => {});
      if (d.want0 === 'cancel') { d.state = 'cancelled'; await fs.promises.rm(tmp, { force: true }).catch(() => {}); }
      else if (d.stop.signal.aborted) d.state = 'paused';
      else { d.state = 'interrupted'; d.error = e.message; }
    }
    this.push(true);
  }
  // Optional speed limit, shared by all fast downloads.
  async slow(n) { const max = this.ctx.settings.data.downloadLimit * 1000; if (!max) return; const now = Date.now(); this.debt = Math.max(now, this.debt || 0) + (n / max) * 1000; if (this.debt - now > 30) await new Promise((r) => setTimeout(r, this.debt - now)); }
  act(id, what) {
    const d = this.list.find((x) => x.id === id); if (!d) return null;
    if (what === 'cancel') { if (d.item) d.item.cancel(); else if (d.segs) { d.want0 = 'cancel'; if (d.state === 'progressing') d.stop.abort(); else { d.state = 'cancelled'; fs.rm(d.path + '.part', { force: true }, () => {}); } } }
    if (what === 'pause') { if (d.item) { d.item.pause(); d.state = 'paused'; } else if (d.stop) d.stop.abort(); }
    if (what === 'resume') { if (d.item) { d.item.resume(); d.state = 'progressing'; } else if (d.segs && (d.state === 'paused' || d.state === 'interrupted')) this.fetchAll(d); else if (!d.segs && d.state === 'interrupted' && /^https?:/.test(d.src || '')) { this.list = this.list.filter((x) => x !== d); this.ctx.session.downloadURL(d.src); } }
    if (what === 'forget' && d.state !== 'progressing') { if (d.segs && d.state !== 'completed') fs.rm(d.path + '.part', { force: true }, () => {}); this.list = this.list.filter((x) => x !== d); }
    // While it runs this is a switch; afterwards it unpacks right away.
    if (what === 'unzip' && UNZIP.test(d.name) && !d.unzipping) { if (d.state === 'completed') this.unzip(d).then(() => { this.push(true); this.ctx.downloaded?.(d); }); else d.unzip = !d.unzip; }
    this.push(true);
    return d;
  }
}
module.exports = { Downloads, groupOf, GROUPS };
