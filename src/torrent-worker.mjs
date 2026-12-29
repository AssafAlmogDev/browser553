// Torrent engine. Runs in its own process, so a heavy torrent cannot slow down browsing.
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import WebTorrent from 'webtorrent';

const port = process.parentPort, secret = crypto.randomBytes(18).toString('hex');
const say = (type, data) => port.postMessage({ type, ...data });
let client, dir, timer;
const jobs = new Map(); // infoHash -> { t, keep:Set, watch:number|null, stopped }

function make(o) {
  dir = o.dir;
  // Local-network discovery and router port opening are off: both announce this PC.
  client = new WebTorrent({ maxConns: 80, uploadLimit: o.upload, lsd: false, natUpnp: false, natPmp: false, userAgent: '', dht: o.test ? false : undefined, tracker: o.test ? false : {}, utp: false });
  client.on('error', (e) => say('error', { message: e.message }));
}
const sum = (j) => ({
  hash: j.t.infoHash, name: j.t.name || '', ready: !!j.t.ready, size: j.t.length || 0, got: j.t.downloaded || 0, up: j.t.uploaded || 0, stopped: !!j.stopped,
  down: j.t.downloadSpeed || 0, upSpeed: j.t.uploadSpeed || 0, peers: j.t.numPeers || 0, ratio: j.t.ratio || 0, pieces: (j.t.pieces || []).length, pieceSize: j.t.pieceLength || 0,
  trackers: (j.t.announce || []).length, private: !!j.t.private, comment: String(j.t.comment || '').slice(0, 300), created: j.t.created ? +new Date(j.t.created) : null, warn: j.warn || '',
  files: (j.t.files || []).map((f, i) => ({ i, name: f.name, path: f.path, size: f.length, got: f.downloaded, type: f.type, keep: j.keep.has(i), done: f.done || f.progress === 1 })),
});
function tick() {
  for (const j of jobs.values()) {
    if (j.t.destroyed) continue;
    // Stop sharing as soon as everything you wanted has arrived.
    if (!j.stopped && j.keep.size && j.watch == null && [...j.keep].every((i) => j.t.files[i].progress === 1)) quiet(j);
    say('stats', { job: sum(j) });
  }
}
function quiet(j) { j.stopped = true; j.t.pause(); for (const p of [...j.t.wires]) p.destroy(); }
function wake(j) { if (j.stopped) { j.stopped = false; j.t.resume(); } }

const server = http.createServer((q, r) => {
  // /<secret>/<hash>/<file number>/<name>
  const [, key, hash, n] = q.url.split('?')[0].split('/'), j = jobs.get(hash), f = j && j.t.files[+n];
  if (key !== secret || !f || !/^127\.0\.0\.1:/.test(q.headers.host || '')) { r.writeHead(404); return r.end(); }
  const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || ''); let a = 0, b = f.length - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, f.length - +m[2]); }
  if (a > b || a >= f.length) { r.writeHead(416, { 'Content-Range': `bytes */${f.length}` }); return r.end(); }
  // Chromium plays many .mkv files when they are labelled as WebM's parent format.
  const type = /\.mkv$/i.test(f.name) ? 'video/x-matroska' : /^(video|audio|image|text)\//.test(f.type) && !/html|xml/.test(f.type) ? f.type : 'application/octet-stream';
  r.writeHead(m ? 206 : 200, { 'Content-Type': type, 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': 'browser553://torrent', ...(m ? { 'Content-Range': `bytes ${a}-${b}/${f.length}` } : {}) });
  if (q.method === 'HEAD') return r.end();
  const s = f.createReadStream({ start: a, end: b });
  s.on('error', () => r.destroy()); r.on('close', () => s.destroy()); s.pipe(r);
});

const run = {
  init(o) { make(o); server.listen(0, '127.0.0.1', () => say('up', { base: `http://127.0.0.1:${server.address().port}/${secret}` })); timer = setInterval(tick, 1000); },
  add({ id, source, peer }) {
    let t;
    try { t = client.add(typeof source === 'string' ? source : Buffer.from(source), { path: dir, deselect: true }); } catch (e) { return say('added', { id, error: e.message }); }
    const known = () => { if (jobs.has(t.infoHash)) return say('added', { id, hash: t.infoHash }); jobs.set(t.infoHash, { t, keep: new Set(), watch: null }); say('added', { id, hash: t.infoHash }); if (peer) t.addPeer(peer); tick(); };
    if (t.infoHash) known(); else t.once('infoHash', known);
    t.on('warning', (e) => { const j = jobs.get(t.infoHash); if (j) j.warn = String(e.message || e).slice(0, 160); });
    t.on('metadata', () => {
      // A hostile torrent must not write outside the download folder.
      const root = path.resolve(dir) + path.sep;
      if (t.files.some((f) => !path.resolve(dir, f.path).startsWith(root))) { say('error', { hash: t.infoHash, message: 'This torrent tried to write outside its folder, so it was stopped.' }); run.remove({ hash: t.infoHash }); }
    });
    t.on('ready', tick);
    t.on('error', (e) => { if (/duplicate/i.test(e.message)) { const h = /([0-9a-f]{40})/i.exec(e.message); return say('added', { id, hash: h ? h[1] : t.infoHash }); } jobs.delete(t.infoHash); say('added', { id, error: e.message }); });
  },
  keep({ hash, files, on }) { const j = jobs.get(hash); if (!j) return; for (const i of files) { const f = j.t.files[i]; if (!f) continue; if (on) { j.keep.add(i); f.select(); } else { j.keep.delete(i); if (j.watch !== i) f.deselect(); } } if (on) wake(j); tick(); },
  watch({ hash, file }) {
    const j = jobs.get(hash); if (!j) return;
    if (j.watch != null && j.watch !== file && !j.keep.has(j.watch)) j.t.files[j.watch].deselect();
    j.watch = file; if (file != null) { wake(j); j.t.files[file].select(5); } tick();
  },
  pause({ hash, on }) { const j = jobs.get(hash); if (j) { if (on) quiet(j); else wake(j); tick(); } },
  remove({ hash }) {
    const j = jobs.get(hash); if (!j) return; jobs.delete(hash);
    const kept = [...j.keep].some((i) => j.t.files[i]);
    // Files you only watched are cleaned up; files you downloaded stay.
    j.t.destroy({ destroyStore: !kept }, () => say('removed', { hash }));
  },
  limit({ upload }) { client.throttleUpload(upload); },
  quit() { clearInterval(timer); server.close(); const n = [...jobs.keys()]; for (const h of n) run.remove({ hash: h }); setTimeout(() => process.exit(0), n.length ? 700 : 0); },
};
port.on('message', (e) => { try { run[e.data.cmd](e.data); } catch (err) { say('error', { message: err.message }); } });
process.on('uncaughtException', (e) => say('error', { message: e.message }));
