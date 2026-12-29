'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
if (location.protocol === 'browser553:') {
  contextBridge.exposeInMainWorld('browser553', {
    call: (cmd, ...args) => ipcRenderer.invoke('browser553', cmd, ...args),
    on: (name, fn) => ipcRenderer.on('browser553:' + name, (_e, data) => fn(data)),
    pathOf: (file) => webUtils.getPathForFile(file),
  });
  if (location.pathname === '/index.html') require('electron-chrome-extensions/browser-action').injectBrowserAction();
}
