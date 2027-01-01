'use strict';
// The file compressor. Files stay what they are and lose nothing, or go together into one 7Z archive.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { execFile } = require('child_process'), { shell, utilityProcess } = require('electron'), { freeName, extOf, untar } = require('./files'), { KINDS } = require('./squeeze');
const TAR = path.join(process.env.SystemRoot || 'C:/Windows', 'System32/tar.exe'), P = fs.promises, MAX = 3e8;
module.exports = (ctx, CMD, { broadcast }) => {
  const items = new Map(), made = new Map(), jobs = new Map(), gone = (p) => P.rm(p, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}), temp = () => P.mkdtemp(path.join(os.tmpdir(), 'b553pack-'));
  const item = (id) => { const p = items.get(String(id)); if (!p) throw new Error('Choose the file again, please.'); return p; };
  async function walk(p, out = [], base = path.dirname(p)) { const s = await P.lstat(p); if (s.isSymbolicLink()) return out; if (s.isDirectory()) { for (const n of (await P.readdir(p)).sort()) await walk(path.join(p, n), out, base); } else if (s.isFile()) out.push({ p, name: path.relative(base, p), size: s.size }); if (out.length > 200000) throw new Error('That is too many files at once.'); return out; }
  const print = (p) => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(p).on('data', (d) => h.update(d)).on('error', no).on('end', () => ok(h.digest('hex'))); });
  const mark = (s) => s.size + ':' + s.mtimeMs, room = async (dir, need) => { const s = await P.statfs(dir); if (s.bavail * s.bsize < need + 5e7) throw new Error('There isn’t enough free space on your drive.'); };
  async function squeeze(job, from, ext, hard, to, say) {
    return new Promise((ok, no) => { const w = utilityProcess.fork(path.join(__dirname, 'squeeze.js'), ['--squeeze'], { serviceName: 'File compressor', stdio: 'ignore', execArgv: ['--max-old-space-size=3000'] }); job.kill = () => w.kill(); w.on('message', (m) => { if (m.part !== undefined) return say(m.part); if (m.done) ok(m.size); else no(new Error(m.error)); w.kill(); }); w.on('exit', () => no(new Error(job.stopped ? 'Stopped.' : 'This file couldn’t be read. It may be damaged or unusual, so it stays as it is.'))); w.postMessage({ from, to, ext, hard }); });
  }
  const begin = (id) => { const j = { id: String(id), stopped: false }; jobs.set(j.id, j); return j; };
  Object.assign(CMD, {
    packAdd: async (_w, p) => { if (!path.isAbsolute(String(p))) throw new Error('Not a file'); p = path.resolve(p); const s = await P.stat(p), id = crypto.randomUUID(); items.set(id, p); return { id, name: path.basename(p), dir: s.isDirectory(), size: s.isDirectory() ? (await walk(p)).reduce((n, x) => n + x.size, 0) : s.size, alone: !s.isDirectory() && KINDS.includes(extOf(p)) && s.size <= MAX }; },
    packOne: async (_w, id, hard, jid) => {
      const p = item(id), s = await P.stat(p), ext = extOf(p), j = begin(jid); if (!KINDS.includes(ext) || s.size > MAX) { jobs.delete(j.id); return { size: 0, before: s.size }; } const dir = await temp(), to = path.join(dir, 'x.' + ext);
      try { const n = await squeeze(j, p, ext, !!hard, to, (part) => broadcast('media', { job: j.id, part }, 'tool')); if (!n) { await gone(dir); return { size: 0, before: s.size }; } const old = made.get(id); if (old) await gone(path.dirname(old.to)); made.set(id, { to, was: mark(s), s }); return { size: n, before: s.size }; } catch (e) { await gone(dir); throw e; } finally { jobs.delete(j.id); }
    },
    // `swap` puts the small one in the place of the original, which goes to the Recycle Bin.
    packKeep: async (_w, id, swap) => {
      const p = item(id), m = made.get(id); if (!m) throw new Error('Make it smaller first.'); if (mark(await P.stat(p)) !== m.was) { made.delete(id); await gone(path.dirname(m.to)); } if (!made.has(id)) throw new Error(`“${path.basename(p)}” was changed in the meantime, so it was left alone.`); let to = freeName(p.slice(0, p.length - path.extname(p).length) + ' smaller' + path.extname(p));
      await room(path.dirname(p), (await P.stat(m.to)).size); await P.copyFile(m.to, to); await P.utimes(to, m.s.atime, m.s.mtime).catch(() => {}); if ((await print(to)) !== (await print(m.to))) { await gone(to); throw new Error('The copy went wrong, so nothing was changed.'); }
      if (swap) { try { await (ctx.testTrash || ((x) => shell.trashItem(x)))(p); } catch { await gone(to); throw new Error(`“${path.basename(p)}” is being used, so it was left alone.`); } await P.rename(to, p); to = p; } made.delete(id); await gone(path.dirname(m.to)); return { id: ctx.files.add(to), name: path.basename(to) };
    },
    packAll: async (_w, ids, jid) => {
      const j = begin(jid), l = (Array.isArray(ids) ? ids : []).map(item); let dir, to; try {
        if (!l.length) throw new Error('Add some files first.'); const names = l.map((p) => path.basename(p).toLowerCase()); if (new Set(names).size < names.length) throw new Error('Two of these have the same name. Pack them one after the other.'); const all = (await Promise.all(l.map((p) => walk(p)))).flat(), before = all.reduce((n, x) => n + x.size, 0), home = path.dirname(l[0]); await room(home, before); await room(os.tmpdir(), before);
        // Files of one kind next to each other pack better.
        const order = [...l].sort((a, b) => extOf(a).localeCompare(extOf(b)) || a.localeCompare(b)), part = freeName(path.join(home, (l.length > 1 ? path.basename(home) || 'Files' : path.basename(l[0], path.extname(l[0]))) + '.7z')); to = part; const say = (o) => broadcast('media', { job: j.id, ...o }, 'tool'); say({ what: 'Packing' });
        const watch = setInterval(() => fs.stat(part, (e, s) => { if (!e) say({ what: 'Packing', got: s.size }); }), 500); try { await new Promise((ok, no) => { const c = execFile(TAR, ['-cf', part, '--format', '7zip', '--options', '7zip:compression=ppmd,7zip:compression-level=9', ...order.flatMap((p) => ['-C', path.dirname(p), /^[@-]/.test(path.basename(p)) ? './' + path.basename(p) : path.basename(p)])], { windowsHide: true, maxBuffer: 20e6 }, (e, _o, t) => (j.stopped ? no(new Error('Stopped.')) : e ? no(new Error(/denied|sharing|lock/i.test(t) ? 'One of the files is being used by another program.' : 'These files could not be packed.')) : ok())); j.kill = () => c.kill(); }); } finally { clearInterval(watch); }
        say({ what: 'Checking that nothing is missing' }); dir = await temp(); await untar(part, path.join(dir, 'x')); for (const x of all) { if (j.stopped) throw new Error('Stopped.'); const q = path.join(dir, 'x', x.name); if (!fs.existsSync(q) || (await print(q)) !== (await print(x.p))) throw new Error(`“${x.name}” didn’t come out the same, so the archive was deleted.`); }
        const size = (await P.stat(part)).size; to = null; return { id: ctx.files.add(part), name: path.basename(part), size, before, count: all.length };
      } finally { jobs.delete(j.id); if (to) await gone(to); if (dir) await gone(dir); }
    },
    packStop: (_w, id) => { const j = jobs.get(String(id)); if (j) { j.stopped = true; j.kill?.(); } },
    packForget: async (_w, id) => { items.delete(id); const m = made.get(id); made.delete(id); if (m) await gone(path.dirname(m.to)); },
  });
  require('electron').app.on('will-quit', () => { for (const m of made.values()) try { fs.rmSync(path.dirname(m.to), { recursive: true, force: true }); } catch {} });
};
