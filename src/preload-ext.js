'use strict';
// Runs just before the part that gives extensions their Chrome features (electron-chrome-extensions). That part locks the
// "chrome" object when it is done. Chrome itself doesn't, and extensions that add something to it stop at once (SponsorBlock).
if (process.type === 'service-worker' || location.href.startsWith('chrome-extension://')) {
  try {
    require('electron').contextBridge.executeInMainWorld({ func: () => { const real = Object.freeze; Object.freeze = function freeze(o) { if (o && o === globalThis.chrome) { Object.freeze = real; return o; } return real(o); }; } });
  } catch (e) { console.error('Extension start:', e.message); }
}
