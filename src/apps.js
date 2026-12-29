'use strict';
// Your own programs and files with an address: "game" can start game.py, or open an exe or a document.
// Only you can start one, by typing its address or pressing a button. Websites and pages that show outside things can't.
const { shell, dialog } = require('electron'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), net = require('net');
const SCRIPT = { py: ['py', 'python', 'python3'], pyw: ['pyw', 'pythonw', 'py', 'python'], js: ['node'], mjs: ['node'], cjs: ['node'], jar: ['java'], ps1: ['powershell'], bat: ['cmd'], cmd: ['cmd'], rb: ['ruby'], php: ['php'], pl: ['perl'], go: ['go'], ahk: [] };
const PROGRAM = /\.(exe|com|py|pyw|js|mjs|cjs|jar|ps1|bat|cmd|rb|php|pl|go)$/i, extOf = (p) => path.extname(p).slice(1).toLowerCase();
const onPath = (names, ext = ['.exe']) => { for (const n of names) for (const d of [...(process.env.PATH || '').split(';'), path.join(process.env.SystemRoot || 'C:\\Windows', ''), path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'), path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0')]) for (const e of ext) { if (!d || /WindowsApps/i.test(d)) continue; const p = path.join(d, n + e); try { if (fs.statSync(p).isFile()) return p; } catch {} } return null; };
// "--port 80 "two words"" becomes three pieces.
const split = (s) => [...String(s || '').matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
const quote = (s) => (/[\s&()^;,=!'"]/.test(s) || !s ? '"' + s.replace(/"/g, '\\"') + '"' : s);
const LOCAL = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?::\d+)?(?:\/[^\s'"<>\x1b)]*)?/i;

// What to run for a file. A Python program gets the Python of its own folder when it has one.
function line(app) {
  const p = app.path, e = extOf(p), dir = path.dirname(p), args = split(app.args); if (e === 'exe' || e === 'com') return [p, args];
  if (e === 'py' || e === 'pyw') { for (const v of ['.venv', 'venv', 'env']) { const own = path.join(dir, v, 'Scripts', e === 'pyw' ? 'pythonw.exe' : 'python.exe'); if (fs.existsSync(own)) return [own, [p, ...args]]; } }
  const bin = onPath(SCRIPT[e] || []); if (!bin) throw new Error({ py: 'Python isn’t installed, or Windows can’t find it. Get it from python.org.', pyw: 'Python isn’t installed, or Windows can’t find it. Get it from python.org.', js: 'Node.js isn’t installed.', jar: 'Java isn’t installed.' }[e] || `Nothing on this PC runs .${e} files.`);
  if (e === 'jar') return [bin, ['-jar', p, ...args]]; if (e === 'go') return [bin, ['run', p, ...args]]; if (e === 'ps1') return [bin, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', p, ...args]];
  if (e === 'bat' || e === 'cmd') return [bin, ['/d', '/s', '/c', `"${[p, ...args].map(quote).join(' ')}"`], true]; return [bin, [p, ...args]];
}
class Apps {
  constructor(ctx) { this.ctx = ctx; this.run = new Map(); }
  get(id) { return this.ctx.settings.data.sites.find((x) => x.id === id && x.app) || null; }
  of(url) { const m = /^browser553:\/\/app\/\?id=([\w-]+)$/.exec(url || ''); return m ? this.get(m[1]) : null; }
  mode(a) { if (!PROGRAM.test(a.path)) return 'file'; if (a.page) return 'tab'; if (a.mode === 'tab' || a.mode === 'window') return a.mode; return /\.(exe|com|pyw)$/i.test(a.path) ? 'window' : 'tab'; }
  // Typed by you.
  async open(w, x) {
    const how = this.mode(x.app); if (!fs.existsSync(x.app.path)) return w.active.wc.loadURL(x.url).catch(() => {});
    if (how === 'file') { if (/\.(lnk|url|msi|reg|scr|vbs|jse?|wsf|hta|ahk)$/i.test(x.app.path)) { this.ctx.testDir || shell.openPath(x.app.path); return w.send('toast', 'Opening ' + x.name); } return void w.active.wc.loadURL(this.ctx.files.url(x.app.path)).catch(() => {}); }
    if (how === 'window') { try { this.start(x); w.send('toast', 'Opening ' + x.name); } catch (e) { w.send('toast', e.message); } w.changed(); return; }
    try { this.start(x); } catch (e) { this.run.set(x.id, { out: '', error: e.message, at: Date.now() }); } w.active.wc.loadURL(x.url).catch(() => {}); w.active.wc.focus();
  }
  start(x) {
    const had = this.run.get(x.id); if (had?.proc) return had; const a = x.app, [bin, args, raw] = line(a), cwd = path.dirname(a.path);
    if (this.mode(a) === 'window') {
      if (/\.(exe|com|pyw)$/i.test(a.path)) { const p = spawn(bin, args, { cwd, detached: true, stdio: 'ignore' }); p.on('error', (e) => { if (e.code === 'EACCES' || e.code === 'UNKNOWN') shell.openPath(a.path); }); p.unref(); return null; }
      const inner = `"${[bin, ...(raw ? args.slice(0, 3) : args.map(quote))].map((v, i) => (i ? v : quote(v))).join(' ')}"`;
      spawn('cmd.exe', ['/d', '/s', '/c', `"start "${x.name.replace(/["%&|<>^]/g, '')}" /D "${cwd}" cmd /d /s /k ${inner}"`], { cwd, windowsVerbatimArguments: true, windowsHide: true, stdio: 'ignore' }).unref(); return null;
    }
    const r = { out: '', cut: 0, at: Date.now(), code: null, error: '' }; this.run.set(x.id, r);
    const p = (r.proc = spawn(bin, args, { cwd, windowsHide: true, windowsVerbatimArguments: !!raw, env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }));
    const add = (t) => { r.out += t; if (r.out.length > 3e5) { const n = r.out.length - 2e5; r.out = r.out.slice(n); r.cut += n; } const u = !r.found && LOCAL.exec(t); if (u) r.found = u[0].replace(/0\.0\.0\.0|\[::1?\]/, 'localhost').replace(/[.,]+$/, ''); };
    p.stdout.setEncoding('utf8').on('data', add); p.stderr.setEncoding('utf8').on('data', add); p.stdin.on('error', () => {});
    p.on('error', (e) => { r.error = e.message; r.proc = null; }); p.on('close', (c) => { r.code = c; r.proc = null; r.found = null; }); return r;
  }
  stop(id) { const r = this.run.get(id); if (r?.proc) spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/taskkill.exe'), ['/pid', String(r.proc.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }); }
  stopAll() { for (const id of this.run.keys()) this.stop(id); }
  ready(url) { return new Promise((res) => { let u; try { u = new URL(url); } catch { return res(false); } const s = net.connect({ host: u.hostname.replace(/^\[|\]$/g, ''), port: +u.port || (u.protocol === 'https:' ? 443 : 80), timeout: 400 }, () => { s.destroy(); res(true); }); s.on('error', () => res(false)); s.on('timeout', () => { s.destroy(); res(false); }); }); }
  async info(id, from = 0) {
    const x = this.get(id); if (!x) return null; const r = this.run.get(id) || {}, page = x.app.page || r.found || '', at = Math.max(0, from - (r.cut || 0));
    return { id, name: x.name, alias: x.alias, path: x.app.path, there: fs.existsSync(x.app.path), mode: this.mode(x.app), running: !!r.proc, at: r.at || 0, code: r.code ?? null, error: r.error || '', text: (r.out || '').slice(at), next: (r.cut || 0) + (r.out || '').length, page, ready: page ? await this.ready(page) : false };
  }
}
module.exports = (ctx, CMD) => {
  const apps = (ctx.apps = new Apps(ctx)), need = (id) => { const x = apps.get(id); if (!x) throw new Error('That address isn’t remembered any more.'); return x; };
  Object.assign(CMD, {
    // Asking Windows for a file takes the focus away, so the panel has to be told to stay.
    appPick: async (w) => { w.staying = true; try { const r = await dialog.showOpenDialog(w.win, { title: 'Choose a program or file', properties: ['openFile'], filters: [{ name: 'Programs and files', extensions: ['*'] }, { name: 'Programs', extensions: ['exe', 'py', 'pyw', 'bat', 'cmd', 'ps1', 'js', 'jar', 'lnk'] }] }); return r.canceled ? null : r.filePaths[0]; } finally { setTimeout(() => { w.staying = false; if (w.overlayKind) w.overlay.webContents.focus(); }, 150); } },
    appInfo: (_w, id, from) => apps.info(String(id), +from || 0), appStart: (_w, id) => { const x = need(id); if (apps.mode(x.app) === 'file') return void shell.openPath(x.app.path); apps.start(x); }, appStop: (_w, id) => apps.stop(need(id).id),
    appInput: (_w, id, t) => { const r = apps.run.get(need(id).id); if (r?.proc) { r.out += t + '\n'; r.proc.stdin.write(String(t).slice(0, 1e5) + '\n'); } }, appShow: (_w, id) => shell.showItemInFolder(need(id).app.path),
  });
  // Checks what the "remember" panel sends.
  ctx.appFrom = (a) => {
    const p = path.normalize(String(a.path || '').trim().replace(/^"|"$/g, '')); if (!path.isAbsolute(p) || !fs.existsSync(p) || !fs.statSync(p).isFile()) throw new Error('Choose a file on this PC first.');
    let page = String(a.page || '').trim(); if (page) { if (/^\d+$/.test(page)) page = 'localhost:' + page; if (!/^https?:/i.test(page)) page = 'http://' + page; if (!URL.canParse(page)) throw new Error('Its own page looks wrong. Write it like localhost:5000.'); page = new URL(page).href; }
    return { path: p, args: String(a.args || '').trim().slice(0, 2000), page, mode: ['tab', 'window'].includes(a.mode) ? a.mode : 'auto' };
  };
};
module.exports.Apps = Apps; module.exports.line = line;
