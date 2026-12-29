const ids = ['black-hole', 'event-horizon', 'light', 'dark', 'galaxy', 'marshmallow'];
function draw() {
  $('#g').replaceChildren(...ids.map((id) => Themes.themes.find((t) => t.id === id)).map((t) => {
    const pv = h('span', { className: 'pv' }, h('span', { className: 'tabsp' }, h('i'), h('i'), h('i')), h('span', { className: 'pg' }, h('i'), h('i'), h('i')));
    for (const [k, v] of Object.entries(Themes.vars(t))) pv.style.setProperty(k, v);
    return h('button', { className: 'th', ariaPressed: String(S.theme === t.id), onclick: () => call('save', { theme: t.id }) }, pv, h('span', { className: 'nm' }, S.theme === t.id && icon('check'), t.name));
  }));
  document.documentElement.style.setProperty('--sel', getComputedStyle(document.documentElement).getPropertyValue('--accent'));
}
onSettings(draw);
onSettings(() => { const e = $('#se'); e.replaceChildren(...S.builtInEngines.map((x) => h('option', { value: x.id }, x.name))); e.value = S.search; e.onchange = () => call('save', { search: e.value }); });
const leave = (to) => async () => { await call('save', { welcomed: true }); call(...to); };
$('#imp').onclick = leave(['open', 'import/']); $('#go').onclick = leave(['go', 'browser553://newtab/']);
