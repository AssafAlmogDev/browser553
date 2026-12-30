const box = $('#box');
// scrollHeight, because the visible height is limited by the overlay's current size.
const fit = () => call('overlaySize', box.scrollHeight + 2);
new ResizeObserver(fit).observe(box);
const kinds = { search: 'search', go: 'window', tab: 'tab', bookmark: 'star', history: 'clock', site: 'tag' };
function suggest({ items, pick }) {
  box.className = '';
  box.replaceChildren(...items.map((x, i) => h('button', { className: 's' + (i === pick ? ' on' : ''), tabIndex: -1, onmousedown: (e) => { e.preventDefault(); if (x.kind === 'tab') call('activate', x.id); else call('go', x.url); } },
    x.icon ? favicon(x.icon, hostOf(x.url)) : icon(kinds[x.kind]), h('span', { className: 'n' }, x.title || hostOf(x.url)),
    h('span', { className: 'u' }, x.kind === 'search' ? x.note : x.kind === 'tab' ? 'Switch to this tab' : x.kind === 'go' ? '' : x.kind === 'site' ? x.note || hostOf(x.url) : hostOf(x.url)))));
}
async function panel({ isPrivate }) {
  box.className = 'panel';
  const n = S.night, tile = (i, label, fn) => h('button', { className: 'tile', onclick: fn }, icon(i), label);
  const open = (p) => () => call('open', p);
  const mem = h('span', {}, '');
  const slider = h('input', { type: 'range', min: 5, max: 85, value: n.level, 'aria-label': 'How dark night mode is' });
  slider.oninput = () => call('save', { night: { on: true, level: +slider.value } });
  const sw = h('input', { type: 'checkbox', className: 'switch', id: 'night', checked: S.nightNow });
  // Turning it off by hand also stops the schedule, or it would switch straight back on.
  sw.onchange = () => call('save', { night: { on: sw.checked, ...(!sw.checked && S.night.auto ? { auto: false } : {}) } });
  box.replaceChildren(
    h('div', { className: 'card' }, h('div', { className: 'line' }, icon('moon'), h('b', {}, 'Night mode'), sw), slider),
    h('div', { className: 'card' }, ...[['clock', 'Keep history', () => S.historyDays !== 0, (v) => call('keepHistory', v)], ['cookie', 'Keep cookies after closing', () => !S.cookiesForgetAll, (v) => call('save', { cookiesForgetAll: !v })], ['mask', 'Really private', () => !!S.privateWas, (v) => call('reallyPrivate', v)]].map(([i, l, on, f]) => { const e = h('input', { type: 'checkbox', className: 'switch', checked: on(), 'aria-label': l, onchange: () => f(e.checked) }); e.sync = () => { e.checked = on(); }; e.dataset.sync = ''; return h('div', { className: 'line' }, icon(i), h('b', {}, l), e); })),
    h('div', { className: 'tiles' }, tile('palette', 'Themes', open('themes/')), tile('gear', 'Settings', open('settings/')), tile('pip', 'Pop out', () => call('pip')),
      tile('clock', 'History', open('library/#history')), tile('star', 'Bookmarks', open('library/#bookmarks')), tile('down', 'Downloads', open('library/#downloads')),
      tile('puzzle', 'Extensions', open('library/#extensions')), tile('shield', 'Permissions', open('library/#permissions')), tile('book', 'Clean reading', () => call('reader')), tile('dots', 'Tools', () => toolsBox()), tile('key', 'Passwords', open('library/#passwords')), tile('box', 'Import', open('import/')),
      tile('window', 'New window', () => call('newWindow', false)), tile('mask', 'Private', () => call('newWindow', true)), tile('onion', 'Tor window', () => call('newWindow', 'tor')), tile('cookie', 'Cookies', open('library/#cookies')), tile('down', 'Torrents', open('torrent/')), tile('print', 'Print', () => call('print'))),
    h('div', { className: 'foot' }, mem, h('button', { onclick: async () => { const k = await call('sleepAll'); mem.textContent = k ? `${k} tab${k > 1 ? 's' : ''} asleep` : 'Nothing to put to sleep'; } }, 'Sleep other tabs')));
  fit();
  call('memory').then((m) => { mem.textContent = `Using ${m} MB`; });
}
const title = (t, ...more) => h('div', { className: 'head' }, h('h3', {}, t), ...more);
let leave, stopLive = () => {};
function zoomBox({ percent }) {
  box.className = 'panel zoom';
  const show = h('b', {}, percent + '%'), z = (d) => async () => { show.textContent = (await call('zoom', d)) + '%'; };
  const go = () => { clearTimeout(leave); leave = setTimeout(() => { if (box.matches(':hover')) return go(); if (box.classList.contains('zoom')) call('overlayHide'); }, 2200); };
  const jump = h('select', { className: 'field', 'aria-label': 'Zoom level' }, [50, 75, 90, 100, 110, 125, 150, 175, 200, 300].map((p) => h('option', { value: p }, p + '%')));
  if (![...jump.options].some((x) => +x.value === percent)) jump.append(h('option', { value: percent }, percent + '%'));
  jump.value = percent; jump.onchange = () => call('zoom', { to: +jump.value });
  box.replaceChildren(h('div', { className: 'line' }, h('button', { className: 'z', title: 'Smaller', onclick: z(-1) }, '−'), jump, h('button', { className: 'z', title: 'Bigger', onclick: z(1) }, '+'), h('button', { className: 'btn sm', onclick: z(0), disabled: percent === 100 }, 'Reset')));
  go();
}
async function exts() {
  box.className = 'panel';
  const l = await call('extensions');
  const open = (x) => () => call('newTab', `chrome-extension://${x.id}/${x.options}`);
  box.replaceChildren(title('Extensions', h('button', { className: 'btn sm', onclick: () => call('newTab', 'https://chromewebstore.google.com/') }, 'Get more')),
    ...(l.length ? l : []).map((x) => {
      const on = h('input', { type: 'checkbox', className: 'switch', checked: x.on, 'aria-label': 'Turn on ' + x.name });
      on.onchange = async () => { on.disabled = true; if (x.builtin) await call('save', { pipButton: on.checked }); else await call('extensionOn', x.id, on.checked); exts(); };
      const pic = h('img', { className: 'fav', alt: '' }); pic.onerror = () => pic.replaceWith(icon('puzzle')); pic.src = x.icon || '';
      return h('div', { className: 'ext' + (x.on ? '' : ' off') }, x.icon ? pic : icon('puzzle'), h('button', { className: 'nm', disabled: !x.on || !x.action || x.builtin, title: 'Open', onclick: () => call('extensionOpen', x.id) }, x.name),
        x.on && x.action && !x.builtin && h('button', { className: 'eye' + (x.shown ? ' on' : ''), title: x.shown ? 'Hide from toolbar' : 'Show in toolbar', ariaPressed: String(x.shown), onclick: async () => { await call('extensionShow', x.id, !x.shown); exts(); } }, icon('star')),
        !x.builtin && h('button', { className: 'eye', title: 'Remove', onclick: async (e) => { const b = e.currentTarget; if (!b.armed) { b.armed = true; b.classList.add('ask2'); b.textContent = 'Remove?'; setTimeout(() => { if (b.isConnected) { b.armed = false; b.classList.remove('ask2'); b.replaceChildren(icon('trash')); } }, 3000); return; } await call('extensionRemove', x.id); exts(); } }, icon('trash')),
        x.on && x.options && h('button', { className: 'eye', title: 'Options', onclick: open(x) }, icon('gear')), on);
    }), h('div', { className: 'acts' }, h('button', { className: 'btn sm', onclick: () => call('extensionAdd').then((r) => r && call('open', 'library/#extensions')).catch(() => call('open', 'library/#extensions')) }, 'Add from folder'), h('button', { className: 'btn sm', onclick: () => call('open', 'library/#extensions') }, 'Manage')));
}
async function mixer() {
  box.className = 'panel';
  const l = await call('mixer');
  box.replaceChildren(title('Sound mixer', l.length > 1 && h('button', { className: 'btn sm', onclick: async () => { const quiet = l.some((t) => !t.muted); await Promise.all(l.map((t) => call('muteAny', t.id, quiet))); mixer(); } }, l.some((t) => !t.muted) ? 'Mute all' : 'Unmute all')),
    ...(l.length ? l.map((t) => {
      const pct = h('small', {}, Math.round(t.volume * 100) + '%'), r = h('input', { type: 'range', min: 0, max: 100, value: Math.round(t.volume * 100), 'aria-label': 'Volume of ' + t.title });
      r.oninput = () => { pct.textContent = r.value + '%'; call('volume', t.id, r.value / 100); };
      return h('div', { className: 'mix' }, h('button', { className: 'line nm', title: 'Go to tab', onclick: () => call('goTab', t.id) }, favicon(t.icon, hostOf(t.url) || t.title), h('span', {}, t.title)), h('div', { className: 'line' }, h('button', { className: 'eye on', title: t.muted ? 'Unmute' : 'Mute', onclick: async () => { await call('muteAny', t.id, !t.muted); mixer(); } }, icon(t.muted ? 'mute' : 'sound')), r, pct));
    }) : [h('p', { className: 'none' }, 'Tabs that play sound show up here.')]));
}
async function site() {
  box.className = 'panel';
  const x = await call('siteHere'); if (!x) return call('overlayHide'); if (x.fresh) return freshSite(x.site);
  const s = x.site || {}, here = new URL(x.url), start = s.url || x.url, name = h('input', { className: 'field', maxLength: 60, value: s.name || (x.title || hostOf(x.url)).slice(0, 60) }), alias = h('input', { className: 'field', value: s.alias || '', placeholder: 'coolthing.com or cool/mail', spellcheck: false }), url = h('input', { className: 'field', value: start, spellcheck: false });
  let scope = s.scope || 'site', sure = false; const note = h('p', { className: 'bad', role: 'status' }), what = h('small', { className: 'say' }), tick = (on, l) => { const e = h('input', { type: 'checkbox', className: 'check', checked: on }); return [e, h('label', { className: 'ck' }, e, l)]; };
  const [comp, a] = tick(s.complete !== false, 'Finish it when I type'), [show, b] = tick(s.show !== false, 'Show my name in the address box'), [query, c] = tick(s.query !== false, 'Keep the part after ?'), [mute, d] = tick(!!s.mute, 'Always mute');
  const zoom = choose([[0, 'Normal zoom'], ...[50, 75, 90, 110, 125, 150, 175, 200].map((p) => [p, p + '%'])], s.zoom || 0, null, 'Zoom');
  const parts = here.pathname.split('/').filter(Boolean), sayIt = () => { const n = alias.value.trim() || 'your name'; let u; try { u = new URL(url.value); } catch { what.textContent = ''; return; } what.textContent = { site: `${n} opens this address, and ${n}/abc opens ${u.host}/abc`, path: `Only for pages under ${u.host}${u.pathname}. ${n}/abc opens what is inside`, page: `Only this exact page, nothing else on ${u.host}` }[scope]; c.hidden = !u.search; };
  const seg = h('div', { className: 'seg', role: 'group' }, [['site', 'Whole site'], ['path', 'This part'], ['page', 'Just this page']].map(([k, l]) => h('button', { type: 'button', ariaPressed: String(k === scope), onclick: (e) => { scope = k; for (const y of seg.children) y.ariaPressed = String(y === e.target); if (!s.id) url.value = k === 'site' ? here.origin + '/' : k === 'path' ? here.origin + '/' + parts.slice(0, Math.max(1, parts.length - 1)).join('/') : x.url; sayIt(); } }, l)));
  if (!s.id) url.value = here.origin + '/';
  // Pick how much of the address after the / to keep.
  const cut = parts.length > 0 && h('div', { className: 'chips' }, [here.origin + '/', ...parts.map((_p, i) => here.origin + '/' + parts.slice(0, i + 1).join('/'))].slice(0, 6).map((u, i) => h('button', { type: 'button', className: 'chip', title: u, onclick: () => { url.value = u; sayIt(); } }, i ? '/' + decodeURIComponent(parts[i - 1]).slice(0, 18) : here.host)));
  for (const e of [alias, url]) e.oninput = () => { sure = false; note.textContent = ''; ok.textContent = 'Save'; sayIt(); };
  const save = async () => { try { const r = await call('siteSave', { id: s.id, url: url.value, name: name.value, alias: alias.value, complete: comp.checked, scope, show: show.checked, query: query.checked, mute: mute.checked, zoom: zoom.value }, sure); if (r.ok) return call('overlayHide'); note.textContent = r.used; sure = true; ok.textContent = 'Use it anyway'; } catch (e) { note.textContent = why(e); } };
  const ok = h('button', { className: 'btn main' }, 'Save'); sayIt();
  box.replaceChildren(h('form', { className: 'form', onsubmit: (e) => { e.preventDefault(); save(); } }, title(s.id ? 'Remembered site' : 'Remember this site'), h('label', {}, 'Name', name), h('label', {}, 'What I want to type (optional)', alias), h('div', {}, h('b', { className: 'lb' }, 'Remember'), seg), h('label', {}, 'Opens', url), cut, what, h('div', { className: 'two' }, a, b, c, d), h('label', {}, 'Zoom here', zoom), note,
    h('div', { className: 'acts' }, ok, s.id && h('button', { type: 'button', className: 'btn', onclick: async () => { await call('siteRemove', s.id); call('overlayHide'); } }, 'Forget'), h('button', { type: 'button', className: 'btn', onclick: () => call('open', 'settings/#sites') }, 'All sites'))));
  name.select();
}
// On a new tab: give a website, a program or any file on this PC its own address.
function freshSite(s) {
  let kind = s ? 'app' : 'web', sure = false; const a0 = s?.app || {}, f = (v, ph) => h('input', { className: 'field', value: v || '', placeholder: ph, spellcheck: false }), alias = f(s?.alias, 'game or my/tool'), name = f(s?.name, 'Name'), url = f('', 'example.com or localhost:3000'), file = f(a0.path, 'Choose a file, or drop it here'), args = f(a0.args, 'For example --fast'), page = f(a0.page, 'localhost:5000'), note = h('p', { className: 'bad', role: 'status' }), mode = choose([['auto', 'Let Browser553 decide'], ['tab', 'Show what it says in the tab'], ['window', 'Open its own window']], a0.mode || 'auto', null, 'How to open it'), ok = h('button', { className: 'btn main' }, 'Save');
  const took = (p) => { if (!p) return; file.value = p; const n = p.split(/[\\/]/).pop().replace(/\.\w+$/, ''); if (!name.value) name.value = n; if (!alias.value) alias.value = n.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^[.-]+|[.-]+$/g, ''); draw(); };
  const pick = h('button', { type: 'button', className: 'btn', onclick: async () => took(await call('appPick')) }, icon('folder'), 'Choose'), prog = () => /\.(exe|com|py|pyw|js|mjs|cjs|jar|ps1|bat|cmd|rb|php|pl|go)$/i.test(file.value);
  const save = async () => { try { const r = await call('siteSave', kind === 'web' ? { url: url.value, name: name.value, alias: alias.value } : { id: s?.id, name: name.value, alias: alias.value, app: { path: file.value, args: args.value, page: page.value, mode: mode.value } }, sure); if (r.ok) return call('overlayHide'); note.textContent = r.used; sure = true; ok.textContent = 'Use it anyway'; } catch (e) { note.textContent = why(e); } };
  alias.oninput = () => { sure = false; note.textContent = ''; ok.textContent = 'Save'; }; file.oninput = () => draw();
  const extra = h('div', { style: { display: 'grid', gap: '11px' } }), body = h('div', { style: { display: 'grid', gap: '11px' } }), seg = h('div', { className: 'seg', role: 'group' }, [['web', 'Website'], ['app', 'Program or file']].map(([k, l]) => h('button', { type: 'button', 'data-k': k, onclick: () => { kind = k; draw(true); } }, l)));
  const draw = (whole) => { for (const b of seg.children) b.ariaPressed = String(b.dataset.k === kind); if (whole) body.replaceChildren(...(kind === 'web' ? [h('label', {}, 'Opens', url)] : [h('div', {}, h('b', { className: 'lb' }, 'File on this PC'), h('div', { className: 'pickf' }, file, pick)), extra])); extra.replaceChildren(...(prog() ? [h('label', {}, 'How to open it', mode), h('label', {}, 'Its own page, if it has one', page), h('label', {}, 'Extra words to start it with (optional)', args)] : [])); };
  const form = h('form', { className: 'form', onsubmit: (e) => { e.preventDefault(); save(); } }, title('Give it an address'), !s && seg, body, h('label', {}, 'What I want to type', alias), h('label', {}, 'Name', name), h('small', { className: 'say' }, 'Type that in the address box and it opens. Only you can start a program, never a website.'), note, h('div', { className: 'acts' }, ok, s && h('button', { type: 'button', className: 'btn', onclick: async () => { await call('siteRemove', s.id); call('overlayHide'); } }, 'Forget'), h('button', { type: 'button', className: 'btn', onclick: () => call('open', 'settings/#sites') }, 'All addresses')));
  box.ondragover = (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }; box.ondrop = (e) => { const p = e.dataTransfer.files[0] && browser553.pathOf(e.dataTransfer.files[0]); if (p) { e.preventDefault(); kind = 'app'; draw(true); took(p); } };
  draw(true); box.replaceChildren(form); (kind === 'web' ? url : file).focus();
}
function tabcard(t) {
  box.className = 'panel tip';
  box.replaceChildren(h('b', {}, t.title || 'New tab'), t.url && h('small', {}, hostOf(t.url)), h('div', { className: 'ram' }, t.asleep ? 'Asleep, using no memory' : h('span', {}, h('strong', {}, t.mb + ' MB'), ' of memory' + (t.shared ? `, shared with ${t.shared} other tab${t.shared > 1 ? 's' : ''}` : ''))), t.frozen && h('small', {}, 'Paused until you come back'), t.blocked > 0 && h('small', {}, t.blocked + ' ads and trackers blocked'));
}
function engineBox() {
  box.className = '';
  box.replaceChildren(...[...S.builtInEngines, ...S.engines].map((e) => h('button', { className: 's', onclick: async () => { await call('save', { search: e.id }); call('overlayHide'); } }, icon(e.id === S.search ? 'check' : 'search'), h('span', { className: 'n' }, e.name))), h('button', { className: 's', onclick: () => call('open', 'settings/#search') }, icon('plus'), h('span', { className: 'n' }, 'Add your own')));
}
// ---- tools grid ----
function toolsBox() {
  box.className = 'panel'; const grid = h('div', { className: 'tiles' }, toolsNow().map(([id, name, ic, page]) => h('button', { className: 'tile', draggable: true, 'data-id': id, onclick: () => call('open', page) }, icon(ic), name)));
  reorder(grid, '.tile', (l) => call('save', { toolOrder: l.map((e) => e.dataset.id) }));
  box.replaceChildren(title('Tools', h('button', { className: 'btn sm', onclick: () => call('open', 'settings/#tools') }, 'Choose')), grid, h('div', { className: 'line' }, h('button', { className: 'btn sm', onclick: () => call('fileOpen') }, icon('folder'), 'Open a file'), h('button', { className: 'btn sm', onclick: () => call('act', 'shot') }, icon('cam'), 'Picture of page')));
}
function splitBox({ mode, n }) {
  box.className = 'panel'; const m = [['row', 'Side by side'], ['col', 'Stacked'], ...(n > 2 ? [['grid', 'Grid'], ['main', 'One big']] : [])];
  box.replaceChildren(title('Split screen'), h('div', { className: 'chips' }, m.map(([k, l]) => h('button', { className: 'chip', ariaPressed: String(k === mode), onclick: () => { call('splitMode', k); splitBox({ mode: k, n }); } }, l))), h('p', { className: 'say' }, 'Drag the line between pages to resize. Drag a tab into the page to add it.'), h('div', { className: 'acts' }, n < 4 && h('button', { className: 'btn sm main', onclick: () => call('splitAdd') }, 'Add a page'), h('button', { className: 'btn sm', onclick: () => call('split') }, 'Close split')));
}
// ---- translating the page ----
function translateBox(r) {
  box.className = 'panel'; const l = h('select', { className: 'field', 'aria-label': 'Language' }, r.langs.map(([v, n]) => h('option', { value: v }, n))); l.value = r.to; l.onchange = async () => { await call('save', { trTo: l.value }); call('translate', l.value); }; const a = h('input', { type: 'checkbox', className: 'switch', checked: r.always, 'aria-label': 'Always translate this site', onchange: () => call('translateSite', a.checked) });
  box.replaceChildren(title('Translate'), h('div', { className: 'form' }, h('small', { className: 'say' }, r.on ? r.host + ' is translated by Google' : r.host), h('label', { className: 'say' }, 'Translate to'), l, r.host && h('div', { className: 'line' }, h('span', { style: { flex: 1 } }, 'Always translate this site'), a), h('div', { className: 'acts' }, r.on ? h('button', { className: 'btn main sm', onclick: () => call('translateBack') }, 'Show the original') : h('button', { className: 'btn main sm', onclick: () => call('translate', l.value) }, 'Translate'), h('button', { className: 'btn sm', onclick: () => call('open', 'settings/#web') }, 'Settings')), h('small', { className: 'say' }, 'The address of the page goes to Google. Pages you signed in to can’t be translated this way.')));
}
// ---- a new version ----
let upd = null; browser553.on('app-update', (v) => { if (upd && box.classList.contains('upd')) updateBox(v); });
function updateBox(v) {
  upd = v; box.className = 'panel upd'; const j = v.job, going = j && ['loading', 'checking', 'unpacking', 'ready'].includes(j.state), notes = v.notes.split('\n').filter((x) => /^\s*[-*]\s/.test(x)).slice(0, 5).map((x) => x.replace(/^\s*[-*]\s+/, '').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'));
  box.replaceChildren(h('div', { className: 'uphead' }, h('span', { className: 'hole' }, h('i', { className: 'halo' }), h('i', { className: 'core' }), h('i', { className: 'disc' })), h('div', {}, h('b', {}, going ? 'Getting version ' + v.v : 'Version ' + v.v + ' is here'), h('small', {}, `You have ${v.current}` + (v.size ? `. ${size(v.size)} to download` : '')))),
    !going && notes.length > 0 && h('ul', { className: 'upnew' }, notes.map((n) => h('li', { dir: 'auto' }, n.length > 130 ? n.slice(0, 128) + '…' : n))), j?.state === 'failed' && h('p', { className: 'bad' }, j.error),
    going ? h('div', {}, h('div', { className: 'bar', style: { '--p': (j.state === 'loading' ? (j.got / j.size) * 100 : 100) + '%' } }, h('i')), h('small', { className: 'say', role: 'status' }, j.state === 'loading' ? `${size(j.got)} of ${size(j.size)}. You can go on browsing` : j.state === 'checking' ? 'Checking that the file is real' : j.state === 'unpacking' ? 'Unpacking' : 'Browser553 closes for a moment and opens again with your tabs'))
      : h('div', {}, h('p', { className: 'upq' }, v.can ? 'Install it now? Your tabs and data stay.' : 'Get it from GitHub?'), h('div', { className: 'acts' }, v.can && h('button', { className: 'btn main', onclick: () => call('appUpdateYes') }, 'Yes, install'), h('button', { className: 'btn' + (v.can ? '' : ' main'), onclick: () => call('appUpdatePage') }, 'Open on GitHub'), h('button', { className: 'btn', onclick: () => call('appUpdateNo') }, 'No'))));
}
// ---- a tab group: name and colour ----
function groupBox(g) {
  box.className = 'panel grpb'; const HUE = { blue: '#4c8dff', green: '#35a66a', yellow: '#d9a514', orange: '#ee7f2d', red: '#e0525a', pink: '#dd5fa5', purple: '#9160e8', grey: '#858b96' };
  const name = h('input', { className: 'field', value: g.name || '', maxLength: 40, placeholder: 'Name (optional)', 'aria-label': 'Name of the group', oninput: () => call('groupEdit', g.id, { name: name.value }) }), dots = h('div', { className: 'huerow', role: 'group', 'aria-label': 'Colour' }, Object.entries(HUE).map(([k, c]) => h('button', { type: 'button', title: k, ariaPressed: String(k === g.color), style: { background: c }, onclick: (e) => { call('groupEdit', g.id, { color: k }); for (const b of dots.children) b.ariaPressed = String(b === e.currentTarget); } })));
  box.replaceChildren(h('form', { className: 'form', onsubmit: (e) => { e.preventDefault(); call('overlayHide'); } }, title(g.fresh ? 'New tab group' : 'Tab group'), name, dots, h('small', { className: 'say' }, 'Drag tabs onto the label to add them. Click the label to fold the group.'), h('div', { className: 'acts' }, h('button', { className: 'btn main sm' }, 'Done'), h('button', { type: 'button', className: 'btn sm', onclick: () => { call('groupClose', g.id); call('overlayHide'); } }, 'Remove the group')))); setTimeout(() => name.select(), 60);
}
// ---- command palette ----
let palRun = 0;
const COMMANDS = () => [...Object.entries(S.actions).filter(([k]) => k !== 'palette').map(([k, a]) => [a.label, () => call('act', k), 'dots', nice(a.keys)]), ...toolsNow().map(([, name, ic, page]) => [name, () => call('open', page), ic, 'Tool']), ['Themes', () => call('open', 'themes/'), 'palette'], ['Passwords', () => call('open', 'library/#passwords'), 'key'], ['Bookmarks', () => call('open', 'library/#bookmarks'), 'star'], ['Cookies', () => call('open', 'library/#cookies'), 'cookie'], ['Ad blocker', () => call('pop', 'ads'), 'shield'], ['Permissions', () => call('open', 'library/#permissions'), 'shield'], ['Manage extensions', () => call('open', 'library/#extensions'), 'puzzle'], ['Import from another browser', () => call('open', 'import/'), 'box'], ['Torrents', () => call('open', 'torrent/'), 'down'], ['Tor window', () => call('newWindow', 'tor'), 'onion'], ['Sleep other tabs', () => call('sleepAll'), 'moon'],
  ...[['bookmarksBar', 'Bookmarks bar'], ['compact', 'Compact look'], ['fingerprint', 'Disguise my fingerprint'], ['autoPip', 'Pop out video when I switch tabs'], ['downloadAsk', 'Ask where to save'], ['animations', 'Animations'], ['tabIconsOnly', 'Tabs show icons only']].map(([k, l]) => [`${l}: turn ${S[k] ? 'off' : 'on'}`, () => call('save', { [k]: !S[k] }), 'gear']), [`Tabs: move to the ${S.tabs === 'top' ? 'side' : 'top'}`, () => call('save', { tabs: S.tabs === 'top' ? 'side' : 'top' }), 'tab'],
  ...[['look', 'Look'], ['toolbar', 'Toolbar'], ['newtab', 'New tab'], ['tabs', 'Tabs'], ['keys', 'Shortcuts'], ['search', 'Search'], ['sites', 'Remembered sites'], ['web', 'Websites'], ['privacy', 'Privacy'], ['downloads', 'Downloads'], ['calendar', 'Calendar'], ['tools', 'Tools'], ['video', 'Video'], ['ai', 'AI (MCP)'], ['backup', 'Backup'], ['about', 'This PC and updates']].map(([k, l]) => ['Settings: ' + l, () => call('open', 'settings/#' + k), 'gear'])];
const nice = (k) => (k || '').split('+').map((x) => x[0] ? x[0].toUpperCase() + x.slice(1) : '+').join('+').replace('Arrowleft', '←').replace('Arrowright', '→');
function paletteBox() {
  box.className = 'panel pal'; const inp = h('input', { className: 'field', type: 'text', placeholder: 'Search tabs, history, notes, settings and commands', 'aria-label': 'Command palette', spellcheck: false }), out = h('div', { role: 'listbox' }); let rows = [], at = 0;
  const go = (r) => { if (!r) return; if (r.run) { call('overlayHide'); r.run(); } else call('paletteGo', r); }, mark = () => { [...out.children].forEach((e, i) => { e.classList.toggle('on', i === at); if (i === at) e.scrollIntoView({ block: 'nearest' }); }); };
  const draw = async () => { const me = ++palRun, q = inp.value.trim().toLowerCase(), hits = await call('palette', q); if (me !== palRun) return; const words = q.split(/\s+/).filter(Boolean), cmds = COMMANDS().filter(([l]) => words.every((w) => l.toLowerCase().includes(w))).sort((a, b) => (b[0].toLowerCase().startsWith(q) ? 1 : 0) - (a[0].toLowerCase().startsWith(q) ? 1 : 0)).slice(0, q ? 7 : 9).map(([label, run, ic, note]) => ({ title: label, run, ic, note }));
    const strong = cmds.length && cmds[0].title.toLowerCase().startsWith(q) && q; rows = strong ? [...cmds, ...hits] : [...hits, ...cmds]; if (!q) rows = [...hits, ...cmds]; at = 0; out.replaceChildren(...rows.map((r) => h('button', { className: 's', role: 'option', tabIndex: -1, onclick: () => go(r) }, r.icon ? favicon(r.icon, r.title) : icon(r.ic || { tab: 'tab', go: 'window', page: 'note', file: 'down' }[r.kind]), h('span', { className: 'n' }, r.title), h('span', { className: 'u' }, r.note || '')))); mark(); fit(); };
  inp.oninput = draw; inp.onkeydown = (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(1, rows.length); mark(); } if (e.key === 'Enter') go(rows[at]); };
  box.replaceChildren(inp, out); draw(); setTimeout(() => inp.focus(), 30);
}
// ---- a reminder went off ----
let rings = [];
function ringBox(r) {
  box.className = 'panel'; rings = [r, ...rings.filter((x) => x.title !== r.title)].slice(0, 5); clearTimeout(ringBox.t);
  const draw = () => { if (!rings.length) return call('overlayHide'); box.replaceChildren(...rings.map((x) => { const end = () => { rings = rings.filter((y) => y !== x); draw(); }, z = (m) => async () => { await call('plan', 'snooze', { title: x.title, body: x.body, minutes: m }); end(); };
    return h('div', { className: 'ringing' }, h('div', { className: 'line' }, icon('bell'), h('b', {}, x.title)), x.body && h('p', {}, x.body), h('div', { className: 'chips' }, h('button', { className: 'chip', ariaPressed: 'true', onclick: end }, 'Done'), [...new Set([5, S.snooze, 60])].sort((a, b) => a - b).map((m) => h('button', { className: 'chip', onclick: z(m) }, m >= 60 ? 'In ' + m / 60 + ' h' : 'In ' + m + ' min')), h('button', { className: 'chip', onclick: z(1440) }, 'Tomorrow'))); })); fit(); };
  draw(); if (!r.stay) ringBox.t = setTimeout(() => { if (box.querySelector('.ringing') && !box.matches(':hover')) { rings = []; call('overlayHide'); } }, 20000);
}
function sayBox({ text }) {
  box.className = 'panel'; const u = new SpeechSynthesisUtterance(text), v = speechSynthesis.getVoices().find((x) => x.name === S.reader.voice); if (v) u.voice = v; u.rate = S.reader.speed; const p = h('button', { className: 'btn sm main', onclick: () => { if (speechSynthesis.paused) { speechSynthesis.resume(); p.textContent = 'Pause'; } else { speechSynthesis.pause(); p.textContent = 'Go on'; } } }, 'Pause');
  u.onend = () => call('overlayHide'); speechSynthesis.cancel(); speechSynthesis.speak(u); stopLive = () => speechSynthesis.cancel(); box.replaceChildren(title('Reading aloud'), h('p', { className: 'say' }, text.slice(0, 160) + (text.length > 160 ? '…' : '')), h('div', { className: 'acts' }, p, h('button', { className: 'btn sm', onclick: () => call('overlayHide') }, 'Stop')));
}
browser553.on('overlay-off', () => { stopLive(); stopLive = () => {}; });
const timeBox = () => { box.className = 'panel'; const root = h('div'); box.replaceChildren(root); stopLive = TimeUI(root, true); };
// ---- the ad blocker ----
async function adsBox() {
  box.className = 'panel ck1'; const r = await call('adInfo'), again = () => setTimeout(adsBox, 250), num = (n) => n.toLocaleString();
  const sw = h('input', { type: 'checkbox', className: 'switch', checked: r.on, disabled: r.level === 'off' || r.pause > 0, 'aria-label': 'Block ads on ' + r.site, onchange: async () => { await call('adSite', sw.checked); again(); } });
  const seg = h('div', { className: 'seg', role: 'group', 'aria-label': 'On every site' }, [['strong', 'Strong'], ['standard', 'Standard'], ['off', 'Off']].map(([k, l]) => h('button', { type: 'button', ariaPressed: String(r.level === k), onclick: async () => { await call('save', { adblock: k }); await call('act', 'hardReload'); again(); } }, l)));
  const line = (host, n) => { const ok = r.allow.includes(host); return h('div', { className: 'ckr' }, h('span', { className: 'ckn' }, h('b', {}, host), h('small', {}, ok ? 'Allowed on this site' : num(n) + ' blocked')), h('button', { className: 'btn sm', onclick: async () => { await call('adHost', host, !ok); again(); } }, ok ? 'Block' : 'Allow')); };
  const rows = [...r.allow.map((x) => line(x)), ...r.list.filter(([x]) => !r.allow.includes(x)).map(([x, n]) => line(x, n))], others = r.off.filter((d) => d !== r.site), up = h('button', { className: 'btn sm', onclick: async () => { up.disabled = true; up.textContent = 'Updating…'; await call('adRefresh'); up.textContent = 'Updated'; } }, 'Update lists');
  box.replaceChildren(...[title('Ad blocker'),
    r.site && h('div', { className: 'line' }, icon('shield'), h('span', { style: { flex: 1 } }, h('b', {}, r.site), h('small', { className: 'say', style: { margin: 0 } }, r.level === 'off' ? 'Off on every site' : r.pause ? `Paused for ${Math.ceil(r.pause / 60000)} more minutes` : r.on ? `${num(r.here)} blocked on this page` : 'Ads are allowed here')), sw),
    h('label', { className: 'say' }, 'On every site'), seg,
    r.level !== 'off' && h('div', { className: 'line' }, r.pause ? h('button', { className: 'btn sm main', onclick: async () => { await call('adPause', 0); again(); } }, 'Turn back on') : h('button', { className: 'btn sm', onclick: async () => { await call('adPause', 60); again(); } }, 'Pause for an hour'), up),
    rows.length > 0 && h('details', {}, h('summary', {}, 'What was blocked here'), h('p', { className: 'say' }, 'Something missing on the page? Allow one of these.'), h('div', { className: 'cks' }, rows)),
    others.length > 0 && h('details', {}, h('summary', {}, `Off on ${others.length} other site${others.length > 1 ? 's' : ''}`), h('div', { className: 'cks' }, others.map((d) => h('div', { className: 'ckr' }, h('span', { className: 'ckn' }, h('b', {}, d)), h('button', { className: 'btn sm', onclick: async () => { await call('adBack', d); again(); } }, 'Block again')))))].filter(Boolean));
  for (const d of box.querySelectorAll('details')) d.ontoggle = fit; fit();
}
// ---- cookies of this site ----
async function cookiesBox() {
  box.className = 'panel ck1'; let r; try { r = await call('siteCookies'); } catch (e) { box.replaceChildren(title('Cookies'), h('p', {}, why(e))); return; }
  const note = h('p', { className: 'bad', role: 'status' }), list = h('div', { className: 'cks' }), q = h('input', { className: 'field', placeholder: 'Search', 'aria-label': 'Search cookies', oninput: () => draw() });
  const form = (c, old) => {
    const name = h('input', { className: 'field', value: c.name, placeholder: 'Name', spellcheck: false }), value = h('textarea', { className: 'field', value: c.value, placeholder: 'Value', rows: 2, spellcheck: false }), days = h('input', { type: 'datetime-local', className: 'field', title: 'Empty: until the browser closes', value: c.expirationDate ? new Date(c.expirationDate * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '' });
    const tick = (k, l) => { const e = h('input', { type: 'checkbox', className: 'check', checked: !!c[k] }); e.k = k; return h('label', { className: 'ck' }, e, l); }, t1 = tick('secure', 'Secure only'), t2 = tick('httpOnly', 'Hidden from scripts');
    const share = choose([['lax', 'Normal'], ['strict', 'This site only'], ['no_restriction', 'All sites'], ['unspecified', 'Not set']], c.sameSite || 'lax', null, 'Sharing');
    return h('form', { className: 'form ckf', onsubmit: async (e) => { e.preventDefault(); try { await call('siteCookieSave', { ...c, name: name.value.trim(), value: value.value, expirationDate: days.value ? new Date(days.value) / 1000 : undefined, secure: t1.firstChild.checked, httpOnly: t2.firstChild.checked, sameSite: share.value }, old); cookiesBox(); } catch (x) { note.textContent = why(x); } } }, name, value, h('label', { className: 'say' }, 'Ends'), days, h('div', { className: 'line' }, t1, t2), share, h('div', { className: 'line' }, h('button', { className: 'btn sm main' }, old ? 'Save' : 'Add'), h('button', { type: 'button', className: 'btn sm', onclick: () => draw() }, 'Cancel')));
  };
  const draw = (open) => { const f = q.value.toLowerCase(), l = r.list.filter((c) => (c.name + c.value + c.domain).toLowerCase().includes(f)); list.replaceChildren(...(open === 'new' ? [form({ name: '', value: '', secure: true }, null)] : []), ...l.flatMap((c) => [h('div', { className: 'ckr' }, h('button', { className: 'ckn', title: 'Edit', onclick: () => draw(open === c ? null : c) }, h('b', {}, c.name || '(no name)'), h('small', {}, c.value || '(empty)')), h('button', { className: 'ic1', title: 'Copy value', onclick: () => call('copy', c.value) }, icon('copy')), h('button', { className: 'ic1', title: 'Delete', onclick: async () => { await call('siteCookieRemove', c); r.list.splice(r.list.indexOf(c), 1); draw(); } }, icon('trash'))), ...(open === c ? [form(c, c)] : [])]), ...(!l.length && open !== 'new' ? [h('p', { className: 'say' }, f ? 'Nothing matches.' : r.rule === 'block' ? 'This site may not make cookies.' : 'This site has no cookies.')] : [])); head.textContent = `Cookies of ${r.host} (${r.list.length})`; fit(); };
  const seg = h('div', { className: 'seg', role: 'group' }, [['keep', 'Keep'], ['close', 'Delete when I close'], ['block', 'Never allow']].map(([k, l]) => h('button', { type: 'button', ariaPressed: String(r.rule === k), disabled: r.isPrivate && k !== 'block', onclick: async () => { await call('siteCookieRule', k); cookiesBox(); } }, l)));
  const bar = title(''), head = bar.firstChild, wipe = h('button', { className: 'btn sm', onclick: async () => { if (wipe.dataset.sure) { await call('siteCookieRemove'); return cookiesBox(); } wipe.dataset.sure = 1; wipe.textContent = 'Sign out here and delete?'; } }, 'Delete all');
  box.replaceChildren(bar, seg, note, r.list.length > 6 && q, list, h('div', { className: 'line' }, h('button', { className: 'btn sm main', onclick: () => draw('new') }, icon('plus'), 'New cookie'), r.list.length && wipe, h('button', { className: 'btn sm', onclick: () => call('open', 'library/#cookies') }, 'All sites'))); for (const n of [...box.childNodes, ...box.lastChild.childNodes]) if (n.nodeType === 3 && /^(0|false)$/.test(n.data)) n.remove(); draw(); fit();
}
// ---- a website asks for a file ----
let pasteUp = null; browser553.on('upload-paste', () => pasteUp?.());
function uploadBox({ host, multiple, accept, recent, clip }) {
  box.className = 'panel up'; const got = [], bad = h('p', { className: 'bad', role: 'status' }), list = h('div', { className: 'ups' }), send = h('button', { className: 'btn main', onclick: () => call('uploadSend', got.map((f) => f.id)) });
  const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'), pic = (f) => (f.thumb ? h('img', { src: f.thumb, alt: '' }) : icon('file'));
  const draw = () => { list.replaceChildren(...got.map((f) => h('div', { className: 'upf' }, pic(f), h('span', { dir: 'auto' }, f.name), h('small', {}, size(f.size) + (f.fits ? '' : ', the site asked for another kind')), h('button', { className: 'ic1', title: 'Remove', onclick: () => { got.splice(got.indexOf(f), 1); draw(); } }, icon('x'))))); send.hidden = !got.length; send.textContent = got.length > 1 ? `Add ${got.length} files` : 'Add this file'; };
  const take = async (jobs) => { bad.textContent = ''; for (const j of jobs) try { const f = await j(); if (!multiple) got.length = 0; got.push(f); draw(); if (!multiple && f.fits) return call('uploadSend', [f.id]); } catch (e) { bad.textContent = why(e); } };
  const files = (l) => [...l].map((f) => async () => { const p = browser553.pathOf(f); return p ? call('uploadPath', p) : call('uploadBytes', f.name === 'image.png' ? 'pasted ' + new Date().toTimeString().slice(0, 8).replace(/:/g, '-') + '.png' : f.name, f.type, new Uint8Array(await f.arrayBuffer())); });
  const zone = h('div', { className: 'upz', tabIndex: 0 }, icon('upload'), h('b', {}, multiple ? 'Drop files here' : 'Drop a file here'), h('span', {}, 'or press Ctrl+V. Win+V shows everything you copied.')), copied = () => take([() => call('uploadClip')]); pasteUp = copied;
  box.onpaste = (e) => { e.preventDefault(); const l = files(e.clipboardData.files), t = e.clipboardData.getData('text/plain'); if (l.length) return take(l); if (!t || /<img/i.test(e.clipboardData.getData('text/html'))) return copied(); if (t && (!accept || /text|\.txt|\.md|\*\/\*/.test(accept))) return take([() => call('uploadBytes', 'pasted.txt', 'text/plain', new TextEncoder().encode(t))]); bad.textContent = 'That is text, and the site wants a file.'; };
  box.ondragover = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; zone.classList.add('over'); }; box.ondragleave = (e) => { if (!box.contains(e.relatedTarget)) zone.classList.remove('over'); }; box.ondrop = (e) => { e.preventDefault(); zone.classList.remove('over'); take(files(e.dataTransfer.files)); };
  box.replaceChildren(title((host || 'This page') + ' wants ' + (multiple ? 'files' : 'a file'), h('button', { className: 'ic1', title: 'Cancel', onclick: () => call('uploadCancel') }, icon('x'))), zone, bad, list, clip && h('button', { className: 'clipd', onclick: copied }, pic(clip), h('span', {}, h('b', {}, 'Use what you just copied'), h('small', { dir: 'auto' }, clip.name))), !!recent.length && h('div', {}, h('small', {}, 'Recent downloads'), h('div', { className: 'rec' }, recent.map((f) => h('button', { className: 'rc', title: f.name, onclick: () => take([async () => f]) }, pic(f), h('span', { dir: 'auto' }, f.name))))), h('div', { className: 'line end' }, h('button', { className: 'btn', onclick: () => call('uploadNormal').catch((e) => { bad.textContent = why(e); }) }, icon('folder'), 'Ask for file'), send));
  draw(); zone.focus(); setTimeout(() => zone.focus(), 120);
}
// ---- what to share or record ----
function shareBox({ host, list, sound }) {
  box.className = 'panel up'; const s = h('input', { type: 'checkbox', className: 'check', checked: true }), grid = (l) => h('div', { className: 'shr' }, l.map((x) => h('button', { title: x.name, onclick: () => call('shareChoose', x.id, s.checked) }, x.pic ? h('img', { src: x.pic, alt: '' }) : icon('window'), h('span', { dir: 'auto' }, x.name)))), a = list.filter((x) => x.screen), b = list.filter((x) => !x.screen);
  box.replaceChildren(title(host ? `${host} wants to see your screen` : 'What do you want to record?', h('button', { className: 'ic1', title: 'Cancel', onclick: () => call('shareChoose', null) }, icon('x'))), h('div', { className: 'shrs' }, h('small', {}, a.length > 1 ? 'Whole screens' : 'Whole screen'), grid(a), b.length ? h('small', {}, 'Windows') : '', b.length ? grid(b) : ''), sound ? h('label', { className: 'ck' }, s, 'Also the sound of the PC (whole screen only)') : ''); setTimeout(() => $('.shr button', box)?.focus(), 80);
}
const SHOW = { translate: translateBox, update: updateBox, group: groupBox, share: shareBox, upload: uploadBox, cookies: cookiesBox, ads: adsBox, panel, suggest, zoom: zoomBox, exts, mixer, site, tabcard, engine: engineBox, time: timeBox, tools: toolsBox, split: splitBox, palette: paletteBox, ring: ringBox, say: sayBox };
browser553.on('show', async ({ kind, data }) => { stopLive(); stopLive = () => {}; clearTimeout(leave); await ready; await SHOW[kind](data || {}); requestAnimationFrame(fit); setTimeout(fit, 60); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') call('overlayHide'); });
addEventListener('settings', () => { const s = $('#night'); if (s) s.checked = S.nightNow; for (const e of document.querySelectorAll('[data-sync]')) e.sync(); });
