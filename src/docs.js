'use strict';
// Notes, checklists and drawings: one small file each, so a long notebook never slows the others down.
const fs = require('fs'), path = require('path'), { randomUUID } = require('crypto'), { file } = require('./store');
const KINDS = ['note', 'list', 'paint', 'text'];
class Docs {
  constructor(ctx) { this.ctx = ctx; this.dir = file('docs'); fs.mkdirSync(this.dir, { recursive: true }); this.meta = null; this.queue = Promise.resolve(); }
  at(id) { if (!/^[\w-]{8,60}$/.test(id)) throw new Error('Not found'); return path.join(this.dir, id + '.json'); }
  async read(id) { return JSON.parse(await fs.promises.readFile(this.at(id), 'utf8')); }
  async index() { if (!this.meta) { this.meta = new Map(); for (const f of await fs.promises.readdir(this.dir)) if (f.endsWith('.json')) try { const { id, kind, title, updated, look } = await this.read(f.slice(0, -5)); this.meta.set(id, { id, kind, title, updated, look }); } catch {} } return this.meta; }
  async list(kind) { return [...(await this.index()).values()].filter((d) => !kind || d.kind === kind).sort((a, b) => b.updated - a.updated); }
  save(d) {
    const job = async () => {
      if (!KINDS.includes(d.kind)) throw new Error('Unknown kind'); const m = await this.index(), id = d.id || randomUUID(), out = { ...d, id, title: String(d.title || '').slice(0, 200), updated: Date.now() }, at = this.at(id), s = JSON.stringify(out);
      if (s.length > 80e6) throw new Error('This one is too big. Start a new one.'); await fs.promises.writeFile(at + '.tmp', s); for (let i = 0; ; i++) try { await fs.promises.rename(at + '.tmp', at); break; } catch (e) { if (i > 9) throw e; await new Promise((r) => setTimeout(r, 60 * (i + 1))); } /* a virus scanner may hold it for a moment */ m.set(id, { id, kind: out.kind, title: out.title, updated: out.updated, look: out.look }); return id;
    };
    return (this.queue = this.queue.catch(() => {}).then(job));
  }
  async remove(id) { await fs.promises.rm(this.at(id), { force: true }); (await this.index()).delete(id); }
  async all() { const out = []; for (const d of await this.list()) out.push(await this.read(d.id)); return out; }
  async putAll(l) { let n = 0; for (const d of l) if (d && KINDS.includes(d.kind)) { await this.save(d); n++; } return n; }
}
module.exports = { Docs };
