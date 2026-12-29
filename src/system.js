'use strict';
// Browser553 and Windows: tray icon, starting with Windows, default browser, files opened from folders.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process'), { app, Tray, Menu, shell, nativeImage } = require('electron');
const reg = (...a) => new Promise((ok, no) => execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/reg.exe'), a, { windowsHide: true }, (e, out) => (e ? no(e) : ok(out))));
const FILES = ['.htm', '.html', '.pdf', '.svg', '.webp', '.xhtml'], ID = 'Browser553HTML', APP = 'Software\\Clients\\StartMenuInternet\\Browser553';
function fromArgs(ctx, l) { return l.filter((a) => !a.startsWith('--')).map((a) => { if (/^https?:/i.test(a)) return a; try { if (/\.\w{2,5}$/.test(a) && !/\.(js|exe|asar)$/i.test(a) && fs.statSync(a).isFile()) return ctx.files.url(a); } catch {} return null; }).filter(Boolean); }
let icon;
function tray(ctx) {
  const s = ctx.settings.data; if (ctx.testDir) return;
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!s.startWithWindows, args: s.background ? ['--background'] : [] });
  if (!s.background) { if (icon) icon.destroy(); icon = null; return; } if (icon) return;
  const show = () => { const w = [...ctx.windows][0]; if (w) { w.win.show(); w.win.focus(); } else ctx.newWindow(); };
  icon = new Tray(nativeImage.createFromPath(ctx.icon).resize({ width: 32 })); icon.setToolTip('Browser553'); icon.on('click', show);
  icon.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Browser553', click: show }, { label: 'Calendar', click: () => ctx.openPlanner() }, { type: 'separator' }, { label: 'Quit', click: () => { ctx.quitting = true; app.quit(); } }]));
}
const inTray = () => !!icon;
// Tells Windows this program can be a browser. Windows itself then lets you pick the default; no program may do that for you.
async function register() {
  if (!app.isPackaged) throw new Error('Do this from the installed Browser553.'); const exe = process.execPath, cmd = `"${exe}" "%1"`, set = (k, v, n) => reg('add', 'HKCU\\' + k, ...(n ? ['/v', n] : ['/ve']), '/t', 'REG_SZ', '/d', v, '/f');
  await set(`Software\\Classes\\${ID}`, 'Browser553 page'); await set(`Software\\Classes\\${ID}\\DefaultIcon`, exe + ',0'); await set(`Software\\Classes\\${ID}\\shell\\open\\command`, cmd);
  await set(APP, 'Browser553'); await set(APP + '\\DefaultIcon', exe + ',0'); await set(APP + '\\shell\\open\\command', `"${exe}"`); await set(APP + '\\Capabilities', 'Browser553', 'ApplicationName'); await set(APP + '\\Capabilities', 'Your own browser', 'ApplicationDescription'); await set(APP + '\\Capabilities', exe + ',0', 'ApplicationIcon'); await set(APP + '\\Capabilities\\StartMenu', 'Browser553', 'StartMenuInternet');
  for (const x of ['http', 'https']) await set(APP + '\\Capabilities\\URLAssociations', ID, x); for (const x of FILES) { await set(APP + '\\Capabilities\\FileAssociations', ID, x); await set(`Software\\Classes\\${x}\\OpenWithProgids`, '', ID); }
  await set('Software\\RegisteredApplications', APP + '\\Capabilities', 'Browser553');
}
async function isDefault() { try { return (await reg('query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId')).includes(ID); } catch { return false; } }
async function makeDefault() { await register(); await shell.openExternal('ms-settings:defaultapps' + (parseInt(require('os').release().split('.')[2], 10) >= 22000 ? '?registeredAppUser=Browser553' : '')); }
module.exports = { fromArgs, tray, inTray, register, isDefault, makeDefault };
