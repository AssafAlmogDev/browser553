'use strict';
const path = require('path');
const fs = require('fs');
const { app, utilityProcess } = require('electron');

class Torrents {
  constructor(ctx) { this.ctx = ctx; this.jobs = new Map(); this.waiting = new Map(); this.n = 0; }
  get dir() { return this.ctx.testDir ? path.join(this.ctx.testDir, 'torrents') : path.join(app.getPath('downloads'), 'Torrents'); }
  start() {
    if (this.up) return this.up;
    this.up = new Promise((ok, no) => {
      const p = (this.proc = utilityProcess.fork(path.join(__dirname, 'torrent-worker.mjs'), [], { serviceName: 'Torrents', stdio: 'pipe' }));
      let err = ''; p.stderr.on('data', (d) => { err = (err + d).slice(-600); });
      p.on('message', (m) => {
        if (m.type === 'up') { this.base = m.base; ok(); }
        else if (m.type === 'stats') { this.jobs.set(m.job.hash, m.job); this.ctx.broadcast('torrent', m.job, 'torrent'); }
        else if (m.type === 'added') { const f = this.waiting.get(m.id); this.waiting.delete(m.id); if (f) f(m); }
        else if (m.type === 'removed') { this.jobs.delete(m.hash); this.ctx.broadcast('torrent-gone', m.hash, 'torrent'); }
        else if (m.type === 'error') { console.error('Torrent:', m.message); this.ctx.broadcast('torrent-error', m.message, 'torrent'); }
      });
      p.on('exit', () => { this.up = null; this.proc = null; this.jobs.clear(); no(new Error('The torrent engine could not start. ' + err.trim().split('\n').at(-1))); });
      p.postMessage({ cmd: 'init', dir: this.dir, upload: this.limit(), test: !!this.ctx.testDir });
    });
    return this.up;
  }
  limit() { return Math.max(1, this.ctx.settings.data.torrentUpload) * 1024; }
  send(m) { if (this.proc) this.proc.postMessage(m); }
  async add(source, peer) {
    // Torrent traffic does not go through Tor or a proxy, so running it would reveal the address they hide.
    if (this.ctx.settings.data.ip !== 'direct') throw new Error('Torrents would show your real IP address, so they are switched off while your IP is hidden. You can change that in Settings, Privacy.');
    await fs.promises.mkdir(this.dir, { recursive: true });
    await this.start();
    const id = ++this.n;
    const r = await new Promise((ok) => { this.waiting.set(id, ok); this.send({ cmd: 'add', id, source, peer }); setTimeout(() => { if (this.waiting.delete(id)) ok({ error: 'The torrent engine did not answer.' }); }, 15000); });
    if (r.error) throw new Error(r.error);
    return r.hash;
  }
  url(hash, i) { const f = this.jobs.get(hash)?.files[i]; return f ? `${this.base}/${hash}/${i}/${encodeURIComponent(f.name)}` : null; }
  quit() { this.send({ cmd: 'quit' }); }
}
module.exports = { Torrents };
