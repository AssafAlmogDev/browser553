'use strict';
// New versions of Browser553 itself. It only asks GitHub which version is newest, and you choose in the settings what happens then.
// original-fs: the normal one takes the new version's app.asar for a folder and can't delete it, and then every later update fails.
const fs = require('original-fs'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process'), { app, shell } = require('electron'), { file } = require('./store');
const REPO = 'AssafAlmogDev/browser553', API = `https://api.github.com/repos/${REPO}/releases/latest`, INFO = `https://github.com/${REPO}/releases/latest/download/latest.json`, PAGE = `https://github.com/${REPO}/releases/latest`, newer = (a, b) => a.localeCompare(b, undefined, { numeric: true }) > 0;
const POWER = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), b64 = (s) => Buffer.from(s, 'utf16le').toString('base64');
// Runs a script that outlives the browser. Windows ignores a script started without any console, and ends one started normally together with
// the browser. So a first one, with a hidden console, starts the second one, and only when that has worked does the browser close.
const after = (ps) => new Promise((ok, no) => execFile(POWER, ['-NoProfile', '-NonInteractive', '-EncodedCommand', b64(`$ErrorActionPreference='Stop'; Start-Process -FilePath '${POWER}' -WindowStyle Hidden -WorkingDirectory $env:SystemRoot -ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand','${b64(ps)}'`)], { windowsHide: true, timeout: 30000 }, (e) => (e ? no(new Error('Windows didn’t let the update start. Install it from GitHub instead.')) : ok())));
module.exports = (ctx, CMD, { broadcast, root, saveSettings }) => {
  let job = null, stop = null, waiting = false, later = null; const st = () => ctx.updates.data, S = () => ctx.settings.data, exe = process.execPath, home = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Browser553', 'Browser553.exe'), dir = () => file('update'), go = () => path.join(dir(), 'go');
  const can = () => app.isPackaged && path.resolve(exe).toLowerCase() === path.resolve(home).toLowerCase(), now = () => ctx.updateNow || app.getVersion(), busy = () => !!job && ['loading', 'checking', 'unpacking'].includes(job.state);
  // Ignore: quiet for a day. Never: quiet about this version for good. Only a newer version, or your own click on Check, brings it back.
  const quiet = () => { const v = st().app?.v; return !!v && (st().appSkip === v || (st().appPause?.v === v && st().appPause.until > Date.now())); };
  const view = () => ({ current: now(), v: st().app?.v || null, newer: !!st().app && newer(st().app.v, now()), notes: st().app?.notes || '', size: st().app?.size || 0, can: ctx.canUpdate ?? can(), ignored: quiet(), never: !!st().app && st().appSkip === st().app.v, mode: S().updateMode, checked: st().appChecked || 0, job: job && { state: job.state, got: job.got, size: job.size, speed: job.speed || 0, error: job.error, atClose: job.atClose } });
  const tell = () => broadcast('app-update', view()), get = (u, o) => (ctx.updateFetch || ((...a) => ctx.session.fetch(...a)))(u, o);
  const ZIP = (v) => `https://github.com/${REPO}/releases/download/v${v}/release.zip`, isV = (v) => /^\d+\.\d+\.\d+$/.test(v);
  // A small file next to each release says what is new. GitHub's own API is only the second choice: it allows 60 questions an hour for a whole internet connection.
  async function newest() {
    try { const r = await get(INFO, { cache: 'no-store' }); if (r.ok) { const d = await r.json(); if (isV(d.v) && /^[0-9a-f]{64}$/.test(d.hash) && d.size > 0) return { v: d.v, notes: String(d.notes || '').slice(0, 6000), url: ZIP(d.v), size: +d.size, hash: d.hash }; } } catch {}
    let r; try { r = await get(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }); } catch { return { error: 'Could not check. Are you online?' }; }
    if (r.status === 403 || r.status === 429) { const m = Math.ceil((+r.headers.get('x-ratelimit-reset') * 1000 - Date.now()) / 60000); return { error: `GitHub is busy with your internet connection. Try again in ${m > 1 && m <= 60 ? m + ' minutes' : 'a few minutes'}, or open GitHub.` }; } if (!r.ok) return { error: 'GitHub didn’t answer. Try again later, or open GitHub.' };
    const d = await r.json(), v = String(d.tag_name || '').replace(/^v/, ''), a = (d.assets || []).find((x) => /^(release|Browser553-[\d.]+)\.zip$/.test(x.name)); if (!isV(v)) return {}; const ok = a && a.browser_download_url.startsWith(`https://github.com/${REPO}/releases/download/`) && /^sha256:[0-9a-f]{64}$/.test(a.digest || '');
    return { v, notes: String(d.body || '').slice(0, 6000), url: ok ? a.browser_download_url : null, size: ok ? a.size : 0, hash: ok ? a.digest.slice(7) : null };
  }
  async function check(force) {
    if (force || Date.now() - (st().appChecked || 0) > S().updateEvery * 3600e3 - 60000) {
      const n = await newest(); if (n.error) return { ...view(), error: n.error }; if (!n.v || busy()) return view(); /* what is being downloaded keeps its own name */ if (job && st().app?.v !== n.v && !busy()) await drop(); st().app = n; st().appChecked = Date.now(); ctx.updates.save(); tell();
    } return view();
  }
  // Before something is offered or downloaded by your own click: is it still the newest? Waits a few seconds at most; a later answer changes the open box.
  const fresh = async (ms = 3000) => { if (busy() || Date.now() - (st().appChecked || 0) < 60000) return; await Promise.race([check(true).catch(() => {}), new Promise((r) => setTimeout(r, ms))]); };
  const drop = async () => { job = null; waiting = false; st().ready = null; ctx.updates.save(); await fs.promises.rm(dir(), { recursive: true, force: true }).catch(() => {}); };
  async function load() {
    const u = st().app; if (busy()) return; if (job?.state === 'ready') return tell(); if (!view().newer || !u?.url || !view().can) { shell.openExternal(PAGE); return; }
    stop = new AbortController(); const sig = stop.signal; job = { state: 'loading', got: 0, size: u.size }; tell(); const to = dir(), zip = path.join(to, 'new.zip');
    try {
      await fs.promises.rm(to, { recursive: true, force: true }); await fs.promises.mkdir(to, { recursive: true }); const s = await fs.promises.statfs(to); if (s.bavail * s.bsize < u.size * 5 + 3e8) throw new Error('There isn’t enough free space on your drive for the update.');
      const r = await get(u.url, { signal: sig }), sum = crypto.createHash('sha256'), out = fs.createWriteStream(zip); if (!r.ok || !r.body) throw new Error('The download didn’t start.'); let last = Date.now(), was = 0;
      try { for await (const b of r.body) { if (sig.aborted) throw new Error('stopped'); sum.update(b); job.got += b.length; if (!out.write(b)) await new Promise((k) => out.once('drain', k)); const t = Date.now(); if (t - last > 300) { const sp = ((job.got - was) / (t - last)) * 1000; job.speed = job.speed ? job.speed * 0.7 + sp * 0.3 : sp; was = job.got; last = t; tell(); } } } finally { await new Promise((k) => { out.once('error', k); out.end(k); }); }
      job.state = 'checking'; tell(); if (sum.digest('hex') !== u.hash) throw new Error('The download was damaged, so it was thrown away. Try again.');
      job.state = 'unpacking'; tell(); await new Promise((k, no) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', to], { windowsHide: true }, (e) => (e ? no(new Error('The update couldn’t be unpacked.')) : k()))); await fs.promises.rm(zip, { force: true });
      if (sig.aborted) throw new Error('stopped'); if (!whole()) throw new Error('The update isn’t complete.'); job.state = 'ready'; st().ready = u.v; ctx.updates.save(); if (S().updateInstall === 'close') await atClose('quiet'); tell(); return true;
    } catch (e) { const end = sig.aborted; await drop(); if (!end) job = { state: 'failed', error: e.message, got: 0, size: u.size }; tell(); return false; }
  }
  const whole = () => ['Browser553/Browser553.exe', 'install.ps1'].every((f) => fs.existsSync(path.join(dir(), f)));
  // If the browser is opened and closed again meanwhile, two of these can wait at once: they take turns, and the second finds nothing left to do.
  // The new version can only take its place once this one has closed. A small script waits for that. The file "go" tells it what to do then:
  // open: install and open the browser again. quiet: only install. No file: nothing.
  async function atClose(how) {
    await fs.promises.writeFile(go(), how); if (job) job.atClose = true; if (waiting) return; const to = dir();
    const q = (s) => `'${String(s).replace(/'/g, "''")}'`, ps = `$ErrorActionPreference='SilentlyContinue'; $exe=${q(home)}; $go=${q(go())}; Wait-Process -Id ${process.pid}; $m=New-Object Threading.Mutex($false,'Browser553Swap'); try{ if(-not $m.WaitOne(300000)){exit} }catch{}; for($i=0;$i -lt 240;$i++){ if(-not (Get-Process Browser553 | Where-Object { $_.Path -eq $exe })){break}; Start-Sleep -Milliseconds 500 }; if(Get-Process Browser553 | Where-Object { $_.Path -eq $exe }){exit}; if(-not (Test-Path $go)){exit}; $how=[IO.File]::ReadAllText($go); Remove-Item $go; & ${q(POWER)} -NoProfile -ExecutionPolicy Bypass -File ${q(path.join(to, 'install.ps1'))} -From ${q(path.join(to, 'Browser553'))}${root ? ' -Project ' + q(root) : ''}; if($how -eq 'open'){Start-Process $exe}`;
    waiting = true; if (ctx.updateRun) return ctx.updateRun(to, how); try { await after(ps); } catch (e) { waiting = false; if (job) job.atClose = false; await fs.promises.rm(go(), { force: true }); throw e; }
  }
  const offer = (w, more = {}) => { w = w || ctx.normalWindow(); if (w) w.pop('update', { ...view(), ...more }); };
  const free = (w) => w && !w.isPrivate && !w.overlayKind && !w.fullscreenTab;
  // Shows something when you aren't in the middle of a film or a menu. Otherwise a little later.
  const softly = (more) => { clearInterval(later); const go2 = () => { const w = ctx.normalWindow(); if (!free(w)) return false; clearInterval(later); later = null; offer(w, { ...more, secs: S().updateSecs }); return true; }; if (!go2() && !ctx.testDir) later = setInterval(go2, 20000); };
  async function look() {
    const m = S().updateMode; if (m === 'off' || ctx.quitting) return; const v = await check(); if (v.error || !v.newer || v.ignored || st().shown === v.v + m) return;
    if (m === 'auto' && v.can && st().app.url) { if (busy()) return; if (job?.state !== 'ready' && !(await load())) return; st().shown = v.v + m; if (S().updateInstall === 'ask') softly({}); return; }
    st().shown = v.v + m; softly({});
  }
  // After an update: what is new, once.
  const hello = () => { const was = st().seen; st().seen = now(); ctx.updates.save(); if (was && newer(now(), was) && S().updateHello) softly({ hello: true, notes: st().app?.v === now() ? st().app.notes : '' }); };
  st().shown = null; if (st().ready && st().ready === st().app?.v && newer(st().ready, now()) && whole()) { job = { state: 'ready', got: st().app.size, size: st().app.size }; if (S().updateInstall === 'close') atClose('quiet').catch((e) => ctx.logError(e)); } else if (fs.existsSync(dir())) setTimeout(() => { if (!job) drop(); }, 15000);
  if (!ctx.testDir) { setTimeout(() => { hello(); look().catch(() => {}); }, 6000); setInterval(() => look().catch(() => {}), 15 * 60e3).unref?.(); }
  ctx.updateLook = look; ctx.updateHello = hello;
  Object.assign(CMD, {
    appUpdate: () => view(), appUpdateShow: async (w) => { await fresh(); offer(w); }, appUpdateCheck: async (w) => { const v = await check(true); offer(w, v.error ? { error: v.error } : {}); return v; },
    appUpdateYes: async () => { if (job?.state !== 'ready') await fresh(5000); return load(); }, appUpdateStop: async () => { if (busy()) { stop?.abort(); return; } await drop(); tell(); },
    appUpdateNow: async () => { if (job?.state !== 'ready') return; try { await atClose('open'); } catch (e) { job = { state: 'failed', error: e.message, got: 0, size: 0 }; return tell(); } if (!ctx.updateRun) app.quit(); },
    appUpdateLater: async (w) => { if (job?.state === 'ready') await atClose('quiet'); w.hideOverlay(); },
    appUpdateNo: async (w, never) => { const v = st().app?.v; w.hideOverlay(); if (never) st().appSkip = v; else st().appPause = { v, until: Date.now() + 864e5 }; st().shown = null; if (busy()) stop?.abort(); else await drop(); /* also when it was going to install by itself */ ctx.updates.save(); tell(); }, appUpdatePage: (w) => { w.hideOverlay(); w.addTab({ url: PAGE }); }, appUpdateSettings: (w) => { w.hideOverlay(); w.open('settings/#updates'); }, appUpdateForget: () => { st().appSkip = null; st().appPause = null; st().shown = null; ctx.updates.save(); tell(); return view(); },
  });
};
module.exports.after = after;
// Opened by hand while an update is about to take this version's place: step aside, the new one opens by itself in a moment.
module.exports.swapping = (data) => { try { const f = path.join(data, 'update', 'go'); return fs.readFileSync(f, 'utf8') === 'open' && Date.now() - fs.statSync(f).mtimeMs < 45000; } catch { return false; } };
