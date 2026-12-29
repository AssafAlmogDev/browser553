'use strict';
// Website icons. Fetched once, kept on disk, and served to Browser553's own pages. Sites often forbid showing
// their icon elsewhere, which is why icons used to go missing.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { file } = require('./store');
const kind = (b) => {
  const h = b.subarray(0, 300).toString('latin1');
  if (h.startsWith('\x89PNG')) return 'image/png'; if (h.startsWith('\xff\xd8')) return 'image/jpeg'; if (h.startsWith('GIF8')) return 'image/gif';
  if (h.startsWith('\0\0\x01\0')) return 'image/x-icon'; if (h.startsWith('RIFF') && h.slice(8, 12) === 'WEBP') return 'image/webp'; if (h.slice(4, 12) === 'ftypavif') return 'image/avif';
  if (/^\s*(<\?xml|<!--|<!DOCTYPE svg|<svg)/i.test(h)) return 'image/svg+xml'; return null;
};
class Icons {
  constructor(ctx) {
    this.ctx = ctx; this.dir = file('icons'); this.mem = new Map(); this.good = new Map(); this.key = crypto.randomBytes(9).toString('hex'); // websites can't guess the key, so they can't peek
    fs.mkdirSync(this.dir, { recursive: true });
    fs.promises.readdir(this.dir).then(async (l) => { if (l.length > 4000) for (const f of l.slice(0, 1500)) await fs.promises.rm(path.join(this.dir, f), { force: true }); }).catch(() => {});
  }
  // The last icon that worked for a site stands in when a new address fails.
  async best(url, host, ses, isPrivate) { const b = await this.get(url, ses, isPrivate); if (!host) return b; if (b) { this.good.set(host, b); return b; } return this.good.get(host) || (/^[\w.-]+$/.test(host) ? this.get(`https://${host}/favicon.ico`, ses, isPrivate) : null); }
  async get(url, ses, isPrivate) {
    if (this.ctx.settings.data.historyDays === 0) isPrivate = true; // no history, so no icons on the disk either
    if (!/^https?:/.test(url)) return null;
    const id = crypto.createHash('sha1').update(url).digest('hex'), at = path.join(this.dir, id), memKey = (isPrivate ? 'p' : '') + id;
    if (this.mem.has(memKey)) return this.mem.get(memKey);
    const job = (async () => {
      if (!isPrivate) try { const s = await fs.promises.stat(at); if (Date.now() - s.mtimeMs < 30 * 86400e3) return await fs.promises.readFile(at); } catch {}
      const tries = [url]; const o = new URL(url).origin + '/favicon.ico'; if (o !== url) tries.push(o);
      for (const u of tries) try {
        const r = await ses.fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(9000) }); if (!r.ok) continue;
        const b = Buffer.from(await r.arrayBuffer()); if (!b.length || b.length > 1.5e6 || !kind(b)) continue;
        if (!isPrivate) await fs.promises.writeFile(at, b).catch(() => {});
        return b;
      } catch {}
      return fs.promises.readFile(at).catch(() => null); // an old one is better than none
    })();
    this.mem.set(memKey, job); const b = await job;
    if (!b) setTimeout(() => this.mem.delete(memKey), 2500); else if (this.mem.size > 600) this.mem.delete(this.mem.keys().next().value);
    return b;
  }
  async serve(req, u, ses, isPrivate) {
    if (u.pathname !== '/' + this.key) return new Response('', { status: 404 });
    isPrivate ||= u.searchParams.has('p'); const b = await this.best(u.searchParams.get('u') || '', (isPrivate ? '' : u.searchParams.get('h')) || '', ses, isPrivate);
    return b ? new Response(b, { headers: { 'Content-Type': kind(b), 'Cache-Control': 'max-age=86400', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } }) : new Response('', { status: 404 });
  }
}
module.exports = { Icons };
