'use strict';
// Code that runs inside every page before the page's own scripts.
// 1) `volume`: lets the sound mixer turn a tab down.  2) `disguise`: gives sites a blurred, ever-changing fingerprint.
function volume() {
  const key = Symbol.for('b553.volume');
  if (globalThis[key] || !globalThis.HTMLMediaElement) return;
  let gain = 1;
  const M = HTMLMediaElement.prototype, V = Object.getOwnPropertyDescriptor(M, 'volume'), asked = new WeakMap(), seen = new Set(), gains = new Set(), masters = new WeakMap();
  const track = (el) => { for (const r of seen) { const x = r.deref(); if (x === el) return; if (!x) seen.delete(r); } seen.add(new WeakRef(el)); if (gain !== 1) set(el); };
  const set = (el) => { if (!asked.has(el)) asked.set(el, V.get.call(el)); V.set.call(el, asked.get(el) * gain); };
  Object.defineProperty(M, 'volume', { ...V, get() { return asked.has(this) ? asked.get(this) : V.get.call(this); }, set(v) { V.set.call(this, v); asked.set(this, +v); if (gain !== 1) V.set.call(this, v * gain); } });
  const play = M.play; M.play = { play() { track(this); return play.apply(this, arguments); } }.play;
  addEventListener('play', (e) => { if (e.target instanceof HTMLMediaElement) track(e.target); }, true);
  if (globalThis.AudioNode) {
    const N = AudioNode.prototype, connect = N.connect, disconnect = N.disconnect;
    const master = (d) => {
      if (!(d instanceof AudioDestinationNode) || d.context instanceof OfflineAudioContext) return d;
      let g = masters.get(d);
      if (!g) { g = d.context.createGain(); g.gain.value = gain; connect.call(g, d); masters.set(d, g); gains.add(new WeakRef(g)); }
      return g;
    };
    N.connect = { connect(d, ...a) { const r = connect.call(this, master(d), ...a); return d instanceof AudioDestinationNode ? d : r; } }.connect;
    N.disconnect = { disconnect(d, ...a) { return arguments.length ? disconnect.call(this, d instanceof AudioNode ? master(d) : d, ...a) : disconnect.call(this); } }.disconnect;
  }
  Object.defineProperty(globalThis, key, { value: (v) => {
    gain = v;
    for (const el of document.querySelectorAll('video,audio')) track(el);
    for (const r of seen) { const el = r.deref(); if (el) set(el); }
    for (const r of gains) { const g = r.deref(); if (g) g.gain.value = v; }
  } });
}

function disguise(seed) {
  let s = seed | 0;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const say = (o, k, v) => { try { if (k in o) Object.defineProperty(o, k, { get: Object.getOwnPropertyDescriptor({ get [k]() { return v; } }, k).get, configurable: true, enumerable: true }); } catch {} };
  const N = Navigator.prototype;
  say(N, 'hardwareConcurrency', rnd() < 0.5 ? 4 : 8); say(N, 'deviceMemory', 8); say(N, 'languages', Object.freeze([navigator.language]));
  for (const k of ['getBattery', 'connection', 'keyboard']) try { delete N[k]; } catch {}
  const S = Screen.prototype;
  for (const [k, v] of [['width', 1920], ['height', 1080], ['availWidth', 1920], ['availHeight', 1040], ['availLeft', 0], ['availTop', 0], ['colorDepth', 24], ['pixelDepth', 24]]) say(S, k, v);
  say(globalThis, 'screenX', 0); say(globalThis, 'screenY', 0); say(globalThis, 'screenLeft', 0); say(globalThis, 'screenTop', 0);

  // Changes a few pixels by an invisible amount, the same way each time for this site and session.
  // Only pixels that are actually drawn count, so even a single line of text comes out different.
  const salt = Math.floor(rnd() * 2 ** 32) | 1;
  const blur = (d) => { const step = d.length > 8e6 ? 28 : 4; for (let i = 0; i < d.length; i += step) if (d[i + 3]) { const x = Math.imul(i + salt, 0x9e3779b1) ^ salt, r = (x ^ (x >>> 15)) >>> 0; if (r % 19 === 0) d[i + (r >>> 8) % 3] ^= 1; } return d; };
  const getData = CanvasRenderingContext2D.prototype.getImageData, put = CanvasRenderingContext2D.prototype.putImageData, draw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.getImageData = { getImageData() { const r = getData.apply(this, arguments); blur(r.data); return r; } }.getImageData;
  const H = HTMLCanvasElement.prototype, toURL = H.toDataURL, toBlob = H.toBlob, ctxOf = H.getContext;
  const copy = (c) => {
    if (!c.width || !c.height || c.width * c.height > 16e6) return c;
    try { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; const x = ctxOf.call(n, '2d'); draw.call(x, c, 0, 0); const d = getData.call(x, 0, 0, n.width, n.height); blur(d.data); put.call(x, d, 0, 0); return n; } catch { return c; }
  };
  H.toDataURL = { toDataURL() { return toURL.apply(copy(this), arguments); } }.toDataURL;
  H.toBlob = { toBlob() { return toBlob.apply(copy(this), arguments); } }.toBlob;
  for (const G of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) if (G) {
    const get = G.prototype.getParameter;
    G.prototype.getParameter = { getParameter(p) { const v = get.call(this, p); return v == null ? v : p === 37445 ? 'Google Inc. (Intel)' : p === 37446 ? 'ANGLE (Intel, Intel(R) UHD Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' : v; } }.getParameter;
  }
  if (globalThis.OfflineAudioContext) {
    const O = OfflineAudioContext.prototype, run = O.startRendering, k = 1 - rnd() * 2e-5;
    O.startRendering = { startRendering() { return run.apply(this, arguments).then((b) => { for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; } return b; }); } }.startRendering;
  }
}
// Tells Browser553 when a site needs protected video.
function drm() {
  const ask = Navigator.prototype.requestMediaKeySystemAccess; if (!ask) return;
  Navigator.prototype.requestMediaKeySystemAccess = { requestMediaKeySystemAccess(k) { const p = ask.apply(this, arguments); if (/widevine|playready/i.test(k)) p.catch(() => document.dispatchEvent(new CustomEvent('b553-drm'))); return p; } }.requestMediaKeySystemAccess;
}
// YouTube sometimes stops sending a video and only says "Experiencing interruptions?". Reloading fixes it, so do that by itself.
function heal() {
  let last = -1, still = 0, id = '', tries = 0;
  setInterval(() => {
    if (!/^\/(watch|shorts)/.test(location.pathname) || document.hidden || !navigator.onLine) { still = 0; return; }
    const p = document.querySelector('#movie_player'), v = p && p.querySelector('video'); if (!v || !p.getPlayerState || !p.getVideoData) return;
    const now = p.getVideoData().video_id || ''; if (now !== id) { id = now; tries = 0; still = 0; last = -1; }
    const t = v.currentTime, st = p.getPlayerState(), bad = !!p.querySelector('.ytp-error') && !/private|unavailable|removed|age/i.test(p.querySelector('.ytp-error').innerText);
    if ((st === 3 || st === -1 || bad) && t === last && (!v.paused || st === 3 || bad)) still++; else { still = 0; if (t > 3 && st === 1) tries = 0; } last = t;
    if (still < 6 || tries >= 3) return; still = 0; tries++;
    if (tries === 1 && p.loadVideoById) { document.dispatchEvent(new CustomEvent('b553-yt', { detail: 'again' })); p.loadVideoById({ videoId: id, startSeconds: Math.floor(t) }); return; }
    let n = 0; try { n = +sessionStorage.getItem('b553' + id) || 0; if (n >= 2) return; sessionStorage.setItem('b553' + id, n + 1); } catch { return; }
    document.dispatchEvent(new CustomEvent('b553-yt', { detail: 'reload' })); const u = new URL(location.href); if (t > 5) u.searchParams.set('t', Math.floor(t) + 's'); location.replace(u);
  }, 1000);
}
module.exports = { drm: `(${drm})();`, heal: `(${heal})();`, volume: `(${volume})();`, disguise: (seed) => `(${disguise})(${seed});` };
