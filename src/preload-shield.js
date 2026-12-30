'use strict';
// Runs in every frame. Asks for this page's protections and applies them before the page's scripts start.
const { ipcRenderer, webFrame } = require('electron');
if (/^(https?|about|blob|data):$/.test(location.protocol)) {
  // A page may not call part of itself the window's title bar: that part would drag the browser instead of being clicked, and Windows keeps it after you leave the page.
  webFrame.insertCSS('*,::before,::after{-webkit-app-region:none!important}', { cssOrigin: 'user' });
  const d = ipcRenderer.sendSync('browser553:shield', location.href);
  if (d) {
    if (d.css) webFrame.insertCSS(d.css, { cssOrigin: 'user' });
    if (d.code) webFrame.executeJavaScript(d.code).catch(() => {});
  }
}
