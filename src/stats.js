'use strict';
// What this PC is doing right now. Only runs while the page is open.
const os = require('os'), fs = require('fs'), { execFile } = require('child_process');
const run = (f, a, ms = 5000) => new Promise((r) => execFile(f, a, { windowsHide: true, timeout: ms, maxBuffer: 5e6 }, (e, o) => r(e ? '' : String(o))));
const sys = (process.env.SystemRoot || 'C:\\Windows') + '\\System32\\';
let last = null, net = null, procs = null, procAt = 0, gpu, once;
const cpuTimes = () => os.cpus().map((c) => { const t = c.times, all = t.user + t.nice + t.sys + t.idle + t.irq; return [all - t.idle, all]; });
async function disks() { const out = []; await Promise.all('CDEFGHIJ'.split('').map(async (l) => { try { const s = await fs.promises.statfs(l + ':\\'); if (s.blocks) out.push({ name: l + ':', total: s.blocks * s.bsize, free: s.bavail * s.bsize }); } catch {} })); return out.sort((a, b) => a.name.localeCompare(b.name)); }
async function netNow() {
  // The first line of numbers in "netstat -e" is bytes received and sent, in every language.
  const m = /(\d{3,})\s+(\d{3,})/.exec(await run(sys + 'netstat.exe', ['-e'])); if (!m) return null;
  const now = Date.now(), v = { at: now, down: +m[1], up: +m[2] }, p = net; net = v; if (!p || now - p.at > 20000) return { down: 0, up: 0 };
  const s = (now - p.at) / 1000, d = (a, b) => (((a - b) % 2 ** 32) + 2 ** 32) % 2 ** 32 / s; return { down: d(v.down, p.down), up: d(v.up, p.up) };
}
async function top() {
  if (procs && Date.now() - procAt < 4500) return procs; procAt = Date.now();
  const by = new Map(); for (const l of (await run(sys + 'tasklist.exe', ['/fo', 'csv', '/nh'])).split(/\r?\n/)) { const c = l.slice(1, -1).split('","'); if (c.length < 5) continue; const mb = +c[4].replace(/\D/g, '') / 1024, o = by.get(c[0]) || { name: c[0].replace(/\.exe$/i, ''), mb: 0, n: 0 }; o.mb += mb; o.n++; by.set(c[0], o); }
  return (procs = [...by.values()].sort((a, b) => b.mb - a.mb).slice(0, 12));
}
async function gpuNow() {
  if (gpu === false) return null;
  const o = await run('nvidia-smi.exe', ['--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits']); if (!o) { gpu = false; return null; }
  const [name, use, used, total, temp] = o.split('\n')[0].split(',').map((x) => x.trim()); return { name, use: +use, used: +used * 1048576, total: +total * 1048576, temp: +temp };
}
async function read(app) {
  const now = cpuTimes(), was = last; last = now; const per = now.map(([b, a], i) => { const [b0, a0] = (was && was[i]) || [0, 0]; return a > a0 ? Math.round(((b - b0) / (a - a0)) * 100) : 0; });
  if (!once) once = { cpu: os.cpus()[0]?.model.trim() || '', cores: os.cpus().length, os: `${os.version()} (${os.release()})`, name: os.hostname() };
  const [d, n, t, g] = await Promise.all([disks(), netNow(), top(), gpuNow()]);
  return { ...once, per, use: Math.round(per.reduce((a, b) => a + b, 0) / per.length), mem: { total: os.totalmem(), free: os.freemem() }, up: os.uptime(), disks: d, net: n, top: t, gpu: g, mine: app.getAppMetrics().reduce((s, m) => s + (m.memory.privateBytes || m.memory.workingSetSize), 0) * 1024 };
}
module.exports = { read };
