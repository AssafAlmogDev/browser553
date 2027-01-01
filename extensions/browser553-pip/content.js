// A small "Pop out" button that appears when you hover any video.
(() => {
  let host, btn, video, hideTimer, awayTimer, over = null, away = false, last = 0, enabled = true;
  try {
    chrome.storage.local.get({ button: true }, (s) => { enabled = s.button; });
    chrome.storage.onChanged.addListener((c) => { if (c.button) { enabled = c.button.newValue; if (!enabled) hide(); } });
  } catch {}

  function build() {
    host = document.createElement('browser553-pip');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483646;top:0;left:0;width:0;height:0';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      button{all:unset;position:fixed;display:flex;gap:7px;align-items:center;cursor:pointer;padding:8px 13px 8px 10px;border-radius:99px;
        font:600 13px/1 "Segoe UI",system-ui,sans-serif;color:#fff;background:rgba(24,20,28,.78);box-shadow:0 3px 14px rgba(0,0,0,.35);
        opacity:0;transform:translateX(-50%) translateY(-6px);transition:opacity .16s,transform .16s;pointer-events:none}
      button.on{opacity:1;transform:translateX(-50%);pointer-events:auto} button:hover{background:#ff7fa8;color:#30101c}
      button:focus-visible{outline:3px solid #ff7fa8}
    </style><button type="button" title="Pop this video out (Alt+P)"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h4"/><rect x="12" y="13" width="10" height="7" rx="1.6" fill="currentColor"/></svg><span>Pop out</span></button>`;
    btn = root.querySelector('button');
    for (const t of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'dblclick']) btn.addEventListener(t, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); if (video) b553Pip(video); hide(); });
  }
  function hide() { if (btn) btn.classList.remove('on'); }
  // After 5 seconds over a video the button goes away, so you can click what is behind it.
  // It comes back when the mouse leaves the video and returns.
  function left() { clearTimeout(awayTimer); over = null; away = false; hide(); }
  function entered(v) { left(); over = v; awayTimer = setTimeout(() => { away = true; hide(); }, 5000); }
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) left(); }, { passive: true, capture: true });
  document.addEventListener('fullscreenchange', left);

  // Asking inside a component also answers with everything around it, the component itself included. Without remembering
  // where it has been, this would go round in circles on sites made of nested components (Reddit) and freeze the page.
  function videoAt(root, x, y, been = new Set()) {
    been.add(root);
    for (const el of root.elementsFromPoint(x, y)) {
      if (el.tagName === 'VIDEO') return el;
      if (el.shadowRoot && el !== host && !been.has(el.shadowRoot)) { const v = videoAt(el.shadowRoot, x, y, been); if (v) return v; }
    }
    return null;
  }

  document.addEventListener('pointermove', (e) => {
    if (!enabled || e.timeStamp - last < 120) return;
    last = e.timeStamp;
    if (host && e.composedPath()[0] === host) { clearTimeout(hideTimer); return; }
    const v = videoAt(document, e.clientX, e.clientY);
    if (!v) { left(); return; }
    const r = v.getBoundingClientRect();
    if (r.width < 200 || r.height < 110) { left(); return; }
    if (v !== over) entered(v);
    if (away) return;
    if (!host) build();
    const parent = document.fullscreenElement && document.fullscreenElement !== v ? document.fullscreenElement : document.documentElement;
    if (host.parentNode !== parent) parent.appendChild(host);
    video = v;
    btn.style.left = (Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2 + 'px';
    btn.style.top = Math.max(r.top, 0) + 12 + 'px';
    btn.querySelector('span').textContent = document.pictureInPictureElement === v ? 'Put back' : 'Pop out';
    btn.classList.add('on');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 2200);
  }, { passive: true, capture: true });
})();
