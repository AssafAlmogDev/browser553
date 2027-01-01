'use strict';
// "Bring your data": opens your other browser with a small helper that hands over its sign-ins by itself, and picks up exported passwords.
// Nothing is unlocked or guessed: the other browser gives its own data, on this PC, after you chose it.
const fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process'), { app } = require('electron');
const e = (k) => process.env[k] || '', at = (rel, ...bases) => bases.filter((b) => e(b)).map((b) => path.join(e(b), rel));
const EXE = {
  brave: at('BraveSoftware/Brave-Browser/Application/brave.exe', 'ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'), chrome: at('Google/Chrome/Application/chrome.exe', 'ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'), edge: at('Microsoft/Edge/Application/msedge.exe', 'ProgramFiles(x86)', 'ProgramFiles'),
  vivaldi: at('Vivaldi/Application/vivaldi.exe', 'LOCALAPPDATA', 'ProgramFiles'), opera: at('Programs/Opera/opera.exe', 'LOCALAPPDATA'), operagx: at('Programs/Opera GX/opera.exe', 'LOCALAPPDATA'), chromium: at('Chromium/Application/chrome.exe', 'LOCALAPPDATA', 'ProgramFiles'), yandex: at('Yandex/YandexBrowser/Application/browser.exe', 'LOCALAPPDATA'),
};
const exe = (key) => (EXE[key] || []).find((p) => fs.existsSync(p)) || null;
// Chrome no longer lets a program add a helper, so there you add it yourself.
const HANDS = new Set(['chrome']);
// Another program may not open a browser's own settings pages, so the window that opens there says what to press instead of being empty.
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const guide = (browser, page, then) => { const f = path.join(app.getPath('userData'), 'next-step.html'); fs.writeFileSync(f, `<!doctype html><html lang="en"><meta charset="utf-8"><title>One more step for Browser553</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f0fa;color:#2b2138;font:18px/1.5 Segoe UI,Arial,sans-serif}main{width:min(640px,100% - 48px);padding:24px 0}h1{font-size:34px;line-height:1.2;margin:0 0 18px}kbd{display:inline-block;padding:3px 13px;border-radius:9px;background:#fff;border:2px solid #7d55b3;font:700 20px Segoe UI,Arial}.k{font-size:22px;margin:0 0 14px}code{background:#fff;padding:2px 8px;border-radius:6px;user-select:all;overflow-wrap:anywhere}li{margin:8px 0}</style><main><h1>${esc(browser)} is ready. Do this here:</h1><p class="k"><kbd>Ctrl</kbd> + <kbd>L</kbd> &nbsp;then&nbsp; <kbd>Ctrl</kbd> + <kbd>V</kbd> &nbsp;then&nbsp; <kbd>Enter</kbd></p><p>That opens <code>${esc(page)}</code>, which Browser553 already copied for you. ${esc(browser)} doesn’t let other programs open it.</p><p><b>On the page that opens:</b></p><ol>${then.map((t) => `<li>${t}</li>`).join('')}</ol><p>Browser553 shows these steps too, and goes on by itself.</p></main></html>`); return f; };
const HELPER = (dir) => ['Turn on <b>Developer mode</b> at the top right.', `Press <b>Load unpacked</b>, paste this folder into the address bar of the window that opens and press <b>Select Folder</b>: <code>${esc(dir)}</code>`], EXPORT = (s) => [s.fox ? 'Open the menu at the top right and press <b>Export passwords</b>.' : `Next to Export passwords, press <b>${s.key === 'edge' ? 'Export' : 'Download file'}</b>.`, 'Save it in Downloads.'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = (ctx, CMD, { importer, broadcast }) => {
  // The other browser is started without any window, so none of its tabs load. It is stopped again afterwards,
  // but only the one started here, and only if you didn't open a window in it meanwhile.
  let ours = null; const windows = (pid) => new Promise((r) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${+pid} -ErrorAction Stop).MainWindowHandle`], { windowsHide: true, timeout: 15000 }, (er, o) => r(er ? -1 : +String(o).trim())));
  const done = async (ms = 0) => { const c = ours; ours = null; if (!c) return; await wait(ms); if (c.exitCode === null && (await windows(c.pid)) === 0) c.kill(); };
  let run = 0, watch = null; const say = (o) => broadcast('bring', o);
  // A Chromium browser keeps this file open for as long as any part of it runs.
  const running = (root) => { const f = path.join(root, 'lockfile'); if (!fs.existsSync(f)) return false; try { fs.closeSync(fs.openSync(f, 'r+')); return false; } catch { return true; } };
  const start = (key, args) => { const p = exe(key); if (!p) throw new Error('That browser’s program wasn’t found.'); const a = [...(process.env.BROWSER553_FAKE_HOME ? [`--user-data-dir=${importer.rootOf(key)}`, '--no-first-run'] : []), ...args]; const c = spawn(p, a, { detached: true, stdio: 'ignore' }); c.on('error', (x) => ctx.logError(x)); c.unref(); return c; };
  Object.assign(CMD, {
    bringInfo: (_w, id) => { const s = importer.source(id); return { auto: !s.fox && !HANDS.has(s.key) && !!exe(s.key), running: !s.fox && running(s.root), found: !!exe(s.key) }; },
    // Steps reported to the page: close, opening, waiting, slow. The sign-ins themselves arrive as a 'bridge' event.
    bringAuto: async (w, id, page) => {
      const s = importer.source(id), me = ++run; if (s.fox) throw new Error('Not needed for this browser.'); const dir = await CMD.bridgeStart(w, page && s.pwPage), mine = () => me === run;
      while (mine() && running(s.root)) { say({ step: 'close' }); await wait(800); } if (!mine()) return;
      say({ step: 'opening' }); await wait(600); if (!mine()) return; ours = ctx.bringChild = start(s.key, [`--profile-directory=${s.name || 'Default'}`, `--load-extension=${dir}`, ...(page ? [] : ['--no-startup-window'])]); if (page) ours = null; say({ step: 'waiting' });
      wait(45000).then(async () => { if (!mine()) return; await done(); if (mine()) say({ step: 'slow' }); });
    },
    // Only asks its windows to close, like pressing the X. It is never forced.
    bringClose: (_w, id) => { const s = importer.source(id), p = exe(s.key); if (p) return new Promise((r) => execFile('taskkill', ['/IM', path.basename(p)], { windowsHide: true }, () => r())); },
    bringByHand: async (w, id) => { run++; const s = importer.source(id), dir = await CMD.bridgeStart(w); CMD.copy(w, s.extPage); const g = guide(s.label, s.extPage, HELPER(dir)); if (exe(s.key) && !ctx.testDir) start(s.key, [`--profile-directory=${s.name || 'Default'}`, '--new-window', g]); return { dir, page: s.extPage, guide: g }; },
    // Your tabs in the other browser, back as they were.
    bringOpen: (_w, id) => { const s = importer.source(id); start(s.key, [`--profile-directory=${s.name || 'Default'}`, '--restore-last-session']); },
    bringStop: () => { run++; done(); clearInterval(watch); watch = null; return CMD.bridgeStop(); },
    bringDone: () => { run++; done(3000); },
    // Opens the export page, then takes in the file as soon as it lands in a downloads folder.
    passwordsWatch: async (w, id, from) => {
      const s = id ? importer.source(id) : null, dirs = new Set([app.getPath('downloads'), process.env.BROWSER553_DOWNLOADS].filter(Boolean)); if (s && !s.fox) try { const d = JSON.parse(fs.readFileSync(path.join(s.dir, 'Preferences'), 'utf8')).download?.default_directory; if (d) dirs.add(d); } catch {}
      if (process.env.BROWSER553_FAKE_HOME) dirs.delete(app.getPath('downloads'));
      clearInterval(watch); const t0 = Date.now(), tried = new Map(); let busy = false;
      watch = setInterval(async () => { if (busy) return; if (Date.now() - t0 > 20 * 60e3) return clearInterval(watch); busy = true; try { for (const d of dirs) for (const f of await fs.promises.readdir(d).catch(() => [])) { if (!/\.csv$/i.test(f)) continue; const p = path.join(d, f), st = await fs.promises.stat(p).catch(() => null); if (!st || st.birthtimeMs < t0 - 2000 && st.mtimeMs < t0 - 2000 || !st.size || st.size > 30e6 || tried.get(p) === st.size) continue; tried.set(p, st.size); let n; try { n = importer.importPasswords(await fs.promises.readFile(p, 'utf8'), ctx.vault); } catch { continue; } ctx.csv = p; clearInterval(watch); for (const v of ctx.windows) v.changed(); say({ step: 'passwords', n, file: f }); return; } } finally { busy = false; } }, 1000);
      if (ctx.testDir) return; if (from === 'google') { const u = 'https://passwords.google.com/options'; if (s && exe(s.key)) start(s.key, [`--profile-directory=${s.name || 'Default'}`, u]); else CMD.copy(w, u); } else if (s) { CMD.copy(w, s.pwPage); const g = guide(s.label, s.pwPage, EXPORT(s)); if (exe(s.key)) start(s.key, [`--profile-directory=${s.name || 'Default'}`, '--new-window', g]); }
    },
  });
};
module.exports.exe = exe;
