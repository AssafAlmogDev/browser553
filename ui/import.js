const jump = () => { const e = location.hash && document.getElementById(location.hash.slice(1)); if (e) e.scrollIntoView({ behavior: 'smooth' }); };
addEventListener('hashchange', jump);
const line = (t, bad) => h('div', { className: bad ? 'bad' : '' }, t);
const copy = (t) => h('button', { className: 'btn', style: { padding: '3px 11px', 'font-size': '13px' }, onclick: (e) => { call('copy', t); e.target.textContent = 'Copied'; } }, 'Copy');
let say = () => {};
browser553.on('import-progress', (t) => say(t));

let profiles = [];
const fromFile = () => { const r = h('span', { role: 'status' }); return h('div', { className: 'acts', style: { 'margin-top': '12px' } }, h('button', { className: 'btn', onclick: async () => { try { const x = await call('importBookmarksFile'); if (x) r.textContent = x.n + ' bookmarks added'; } catch (e) { r.textContent = why(e); } } }, 'Use a bookmarks file'), r); };
async function part1() {
  const box = $('#scan');
  if (!profiles.length) return box.replaceChildren(line('No other browser was found on this PC.'), fromFile());
  const who = h('select', { className: 'field', 'aria-label': 'Import from' }, profiles.map((p) => h('option', { value: p.id }, p.name)));
  const rows = h('div'), res = h('div', { className: 'res', role: 'status' }), go = h('button', { className: 'btn main' }, 'Import');
  let want = {};
  const show = () => {
    const p = profiles.find((x) => x.id === who.value); want = {};
    const row = (k, t, note, has) => { const c = h('input', { type: 'checkbox', className: 'switch', id: k, checked: has, disabled: !has }); want[k] = c; return h('div', { className: 'row' }, h('label', { className: 't', htmlFor: k }, h('b', {}, t), h('small', {}, note)), c); };
    rows.replaceChildren(row('bookmarks', 'Bookmarks', p.bookmarks ? `${p.bookmarks} found` : 'None found', !!p.bookmarks), row('history', 'History', 'Up to 50,000 pages', p.history),
      ...(p.fox ? [row('cookies', 'Sign-ins', 'Copied directly from ' + p.browser, p.cookies)] : [row('extensions', 'Extensions', p.extensions.map((x) => x.name).join(', ') || 'None found', !!p.extensions.length),
      row('siteData', 'Site and extension data', 'Keeps some sites signed in, plus your extension settings. Replaces site data already in Browser553', p.siteData)]));
  };
  who.onchange = show; show();
  go.onclick = async () => {
    go.disabled = true; say = (t) => res.replaceChildren(line(t));
    const r = await call('importFrom', who.value, Object.fromEntries(Object.entries(want).map(([k, c]) => [k, c.checked])));
    const l = [], err = (n, x) => x.error && l.push(line(`${n}: ${x.error}`, true));
    if (r.bookmarks) err('Bookmarks', r.bookmarks) || l.push(line(`${r.bookmarks.n} bookmarks added`));
    if (r.history) err('History', r.history) || l.push(line(`${r.history.n} history pages added`));
    if (r.cookies) err('Sign-ins', r.cookies) || l.push(line(`${r.cookies.ok} sign-in cookies copied`));
    if (r.extensions) { if (!err('Extensions', r.extensions)) { l.push(line(`${r.extensions.ok.length} extensions installed`)); r.extensions.failed.forEach((f) => l.push(line('Not installed: ' + f, true))); } }
    if (r.siteData && !err('Site data', r.siteData)) l.push(line('Site data is ready. Restart Browser553 to finish.'), h('div', {}, h('button', { className: 'btn main', onclick: () => call('restart') }, 'Restart Browser553')));
    res.replaceChildren(...l); go.disabled = false;
  };
  box.replaceChildren(who, rows, h('div', { className: 'acts', style: { 'margin-top': '14px' } }, go), res, fromFile());
}
function part2() {
  const box = $('#sign'), start = h('button', { className: 'btn main' }, 'Get started');
  const list = [...new Map(profiles.filter((p) => !p.fox).map((p) => [p.browser, p])).values()], which = h('select', { className: 'field', 'aria-label': 'Browser' }, list.map((p, i) => h('option', { value: i }, p.browser)));
  if (!list.length) list.push({ browser: 'your browser', extPage: 'chrome://extensions' });
  start.onclick = async () => {
    const b = list[+which.value || 0], dir = await call('bridgeStart'), status = h('p', { role: 'status' }, `Waiting for ${b.browser}…`);
    const off = h('button', { className: 'btn', onclick: async () => { await call('bridgeStop'); part2(); } }, 'Cancel');
    box.replaceChildren(h('ol', {}, h('li', {}, `In ${b.browser}, open YouTube and make sure you’re signed in.`), h('li', {}, `In ${b.browser}, go to `, h('code', {}, b.extPage), ' ', copy(b.extPage)), h('li', {}, 'Turn on ', h('b', {}, 'Developer mode'), '.'),
      h('li', {}, 'Press ', h('b', {}, 'Load unpacked'), ' and choose this folder: ', h('code', {}, dir), ' ', copy(dir)), h('li', {}, 'Click the new ', h('b', {}, 'Browser553 Bridge'), ' icon, then ', h('b', {}, 'Send to Browser553'), '.')),
    h('div', { className: 'acts' }, h('button', { className: 'btn', onclick: () => call('bridgeShow') }, 'Show the folder'), off, status));
    const again = () => h('button', { className: 'btn', onclick: () => start.onclick() }, 'Try again');
    done = (r) => box.replaceChildren(r.google ? line('Your Google sign-in is here, so YouTube should open signed in.') : line(`No Google sign-in came across. Open YouTube in ${b.browser}, check that you’re signed in there, then try again. If you use several profiles, add the helper in the one that’s signed in.`, true), h('div', { className: 'acts', style: { margin: '10px 0' } }, r.google ? h('button', { className: 'btn main', onclick: () => call('newTab', 'https://www.youtube.com/') }, 'Open YouTube') : again()), line(`${r.ok} cookies copied${r.failed ? `, ${r.failed} skipped` : ''}.`), line('Some sites, such as banks, tie a sign-in to one browser and may ask you again.'),
      line('Now remove Browser553 Bridge from the other browser. It has done its job.'), h('div', { className: 'acts', style: { 'margin-top': '12px' } }, r.tabs > 0 && h('button', { className: 'btn main', onclick: async (e) => { const n = await call('braveTabs'); e.target.replaceWith(`${n} tabs added, asleep until you click them`); } }, `Bring over ${r.tabs} open tabs`)));
  };
  // Brave first: Chrome can lock a Google sign-in to itself.
  which.value = Math.max(0, list.findIndex((p) => p.browser === 'Brave'));
  box.replaceChildren(h('p', { className: 'hint' }, 'Browsers lock their sign-ins, so they have to hand them over themselves, using a small helper extension. For Firefox, use part 1.'), h('div', { className: 'acts' }, list[0].browser !== 'your browser' && which, start));
}
let done = () => {};
browser553.on('bridge', (r) => done(r));
function part3() {
  const steps = { 'Google Passwords': ['Open ', 'https://passwords.google.com/options', 'Press ', 'Download file', ' next to Export passwords.'] };
  for (const p of profiles) steps[p.browser] = p.fox ? ['Open ', p.pwPage, 'Open the menu (top right) and press ', 'Export passwords', '.'] : ['Open ', p.pwPage, 'Next to Export passwords, press ', p.browser === 'Microsoft Edge' ? 'Export' : 'Download file', '.'];
  steps['Password manager'] = ['Open your password manager', '', 'Export as ', 'CSV', '.'];
  const from = h('select', { className: 'field', 'aria-label': 'Passwords from' }, Object.keys(steps).map((k) => h('option', {}, k))), how = h('ol');
  const tell = () => { const [a, u, b, c, d] = steps[from.value]; how.replaceChildren(h('li', {}, a, u && h('code', {}, u), ' ', u && copy(u), from.value === 'Google Passwords' && ' in the browser where you’re signed in to Google.'), h('li', {}, b, h('b', {}, c), d), h('li', {}, 'Choose that file here.')); }; from.onchange = tell; tell();
  const box = $('#pw'), res = h('div', { className: 'res', role: 'status' });
  const pick = h('button', { className: 'btn main', onclick: async () => {
    try {
      const r = await call('passwordsImport'); if (!r) return;
      const del = h('button', { className: 'btn main', onclick: async () => { await call('passwordsDeleteFile'); del.replaceWith('File deleted.'); } }, `Delete ${r.file}`);
      res.replaceChildren(line(`${r.n} passwords saved and encrypted.`), line('The exported file is not protected: anyone who opens it can read your passwords.'), h('div', {}, del));
    } catch (e) { res.replaceChildren(line(e.message.replace(/^.*?Error: /, ''), true)); }
  } }, 'Choose the file');
  box.replaceChildren(h('div', { style: { 'margin-bottom': '12px' } }, from), how, h('div', { className: 'acts' }, pick), res);
}
ready.then(async () => { profiles = await call('importScan'); part1(); part2(); part3(); if (new URLSearchParams(location.search).get('go') && profiles.some((p) => !p.fox)) await $('#sign .main').onclick(); jump(); });
