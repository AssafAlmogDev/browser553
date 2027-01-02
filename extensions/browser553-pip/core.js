// Shared by the extension's content script and by Browser553 itself.
var b553Pip = function (mode) {
  const videos = [];
  (function walk(root) {
    for (const v of root.querySelectorAll('video')) videos.push(v);
    // Open shadow roots hide players on some sites (Reddit and others).
    const tree = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    for (let n = tree.nextNode(); n; n = tree.nextNode()) if (n.shadowRoot) walk(n.shadowRoot);
  })(document);

  const current = () => document.pictureInPictureElement
    || videos.map((v) => v.getRootNode().pictureInPictureElement).find(Boolean) || null;
  const score = (v) => {
    const r = v.getBoundingClientRect();
    if (r.width < 80 || r.height < 45 || !(v.src || v.srcObject || v.currentSrc || v.querySelector('source'))) return 0;
    const seen = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return r.width * r.height * 0.2 + seen + (v.paused ? 0 : 1e8) + (v.muted ? 0 : 1e6);
  };
  const best = (list) => list.map((v) => [score(v), v]).sort((a, b) => b[0] - a[0])[0] || [0, null];

  const enter = async (v) => {
    if (!v) return false;
    v.removeAttribute('disablepictureinpicture'); // some sites switch PiP off
    v.disablePictureInPicture = false;
    if (v.readyState < 1) await new Promise((r) => { v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });
    // Give the floating window skip buttons when the site has none of its own.
    const ms = navigator.mediaSession;
    if (ms && !ms.metadata && Number.isFinite(v.duration)) {
      try {
        ms.setActionHandler('seekbackward', () => { v.currentTime = Math.max(0, v.currentTime - 10); });
        ms.setActionHandler('seekforward', () => { v.currentTime = Math.min(v.duration, v.currentTime + 10); });
      } catch {}
    }
    try { await v.requestPictureInPicture(); document.dispatchEvent(new Event('browser553-popped')); return true; } catch (e) { return String(e && e.message); }
  };

  if (mode === 'isOpen') return !!current();
  if (mode === 'exit') return current() ? document.exitPictureInPicture().then(() => true, () => false) : false;
  if (mode === 'score') return best(videos)[0];
  if (mode === 'scorePlaying') return best(videos.filter((v) => !v.paused && !v.muted && v.volume > 0))[0];
  if (mode === 'enter') return enter(best(videos)[1]);
  if (mode instanceof HTMLVideoElement) return current() === mode ? document.exitPictureInPicture() : enter(mode);
  if (mode === 'toggle') return current() ? document.exitPictureInPicture() : enter(best(videos)[1]);
};
