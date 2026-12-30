'use strict';
// The AI detector: guesses whether a picture or a text was made by AI. Everything happens on this PC; the picture or text is never sent anywhere.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { app, utilityProcess } = require('electron');
const HF = 'https://huggingface.co/', IMG = 'SoldadoXara/ai-image-detector-deploy-ONNX/resolve/0df8696b5db0ab5bd72baeab571fec55d65128e7/onnx/model_uint8.onnx', TXT = 'Coldstack/coldvoice-check-browser-v2/resolve/2f379c616e7540e13db385c77c0d13e1afdc8c4e/';
const PARTS = {
  image: [{ name: 'image.onnx', url: HF + IMG, size: 198899721, hash: 'd82dad26ccecdd63d425188ccbbd5be4767b719ab801d549b9683e0123290937' }],
  text: [{ name: 'text.onnx', url: HF + TXT + 'onnx/model_quantized.onnx', size: 34303025, hash: '5064ce88341a728d96170d1b9c76172088acbdae39b87e9da281a3225fac53f4' }, { name: 'text.json', url: HF + TXT + 'tokenizer.json', size: 711649, hash: '91f1def9b9391fdabe028cd3f3fcc4efd34e5d1f08c3bf2de513ebb5911a1854' }],
};
const LEAST = 40, words = (t) => (t.match(/[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu) || []).length;
// Common little words show whether a text is English, the only language the text model learned.
const EN = new Set('the of and to a in is that it for was on are as with be this have from or by not but you we they his her at an i my so if were which will would there their what about can had has'.split(' '));
const english = (t) => { const l = t.toLowerCase().match(/[\p{L}]+/gu) || []; return l.length > 0 && l.filter((w) => EN.has(w)).length / l.length > 0.18; };
// Some AI programs write into the file that they made it. That is far surer than any guess.
function marks(b) {
  const t = b.subarray(0, 3e6).toString('latin1') + (b.length > 3e6 ? b.subarray(-1e6).toString('latin1') : ''); if (/(?<!composite(?:With|Synthetic)?)trainedAlgorithmicMedia/.test(t)) return 'Its file says it was made with AI';
  if (/(tEXt|iTXt)parameters\0[\s\S]{0,8000}Steps: \d+/.test(t)) return 'Its file has the settings of Stable Diffusion'; if (/(tEXt|iTXt)(prompt|workflow)\0[\s\S]{0,4000}"class_type"/.test(t)) return 'Its file has the settings of ComfyUI'; if (/(tEXt|iTXt)Description\0[^\0]{0,4000}Job ID: [\da-f-]{30,}/.test(t)) return 'Its file names a Midjourney job'; return null;
}
// The way BERT models cut words into pieces.
function pieces(vocab, text) {
  const out = [], clean = text.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/[\p{Cc}\p{Cf}\ufffd]/gu, (c) => (/\s/.test(c) ? ' ' : ''));
  for (const w of clean.match(/[\u3400-\u9fff\uf900-\ufaff]|[!-/:-@[-`{-~]|\p{P}|[^\s!-/:-@[-`{-~\p{P}\u3400-\u9fff\uf900-\ufaff]+/gu) || []) {
    const c = [...w]; if (c.length > 100) { out.push(100); continue; } const mine = []; let a = 0;
    while (a < c.length) { let z = c.length, id; for (; z > a; z--) { id = vocab[(a ? '##' : '') + c.slice(a, z).join('')]; if (id !== undefined) break; } if (z === a) { mine.length = 0; mine.push(100); break; } mine.push(id); a = z; } out.push(...mine);
  } return out;
}
module.exports = (ctx, CMD, { broadcast }) => {
  let proc = null, n = 0, seq = 0, rest = null, vocab = null; const wait = new Map(), loading = {}, dir = () => path.join(app.getPath('userData'), 'ai', 'detect'), at = (name) => path.join(dir(), name), have = (kind) => PARTS[kind].every((f) => { try { return fs.statSync(at(f.name)).size === f.size; } catch { return false; } });
  const stop = () => { proc?.kill(); proc = null; };
  function run(file, inputs) {
    clearTimeout(rest); if (!proc) { let err = ''; const p = (proc = utilityProcess.fork(path.join(__dirname, 'detect-worker.js'), [], { serviceName: 'AI detector', stdio: 'pipe' })); p.stderr.on('data', (d) => { err = (err + d).slice(-2000); }); p.on('message', (m) => { const f = wait.get(m.id); wait.delete(m.id); f?.(m); if (!wait.size) { clearTimeout(rest); rest = setTimeout(stop, 60000); rest.unref?.(); } }); p.on('exit', () => { if (proc === p) proc = null; for (const [id, f] of wait) if (f.p === p) { wait.delete(id); f({ error: err || 'stopped' }); } }); }
    const id = ++n; return new Promise((ok, no) => { const f = (m) => (m.error ? no((ctx.logError(new Error('AI detector: ' + m.error)), new Error(/specified module could not be found|onnxruntime_binding/i.test(m.error) ? 'The detector needs the free “Visual C++ Redistributable” from Microsoft. Install it, then try again.' : 'The detector could not read this one.'))) : ok(m.out)); f.p = proc; wait.set(id, f); proc.postMessage({ id, file, inputs }); });
  }
  async function get(kind) {
    if (have(kind)) return; if (loading[kind]) return loading[kind];
    return (loading[kind] = (async () => {
      const list = PARTS[kind].filter((f) => { try { return fs.statSync(at(f.name)).size !== f.size; } catch { return true; } }), size = list.reduce((s, f) => s + f.size, 0); let got = 0, last = 0; await fs.promises.mkdir(dir(), { recursive: true }); const s = await fs.promises.statfs(dir()); if (s.bavail * s.bsize < size + 2e8) throw new Error('There isn’t enough free space on your drive.');
      for (const f of list) { const tmp = at(f.name + '.tmp'), out = await fs.promises.open(tmp, 'w'), sum = crypto.createHash('sha256'); try { const r = await (ctx.detectFetch || ((u) => ctx.session.fetch(u)))(f.url).catch(() => null); if (!r?.ok || !r.body) throw new Error('The download didn’t start. Are you online?'); for await (const b of r.body) { sum.update(b); await out.write(b); got += b.length; if (Date.now() - last > 200) { last = Date.now(); broadcast('detect', { kind, got, size }); } } await out.close(); if (sum.digest('hex') !== f.hash) throw new Error('The download was damaged. Try again.'); await fs.promises.rename(tmp, at(f.name)); } catch (e) { await out.close().catch(() => {}); await fs.promises.rm(tmp, { force: true }); throw e; } }
    })().finally(() => { delete loading[kind]; }));
  }
  const share = (l) => { const e = l.map((x) => Math.exp(x - Math.max(...l))); return e[0] / (e[0] + e[1]); }, sig = (x) => 1 / (1 + Math.exp(-x));
  async function image(px) { if (!Array.isArray(px) && !ArrayBuffer.isView(px) || px.length !== 3 * 256 * 256) throw new Error('This picture can’t be checked.'); return share(await run(at('image.onnx'), { pixel_values: { type: 'float32', data: px, dims: [1, 3, 256, 256] } })); }
  async function text(t) {
    vocab ||= JSON.parse(await fs.promises.readFile(at('text.json'), 'utf8')).model.vocab; const ids = pieces(vocab, t), parts = []; for (let i = 0; i < ids.length && parts.length < 8; i += 510) parts.push(ids.slice(i, i + 510)); if (parts.length > 1 && parts.at(-1).length < 60) parts.pop();
    let sum = 0, all = 0; for (const p of parts) { const d = [101, ...p, 102], dims = [1, d.length], [l] = await run(at('text.onnx'), { input_ids: { type: 'int64', data: d, dims }, attention_mask: { type: 'int64', data: d.map(() => 1), dims }, token_type_ids: { type: 'int64', data: d.map(() => 0), dims } }); sum += (l / 4.721402) * p.length; all += p.length; } return sig(sum / all);
  }
  ctx.detectImage = async (t, u) => { const w = t.win, d = (w.detect = { kind: 'image', n: ++seq }); w.pop('detect', { kind: 'image', n: d.n }); try { const id = await ctx.grab(t, u), p = ctx.files.path(id); d.bytes = await fs.promises.readFile(p); ctx.files.map.delete(id); await fs.promises.rm(p, { force: true }); } catch (e) { d.error = e.message; } d.ready = true; d.go?.(); };
  ctx.detectText = (t, s) => { t.win.detect = { kind: 'text', n: ++seq, text: s.slice(0, 60000), ready: true }; t.win.pop('detect', { kind: 'text', n: seq }); };
  Object.assign(CMD, {
    // What there is to check, once it has arrived.
    detectInfo: async (w, n) => { const d = w.detect; if (!d || d.n !== n) return null; if (!d.ready) await new Promise((k) => { d.go = k; }); if (d.error) throw new Error(d.error); const size = PARTS[d.kind].reduce((s, f) => s + f.size, 0); if (d.kind === 'text') { const c = words(d.text); return { kind: 'text', words: c, short: c < LEAST, least: LEAST, english: english(d.text), have: have('text'), size }; } return { kind: 'image', bytes: d.bytes, mark: marks(d.bytes), have: have('image'), size }; },
    detectGet: (_w, kind) => { if (!PARTS[kind]) throw new Error('Unknown'); return get(kind); },
    detectRun: async (w, n, px) => { const d = w.detect; if (!d || d.n !== n) throw new Error('Nothing to check.'); const p = d.kind === 'text' ? await text(d.text) : await image(px); return { p, say: d.kind === 'text' ? (p >= 0.9625 ? 'ai' : p < 0.25 ? 'human' : 'unsure') : p >= 0.9 ? 'ai' : p < 0.2 ? 'human' : 'unsure' }; },
  });
};
Object.assign(module.exports, { marks, pieces, english, words });
