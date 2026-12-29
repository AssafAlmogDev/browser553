// Draws ui/icon.png and build/icon.ico.  Run: npx electron scripts/make-icon.js
const { app, BrowserWindow } = require('electron'); const fs = require('fs'), path = require('path');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128"><defs><radialGradient id="b"><stop stop-color="#2a1238"/><stop offset="1" stop-color="#07060d"/></radialGradient><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe2a8"/><stop offset=".45" stop-color="#ff8a3d"/><stop offset="1" stop-color="#8a34e0"/></linearGradient><radialGradient id="d"><stop stop-color="#fffaf0"/><stop offset=".45" stop-color="#ffc163"/><stop offset=".8" stop-color="#ff6a3d"/><stop offset="1" stop-color="#ff6a3d" stop-opacity="0"/></radialGradient><filter id="f" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.5"/></filter></defs><rect width="128" height="128" rx="32" fill="url(#b)"/><circle cx="64" cy="62" r="35" fill="none" stroke="url(#r)" stroke-width="13" filter="url(#f)"/><circle cx="64" cy="62" r="33" fill="none" stroke="url(#r)" stroke-width="7"/><circle cx="64" cy="62" r="27" fill="#000"/><ellipse cx="64" cy="67" rx="60" ry="8.5" fill="url(#d)" transform="rotate(-13 64 67)"/></svg>`;
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 256, height: 256, useContentSize: true, frame: false, show: false, transparent: true, webPreferences: { offscreen: true } });
  await w.loadURL('data:text/html,' + encodeURIComponent(`<body style="margin:0;background:transparent">${svg}`));
  await new Promise((r) => setTimeout(r, 500));
  const png = (await w.webContents.capturePage()).resize({ width: 256, height: 256 }).toPNG(), root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'build'), { recursive: true }); fs.writeFileSync(path.join(root, 'ui/icon.png'), png);
  const head = Buffer.alloc(22); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
  fs.writeFileSync(path.join(root, 'build/icon.ico'), Buffer.concat([head, png])); app.quit();
});
