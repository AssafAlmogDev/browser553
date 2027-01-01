'use strict';
// The file converter: looks at a file, says what it can become, and makes it. Nothing leaves this PC.
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), { randomUUID } = require('crypto'), { execFile } = require('child_process'), { BrowserWindow, session } = require('electron');
const { kindOf, extOf, ffmpeg, freeName, NATIVE, VIDEO, SOUND } = require('./files');
const DOC = ['pdf', 'docx', 'odt', 'rtf', 'epub', 'html', 'md', 'txt'], TABLE = ['xlsx', 'csv', 'tsv', 'json', 'html', 'md', 'pdf'], SUBS = ['srt', 'vtt', 'ass', 'txt'], PACK = ['zip', '7z', 'tar', 'tgz'], PICS = ['png', 'jpg', 'webp', 'avif', 'gif', 'bmp', 'ico', 'tiff'];
const KIND = { docx: 'doc', odt: 'doc', rtf: 'doc', epub: 'doc', pptx: 'doc', html: 'doc', htm: 'doc', md: 'doc', markdown: 'doc', txt: 'doc', log: 'doc', csv: 'table', tsv: 'table', xlsx: 'table', json: 'table', srt: 'subs', vtt: 'subs', ass: 'subs', ssa: 'subs', zip: 'pack', '7z': 'pack', rar: 'pack', tar: 'pack', tgz: 'pack', gz: 'pack' };
const same = { jpeg: 'jpg', htm: 'html', markdown: 'md', tif: 'tiff', mpeg: 'mpg', aif: 'aiff' };
const kind = (p) => { const e = extOf(p); return KIND[e] || (['image', 'video', 'audio', 'pdf'].includes(kindOf(p)) ? kindOf(p) : ''); };
function choices(p) {
  const e = same[extOf(p)] || extOf(p), k = kind(p), no = (l) => l.filter((x) => x !== e), g = { video: [['Video', VIDEO], ['Sound only', SOUND], ['Moving picture', ['gif', 'webp']]], audio: [['Sound', SOUND], ['Video with a background', ['mp4', 'mkv', 'mov', 'webm']]], image: [['Pictures', PICS], ['Document', ['pdf']], ...(['gif', 'webp'].includes(e) ? [['Video', ['mp4', 'webm']]] : [])], pdf: [['Documents', ['docx', 'txt', 'html', 'md', 'rtf', 'odt', 'epub']], ['A picture of each page', ['png', 'jpg', 'webp']]], doc: [['Documents', DOC]], table: [['Tables', ['xlsx', 'csv', 'tsv', 'json']], ['Documents', ['pdf', 'html', 'md']]], subs: [['Subtitles', SUBS]], pack: [['Archives', PACK]] }[k] || [];
  return g.map(([n, l]) => [n, k === 'image' && n === 'Video' ? l : no(l)]).filter((x) => x[1].length);
}
// Which changes need FFmpeg.
const heavy = (p, to) => { const k = kind(p); return k === 'video' || k === 'audio' || (k === 'image' && (!NATIVE.has(to) || ['tif', 'tiff', 'heic'].includes(extOf(p)))); };
const USUAL = { video: 'mp4', audio: 'mp3', image: 'png', pdf: 'docx', doc: 'pdf', table: 'xlsx', subs: 'srt', pack: 'zip' };

// A zip file, which is also what docx, xlsx, odt and epub are.
function zip(files) {
  const out = [], list = []; let at = 0; const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, v] of Object.entries(files)) {
    const raw = Buffer.isBuffer(v) ? v : typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v.b64, 'base64'), plain = name === 'mimetype' || /\.(png|jpe?g|gif|webp)$/.test(name), b = plain ? raw : zlib.deflateRawSync(raw), n = Buffer.from(name, 'utf8'), h = Buffer.alloc(30), c = Buffer.alloc(46), crc = zlib.crc32(raw) >>> 0;
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(plain ? 0 : 8, 8); h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42); out.push(h, n, b); list.push(c, n); at += 30 + n.length + b.length;
  }
  const dir = Buffer.concat(list), e = Buffer.alloc(22), n = Object.keys(files).length; e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...out, dir, e]);
}
const TAR = path.join(process.env.SystemRoot || 'C:/Windows', 'System32/tar.exe'), tar = (args, cwd, j) => new Promise((ok, no) => { const p = execFile(TAR, args, { cwd, windowsHide: true, timeout: 1800e3, maxBuffer: 50e6 }, (e, _o, t) => (e && String(t).split(/\r?\n/).some((l) => l.trim() && !/restore time|delayed from previous/i.test(l)) ? no(new Error(j?.stopped ? 'Stopped.' : 'This archive could not be read. It may be damaged or locked with a password.')) : ok())); p.stdin.end(); if (j) j.kill = () => p.kill(); });
// Everything in a zipped document that is needed to read it.
async function unpack(p) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'b553turn-')), out = {}; let total = 0;
  try { await tar(['-xmf', p, '-C', dir]); const walk = async (d) => { for (const f of await fs.promises.readdir(d, { withFileTypes: true })) { const q = path.join(d, f.name), n = path.relative(dir, q).replace(/\\/g, '/'); if (f.isDirectory()) await walk(q); else if (f.isFile() && /\.(xml|rels|xhtml|html?|opf|ncx|png|jpe?g|gif|webp|svg)$/i.test(f.name)) { const b = await fs.promises.readFile(q); total += b.length; if (total > 150e6) throw new Error('This document is too big.'); out[n] = /\.(png|jpe?g|gif|webp)$/i.test(f.name) ? { b64: b.toString('base64') } : b.toString('utf8'); } } }; await walk(dir); return out; } finally { fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
const text = (b) => { if (b[0] === 0xff && b[1] === 0xfe) return b.toString('utf16le').slice(1); if (b[0] === 0xfe && b[1] === 0xff) return Buffer.from(b).swap16().toString('utf16le').slice(1); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder(/[\xe0-\xfa]{2}/.test(b.subarray(0, 4000).toString('latin1')) ? 'windows-1255' : 'windows-1252').decode(b); } };

module.exports = (ctx, CMD, { broadcast }) => {
  const F = ctx.files, jobs = new Map();
  const ask = async (o) => { const w = await F.worker(); try { return await w.webContents.executeJavaScript(`docTurn(${JSON.stringify(o).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')})`); } catch (e) { throw new Error(String(e.message || e).replace(/^.*?Error: /, '') || 'This document could not be read.'); } finally { clearTimeout(F.wt); F.wt = setTimeout(() => { if (F.w && !F.w.isDestroyed()) F.w.destroy(); F.w = null; }, 60000); } };
  // Prints a page that may not run scripts or reach the internet.
  async function print(html) {
    const ses = session.fromPartition('b553print-' + randomUUID()), tmp = path.join(os.tmpdir(), randomUUID() + '.html'), mine = require('url').pathToFileURL(tmp).href; ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url.startsWith('data:') || d.url.toLowerCase() === mine.toLowerCase()) })); await fs.promises.writeFile(tmp, html);
    const w = new BrowserWindow({ show: false, webPreferences: { session: ses, sandbox: true, javascript: false } }); try { await w.loadURL(mine); return await w.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { top: 0.7, bottom: 0.7, left: 0.7, right: 0.7 }, displayHeaderFooter: false }); } finally { w.destroy(); fs.promises.rm(tmp, { force: true }).catch(() => {}); }
  }
  // A half-made file is removed. The program that wrote it may need a moment to let go.
  const gone = async (p) => { for (let i = 0; i < 20; i++) { try { await fs.promises.rm(p, { force: true }); return; } catch { await new Promise((k) => setTimeout(k, 150)); } } };
  async function make(j, id, to, o) {
    const from = F.path(id), k = kind(from), ext = extOf(from), tell = (part, what) => broadcast('turn', { job: j.id, part, what }, 'tool'); if (!choices(from).some(([, l]) => l.includes(to))) throw new Error('This file can’t become that format.'); if (heavy(from, to) && !ffmpeg()) throw new Error('First download FFmpeg.');
    const folder = o.folder && path.isAbsolute(o.folder) ? o.folder : path.dirname(from), base = path.basename(from, path.extname(from)).replace(/\.tar$/i, ''), at = (n = base) => freeName(path.join(folder, n + '.' + to)), out = at(), done = (...l) => l.map((p) => ({ id: F.add(p), name: path.basename(p), size: fs.statSync(p).size })), write = async (b) => { await fs.promises.writeFile(out, b); return done(out); };
    if (['video', 'audio'].includes(k) || (k === 'image' && (['mp4', 'webm'].includes(to)))) {
      const p = await F.probe(from), cut = Math.max(0.1, (o.end > 0 ? Math.min(o.end, p.long || 1e9) : p.long) - (+o.start || 0)), t = (s) => tell(p.long ? Math.min(1, s / cut) : null); j.kill = () => t.proc?.kill();
      if (k === 'audio' && VIDEO.includes(to)) { await cover(j, from, out, o.cover, p, t); return done(out); } if (k === 'video' && SOUND.includes(to) && !p.audio) throw new Error('This video has no sound.');
      await F.convert(from, out, { ...o, media: true, stopped: () => j.stopped }, t).catch(async (e) => { await gone(out); throw e; }); return done(out);
    }
    if (k === 'image') { await F.picture(from, out, o).catch(async (e) => { await fs.promises.rm(out, { force: true }); throw e; }); return done(out); }
    if (k === 'pack') {
      const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'b553pack-')); try { tell(null, 'Unpacking'); await tar(['-xmf', from, '-C', tmp], undefined, j); if (j.stopped) throw new Error('Stopped.'); const l = await fs.promises.readdir(tmp); if (!l.length) throw new Error('This archive is empty.'); tell(null, 'Packing'); await tar([...(to === 'tgz' ? ['-czf'] : ['-c', '--format', { zip: 'zip', '7z': '7zip', tar: 'pax' }[to], '-f']), out, ...l.map((x) => (x.startsWith('-') || x.startsWith('@') ? './' + x : x))], tmp, j); if (j.stopped) throw new Error('Stopped.'); return done(out); } catch (e) { await fs.promises.rm(out, { force: true }); throw e; } finally { fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
    }
    if (fs.statSync(from).size > 150e6) throw new Error('This document is too big.'); const src = { ext: same[ext] || ext, to, name: base, quality: o.quality };
    if (k === 'pdf') src.url = 'browser553://file/' + id; else if (['docx', 'odt', 'epub', 'pptx', 'xlsx'].includes(ext)) src.files = await unpack(from); else src.text = text(await fs.promises.readFile(from));
    tell(null); const r = await ask(src); if (j.stopped) throw new Error('Stopped.'); if (r.pics) { const l = []; for (const [i, b] of r.pics.entries()) { const p = r.pics.length > 1 ? at(`${base} page ${String(i + 1).padStart(String(r.pics.length).length, '0')}`) : out; await fs.promises.writeFile(p, Buffer.from(b, 'base64')); l.push(p); } return done(...l); }
    if (r.print) return write(await print(r.print)); if (r.files) return write(zip(r.files)); return write((['csv', 'tsv'].includes(to) ? '\ufeff' : '') + r.text);
  }
  // Sound with a background behind it becomes a video.
  async function cover(j, from, out, c, p, t) {
    if (!c?.png || !p.audio) throw new Error(p.audio ? 'Choose a background first.' : 'There is no sound in this file.'); const pic = path.join(os.tmpdir(), randomUUID() + '.png'), W = Math.min(3840, Math.max(160, Math.round(+c.width / 2) * 2)), H = Math.min(3840, Math.max(160, Math.round(+c.height / 2) * 2)), web = extOf(out) === 'webm'; await fs.promises.writeFile(pic, Buffer.from(c.png));
    const col = /^#[0-9a-f]{6}$/i.test(c.wave || '') ? '0x' + c.wave.slice(1) : '', wh = Math.round(H * 0.16 / 2) * 2, fps = col ? 25 : 5;
    try { await F.run(['-loop', '1', '-framerate', String(fps), '-i', pic, '-i', from, ...(col ? ['-filter_complex', `[1:a:0]aformat=channel_layouts=mono,showwaves=s=${Math.round(W * 0.8 / 2) * 2}x${wh}:mode=cline:rate=${fps}:colors=${col}:scale=sqrt,format=rgba,colorkey=0x000000:0.05:0[w];[0:v][w]overlay=(W-w)/2:${Math.round(H * (+c.waveY || 0.8) - wh / 2)}:shortest=1,format=yuv420p[v]`, '-map', '[v]'] : ['-map', '0:v']), '-map', '1:a:0', ...(web ? ['-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-row-mt', '1', '-cpu-used', '5', '-c:a', 'libopus'] : ['-c:v', 'libx264', ...(col ? [] : ['-tune', 'stillimage']), '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '192k']), '-pix_fmt', 'yuv420p', '-r', String(fps), ...(p.long ? ['-t', String(p.long)] : ['-shortest']), ...(/\.(mp4|mov)$/.test(out) ? ['-movflags', '+faststart'] : []), out], t); } catch (e) { await gone(out); throw e; } finally { fs.promises.rm(pic, { force: true }).catch(() => {}); }
  }
  Object.assign(CMD, {
    turnInfo: async (_w, id) => { const p = F.path(id), k = kind(p), g = choices(p); return { id, name: path.basename(p), size: fs.statSync(p).size, folder: path.dirname(p), ext: extOf(p), kind: k, groups: g, heavy: g.flatMap((x) => x[1]).filter((x) => heavy(p, x)), usual: g.some((x) => x[1].includes(USUAL[k])) ? USUAL[k] : k === 'video' ? 'mp3' : k === 'audio' ? 'mp4' : g[0]?.[1][0] || '', ...(['video', 'audio'].includes(k) && ffmpeg() ? { long: (await F.probe(p)).long } : {}) }; },
    turnMake: async (_w, id, to, o = {}, job) => { const j = { id: String(job || randomUUID()) }; jobs.set(j.id, j); try { return await make(j, id, String(to), o || {}); } catch (e) { throw j.stopped ? new Error('Stopped.') : e; } finally { jobs.delete(j.id); } },
    turnOpen: (w, id) => { w.addTab({ url: F.url(F.path(id)) }); },
    turnStop: (_w, id) => { const j = jobs.get(String(id)); if (j) { j.stopped = true; j.kill?.(); } },
    turnFolder: async (w) => { const r = await require('electron').dialog.showOpenDialog(w.win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? '' : r.filePaths[0]; },
  });
};
Object.assign(module.exports, { zip, choices, kind, text });
