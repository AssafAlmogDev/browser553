// Shows files the browser itself would only download, with small editors.
const p = new URLSearchParams(location.search), m = $('#m'); let F = null, src = p.get('u') || '', name = p.get('n') || decodeURIComponent((src.split('?')[0].split('/').pop()) || 'File'), ext = '';
const { head, tools, body, out } = Frame, oops = (t) => { tools.hidden = true; body.replaceChildren(h('div', { className: 'fxno' }, icon('file'), h('p', { className: 'note' }, t), F && button('Open in its own app', () => call('fileApp', F.id)))); };
m.replaceChildren(Frame.root); document.body.append(Frame.pill);
const BIG = 40e6;
const text = async () => { const r = await fetch(src); if (!r.ok) throw new Error('The file could not be opened.'); const t = await r.text(); if (t.length > BIG) throw new Error('This file is too big to show here.'); return t; };
const bytesOf = async () => new Uint8Array(await (await fetch(src, { cache: 'no-store' })).arrayBuffer()), enc = (t) => new TextEncoder().encode(t);
let saidFor; const said = (t, id) => { clearTimeout(saidFor); out.replaceChildren(t ? h('div', { className: 'out', role: 'status' }, h('span', {}, t), id && button('Open', () => call('fileUrl', id), 'sm'), id && button('Show in folder', () => call('fileShow', id), 'sm'), h('button', { className: 'ic1', title: 'Close', onclick: () => said('') }, icon('x'))) : ''); if (id) saidFor = setTimeout(() => said(''), 12000); };
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { said(why(e)); } };
// Save new bytes: over the old file, or as a new one.
const saveAs = async (b, nm, over) => { const r = F ? await call('fileSave', F.id, b, { name: nm, over }) : await call('fileNew', nm || name, b); if (r) said(`Saved ${r.name || r} (${size(b.length)})`, r.id); return r; };
// The save buttons sit at the top right, the same place for every kind of file. Ctrl+S saves too.
let saveNow = null; const saving = (make, nm, over = true) => { const old = guard(async () => { if (await saveAs(await make(), null, true)) Frame.dirty(false); }), fresh = guard(async () => { if (await saveAs(await make(), nm || name)) Frame.dirty(false); }); $('.acts', head).replaceChildren(button(F && over ? 'Save as new' : 'Save', fresh, F && over ? 'sm' : 'main sm'), F && over && sure('Save', 'Replace the old file?', old, 'main sm')); saveNow = F && over ? () => $('.acts', head).lastChild.click() : fresh; };
addEventListener('keydown', (e) => { if (e.ctrlKey && !e.altKey && keyOf(e) === 's' && saveNow) { e.preventDefault(); document.activeElement?.blur?.(); saveNow(); } });
const base = () => name.replace(/\.\w+$/, '');
browser553.on('convert', ({ id, part }) => { if (F && id === F.id && out.dataset.busy) said(`Working… ${Math.round(part * 100)}%`); });
const convert = guard(async (type, o = {}) => { out.dataset.busy = 1; said('Working…'); try { const r = await call('fileMake', F.id, type, o); said(`Saved ${r.name}: ${size(r.size)}${o.tag ? `, was ${size(r.before)} (${Math.round((1 - r.size / r.before) * 100)}% smaller)` : ''}`, r.id); } finally { delete out.dataset.busy; } });
const LOOK = { video: 'play', audio: 'sound', picture: 'window', pdf: 'file', zip: 'box', sheet: 'list', text: 'text' };
function heading(kind) {
  document.title = name; const to = (F?.to || []).filter((t) => t !== ext), b = (ic, t, f) => h('button', { className: 'ic1', title: t, 'aria-label': t, onclick: f }, icon(ic));
  head.replaceChildren(h('span', { className: 'fxk' }, icon(LOOK[kind] || 'file')), h('div', { className: 'fxn' }, h('h1', {}, name), F && h('small', {}, `${size(F.size)} · ${F.folder}`)), to.length > 0 && choose([['', 'Convert to…'], ...to.map((t) => [t, t.toUpperCase()])], '', function (v) { if (v) convert(v, { length: length_() }); }, 'Convert to'), F && b('out', 'Open in its own app', () => call('fileApp', F.id)), F && b('folder', 'Show in folder', () => call('fileShow', F.id)), b('print', 'Print', () => print()), h('div', { className: 'acts' }));
  Frame.start(kind || 'file');
}
let length_ = () => 0;
function markdown(t) {
  const out = []; let list = null, code = null;
  const inline = (s) => s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:[^)\s]+\))/).map((x) => (x.startsWith('**') ? h('b', {}, x.slice(2, -2)) : x.startsWith('`') && x.length > 1 ? h('code', {}, x.slice(1, -1)) : /^\[.+\]\(http/.test(x) ? h('a', { href: /\((.+)\)$/.exec(x)[1], target: '_blank' }, /^\[(.+)\]/.exec(x)[1]) : x));
  for (const l of t.split(/\r?\n/)) {
    if (/^```/.test(l)) { if (code) code = null; else out.push((code = h('pre'))); continue; } if (code) { code.append(l + '\n'); continue; }
    const hd = /^(#{1,6})\s+(.*)/.exec(l), li = /^\s*(?:[-*+]|\d+\.)\s+(.*)/.exec(l);
    if (li) { if (!list) out.push((list = h('ul'))); list.append(h('li', {}, inline(li[1]))); continue; } list = null;
    if (hd) out.push(h(hd[1].length < 3 ? 'h2' : 'h3', {}, inline(hd[2]))); else if (l.trim()) out.push(h('p', {}, inline(l)));
  }
  return h('div', { className: 'md' }, out);
}

// ---- pictures ----
async function picture() {
  if (ext === 'gif' || ext === 'svg' || (!F && !src.startsWith('browser553:'))) { const e = h('img', { className: 'pic', src, alt: name }); e.onload = () => { Frame.info.textContent = `${e.naturalWidth} × ${e.naturalHeight} pixels`; }; body.replaceChildren(h('div', { className: 'stage' }, e)); return tools.replaceChildren(F && Frame.group(Frame.tool('edit', ext === 'gif' ? 'Edit first frame' : 'Edit as picture', () => pictureEditor())), h('span', { className: 'grow' }), Frame.group(Frame.hide())); }
  return pictureEditor();
}
// ---- video and sound ----
const clock1 = (s) => { s = Math.max(0, s || 0); const a = Math.floor(s / 60), b = (s % 60).toFixed(1).padStart(4, '0'); return a >= 60 ? `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}:${b}` : `${a}:${b}`; };
function media(video) {
  const { tool, group, field, slider, panel, info, right } = Frame, v = h(video ? 'video' : 'audio', { controls: true, autoplay: !document.hidden, src, tabIndex: 0 }); v.onerror = () => { const no = F?.to?.includes(video ? 'mp4' : 'mp3'); oops('This format can’t play in the browser. ' + (no ? 'Convert it to ' + (video ? 'MP4' : 'MP3') + ' above, or open it in its own app.' : 'Open it in its own app.')); };
  length_ = () => (isFinite(v.duration) ? v.duration : 0);
  // the strip under the picture: press to jump, drag the ends to cut
  let a = 0, b = 0; const strip = h('canvas', { className: 'strip' }), inn = h('div', { className: 'keep' }, h('i', { 'data-e': 'a', title: 'Start of the clip' }), h('i', { 'data-e': 'b', title: 'End of the clip' })), now = h('div', { className: 'now' }), line = h('div', { className: 'tl' + (video ? '' : ' wave'), title: 'Press to jump. Drag the ends to cut.' }, strip, inn, now), t0 = h('input', { className: 'field', 'aria-label': 'Start' }), t1 = h('input', { className: 'field', 'aria-label': 'End' }), long = h('small');
  const read = (x) => { const p = String(x).trim().split(':').map(Number); return p.some(isNaN) ? NaN : p.reduce((s, n) => s * 60 + n, 0); }, lay = () => { const d = length_() || 1; inn.style.left = a / d * 100 + '%'; inn.style.right = (1 - b / d) * 100 + '%'; if (document.activeElement !== t0) t0.value = clock1(a); if (document.activeElement !== t1) t1.value = clock1(b); long.textContent = 'Clip: ' + clock1(b - a); }, cut = (x, y) => { const d = length_(); a = Math.max(0, Math.min(x, d)); b = Math.max(0, Math.min(y, d)); if (b <= a) b = Math.min(d, a + 0.1); lay(); };
  const tick = () => { now.style.left = v.currentTime / (length_() || 1) * 100 + '%'; info.textContent = `${clock1(v.currentTime)} of ${clock1(length_())}` + (video && v.videoWidth ? ` · ${v.videoWidth} × ${v.videoHeight}` : ''); }; v.ontimeupdate = v.onseeking = tick; t0.onchange = () => { const x = read(t0.value); if (!isNaN(x)) cut(x, b); }; t1.onchange = () => { const x = read(t1.value); if (!isNaN(x)) cut(a, x); };
  line.onpointerdown = (e) => { const r = line.getBoundingClientRect(), at = (x) => Math.max(0, Math.min(1, (x.clientX - r.left) / r.width)) * length_(), w = e.target.dataset.e; line.setPointerCapture(e.pointerId); const f = (x) => { const s = at(x); if (w === 'a') cut(Math.min(s, b - 0.1), b); else if (w === 'b') cut(a, Math.max(s, a + 0.1)); v.currentTime = s; }; f(e); line.onpointermove = f; line.onpointerup = line.onpointercancel = () => { line.onpointermove = null; }; };
  const box = h('div', { className: 'mv' + (video ? '' : ' au') }, !video && icon('sound'), v); body.replaceChildren(h('div', { className: 'mve' }, box, line));
  v.onloadedmetadata = () => { cut(0, length_()); tick(); const go = () => { if (!Frame.isBare() && length_()) (video ? film : wave)().catch(() => {}); }; go(); addEventListener('bare', go); };
  let drawn = false; async function film() {
    if (drawn || !v.videoWidth) return; drawn = true; const H = 52, w = Math.round(H * v.videoWidth / v.videoHeight), W = strip.width = line.clientWidth; strip.height = H; const n = Math.min(16, Math.ceil(W / w)), x = strip.getContext('2d'), q = document.createElement('video'); q.muted = true; q.preload = 'auto'; q.src = src;
    await new Promise((ok, no) => { q.onloadeddata = ok; q.onerror = no; }); for (let i = 0; i < n; i++) { await new Promise((ok) => { q.onseeked = ok; setTimeout(ok, 2500); q.currentTime = Math.min(length_() - 0.05, (i + 0.5) / n * length_()); }); x.drawImage(q, i * W / n, 0, Math.max(w, W / n + 1), H); } q.removeAttribute('src'); q.load();
  }
  async function wave() {
    if (drawn) return; drawn = true; const W = strip.width = line.clientWidth, H = strip.height = 110, x = strip.getContext('2d'); x.fillStyle = getComputedStyle(document.body).getPropertyValue('--accent') || '#888'; if (F && F.size > 25e6) { x.fillRect(0, H / 2 - 1, W, 2); return; }
    const d = (await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await (await fetch(src)).arrayBuffer())).getChannelData(0), per = d.length / W; let top = 0.01; const l = []; for (let i = 0; i < W; i++) { let p = 0; for (let j = Math.floor(i * per), e = Math.min(d.length, (i + 1) * per); j < e; j += 2) { const y = Math.abs(d[j]); if (y > p) p = y; } l.push(p); if (p > top) top = p; } l.forEach((p, i) => { if (i % 3 === 2) return; const y = Math.max(1, p / top * (H - 8)); x.fillRect(i, (H - y) / 2, 1, y); });
  }
  const clip = () => convert(F.to.includes(ext) ? ext : video ? 'mp4' : 'mp3', { start: a, end: b, length: b - a, tag: 'clip' }), ff = F?.ffmpeg;
  const shrink = panel('shrink', 'Shrink', () => { const q = choose([[85, 'High quality'], [60, 'Medium'], [35, 'Small'], [15, 'Tiny']], 60, null, 'Quality'), ht = choose([[0, 'Same size'], [1080, '1080p'], [720, '720p'], [480, '480p'], [360, '360p']], 0, null, 'Height'); return [h('p', {}, 'Makes a smaller copy. Your file stays as it is.'), field('Quality', q), video && field('Picture size', ht), button('Make a smaller copy', () => convert(video ? 'mp4' : 'mp3', { quality: +q.value, height: +ht.value, rate: { 85: 192, 60: 128, 35: 96, 15: 64 }[q.value], length: v.duration, tag: 'small' }), 'main')]; }, 'Make the file smaller');
  const step = (d) => { v.pause(); v.currentTime = Math.max(0, Math.min(length_(), v.currentTime + d)); };
  tools.replaceChildren(group(tool('play', 'Play', () => (v.paused ? v.play() : v.pause()), 'Play or pause (Space)'), tool('back', 'Step back', () => step(video ? -1 / 25 : -1)), tool('forward', 'Step on', () => step(video ? 1 / 25 : 1))), ff && group(tool('cutin', 'Start here', () => cut(v.currentTime, Math.max(b, v.currentTime + 0.1)), 'The clip starts here (I)'), tool('cutout', 'End here', () => cut(Math.min(a, v.currentTime - 0.1), v.currentTime), 'The clip ends here (O)'), h('div', { className: 'two' }, t0, t1), tool('cut', 'Save clip', clip, 'Save the part between the two ends as a new file')), group(video && tool('cam', 'Save frame', guard(async () => { const c = toCanvas(v, v.videoWidth, v.videoHeight); await saveAs(await encode(c, 'png'), base() + ' frame.png'); }), 'Save this picture of the video'), ff && shrink), h('div', { className: 'fg' }, h('label', {}, 'Speed', choose([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3].map((x) => [x, x + '×']), 1, (x) => { v.playbackRate = +x; }, 'Speed'))), h('span', { className: 'grow' }), group(Frame.hide()));
  if (ff) right.replaceChildren(long); else { inn.hidden = true; if (F) right.replaceChildren(h('small', {}, 'Cutting and converting need a free helper.'), h('button', { onclick: () => call('open', 'tool/?t=convert') }, 'Get it')); }
  addEventListener('keydown', (e) => { if (/INPUT|SELECT|BUTTON/.test(e.target.tagName) || e.ctrlKey || e.altKey) return; const k = keyOf(e); if (k === ' ' && e.target !== v) { e.preventDefault(); v.paused ? v.play() : v.pause(); } else if (ff && k === 'i') cut(v.currentTime, Math.max(b, v.currentTime + 0.1)); else if (ff && k === 'o') cut(Math.min(a, v.currentTime - 0.1), v.currentTime); });
}
// ---- PDF ----
async function pdf() {
  const plain = (b) => { tools.replaceChildren(Frame.group(Frame.tool('edit', 'Edit', () => (b ? edit(b) : pdf()), 'Draw, write, sign and change pages')), h('span', { className: 'grow' }), Frame.group(Frame.hide())); body.replaceChildren(h('iframe', { src: (b ? URL.createObjectURL(new Blob([b], { type: 'application/pdf' })) : src) + '#toolbar=1', title: name })); };
  const edit = async (b) => { try { await pdfEditor({ bytes: b, name, file: F, saveAs, plain }); } catch (e) { plain(); said(/Invalid PDF|Missing PDF/i.test(e.message) ? 'This PDF is damaged, so it can’t be edited.' : why(e)); } };
  let b; try { b = await bytesOf(); } catch { return plain(); } await edit(b);
}
const pickFiles = (accept) => new Promise((r) => { const i = h('input', { type: 'file', multiple: true, accept }); i.onchange = () => r([...i.files]); i.oncancel = () => r([]); i.click(); });
// ---- text ----
function editor(t, preview, first) {
  const { tool, group, body, tools, under, info, right } = Frame, CODE = !/^(txt|md|log|srt|vtt)?$/.test(ext); let wrap = !CODE, px = 14, mode = first ? 'look' : 'edit', lines = 0;
  const a = h('textarea', { className: 'ed', value: t, spellcheck: false, 'aria-label': name }), gut = h('pre', { className: 'gut', ariaHidden: 'true' }), code = h('div', { className: 'edc' }, gut, a), look = h('div', { className: 'edl' }), both = h('div', { className: 'txt' }, code, look), f = h('input', { className: 'field', placeholder: 'Find', 'aria-label': 'Find' }), rp = h('input', { className: 'field', placeholder: 'Replace with', 'aria-label': 'Replace with' }), hits = h('small');
  const number = () => { const n = a.value.split('\n').length; if (n !== lines) { lines = n; gut.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); } gut.style.transform = `translateY(${-a.scrollTop}px)`; };
  const where = () => { const s = a.value.slice(0, a.selectionStart), ln = s.split('\n').length; info.textContent = `Line ${ln.toLocaleString()}, column ${s.length - s.lastIndexOf('\n')}`; }; let t2; const count = () => { clearTimeout(t2); t2 = setTimeout(() => { right.replaceChildren(h('small', {}, `${many(a.value.trim() ? a.value.trim().split(/\s+/).length : 0, 'word')}, ${many(lines, 'line')}, ${many(a.value.length, 'letter')}`)); }, 150); };
  let t3; const drawLook = () => { if (mode !== 'edit') look.replaceChildren(preview(a.value)); };
  a.oninput = () => { Frame.dirty(true); number(); where(); count(); if (mode === 'both' && ext === 'md') { clearTimeout(t3); t3 = setTimeout(drawLook, 200); } }; a.onscroll = () => { gut.style.transform = `translateY(${-a.scrollTop}px)`; }; document.addEventListener('selectionchange', () => { if (document.activeElement === a) where(); });
  // execCommand keeps Ctrl+Z working, unlike changing the text from outside
  const type = (x) => { a.focus(); document.execCommand('insertText', false, x); }, all = (x) => { a.focus(); a.select(); document.execCommand('insertText', false, x); a.setSelectionRange(0, 0); a.scrollTop = 0; };
  const style = () => { a.wrap = wrap ? 'soft' : 'off'; code.classList.toggle('wrap', wrap); code.style.fontSize = px + 'px'; wb.ariaPressed = String(wrap); };
  const next = (back) => { const q = f.value.toLowerCase(), v = a.value.toLowerCase(); if (!q) return; let j = back ? v.lastIndexOf(q, Math.max(0, a.selectionStart - 1)) : v.indexOf(q, a.selectionEnd); if (j < 0) j = back ? v.lastIndexOf(q) : v.indexOf(q); if (j < 0) { hits.textContent = 'Not found'; return; } hits.textContent = many(v.split(q).length - 1, 'match', 'matches'); const on = document.activeElement; a.focus(); a.setSelectionRange(j, j + q.length); const ln = v.slice(0, j).split('\n').length; if (!wrap) a.scrollTop = Math.max(0, (ln - 6) * px * 1.6); on.focus(); where(); };
  const finding = (on) => { under.hidden = !on; fb.ariaPressed = String(on); if (on) { if (mode === 'look') setMode('edit'); const s = a.value.slice(a.selectionStart, a.selectionEnd); if (s && !s.includes('\n')) f.value = s; f.focus(); f.select(); } else a.focus(); };
  f.onkeydown = (e) => { if (e.key === 'Enter') next(e.shiftKey); if (e.key === 'Escape') { e.stopPropagation(); finding(false); } };
  under.replaceChildren(f, h('button', { className: 'ic1', title: 'Previous (Shift+Enter)', onclick: () => next(true) }, icon('up')), h('button', { className: 'ic1', title: 'Next (Enter)', onclick: () => next() }, icon('down')), hits, rp, button('Replace', () => { if (f.value && a.value.slice(a.selectionStart, a.selectionEnd).toLowerCase() === f.value.toLowerCase()) type(rp.value); next(); }, 'sm'), button('Replace all', () => { if (!f.value) return; const n = a.value.split(f.value).length - 1; if (n) all(a.value.replaceAll(f.value, rp.value)); tell(many(n, 'change')); }, 'sm'), h('span', { className: 'grow' }), h('button', { className: 'ic1', title: 'Close', onclick: () => finding(false) }, icon('x')));
  a.onkeydown = (e) => { if (e.key === 'Tab' && !e.ctrlKey) { e.preventDefault(); type('  '); } }; window.b553find = () => finding(true);
  const fb = tool('search', 'Find', () => finding(under.hidden), 'Find and replace (Ctrl+F)', { ariaPressed: 'false' }), wb = tool('wrap', 'Wrap', () => { wrap = !wrap; style(); number(); }, 'Break long lines'), ex = (c) => () => { a.focus(); document.execCommand(c); };
  const seg = preview && h('div', { className: 'seg', role: 'group', 'aria-label': 'View' }, [['edit', 'Edit'], ['both', 'Both'], ['look', 'Look']].map(([k, l]) => h('button', { 'data-m': k, onclick: () => setMode(k) }, l)));
  const setMode = (k) => { mode = k; both.dataset.mode = k; if (seg) for (const b of seg.children) b.ariaPressed = String(b.dataset.m === k); if (k === 'edit') look.replaceChildren(); else drawLook(); number(); };
  tools.replaceChildren(group(tool('undo', 'Undo', ex('undo'), 'Undo (Ctrl+Z)'), tool('redo', 'Redo', ex('redo'), 'Redo (Ctrl+Y)')), group(fb, wb, tool('text', 'Smaller', () => { px = Math.max(9, px - 1); style(); }), tool('text', 'Bigger', () => { px = Math.min(32, px + 1); style(); })), ext === 'json' && group(tool('list', 'Tidy up', () => { try { all(JSON.stringify(JSON.parse(a.value), null, 2)); } catch (e) { said('This isn’t valid JSON: ' + e.message); } }, 'Put it in neat lines')), preview && h('div', { className: 'fg' }, seg), h('span', { className: 'grow' }), group(Frame.hide()));
  saving(async () => { setTimeout(() => { if (mode !== 'edit' && ext !== 'md') drawLook(); }, 400); return enc(a.value); }); body.replaceChildren(both); a.setSelectionRange(0, 0); style(); setMode(mode); where(); count();
}
const webPage = () => h('iframe', { src: src + '?' + Date.now(), title: name });
async function open() {
  const id = p.get('f') || p.get('d'); if (id) { F = await call('fileInfo', id); src = 'browser553://file/' + F.id; name = F.name; } ext = (/\.(\w+)$/.exec(name) || [])[1]?.toLowerCase() || '';
  const KIND = /^(mp4|webm|mkv|mov|m4v|ogv|m3u8)$/.test(ext) ? 'video' : /^(mp3|m4a|flac|ogg|opus|wav|aac)$/.test(ext) ? 'audio' : /^(png|jpe?g|gif|webp|avif|bmp|svg|ico|tiff?|heic)$/.test(ext) ? 'picture' : ext === 'pdf' ? 'pdf' : /^(csv|tsv|xlsx)$/.test(ext) ? 'sheet' : F?.kind === 'zip' ? 'zip' : 'text'; heading(F?.kind === 'video' || F?.kind === 'audio' ? F.kind : KIND);
  if (/^(m3u8)$/.test(ext) || /\.m3u8(\?|$)/.test(src)) {
    if (F) src = (await text()).split(/\r?\n/).find((l) => /^https?:/.test(l)) || src; const v = h('video', { controls: true, autoplay: true }), note = Frame.right; tools.replaceChildren(h('span', { className: 'grow' }), Frame.group(Frame.hide())); body.replaceChildren(h('div', { className: 'mve' }, h('div', { className: 'mv' }, v)));
    await lib('hls.js'); if (!Hls.isSupported()) return oops('Live streams aren’t supported here.');
    const x = new Hls({ enableWorker: false }), me = await call('streamAsk', src).catch(() => null), using = h('div', { className: 'tools' }); if (me?.on) { using.append(h('small', {}, `Using your ${me.site} sign-in`), sure('Reset sign-in', 'Sign out there?', () => call('streamReset', src), 'sm')); tools.prepend(using); }
    x.on(Hls.Events.ERROR, async (_e, d) => {
      if (!d.fatal) return; x.destroy(); const code = d.response?.code, shut = code === 401 || code === 403 || d.details === 'manifestParsingError', again = button('Try again', () => location.reload()); if (!shut || !me) return body.replaceChildren(h('p', { className: 'note' }, 'This stream isn’t available. It may have ended.'), h('div', { className: 'acts' }, again));
      const w = await call('streamAsk', src), use = button(`Use my ${w.site} sign-in`, async () => { await call('streamUse', src, true); location.reload(); }, 'main', 'key'), visit = button('Sign in at ' + w.site, async () => { await call('streamUse', src, true); await call('newTab', 'https://' + w.site + '/'); }, w.has ? '' : 'main');
      if (w.on && w.has) return body.replaceChildren(h('p', { className: 'note' }, `${w.site} still says no, also with your sign-in. It may have run out, or this account can’t watch it.`), h('div', { className: 'acts' }, sure('Reset sign-in', 'Sign out there and start over?', () => call('streamReset', src), 'main'), again));
      body.replaceChildren(h('p', { className: 'note' }, w.has ? `This only plays for people who are signed in. You have been to ${w.site} here. Use that sign-in for its videos?` : `This only plays for people who are signed in. Sign in at ${w.site} once, then come back and try again.`), h('div', { className: 'acts' }, w.has && use, visit, again));
    });
    x.on(Hls.Events.MANIFEST_PARSED, () => { const q = h('select', { className: 'field', 'aria-label': 'Quality' }, h('option', { value: -1 }, 'Best quality'), x.levels.map((l, i) => h('option', { value: i }, l.height ? l.height + 'p' : Math.round(l.bitrate / 1000) + ' kbps'))); q.onchange = () => { x.nextLevel = +q.value; }; if (x.levels.length > 1) note.replaceChildren(q); });
    x.loadSource(src); x.attachMedia(v); return;
  }
  const k = F?.kind; if (k === 'video' || k === 'audio' || /^(mp4|webm|mkv|mov|m4v|ogv)$/.test(ext) || /^(mp3|m4a|flac|ogg|opus|wav|aac)$/.test(ext)) return media(k ? k === 'video' : !/^(mp3|m4a|flac|ogg|opus|wav|aac)$/.test(ext));
  if (/^(tiff?|heic)$/.test(ext)) return oops('This kind of picture has to be converted first. Use “Convert to” above.');
  if (/^(png|jpe?g|gif|webp|avif|bmp|svg|ico)$/.test(ext)) return picture(); if (ext === 'pdf') return pdf();
  if (k === 'zip') { const l = await call('fileZip', F.id); tools.replaceChildren(Frame.group(Frame.tool('box', 'Take it out', guard(async () => { said('Working…'); said('It’s in ' + (await call('fileUnzip', F.id))); }), 'Take everything out')), h('span', { className: 'grow' }), Frame.group(Frame.hide())); Frame.info.textContent = many(l.filter((x) => !x.dir).length, 'file'); return body.replaceChildren(h('div', { className: 'tbl' }, h('table', {}, h('tbody', {}, l.filter((x) => !x.dir).map((x) => h('tr', {}, h('td', {}, x.name), h('td', {}, size(x.size)))))))); }
  if (k === 'doc') { const t = await call('fileText', F.id); if (t.rows) return sheetEditor(t.rows, ','); tools.replaceChildren(Frame.group(Frame.tool('copy', 'Copy text', () => { call('copy', t); tell('Copied'); })), h('span', { className: 'grow' }), Frame.group(Frame.hide())); Frame.info.textContent = 'Showing the words only. Open it in its own app for the full layout.'; saving(async () => enc(t), base() + '.txt', false); return body.replaceChildren(h('div', { className: 'desk' }, h('div', { className: 'sheet1', dir: 'auto' }, t))); }
  // A web page is shown as it is, however big. Its code is only read when you want to change it.
  if (F && /^(html?|xhtml)$/.test(ext) && F.size > 2e6) { tools.replaceChildren(F.size < BIG && Frame.group(Frame.tool('edit', 'Edit', guard(async () => { said('Opening…'); const t = await text(); said(''); editor(t, () => webPage()); }), 'Change its code')), h('span', { className: 'grow' }), Frame.group(Frame.hide())); return body.replaceChildren(webPage()); }
  if (F && F.size > BIG) return oops(`This file is ${size(F.size)}, too big to show here. Open it in its own app.`);
  const t = await text(); if (F && t.slice(0, 2000).includes('\0')) return oops('Browser553 doesn’t know this kind of file. Open it in its own app.');
  if (ext === 'json') { let s = t; try { s = JSON.stringify(JSON.parse(t), null, 2); } catch {} return editor(s, null); }
  if (ext === 'csv' || ext === 'tsv') return sheetEditor(readCsv(t, ext === 'tsv' ? '\t' : ','), ext === 'tsv' ? '\t' : ',');
  if (ext === 'md') return editor(t, markdown, true);
  if (F && /^(html?|xhtml)$/.test(ext)) return editor(t, () => webPage(), true);
  editor(t, null);
}
ready.then(() => open().catch((e) => oops(why(e))));
// More files dropped here open in their own tabs.
addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }); addEventListener('drop', (e) => { const l = [...e.dataTransfer.files].map((f) => browser553.pathOf(f)).filter(Boolean); if (l.length) { e.preventDefault(); call('filesDropped', l); } });
