// Small helpers shared by every Browser553 page.
const $ = (s, r = document) => r.querySelector(s);
// A middle click on a button or row that opens a page opens it behind this one. Anything else ignores middle clicks.
let behind = false;
const call = (...a) => (behind ? (['newTab', 'go', 'open', 'home', 'reload', 'back', 'forward'].includes(a[0]) ? browser553.call('behind', a[0], a[1]) : Promise.resolve()) : browser553.call(...a));
addEventListener('mousedown', (e) => { if (e.button === 1 && e.target.closest?.('button,a')) e.preventDefault(); });
addEventListener('auxclick', (e) => { const b = e.button === 1 && e.target.closest?.('button,a[href]'); if (!b || b.closest('.tab,.mark,.tabs')) return; e.preventDefault(); if (!b.dataset.opens && !b.matches('.go,.s,.tile,.hit,.chip,.mark,.cell *,#reload,#back,#fwd,#home,#stats,a')) return; behind = true; try { b.click(); } finally { behind = false; } });
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
const ICONS = { file: 'M7 3h7l5 5v13H7zM14 3v5h5', x: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7', reload: 'M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6', stop: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z', pip: 'M21 10V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h4M13 13h8v7h-8z',
  menu: 'M5 7h14M5 12h14M5 17h14', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.800v.1', key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8M11 12l8-8M16 7l3 3',
  down: 'M12 4v11M7 11l5 5 5-5M5 20h14', moon: 'M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500', palette: 'M12 3a9 9 0 1 0 0 18c1.700 0 2-1.200 1.400-2.200-.8-1.400.2-2.800 1.800-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10M7.500 12v.1M10 7.500v.1M15 7.800v.1',
  gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M8 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.500 2', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  sound: 'M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6', mute: 'M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l4.500 4.500', print: 'M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z',
  mask: 'M3 8c3-1.500 6-1.500 9 0 3-1.500 6-1.500 9 0 0 6-2 9-5 9-2 0-3-2-4-2s-2 2-4 2c-3 0-5-3-5-9M7.500 11.500h1.500M15 11.500h1.500', window: 'M4 5h16v14H4zM4 9h16', folder: 'M3 6h6l2 2h10v11H3z', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', tab: 'M4 18V8a2 2 0 0 1 2-2h5l2 3h7v9z', puzzle: 'M5 8h4a2 2 0 1 1 4 0h5v4a2 2 0 1 0 0 4v4H5z', timer: 'M12 6a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15M12 10v4l2.500 1.500M9 3h6M12 3v3', tag: 'M4 12V5a1 1 0 0 1 1-1h7l8 8-8 8zM8.500 8.500v.1', cookie: 'M12 3a9 9 0 1 0 9 9 4 4 0 0 1-4.500-4.500A4 4 0 0 1 12 3M9 9v.1M8 14v.1M13 13v.1M14.500 17v.1', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', onion: 'M12 3c0 3-7 5-7 11a7 7 0 0 0 14 0c0-6-7-8-7-11M12 9c-1 2-3 3-3 6a3 3 0 0 0 6 0c0-3-2-4-3-6', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z', edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', cake: 'M5 20h14v-8H5zM5 15c2 2 3.500 2 5 0s3 2 4.500 0 3 1 4.500 0M12 12V8M12 5v.1',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', book: 'M12 6c-2-1.5-5-2-8-1.500v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-13c-3-.5-6 0-8 1.500zM12 6v13', split: 'M4 5h16v14H4zM12 5v14', chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', dots: 'M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01', brush: 'M4 20c3 0 5-1 5-4a2.500 2.500 0 0 0-5 0c0 2 0 3-1 4zM9 14L19 4l1 1L11 15', note: 'M6 3h12v18H6zM9 3v18M12 8h3M12 12h3', list: 'M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17M11 6h9M11 12h9M11 18h9', calc: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01', swap: 'M4 8h14l-3-3M20 16H6l3 3', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11', mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M6 11a6 6 0 0 0 12 0M12 17v4', text: 'M5 6h14M12 6v13M9 19h6', shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', money: 'M4 12l8-8h8v8l-8 8zM15.500 8.500v.1', ai: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 17v4M17 19h4', out: 'M10 5H5v14h14v-5M13 4h7v7M20 4l-9 9', upload: 'M12 16V5M7 9l5-5 5 5M5 20h14', cam: 'M3 7h12v10H3zM15 11l6-3v8l-6-3', pin: 'M12 21c5-6 7-9 7-12a7 7 0 0 0-14 0c0 3 2 6 7 12M12 9v.1', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', dice: 'M4 4h16v16H4zM8.500 8.500h.01M15.500 15.500h.01M12 12h.01',
  crop: 'M7 2v15h15M2 7h15v15', turnl: 'M4 5v5h5M4.600 14a8 8 0 1 0 1.500-7L4 10', turnr: 'M20 5v5h-5M19.400 14a8 8 0 1 1-1.500-7L20 10', flip: 'M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19', resize: 'M4 4h16v16H4zM9 15l6-6M11 9h4v4', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  cut: 'M6 4a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M6 15a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M8 8l12 9M8 16l12-9', cutin: 'M10 4H6v16h4M11 12h9M16 8l4 4-4 4', cutout: 'M14 4h4v16h-4M13 12H4M8 8l-4 4 4 4', wrap: 'M4 6h16M4 12h13a3 3 0 0 1 0 6h-5M14 15l-3 3 3 3M4 18h4', rowadd: 'M4 4h16v7H4zM12 14v7M8.500 17.500h7', rowdel: 'M4 4h16v7H4zM8 17.500h8', coladd: 'M4 4h7v16H4zM14 12h7M17.500 8.500v7', coldel: 'M4 4h7v16H4zM14 12h7', sortup: 'M5 20V5M2 8l3-3 3 3M12 6h3M12 12h6M12 18h9', sortdown: 'M5 4v15M2 16l3 3 3-3M12 6h9M12 12h6M12 18h3', eye: 'M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7s-7-2-10-7M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  up: 'M12 20V5M6 11l6-6 6 6', lang: 'M4 6h9M8.500 4v2M11 6c-1 4-3.500 6.500-7 8M6 9c1 2.500 3 4.500 5.500 5.500M12 20l4-10 4 10M13.500 17h5', check: 'M5 12.500l4.500 4.500L19 7',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[name]); s.append(p); return s;
}
for (const el of document.querySelectorAll('[data-i]')) el.prepend(icon(el.dataset.i));
// Letters by their place on the keyboard, so shortcuts work in every language.
const keyOf = (e) => { const k = e.key.toLowerCase(), m = /^Key([A-Z])$/.exec(e.code); return k.length === 1 && !/[a-z0-9]/.test(k) && m ? m[1].toLowerCase() : k; };
function favicon(src, name, host, priv) {
  const letter = () => h('span', { className: 'fav letter' }, (String(name || '?').replace(/^www\./, '')[0] || '?'));
  if (!src) return letter();
  // The browser fetches and keeps icons itself, so a site can't stop them from showing.
  if (/^https?:/.test(src)) src = `browser553://icon/${S.iconKey}?u=${encodeURIComponent(src)}${host ? '&h=' + encodeURIComponent(host) : ''}${priv ? '&p=1' : ''}`;
  const img = h('img', { className: 'fav', alt: '', referrerPolicy: 'no-referrer' });
  // Until it works there is a letter, never a broken picture.
  let again = 0, stand = null; img.onerror = () => { if (!stand) { stand = letter(); img.replaceWith(stand); } if (again++ > 1 || !/^browser553:/.test(src)) return; setTimeout(() => { if (stand.isConnected) img.src = src + '&again=' + again; }, again * 3000); }; img.onload = () => { if (stand?.isConnected) stand.replaceWith(img); };
  img.src = src;
  return img;
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
let S = {};
const nightStyle = document.head.appendChild(document.createElement('style'));
const uiStyle = document.head.appendChild(document.createElement('style'));
function useSettings(s) {
  S = s; document.documentElement.style.zoom = location.host === 'ui' || s.uiSize === 100 ? '' : s.uiSize / 100;
  if (uiStyle.textContent !== s.uiCss) uiStyle.textContent = s.uiCss;
  Themes.apply(s);
  if (nightStyle.textContent !== s.nightCSS) nightStyle.textContent = s.nightCSS;
  dispatchEvent(new CustomEvent('settings'));
}
const ready = call('settings').then(useSettings);
browser553.on('settings', useSettings);
// Runs now (once settings are known) and again after every change.
const onSettings = (fn) => { addEventListener('settings', fn); ready.then(fn); };
// Errors from the main process arrive with a technical prefix; people only need the message.
const why = (e) => String((e && e.message) || e).replace(/^.*?Error: /, '');
const size = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1e3) + ' KB');
const span = (s) => { if (!isFinite(s) || s < 0) return ''; s = Math.round(s); return s >= 3600 ? Math.floor(s / 3600) + ' h ' + Math.floor((s % 3600) / 60) + ' min' : s >= 60 ? Math.floor(s / 60) + ' min ' + (s % 60) + ' s' : s + ' s'; };
// Lets pages write "condition && element" without the word "false" showing up.
for (const k of ['replaceChildren', 'append']) for (const P of [Element.prototype, DocumentFragment.prototype]) { const f = P[k]; P[k] = function (...a) { return f.apply(this, a.filter((x) => x !== false && x != null)); }; }
// Small building blocks used by many pages.
const button = (label, fn, cls = '', ic) => h('button', { type: 'button', className: 'btn ' + cls, onclick: fn }, ic && icon(ic), label);
const choose = (opts, value, fn, label) => { const e = h('select', { className: 'field', 'aria-label': label }, opts.map(([v, l]) => h('option', { value: v }, l))); e.value = value; if (fn) e.onchange = () => fn(e.value); return e; };
// A Remove button that says what it frees and asks once more.
function remover(name, bytes, fn) { let t; const b = button('Remove', async () => { if (!b.dataset.y) { b.dataset.y = 1; b.classList.add('bad'); b.replaceChildren(icon('trash'), `Yes, free ${size(bytes)}`); t = setTimeout(calm, 6000); return; } clearTimeout(t); b.disabled = true; b.textContent = 'Removing…'; try { await fn(); tell(`${name} was removed. ${size(bytes)} is free again.`); } catch (e) { calm(); tell(why(e)); } }, 'sm', 'trash'), calm = () => { b.disabled = false; delete b.dataset.y; b.classList.remove('bad'); b.replaceChildren(icon('trash'), 'Remove'); }; b.ariaLabel = 'Remove ' + name; return b; }
// Everything that was downloaded for one tool or for all of them.
function downloaded(pick, after) { const box = h('div', { className: 'kept' }), draw = async () => { const [a, b] = await Promise.all([call('engineKept'), pick ? [] : call('aiKept')]), l = [...a.filter((x) => !pick || pick.includes(x.id)).map((x) => [x, 'engineDrop']), ...b.map((x) => [x, 'aiRemove'])]; box.replaceChildren(...(l.length ? [h('small', { className: 'cap' }, `On this PC: ${size(l.reduce((n, [x]) => n + x.size, 0))}`), ...l.map(([x, cmd]) => h('div', { className: 'keptr', 'data-id': x.id }, h('div', {}, h('b', {}, x.name), h('small', {}, `${size(x.size)}. ${x.say}`)), remover(x.name, x.size, async () => { await call(cmd, x.id); await draw(); after?.(); })))] : pick ? [] : [h('p', { className: 'lead' }, 'Nothing extra was downloaded.')])); }; box.draw = draw; draw().catch(() => {}); return box; }
let tellTimer; const tell = (t) => { $('#tell')?.remove(); document.body.append(h('div', { id: 'tell', role: 'status' }, t)); clearTimeout(tellTimer); tellTimer = setTimeout(() => $('#tell')?.remove(), 3200); };
const sure = (label, ask, fn, cls = 'sm', ic) => { let armed; const rest = () => b.replaceChildren(...(ic ? [icon(ic)] : []), label), b = h('button', { type: 'button', className: 'btn ' + cls }); if (!label) b.title = 'Delete'; rest(); b.onclick = (e) => { e.stopPropagation(); if (armed) { armed = false; rest(); return fn(); } armed = true; b.textContent = ask; setTimeout(() => { armed = false; rest(); }, 3500); }; return b; };
// Drag anything by a handle to reorder a list.
function reorder(box, sel, done) { let drag; box.addEventListener('dragstart', (e) => { drag = e.target.closest?.(sel); if (drag) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('b553/row', '1'); requestAnimationFrame(() => drag?.classList.add('lift')); } }); box.addEventListener('dragover', (e) => { if (!drag) return; e.preventDefault(); const o = e.target.closest?.(sel); if (!o || o === drag || !box.contains(o)) return; const r = o.getBoundingClientRect(), grid = r.width < box.clientWidth * 0.7; const after = grid ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2; o[after ? 'after' : 'before'](drag); }); box.addEventListener('dragend', () => { if (!drag) return; drag.classList.remove('lift'); drag = null; done([...box.querySelectorAll(sel)]); }); }
const many = (n, one, more = one + 's') => n.toLocaleString() + ' ' + (n === 1 ? one : more);
const countryName = (c) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(c); } catch { return c; } }, langName = (c) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(c); } catch { return c; } };
