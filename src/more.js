'use strict';
// Everything added in version 2: commands for the interface, the right-click menu, and saving pages and pictures in any format.
const fs = require('fs'), path = require('path'), os = require('os'), { fileURLToPath } = require('url'), { randomUUID } = require('crypto');
const { app, screen, dialog, shell, clipboard, Menu, safeStorage, ClipboardItem, nativeImage } = require('electron'), uninstallExtension = (...a) => require('electron-chrome-web-store').uninstallExtension(...a);
const protect = require('./protect'), stats = require('./stats'), backup = require('./backup'), system = require('./system'), { pip } = require('./pip'), { kindOf, extOf, ffmpeg, untar, freeName, TO, RISKY } = require('./files');
const READABILITY = path.join(__dirname, 'readability.txt'); let readability;

module.exports = (ctx, CMD, x) => {
  const { toUrl, saveSettings, isWeb, isInternal, focusedNormal, bookmarksChanged, broadcast, importer, PARTITION, settings } = x;
  const set = (k, v) => { ctx.settings.data = { ...settings(), [k]: v }; ctx.settings.save(); saveSettings({}); };
  ctx.set = set; const toast = (w, t) => w.send('toast', t), front = (w) => w.active;

  require('./upload')(ctx, CMD); require('./cookies')(ctx, CMD); require('./apps')(ctx, CMD);
  // ---------- protected sites ----------
  const handed = new Map();
  ctx.isProtected = (url) => protect.isProtected(url, settings()) && !!protect.chosen(settings());
  ctx.handOff = (tab, url, typed) => {
    if (!ctx.isProtected(url) || tab.win.tor) return false; const last = handed.get(url) || 0, quiet = tab.restored && !typed; tab.restored = false; let b = protect.chosen(settings());
    if (!quiet && Date.now() - last > 4000) { handed.set(url, Date.now()); if (!ctx.testDir) b = protect.open(url, settings()) || b; else ctx.handedTo = { url, id: b.id }; }
    const wc = tab.wc; setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL('browser553://away/?' + new URLSearchParams({ url, by: b.name, ...(quiet ? { quiet: 1 } : {}) })).catch(() => {}); }); return true;
  };
  ctx.warm = (url) => { try { const o = new URL(url).origin; if (ctx.warmed === o) return; ctx.warmed = o; ctx.session.preconnect({ url: o, numSockets: 2 }); } catch {} };
  ctx.keepInTray = (w) => !ctx.quitting && settings().background && system.inTray() && !w.isPrivate && [...ctx.windows].filter((v) => !v.isPrivate).length === 1;
  ctx.openPath = (w, u, after) => { try { const p = /^file:/i.test(u) ? fileURLToPath(u) : u; w.addTab({ url: ctx.files.url(p), after }); } catch (e) { toast(w, e.message.length < 90 ? e.message : 'That file could not be opened.'); } };
  ctx.openPage = (url) => { const w = focusedNormal() || ctx.newWindow(); w.win.show(); w.addTab({ url }); };
  ctx.openDownload = (w, id) => { const d = ctx.downloads.list.find((k) => k.id === id); if (!d) return; if (d.unzipped) return shell.openPath(d.path); if (RISKY.test(d.path)) return shell.showItemInFolder(d.path); if (kindOf(d.path) !== 'text' || /\.(txt|md|csv|tsv|json|log|srt|html?)$/i.test(d.path)) w.addTab({ url: ctx.files.url(d.path) }); else shell.openPath(d.path); };
  ctx.downloaded = (d) => { const w = focusedNormal(); if (!w || d.state !== 'completed') return; if (d.same) toast(w, `${d.name} is the same file as ${d.same}`); else if (d.unzipped) toast(w, `Unzipped ${d.name}`); else if (d.error) toast(w, d.error); else if (settings().downloadOpen && !d.quiet) ctx.openDownload(w, d.id); };
  ctx.ring = (r) => { ctx.rang = r; const w = focusedNormal(); if (!w) return; w.send('ring', r); };
  ctx.permLog = (origin, parts) => { for (const p of parts) ctx.permTimes.data[origin + ' ' + p] = Date.now(); ctx.permTimes.save(); };
  // Zoom, sound and styling you chose for one website.
  ctx.applySite = async (t) => {
    const wc = t.wc; if (!wc || wc.isDestroyed() || !isWeb(t.url)) return; const s = ctx.siteFor(t.url), h = new URL(t.url).hostname, id = s ? s.id : '';
    if (t.siteId !== id) { t.siteId = id; if (s && s.zoom) wc.setZoomFactor(s.zoom / 100); if (s && s.mute) { wc.setAudioMuted(true); t.siteMuted = true; } else if (t.siteMuted) { wc.setAudioMuted(false); t.siteMuted = false; } t.win.changed(); }
    const css = settings().siteCss.filter((c) => h === c.host || h.endsWith('.' + c.host)).map((c) => c.css).join('\n'); if (css) wc.insertCSS(css, { cssOrigin: 'user' }).catch(() => {});
  };

  // ---------- saving pages, pictures and media ----------
  const article = async (t) => { readability = readability || fs.readFileSync(READABILITY, 'utf8'); return t.wc.mainFrame.executeJavaScript(`(()=>{const module={exports:{}};${readability}
;const d=document.cloneNode(true);const a=new Readability(d,{charThreshold:200}).parse();return a&&{title:a.title,byline:a.byline,content:a.content,site:a.siteName,lang:a.lang||document.documentElement.lang,dir:a.dir||getComputedStyle(document.documentElement).direction,length:a.length,date:a.publishedTime}})()`); };
  const place = async (w, name, ask) => { const to = ctx.downloads.free(name); if (!ask && !settings().downloadAsk || ctx.testDir) return to; const r = await dialog.showSaveDialog(w.win, { defaultPath: to }); return r.canceled ? null : r.filePath; };
  const note = (p) => { ctx.downloads.list.unshift({ id: Date.now() + Math.random(), at: Date.now(), name: path.basename(p), path: p, state: 'completed', got: fs.statSync(p).size, total: fs.statSync(p).size, parts: 1, quiet: true }); ctx.downloads.push(true); return p; }; ctx.place = (w, name) => place(w, name); ctx.note = note;
  // What you see, or the page from top to bottom.
  const picture = async (wc, whole) => { if (!whole) return (await wc.capturePage()).toPNG(); const had = wc.debugger.isAttached(); if (!had) wc.debugger.attach('1.3'); try { const { cssContentSize: s } = await wc.debugger.sendCommand('Page.getLayoutMetrics'); const r = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(s.width), height: Math.min(16000, Math.ceil(s.height)), scale: 1 } }); return Buffer.from(r.data, 'base64'); } finally { if (!had) wc.debugger.detach(); } };
  ctx.pageShot = picture;
  // Takes the picture first, then you choose: copy it, save it or draw on it.
  ctx.takeShot = async (w, whole) => {
    const t = w.active; w.hideOverlay(); let b; try { if (!whole) await new Promise((r) => setTimeout(r, 120)); b = await picture(t.wc, whole); } catch { return toast(w, 'This page can’t be photographed.'); }
    const im = nativeImage.createFromBuffer(b), z = im.getSize(); if (im.isEmpty()) return toast(w, 'This page can’t be photographed.'); w.shot = { b, name: (t.title || 'page').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').trim().slice(0, 80) || 'page' }; const small = im.resize(z.width / z.height > 1 ? { width: Math.min(720, z.width) } : { height: Math.min(520, z.height) });
    w.pop('shot', { pic: small.toDataURL(), size: `${z.width} × ${z.height}`, whole: !!whole });
  };
  ctx.savePage = async (t, type, seen) => {
    const { win: w } = t, wc = t.wc; if (!wc) return null; const base = (t.title || 'page').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'page';
    try {
      const to = await place(w, base + '.' + type); if (!to) return null;
      if (type === 'pdf') await fs.promises.writeFile(to, await wc.printToPDF({ printBackground: true, preferCSSPageSize: true }));
      else if (type === 'html') await wc.savePage(to, 'HTMLComplete'); else if (type === 'mhtml') await wc.savePage(to, 'MHTML');
      else if (type === 'txt') await fs.promises.writeFile(to, await wc.mainFrame.executeJavaScript('document.body.innerText'));
      else if (type === 'md') { const a = await article(t), md = await wc.mainFrame.executeJavaScript(`(${toMarkdown})(${JSON.stringify(a ? a.content : '')})`); await fs.promises.writeFile(to, `# ${a ? a.title : t.title}\n\n${t.url}\n\n${md}\n`); }
      else if (type === 'png') await fs.promises.writeFile(to, await picture(wc, !seen));
      note(to); toast(w, 'Saved ' + path.basename(to)); return to;
    } catch (e) { toast(w, 'Could not save it: ' + e.message.slice(0, 80)); return null; }
  };
  // Downloads something and, if asked, turns it into another format on the way.
  ctx.saveAs = async (t, url, type, ask) => {
    const { win: w } = t; if (/^blob:/.test(url) && type !== undefined && !/^image/.test(type)) { /* the page made this address itself; it can still be fetched there */ }
    const opt = { ask };
    if (type) opt.after = async (d) => { const src = extOf(d.path); if (src === type || (src === 'jpeg' && type === 'jpg')) return; const tmp = path.join(os.tmpdir(), randomUUID() + '.' + (src && src !== 'bin' ? src : 'png')); await fs.promises.copyFile(d.path, tmp); const to = freeName(d.path.replace(/\.\w+$/, '') + '.' + type); d.name = path.basename(to); ctx.downloads.push(true); try { await ctx.files.convert(tmp, to); await fs.promises.rm(d.path, { force: true }); d.path = to; d.got = d.total = fs.statSync(to).size; toast(w, 'Saved ' + d.name); } catch (e) { d.name = path.basename(d.path); toast(w, 'Saved without converting. ' + e.message.slice(0, 90)); } finally { fs.promises.rm(tmp, { force: true }).catch(() => {}); } };
    ctx.wanted.set(url, opt); setTimeout(() => ctx.wanted.delete(url), 60000); t.wc.downloadURL(url);
  };

  // ---------- right-click menu ----------
  ctx.menuFor = (t, p) => {
    const { win } = t, wc = t.wc, items = [], sep = () => items.length && items.at(-1).type !== 'separator' && items.push({ type: 'separator' }), off = settings().menuHide;
    const add = (label, click, enabled = true, key) => { if (!off.includes(key || label)) items.push(Array.isArray(click) ? { label, submenu: click, enabled } : { label, click, enabled }); }, web = isWeb(t.url), ext = (u) => { try { return extOf(new URL(u).pathname); } catch { return ''; } };
    const formats = (u, kind) => TO[kind].map((f) => ({ label: f.toUpperCase(), enabled: ['png', 'jpg', 'webp', 'bmp', 'ico', 'pdf'].includes(f) && kind === 'image' || !!ffmpeg(), click: () => ctx.saveAs(t, u, f) })).concat(ffmpeg() ? [] : [{ type: 'separator' }, { label: 'More formats need the free ffmpeg', click: () => win.addTab({ url: 'https://www.gyan.dev/ffmpeg/builds/' }) }]);
    if (p.misspelledWord) { p.dictionarySuggestions.slice(0, 5).forEach((s) => add(s, () => wc.replaceMisspelling(s))); add('Add to dictionary', () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord)); sep(); }
    if (p.linkURL && !/^javascript:/i.test(p.linkURL)) { const u = p.linkURL.replace(/^mailto:|^tel:/i, ''); add(/^mailto:/i.test(p.linkURL) ? 'Copy email address' : /^tel:/i.test(p.linkURL) ? 'Copy phone number' : 'Copy link address', () => clipboard.writeText(u)); if (p.linkText && p.linkText.trim() && p.linkText.trim() !== u) add('Copy link text', () => clipboard.writeText(p.linkText.trim())); }
    if (isWeb(p.linkURL)) {
      add('Open link in new tab', () => win.addTab({ url: p.linkURL, after: t, active: false })); add('Open link in split screen', () => win.split(win.addTab({ url: p.linkURL, after: t, active: false }))); if (!win.isPrivate) add('Open link in private tab', () => win.addTab({ url: p.linkURL, after: t, priv: true, active: false })); add('Open link in private window', () => ctx.newWindow({ isPrivate: true, urls: [p.linkURL] }));
      add('Save link as…', () => ctx.saveAs(t, p.linkURL, undefined, true)); add('Make a QR code', () => win.open('tool/?t=qr&text=' + encodeURIComponent(p.linkURL))); if (!win.isPrivate && !t.priv) add('Save its video, sound or pictures…', () => win.open('tool/?t=save&url=' + encodeURIComponent(p.linkURL))); }
    sep();
    if (p.mediaType === 'image') {
      const u = p.srcURL; add('Save image', () => ctx.saveAs(t, u)); add('Save image as', [{ label: 'Choose name and folder…', click: () => ctx.saveAs(t, u, undefined, true) }, { type: 'separator' }, ...formats(u, 'image')]); add('Copy image', () => wc.copyImageAt(p.x, p.y)); add('Copy image address', () => clipboard.writeText(u), isWeb(u)); add('Open image in new tab', () => win.addTab({ url: u, after: t }), isWeb(u));
      add('Edit in Paint', async () => { const id = await ctx.grab(t, u).catch((e) => toast(win, e.message)); if (id) win.addTab({ url: 'browser553://paint/?f=' + id, after: t }); }); add('Search with this image', () => win.addTab({ url: 'https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(u), after: t }), isWeb(u)); add('AI detector: is this picture real?', () => ctx.detectImage(t, u), true, 'AI detector'); sep();
    }
    if (p.mediaType === 'video' || p.mediaType === 'audio') {
      const u = p.srcURL, can = isWeb(u) && !/\.m3u8/.test(u), n = p.mediaType; add('Pop out video', () => pip(wc, 'toggle'), n === 'video'); add(`Save ${n}`, () => ctx.saveAs(t, u), can); add(`Save ${n} as`, [{ label: 'Choose name and folder…', click: () => ctx.saveAs(t, u, undefined, true) }, { type: 'separator' }, ...formats(u, n)], can);
      if (!can) items.push({ label: 'This one is streamed in pieces, so there is no file to save', enabled: false }); add(`Copy ${n} address`, () => clipboard.writeText(u), isWeb(u)); if (n === 'video') add('Save this frame as a picture', () => ctx.frame(t, p)); sep();
    }
    if (p.isEditable) {
      add('Undo', () => wc.undo(), p.editFlags.canUndo); add('Redo', () => wc.redo(), p.editFlags.canRedo); add('Cut', () => wc.cut(), p.editFlags.canCut); add('Copy', () => wc.copy(), p.editFlags.canCopy); add('Paste', () => wc.paste(), p.editFlags.canPaste); add('Paste as plain text', () => wc.pasteAndMatchStyle(), p.editFlags.canPaste); add('Select all', () => wc.selectAll()); sep();
    } else if (p.selectionText.trim()) {
      const s = p.selectionText.trim(); add('Copy', () => wc.copy()); add(`Search for “${s.length > 28 ? s.slice(0, 28) + '…' : s}”`, () => win.addTab({ url: ctx.searchUrl(s), after: t }), true, 'Search for');
      add('Read it aloud', () => win.pop('say', { text: s.slice(0, 20000) })); add('Translate', () => win.addTab({ url: `https://translate.google.com/?sl=auto&tl=${ctx.translateTo()}&op=translate&text=${encodeURIComponent(s.slice(0, 3000))}`, after: t })); add('AI detector: who wrote this?', () => ctx.detectText(t, s), true, 'AI detector'); add('Add to notebook', () => ctx.clip(t, s).then(() => toast(win, 'Added to “Clippings” in your notebook')));
      if (/\d/.test(s) && s.length < 90) { add('Add to calendar', () => win.open('time/?add=' + encodeURIComponent(s))); } add('Compare prices of this', () => win.open('prices/?q=' + encodeURIComponent(s.slice(0, 140)))); sep();
    }
    if (!p.linkURL && !p.isEditable && !p.selectionText && p.mediaType === 'none') {
      const h = wc.navigationHistory; add('Back', () => h.goBack(), h.canGoBack()); add('Forward', () => h.goForward(), h.canGoForward()); add('Reload', () => wc.reload()); sep();
      if (web) { add('Copy page address', () => clipboard.writeText(t.url)); add('Clean reading', () => CMD.reader(win)); add(ctx.isTranslated(t.url) ? 'Show the original page' : 'Translate this page', () => CMD.translateFlip(win), true, 'Translate this page'); add('Ask the AI about this page', () => win.aiSide(true), !win.isPrivate); add('Coupons for this shop', () => win.open('prices/?shop=' + encodeURIComponent(new URL(t.url).hostname.replace(/^www\./, '')))); add('Watch this price', () => CMD.priceHere(win).then((r) => { if (!r || !r.value) return toast(win, 'No price was found on this page.'); ctx.priceTool.watch(r); toast(win, 'Watching this price'); }).catch((e) => toast(win, e.message))); add('Save page as', [['pdf', 'PDF'], ['html', 'Web page with pictures'], ['mhtml', 'One file (MHTML)'], ['png', 'Picture of the whole page'], ['txt', 'Plain text'], ['md', 'Markdown']].map(([k, label]) => ({ label, click: () => ctx.savePage(t, k) }))); }
      add('Print…', () => wc.print()); sep();
    }
    if (!t.hush) { const e = ctx.extensions.getContextMenuItems(wc, p); if (e.length) { items.push(...e); sep(); } }
    if (web && !p.isEditable) add('Hide something on this page…', () => t.pick()); add('Inspect', () => wc.inspectElement(p.x, p.y)); while (items.length && items.at(-1).type === 'separator') items.pop(); return items;
  };
  // Many sites lay a picture, button or empty box over a link, and then Chromium reports no link at all. Look underneath, and inside cards with one link.
  ctx.linkUnder = async (t, p) => {
    if (p.linkURL || !isWeb(t.url)) return p; const f = p.frame && !p.frame.isDestroyed?.() ? p.frame : t.wc.mainFrame, main = f === t.wc.mainFrame, z = main ? 1 : 0;
    const js = `(()=>{const ok=a=>a&&a.href&&typeof a.href==='string'&&!/^javascript:/i.test(a.href),out=a=>({url:a.href,text:(a.innerText||a.getAttribute('aria-label')||a.title||'').trim().slice(0,300)}),up=n=>{while(n){if(n.nodeType===1&&n.matches('a[href],area[href]')&&ok(n))return n;n=n.parentNode||n.host}return null};
      const deep=(r,x,y,l=[])=>{for(const e of r.elementsFromPoint(x,y)){if(!l.includes(e)){l.push(e);if(e.shadowRoot)deep(e.shadowRoot,x,y,l)}}return l},at=${z}?[${p.x / t.wc.getZoomFactor()},${p.y / t.wc.getZoomFactor()}]:null;const l=at?deep(document,at[0],at[1]):[];
      for(const e of l){const a=up(e);if(a)return out(a)}
      for(const e of l.slice(0,6)){const r=e.getBoundingClientRect();if(r.width*r.height>innerWidth*innerHeight*.35)break;const d=e.closest('[data-href],[data-url],[data-link]'),v=d&&(d.dataset.href||d.dataset.url||d.dataset.link);if(v)try{const u=new URL(v,location.href);if(/^https?:/.test(u.protocol))return{url:u.href,text:''}}catch{}const s=[...e.querySelectorAll('a[href]')].filter(ok),u=new Set(s.map(a=>a.href));if(u.size===1)return out(s[0])}return null})()`;
    const r = await Promise.race([f.executeJavaScript(js).catch(() => null), new Promise((k) => setTimeout(k, 250, null))]); return r && r.url ? { ...p, linkURL: r.url, linkText: r.text } : p;
  };
  ctx.contextMenu = async (t, p0) => { const p = await ctx.linkUnder(t, p0); if (t.wc?.isDestroyed()) return; const l = ctx.menuFor(t, p); if (l.length) Menu.buildFromTemplate(l).popup({ window: t.win.win }); };
  // Fetches a picture from a page into a temporary file, for Paint.
  ctx.grab = async (t, u) => {
    let b; const m = /^data:image\/[\w+.-]+;base64,(.+)$/s.exec(u); if (m) b = Buffer.from(m[1], 'base64');
    else if (isWeb(u)) { const r = await t.wc.session.fetch(u, { headers: { Referer: new URL(t.url).origin + '/' } }); if (!r.ok) throw new Error('The picture could not be loaded.'); b = Buffer.from(await r.arrayBuffer()); } else throw new Error('This picture can’t be opened. Use Copy image, then paste it in Paint.');
    const dir = path.join(os.tmpdir(), 'browser553'); fs.mkdirSync(dir, { recursive: true }); const name = isWeb(u) ? path.basename(new URL(u).pathname).replace(/[^\w.-]/g, '_').slice(-60) : ''; const p = path.join(dir, randomUUID().slice(0, 8) + '-' + (/\.\w{3,4}$/.test(name) ? name : (name || 'picture') + '.png')); await fs.promises.writeFile(p, b); return ctx.files.add(p);
  };
  ctx.frame = async (t, p) => { try { const b = await t.wc.capturePage(await t.wc.mainFrame.executeJavaScript(`(()=>{const v=document.elementsFromPoint(${+p.x},${+p.y}).find(e=>e.tagName==='VIDEO')||document.querySelector('video'),r=v.getBoundingClientRect();return{x:Math.max(0,Math.round(r.x)),y:Math.max(0,Math.round(r.y)),width:Math.round(r.width),height:Math.round(r.height)}})()`)), to = await place(t.win, (t.title || 'frame').slice(0, 60) + '.png'); if (!to) return; await fs.promises.writeFile(to, b.toPNG()); note(to); toast(t.win, 'Saved ' + path.basename(to)); } catch { toast(t.win, 'The frame could not be saved.'); } };
  ctx.clip = async (t, text) => { const id = 'clippings-notebook'; const d = await ctx.docs.read(id).catch(() => ({ id, kind: 'note', title: 'Clippings', paper: 'lines', pages: [{ text: '', ink: [] }] })), pg = d.pages.at(-1); const add = `${text}\n${t.win.isPrivate ? '' : t.title + ' ' + t.url}\n\n`; if (pg.text.length > 1800) d.pages.push({ text: add, ink: [] }); else pg.text += add; return ctx.docs.save(d); };
  ctx.autoBackup = () => { const run = async () => { const s = settings(); if (!s.backupEvery || !s.backupDir || !s.backupPass || Date.now() - s.backupLast < s.backupEvery * 86400e3) return; try { const pass = safeStorage.decryptString(Buffer.from(s.backupPass, 'base64')); await backup.write(ctx, path.join(s.backupDir, 'Browser553 automatic.b553backup'), pass, { models: s.backupModels }); set('backupLast', Date.now()); } catch (e) { ctx.logError(e); } }; setTimeout(run, 120000); setInterval(run, 3600e3); };

  const page = (w, p) => { w.hideOverlay(); w.open(p); };
  Object.assign(CMD, {
    // --- window ---
    home: (w) => { w.hideOverlay(); const u = settings().homePage || ctx.newTabUrl(); w.active.wc.loadURL(u).catch(() => {}); },
    split: (w, id, where) => { w.hideOverlay(); const t = id && w.tabs.find((k) => k.id === id); if (w.panesShown() && !t) return w.unsplit(); w.split(t, where); }, unsplit: (w, id) => w.unsplit(w.tabs.find((k) => k.id === id)), splitMode: (w, mode, a, b) => { w.splitMode(mode, a, b); if (mode) saveSettings({ splitMode: mode }); }, splitAdd: (w) => { w.hideOverlay(); w.split(w.addTab({ active: false, after: w.active })); },
    tabDrag: (w, on) => { if (on) { w.dragging = true; for (const t of w.tabs) if (t.view && w.shown(t)) t.view.setVisible(false); } else if (w.dragging) { w.dragging = false; for (const t of w.tabs) if (t.view && w.shown(t)) t.view.setVisible(true); w.layout(); } },
    maximize: (w) => (w.win.isMaximized() ? w.win.unmaximize() : w.win.maximize()), reopenTab: (w) => w.reopen(), act: (w, name) => { const a = ctx.ACTIONS[name]; if (a && w.active) { w.hideOverlay(); a[2](w); } },
    icons: () => { fs.rmSync(ctx.icons.dir, { recursive: true, force: true }); fs.mkdirSync(ctx.icons.dir, { recursive: true }); ctx.icons.mem.clear(); },
    // --- command palette ---
    palette: async (w, q) => {
      q = String(q || '').trim().toLowerCase(); const hit = (s) => q.split(/\s+/).every((k) => s.toLowerCase().includes(k)), out = [];
      out.push(...[...ctx.windows].filter((v) => v.isPrivate === w.isPrivate).flatMap((v) => v.tabs).filter((t) => t !== w.active && hit(t.title + ' ' + t.shownUrl)).slice(0, q ? 5 : 4).map((t) => ({ kind: 'tab', id: t.id, title: t.title || t.shownUrl, note: 'Open tab', icon: t.icon })));
      if (q) { out.push(...ctx.bookmarks.data.filter((b) => hit(b.title + ' ' + b.url)).slice(0, 4).map((b) => ({ kind: 'go', url: b.url, title: b.title, note: 'Bookmark', icon: b.icon })), ...ctx.history.find(q, 6).map((h) => ({ kind: 'go', url: h.url, title: h.title || h.url, note: 'History', icon: h.icon })), ...(await ctx.docs.list()).filter((d) => hit(d.title)).slice(0, 4).map((d) => ({ kind: 'page', page: { note: 'note', list: 'list', paint: 'paint', text: 'write' }[d.kind] + '/?id=' + d.id, title: d.title || 'Untitled', note: { note: 'Notebook', list: 'Checklist', paint: 'Drawing', text: 'Document' }[d.kind] })), ...ctx.downloads.list.filter((d) => d.state === 'completed' && hit(d.name)).slice(0, 4).map((d) => ({ kind: 'file', id: d.id, title: d.name, note: 'Download' })), ...ctx.planner.d.events.filter((e) => hit(e.title)).slice(0, 3).map((e) => ({ kind: 'page', page: 'time/?day=' + e.date, title: e.title, note: e.date }))); const u = toUrl(q); out.push({ kind: 'go', url: u, title: u === ctx.searchUrl(q) ? `Search the web for “${q}”` : 'Open ' + u, note: '' }); }
      const seen = new Set(); return out.filter((o) => !o.url || (!seen.has(o.url) && seen.add(o.url)));
    },
    paletteGo: (w, o) => { w.hideOverlay(); if (o.kind === 'tab') return CMD.goTab(w, o.id); if (o.kind === 'go') return CMD.newTab(w, o.url); if (o.kind === 'page') return w.open(o.page); if (o.kind === 'file') return ctx.openDownload(w, o.id); },
    // --- extensions ---
    extensionAdd: async (w, from, what) => {
      if (!from) { const r = await dialog.showOpenDialog(w.win, what === 'file' ? { title: 'Choose an extension file', filters: [{ name: 'Extension', extensions: ['crx', 'zip'] }], properties: ['openFile'] } : { title: 'Choose the extension’s folder', properties: ['openDirectory'] }); if (r.canceled) return null; from = r.filePaths[0]; }
      let dir = path.resolve(from);
      if (!fs.statSync(dir).isDirectory()) {
        let zip = await fs.promises.readFile(dir); if (zip.subarray(0, 4).toString() === 'Cr24') { const v = zip.readUInt32LE(4); zip = zip.subarray(v === 3 ? 12 + zip.readUInt32LE(8) : 16 + zip.readUInt32LE(8) + zip.readUInt32LE(12)); } if (zip.subarray(0, 2).toString() !== 'PK') throw new Error('That isn’t an extension file.');
        const tmp = path.join(os.tmpdir(), randomUUID() + '.zip'); await fs.promises.writeFile(tmp, zip); const to = freeName(path.join(app.getPath('userData'), 'My extensions', path.basename(dir, path.extname(dir)))); try { await untar(tmp, to); } finally { fs.promises.rm(tmp, { force: true }).catch(() => {}); } dir = to;
      }
      if (!fs.existsSync(path.join(dir, 'manifest.json'))) { const sub = (await fs.promises.readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'manifest.json')))[0]; if (!sub) throw new Error('No manifest.json in that folder, so it isn’t an extension.'); dir = path.join(dir, sub.name); }
      let e; try { e = await ctx.session.extensions.loadExtension(dir, { allowFileAccess: true }); } catch (er) { throw new Error('It could not be added: ' + er.message.replace(/^.*?:\s*/, '').slice(0, 160)); }
      ctx.settings.data = { ...settings(), devExts: [...new Set([...settings().devExts, dir])], offExts: settings().offExts.filter((i) => i !== e.id) }; ctx.settings.save(); return { id: e.id, name: e.name };
    },
    extensionReload: async (_w, id) => { const e = ctx.session.extensions.getExtension(id); if (!e) return; const p = e.path; ctx.session.extensions.removeExtension(id); await ctx.session.extensions.loadExtension(p, { allowFileAccess: true }); },
    extensionFolder: (_w, id) => { const p = ctx.session.extensions.getExtension(id)?.path || ctx.extSeen.data[id]?.path; if (p) shell.openPath(p); },
    extensionRemove: async (_w, id) => {
      if (ctx.pipExt && id === ctx.pipExt.id) return saveSettings({ pipButton: false });
      const at = path.resolve(ctx.session.extensions.getExtension(id)?.path || ctx.extSeen.data[id]?.path || '.'), root = app.getPath('userData'), mine = settings().devExts.some((d) => path.resolve(d) === at);
      if (ctx.session.extensions.getExtension(id)) ctx.session.extensions.removeExtension(id);
      // Only delete copies that live in Browser553's own folders, never a folder of yours.
      const own = ['Extensions', 'My extensions'].map((d) => path.join(root, d) + path.sep).find((d) => at.startsWith(d)), top = own && path.join(own, path.relative(own, at).split(path.sep)[0]);
      if (!mine) await uninstallExtension(id, { session: ctx.session }).catch(() => {}); if (top) await fs.promises.rm(top, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }).catch(ctx.logError);
      delete ctx.extSeen.data[id]; ctx.extSeen.save(); ctx.settings.data = { ...settings(), devExts: settings().devExts.filter((d) => path.resolve(d) !== at), hiddenExts: settings().hiddenExts.filter((i) => i !== id), offExts: settings().offExts.filter((i) => i !== id) }; ctx.settings.save(); saveSettings({});
    },
    // --- reading ---
    reader: async (w) => { const t = w.active; w.hideOverlay(); if (/^browser553:\/\/reader/.test(t.url)) return t.wc.navigationHistory.canGoBack() && t.wc.navigationHistory.goBack(); if (!isWeb(t.url)) return; const a = await article(t).catch(() => null); if (!a || !a.content || a.length < 200) return toast(w, 'No article found on this page.'); const id = randomUUID(); ctx.articles = ctx.articles || new Map(); ctx.articles.set(id, { ...a, url: t.url }); if (ctx.articles.size > 30) ctx.articles.delete(ctx.articles.keys().next().value); t.wc.loadURL('browser553://reader/?id=' + id + '&url=' + encodeURIComponent(w.isPrivate ? '' : t.url)); return id; },
    article: (_w, id) => ctx.articles?.get(id) || null,
    // --- downloads ---
    pickFolder: async (w, key, group) => { const r = await dialog.showOpenDialog(w.win, { properties: ['openDirectory', 'createDirectory'], defaultPath: ctx.downloads.dir }); if (r.canceled) return null; const d = r.filePaths[0]; if (key === 'downloadDir') set('downloadDir', d); if (key === 'group') set('downloadDirs', { ...settings().downloadDirs, [group]: d }); if (key === 'backup') set('backupDir', d); return d; },
    clearFolder: (_w, key, group) => { if (key === 'downloadDir') set('downloadDir', ''); if (key === 'group') { const m = { ...settings().downloadDirs }; delete m[group]; set('downloadDirs', m); } }, folderNow: () => ctx.downloads.dir,
    downloadOpen: (w, id) => ctx.openDownload(w, id), downloadApp: (_w, id) => { const d = ctx.downloads.list.find((k) => k.id === id); if (d) RISKY.test(d.path) ? shell.showItemInFolder(d.path) : shell.openPath(d.path); }, downloadsClean: () => { ctx.downloads.list = ctx.downloads.list.filter((d) => ['progressing', 'paused'].includes(d.state)); ctx.downloads.push(true); }, downloadAdd: (_w, u) => { const url = toUrl(u); if (!isWeb(url)) throw new Error('That address isn’t valid.'); ctx.session.downloadURL(url); },
    downloadCheck: async () => { for (const d of ctx.downloads.list) if (d.state === 'completed') d.gone = !fs.existsSync(d.path); }, downloadTrash: async (_w, id) => { const d = ctx.downloads.list.find((k) => k.id === id); if (!d) return; if (fs.existsSync(d.path)) await shell.trashItem(d.path); ctx.downloads.act(id, 'forget'); },
    // --- permissions ---
    permissions: () => ({ list: Object.entries(ctx.permissions.data).map(([k, on]) => { const i = k.lastIndexOf(' '); return { origin: k.slice(0, i), perm: k.slice(i + 1), on, at: ctx.permTimes.data[k] || 0 }; }).filter((p) => p.perm in x.ASK), names: x.ASK, live: [...ctx.usingMedia].map((id) => ctx.tabs.get(id)).filter((t) => t && !t.win.isPrivate).map((t) => ({ id: t.id, title: t.title, url: t.shownUrl })) }),
    permissionSet: (_w, origin, perm, v) => { if (!(perm in x.ASK)) return; const k = origin + ' ' + perm, m = ctx.permissions.data; if ((perm === 'camera' || perm === 'microphone') && origin + ' media' in m) { m[origin + ' camera'] ??= m[origin + ' media']; m[origin + ' microphone'] ??= m[origin + ' media']; delete m[origin + ' media']; } if (v === null) delete m[k]; else m[k] = !!v; ctx.permissions.save(); ctx.permLog(origin, [perm]); },
    // --- computer ---
    stats: () => stats.read(app),
    protected: () => ({ browsers: protect.list(), sites: protect.SITES }), awayOpen: (_w, url, id) => { if (!ctx.testDir) protect.open(url, settings(), id); }, awayHere: (w, url) => { const h = new URL(url).hostname; saveSettings({ protectedNever: [...new Set([...settings().protectedNever, h])] }); w.active.wc.loadURL(url).catch(() => {}); },
    isDefault: () => system.isDefault(), makeDefault: () => system.makeDefault(), menuSpot: (w, flash) => { if (flash) w.send('flash', '#menu'); return w.win.webContents.executeJavaScript("(()=>{const r=document.querySelector('#menu').getBoundingClientRect();return r.left+r.width/2})()").then((x) => x - (w.active?.view?.getBounds().x || 0)); }, installed: () => ({ packaged: app.isPackaged, exe: process.execPath }),
    // --- backup ---
    backupSave: async (w, pass) => { if (String(pass).length < 8) throw new Error('Use at least 8 characters.'); const r = await dialog.showSaveDialog(w.win, { defaultPath: path.join(app.getPath('documents'), `Browser553 ${new Date().toISOString().slice(0, 10)}.b553backup`), filters: [{ name: 'Browser553 backup', extensions: ['b553backup'] }] }); return r.canceled ? null : backup.write(ctx, r.filePath, pass, { models: settings().backupModels, tell: (p) => w.active?.wc?.send('browser553:backup', p) }); },
    // exact: this browser becomes the backup. Otherwise the backup is added to what you have.
    backupLoad: async (w, pass, exact) => {
      const r = await dialog.showOpenDialog(w.win, { filters: [{ name: 'Browser553 backup', extensions: ['b553backup'] }], properties: ['openFile'] }); if (r.canceled) return null; const f = r.filePaths[0];
      if (!exact) { let d; await backup.read(f, String(pass), (x) => { d = x; }); const n = await backup.restore(ctx, d, importer); bookmarksChanged(); x.readKeys(); saveSettings({}); return n; }
      const n = await backup.stage(ctx, f, String(pass)); return { ...n, ready: true };
    },
    backupSwap: () => { ctx.leaving = false; app.relaunch(); app.quit(); }, backupDrop: () => fs.promises.rm(path.join(app.getPath('userData'), 'restore-new'), { recursive: true, force: true }), backupDone: () => { const r = ctx.restored; ctx.restored = null; return r; },
    backupAuto: async (w, every, pass) => { if (every) { if (pass) { if (pass.length < 8) throw new Error('Use at least 8 characters.'); set('backupPass', safeStorage.encryptString(pass).toString('base64')); } if (!settings().backupPass) throw new Error('Choose a password for the backup first.'); if (!settings().backupDir && !(await CMD.pickFolder(w, 'backup'))) return; } saveSettings({ backupEvery: +every }); set('backupLast', 0); },
    // --- notes, lists, drawings ---
    docs: (_w, kind) => ctx.docs.list(kind), doc: (_w, id) => ctx.docs.read(id), docSave: (_w, d) => ctx.docs.save(d), docRemove: (_w, id) => ctx.docs.remove(id),
    // --- files ---
    fileOpen: async (w) => { w.hideOverlay(); const r = await dialog.showOpenDialog(w.win, { properties: ['openFile', 'multiSelections'] }); if (!r.canceled) r.filePaths.forEach((p) => ctx.openPath(w, p, w.active)); }, filesDropped: (w, l) => { for (const p of [].concat(l).slice(0, 30)) if (typeof p === 'string' && path.isAbsolute(p)) ctx.openPath(w, p, w.active); },
    // Attachments dragged out of mail or chat apps have no place on the disk yet.
    bytesDropped: async (w, name, bytes) => { const b = Buffer.from(bytes); if (b.length > 1e9) throw new Error('That is too big. Save it first.'); const d = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'browser553-drop-')), p = path.join(d, path.basename(String(name || 'file')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 150) || 'file'); await fs.promises.writeFile(p, b); ctx.openPath(w, p, w.active); },
    linksDropped: (w, l) => { for (const u of [].concat(l).slice(0, 20)) if (isWeb(String(u))) w.addTab({ url: toUrl(u), after: w.active }); },
    // The empty part of the tab strip moves the window, but Windows never drops files on such a place. So it only becomes one while the mouse itself is over the toolbar; this waits until the mouse has left.
    stripLeft: (w, r) => new Promise((done) => { const t = setInterval(() => { if (w.closing || w.win.isDestroyed()) { clearInterval(t); return done(); } const p = screen.getCursorScreenPoint(), b = w.win.getContentBounds(); if (p.x < b.x + r.x || p.y < b.y + r.y || p.x >= b.x + r.x + r.w || p.y >= b.y + r.y + r.h) { clearInterval(t); done(); } }, 150); }),
    fileAdd: (_w, p) => { if (!path.isAbsolute(String(p))) throw new Error('Not a file'); return ctx.files.add(p); }, fileInfo: (_w, id) => { if (/^[\d.]+$/.test(id)) { const d = ctx.downloads.list.find((k) => String(k.id) === id); if (d) id = ctx.files.add(d.path); } return { id, ...ctx.files.info(id) }; },
    fileSave: (w, id, bytes, o) => ctx.files.save(w, id, bytes, o), fileNew: async (w, name, bytes) => { const to = await place(w, String(name), true); if (!to) return null; await fs.promises.writeFile(to, Buffer.from(bytes)); note(to); return path.basename(to); }, fileMake: (w, id, type, o) => ctx.files.make(w, id, String(type), o), fileShow: (_w, id) => shell.showItemInFolder(ctx.files.path(id)), fileApp: (_w, id) => { const p = ctx.files.path(id); return RISKY.test(p) ? shell.showItemInFolder(p) : shell.openPath(p); },
    // A recording in the format you chose. ffmpeg does the converting.
    mediaNew: async (w, name, bytes) => { if (!ffmpeg()) throw new Error('This format needs the free program FFmpeg. Save as WAV or WebM, or download it in Tools, File converter.'); if (!/\.(mp3|wav|m4a|ogg|opus|flac|mp4|mkv|gif)$/i.test(String(name))) throw new Error('That format isn’t possible.'); const to = await place(w, String(name), true); if (!to) return null; const tmp = path.join(os.tmpdir(), `browser553-${Date.now()}.webm`); try { await fs.promises.writeFile(tmp, Buffer.from(bytes)); await ctx.files.convert(tmp, to, { quality: 85 }); } finally { fs.promises.rm(tmp, { force: true }); } note(to); return path.basename(to); },
    fileZip: (_w, id) => ctx.files.zipList(id), fileUnzip: (_w, id) => ctx.files.unzip(id), fileText: (_w, id) => ctx.files.docText(id), fileUrl: (w, id) => { w.addTab({ url: ctx.files.url(ctx.files.path(id)), after: w.active }); }, filePaint: (w, id) => { w.addTab({ url: 'browser553://paint/?f=' + id, after: w.active }); },
    // Shows a saved web page from your PC the way a website would look, without giving it any of Browser553's powers.
    fileRender: async (_w, id) => fs.promises.readFile(ctx.files.path(id), 'utf8'),
    paintApp: async (_w, bytes) => { const exe = [path.join(process.env.LOCALAPPDATA || '', 'Programs/paint553/paint553.exe'), path.join(process.env.LOCALAPPDATA || '', 'paint553/paint553.exe')].find((p) => fs.existsSync(p)); if (!exe) return false; if (bytes) { const p = path.join(os.tmpdir(), 'browser553-' + Date.now() + '.png'); await fs.promises.writeFile(p, Buffer.from(bytes)); require('child_process').spawn(exe, [p], { detached: true, stdio: 'ignore' }).unref(); } return true; },
    // --- prices ---
    coupons: (w, shop) => ctx.priceTool.coupons(shop, (r) => ctx.broadcast('coupons', r, 'prices')),
    couponVote: (_w, shop, code, v) => { const l = ctx.settings.data.couponVotes; l[`${shop}:${code}`.toLowerCase().replace(/:.*$/, (x) => x.toUpperCase())] = [1, 0, -1].includes(v) ? v : 0; ctx.settings.save(); },
    priceHere: (w) => (isWeb(w.active.url) ? ctx.priceTool.here(w.active) : null), priceWatch: (_w, p, target) => ctx.priceTool.watch(p, target), prices: () => ({ list: ctx.prices.data, shops: ctx.priceTool.choice().map(([name, url]) => ({ name, url })), money: ctx.priceTool.money(), region: ctx.priceTool.region(), home: require('./prices').home(), countries: require('./prices').COUNTRIES, langs: require('./prices').LANGS }), priceDrop: (_w, id) => { ctx.prices.data = ctx.prices.data.filter((p) => p.id !== id); ctx.priceTool.changed(); }, priceTarget: (_w, id, v) => { const p = ctx.prices.data.find((k) => k.id === id); if (p) { p.target = +v || 0; ctx.priceTool.changed(); } }, priceCheck: () => ctx.priceTool.checkAll(true), priceCompare: (_w, q) => ctx.priceTool.compare(q, (r) => broadcast('compare', r, 'prices')), priceAdd: async (_w, u) => { const url = toUrl(u); if (!isWeb(url)) throw new Error('That address isn’t valid.'); const p = await ctx.priceTool.look(url, require('./prices').code('product'), (r) => r.value > 0); if (!p || !p.value) throw new Error('No price was found on that page.'); ctx.priceTool.watch({ ...p, url }); }, rates: async () => ctx.priceTool.rates(),
    // --- AI ---
    aiDrive: (_w, s) => { if (['running', 'paused', 'you', 'stop'].includes(s)) ctx.mcp.at(_w).drive(s); }, aiWatch: (w) => { const t = ctx.mcp.at(w).live?.tab; if (t && t.win.tabs.includes(t)) { t.win.activate(t); t.win.win.focus(); } },
    // One window for one AI: makes the key, and copies the prompt that goes with it.
    mcpSeat: (w, what, n) => { const m = ctx.mcp; if (what === 'end' || what === 'copy') { const x = n == null ? m.seats.get(w) : [...m.seats.values()].find((k) => k.n === n); if (!x) return false; if (what === 'end') m.unseat(x.win); else { CMD.copy(w, x.info().how); if (n == null) w.send('toast', 'Copied. Paste it in your AI'); } return true; } if (what === 'here' && w.isPrivate) return void w.send('toast', 'An AI can’t use a private window'); const to = what === 'new' ? ctx.newWindow() : w, x = m.seat(to); CMD.copy(to, x.info().how); setTimeout(() => { if (!to.win.isDestroyed()) to.send('toast', 'This window is for your AI. The prompt is copied: paste it in your AI'); }, what === 'new' ? 1200 : 100); return true; },
    mcp: () => ctx.mcp.info(), mcpKey: () => { ctx.mcp.newToken(); return ctx.mcp.info(); },
    icsSave: async (w) => { const to = await place(w, 'Browser553 calendar.ics', true); if (to) await fs.promises.writeFile(to, ctx.planner.ics()); return !!to; }, icsLoad: async (w) => { const r = await dialog.showOpenDialog(w.win, { filters: [{ name: 'Calendar', extensions: ['ics'] }], properties: ['openFile'] }); return r.canceled ? null : ctx.planner.do('import', { text: await fs.promises.readFile(r.filePaths[0], 'utf8') }).n; },
    // --- calendar inside other pages, clipboard ---
    shotTake: (w, whole) => ctx.takeShot(w, !!whole), shotCopy: async (w) => { if (!w.shot) return; await (ctx.shotCopy || ((b) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([b], { type: 'image/png' }) })])))(w.shot.b); w.hideOverlay(); toast(w, 'Copied. Paste it anywhere with Ctrl+V'); },
    shotSave: async (w) => { const s = w.shot; if (!s) return; const to = await place(w, s.name + '.png'); if (!to) return; await fs.promises.writeFile(to, s.b); note(to); w.hideOverlay(); toast(w, 'Saved ' + path.basename(to)); },
    shotPaint: async (w) => { const s = w.shot; if (!s) return; const dir = path.join(os.tmpdir(), 'browser553'); await fs.promises.mkdir(dir, { recursive: true }); const p = path.join(dir, randomUUID().slice(0, 8) + '-' + s.name.replace(/[^\w.-]/g, '_').slice(0, 50) + '.png'); await fs.promises.writeFile(p, s.b); w.hideOverlay(); w.addTab({ url: 'browser553://paint/?f=' + ctx.files.add(p), after: w.active }); },
    paste: async () => { for (const i of await clipboard.read()) { const t = i.types.find((k) => /^image\//.test(k)); if (t) return Buffer.from(await (await i.getType(t)).arrayBuffer()); } return null; }, copyPng: (_w, b) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([Buffer.from(b)], { type: 'image/png' }) })]), lock: () => new Promise((r) => require('child_process').execFile('rundll32.exe', ['user32.dll,LockWorkStation'], () => r())),
  });
  const wasExt = CMD.extensions; CMD.extensions = () => wasExt().map((e) => ({ ...e, dev: settings().devExts.some((d) => path.resolve(d) === path.resolve(ctx.extSeen.data[e.id]?.path || '')) }));
};

// Runs in the page: turns the cleaned article into Markdown.
function toMarkdown(html) {
  const d = new DOMParser().parseFromString(html, 'text/html'), kids = (n, l) => [...n.childNodes].map((c) => md(c, l)).join('');
  function md(n, l = 0) {
    if (n.nodeType === 3) return n.data.replace(/\s+/g, ' '); if (n.nodeType !== 1) return ''; const t = n.tagName, k = () => kids(n, l);
    if (/^H[1-6]$/.test(t)) return '\n\n' + '#'.repeat(+t[1]) + ' ' + k().trim() + '\n\n'; if (t === 'P' || t === 'DIV' || t === 'SECTION' || t === 'FIGURE') return '\n\n' + k().trim() + '\n\n'; if (t === 'BR') return '\n'; if (t === 'STRONG' || t === 'B') return '**' + k().trim() + '**'; if (t === 'EM' || t === 'I') return '*' + k().trim() + '*'; if (t === 'CODE') return '`' + n.textContent + '`'; if (t === 'PRE') return '\n\n```\n' + n.textContent + '\n```\n\n';
    if (t === 'A') return `[${k().trim()}](${n.href})`; if (t === 'IMG') return `![${n.alt || ''}](${n.src})`; if (t === 'BLOCKQUOTE') return '\n\n' + k().trim().split('\n').map((x) => '> ' + x).join('\n') + '\n\n'; if (t === 'LI') return '\n' + '  '.repeat(Math.max(0, l - 1)) + (n.parentElement.tagName === 'OL' ? [...n.parentElement.children].indexOf(n) + 1 + '. ' : '- ') + kids(n, l).trim(); if (t === 'UL' || t === 'OL') return '\n' + kids(n, l + 1) + '\n'; return k();
  }
  return md(d.body).replace(/\n{3,}/g, '\n\n').trim();
}
