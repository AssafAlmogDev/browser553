'use strict';
// Runs in every frame. Asks for this page's protections and applies them before the page's scripts start.
const { ipcRenderer, webFrame } = require('electron');
// A video was popped out: its window gets better edges, a see-through button and a much smaller size (src/pipframe.js).
for (const k of ['enterpictureinpicture', 'browser553-popped']) document.addEventListener(k, () => ipcRenderer.send('browser553:popped'), true);
if (/^(https?|about|blob|data):$/.test(location.protocol)) {
  // A page may not call part of itself the window's title bar: that part would drag the browser instead of being clicked, and Windows keeps it after you leave the page.
  webFrame.insertCSS('*,::before,::after{-webkit-app-region:none!important}', { cssOrigin: 'user' });
  const d = ipcRenderer.sendSync('browser553:shield', location.href);
  if (d) {
    if (d.css) webFrame.insertCSS(d.css, { cssOrigin: 'user' });
    if (d.look !== undefined) { let change = d.look && restyle(d.look); ipcRenderer.on('browser553:look', (_e, look) => { if (change) change(look); else if (look) change = restyle(look); }); }
    if (d.code) webFrame.executeJavaScript(d.code).catch(() => {});
  }
}

// Your style on websites. It reads the colours a page has, and gives each part the matching colour of your theme: page, panels, buttons, words, lines.
// Pictures, videos and strong colours stay as they are. It rests while the tab is hidden, and never takes long in one go.
function restyle(first) {
  let look = first, key = null, extra = [], fits = new Map(), T, l0 = 1, baseColour = '', live = true, obs, queue = new Set(), timer = 0, spent = 0, since = 0, signed = '';
  const info = new WeakMap(), roots = new Set(), NAMES = ['b5g', 'b5c', 'b5l', 'b5f', 'b5s', 'b5q'], SKIP = new Set('HEAD SCRIPT STYLE LINK META TITLE BR WBR NOSCRIPT TEMPLATE IMG PICTURE SOURCE VIDEO AUDIO CANVAS IFRAME OBJECT EMBED PARAM TRACK'.split(' ')), SHAPES = new Set('path circle rect polygon polyline line ellipse g use text svg'.split(' '));
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), seen = new Map(); let pen;
  // Any way of writing a colour becomes [red, green, blue, how solid].
  const read = (s) => { let c = seen.get(s); if (c) return c; const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(s); if (m) c = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]; else if (!s || s === 'none' || s.startsWith('url')) c = [0, 0, 0, 0]; else { pen = pen || new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }); pen.clearRect(0, 0, 1, 1); pen.fillStyle = '#000'; pen.fillStyle = s; pen.fillRect(0, 0, 1, 1); const d = pen.getImageData(0, 0, 1, 1).data; c = [d[0], d[1], d[2], d[3] / 255]; } if (seen.size > 5000) seen.clear(); seen.set(s, c); return c; };
  const light = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255, plain = (c) => { const hi = Math.max(c[0], c[1], c[2]), d = hi - Math.min(c[0], c[1], c[2]); return d < 26 || (d < 46 && (hi < 92 || light(c) > 0.86)); };
  const lum = (c) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }, contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }, mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
  const wear = () => { signed = ''; full = cost = 0; T = { card: hex(look.card), text: hex(look.text), accent: hex(look.accent), on: hex(look.on) }; for (const k of extra) webFrame.removeInsertedCSS(k); extra = []; fits = new Map(); const old = key; key = webFrame.insertCSS(look.css, { cssOrigin: 'user' }); if (old) webFrame.removeInsertedCSS(old); };
  // A strong colour keeps its hue, moved just far enough to be readable on your theme.
  let fresh = []; const fit = (c, link) => { const k = link ? 'link' : c.slice(0, 3).join(); let id = fits.get(k); if (!id) { let x = link ? T.accent : c; const under = mix(T.card, T.text, 0.09); for (let i = 0; i < 20 && contrast(x, under) < 4.5; i++) x = mix(x, T.text, 0.1); id = 'n' + fits.size; fits.set(k, id); fresh.push(`[b5c=${id}]{color:rgb(${x.slice(0, 3)})!important}[b5f=${id}]{fill:rgb(${x.slice(0, 3)})!important}`); } return id; };
  const isButton = (el) => { const t = el.tagName; return t === 'BUTTON' || el.getAttribute('role') === 'button' || (t === 'INPUT' && /^(submit|button|reset)$/.test(el.type)) || (t === 'A' && el.childElementCount < 4 && el.textContent.length < 40); };
  const up = (el) => el.parentElement || (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);
  // Works out one element. Nothing is changed here, so the page is measured only once.
  function judge(el, out) {
    const tag = el.tagName; if (SKIP.has(tag) || SKIP.has(tag.toUpperCase())) return; const st = getComputedStyle(el), pa = up(el), p = (pa && info.get(pa)) || { k: 'b', o: l0, c: '' }, me = { k: p.k, o: p.o, c: '' }; info.set(el, me);
    let col = st.color; if (palette.has(col) && p.c) col = p.c; me.c = col; const set = { el };
    if (el instanceof SVGElement) { if (me.k !== 'k' && SHAPES.has(tag) && (tag !== 'svg' || !el.firstElementChild)) { const own = el.ownerSVGElement; if (!own || own.childElementCount < 24) for (const [n, v] of [['b5f', st.fill], ['b5s', st.stroke]]) { const c = read(v); if (c[3] < 0.1 || palette.has(v)) continue; if (plain(c)) set[n] = me.k === 'a' ? 'o' : Math.abs(light(c) - me.o) < 0.18 ? 's' : 'x'; } } if (tag === 'svg' && me.k !== 'k' && plain(read(col))) set.b5c = me.k === 'a' ? 'o' : 'x'; out.push(set); return; }
    if (el === document.documentElement) { out.push(set); return; }
    const img = st.backgroundImage; let bg = read(st.backgroundColor), pic = false; if (st.webkitBackgroundClip === 'text') return;
    if (img !== 'none') { if (img.includes('url(')) pic = /cover|contain|100%/.test(st.backgroundSize) && el !== document.body; else { const l = (img.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/gi) || []).map(read); if (l.length && l.every((c) => plain(c))) { if (bg[3] < 0.5) { const solid = l.filter((c) => c[3] > 0.8); if (solid.length === l.length) bg = solid[0]; else if (solid.length) set.b5g = 't'; } } else pic = true; } }
    if (el === document.body) { set.b5g = 't'; me.k = 'b'; me.o = l0; }
    else if (pic) { me.k = 'k'; me.o = bg[3] > 0.5 ? light(bg) : 0.3; }
    else if (bg[3] > 0.8) { const l = light(bg), same = st.backgroundColor === baseColour, d = Math.abs(l - l0);
      if (!same && !plain(bg)) { me.k = 'k'; me.o = l; }
      else if (l < 0.03 && l0 > 0.06 && el.getElementsByTagName('video').length) { me.k = 'k'; me.o = l; }
      else if (d > 0.55 && isButton(el)) { set.b5g = 'a'; me.k = 'a'; me.o = l; }
      else if (same || d < 0.025) { const calm = st.position === 'static' || st.position === 'relative', flat = p.k === 'b' && !p.solid && (calm && (st.zIndex === 'auto' || +st.zIndex <= 1) || wholePage(el)); if (!flat && !calm && p.k === 'b' && !p.solid && maybe.size < 12 && el.offsetWidth >= innerWidth * 0.95) maybe.add(el); set.b5g = flat ? 't' : 'b'; me.k = 'b'; me.o = l; if (set.b5g === 'b') me.solid = true; }
      else { set.b5g = String(d < 0.07 ? 1 : d < 0.2 ? 2 : d < 0.5 ? 3 : 4); me.k = 'p'; me.o = l; } }
    if (me.k === p.k && p.solid) me.solid = true;
    // The soft fades and sheets a page draws before or after something
    if (me.k !== 'k' && st.position !== 'static') { let q = ''; for (const w of ['before', 'after']) { const s = getComputedStyle(el, '::' + w); if (s.content === 'none' || s.content === 'normal') continue; const i = s.backgroundImage, b = read(s.backgroundColor); if (i.includes('gradient(') && !i.includes('url(') && (i.match(/rgba?\([^)]*\)/g) || ['x']).every((c) => c !== 'x' && plain(read(c)))) q += ' ' + w[0] + '0'; else if (b[3] > 0.8 && plain(b) && Math.abs(light(b) - l0) < 0.2) q += ' ' + w[0] + '1'; } if (q) set.b5q = q.trim(); }
    if (me.k !== 'k') {
      let words = !el.firstChild || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || !!el.shadowRoot; for (let n = el.firstChild; n && !words; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.data)) words = true;
      if (words) { const c = read(col); if (c[3] > 0.05) { if (me.k === 'a') set.b5c = 'o'; else if (plain(c)) { const d = Math.abs(light(c) - me.o); set.b5c = d > 0.6 ? 'x' : d > 0.36 ? 'd' : 'f'; } else set.b5c = fit(c, c[2] > c[0] + 40 && c[2] >= c[1] && !!el.closest('a')); } }
      if (st.borderStyle !== 'none') { const l = [st.borderTopColor, st.borderBottomColor, st.borderLeftColor, st.borderRightColor].map(read); if (l.every((c) => c[3] > 0.05 && plain(c)) && !/^0px( 0px)*$/.test(st.borderWidth)) set.b5l = ''; }
    }
    out.push(set);
  }
  const palette = new Set(); const fill = () => { palette.clear(); const d = document.createElement('i'), h = document.documentElement; d.style.cssText = 'display:none'; h.append(d); for (const k of ['x', 'd', 'f', 'o', ...fits.values()]) { d.setAttribute('b5c', k); palette.add(getComputedStyle(d).color); } d.remove(); };
  function work(l) {
    obs.takeRecords(); if (hosts.size) calm(); const clean = [], out = []; for (const el of l) { if (!el?.isConnected) continue; clean.push(el); let had = false; for (const n of NAMES) if (el.hasAttribute(n)) { had = true; break; } if (had) { el.setAttribute('b5x', ''); for (const n of NAMES) el.removeAttribute(n); } if (el.shadowRoot && !roots.has(el.shadowRoot)) watch(el.shadowRoot); }
    for (const el of clean) judge(el, out);
    for (const s of out) for (const n of NAMES) if (s[n] !== undefined) s.el.setAttribute(n, s[n]); for (const el of clean) if (el.hasAttribute('b5x')) el.removeAttribute('b5x');
    if (fresh.length) { extra.push(webFrame.insertCSS('@media screen{' + fresh.join('') + '}', { cssOrigin: 'user' })); fresh = []; fill(); }
    obs.takeRecords();
  }
  // Text editors watch their own inside and rebuild what anyone else touches, so marking them would go back and forth forever (ChatGPT).
  // Nothing in there is touched; the element around it says how the words should look.
  const EDIT = '[contenteditable]:not([contenteditable=false])', edits = (e) => e.hasAttribute('contenteditable') && e.getAttribute('contenteditable') !== 'false', hosts = new Set();
  const calm = () => { const l = []; for (const e of hosts) { const p = e.parentElement; if (p && e.isConnected && !p.closest(EDIT)) { const c = read(getComputedStyle(e).backgroundColor); l.push([p, c[3] > 0.5 && plain(c) ? '2' : '1']); } } hosts.clear(); for (const [p, v] of l) if (p.getAttribute('b5e') !== v) p.setAttribute('b5e', v); };
  const tree = (n, to) => { if (n.nodeType === 1) { if (SKIP.has(n.tagName)) return; if (edits(n)) { hosts.add(n); return; } to.add(n); } const w = document.createTreeWalker(n, 1, (e) => { if (edits(e)) { hosts.add(e); return 2; } return 1; }); while (w.nextNode()) { const e = w.currentNode; to.add(e); if (e.shadowRoot) tree(e.shadowRoot, to); } if (n.shadowRoot) tree(n.shadowRoot, to); };
  // Short turns, and only so much of every second: more while the page is new, then about a tenth, however busy the page is.
  let cost = 0, full = 0; const most = () => (performance.now() < 4000 ? 300 : 110);
  const run = () => { timer = 0; if (!live || document.hidden) return; const t0 = performance.now(); if (t0 - since > 1000) { since = t0; spent = 0; } while (queue.size && performance.now() - t0 < 12 && spent + performance.now() - t0 < most()) { const l = []; for (const e of queue) { queue.delete(e); l.push(e); if (l.length >= 40) break; } work(l); } const d = performance.now() - t0; spent += d; cost += d; if (queue.size) soon(spent >= most() ? Math.max(16, since + 1001 - performance.now()) : 4); else if (maybe.size) again1(); };
  const soon = (ms) => { if (!timer) timer = setTimeout(run, ms); };
  // Some sites put the whole page in one floating layer. It covers nothing when nothing big lies next to it, so your background may show through.
  // It may still be empty or wait behind a loading screen at first, so it gets another look while the page fills up.
  const maybe = new Set(), again1 = () => { for (const el of maybe) { if (!el.isConnected || el.getAttribute('b5g') !== 'b') maybe.delete(el); else if (wholePage(el)) { maybe.delete(el); tree(el, queue); } } if (queue.size) soon(0); };
  const big = (e, w, h) => e.offsetWidth >= innerWidth * w && e.offsetHeight >= innerHeight * h, wholePage = (el) => big(el, 0.95, 0.85) && ![...(el.parentNode?.children || [])].some((e) => e !== el && !SKIP.has(e.tagName) && big(e, 0.5, 0.4) && getComputedStyle(e).visibility !== 'hidden');
  const ground = () => { const h = document.documentElement, b = document.body; if (!b) return; h.setAttribute('b5p', ''); b.setAttribute('b5x', ''); const was = b.getAttribute('b5g'); b.removeAttribute('b5g'); const o = (e) => { const s = getComputedStyle(e); return [read(s.backgroundColor), s.backgroundColor]; }, [cb, sb] = o(b), [ch, sh] = o(h); let c = cb[3] > 0.5 ? cb : ch[3] > 0.5 ? ch : null, s = cb[3] > 0.5 ? sb : ch[3] > 0.5 ? sh : ''; if (!c) { c = /dark/.test(getComputedStyle(h).colorScheme) && matchMedia('(prefers-color-scheme: dark)').matches ? [18, 18, 18, 1] : [255, 255, 255, 1]; }
    // Some pages lay one big sheet over the whole window; then that is the real background.
    let at = b; for (let i = 0; i < 6 && at; i++) { at = [...at.children].slice(0, 12).find((e) => !SKIP.has(e.tagName) && e.offsetWidth >= innerWidth * 0.95 && e.offsetHeight >= innerHeight * 0.9); if (at) { const g = at.getAttribute('b5g'); if (g !== null) { at.setAttribute('b5x', ''); at.removeAttribute('b5g'); } const [x, y] = o(at); if (x[3] > 0.9) { c = x; s = y; } if (g !== null) { at.setAttribute('b5g', g); at.removeAttribute('b5x'); } } }
    h.removeAttribute('b5p'); if (was !== null) b.setAttribute('b5g', was); b.removeAttribute('b5x'); baseColour = s; l0 = light(c); };
  // What the page's own style looks like right now. Only when this changed is everything worked out again.
  const sign = () => { let n = 0; for (const s of [...document.styleSheets, ...document.adoptedStyleSheets]) { try { n += s.disabled ? 0 : 1 + s.cssRules.length; } catch { n += 1000; } } return [n, document.styleSheets.length, baseColour, l0, document.documentElement.className, document.body.className].join('|'); };
  // Pages that keep adding styles would have everything worked out again each time: the longer that took, the longer the next one waits.
  let again = 0; const all = (ms) => { clearTimeout(again); again = setTimeout(() => { if (!live || document.hidden || !document.body) return; const t1 = performance.now(); ground(); const now = sign(); cost += performance.now() - t1; if (now === signed) { if (maybe.size) again1(); soon(0); return; } signed = now; maybe.clear(); fill(); queue = new Set(); tree(document.documentElement, queue); full = t1; cost = performance.now() - t1; if (timer) clearTimeout(timer); run(); }, Math.max(ms, full && full + cost * 8 - performance.now())); };
  // A page that answers every change of ours with one of its own gets a look once a second instead of at once.
  const hits = new WeakMap(), tooOften = (t) => { const now = performance.now(); let h = hits.get(t); if (!h || now - h.at > 3000) hits.set(t, (h = { n: 0, at: now, wait: 0 })); h.at = now; if (++h.n < 60) return false; if (!h.wait) h.wait = setTimeout(() => { h.wait = 0; if (live && t.isConnected !== false) { tree(t.nodeType === 1 ? t : t.host || document.documentElement, queue); soon(0); } }, 1000); return true; };
  const changed = (recs) => { if (!live) return; let small = 0; for (const r of recs) { const near = r.target.nodeType === 1 ? r.target : r.target.host; if (near?.closest?.(EDIT)) continue; if (r.target !== document.body && r.target !== document.documentElement && tooOften(r.target)) continue; if (r.type === 'attributes') { if (r.target === document.body || r.target === document.documentElement) { all(150); continue; } tree(r.target, queue); } else { if (r.addedNodes.length) queue.add(r.target.nodeType === 1 ? r.target : r.target.host || document.documentElement); for (const n of r.addedNodes) if (n.nodeType === 1) { if (n.tagName === 'LINK' || n.tagName === 'STYLE') all(120); else { tree(n, queue); small++; if (n.tagName.includes('-')) setTimeout(() => { if (n.shadowRoot && live) { tree(n, queue); soon(0); } }, 400); } } } } if (hosts.size && !queue.size) calm(); if (!queue.size || document.hidden) return; if (spent < 60 || performance.now() - since > 1000) run(); else soon(spent >= most() ? Math.max(16, since + 1001 - performance.now()) : 16); };
  const watch = (r) => { roots.add(r); obs.observe(r, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-theme'] }); };
  const start = () => { live = true; obs = new MutationObserver(changed); wear(); watch(document); all(0); };
  const stop = () => { live = false; signed = ''; obs.disconnect(); roots.clear(); clearTimeout(timer); timer = 0; queue.clear(); if (key) webFrame.removeInsertedCSS(key); for (const k of extra) webFrame.removeInsertedCSS(k); key = null; extra = []; const l = new Set(); tree(document.documentElement, l); for (const e of l) { for (const n of NAMES) e.removeAttribute(n); e.removeAttribute('b5e'); } };
  start();
  document.addEventListener('DOMContentLoaded', () => live && all(0)); document.addEventListener('load', (e) => { if (live && e.target.tagName === 'LINK') all(30); }, true); addEventListener('load', () => { if (live) { all(60); setTimeout(() => live && all(0), 1800); } }); document.addEventListener('visibilitychange', () => { if (live && !document.hidden) all(0); });
  return (next) => { if (!next) { if (live) stop(); return; } look = next; if (!live) return start(); wear(); all(0); };
}
