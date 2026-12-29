const groups = ['Sweet', 'Light', 'Dark', 'Space', 'Nature', 'Cozy', 'Gaming', 'Coder', 'Places', 'Sky', 'Bold', 'Retro', 'Simple', 'Pastel', 'Vivid', 'Velvet', 'Ink'];
let group = 'All', draft = null;
const save = (p) => call('save', p);
function preview(t) {
  const el = h('span', { className: 'pv' }, h('span', { className: 'tabsp' }, h('i'), h('i'), h('i')), h('span', { className: 'pg' }, h('i'), h('i'), h('i')));
  for (const [k, v] of Object.entries(Themes.vars(t))) el.style.setProperty(k, v);
  return el;
}
const card = (t, mine) => h('div', { className: 'cell' }, h('button', { className: 'th', ariaPressed: String(S.theme === t.id), onclick: () => save({ theme: t.id }) }, preview(t), h('span', { className: 'nm' }, S.theme === t.id && icon('check'), t.name)),
  mine && h('div', { className: 'tools' }, h('button', { title: 'Edit', onclick: () => make(t) }, icon('gear')), h('button', { title: 'Delete', onclick: () => save({ customThemes: S.customThemes.filter((x) => x.id !== t.id), ...(S.theme === t.id ? { theme: 'marshmallow' } : {}) }) }, icon('trash'))));
// A look changes colours, font, tab shape, corners and pattern in one click.
const looks = () => [h('h2', {}, 'Complete looks'), h('p', { style: { margin: '-6px 0 14px' } }, 'Colours, font, tab shape and pattern together.'), h('div', { className: 'g' }, Themes.LOOKS.map((l) => { const { name, ...set } = l, t = Themes.themes.find((x) => x.id === l.theme), pv = preview(t), on = Object.entries(set).every(([k, v]) => S[k] === v);
  pv.style.setProperty('--r', l.radius + 'px'); pv.dataset.shape = l.shape; pv.querySelector('.pg').replaceChildren(h('span', { className: 'aa', style: { 'font-family': Themes.FONTS[l.font][1] } }, 'Aa'), h('i'), h('i'), h('i'));
  return h('button', { className: 'th', ariaPressed: String(on), onclick: () => save(set) }, pv, h('span', { className: 'nm', style: { 'font-family': Themes.FONTS[l.font][1] } }, on && icon('check'), name)); }))];
let drawn = '';
function draw(force) {
  document.documentElement.style.setProperty('--sel', getComputedStyle(document.documentElement).getPropertyValue('--accent'));
  const q = $('#q').value.trim().toLowerCase(), key = [S.theme, S.font, S.shape, S.radius, S.pattern, S.effect, q, group, JSON.stringify(S.customThemes)].join();
  if (key === drawn && !force) return;
  drawn = key;
  const fits = (t) => !q || (t.name + ' ' + (t.group || 'yours') + (Themes.isDark(t) ? ' dark' : ' light')).toLowerCase().includes(q);
  const part = (name, list, mine) => list.length ? [h('h2', {}, name), h('div', { className: 'g' }, list.map((t) => card(t, mine)))] : [];
  const mine = group === 'All' || group === 'Yours' ? part('Yours', S.customThemes.filter(fits), true) : [];
  const rest = groups.filter((g) => group === 'All' || g === group).flatMap((g) => part(g, Themes.themes.filter((t) => t.group === g && fits(t))));
  const kids = [...((group === 'All' || group === 'Looks') && !q ? looks() : []), ...mine, ...rest];
  $('#all').replaceChildren(...(kids.length ? kids : [h('p', { style: { padding: '30px 0' } }, group === 'Yours' ? 'You haven’t made a theme yet.' : 'No theme by that name.')]));
  $('#chips').replaceChildren(...['All', 'Looks', 'Yours', ...groups].map((g) => h('button', { className: 'btn', ariaPressed: String(g === group), onclick: () => { group = g; draw(); } }, g)));
}
const parts = [['bg', 'Frame'], ['bg2', 'Frame, second colour'], ['card', 'Page'], ['text', 'Text'], ['accent', 'Buttons']];
function make(from) {
  const base = from || Themes.find(S);
  draft = { ...base, id: from ? from.id : 'my-' + Date.now(), name: from ? from.name : 'My theme' };
  delete draft.group;
  const box = $('#maker'), show = h('div'), warn = h('p', { className: 'warn', role: 'status' }), inputs = {};
  const refresh = () => {
    show.replaceChildren(preview(draft));
    warn.textContent = Themes.contrast(draft.text, draft.card) < 4.5 ? 'Text may be hard to read on that page colour.' : '';
    for (const [k] of parts) inputs[k].value = draft[k];
  };
  const name = h('input', { className: 'field', value: draft.name, maxLength: 30, 'aria-label': 'Theme name' }); name.oninput = () => { draft.name = name.value; };
  const cols = h('div', { className: 'cols' }, parts.map(([k, l]) => { inputs[k] = h('input', { type: 'color' }); inputs[k].oninput = (e) => { draft[k] = e.target.value; refresh(); }; return h('label', {}, inputs[k], l); }));
  const code = h('input', { className: 'field', placeholder: 'Paste a theme code', 'aria-label': 'Theme code' });
  code.oninput = () => { try { const t = JSON.parse(atob(code.value.trim())); if (Themes.valid(t)) { for (const [k] of parts) draft[k] = t[k]; name.value = draft.name = t.name.slice(0, 30); refresh(); } } catch { /* not a full code yet */ } };
  const close = () => { box.hidden = true; draft = null; };
  box.replaceChildren(h('div', {}, h('h2', {}, from ? 'Edit theme' : 'Make your own'), name, cols, warn, h('div', { className: 'acts' },
    h('button', { className: 'btn main', onclick: () => { draft.name = draft.name.trim() || 'My theme'; save({ customThemes: [...S.customThemes.filter((x) => x.id !== draft.id), draft], theme: draft.id }); close(); } }, 'Save and use'),
    h('button', { className: 'btn', onclick: () => { Object.assign(draft, random()); refresh(); } }, 'Random colours'),
    h('button', { className: 'btn', onclick: (e) => { const { name: n, bg, bg2, card: c, text, accent } = draft; call('copy', btoa(JSON.stringify({ name: n.replace(/[^\x20-\x7e]/g, ''), bg, bg2, card: c, text, accent }))); e.target.textContent = 'Copied'; } }, 'Copy code'), code,
    h('button', { className: 'btn', onclick: close }, 'Cancel'))), show);
  box.hidden = false; refresh(); scrollTo({ top: 0, behavior: 'smooth' }); name.select();
}
function random() {
  const hex = (hh, s, l) => { const f = (n) => { const k = (n + hh / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  const a = Math.random() * 360, b = (a + 30 + Math.random() * 90) % 360, dark = Math.random() < 0.4;
  return dark ? { bg: hex(a, 0.4, 0.11), bg2: hex(b, 0.4, 0.17), card: hex(a, 0.25, 0.19), text: hex(a, 0.5, 0.94), accent: hex(b, 0.9, 0.72) }
    : { bg: hex(a, 0.8, 0.84), bg2: hex(b, 0.75, 0.88), card: hex(a, 0.6, 0.985), text: hex(a, 0.35, 0.18), accent: hex(b, 0.65, 0.36) };
}
$('#q').oninput = () => draw(); $('#new').onclick = () => make();
$('#lucky').onclick = () => save({ theme: Themes.themes[Math.floor(Math.random() * Themes.themes.length)].id });
addEventListener('settings', () => draw());
ready.then(() => { draw(true); if (location.hash === '#make') make(); });
addEventListener('hashchange', () => { if (location.hash === '#make') make(); });
