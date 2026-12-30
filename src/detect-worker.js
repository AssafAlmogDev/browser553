'use strict';
// Runs the AI detector outside the browser itself, so a slow or broken model can never freeze or crash it.
const ort = require('onnxruntime-node'), open = new Map();
const load = (file) => { if (!open.has(file)) open.set(file, ort.InferenceSession.create(file, { executionProviders: ['cpu'], intraOpNumThreads: 2, interOpNumThreads: 1 })); return open.get(file); };
process.parentPort.on('message', async ({ data: m }) => {
  try {
    const s = await load(m.file), feeds = {}; for (const [k, v] of Object.entries(m.inputs)) if (s.inputNames.includes(k)) feeds[k] = new ort.Tensor(v.type, v.type === 'int64' ? BigInt64Array.from(v.data, BigInt) : Float32Array.from(v.data), v.dims);
    const out = await s.run(feeds); process.parentPort.postMessage({ id: m.id, out: Array.from(out[s.outputNames[0]].data, Number) });
  } catch (e) { open.delete(m.file); process.parentPort.postMessage({ id: m.id, error: String(e.message || e).slice(0, 300) }); }
});
