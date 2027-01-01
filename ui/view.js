// Shows files the browser itself would only download, with small editors.
const p = new URLSearchParams(location.search), m = $('#m'); let F = null, src = p.get('u') || '', name = p.get('n') || decodeURIComponent((src.split('?')[0].split('/').pop()) || 'File'), ext = '';
const head = h('div', { className: 'vh' }), tools = h('div', { className: 'tools' }), body = h('div'), oops = (t) => body.replaceChildren(h('p', { className: 'note' }, t)), out = h('div');
m.replaceChildren(head, tools, out, body);
const BIG = 40e6;
const text = async () => { const r = await fetch(src); if (!r.ok) throw new Error('The file could not be opened.'); const t = await r.text(); if (t.length > BIG) throw new Error('This file is too big to show here.'); return t; };
const bytesOf = async () => new Uint8Array(await (await fetch(src, { cache: 'no-store' })).arrayBuffer()), enc = (t) => new TextEncoder().encode(t);
const said = (t, id) => out.replaceChildren(h('div', { className: 'out', role: 'status' }, h('span', {}, t), id && button('Open', () => call('fileUrl', id), 'sm'), id && button('Show in folder', () => call('fileShow', id), 'sm')));
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { said(why(e)); } };
// Save new bytes: over the old file, or as a new one.
const saveAs = async (b, nm, over) => { const r = F ? await call('fileSave', F.id, b, { name: nm, over }) : await call('fileNew', nm || name, b); if (r) said(`Saved ${r.name || r} (${size(b.length)})`, r.id); return r; };
const saves = (make, nm) => [F && sure('Save', 'Replace the old file?', guard(async () => saveAs(await make(), null, true)), 'main'), button(F ? 'Save as new' : 'Save', guard(async () => saveAs(await make(), nm || name)))];
const base = () => name.replace(/\.\w+$/, '');
browser553.on('convert', ({ id, part }) => { if (F && id === F.id && out.dataset.busy) said(`Working… ${Math.round(part * 100)}%`); });
const convert = guard(async (type, o = {}) => { out.dataset.busy = 1; said('Working…'); try { const r = await call('fileMake', F.id, type, o); said(`Saved ${r.name}: ${size(r.size)}${o.tag ? `, was ${size(r.before)} (${Math.round((1 - r.size / r.before) * 100)}% smaller)` : ''}`, r.id); } finally { delete out.dataset.busy; } });
function heading() {
  document.title = name; const to = F?.to || [];
  head.replaceChildren(h('h1', {}, name, F && h('small', {}, `${size(F.size)} · ${F.folder}`)), to.length > 0 && choose([['', 'Convert to…'], ...to.filter((t) => t !== ext).map((t) => [t, t.toUpperCase()])], '', function (v) { if (v) convert(v, { length: length_() }); }, 'Convert to'), F && button('Open in app', () => call('fileApp', F.id), 'sm'), F && button('Show in folder', () => call('fileShow', F.id), 'sm'), h('button', { className: 'ic1', title: 'Print', onclick: () => print() }, icon('print')));
}
let length_ = () => 0;
function csv(t, sep) { const rows = []; let row = [], c = '', q = false; for (let i = 0; i < t.length && rows.length < 3000; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === sep) { row.push(c); c = ''; } else if (x === '\n') { row.push(c.replace(/\r$/, '')); rows.push(row); row = []; c = ''; } else c += x; } if (c || row.length) { row.push(c); rows.push(row); } return rows; }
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
  if (ext === 'gif' || !F && !src.startsWith('browser553:')) { body.replaceChildren(h('img', { className: 'pic', src, alt: name })); return tools.replaceChildren(F && button('Edit first frame', () => edit(), 'sm')); }
  return edit();
}
async function edit() {
  let c = await loadPic(src), fit = true, zoom = 1, undo = [], tune = { b: 100, c: 100, s: 100 }; const stage = h('div', { className: 'stage' }), info = h('small'), type = ['jpg', 'jpeg', 'webp', 'png', 'bmp'].includes(ext) ? ext : 'png';
  const show = () => { const cv = c; cv.className = fit ? 'fit' : ''; cv.style.width = fit ? '' : c.width * zoom + 'px'; cv.style.filter = `brightness(${tune.b}%) contrast(${tune.c}%) saturate(${tune.s}%)`; stage.replaceChildren(cv); info.textContent = `${c.width} × ${c.height}`; };
  const baked = () => { if (tune.b === 100 && tune.c === 100 && tune.s === 100) return c; const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d'); x.filter = `brightness(${tune.b}%) contrast(${tune.c}%) saturate(${tune.s}%)`; x.drawImage(c, 0, 0); return o; };
  const put = (n) => { undo.push(c); if (undo.length > 12) undo.shift(); c = n; show(); }, turn = (w, hh, fn) => { const o = document.createElement('canvas'); o.width = w; o.height = hh; const x = o.getContext('2d', { willReadFrequently: true }); fn(x); x.drawImage(c, 0, 0); put(o); };
  const crop = () => {
    if ($('.cropbox')) return $('.cropbox').remove(); fit = true; show(); const r = c.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = c.width / r.width, X = r.left - s.left + stage.scrollLeft, Y = r.top - s.top + stage.scrollTop; let q = { x: r.width * 0.1, y: r.height * 0.1, w: r.width * 0.8, h: r.height * 0.8 };
    const b = h('div', { className: 'cropbox' }, h('i')), lay = () => { b.style.left = X + q.x + 'px'; b.style.top = Y + q.y + 'px'; b.style.width = q.w + 'px'; b.style.height = q.h + 'px'; info.textContent = `${Math.round(q.w * k)} × ${Math.round(q.h * k)}`; }; lay(); stage.append(b);
    b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); const o = { ...q }, sx = e.clientX, sy = e.clientY, size1 = e.target.tagName === 'I'; b.onpointermove = (v) => { const dx = v.clientX - sx, dy = v.clientY - sy; if (size1) { q.w = Math.max(8, Math.min(r.width - q.x, o.w + dx)); q.h = Math.max(8, Math.min(r.height - q.y, o.h + dy)); } else { q.x = Math.max(0, Math.min(r.width - q.w, o.x + dx)); q.y = Math.max(0, Math.min(r.height - q.h, o.y + dy)); } lay(); }; b.onpointerup = () => { b.onpointermove = null; }; };
    b.ondblclick = () => { const w = Math.round(q.w * k), hh = Math.round(q.h * k), o = document.createElement('canvas'); o.width = w; o.height = hh; o.getContext('2d').drawImage(c, -Math.round(q.x * k), -Math.round(q.y * k)); put(o); }; crop.go = b.ondblclick;
  };
  const range = (k, l) => { const e = h('input', { type: 'range', min: 0, max: 200, value: 100 }); e.oninput = () => { tune[k] = +e.value; show(); }; return h('label', {}, l, e); }, w = h('input', { type: 'number', className: 'field', placeholder: 'Width', min: 1, max: 12000 }), hh = h('input', { type: 'number', className: 'field', placeholder: 'Height', min: 1, max: 12000 });
  const cb = button('Crop', () => { if ($('.cropbox')) crop.go(); else crop(); cb.textContent = $('.cropbox') ? 'Crop here' : 'Crop'; }), more = h('details', {}, h('summary', { className: 'btn' }, 'Adjust')), panel = h('div', { className: 'tools' }, range('b', 'Brightness'), range('c', 'Contrast'), range('s', 'Colour'), h('label', {}, 'Resize', w, hh), button('Resize', () => { const a = +w.value || (+hh.value * c.width) / c.height, z = +hh.value || (a * c.height) / c.width; if (a > 0 && z > 0) put(toCanvas(c, Math.min(12000, a), Math.min(12000, z))); })); panel.hidden = true; more.onclick = (e) => { e.preventDefault(); panel.hidden = !panel.hidden; };
  const q = h('input', { type: 'range', min: 10, max: 95, value: 70 }), mx = choose([[0, 'Same size'], [2560, 'Up to 2560'], [1920, 'Up to 1920'], [1280, 'Up to 1280'], [800, 'Up to 800']], 1920, null, 'Largest side'), sh = h('div', { className: 'tools' }, h('label', {}, 'Quality', q), mx, button('Make a smaller copy', guard(async () => { const b = await encode(baked(), ext === 'webp' ? 'webp' : 'jpg', { quality: +q.value, max: +mx.value }), nm = base() + ' small.' + (ext === 'webp' ? 'webp' : 'jpg'); await saveAs(b, nm); }), 'main'), button('Hit a size…', guard(async () => { const lim = 1000 * (+prompt2.value || 500); let lo = 5, hi = 95, best = null, side = +mx.value; for (let i = 0; i < 8; i++) { const mid = Math.round((lo + hi) / 2), b = await encode(baked(), 'jpg', { quality: mid, max: side }); if (b.length <= lim) { best = b; lo = mid + 1; } else hi = mid - 1; if (lo > hi) { if (best || side && side < 300) break; side = Math.round((side || Math.max(c.width, c.height)) * 0.6); lo = 20; hi = 90; i = 0; } } if (!best) throw new Error('It can’t get that small.'); await saveAs(best, base() + ' small.jpg'); })), h('label', {}, prompt2, 'KB')); sh.hidden = true;
  tools.replaceChildren(h('button', { className: 'ic1', title: 'Undo', onclick: () => { if (undo.length) { c = undo.pop(); show(); } } }, icon('undo')), button('Turn left', () => turn(c.height, c.width, (x) => { x.translate(0, c.width); x.rotate(-Math.PI / 2); })), button('Turn right', () => turn(c.height, c.width, (x) => { x.translate(c.height, 0); x.rotate(Math.PI / 2); })), button('Mirror', () => turn(c.width, c.height, (x) => { x.translate(c.width, 0); x.scale(-1, 1); })), cb, more, button('Shrink', () => { sh.hidden = !sh.hidden; }), F && button('Edit in Paint', () => call('filePaint', F.id), '', 'brush'), button('Copy', guard(async () => { await call('copyPng', await encode(baked(), 'png')); tell('Copied'); })), h('button', { className: 'ic1', title: 'Smaller', onclick: () => { zoom = (fit ? c.getBoundingClientRect().width / c.width : zoom) / 1.25; fit = false; show(); } }, '−'), h('button', { className: 'ic1', title: 'Larger', onclick: () => { zoom = (fit ? c.getBoundingClientRect().width / c.width : zoom) * 1.25; fit = false; show(); } }, '+'), button('Fit', () => { fit = true; show(); }), info, ...saves(async () => encode(baked(), type, { quality: 92 }), base() + '.' + (type === ext ? ext : 'png')));
  body.replaceChildren(panel, sh, stage); show();
}
const prompt2 = h('input', { type: 'number', className: 'field', value: 500, min: 5, 'aria-label': 'Size in KB' });
// ---- video and sound ----
function media(video) {
  const v = h(video ? 'video' : 'audio', { controls: true, autoplay: !document.hidden, src }); v.onerror = () => { oops('This format can’t play in the browser. Convert it to ' + (video ? 'MP4' : 'MP3') + ' above, or open it in its own app.'); }; body.replaceChildren(v); length_ = () => (isFinite(v.duration) ? v.duration : 0);
  const num = (ph) => h('input', { type: 'number', className: 'field', placeholder: ph, min: 0, step: 0.1 }), a = num('Start'), b = num('End'), at = (e) => { e.value = v.currentTime.toFixed(1); }, spd = choose([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3].map((x) => [x, x + '×']), 1, (x) => { v.playbackRate = +x; }, 'Speed'), q = choose([[85, 'High quality'], [60, 'Medium'], [35, 'Small'], [15, 'Tiny']], 60, null, 'Quality'), ht = choose([[0, 'Same size'], [1080, '1080p'], [720, '720p'], [480, '480p'], [360, '360p']], 0, null, 'Height');
  tools.replaceChildren(h('label', {}, 'Speed', spd), video && button('Save this frame', guard(async () => { const c = toCanvas(v, v.videoWidth, v.videoHeight); await saveAs(await encode(c, 'png'), base() + ' frame.png'); })), ...(F?.ffmpeg ? [button('Start here', () => at(a)), a, button('End here', () => at(b)), b, button('Save clip', () => { const s = +a.value || 0, e = +b.value || v.duration; if (e <= s) return said('The end has to come after the start.'); convert(F.to.includes(ext) ? ext : video ? 'mp4' : 'mp3', { start: s, end: e, length: e - s, tag: 'clip' }); }, 'main'), q, video && ht, button('Shrink', () => convert(video ? 'mp4' : 'mp3', { quality: +q.value, height: +ht.value, rate: { 85: 192, 60: 128, 35: 96, 15: 64 }[q.value], length: v.duration, tag: 'small' }))] : F ? [h('small', {}, 'Cutting, shrinking and converting need the free ffmpeg. In a terminal: winget install Gyan.FFmpeg')] : []));
}
// ---- PDF ----
async function pdf() {
  const plain = (b) => { tools.replaceChildren(button('Edit: draw, write, sign…', () => (b ? edit(b) : pdf()), 'main', 'edit')); body.replaceChildren(h('iframe', { src: (b ? URL.createObjectURL(new Blob([b], { type: 'application/pdf' })) : src) + '#toolbar=1', title: name })); };
  const edit = async (b) => { try { await pdfEditor({ bytes: b, name, file: F, saveAs, plain }); } catch (e) { plain(); said(/Invalid PDF|Missing PDF/i.test(e.message) ? 'This PDF is damaged, so it can’t be edited.' : why(e)); } };
  let b; try { b = await bytesOf(); } catch { return plain(); } await edit(b);
}
const pickFiles = (accept) => new Promise((r) => { const i = h('input', { type: 'file', multiple: true, accept }); i.onchange = () => r([...i.files]); i.oncancel = () => r([]); i.click(); });
// ---- text ----
function editor(t, preview, first) {
  const a = h('textarea', { className: 'field ed', value: t, spellcheck: false }), info = h('small'), box = h('div'), f = h('input', { className: 'field', placeholder: 'Find' }), rp = h('input', { className: 'field', placeholder: 'Replace with' }), count = () => { info.textContent = `${many(a.value.trim() ? a.value.trim().split(/\s+/).length : 0, 'word')}, ${many(a.value.split('\n').length, 'line')}`; }; a.oninput = () => { count(); document.title = '• ' + name; }; count(); let on = !!first;
  const show = () => { box.replaceChildren(on ? preview(a.value) : a); pv.textContent = on ? 'Edit' : 'Look'; }, pv = button('Look', () => { on = !on; show(); });
  const nextHit = () => { const i = a.value.toLowerCase().indexOf(f.value.toLowerCase(), a.selectionEnd), j = i < 0 ? a.value.toLowerCase().indexOf(f.value.toLowerCase()) : i; if (j < 0 || !f.value) return tell('Not found'); a.focus(); a.setSelectionRange(j, j + f.value.length); }; f.onkeydown = (e) => { if (e.key === 'Enter') { nextHit(); f.focus(); } };
  a.onkeydown = (e) => { if (e.ctrlKey && keyOf(e) === 's') { e.preventDefault(); if (F) saveAs(enc(a.value), null, true).then(() => { document.title = name; }); } if (e.key === 'Tab') { e.preventDefault(); a.setRangeText('  ', a.selectionStart, a.selectionEnd, 'end'); } };
  tools.replaceChildren(preview && pv, f, button('Find', nextHit), rp, button('Replace all', () => { if (!f.value) return; const n = a.value.split(f.value).length - 1; a.value = a.value.replaceAll(f.value, rp.value); count(); tell(many(n, 'change')); }), ext === 'json' && button('Tidy up', () => { try { a.value = JSON.stringify(JSON.parse(a.value), null, 2); } catch (e) { said('This isn’t valid JSON: ' + e.message); } }), info, ...saves(async () => enc(a.value))); body.replaceChildren(box); show();
}
function sheet(rows, sep) {
  const [hd = [], ...r] = rows, width = Math.max(1, ...rows.slice(0, 200).map((x) => x.length)); let sort = -1, up = true; const box = h('div', { className: 'tbl' }), f = h('input', { type: 'search', className: 'field', placeholder: 'Filter rows' });
  const draw = () => { const q = f.value.toLowerCase(), l = r.filter((x) => !q || x.join(' ').toLowerCase().includes(q)).slice(0, 1500); box.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, Array.from({ length: width }, (_, i) => h('th', { title: 'Sort', style: { cursor: 'pointer' }, onclick: () => { up = sort === i ? !up : true; sort = i; const v = (x) => { const n = parseFloat(String(x[i] ?? '').replace(/[^\d.-]/g, '')); return /^[\s$€£₪\d.,%-]+$/.test(x[i] || '') && !isNaN(n) ? n : String(x[i] ?? '').toLowerCase(); }; r.sort((a, b) => { const p1 = v(a), p2 = v(b); return (typeof p1 === typeof p2 ? (p1 > p2 ? 1 : p1 < p2 ? -1 : 0) : typeof p1 === 'number' ? -1 : 1) * (up ? 1 : -1); }); draw(); } }, hd[i] ?? '', sort === i ? (up ? ' ↑' : ' ↓') : '')))), h('tbody', {}, l.map((x) => h('tr', {}, Array.from({ length: width }, (_, i) => { const e = h('input', { value: x[i] ?? '' }); e.oninput = () => { x[i] = e.value; }; return h('td', {}, e); })))))); }; f.oninput = draw; draw();
  const cell = (c) => (/["\n\r]/.test(c ?? '') || String(c ?? '').includes(sep) ? '"' + String(c).replaceAll('"', '""') + '"' : c ?? ''), make = async () => enc(rows[0] ? [hd, ...r].map((x) => Array.from({ length: width }, (_, i) => cell(x[i])).join(sep)).join('\r\n') : ''); tools.replaceChildren(f, button('Add row', () => { r.unshift([]); draw(); }), h('small', {}, many(r.length, 'row')), ...(sep && ['csv', 'tsv'].includes(ext) ? saves(make) : [button('Save as CSV', guard(async () => saveAs(await make(), base() + '.csv')))])); body.replaceChildren(box);
}
const webPage = () => h('iframe', { src, title: name });
async function open() {
  const id = p.get('f') || p.get('d'); if (id) { F = await call('fileInfo', id); src = 'browser553://file/' + F.id; name = F.name; } ext = (/\.(\w+)$/.exec(name) || [])[1]?.toLowerCase() || ''; heading();
  if (/^(m3u8)$/.test(ext) || /\.m3u8(\?|$)/.test(src)) {
    if (F) src = (await text()).split(/\r?\n/).find((l) => /^https?:/.test(l)) || src; const v = h('video', { controls: true, autoplay: true }), note = h('p', { className: 'lead' }); body.replaceChildren(v, note);
    await lib('hls.js'); if (!Hls.isSupported()) return oops('Live streams aren’t supported here.');
    const x = new Hls({ enableWorker: false }), me = await call('streamAsk', src).catch(() => null), using = h('div', { className: 'tools' }); if (me?.on) { using.append(h('small', {}, `Using your ${me.site} sign-in`), sure('Reset sign-in', 'Sign out there?', () => call('streamReset', src), 'sm')); tools.replaceChildren(using); }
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
  if (k === 'zip') { const l = await call('fileZip', F.id); tools.replaceChildren(button('Take everything out', guard(async () => { said('Working…'); said('It’s in ' + (await call('fileUnzip', F.id))); }), 'main'), h('small', {}, many(l.filter((x) => !x.dir).length, 'file'))); return body.replaceChildren(h('div', { className: 'tbl' }, h('table', {}, h('tbody', {}, l.filter((x) => !x.dir).map((x) => h('tr', {}, h('td', {}, x.name), h('td', {}, size(x.size)))))))); }
  if (k === 'doc') { const t = await call('fileText', F.id); if (t.rows) return sheet(t.rows, ','); tools.replaceChildren(h('small', {}, 'Showing the words only. Open it in its own app for the full layout.'), button('Copy text', () => { call('copy', t); tell('Copied'); }), button('Save as text', guard(async () => saveAs(enc(t), base() + '.txt')))); return body.replaceChildren(h('pre', { dir: 'auto' }, t)); }
  // A web page is shown as it is, however big. Its code is only read when you want to change it.
  if (F && /^(html?|xhtml)$/.test(ext) && F.size > 2e6) { tools.replaceChildren(F.size < BIG && button('Edit', guard(async () => { said('Opening…'); const t = await text(); said(''); editor(t, () => webPage()); })), h('small', {}, size(F.size))); return body.replaceChildren(webPage()); }
  if (F && F.size > BIG) return oops(`This file is ${size(F.size)}, too big to show here. Open it in its own app.`);
  const t = await text(); if (F && t.slice(0, 2000).includes('\0')) return oops('Browser553 doesn’t know this kind of file. Open it in its own app.');
  if (ext === 'json') { let s = t; try { s = JSON.stringify(JSON.parse(t), null, 2); } catch {} return editor(s, null); }
  if (ext === 'csv' || ext === 'tsv') return sheet(csv(t, ext === 'tsv' ? '\t' : ','), ext === 'tsv' ? '\t' : ',');
  if (ext === 'md') return editor(t, markdown, true);
  if (F && /^(html?|xhtml)$/.test(ext)) return editor(t, () => webPage(), true);
  editor(t, null);
}
ready.then(() => open().catch((e) => oops(why(e))));
// More files dropped here open in their own tabs.
addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }); addEventListener('drop', (e) => { const l = [...e.dataTransfer.files].map((f) => browser553.pathOf(f)).filter(Boolean); if (l.length) { e.preventDefault(); call('filesDropped', l); } });
