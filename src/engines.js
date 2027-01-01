'use strict';
// Free helper programs and models that a few tools need. Nothing is downloaded until you press its button, each one comes
// straight from its makers, and it only runs if it is exactly the file they published.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn, execFile } = require('child_process'), { app } = require('electron');
const HF = 'https://huggingface.co/ggerganov/whisper.cpp', model = (id, name, say, size, hash) => ({ kind: 'model', name, say, site: HF, url: `${HF}/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-${id}.bin`, size, hash, exe: `ggml-${id}.bin` });
const LIST = {
  ffmpeg: { name: 'FFmpeg', say: 'Converts video and sound', site: 'https://www.gyan.dev/ffmpeg/builds/', url: 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip', size: 119467219, hash: 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd', exe: 'ffmpeg.exe' },
  // Websites change all the time, so this one is always the newest release, checked against the list its makers publish next to it.
  ytdlp: { name: 'yt-dlp', say: 'Reads links to videos on hundreds of websites', site: 'https://github.com/yt-dlp/yt-dlp', url: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_win.zip', sums: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS', size: 23971608, exe: 'yt-dlp.exe' },
  deno: { name: 'Deno', say: 'yt-dlp needs it for YouTube', site: 'https://github.com/denoland/deno', url: 'https://github.com/denoland/deno/releases/download/v2.9.10/deno-x86_64-pc-windows-msvc.zip', size: 44231544, hash: 'a450f28de01bcad49005eb4a1963883e871c19a0a1f642292882e5d079f3482d', exe: 'deno.exe' },
  whisper: { name: 'whisper.cpp', say: 'Turns speech into text on this PC', site: 'https://github.com/ggml-org/whisper.cpp', url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip', size: 9168428, hash: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b', exe: 'whisper-cli.exe' },
  base: model('base-q5_1', 'Whisper Base', 'Quick. Good for clear speech', 59707625, '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898'),
  small: model('small-q5_1', 'Whisper Small', 'Better with accents, noise and less common languages. About 3 times slower', 190085487, 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb'),
  turbo: model('large-v3-turbo-q5_0', 'Whisper Large Turbo', 'The best result. Slow without a fast PC', 574041195, '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2'),
};
const TAR = path.join(process.env.SystemRoot || 'C:/Windows', 'System32/tar.exe');
const dir = () => path.join(app.getPath('userData'), 'engines'), home = (id) => path.join(dir(), id);
const look = (d, name, deep = 3) => { let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { return null; } if (l.some((x) => x.isFile() && x.name === name)) return path.join(d, name); if (deep) for (const x of l) if (x.isDirectory() && x.name !== '_internal') { const p = look(path.join(d, x.name), name, deep - 1); if (p) return p; } return null; };
const known = new Map();
function where(id) { const p = known.get(id); if (p && fs.existsSync(p)) return p; const q = look(home(id), LIST[id].exe); if (q) known.set(id, q); else known.delete(id); return q; }
const jobs = new Map();

function get(ctx, id, tell = () => {}) {
  const e = Object.hasOwn(LIST, id) && LIST[id]; if (!e) return Promise.reject(new Error('Unknown')); if (jobs.has(id)) return jobs.get(id).done;
  const stop = new AbortController(), job = { stop, got: 0 }; jobs.set(id, job);
  const grab = (u) => (ctx.engineFetch || ((x, o) => ctx.session.fetch(x, o)))(u, { signal: stop.signal });
  job.done = (async () => {
    await fs.promises.mkdir(dir(), { recursive: true }); const s = await fs.promises.statfs(dir()); if (s.bavail * s.bsize < e.size * 4 + 2e8) throw new Error('There isn’t enough free space on your drive.');
    let hash = e.hash; if (e.sums) { const r = await grab(e.sums).catch(() => null), t = r?.ok ? await r.text() : ''; hash = new RegExp('^([0-9a-f]{64})\\s+\\*?' + path.basename(e.url).replace(/\./g, '\\.') + '\\s*$', 'm').exec(t)?.[1]; if (!hash) throw new Error('The download didn’t start. Are you online?'); }
    const part = path.join(dir(), id + '.part'), out = await fs.promises.open(part, 'w'), sum = crypto.createHash('sha256'); let last = 0;
    try {
      const r = await grab(e.url).catch(() => null); if (stop.signal.aborted) throw new Error('Stopped.'); if (!r?.ok || !r.body) throw new Error('The download didn’t start. Are you online?'); const size = +r.headers.get('content-length') || e.size;
      for await (const b of r.body) { sum.update(b); await out.write(b); job.got += b.length; if (job.got > e.size * 4) throw new Error('The file is bigger than it should be.'); if (Date.now() - last > 150) { last = Date.now(); tell({ id, got: job.got, size }); } }
      await out.close(); tell({ id, got: size, size, busy: true }); if (sum.digest('hex') !== hash) throw new Error('The download was damaged, so it was deleted. Try again.');
      const to = home(id), fresh = to + '.new'; await fs.promises.rm(fresh, { recursive: true, force: true }); await fs.promises.mkdir(fresh, { recursive: true });
      if (e.kind === 'model') await fs.promises.rename(part, path.join(fresh, e.exe));
      // Some drives can't keep the dates of files. Then tar complains, although every file is there.
      else { await new Promise((ok, no) => execFile(TAR, ['-xmf', part, '-C', fresh], { windowsHide: true, maxBuffer: 20e6, timeout: 600e3 }, (err, _o, t) => (err && String(t).split(/\r?\n/).some((l) => l.trim() && !/restore time|delayed from previous/i.test(l)) ? no(new Error('The download could not be unpacked. Is the drive full?')) : ok()))); if (!look(fresh, e.exe)) throw new Error('The download is missing a file. Try again.'); }
      for (let i = 0; ; i++) try { await fs.promises.rm(to, { recursive: true, force: true }); await fs.promises.rename(fresh, to); break; } catch (x) { if (i > 12) throw x; await new Promise((k) => setTimeout(k, 120 * (i + 1))); } // a virus scanner may hold it for a moment
      known.delete(id); return where(id);
    } catch (x) { await out.close().catch(() => {}); throw stop.signal.aborted ? new Error('Stopped.') : x; } finally { await fs.promises.rm(part, { force: true }).catch(() => {}); }
  })().finally(() => jobs.delete(id));
  return job.done;
}
const info = (have = {}) => Object.entries(LIST).map(([id, e]) => ({ id, name: e.name, say: e.say, site: e.site, size: e.size, model: e.kind === 'model', have: !!(have[id] || where(id)), mine: !!where(id), got: jobs.get(id)?.got || 0, busy: jobs.has(id) }));
const age = (id) => { const p = where(id); return p ? Date.now() - fs.statSync(home(id)).ctimeMs : Infinity; };
// Runs one of them and reads what it says, line by line.
function run(exe, args, { line = () => {}, job, cwd, quiet } = {}) {
  return new Promise((ok, no) => {
    const p = spawn(exe, args, { windowsHide: true, cwd, env: { ...process.env, PYTHONUTF8: '1' }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', err = ''; const rest = ['', ''];
    if (job) { job.kill = () => execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/taskkill.exe'), ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }, () => p.kill()); if (job.stopped) job.kill(); }
    [p.stdout, p.stderr].forEach((s, i) => { s.setEncoding('utf8'); s.on('data', (d) => { if (i) err = (err + d).slice(-6000); else if (!quiet) out += d; const l = (rest[i] + d).split(/\r\n|\r|\n/); rest[i] = l.pop(); for (const x of l) line(x, i); }); });
    p.on('error', no); p.on('close', (c) => { for (const i of [0, 1]) if (rest[i]) line(rest[i], i); if (job) job.kill = null; if (job?.stopped) return no(new Error('Stopped.')); if (c === 0) ok(out); else no(Object.assign(new Error(err.trim().split('\n').at(-1) || 'It stopped with an error.'), { all: err, code: c })); });
  });
}
const weigh = async (d) => { let n = 0; for (const e of await fs.promises.readdir(d, { withFileTypes: true }).catch(() => [])) { const p = path.join(d, e.name); n += e.isDirectory() ? await weigh(p) : (await fs.promises.stat(p).catch(() => null))?.size || 0; } return n; };
// Moved aside first: that fails as a whole while it is being used, so nothing is ever half deleted.
async function wipe(d) { if (!fs.existsSync(d)) return; const aside = d + '.gone'; await fs.promises.rm(aside, { recursive: true, force: true, maxRetries: 5 }); for (let i = 0; ; i++) try { await fs.promises.rename(d, aside); break; } catch { if (i > 9) throw new Error('It is being used right now. Stop it first, then try again.'); await new Promise((k) => setTimeout(k, 150)); } await fs.promises.rm(aside, { recursive: true, force: true, maxRetries: 10 }).catch(() => {}); }
const kept = async () => (await Promise.all(Object.entries(LIST).filter(([id]) => where(id)).map(async ([id, e]) => ({ id, name: e.name, say: e.say, size: await weigh(home(id)) }))));
module.exports = { LIST, where, get, info, age, run, jobs, kept, weigh, wipe, drop: async (id) => { if (Object.hasOwn(LIST, id)) { if (jobs.has(id)) throw new Error('It is still downloading.'); await wipe(home(id)); known.delete(id); } }, stop: (id) => jobs.get(id)?.stop.abort() };
