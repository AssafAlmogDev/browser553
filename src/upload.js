'use strict';
// When a website asks for a file, Browser553 shows its own panel first: drop, paste, recent files, or the normal Windows window.
// The website only ever gets the files you pick, through the same door the normal window uses.
const fs = require('fs'), path = require('path'), os = require('os'), { randomUUID } = require('crypto'), { dialog, nativeImage, clipboard } = require('electron');
const fits = (name, type, accept) => { const l = String(accept || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean); if (!l.length || l.includes('*/*')) return true; const n = name.toLowerCase(), t = (type || TYPES[path.extname(n)] || '').toLowerCase(); return l.some((a) => (a.startsWith('.') ? n.endsWith(a) : a.endsWith('/*') ? t.startsWith(a.slice(0, -1)) : t === a)); };
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.heic': 'image/heic', '.avif': 'image/avif', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.txt': 'text/plain', '.csv': 'text/csv', '.md': 'text/markdown', '.html': 'text/html', '.json': 'application/json', '.zip': 'application/zip', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
module.exports = (ctx, CMD) => {
  let dir = null; const temp = () => { if (!dir) dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser553-paste-')); return dir; };
  ctx.uploadClean = () => { if (dir) try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} };
  const wants = () => ctx.settings.data.uploadPanel;
  // Asks Chromium to tell us about file windows instead of opening them, also in frames from other sites.
  ctx.wireUpload = async (tab, wc) => {
    if (!wants() || wc.isDestroyed()) return; const d = wc.debugger; try { if (!d.isAttached()) d.attach('1.3'); } catch { return; } wc.b553up = true;
    const on = (sid) => Promise.all([d.sendCommand('Page.enable', {}, sid), d.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true }, sid)]).catch(() => {});
    if (!wc.b553upOn) { wc.b553upOn = true; d.on('message', (_e, method, p, sid) => {
      if (method === 'Target.attachedToTarget' && p.targetInfo.type === 'iframe') { on(p.sessionId); d.sendCommand('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, p.sessionId).catch(() => {}); }
      if (method === 'Page.fileChooserOpened' && p.backendNodeId) ask(tab, wc, p, sid).catch((e) => console.error('Upload:', e.message)); });
      d.on('detach', () => { wc.b553up = false; }); }
    await on(); await d.sendCommand('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }).catch(() => {});
  };
  async function ask(tab, wc, p, sid) {
    const w = tab.win, send = (m, a) => wc.debugger.sendCommand(m, a, sid || undefined), { node } = await send('DOM.describeNode', { backendNodeId: p.backendNodeId }), at = {}; for (let i = 0; i < (node.attributes || []).length; i += 2) at[node.attributes[i].toLowerCase()] = node.attributes[i + 1];
    w.upload?.cancel(); const files = new Map(), job = { multiple: p.mode === 'selectMultiple' || 'multiple' in at, folder: 'webkitdirectory' in at, accept: at.accept || '', host: '', files, over: false };
    try { job.host = new URL(tab.url).hostname; } catch {}
    job.end = () => { job.over = true; if (w.upload === job) w.upload = null; if (w.overlayKind === 'upload') w.hideOverlay(); };
    job.send = async (l) => { if (job.over || !l.length) return; job.end(); await send('DOM.setFileInputFiles', { files: job.multiple || job.folder ? l : l.slice(0, 1), backendNodeId: p.backendNodeId }).catch((e) => w.send('toast', 'The page closed before the file arrived.')); if (!wc.isDestroyed()) wc.focus(); };
    // The page is told when you change your mind, just like with the normal window.
    job.cancel = async () => { if (job.over) return; job.end(); try { const { object } = await send('DOM.resolveNode', { backendNodeId: p.backendNodeId }); await send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function(){this.dispatchEvent(new Event("cancel",{bubbles:true}))}' }); } catch {} };
    job.normal = async () => { const kinds = job.accept.split(',').map((x) => x.trim().toLowerCase()).flatMap((a) => (a.startsWith('.') ? [a.slice(1)] : Object.entries(TYPES).filter(([, t]) => (a.endsWith('/*') ? t.startsWith(a.slice(0, -1)) : t === a)).map(([e]) => e.slice(1)))).filter(Boolean);
      const r = await dialog.showOpenDialog(w.win, { properties: job.folder ? ['openDirectory'] : ['openFile', ...(job.multiple ? ['multiSelections'] : [])], filters: kinds.length ? [{ name: 'Fitting files', extensions: kinds }, { name: 'All files', extensions: ['*'] }] : [] }); if (!r.canceled) await job.send(r.filePaths); };
    if (job.folder && !ctx.testDir) { w.upload = job; const r = await dialog.showOpenDialog(w.win, { properties: ['openDirectory'] }); return r.canceled ? job.cancel() : job.send(r.filePaths); }
    w.upload = job; w.send('pop', { kind: 'upload', data: { host: job.host, multiple: job.multiple, accept: job.accept, recent: await recent(job), clip: await peek().catch(() => null) } });
  }
  const thumb = async (p) => { try { if (!/^image|^video|pdf/.test(TYPES[path.extname(p).toLowerCase()] || '')) return ''; return (await nativeImage.createThumbnailFromPath(p, { width: 96, height: 96 })).toDataURL(); } catch { return ''; } };
  const add = async (job, p) => { const s = await fs.promises.stat(p); if (!s.isFile()) throw new Error('That is a folder. Pick files.'); const id = randomUUID(); job.files.set(id, p); return { id, name: path.basename(p), size: s.size, thumb: await thumb(p), fits: fits(p, '', job.accept) }; };
  const recent = async (job) => { const l = ctx.downloads.list.filter((d) => d.state === 'completed' && !d.secret && fits(d.path, '', job.accept) && fs.existsSync(d.path)).slice(0, 6), out = []; for (const d of l) out.push(await add(job, d.path).catch(() => null)); return out.filter(Boolean); };
  // The clipboard, read by the browser itself: pictures copied from pages, screenshots and files all arrive differently.
  const board = () => ctx.clipboard || (ctx.testDir ? null : clipboard);
  const copied = () => { const c = board(); if (!c) return null; try { const p = c.readBuffer('FileNameW').toString('utf16le').split('\0')[0]; if (p && fs.existsSync(p) && fs.statSync(p).isFile()) return { path: p }; } catch {} try { const image = c.readImage(); if (!image.isEmpty()) return { image }; } catch {} try { const src = /<img[^>]+src\s*=\s*["']?([^"'\s>]+)/i.exec(c.readHTML() || '')?.[1]?.replace(/&amp;/g, '&'); if (src && /^(https?:|data:image\/)/i.test(src)) return { src }; } catch {} return null; };
  const peek = async () => { const x = copied(); if (!x || x.src) return null; if (x.path) return { name: path.basename(x.path), thumb: await thumb(x.path) }; const s = x.image.getSize(); return { name: `${s.width} × ${s.height}`, thumb: (s.width > s.height ? x.image.resize({ width: 200 }) : x.image.resize({ height: 200 })).toDataURL() }; };
  const stamp = () => 'pasted ' + new Date().toTimeString().slice(0, 8).replace(/:/g, '-');
  const bytes = async (job, name, type, b) => {
    if (b.length > 1.5e9) throw new Error('That is too big to paste. Drag the file instead.'); let n = path.basename(String(name || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120) || 'pasted'; if (!path.extname(n)) n += Object.entries(TYPES).find(([, t]) => t === type)?.[0] || '';
    // Copied pictures always arrive as PNG. A site that only takes JPG gets a JPG.
    if (/^image\/(png|bmp)$/.test(type || TYPES[path.extname(n).toLowerCase()]) && !fits(n, type, job.accept) && fits('a.jpg', 'image/jpeg', job.accept)) { const i = nativeImage.createFromBuffer(b); if (!i.isEmpty()) { b = i.toJPEG(93); n = n.replace(/\.\w+$/, '') + '.jpg'; } }
    const d = path.join(temp(), randomUUID()); await fs.promises.mkdir(d); const p = path.join(d, n); await fs.promises.writeFile(p, b); return add(job, p);
  };
  const now = (w) => { if (!w.upload) throw new Error('The page isn’t asking for a file any more.'); return w.upload; };
  Object.assign(CMD, {
    uploadPath: (w, p) => add(now(w), String(p)),
    uploadBytes: (w, name, type, b) => bytes(now(w), name, type, Buffer.from(b)),
    uploadClip: async (w) => {
      const job = now(w), x = copied(); if (!x) throw new Error('There is no picture or file on the clipboard.'); if (x.path) return add(job, x.path); if (x.image) return bytes(job, stamp() + '.png', 'image/png', x.image.toPNG());
      // Only the address of the picture was copied, so it is fetched the way the page itself would.
      const r = await (/^data:/i.test(x.src) ? fetch(x.src) : w.active.wc.session.fetch(x.src)).catch(() => null), type = r?.headers.get('content-type')?.split(';')[0] || ''; if (!r?.ok || !type.startsWith('image/')) throw new Error('That picture couldn’t be loaded. Save it first, then drag it here.'); return bytes(job, stamp(), type, Buffer.from(await r.arrayBuffer()));
    },
    uploadSend: (w, ids) => { const job = w.upload; if (!job) return; return job.send([].concat(ids).map((i) => job.files.get(i)).filter(Boolean)); },
    uploadNormal: (w) => now(w).normal(), uploadCancel: (w) => w.upload?.cancel(),
  });
};
module.exports.fits = fits;
