'use strict';
// Runs in every tab. Web pages get nothing from it; only browser553:// pages get the API.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

if (location.protocol === 'browser553:' && !['file', 'icon', 'sketch'].includes(location.hostname)) {
  contextBridge.exposeInMainWorld('browser553', {
    call: (cmd, ...args) => ipcRenderer.invoke('browser553', cmd, ...args),
    on: (name, fn) => ipcRenderer.on('browser553:' + name, (_e, data) => fn(data)),
    pathOf: (file) => webUtils.getPathForFile(file),
  });
} else if (/^https?:$/.test(location.protocol)) {
  const visible = (el) => el.offsetWidth > 0 && el.offsetHeight > 0;
  const fields = () => {
    const pass = [...document.querySelectorAll('input[type=password]')].find(visible);
    const scope = (pass && pass.form) || document;
    const users = [...scope.querySelectorAll('input[type=email],input[type=text],input[type=tel],input:not([type])')].filter(visible);
    let user = users.find((i) => /user|email|login/i.test(i.autocomplete + i.name + i.id));
    if (!user && pass) user = users.filter((i) => i.compareDocumentPosition(pass) & 4).pop();
    return { pass, user };
  };
  let lastUser = '';
  const capture = () => {
    const { pass, user } = fields();
    if (user && user.value) lastUser = user.value;
    // "new-password" pairs are sign-ups; saving them is still useful.
    if (pass && pass.value) ipcRenderer.send('browser553:login-seen', { username: (user && user.value) || lastUser, password: pass.value });
  };
  addEventListener('submit', capture, true);
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') capture(); }, true);
  addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button,[type=submit],[role=button]')) capture(); }, true);

  // A site asked for protected video, which this browser can't play. Offer another browser.
  document.addEventListener('b553-drm', () => ipcRenderer.send('browser553:drm'), { once: true });
  document.addEventListener('b553-yt', (e) => ipcRenderer.send('browser553:yt', String(e.detail).slice(0, 20)));
  ipcRenderer.on('browser553:fill', (_e, { username, password }) => {
    const { pass, user } = fields();
    const set = (el, v) => {
      if (!el) return;
      el.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set(user, username);
    set(pass, password);
  });
}
