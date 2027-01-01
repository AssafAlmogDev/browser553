const isTor = location.search === '?tor', isPrivate = isTor || location.search === '?private';
document.body.classList.toggle('tor', isTor);
document.body.classList.toggle('private', isPrivate);
let st = { tabs: [] }, typing = false, sug = [], pick = 0;
const url = $('#url'), list = $('#list'), nodes = new Map();

// ----- tabs: update what changed instead of rebuilding -----
let cardTimer, carded = false;
function tabNode(t) {
  const el = h('div', { className: 'tab new', tabIndex: 0, draggable: true, role: 'tab' });
  el.dataset.id = t.id;
  el.onmousedown = (e) => { if (e.button === 0 && !e.target.closest('button')) call('activate', t.id); if (e.button === 1) e.preventDefault(); };
  el.onauxclick = (e) => { if (e.button === 1) call('closeTab', t.id); };
  el.onkeydown = (e) => { if (e.target !== el) return; if (e.key === 'Enter' || e.key === ' ') call('activate', t.id); if (e.key === 'Delete') call('closeTab', t.id); };
  el.oncontextmenu = (e) => { e.preventDefault(); call('tabMenu', t.id); };
  el.ondragstart = (e) => { e.dataTransfer.setData('browser553/tab', t.id); e.dataTransfer.effectAllowed = 'move'; dragging = t.id; };
  el.ondragend = () => endDrag();
  el.ondragover = (e) => { if (e.dataTransfer.types.includes('browser553/tab')) { e.preventDefault(); el.classList.add('drop'); } };
  el.ondragleave = () => el.classList.remove('drop');
  el.ondrop = (e) => {
    el.classList.remove('drop');
    const id = +e.dataTransfer.getData('browser553/tab'), from = st.tabs.findIndex((x) => x.id === id), to = st.tabs.findIndex((x) => x.id === t.id);
    if (id && from !== to) call('moveTab', id, to > from ? to - 1 : to);
  };
  // Rest on a tab to see what it costs.
  el.onmouseenter = () => { clearTimeout(cardTimer); if (!S.tabCard) return; cardTimer = setTimeout(async () => { const info = await call('tabInfo', t.id), r = el.getBoundingClientRect(); if (!info || !el.matches(':hover') || document.activeElement === url) return; const side = S.tabs === 'side'; call('overlay', 'tabcard', { x: side ? r.right + 6 : Math.min(r.left, innerWidth - 290), y: side ? r.top : r.bottom + 4, width: 280 }, info); carded = true; }, 450); };
  el.onmouseleave = () => { clearTimeout(cardTimer); if (carded) { carded = false; call('overlayHide'); } };
  el.onanimationend = () => el.classList.remove('new');
  el.append(h('span', { className: 'ic' }), h('span', { className: 'n' }), h('button', { className: 'a', onclick: () => call('mute', t.id) }), h('button', { className: 'x', title: 'Close (Ctrl+W)', onclick: () => call('closeTab', t.id) }, icon('stop')));
  return el;
}
// The label in front of a group. Click folds it, right-click shows the rest, and a tab dropped on it joins.
const HUE = { blue: '#4c8dff', green: '#35a66a', yellow: '#d9a514', orange: '#ee7f2d', red: '#e0525a', pink: '#dd5fa5', purple: '#9160e8', grey: '#858b96' }, chips = new Map();
function chipNode(id) {
  const el = h('button', { className: 'grp', role: 'tab' }), now = () => st.groups.find((g) => g.id === id); el.onclick = () => call('groupEdit', id, { folded: !now().folded }); el.ondblclick = (e) => e.stopPropagation(); el.oncontextmenu = (e) => { e.preventDefault(); call('groupMenu', id); }; el.onauxclick = (e) => { if (e.button === 1) e.preventDefault(); };
  el.ondragover = (e) => { if (e.dataTransfer.types.includes('browser553/tab')) { e.preventDefault(); el.classList.add('drop'); } }; el.ondragleave = () => el.classList.remove('drop'); el.ondrop = (e) => { el.classList.remove('drop'); const t = +e.dataTransfer.getData('browser553/tab'); if (t) call('groupTab', t, id); }; return el;
}
function drawTabs() {
  const groups = st.groups || [], order = []; let last = 0; for (const [id, el] of chips) if (!groups.some((g) => g.id === id)) { el.remove(); chips.delete(id); }
  for (const t of st.tabs) { if (t.g && t.g !== last) { let c = chips.get(t.g); if (!c) chips.set(t.g, (c = chipNode(t.g))); order.push(c); const g = groups.find((x) => x.id === t.g), n = st.tabs.filter((x) => x.g === t.g).length; if (g) { c.style.setProperty('--g', HUE[g.color]); c.classList.toggle('folded', g.folded); const text = g.name + (g.folded ? (g.name ? ' ' : '') + n : ''); if (c.textContent !== text) c.textContent = text; c.title = `${g.name || 'Group'}: ${many(n, 'tab')}. Click to ${g.folded ? 'unfold' : 'fold'}, right-click for more`; c.ariaLabel = c.title; } } last = t.g; order.push(t.id); }
  const live = new Set(st.tabs.map((t) => t.id));
  for (const [id, el] of nodes) if (!live.has(id)) { el.remove(); nodes.delete(id); }
  for (const t of st.tabs) if (!nodes.has(t.id)) nodes.set(t.id, tabNode(t));
  order.forEach((x, i) => { const el = typeof x === 'number' ? nodes.get(x) : x; if (list.children[i] !== el) list.insertBefore(el, list.children[i] || null); });
  st.tabs.forEach((t) => {
    const el = nodes.get(t.id), g = t.g && groups.find((x) => x.id === t.g); el.classList.toggle('ing', !!g); if (g) el.style.setProperty('--g', HUE[g.color]); el.hidden = !!g && g.folded && t.id !== st.active;
    const on = t.id === st.active;
    if (on && el.getAttribute('aria-selected') !== 'true') requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
    el.setAttribute('aria-selected', on);
    el.classList.toggle('pinned', t.pinned); el.classList.toggle('asleep', t.asleep); el.classList.toggle('insplit', t.split); el.classList.toggle('isai', !!t.ai);
    const [ic, n, a] = ['.ic', '.n', '.a'].map((q) => $(q, el)), spin = t.waiting || (t.loading && !t.icon && !t.page), key = spin ? 'load' : (t.page || t.icon || '') + '|' + (t.host || t.title)[0]; el.classList.toggle('loading', !!t.loading);
    if (ic.dataset.k !== key) { ic.dataset.k = key; ic.replaceChildren(spin ? h('span', { className: 'spin' }) : t.page ? h('span', { className: 'fav own' }, icon(PAGE[t.page] || 'window')) : favicon(t.icon, t.host || t.title, t.priv ? '' : t.host, t.priv)); ic.style.display = 'grid'; }
    if (n.textContent !== t.title) n.textContent = t.title; if (t.priv && !el.classList.contains('priv')) { el.classList.add('priv'); n.before(h('span', { className: 'pv', title: 'Private tab' }, icon('mask'))); }
    el.setAttribute('aria-label', t.title + (t.asleep ? ' (sleeping)' : ''));
    const snd = t.muted ? 'mute' : t.audible ? 'sound' : '';
    if (a.dataset.k !== snd) { a.dataset.k = snd; a.hidden = !snd; a.title = t.muted ? 'Unmute' : 'Mute'; a.replaceChildren(...(snd ? [icon(snd)] : [])); }
  });
}
function pretty(u) { try { const x = new URL(u);
  const a = st.site; if (a && a.alias && a.show && x.origin === a.origin) { const base = new URL(a.url).pathname.replace(/\/$/, ''), rest = a.scope === 'site' ? x.pathname : x.pathname.slice(base.length); return a.alias + (a.scope === 'page' || (rest === '/' || rest === '') && !x.search ? '' : decodeURI(rest + x.search + x.hash)); } return /^https?:$/.test(x.protocol) ? decodeURI((x.protocol === 'http:' ? 'http://' : '') + x.host + (x.pathname === '/' && !x.search ? '' : x.pathname + x.search + x.hash)) : u; } catch { return u; } }
function draw(s) {
  if (hold) { st = s; return; }
  const last = st.active, moved = s.active !== st.active || s.url !== st.url;
  st = s;
  drawTabs();
  if (moved && !(typing && s.active === last && document.activeElement === url)) { typing = false; url.value = pretty(s.url); }
  $('#back').disabled = !s.back; $('#fwd').disabled = !s.forward;
  const r = $('#reload'), k = s.loading ? 'stop' : 'reload';
  if (r.dataset.k !== k) { r.dataset.k = k; r.replaceChildren(icon(k)); r.title = s.loading ? 'Stop' : 'Reload (Ctrl+R)'; }
  const web = /^https?:/.test(s.url), si = $('#site'), sk = !web ? 'search' : s.url.startsWith('https:') && !s.unsure ? 'lock' : 'info';
  if (si.dataset.k !== sk) { si.dataset.k = sk; si.replaceChildren(icon(sk)); }
  $('#star').classList.toggle('on', s.marked); $('#star').hidden = !web || s.internal; $('#key').hidden = !s.login; $('#pip').disabled = s.internal;
  const z = $('#zoomchip'); z.hidden = s.zoom === 100; z.textContent = s.zoom + '%';
  const nm = $('#named'); const fresh = s.internal && !s.url; nm.hidden = !fresh && (!web || s.internal); nm.title = fresh ? 'Give a website, program or file its own address' : 'Remember this site';  nm.classList.toggle('on', !!s.site); if (nm.dataset.k !== (s.site ? s.site.name : '')) { nm.dataset.k = s.site ? s.site.name : ''; nm.replaceChildren(icon('tag'), ...(s.site ? [s.site.name.slice(0, 18)] : [])); }
  $('#sound').classList.toggle('on', s.sound); $('#prog').hidden = !s.loading || !S.progress; $('#prog').classList.toggle('wait', !!s.waiting);
  $('#read').hidden = !S.buttons.reader || !web || s.internal; $('#split').classList.toggle('on2', !!s.panes); $('#cookie').hidden = !S.buttons.cookie || !web || s.internal; $('#shield').hidden = !S.buttons.shield || !web || s.internal; $('#shield').classList.toggle('noads', !!s.noads); $('#shield').title = s.noads ? 'Ad blocker (off here)' : 'Ad blocker'; $('#translate').hidden = !web || s.internal || (!S.buttons.translate && !s.translated); $('#translate').classList.toggle('on2', !!s.translated); $('#aiside').classList.toggle('on2', !!s.aiside); if ($('#aicol').hidden !== !s.aiside) { $('#aicol').hidden = !s.aiside; document.body.classList.toggle('aion', !!s.aiside); requestAnimationFrame(report); } $('#star').hidden ||= !S.buttons.star; $('#named').hidden ||= !S.buttons.named; drawPanes(s.panes);
  const ai = $('#ai'), ak = JSON.stringify([s.ai, s.ai && s.ai.tab === s.active]); if (ai.dataset.k !== ak) { ai.dataset.k = ak; ai.hidden = !s.ai; if (s.ai) { const y = s.ai.state, b = (l, v, m) => h('button', { className: 'btn' + (m ? ' main' : ''), onclick: () => call('aiDrive', v) }, l); ai.className = y; ai.replaceChildren(icon('ai'), h('span', {}, y === 'seat' ? 'This window is for your AI. Use another window yourself.' : y === 'you' ? 'You’re in control. The AI is waiting.' : y === 'paused' ? 'The AI is paused.' : 'AI: ' + (s.ai.what || 'Thinking')), ...[s.ai.tab && s.ai.tab !== s.active && s.tabs.some((t) => t.id === s.ai.tab) && h('button', { className: 'btn', onclick: () => call('aiWatch') }, 'Watch'), y === 'running' && b('Pause', 'paused'), y === 'running' && b('Take over', 'you', true), y !== 'running' && y !== 'seat' && b('Give it back', 'running', true), s.ai.seat && h('button', { className: 'btn', onclick: () => { call('mcpSeat', 'copy'); } }, 'Copy the prompt'), b(s.ai.seat ? 'Take the window back' : 'Stop AI', 'stop')].filter(Boolean)); } }
  const b = $('#bars'), bk = s.bars.map((x) => x.id).join();
  if (b.dataset.k !== bk) { b.dataset.k = bk; b.replaceChildren(...s.bars.map((q) => h('div', { className: 'ask' }, h('span', {}, q.text), ...q.actions.map((a, i) => h('button', { className: 'btn' + (i ? '' : ' main'), onclick: () => call('answer', q.id, a) }, a))))); }
}
browser553.on('state', draw);

// ----- address box -----
const hideSug = () => { if (sug.length) { sug = []; call('overlayHide'); } };
function showSug() {
  const r = $('#omni').getBoundingClientRect();
  call('overlay', 'suggest', { x: r.left, y: r.bottom + 4, width: r.width }, { items: sug, pick });
}
url.onfocus = () => setTimeout(() => { if (!typing) { if (st.url) url.value = st.url; url.select(); } });
url.onblur = () => { setTimeout(() => { if (document.activeElement !== url) { typing = false; url.value = pretty(st.url); hideSug(); } }, 180); };
// Finishes a recognised site's name while you type.
function complete(e) {
  if (!e || !/^insert/.test(e.inputType || '') || url.selectionStart !== url.value.length) return;
  const q = url.value.toLowerCase(); if (!q || /\s/.test(q)) return;
  for (const x of S.sites) if (x.complete) for (const name of x.app ? [x.alias] : [x.alias, new URL(x.url).host.replace(/^www\./, '')]) if (name && name.startsWith(q) && name !== q) { const n = url.value.length; url.value += name.slice(n); url.setSelectionRange(n, url.value.length); return; }
}
url.oninput = async (e) => {
  typing = true; complete(e);
  const q = url.value, r = await call('suggest', q);
  if (q !== url.value || document.activeElement !== url) return;
  if (!r.length) return hideSug();
  sug = r; pick = 0; showSug();
};
const use = (x, text) => { typing = false; sug = []; url.blur(); if (x && x.kind === 'tab') { call('overlayHide'); call('activate', x.id); } else call('go', x ? x.url : text); };
url.onkeydown = (e) => {
  if (e.key === 'Enter' && url.value.trim()) { const x = pick > 0 ? sug[pick] : null; use(x, url.value); }
  else if (e.key === 'Escape') { typing = false; hideSug(); url.value = st.url; url.select(); }
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && sug.length) { e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : -1) + sug.length) % sug.length; showSug(); }
};
browser553.on('overlay-hidden', () => { sug = []; });
browser553.on('focus-omnibox', () => { url.focus(); url.select(); });

// ----- buttons -----
$('#new').onclick = () => call('newTab');
$('#back').onclick = () => call('back'); $('#fwd').onclick = () => call('forward'); $('#reload').onclick = () => call('reload');
$('#star').onclick = () => call('bookmark'); $('#pip').onclick = () => call('pip'); $('#key').onclick = () => call('fill'); $('#site').onclick = () => (st.url ? call('siteMenu') : pop('engine'));
$('#dl').onclick = () => call('open', 'library/#downloads');
// Small panels: which button they hang from, and how wide they are.
const POPS = { translate: ['#translate', 320], update: ['#menu', 480], detect: ['#menu', 400], shot: ['#menu', 420], group: ['#list', 290],  palette: ['#omni', 640], upload: ['#omni', 600], share: ['#omni', 720], cookies: ['#cookie', 440], ads: ['#shield', 400], tools: ['#tools', 372], split: ['#split', 300], ring: ['#clock', 360], say: ['#menu', 340], panel: ['#menu', 320], exts: ['#puzzle', 360], mixer: ['#sound', 340], time: ['#clock', 370], site: ['#named', 350], zoom: ['#zoomchip', 268], engine: ['#site', 260] };
function pop(kind, data) {
  const [sel, w] = POPS[kind], b = kind === 'group' && chips.get(data?.id) ? chips.get(data.id) : $(sel).hidden ? (kind === 'tools' || kind === 'time' || kind === 'mixer' || kind === 'ring' || kind === 'say' ? $('#menu') : $('#omni')) : $(sel), r = b.getBoundingClientRect(), width = Math.min(w, innerWidth - 16);
  call('overlay', kind, { x: kind === 'palette' || kind === 'upload' || kind === 'share' ? Math.round((innerWidth - width) / 2) : Math.max(8, Math.min(kind === 'engine' || kind === 'group' ? r.left : r.right - width, innerWidth - width - 8)), y: r.bottom + 5, width }, { isPrivate, ...data });
}
for (const [kind, id] of [['panel', '#menu'], ['exts', '#puzzle'], ['mixer', '#sound'], ['time', '#clock'], ['site', '#named'], ['cookies', '#cookie'], ['ads', '#shield'], ['zoom', '#zoomchip'], ['tools', '#tools'], ['palette', '#palette']]) $(id).onclick = () => pop(kind, kind === 'zoom' ? { percent: st.zoom } : null);
browser553.on('flash', (q) => { const e = $(q); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 2600); });
browser553.on('pop', ({ kind, data }) => pop(kind, data));
addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); call('zoom', e.deltaY < 0 ? 1 : -1); } }, { passive: false });
$('#aiside').onclick = () => call('aiSide'); $('#translate').onclick = async () => (st.translated ? pop('translate', await call('translateInfo')) : call('translateFlip')); $('#translate').oncontextmenu = async (e) => { e.preventDefault(); pop('translate', await call('translateInfo')); };
$('#aigrip').onpointerdown = (e) => { const g = e.currentTarget, x = e.clientX, was = S.aiSideWidth, d = document.documentElement; g.setPointerCapture(e.pointerId); let w = was; g.onpointermove = (m) => { w = Math.max(300, Math.min(900, innerWidth - 360, was + (x - m.clientX))); d.style.setProperty('--aiw', w + 'px'); report(); }; g.onpointerup = g.onpointercancel = () => { g.onpointermove = g.onpointerup = g.onpointercancel = null; call('save', { aiSideWidth: Math.round(w) }); }; };
$('#split').onclick = () => (st.panes ? pop('split', { mode: st.panes.mode, n: st.panes.list.length }) : call('split')); $('#home').onclick = () => call('home'); $('#stats').onclick = () => call('open', 'stats/'); $('#mask').onclick = () => call('newWindow', true); $('#read').onclick = () => call('reader');
// A sound and a small card, so a timer is noticed even when notifications are muted.
browser553.on('ring', (r) => {
  pop('ring', r); if (r.sound) playRing(S.ringSound, S.ringVolume);
  $('#clock').classList.add('on'); setTimeout(() => $('#clock').classList.remove('on'), 60000);
});
$('#tabs').ondblclick = (e) => { if (e.target.id === 'tabs' || e.target.id === 'list') ({ new: () => call('newTab'), max: () => call('maximize'), reopen: () => call('reopenTab'), none: () => {} })[S.tabDouble](); };
$('#list').onwheel = (e) => { if (S.tabWheel && S.tabs === 'top' && e.ctrlKey === false && Math.abs(e.deltaY) > 40) { const i = st.tabs.findIndex((t) => t.id === st.active) + (e.deltaY > 0 ? 1 : -1); if (st.tabs[i]) call('activate', st.tabs[i].id); } };

// ----- split screen -----
const PAGE = { settings: 'gear', library: 'folder', themes: 'palette', import: 'box', time: 'clock', torrent: 'down', tor: 'onion', view: 'window', newtab: 'plus', welcome: 'star', error: 'info', reader: 'book', note: 'note', list: 'list', paint: 'brush', tool: 'dots', stats: 'chip', ai: 'ai', write: 'text', prices: 'money', away: 'out' };
let dragging = 0, zones = false;
function drawPanes(p) {
  const box = $('#panes'); box.replaceChildren(); if (!p) return; const r0 = $('#slot').getBoundingClientRect(), on = p.list.find((x) => x.id === st.active);
  if (on) box.append(h('i', { className: 'pane', style: { left: on.x - r0.x + 'px', top: on.y - r0.y + 'px', width: on.width + 'px', height: on.height + 'px' } }));
  const n = p.list.length, bar = (x, y, w, hh, across, key, i) => { const e = h('i', { className: 'grab ' + (across ? 'v' : 'h'), title: 'Drag to resize, double-click to even out', style: { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' } }); e.ondblclick = () => call('splitMode', null, p.a.map(() => 1), [1, 1]);
    e.onpointerdown = (ev) => { e.setPointerCapture(ev.pointerId); const from = across ? ev.clientX : ev.clientY, was = [...p[key]], total = was.reduce((s, v) => s + v, 0), len = across ? r0.width : r0.height; let last = 0;
      e.onpointermove = (m) => { if (Date.now() - last < 16) return; last = Date.now(); let d = (((across ? m.clientX : m.clientY) - from) / len) * total; const min = total * 0.12; d = Math.max(min - was[i], Math.min(was[i + 1] - min, d)); const next = [...was]; next[i] += d; next[i + 1] -= d; hold = true; call('splitMode', null, key === 'a' ? next : p.a, key === 'b' ? next : p.b); e.style[across ? 'left' : 'top'] = (across ? x : y) + (d / total) * len + 'px'; }; e.onpointerup = e.onpointercancel = () => { e.onpointermove = null; hold = false; draw(st); }; }; box.append(e); };
  const g = S.splitGap, L = p.list.map((x) => ({ x: x.x - r0.x, y: x.y - r0.y, w: x.width, h: x.height })), mode = n === 2 && p.mode === 'main' ? 'row' : p.mode;
  if (mode === 'row') L.slice(0, -1).forEach((q, i) => bar(q.x + q.w, 0, g, q.h, true, 'a', i)); else if (mode === 'col') L.slice(0, -1).forEach((q, i) => bar(0, q.y + q.h, q.w, g, false, 'a', i));
  else if (mode === 'main') { bar(L[0].w, 0, g, L[0].h, true, 'b', 0); L.slice(1, -1).forEach((q, i) => bar(q.x, q.y + q.h, q.w, g, false, 'a', i + 1)); } else { bar(L[0].w, 0, g, n > 2 ? L[0].h : L[0].h, true, 'a', 0); if (n > 3) bar(L[2].w, L[2].y, g, L[2].h, true, 'a', 0); if (n > 2) bar(0, L[0].h, r0.width, g, false, 'b', 0); }
}
let hold = false;
// Drag a tab down into the page to choose where it goes.
document.addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('browser553/tab')) return;
  if (!zones && st.tabs.length > 1 && dragging && dragging !== st.active && !e.target.closest('#tabs')) { zones = true; call('tabDrag', true); $('#zones').hidden = false; } if (zones) e.preventDefault();
});
function endDrag() { dragging = 0; if (!zones) return; zones = false; $('#zones').hidden = true; call('tabDrag', false); }
for (const [where, label] of [['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']]) { const z = h('div', { className: 'zone ' + where }, label); z.ondragenter = z.ondragover = (e) => { e.preventDefault(); z.classList.add('hot'); }; z.ondragleave = () => z.classList.remove('hot'); z.ondrop = async (e) => { e.preventDefault(); z.classList.remove('hot'); const id = +e.dataTransfer.getData('browser553/tab'); endDrag(); await call('split', id, where); }; $('#zones').append(z); }
// Files and links dropped anywhere on the toolbar open in tabs, also on the empty strip next to them.
const root = document.documentElement; let armed = false, dropT;
document.addEventListener('pointermove', (e) => { if (armed || e.buttons) return; const side = document.body.classList.contains('side'), r = $(side ? '#bar' : '#tabs').getBoundingClientRect(); armed = true; root.classList.add('arm'); const z = +getComputedStyle(root).zoom || 1; call('stripLeft', { x: r.x * z, y: 0, w: innerWidth * z, h: (side ? r.bottom : $('#bar').getBoundingClientRect().bottom) * z }).finally(() => { armed = false; root.classList.remove('arm'); }); });
const outside = (e) => { const t = e.dataTransfer.types; return !t.includes('browser553/tab') && (t.includes('Files') || (t.includes('text/uri-list') && !e.target.closest('input'))); };
document.addEventListener('dragover', (e) => { if (!outside(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = t_effect(e); root.classList.add('filedrop'); clearTimeout(dropT); dropT = setTimeout(() => root.classList.remove('filedrop'), 250); });
const t_effect = (e) => (/copy|all|uninit/i.test(e.dataTransfer.effectAllowed) ? 'copy' : /link/i.test(e.dataTransfer.effectAllowed) ? 'link' : 'move');
document.addEventListener('drop', async (e) => {
  if (!outside(e)) return; e.preventDefault(); root.classList.remove('filedrop'); const files = [...e.dataTransfer.files], links = e.dataTransfer.getData('text/uri-list').split(/\r?\n/).filter((u) => /^https?:/i.test(u)), l = files.map((f) => browser553.pathOf(f)).filter(Boolean);
  if (l.length) return call('filesDropped', l); if (files.length && !links.length) { for (const f of files) try { await call('bytesDropped', f.name, new Uint8Array(await f.arrayBuffer())); } catch {} return; } if (links.length) call('linksDropped', links);
});

// ----- bookmarks bar -----
let marks = [];
function drawMarks() {
  const bar = $('#marks'), folders = [...new Set(marks.filter((b) => b.folder).map((b) => b.folder.split(' / ')[0]))];
  bar.hidden = !S.bookmarksBar || !marks.length;
  if (bar.hidden) return bar.replaceChildren();
  bar.replaceChildren(...marks.filter((b) => !b.folder).slice(0, 40).map((b) => h('button', { className: 'mark', title: b.title + '\n' + b.url, onclick: () => call('go', b.url), onauxclick: (e) => { if (e.button === 1) call('behind', 'newTab', b.url); } }, favicon(b.icon, hostOf(b.url)), h('span', {}, b.title || hostOf(b.url)))),
    ...folders.map((f) => h('button', { className: 'mark', onclick: () => call('folderMenu', f) }, icon('folder'), h('span', {}, f))));
}
browser553.on('bookmarks', (b) => { marks = b; drawMarks(); });

// ----- downloads, find, messages -----
function drawDl(l) {
  const b = $('#dl'), busy = l.filter((d) => d.state === 'progressing');
  b.hidden = !l.length || !S.buttons.dl; b.classList.toggle('busy', busy.length > 0);
  const total = busy.reduce((n, d) => n + d.total, 0), got = busy.reduce((n, d) => n + d.got, 0);
  b.style.setProperty('--p', (total ? (got / total) * 100 : 25) + '%');
}
browser553.on('downloads', drawDl);
const ft = $('#ft'), doFind = (o) => call('find', ft.value, o);
const closeFind = () => { $('#find').hidden = true; call('findStop'); };
browser553.on('find', () => { $('#find').hidden = false; ft.focus(); ft.select(); if (ft.value) doFind(); });
browser553.on('found', (r) => { $('#fc').textContent = r.of ? `${r.n} of ${r.of}` : 'No match'; });
ft.oninput = () => { if (!ft.value) $('#fc').textContent = ''; doFind(); };
ft.onkeydown = (e) => { if (e.key === 'Enter') doFind({ forward: !e.shiftKey, findNext: false }); if (e.key === 'Escape') closeFind(); };
$('#fn').onclick = () => doFind({ forward: true, findNext: false }); $('#fp').onclick = () => doFind({ forward: false, findNext: false }); $('#fx').onclick = closeFind;
let toastTimer;
browser553.on('toast', (text) => { $('#toast')?.remove(); document.body.append(h('div', { id: 'toast', role: 'status' }, text)); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast')?.remove(), 3200); });

// ----- layout: tell the main process where the page goes -----
const slot = $('#slot');
const report = () => { const r = slot.getBoundingClientRect(); call('slot', { x: r.x, y: r.y, width: r.width, height: r.height }); const a = $('#aicol'); if (!a.hidden) { const q = a.getBoundingClientRect(); call('aiSlot', { x: q.x + 8, y: q.y, width: q.width - 8, height: q.height }); } };
new ResizeObserver(report).observe(slot); new ResizeObserver(report).observe(document.body);
onSettings(() => { const b = document.body, d = document.documentElement; b.classList.toggle('side', S.tabs === 'side'); drawMarks(); d.style.setProperty('--tabw', S.tabWidth + 'px'); d.style.setProperty('--sidew', S.sideWidth + 'px'); d.dataset.close = S.tabClose; d.dataset.icons = S.tabIconsOnly; for (const [k, on] of Object.entries(S.buttons)) if ($('#' + k) && !['star', 'cookie', 'shield', 'named', 'reader', 'dl', 'translate'].includes(k)) $('#' + k).hidden = !on || (isPrivate && (k === 'puzzle' || k === 'aiside')); d.style.setProperty('--aiw', S.aiSideWidth + 'px'); if (st.tabs.length) draw(st); requestAnimationFrame(report); });

(async () => {
  await ready;
  marks = await call('bookmarks'); drawMarks(); draw(await call('state')); report(); drawDl(await call('downloads'));
  if (!st.url) url.focus();
  if (!isPrivate && window.customElements.get('browser-action-list')) {
    const el = document.createElement('browser-action-list');
    el.setAttribute('partition', 'persist:browser553'); el.setAttribute('alignment', 'bottom left');
    $('#exts').append(el);
    const look = el.shadowRoot.appendChild(h('style')); let pipId;
    // Hidden extensions keep working; only their button is gone. Ours already has a toolbar button.
    const hide = () => { look.textContent = [pipId, ...S.hiddenExts].filter(Boolean).map((id) => `[id="${id}"]{display:none}`).join(''); };
    onSettings(hide);
    const find = async () => { pipId = await call('pipId'); if (!pipId) return setTimeout(find, 1000); hide(); }; find();
    browser553.on('ext-open', (id) => {
      const b = el.shadowRoot.querySelector(`[id="${id}"]`); if (!b) return;
      const r = $('#puzzle').getBoundingClientRect(); // open hidden ones from the puzzle button
      if (getComputedStyle(b).display === 'none') b.getBoundingClientRect = () => r; else delete b.getBoundingClientRect;
      b.click();
    });
  }
})();
