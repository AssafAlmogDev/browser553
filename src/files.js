'use strict';
// Files you drop on or open in the browser: opening, saving, converting and shrinking them.
const fs = require('fs'), path = require('path'), os = require('os'), { randomUUID } = require('crypto'), { spawn, execFile } = require('child_process');
const { app, dialog, shell, BrowserWindow } = require('electron');
const EXT = { image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg', 'ico', 'tif', 'tiff', 'heic'], video: ['mp4', 'webm', 'mkv', 'mov', 'm4v', 'avi', 'ogv', 'wmv', 'flv', 'ts', '3gp', 'mpg', 'mpeg', 'mts', 'm2ts', 'vob'], audio: ['mp3', 'm4a', 'flac', 'ogg', 'opus', 'wav', 'aac', 'wma', 'aiff', 'aif', 'ac3', 'amr', 'mka'], pdf: ['pdf'], zip: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz'], doc: ['docx', 'odt', 'pptx', 'xlsx', 'epub'] };
const extOf = (n) => path.extname(String(n)).slice(1).toLowerCase();
const kindOf = (n) => Object.keys(EXT).find((k) => EXT[k].includes(extOf(n))) || 'text';
const TO = { image: ['png', 'jpg', 'webp', 'avif', 'gif', 'bmp', 'ico', 'tiff', 'pdf'], video: ['mp4', 'webm', 'mkv', 'mov', 'gif', 'mp3', 'wav'], audio: ['mp3', 'm4a', 'ogg', 'opus', 'flac', 'wav'] };
// Everything the file converter can make.
const VIDEO = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'm4v', 'mpg', 'flv', 'ts', 'ogv', '3gp'], SOUND = ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus', 'aac', 'wma', 'aiff', 'ac3'];
const NATIVE = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'ico', 'pdf']); // made without ffmpeg
const RISKY = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|js|jse|wsf|hta|lnk|reg|jar)$/i;
let ff; const engines = require('./engines');
const ffmpeg = () => { if (ff && fs.existsSync(ff)) return ff; const own = engines.where('ffmpeg'); if (own) return own; const dirs = [...(process.env.PATH || '').split(';'), path.join(process.env.ProgramData || '', 'chocolatey/bin'), path.join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Links')]; ff = null; for (const d of dirs) { const p = d && path.join(d.replace(/"/g, ''), 'ffmpeg.exe'); if (p && path.isAbsolute(p) && fs.existsSync(p)) { ff = p; break; } } return ff; };
const freeName = (p) => { const e = path.extname(p), b = p.slice(0, p.length - e.length); let out = p; for (let i = 1; fs.existsSync(out); i++) out = `${b} (${i})${e}`; return out; };

class Files {
  constructor(ctx) { this.ctx = ctx; this.map = new Map(); this.jobs = new Map(); }
  add(p) { p = path.resolve(p); const s = fs.statSync(p); if (!s.isFile()) throw new Error('That is a folder. Drop the files inside it instead.'); for (const [id, f] of this.map) if (f === p) return id; const id = randomUUID(); this.map.set(id, p); return id; }
  url(p) { const id = this.add(p); return `browser553://view/?f=${id}&n=${encodeURIComponent(path.basename(p))}`; }
  path(id) { const p = this.map.get(id); if (!p) throw new Error('Open the file again, please.'); return p; }
  info(id) { const p = this.path(id), s = fs.statSync(p); return { name: path.basename(p), folder: path.dirname(p), size: s.size, changed: s.mtimeMs, kind: kindOf(p), ext: extOf(p), to: (TO[kindOf(p)] || []).filter((x) => NATIVE.has(x) && kindOf(p) === 'image' || ffmpeg()), ffmpeg: !!ffmpeg() }; }
  async save(w, id, bytes, { name, over } = {}) {
    const from = this.path(id), b = Buffer.from(bytes); let to = from;
    if (!over) { const r = await dialog.showSaveDialog(w.win, { defaultPath: freeName(path.join(path.dirname(from), name || path.basename(from))) }); if (r.canceled) return null; to = r.filePath; }
    await fs.promises.writeFile(to + '.b553tmp', b); await fs.promises.rename(to + '.b553tmp', to); return { id: this.add(to), name: path.basename(to), size: b.length };
  }
  // A page of our own, never shown, that turns pictures into other formats.
  async worker() {
    if (this.w && !this.w.isDestroyed()) return this.w;
    this.w = new BrowserWindow({ show: false, webPreferences: { session: this.ctx.session, sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    await this.w.loadURL('browser553://work/'); return this.w;
  }
  async picture(from, to, o = {}) {
    const type = extOf(to), id = this.add(from), src = extOf(from);
    let input = id; let tmp;
    if (['tif', 'tiff', 'heic'].includes(src)) { tmp = path.join(os.tmpdir(), randomUUID() + '.png'); await this.run(['-i', from, '-frames:v', '1', tmp]); input = this.add(tmp); }
    if (!NATIVE.has(type)) {
      if (src !== 'svg') return this.run(['-i', from, ...(type === 'avif' ? ['-frames:v', '1', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '28', '-cpu-used', '6'] : []), to]);
      tmp = path.join(os.tmpdir(), randomUUID() + '.png'); await this.picture(from, tmp); return this.run(['-i', tmp, to]);
    }
    try {
      const w = await this.worker(), out = await w.webContents.executeJavaScript(`convertPicture(${JSON.stringify('browser553://file/' + input)},${JSON.stringify(type)},${JSON.stringify(o)})`);
      await fs.promises.writeFile(to, Buffer.from(out, 'base64'));
    } finally { if (tmp) fs.promises.rm(tmp, { force: true }).catch(() => {}); clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.w && !this.w.isDestroyed()) this.w.destroy(); this.w = null; }, 60000); }
  }
  run(args, onTime) {
    const bin = ffmpeg(); if (!bin) return Promise.reject(new Error('This needs the free program FFmpeg. You can download it in Tools, File converter.'));
    return new Promise((ok, no) => {
      // Only plain files and pipes: a file from the internet must not make ffmpeg open addresses.
      const p = spawn(bin, ['-hide_banner', '-nostdin', '-y', '-protocol_whitelist', 'file,pipe', ...args], { windowsHide: true }); let err = '';
      p.stderr.on('data', (d) => { err = (err + d).slice(-4000); const m = /time=(\d+):(\d+):([\d.]+)/.exec(String(d)); if (m && onTime) onTime(+m[1] * 3600 + +m[2] * 60 + +m[3]); });
      p.on('error', no); p.on('exit', (c) => (c === 0 ? ok() : no(new Error('This file could not be converted. ' + (err.trim().split('\n').at(-1) || '').slice(0, 160))))); if (onTime) onTime.proc = { kill: () => execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/taskkill.exe'), ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }, () => p.kill()) }; // it may be a launcher with the real program behind it
    });
  }
  async convert(from, to, o = {}, say) {
    const kind = kindOf(from), type = extOf(to), args = [];
    if (kind === 'image' && !o.media) return this.picture(from, to, o);
    if (o.start > 0) args.push('-ss', String(+o.start)); if (o.end > 0) args.push('-to', String(+o.end));
    args.push('-i', from);
    const q = Math.max(0, Math.min(100, o.quality ?? 70)), crf = Math.round(40 - q * 0.22), h = +o.height > 0 ? [`scale=-2:${+o.height}`] : [], even = 'scale=trunc(iw/2)*2:trunc(ih/2)*2', rate = (d) => ['-b:a', `${+o.rate || d}k`];
    // The same pictures in another box: nothing gets lost, and it takes seconds.
    if (o.keep && ['mp4', 'mkv', 'mov', 'm4v', 'ts', 'flv'].includes(type) && !h.length && !(o.start > 0)) { const p = await this.probe(from); if (p.video === 'h264' && ['aac', 'mp3', ''].includes(p.audio)) { try { await this.run([...args, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', ...(/^(mp4|mov|m4v)$/.test(type) ? ['-movflags', '+faststart'] : []), to], say); return; } catch (e) { await fs.promises.rm(to, { force: true }).catch(() => {}); if (o.stopped?.()) throw e; } } }
    if (type === 'aac') args.push('-vn', '-c:a', 'aac', ...rate(192)); else if (type === 'wma') args.push('-vn', '-c:a', 'wmav2', ...rate(192)); else if (type === 'ac3') args.push('-vn', '-c:a', 'ac3', ...rate(384)); else if (type === 'aiff') args.push('-vn');
    else if (type === 'avi') args.push('-c:v', 'mpeg4', '-q:v', String(Math.round(12 - q * 0.1)), '-vf', h[0] || even, '-c:a', 'libmp3lame', ...rate(192)); else if (type === 'wmv') args.push('-c:v', 'wmv2', '-q:v', String(Math.round(12 - q * 0.1)), '-vf', h[0] || even, '-c:a', 'wmav2', ...rate(192)); else if (type === 'mpg') args.push('-c:v', 'mpeg2video', '-q:v', String(Math.round(12 - q * 0.1)), '-r', '25', '-vf', h[0] || even, '-c:a', 'mp2', ...rate(192)); else if (type === 'ogv') args.push('-c:v', 'libtheora', '-q:v', String(Math.round(3 + q * 0.07)), '-vf', h[0] || even, '-c:a', 'libvorbis');
    else if (type === 'flv') args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', String(crf), '-vf', h[0] || even, '-c:a', 'aac', '-ar', '44100'); else if (type === 'webp') args.push('-an', '-c:v', 'libwebp_anim', '-loop', '0', '-q:v', String(q), '-vf', `fps=15,scale=${+o.height > 0 ? '-2:' + +o.height : "'min(640,iw)':-2"}`);
    else if (TO.audio.includes(type)) args.push('-vn', ...(type === 'mp3' ? ['-b:a', `${o.rate || 192}k`] : ['m4a', 'ogg', 'opus'].includes(type) ? ['-b:a', `${o.rate || 160}k`] : []));
    else if (type === 'gif') args.push('-vf', `fps=12,scale=${+o.height > 0 ? '-2:' + +o.height : "'min(560,iw)':-2"}:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse`);
    else if (type === 'webm') args.push('-c:v', 'libvpx-vp9', '-crf', String(crf + 6), '-b:v', '0', '-row-mt', '1', '-cpu-used', '4', '-c:a', 'libopus', ...(h.length ? ['-vf', h[0]] : []));
    else args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', String(crf), '-vf', h[0] || 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:a', 'aac', ...(type === 'mp4' ? ['-movflags', '+faststart'] : []));
    try { await this.run([...args, to], say); } catch (e) { await fs.promises.rm(to, { force: true }).catch(() => {}); throw e; }
  }
  // What is inside a video or sound file.
  async probe(p) { const bin = ffmpeg(); if (!bin) return { video: '', audio: '', long: 0 }; const t = await new Promise((ok) => execFile(bin, ['-hide_banner', '-nostdin', '-protocol_whitelist', 'file,pipe', '-i', p], { windowsHide: true, timeout: 20000 }, (_e, _o, err) => ok(String(err)))), d = /Duration: (\d+):(\d+):([\d.]+)/.exec(t), v = [...t.matchAll(/Stream #.*Video: (\w+)([^\n]*)/g)].find((m) => !/attached pic/.test(m[2])); return { video: v?.[1] || '', audio: /Stream #.*Audio: (\w+)/.exec(t)?.[1] || '', long: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0, size: /(\d{2,5})x(\d{2,5})/.exec(v?.[2] || '')?.slice(1).map(Number) || null }; }
  async make(w, id, type, o = {}) {
    const from = this.path(id), kind = kindOf(from); if (!(TO[kind] || []).includes(type) && type !== extOf(from)) throw new Error('That format isn’t possible for this file.');
    const to = freeName(path.join(o.folder || path.dirname(from), path.basename(from, path.extname(from)) + (o.tag ? ' ' + o.tag : '') + '.' + type)), total = +o.length || 0;
    const say = (t) => { if (total) this.ctx.broadcast('convert', { id, part: Math.min(1, t / total) }, 'view'); };
    await this.convert(from, to, o, say); return { id: this.add(to), name: path.basename(to), folder: path.dirname(to), size: fs.statSync(to).size, before: fs.statSync(from).size };
  }
  zipList(id) { const p = this.path(id); return new Promise((ok, no) => execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/tar.exe'), ['-tvf', p], { windowsHide: true, maxBuffer: 20e6 }, (e, out) => { if (e) return no(new Error('This archive can’t be read here.')); ok(out.split(/\r?\n/).filter(Boolean).slice(0, 5000).map((l) => { const m = /^(\S)\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\S+\s+\S+\s+(.*)$/.exec(l); return m ? { dir: m[1] === 'd', size: +m[2], name: m[3] } : { name: l, size: 0 }; })); })); }
  async unzip(id) { const p = this.path(id), to = freeName(p.replace(/(\.tar)?\.\w+$/, '')); await untar(p, to); shell.openPath(to); return to; }
  async docText(id) {
    const p = this.path(id), tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'b553doc-'));
    try {
      await untar(p, tmp); const read = async (f) => (await fs.promises.readFile(path.join(tmp, f), 'utf8').catch(() => ''));
      const ext = extOf(p), un = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
      if (ext === 'docx') return (await read('word/document.xml')).split(/<\/w:p>/).map((x) => un(x.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n'))).join('\n');
      if (ext === 'odt') return (await read('content.xml')).split(/<\/text:(?:p|h)>/).map(un).join('\n');
      if (ext === 'pptx') { const l = (await fs.promises.readdir(path.join(tmp, 'ppt/slides'))).filter((f) => /^slide\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5))); const out = []; for (const f of l) out.push('Slide ' + parseInt(f.slice(5)) + '\n' + (await read('ppt/slides/' + f)).split(/<\/a:p>/).map(un).filter((x) => x.trim()).join('\n')); return out.join('\n\n'); }
      if (ext === 'xlsx') {
        const sh = [...(await read('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => un(m[1])), x = await read('xl/worksheets/sheet1.xml'), rows = [];
        for (const r of x.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) { const row = []; for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const col = [...c[1]].reduce((n, k) => n * 26 + k.charCodeAt(0) - 64, 0) - 1, v = /<v>([\s\S]*?)<\/v>/.exec(c[3] || ''); row[col] = /t="s"/.test(c[2]) && v ? sh[+v[1]] : v ? un(v[1]) : un(c[3] || ''); } rows.push(Array.from(row, (q) => q ?? '')); if (rows.length > 3000) break; }
        return { rows };
      }
      throw new Error('This kind of document can’t be shown here. Open it in its own app.');
    } finally { fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
  }
}
// Windows' own tar reads zip files too, and refuses paths that climb out of the folder.
async function untar(file, to) { await fs.promises.mkdir(to, { recursive: true }); await new Promise((ok, no) => execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/tar.exe'), ['-xf', file, '-C', to], { windowsHide: true, timeout: 1800e3 }, (e) => (e ? no(new Error('This archive could not be opened.')) : ok())).stdin.end()); }
module.exports = { Files, VIDEO, SOUND, kindOf, extOf, ffmpeg, untar, freeName, TO, NATIVE, RISKY };
