const pal = $('#pal'), q = $('#q');
let said = '', saidFor = '';
function hello() {
  const k = [S.name, S.greetings, S.myGreetings.join(), S.weekendDays.join()].join('|');
  // The first line waits a moment to hear what you were doing. Later changes only need another ordinary one.
  if (k !== saidFor) { const first = !saidFor && S.greetings === 'mix' && S.ntReact && S.ntGreeting; saidFor = k; if (!first) said = greeting(); else Promise.race([call('mood').catch(() => null), new Promise((r) => setTimeout(r, 1800, null))]).then((m) => { said = react(m) || greeting(); $('#hi').textContent = said; }); } $('#hi').textContent = said || '\u00a0'; $('#hi').hidden = !S.ntGreeting;
  pal.hidden = !S.ntHole; $('#f').hidden = !S.ntSearch; $('#tiles').style.setProperty('--n', S.ntColumns); $('#tiles').hidden = !S.ntTiles; $('#clk').hidden = S.ntClock === 'off'; $('#clk').className = S.ntClock;
  const b = $('#back'); b.style.backgroundImage = S.ntBack ? `linear-gradient(rgb(0 0 0/${S.ntDim}%),rgb(0 0 0/${S.ntDim}%)),url("${S.ntBack}")` : ''; document.body.classList.toggle('pic', !!S.ntBack);
  const n = $('#nt'); n.hidden = !S.ntNote; if (document.activeElement !== n) n.value = S.ntNoteText; tick();
}
const tick = () => { const o = { hour: '2-digit', minute: '2-digit', ...(S.ntSeconds ? { second: '2-digit' } : {}), ...(S.cal24 !== 'auto' ? { hour12: S.cal24 === '12' } : {}) }; if (S.ntClock && S.ntClock !== 'off') $('#clk').textContent = new Date().toLocaleTimeString(undefined, o); };
setInterval(tick, 1000); let nTimer; $('#nt').oninput = (e) => { clearTimeout(nTimer); nTimer = setTimeout(() => call('save', { ntNoteText: e.target.value }), 500); }; $('#tune').onclick = () => call('open', 'settings/#newtab');
onSettings(hello);
$('#f').onsubmit = (e) => { e.preventDefault(); if (!q.value.trim()) return; if (S.animations) { $('main').classList.add('gone'); pal.classList.add('fast'); } call('go', q.value); };
q.placeholder = 'Search the web';
pal.onclick = () => { pal.classList.add('fast'); setTimeout(() => pal.classList.remove('fast'), 1600); };
const eng = $('#eng');
onSettings(() => { eng.replaceChildren(...[...S.builtInEngines, ...S.engines].map((e) => h('option', { value: e.id }, e.name))); eng.value = S.search; });
eng.onchange = () => { call('save', { search: eng.value }); q.focus(); };
async function tiles() {
  const all = (await call('newtab')).top, top = S.shortcuts ? all : all.slice(0, S.ntTiles);
  const save = (l) => call('save', { shortcuts: l }).then(tiles);
  const add = h('button', { className: 'tl add', onclick: () => form(add) }, h('span', { className: 'fav letter' }, '+'), h('span', {}, 'Add a site'));
  const form = (at) => {
    const i = h('input', { className: 'field', placeholder: 'website.com', 'aria-label': 'Website address', style: { width: '100%' } });
    const f = h('form', { onsubmit: (e) => { e.preventDefault(); let u; try { u = new URL(/^https?:/.test(i.value) ? i.value : 'https://' + i.value.trim()); } catch { return; } save([...top, { url: u.href, title: hostOf(u.href), icon: u.origin + '/favicon.ico' }]); } }, i);
    at.replaceWith(f); f.style.alignSelf = 'center'; i.focus();
  };
  $('#tiles').replaceChildren(...top.map((t) => h('div', { className: 'cell', draggable: true, 'data-url': t.url }, h('button', { className: 'tl', title: t.url, onclick: () => call('go', t.url) }, favicon(t.icon, t.title), h('span', {}, t.title)),
    h('button', { className: 'rm', title: 'Remove', onclick: () => save(top.filter((x) => x !== t)) }, icon('stop')))), ...(top.length < 24 ? [add] : []));
}
reorder($('#tiles'), '.cell', (l) => { call('newtab').then(({ top }) => call('save', { shortcuts: l.map((e) => top.find((t) => t.url === e.dataset.url)).filter(Boolean) })); });
async function events() { if (!S.ntEvents) return $('#evs').replaceChildren(); const { events: l } = await call('planner'), now = new Date(), next = l.map((e) => [e, Cal.next(e, now)]).filter(([, d]) => d && d - now < 7 * 864e5).sort((a, b) => a[1] - b[1]).slice(0, 3); $('#evs').replaceChildren(...next.map(([e, d]) => h('button', { className: 'chip', onclick: () => call('open', 'time/?day=' + Cal.key(d)) }, icon(e.kind === 'birthday' ? 'cake' : 'clock'), e.title, h('small', {}, Cal.key(d) === Cal.key(now) ? e.time || 'today' : d.toLocaleDateString(undefined, { weekday: 'short' }) + (e.time ? ' ' + e.time : ''))))); }
browser553.on('planner', () => ready.then(events));
ready.then(tiles).then(events);
// Makes only this tab private.
ready.then(() => call('tabPrivate')).then((x) => { const l = $('#pv'), e = $('input', l); { const on = x.window || x.on, i = $('#inc'); i.hidden = !on; document.body.classList.toggle('inc', on); if (on) $('p', i).textContent = (x.window ? 'This is a private window.' : 'This is a private tab.') + ' Browser553 keeps no history here and forgets the cookies when you close it. Websites can still see that you visit them.'; } l.hidden = x.window; e.checked = x.on; l.classList.toggle('on', x.on); e.onchange = () => call('tabPrivate', e.checked); });
// Everything that isn't for searching waits behind one button.
{ const d = $('#dots'), m = $('#menu'), show = (on) => { m.hidden = !on; d.ariaExpanded = String(on); }; d.onclick = () => { show(m.hidden); if (!m.hidden) $('button', m).focus(); }; m.addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest('#dice')) show(false); }); document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#more')) show(false); }); addEventListener('blur', () => show(false)); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !m.hidden) { show(false); d.focus(); } }); }
$('#bring').onclick = () => call('open', 'import/'); $('#intro').onclick = () => call('open', 'welcome/'); onSettings(() => { $('#help').hidden = S.ntHelp === false; });
// A different background on every new tab, if you like that. Only this page changes, not your theme.
let mix = null; const roll = (all) => { let was = ''; try { was = localStorage.mix || ''; } catch {} const l = Themes.PATTERNS.map(([k]) => k).filter((k) => k !== 'none' && k !== was && k !== mix?.p), p = l[Math.floor(Math.random() * l.length)], dark = Themes.isDark(Themes.find(S)), t = Themes.themes.filter((x) => Themes.isDark(x) === dark); try { localStorage.mix = p; } catch {} mix = { p, t: all ? t[Math.floor(Math.random() * t.length)] : null }; wear(); };
const wear = () => { if (!mix) return; document.documentElement.dataset.pattern = mix.p; if (mix.t) for (const [k, v] of Object.entries(Themes.vars(mix.t))) document.documentElement.style.setProperty(k, v); };
onSettings(() => { if (S.ntRandom === 'off') { if (mix && !mix.once) mix = null; } else if (!mix) roll(S.ntRandom === 'all'); wear(); });
$('#dice').onclick = async () => { if (S.ntBack) return tell('This page has a picture. Take it away in the settings to see backgrounds.'); roll(S.ntRandom === 'all'); mix.once = true; if (S.ntRandom === 'off') tell('Want a new one on every tab? Choose “Random background” in the settings of this page.'); };
$('#upd').onclick = () => { tell('Checking…'); call('appUpdateCheck').catch(() => tell('Could not check')); };
// A red dot when there is a new version of the browser, unless you ignored it or don't want to be told.
{ const show = (v) => { const on = v.newer && !v.ignored && v.mode !== 'off', n = $('#news'); n.hidden = !on; $('#upd').classList.toggle('dot', on); $('span', n).textContent = v.job?.state === 'ready' ? 'Update ready' : v.job && v.job.state !== 'failed' ? 'Updating…' : 'Update to ' + v.v; }; $('#news').onclick = () => { $('#news span').textContent = 'One moment…'; call('appUpdateShow').catch(() => {}).then(() => call('appUpdate')).then(show); }; browser553.on('app-update', show); onSettings(() => call('appUpdate').then(show)); }
