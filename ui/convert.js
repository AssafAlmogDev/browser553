// Turning pictures into other formats, and making PDFs smaller. Shared by the viewer, Paint and the background converter.
const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b && b.type === type ? ok(b) : no(new Error('This format can’t be made here.'))), type, q));
async function loadPic(src) {
  const r = await fetch(src); if (!r.ok) throw new Error('The picture could not be opened.'); const b = await r.blob();
  if (/svg/.test(b.type) || (await b.slice(0, 300).text()).includes('<svg')) { const i = new Image(), u = URL.createObjectURL(new Blob([await b.arrayBuffer()], { type: 'image/svg+xml' })); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error('This picture is damaged.')); i.src = u; }); const w = i.naturalWidth || 1024, k = Math.max(1, 1200 / w); return toCanvas(i, Math.round(w * k), Math.round((i.naturalHeight || 1024) * k)); }
  const m = await createImageBitmap(b).catch(() => { throw new Error('This picture is damaged or in a format that can’t be opened.'); }); return toCanvas(m, m.width, m.height);
}
function toCanvas(pic, w, h2, back) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h2)); const x = c.getContext('2d', { willReadFrequently: true }); if (back) { x.fillStyle = back; x.fillRect(0, 0, c.width, c.height); } x.imageSmoothingQuality = 'high'; x.drawImage(pic, 0, 0, c.width, c.height); return c; }
function bmp(c) {
  const { width: w, height: hh } = c, d = c.getContext('2d').getImageData(0, 0, w, hh).data, row = Math.ceil((w * 3) / 4) * 4, b = new DataView(new ArrayBuffer(54 + row * hh)); b.setUint16(0, 0x424d); b.setUint32(2, b.byteLength, true); b.setUint32(10, 54, true); b.setUint32(14, 40, true); b.setInt32(18, w, true); b.setInt32(22, hh, true); b.setUint16(26, 1, true); b.setUint16(28, 24, true); b.setUint32(34, row * hh, true);
  for (let y = 0; y < hh; y++) for (let x = 0, o = 54 + (hh - 1 - y) * row, i = y * w * 4; x < w; x++, i += 4, o += 3) { const a = d[i + 3] / 255, m = (v) => Math.round(v * a + 255 * (1 - a)); b.setUint8(o, m(d[i + 2])); b.setUint8(o + 1, m(d[i + 1])); b.setUint8(o + 2, m(d[i])); } return new Uint8Array(b.buffer);
}
async function ico(c) {
  const sizes = [16, 32, 48, 256], pics = []; for (const s of sizes) { const k = Math.min(s / c.width, s / c.height), o = document.createElement('canvas'); o.width = o.height = s; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, (s - c.width * k) / 2, (s - c.height * k) / 2, c.width * k, c.height * k); pics.push(new Uint8Array(await (await toBlob(o, 'image/png')).arrayBuffer())); }
  let at = 6 + 16 * sizes.length; const out = new Uint8Array(at + pics.reduce((n, p) => n + p.length, 0)), v = new DataView(out.buffer); v.setUint16(2, 1, true); v.setUint16(4, sizes.length, true);
  pics.forEach((p, i) => { const o = 6 + i * 16; out[o] = out[o + 1] = sizes[i] % 256; v.setUint16(o + 4, 1, true); v.setUint16(o + 6, 32, true); v.setUint32(o + 8, p.length, true); v.setUint32(o + 12, at, true); out.set(p, at); at += p.length; }); return out;
}
// Any canvas to the bytes of a file. o: quality 0 to 100, max = longest side, width and height.
async function encode(c, type, o = {}) {
  const q = (o.quality ?? 90) / 100, k = Math.min(1, o.max ? o.max / Math.max(c.width, c.height) : 1); let w = c.width * k, hh = c.height * k; if (o.width) { w = o.width; hh = o.height || (c.height * w) / c.width; } if (type === 'jpeg') type = 'jpg';
  if (w !== c.width || hh !== c.height || type === 'jpg' || type === 'pdf') c = toCanvas(c, w, hh, type === 'jpg' || type === 'pdf' ? '#fff' : null);
  if (type === 'bmp') return bmp(c); if (type === 'ico') return ico(c);
  if (type === 'pdf') { await lib('pdf-lib.js'); const d = await PDFLib.PDFDocument.create(), i = await d.embedJpg(await (await toBlob(c, 'image/jpeg', q)).arrayBuffer()); d.addPage([c.width * 0.75, c.height * 0.75]).drawImage(i, { x: 0, y: 0, width: c.width * 0.75, height: c.height * 0.75 }); return d.save(); }
  return new Uint8Array(await (await toBlob(c, { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[type] || 'image/png', q)).arrayBuffer());
}
async function convertPicture(src, type, o) { const b = await encode(await loadPic(src), type, o); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); }
// Big libraries are only loaded once something needs them.
const libs = {}, lib = (f) => (libs[f] = libs[f] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = f; s.onload = ok; s.onerror = () => { delete libs[f]; no(new Error('A part of the browser could not be loaded. Try again.')); }; document.head.append(s); }));
// Makes the photos inside a PDF smaller and packs the rest tighter. Text stays text.
async function shrinkPdf(bytes, { quality = 60, max = 1600 } = {}, say = () => {}) {
  await lib('pdf-lib.js'); const { PDFDocument, PDFName, PDFRawStream, PDFNumber } = PDFLib, doc = await PDFDocument.load(bytes, { updateMetadata: false }), N = (k) => PDFName.of(k), all = doc.context.enumerateIndirectObjects(); let done = 0;
  for (const [ref, x] of all) {
    say(++done / all.length); if (!(x instanceof PDFRawStream) || x.dict.lookup(N('Subtype')) !== N('Image') || x.dict.lookup(N('Filter')) !== N('DCTDecode')) continue; const cs = x.dict.lookup(N('ColorSpace')); if (!(cs === N('DeviceRGB') || cs === N('DeviceGray') || (cs?.lookup && cs.lookup(0) === N('ICCBased') && [1, 3].includes(cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.()))) || x.dict.has(N('Decode'))) continue;
    try { const m = await createImageBitmap(new Blob([x.contents], { type: 'image/jpeg' })), k = Math.min(1, max / Math.max(m.width, m.height)), c = toCanvas(m, m.width * k, m.height * k, '#fff'), b = new Uint8Array(await (await toBlob(c, 'image/jpeg', quality / 100)).arrayBuffer()); if (b.length > x.contents.length * 0.92) continue; const d = x.dict.clone(doc.context); d.set(N('Width'), PDFNumber.of(c.width)); d.set(N('Height'), PDFNumber.of(c.height)); d.set(N('ColorSpace'), N('DeviceRGB')); d.set(N('BitsPerComponent'), PDFNumber.of(8)); d.set(N('Length'), PDFNumber.of(b.length)); d.delete(N('DecodeParms')); doc.context.assign(ref, PDFRawStream.of(d, b)); } catch { /* leave this picture as it was */ }
  }
  return doc.save({ useObjectStreams: true });
}
