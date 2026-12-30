'use strict';
// New versions of Browser553 itself. It only asks GitHub which version is newest, and installs nothing until you say yes.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process'), { app, shell } = require('electron'), { file } = require('./store');
const REPO = 'AssafAlmogDev/browser553', API = `https://api.github.com/repos/${REPO}/releases/latest`, PAGE = `https://github.com/${REPO}/releases/latest`, newer = (a, b) => a.localeCompare(b, undefined, { numeric: true }) > 0;
const POWER = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), b64 = (s) => Buffer.from(s, 'utf16le').toString('base64');
// Runs a script that outlives the browser. Windows ignores a script started without any console, and ends one started normally together with
// the browser. So a first one, with a hidden console, starts the second one, and only when that has worked does the browser close.
const after = (ps) => new Promise((ok, no) => execFile(POWER, ['-NoProfile', '-NonInteractive', '-EncodedCommand', b64(`$ErrorActionPreference='Stop'; Start-Process -FilePath '${POWER}' -WindowStyle Hidden -WorkingDirectory $env:SystemRoot -ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand','${b64(ps)}'`)], { windowsHide: true, timeout: 30000 }, (e) => (e ? no(new Error('Windows didn’t let the update start. Install it from GitHub instead.')) : ok())));
module.exports = (ctx, CMD, { broadcast, root }) => {
  let job = null; const st = () => ctx.updates.data, exe = process.execPath, home = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Browser553', 'Browser553.exe'), dir = () => file('update');
  const can = () => app.isPackaged && path.resolve(exe).toLowerCase() === path.resolve(home).toLowerCase(), now = () => app.getVersion();
  const view = () => ({ current: now(), v: st().app?.v || null, newer: !!st().app && newer(st().app.v, now()), notes: st().app?.notes || '', size: st().app?.size || 0, can: ctx.canUpdate ?? can(), job: job && { state: job.state, got: job.got, size: job.size, error: job.error } });
  const tell = () => broadcast('app-update', view()), get = (u, o) => (ctx.updateFetch || ((...a) => ctx.session.fetch(...a)))(u, o);
  async function check(force) {
    if (force || Date.now() - (st().appChecked || 0) > 12 * 3600e3) {
      let r; try { r = await get(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }); } catch { return { ...view(), error: 'Could not check. Are you online?' }; } if (!r.ok) return { ...view(), error: 'GitHub didn’t answer. Try again later.' };
      const d = await r.json(), v = String(d.tag_name || '').replace(/^v/, ''), a = (d.assets || []).find((x) => x.name === 'release.zip'); if (!/^\d+\.\d+\.\d+$/.test(v)) return view();
      const ok = a && a.browser_download_url.startsWith(`https://github.com/${REPO}/releases/download/`) && /^sha256:[0-9a-f]{64}$/.test(a.digest || ''); st().app = { v, notes: String(d.body || '').slice(0, 6000), url: ok ? a.browser_download_url : null, size: ok ? a.size : 0, hash: ok ? a.digest.slice(7) : null }; st().appChecked = Date.now(); ctx.updates.save(); tell();
    } return view();
  }
  async function install() {
    const u = st().app; if (job && ['loading', 'checking', 'unpacking'].includes(job.state)) return; if (!view().newer || !u?.url || !view().can) return shell.openExternal(PAGE);
    job = { state: 'loading', got: 0, size: u.size }; tell(); const to = dir(), zip = path.join(to, 'release.zip');
    try {
      await fs.promises.rm(to, { recursive: true, force: true }); await fs.promises.mkdir(to, { recursive: true }); const s = await fs.promises.statfs(to); if (s.bavail * s.bsize < u.size * 5 + 3e8) throw new Error('There isn’t enough free space on your drive for the update.');
      const r = await get(u.url), sum = crypto.createHash('sha256'), out = fs.createWriteStream(zip); if (!r.ok || !r.body) throw new Error('The download didn’t start.'); let last = 0; for await (const b of r.body) { sum.update(b); job.got += b.length; if (!out.write(b)) await new Promise((k) => out.once('drain', k)); if (Date.now() - last > 250) { last = Date.now(); tell(); } } await new Promise((k, no) => { out.on('error', no); out.end(k); });
      job.state = 'checking'; tell(); if (sum.digest('hex') !== u.hash) throw new Error('The download was damaged, so it was thrown away. Try again.');
      job.state = 'unpacking'; tell(); await new Promise((k, no) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', to], { windowsHide: true }, (e) => (e ? no(new Error('The update couldn’t be unpacked.')) : k()))); await fs.promises.rm(zip, { force: true });
      for (const f of ['Browser553/Browser553.exe', 'install.ps1']) if (!fs.existsSync(path.join(to, f))) throw new Error('The update isn’t complete.'); job.state = 'ready'; tell(); if (ctx.updateRun) return ctx.updateRun(to); await swap(to);
    } catch (e) { job = { state: 'failed', error: e.message, got: 0, size: u.size }; tell(); fs.promises.rm(to, { recursive: true, force: true }).catch(() => {}); }
  }
  // The new version can only take its place once this one has closed. A small script waits for that, then opens the browser again.
  function swap(to) {
    const q = (s) => `'${String(s).replace(/'/g, "''")}'`, ps = `$ErrorActionPreference='SilentlyContinue'; $exe=${q(home)}; for($i=0;$i -lt 240;$i++){ if(-not (Get-Process Browser553 | Where-Object { $_.Path -eq $exe })){break}; Start-Sleep -Milliseconds 500 }; & ${q(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'))} -NoProfile -ExecutionPolicy Bypass -File ${q(path.join(to, 'install.ps1'))} -From ${q(path.join(to, 'Browser553'))}${root ? ' -Project ' + q(root) : ''}; Start-Process $exe`;
return after(ps).then(() => { setTimeout(() => app.quit(), 600); });
  }
  const offer = (w) => { w = w || ctx.normalWindow(); if (w && view().newer) w.pop('update', view()); };
  async function look() { if (!ctx.settings.data.updateTell || ctx.quitting) return; const v = await check(); const w = ctx.normalWindow(); if (!v.error && v.newer && st().appSkip !== v.v && w && !w.isPrivate && !w.overlayKind && !w.fullscreenTab) offer(w); }
  if (!ctx.testDir) { setTimeout(() => look().catch(() => {}), 20000); setInterval(() => look().catch(() => {}), 3 * 3600e3).unref?.(); if (fs.existsSync(dir())) setTimeout(() => fs.promises.rm(dir(), { recursive: true, force: true }).catch(() => {}), 15000); }
  ctx.updateLook = look;
  Object.assign(CMD, { appUpdate: () => view(), appUpdateCheck: async (w) => { const v = await check(true); if (!v.error && v.newer) offer(w); return v; }, appUpdateYes: () => install(), appUpdateNo: (w) => { st().appSkip = st().app?.v; ctx.updates.save(); w.hideOverlay(); }, appUpdatePage: (w) => { w.hideOverlay(); w.addTab({ url: PAGE }); } });
};
module.exports.after = after;
