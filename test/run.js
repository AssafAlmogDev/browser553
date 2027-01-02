// End-to-end test: drives the real app with a throwaway profile, a fake Brave profile and a local website.
//   npm test            (runs every part at once; SHOTS=folder keeps screenshots)
const { app, webContents } = require('electron');
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
const { DatabaseSync } = require('node:sqlite');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'browser553-test-'));
process.env.BROWSER553_DATA = path.join(tmp, 'data'); process.env.BROWSER553_FAKE_HOME = path.join(tmp, 'home'); process.env.BROWSER553_DOWNLOADS = path.join(tmp, 'dl'); fs.mkdirSync(path.join(tmp, 'dl'));
const shots = process.env.SHOTS, part = process.env.PART; // browse | look | data | tools | net | online | youtube
if (!process.env.OCC) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); // several test windows overlap
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); // a pretend microphone and camera, never the real ones
process.on('uncaughtException', (e) => { failed.push('uncaught: ' + e.message); console.log('FAIL  UNCAUGHT', e.stack); });
process.on('unhandledRejection', (e) => { failed.push('unhandled: ' + (e && e.message)); console.log('FAIL  UNHANDLED', e && e.stack); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = []; let pass = 0, failed = [], clock = Date.now();
const ok = (name, v, extra = '') => { if (v) pass++; else failed.push(name); console.log((v ? 'ok    ' : 'FAIL  ') + String(Date.now() - clock).padStart(5) + ' ms  ' + name + (v ? '' : '  ' + extra + (errs.length ? '\n      page errors: ' + errs.slice(-3).join(' | ') : ''))); clock = Date.now(); };
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch {} await sleep(60); } return v; };
setTimeout(() => { console.log('FAIL  timed out'); app.exit(2); }, 170000);

// fake Brave and Firefox profiles
const prof = path.join(tmp, 'home/BraveSoftware/Brave-Browser/User Data/Default'), fox = path.join(tmp, 'home/Mozilla/Firefox/Profiles/abc.default-release'), extId = 'abcdefghijklmnopabcdefghijklmnop';
fs.mkdirSync(path.join(prof, 'Extensions', extId, '1.0_0'), { recursive: true }); fs.mkdirSync(path.join(prof, 'Local Storage/leveldb'), { recursive: true });
fs.writeFileSync(path.join(prof, 'Preferences'), '{}'); fs.writeFileSync(path.join(prof, 'Local Storage/leveldb/marker.txt'), 'x');
fs.writeFileSync(path.join(prof, 'Extensions', extId, '1.0_0/manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Old one', version: '1.0' }));
fs.writeFileSync(path.join(prof, 'Bookmarks'), JSON.stringify({ roots: { bookmark_bar: { name: 'Bookmarks bar', children: [{ type: 'url', name: 'A', url: 'https://a.example/' }, { type: 'folder', name: 'Work', children: [{ type: 'url', name: 'B', url: 'https://b.example/' }, { type: 'url', name: 'bad', url: 'javascript:alert(1)' }] }] }, other: { name: 'Other bookmarks', children: [] } } }));
{ const d = new DatabaseSync(path.join(prof, 'History')); d.exec('CREATE TABLE urls(id INTEGER PRIMARY KEY,url TEXT,title TEXT,visit_count INTEGER,last_visit_time INTEGER,hidden INTEGER)');
  d.prepare('INSERT INTO urls(url,title,visit_count,last_visit_time,hidden) VALUES(?,?,?,?,0)').run('https://hist.example/x', 'Hist', 9, 13400000000000000n); d.close(); }

fs.mkdirSync(fox, { recursive: true }); fs.writeFileSync(path.join(fox, 'prefs.js'), '');
{ const d = new DatabaseSync(path.join(fox, 'places.sqlite')); d.exec('CREATE TABLE moz_places(id INTEGER PRIMARY KEY,url TEXT,title TEXT,visit_count INTEGER,last_visit_date INTEGER,hidden INTEGER DEFAULT 0);CREATE TABLE moz_bookmarks(id INTEGER PRIMARY KEY,type INTEGER,fk INTEGER,parent INTEGER,position INTEGER,title TEXT,guid TEXT)');
  d.exec("INSERT INTO moz_places VALUES(1,'https://fox.example/p','Fox page',4,1750000000000000,0);INSERT INTO moz_bookmarks VALUES(1,2,NULL,0,0,'','root________'),(3,2,NULL,1,0,'toolbar','toolbar_____'),(5,2,NULL,3,0,'Reading',NULL),(6,1,1,5,0,'Fox mark',NULL)"); d.close();
  const c = new DatabaseSync(path.join(fox, 'cookies.sqlite')); c.exec('CREATE TABLE moz_cookies(id INTEGER PRIMARY KEY,originAttributes TEXT DEFAULT \'\',name TEXT,value TEXT,host TEXT,path TEXT,expiry INTEGER,isSecure INTEGER,isHttpOnly INTEGER,sameSite INTEGER)'); c.prepare("INSERT INTO moz_cookies(name,value,host,path,expiry,isSecure,isHttpOnly,sameSite) VALUES('foxsid','9','.fox.example','/',?,1,1,1)").run(Math.floor(Date.now() / 1000) + 90000); c.close(); }

const VIDEO = `<video id=v width=640 height=360 disablepictureinpicture></video><script>
const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d');let i=0;setInterval(()=>{g.fillStyle='hsl('+(i++*3%360)+' 80% 60%)';g.fillRect(0,0,640,360)},50);
const a=new AudioContext(),o=a.createOscillator(),k=a.createGain(),d=a.createMediaStreamDestination();k.gain.value=.002;o.connect(k).connect(d);o.start();
const s=c.captureStream(20);s.addTrack(d.stream.getAudioTracks()[0]);v.srcObject=s;v.play();</script>`;
const PAGES = {
  '/': '<title>Home</title><h1>Hello</h1><a id=l href="/two" target=_blank>two</a>', '/two': '<title>Two</title>two',
  '/video': '<title>Video</title>' + VIDEO, '/frame': '<title>Frame</title><iframe src="http://localhost:PORT/video" width=700 height=420 allow="autoplay"></iframe>',
  '/login': '<title>Login</title><form action="/two"><input name=user autocomplete=username><input type=password name=p><button>Go</button></form>',
  '/evil': '<title>Evil</title><script>try{location="browser553://settings/"}catch(e){}</script>', '/note': '<title>Note</title><textarea id=t></textarea>',
};
let PORT;
const server = http.createServer((q, r) => { const p = PAGES[q.url.split('?')[0]]; r.writeHead(p ? 200 : 404, { 'Content-Type': 'text/html', ...(q.url === '/' ? { 'Set-Cookie': 'seen=1' } : {}) }); r.end((p || '').replace('PORT', PORT)); });

(async () => {
  await new Promise((r) => server.listen(0, r)); PORT = server.address().port; const base = `http://127.0.0.1:${PORT}`;
  const t0 = Date.now(), { ctx, CMD, toUrl, saveSettings } = require('../src/main.js');
  app.removeAllListeners('window-all-closed');
  const w = await until(() => [...ctx.windows][0], 30000); await until(() => w.win.isVisible() && w.active && !w.active.wc.isLoading()); console.log('window visible after', Date.now() - t0, 'ms');
  const ui = w.win.webContents, js = (wc, s, g) => wc.executeJavaScript(s, g);
  const watch = (wc) => wc.on('console-message', (e) => { if (process.env.VERBOSE) console.log('page:', e.message); if (e.level === 'error' && !/^chrome-extension:/.test(e.sourceId || wc.getURL()) && !/navigate-to|inline event handler|https:\/\/example\.com\//.test(e.message) && !/favicon|ERR_NAME|Failed to load resource/.test(e.message)) errs.push(wc.getURL().slice(0, 50) + ' ' + e.message); });
  watch(ui); app.on('web-contents-created', (_e, wc) => watch(wc));
  const shot = async (n, wc) => { if (shots) fs.mkdirSync(shots, { recursive: true }); else if (!wc) return; await sleep(350); if (wc && w.overlay && wc === w.overlay.webContents) { const b = w.overlay.getBounds(); ok('panel is really visible: ' + n, w.overlayKind && w.overlay.getVisible() && b.height > 40 && b.width > 200 && b.height >= await js(wc, 'box.offsetHeight'), w.overlayKind + JSON.stringify(b)); } if (!shots) return; try { fs.writeFileSync(path.join(shots, part + '-' + n + '.png'), (await (wc || w.active.wc).capturePage()).toPNG()); } catch (e) { console.log('no picture:', n, e.message); } };
  
  const go = async (u) => { w.active.wc.loadURL(u).catch(() => {}); await until(() => w.active.wc.getURL().startsWith(u) && !w.active.wc.isLoading()); };

  if (part === 'browse') {
  ok('first run shows the introduction', await until(() => js(w.active.wc, 'document.querySelector("#s h1")?.ariaLabel.includes("Browser553")&&!document.body.innerText.includes("[object")'))); await sleep(2500); await shot('intro0'); for (const i of [1, 2, 3, 4, 5, 6]) { await js(w.active.wc, `show(${i})`); await sleep(1900); await shot('intro' + i); } await js(w.active.wc, 'show(5)'); await sleep(200); ok('it offers to bring your data', await js(w.active.wc, '!!document.querySelector("#imp")')); await js(w.active.wc, 'show(SCENES.length-1)'); ok('and to pick a look', await until(() => js(w.active.wc, 'document.querySelectorAll(".th").length===6'))); await sleep(900); await shot('welcome');
  ok('page area is placed below the toolbar', await until(() => w.slot.y > 80 && w.slot.width > 900), JSON.stringify(w.slot));
  ok('address box understands input', toUrl('example.com') === 'https://example.com' && toUrl('localhost:3000') === 'http://localhost:3000' && toUrl('what is 2.5').includes('google') && toUrl('me@x.com').includes('google'));

  await go(base + '/'); ok('opens a site', (await until(() => w.active.title === 'Home')));
  ok('tab shows its title', await until(() => js(ui, 'document.querySelector(".tab .n").textContent==="Home"')));
  await js(w.active.wc, 'document.querySelector("#l").click()', true);
  ok('link opens a new tab', await until(() => w.tabs.length === 2 && w.active.title === 'Two'));
  w.removeTab(w.active); ok('close tab', w.tabs.length === 1); w.reopen(); ok('reopen closed tab', await until(() => w.tabs.length === 2 && w.active.wc.getURL().endsWith('/two')));
  ok('history is recorded', ctx.history.recent('two').length === 1);
  await until(() => !w.active.loading); await sleep(500); await js(ui, 'url.focus();url.value="hom";url.oninput().catch(e=>String(e.message)+document.activeElement.id)').then((x)=>x&&console.log('sug:',x)); ok('suggestions appear', await until(() => js(w.overlay.webContents, 'document.querySelectorAll(".s").length>1'))); await shot('suggest', w.overlay.webContents); w.hideOverlay();

  // security
  await go(base + '/evil'); await sleep(400); ok('sites cannot open Browser553 pages', !w.active.wc.getURL().startsWith('browser553:'), w.active.wc.getURL());
  ok('sites get no Browser553 API', await js(w.active.wc, 'typeof browser553==="undefined"'));

  // PiP
  const pipShown = (wc) => js(wc, '!!document.pictureInPictureElement');
  await go(base + '/video'); await until(() => js(w.active.wc, 'v.readyState>2')); await until(() => ctx.pipExt);
  ok('PiP opens, even where the site turned it off', (await CMD.pip(w)) === 'opened' && await pipShown(w.active.wc));
  if (process.env.PIP_HOLD) { fs.writeFileSync(process.env.PIP_HOLD, 'ready'); await sleep(9000); }
  ok('PiP closes again', (await CMD.pip(w)) === 'closed' && !(await pipShown(w.active.wc)));
  await go(base + '/video?2'); await until(() => js(w.active.wc, 'v.readyState>2')); await sleep(500);
  w.active.wc.sendInputEvent({ type: 'mouseMove', x: 300, y: 200 }); await sleep(200); w.active.wc.sendInputEvent({ type: 'mouseMove', x: 304, y: 204 });
  ok('extension shows its button on hover', await until(() => js(w.active.wc, '!!document.querySelector("browser553-pip")'), 3000)); await shot('pip-button');
  const c = await js(w.active.wc, '(()=>{const r=v.getBoundingClientRect();return [Math.round(r.left+r.width/2),Math.round(r.top+30)]})()');
  for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) { w.active.wc.sendInputEvent({ type, x: c[0], y: c[1], button: 'left', clickCount: 1 }); await sleep(120); }
  ok('extension button pops the video out', await until(() => pipShown(w.active.wc), 3000)); await CMD.pip(w);
  // The button gets out of the way after 5 seconds, also with the mouse resting on it.
  await go(base + '/video?3'); await until(() => js(w.active.wc, 'v.readyState>2')); await sleep(500);
  await js(w.active.wc, 'window.hits=0;v.addEventListener("click",()=>{hits++});0');
  const mouse = async (x, y, click) => { for (const type of click ? ['mouseMove', 'mouseDown', 'mouseUp'] : ['mouseMove']) { w.active.wc.sendInputEvent({ type, x, y, button: 'left', clickCount: 1 }); await sleep(130); } };
  const onButton = () => js(w.active.wc, `document.elementFromPoint(${c[0]},${c[1]})?.tagName`);
  await mouse(300, 200); await mouse(304, 204); await mouse(...c); ok('the button is in front at first', (await onButton()) === 'BROWSER553-PIP', await onButton());
  await sleep(3500); ok('it stays while you point at it', (await onButton()) === 'BROWSER553-PIP');
  await sleep(1800); ok('it is gone after 5 seconds', (await onButton()) === 'VIDEO', await onButton()); await shot('pip-gone');
  await mouse(c[0] + 3, c[1]); await mouse(...c, true); ok('a click then reaches what is behind it', (await js(w.active.wc, 'hits')) === 1 && !(await pipShown(w.active.wc)) && (await onButton()) === 'VIDEO');
  const off = await js(w.active.wc, '(()=>{const r=v.getBoundingClientRect();return [Math.round(r.left+20),Math.round(r.bottom+25)]})()');
  await mouse(...off); await mouse(300, 200); await mouse(304, 204); ok('it comes back when you leave the video and return', (await onButton()) === 'BROWSER553-PIP', JSON.stringify([off, await onButton()]));
  await go(base + '/frame'); await sleep(1200); const inner = () => w.active.wc.mainFrame.framesInSubtree[1];
  ok('PiP works inside another site’s frame', (await CMD.pip(w)) === 'opened' && await inner().executeJavaScript('!!document.pictureInPictureElement')); await CMD.pip(w);
  const vid = w.active; vid.wc.isCurrentlyAudible = () => true; /* tests run muted, and then Chromium reports silence */ w.addTab(); ok('auto pop-out when switching tabs', await until(() => vid.autoPipped)); w.activate(vid); ok('goes back when you return', await until(async () => !(await inner().executeJavaScript('!!document.pictureInPictureElement'))));
  w.removeTab(vid);
  }

  if (part === 'look') {
  // night mode, themes, settings
  await go(base + '/'); const after = () => js(w.active.wc, 'getComputedStyle(document.documentElement,"::after").backgroundColor+getComputedStyle(document.documentElement,"::after").content');
  saveSettings({ night: { on: true, level: 40, warm: 0 } }); ok('night mode dims websites', await until(async () => (await after()).startsWith('rgb(0, 0, 0)"')), await after());
  const bright = async () => { const b = (await w.active.wc.capturePage()).toBitmap(); return b[b.length - 4000]; }; await sleep(300); const dimmed = await bright();
  await go(base + '/two'); ok('stays dim on the next page', await until(async () => (await after()).startsWith('rgb(0, 0, 0)"')));
  saveSettings({ night: { on: false } }); ok('night mode turns off', await until(async () => !(await after()).includes('""'))); await sleep(300); const full = await bright(); ok('pixels really are darker', dimmed < full * 0.7, `${dimmed} vs ${full}`);
  const { nightNow } = require('../src/night'); const at = (h) => new Date(2026, 0, 1, h); ok('night schedule crosses midnight', nightNow({ auto: true, from: '21:00', to: '07:00' }, at(23)) && nightNow({ auto: true, from: '21:00', to: '07:00' }, at(3)) && !nightNow({ auto: true, from: '21:00', to: '07:00' }, at(12)));
  const Themes = require('../ui/themes'), ids = new Set(Themes.themes.map((t) => t.id));
  const weak = Themes.themes.filter((t) => !Themes.valid(t) || Themes.contrast(t.text, t.card) < 4.5 || Themes.contrast(t.accent, t.card) < 3 || Math.min(Themes.contrast(Themes.vars(t)['--frame'], t.bg), Themes.contrast(Themes.vars(t)['--frame'], t.bg2)) < 3);
  ok(`${ids.size} themes, all unique and readable`, ids.size === Themes.themes.length && ids.size >= 60 && !weak.length, weak.map((t) => t.name).join(', '));
  w.open('themes/'); const n = Themes.themes.length + Themes.LOOKS.length; ok('gallery shows every theme', await until(() => js(w.active.wc, `document.querySelectorAll(".th").length===${n}`))); await shot('themes');
  await js(w.active.wc, '[...document.querySelectorAll(".th")].find(b=>b.textContent==="Galaxy").click()'); ok('clicking a theme applies it everywhere', await until(() => js(ui, 'document.documentElement.style.getPropertyValue("--accent")==="#b794ff"'))); await shot('themes-galaxy'); await shot('ui-galaxy', ui);
  await js(w.active.wc, 'document.querySelector("#new").click();[...document.querySelectorAll("#maker .btn")].find(b=>b.textContent==="Random colours").click()'); await shot('maker'); await js(w.active.wc, '[...document.querySelectorAll("#maker .btn")].find(b=>b.textContent==="Save and use").click()');
  ok('making a theme saves and uses it', await until(() => ctx.settings.data.customThemes.length === 1 && ctx.settings.data.theme === ctx.settings.data.customThemes[0].id)); saveSettings({ theme: 'marshmallow' });
  await until(() => js(w.active.wc, '!!document.querySelector(".pv[data-shape]")')); await js(w.active.wc, '[...document.querySelectorAll(".th")].find(b=>b.textContent.endsWith("Hacker")).click()');
  ok('a look changes font, shape and colours together', await until(() => js(ui, 'document.documentElement.dataset.shape==="line" && getComputedStyle(document.documentElement).fontFamily.includes("Cascadia")'))); await shot('ui-hacker', ui);
  const L = Themes.LOOKS; for (const l of L.slice(1, 7)) { const { name: _n, ...set } = l; saveSettings(set); await shot('ui-look-' + l.name.replace(/\W/g, ''), ui); } saveSettings({ theme: 'marshmallow', font: 'system', shape: 'pill', effect: 'none', radius: 18, pattern: 'dots' });
  w.open('settings/'); ok('settings page', await until(() => js(w.active.wc, 'document.querySelectorAll("#nav button").length===20 && document.querySelectorAll(".row").length>=9'))); await shot('settings');
  await js(w.active.wc, '[...document.querySelectorAll(".seg button")].find(b=>b.textContent==="On the side").click()'); ok('tabs move to the side', await until(() => w.slot.x > 200)); await shot('ui-side', ui); saveSettings({ tabs: 'top' }); saveSettings({ tabs: 'bad' }); ok('bad settings are refused', ctx.settings.data.tabs === 'top');
  await js(ui, '$("#menu").click()'); ok('quick panel opens', await until(() => w.overlayKind === 'panel' && js(w.overlay.webContents, 'document.querySelectorAll(".tile").length===15') && w.overlay.getBounds().height > 380), JSON.stringify(w.overlay.getBounds())); await shot('panel', w.overlay.webContents); w.hideOverlay();
  }

  if (part === 'data') {
  // passwords
  await go(base + '/login'); await js(w.active.wc, 'document.querySelector("[name=user]").value="sam";document.querySelector("[name=p]").value="pw,1\\"";document.querySelector("button").click()', true);
  ok('offers to save a password', await until(() => w.bars.length === 1)); await shot('ui-bar', ui); w.answer(w.bars[0].id, 'Save'); await until(() => ctx.vault.forOrigin(base).length);
  ok('vault file is encrypted', !fs.readFileSync(ctx.vault.path).includes('sam')); await go(base + '/login'); CMD.fill(w); ok('fills it back in', await until(() => js(w.active.wc, 'document.querySelector("[name=p]").value==="pw,1\\""')));
  const im = require('../src/importer'); ok('reads Brave password export', im.importPasswords('name,url,username,password,note\r\nx,https://q.example/login,"a,b","p""1",\r\nx,android://z,b,c,\r\n', ctx.vault) === 1 && ctx.vault.forOrigin('https://q.example')[0].password === 'p"1');

  // sleeping
  await go(base + '/note'); const note = w.active; await js(note.wc, 't.value="draft"'); w.addTab({ url: base + '/' }); ok('half-typed tab stays awake', (await note.sleep()) === false); w.activate(note); await js(note.wc, 't.value=""'); w.activate(w.tabs.at(-1)); await sleep(300);
  ok('unused tab sleeps', (await note.sleep()) === true && note.asleep); w.activate(note); ok('and wakes with its history', await until(() => note.wc.getURL().endsWith('/note') && note.wc.navigationHistory.canGoBack()));

  // import
  w.open('import/'); ok('import page finds other browsers', await until(() => js(w.active.wc, 'document.querySelectorAll(".bcard[data-id]").length===2'))); await shot('import'); await js(w.active.wc, '[...document.querySelectorAll(".bcard[data-id]")].find((b) => !/fox/i.test(b.dataset.id)).click()'); ok('and what is in them', await until(() => js(w.active.wc, 'document.querySelector("#scan").textContent.includes("2 found")'))); await shot('import2');
  { await js(w.active.wc, 'P=null;passwords([],[],"google")'); await until(() => js(w.active.wc, '!!document.querySelector("#pw ol")')); await sleep(300); const f = path.join(process.env.BROWSER553_DOWNLOADS, 'Google Passwords.csv'); fs.writeFileSync(f, 'name,url,username,password\nx,https://pw.example/,me,abc12\n'); ok('exported passwords are picked up by themselves', await until(() => js(w.active.wc, 'document.body.innerText.includes("1 password saved")'), 8000)); await shot('import-pw'); await js(w.active.wc, '[...document.querySelectorAll("button")].find((b) => b.textContent.startsWith("Delete Google")).click()'); ok('and the file can be deleted', await until(() => !fs.existsSync(f))); }
  const r = await CMD.importFrom(w, (await CMD.importScan()).find((x) => !x.fox).id, { bookmarks: true, history: true, extensions: true, siteData: true });
  ok('bookmarks import', r.bookmarks.n === 2 && ctx.bookmarks.data[1].folder === 'Work'); const hh = ctx.history.recent('hist.example')[0]; ok('history import', r.history.n === 1 && hh.visits === 9 && new Date(hh.last).getFullYear() === 2025, JSON.stringify([r.history, hh]));
  ok('missing extension is reported, not hidden', r.extensions.failed.length === 1, JSON.stringify(r.extensions)); ok('site data is staged', fs.existsSync(path.join(tmp, 'data/pending-site-data/Local Storage/leveldb/marker.txt')), JSON.stringify(r.siteData));
  const fr = await CMD.importFrom(w, (await CMD.importScan()).find((x) => x.fox).id, { bookmarks: true, history: true, cookies: true });
  ok('Firefox bookmarks, history and sign-ins', fr.bookmarks.n === 1 && fr.history.n === 1 && fr.cookies.ok === 1 && (await ctx.session.cookies.get({ name: 'foxsid' }))[0]?.httpOnly && ctx.bookmarks.data.at(-1).title === 'Fox mark', JSON.stringify(fr));
  { const s = { id: 'chrome|Default' }, real = im.source; im.source = () => ({ key: 'chrome', name: 'Default', label: 'Google Chrome', extPage: 'chrome://extensions', fox: false }); const was = CMD.copy; CMD.copy = () => {}; try { const r = await CMD.bringByHand(w, s.id), t = fs.readFileSync(r.guide, 'utf8'); ok('the other browser shows what to press, not an empty page', /Google Chrome is ready/.test(t) && t.includes('chrome://extensions') && /Load unpacked/.test(t) && t.includes('Browser553 Bridge')); } finally { im.source = real; CMD.copy = was; await CMD.bringStop(); } }
  ok('bookmarks file', im.parseBookmarksFile('<DL><p><DT><H3>Food</H3><DL><p><DT><A HREF="https://soup.example/" ADD_DATE="1">Soup &amp; more</A></DL><p></DL>').some((b) => b.title === 'Soup & more' && b.folder.endsWith('Food')));
  ok('Google Passwords file', im.importPasswords('name,url,username,password,note\nsite,https://g.example/,me@x.example,secret1,\n', ctx.vault) === 1);
  const dir = await CMD.bridgeStart(w), cfg = fs.readFileSync(path.join(dir, 'config.js'), 'utf8'), { port, token } = JSON.parse(cfg.slice(cfg.indexOf('{'), cfg.lastIndexOf('}') + 1));
  const post = (tok) => fetch(`http://127.0.0.1:${port}/bridge`, { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: JSON.stringify({ cookies: [{ domain: '.c.example', name: 'sid', value: '1', path: '/', secure: true, httpOnly: true, sameSite: 'no_restriction', expirationDate: Date.now() / 1000 + 9999 }, { domain: 'h.example', hostOnly: true, session: true, name: '__Host-x', value: '2', path: '/', secure: true, sameSite: 'lax' }], tabs: [{ url: 'https://t.example/', title: 'T' }] }) });
  ok('bridge refuses the wrong secret', (await post('nope')).status === 403); ok('bridge accepts sign-ins', (await (await post(token)).json()).ok === 2);
  ok('cookies are stored', (await ctx.session.cookies.get({ name: 'sid' }))[0]?.httpOnly && (await ctx.session.cookies.get({ name: '__Host-x' })).length === 1); ok('bridge closes afterwards', await until(() => post(token).then(() => false, () => true)));
  ok('Brave tabs arrive asleep', CMD.braveTabs(w) === 1 && w.tabs.at(-1).asleep);

  // private window
  const pw = CMD.newWindow(w, true) || await until(() => [...ctx.windows].find((x) => x.isPrivate)); await until(() => pw.active); pw.active.wc.loadURL(base + '/?priv'); await until(() => pw.active.title === 'Home'); ok('private window leaves no history', ctx.history.recent('priv').length === 0); pw.win.close();
  }

  if (part === 'tools') {
    const ov = () => w.overlay.webContents, type = async (s) => { ui.focus(); await js(ui, 'url.focus();url.value=""'); for (const ch of s) { ui.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(40); } await sleep(150); };
    // recognised sites
    await go(base + '/'); let r = await CMD.siteSave(w, { name: 'My thing', url: `127.0.0.1:${PORT}`, alias: 'coolthing.test', complete: true }, true);
    ok('names a site', r.ok && toUrl('coolthing.test') === base + '/' && toUrl('coolthing.test/two') === base + '/two', toUrl('coolthing.test/two'));
    ok('org. opens the original', toUrl('org.coolthing.test') === 'https://coolthing.test/', toUrl('org.coolthing.test'));
    r = await CMD.siteSave(w, { name: 'Other', url: 'https://other.example', alias: 'coolthing.test' }); ok('warns when the name is taken', !r.ok && /already/.test(r.used));
    await type('coolt'); ok('finishes the name while typing', (await js(ui, 'url.value')) === 'coolthing.test' && (await js(ui, 'url.selectionStart')) === 5, await js(ui, 'url.value')); w.hideOverlay();
    await go(base + '/'); w.active.wc.focus(); ok('shows the name in the address box', await until(() => js(ui, 'url.blur(),url.value==="coolthing.test"')), await js(ui, 'url.value')); await shot('ui-named', ui);
    // search engines
    saveSettings({ search: 'duckduckgo' }); ok('search engine changes', /duckduckgo/.test(toUrl('two words'))); saveSettings({ engines: [{ id: 'my-1', name: 'Mine', url: 'https://find.example/?x=%s' }] }); saveSettings({ search: 'my-1' }); ok('own search engine works', toUrl('two words') === 'https://find.example/?x=two%20words', toUrl('two words')); saveSettings({ search: 'google' });
    // zoom
    CMD.zoom(w, 1); ctx.zoom(w, 1); ok('zoom opens a bubble with the percentage', await until(() => w.overlayKind === 'zoom' && js(ov(), 'document.querySelector("#box,.zoom") && document.querySelector("select").value !== "100"'))); await sleep(200); await shot('zoom', ov());
    await js(ov(), '[...document.querySelectorAll("button")].find(b=>b.textContent==="Reset").click()'); ok('reset goes back to 100%', await until(() => CMD.zoomNow(w) === 100)); ok('the bubble leaves by itself', await until(() => !w.overlayKind, 6000));
    // panels
    const id = 'eeeeffffgggghhhhiiiijjjjkkkkllll', d = path.join(tmp, 'ext'); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Tiny', version: '1', action: { default_popup: 'p.html' } })); fs.writeFileSync(path.join(d, 'p.html'), 'hi');
    const tiny = await ctx.session.extensions.loadExtension(d), has = async () => (await CMD.extensions(w)).find((x) => x.id === tiny.id);
    await js(ui, '$("#puzzle").click()'); ok('puzzle button lists extensions', await until(() => js(ov(), 'document.body.textContent.includes("Tiny")'))); await shot('exts', ov()); w.hideOverlay();
    const btn = `(()=>{const b=document.querySelector("browser-action-list")?.shadowRoot.querySelector('[id="${tiny.id}"]');return b?getComputedStyle(b).display:"none"})()`;
    ok('its button is in the toolbar', await until(async () => (await js(ui, btn)) !== 'none')); CMD.extensionShow(w, tiny.id, false); ok('hides from the toolbar', await until(async () => (await js(ui, btn)) === 'none') && (await has()).shown === false);
    await CMD.extensionOn(w, tiny.id, false); ok('turns off', (await has()).on === false && !ctx.session.extensions.getExtension(tiny.id)); await CMD.extensionOn(w, tiny.id, true); ok('and on again', (await has()).on);
    // sound
    await go(base + '/video'); const loud = w.active; loud.wc.isCurrentlyAudible = () => true; ok('mixer lists the tab', await until(() => CMD.mixer().length === 1)); await js(ui, '$("#sound").click()'); await until(() => js(ov(), '!!document.querySelector(".mix input")')); await shot('mixer', ov()); w.hideOverlay();
    const real = () => js(loud.wc, '(()=>{const f=document.createElement("iframe");document.body.append(f);const g=Object.getOwnPropertyDescriptor(f.contentWindow.HTMLMediaElement.prototype,"volume").get.call(v);f.remove();return g+"/"+v.volume})()');
    await js(loud.wc, 'v.volume=0.8'); CMD.volume(w, loud.id, 0.5); ok('mixer really changes the sound, without the site noticing', await until(async () => (await real()) === '0.4000000059604645/0.8' || /^0\.40*\d*\/0\.8/.test(await real())), await real()); await js(loud.wc, 'v.volume=0.6'); ok('stays lowered when the site changes volume', /^0\.30*\d*\/0\.6/.test(await real()), await real()); CMD.volume(w, loud.id, 1); ok('and brings it back', await until(async () => /^0\.60*\d*\/0\.6/.test(await real())), await real());
    // hidden tabs
    PAGES['/tick'] = '<title>Tick</title><script>n=0;setInterval(()=>n++,50)</script>'; w.addTab({ url: base.replace('127.0.0.1', 'localhost') + '/tick' }); const tick = w.active; await until(() => tick.title === 'Tick' && !tick.wc.isLoading()); w.activate(loud); await sleep(300);
    ok('hidden tab pauses', await tick.freeze() === true && tick.frozen); const info = CMD.tabInfo(w, tick.id); ok('shows the memory of a tab', info.mb > 5 && info.frozen, JSON.stringify(info)); ok('a tab with sound is not paused', (w.activate(tick), await sleep(200), await loud.freeze() === false));
    const n1 = await js(tick.wc, 'n'); await sleep(400); ok('carries on when you come back', (await js(tick.wc, 'n')) > n1 && !tick.frozen);
    // cookies
    await CMD.cookieSave(w, { name: 'a', value: '1', domain: 'cook.example', path: '/', secure: true, httpOnly: true, sameSite: 'lax', expirationDate: Date.now() / 1000 + 5000 }); let c = (await CMD.cookies(w, 'cook.example'))[0]; ok('adds a cookie', c && c.httpOnly);
    await CMD.cookieSave(w, { ...c, name: 'b', value: '2' }, c); c = await CMD.cookies(w, 'cook.example'); ok('edits and renames it', c.length === 1 && c[0].name === 'b' && c[0].value === '2', JSON.stringify(c)); w.open('library/?q=cook.example#cookies'); ok('the cookie page speaks plain words', await until(() => js(w.active.wc, '!!document.querySelector("details .cwg")'))); await js(w.active.wc, 'document.querySelector("[data-v=names]").click()'); await until(() => js(w.active.wc, '!!document.querySelector("details .it")')); await js(w.active.wc, 'document.querySelector("details .it .w").click()'); await shot('cookies'); await CMD.cookieRemove(w, c); ok('deletes it', !(await CMD.cookies(w, 'cook.example')).length);
    // history
    ctx.history.visit('https://old.example/1', 'Old'); CMD.historyTitle(w, 'https://old.example/1', 'Renamed'); ok('renames history', ctx.history.recent('Renamed').length === 1); CMD.historySite(w, 'old.example'); ok('deletes a site from history', !ctx.history.recent('old.example').length);
    saveSettings({ historyNever: ['127.0.0.1'] }); await go(base + '/two?never'); ok('never saves chosen sites', !ctx.history.recent('never').length); saveSettings({ historyNever: [], historyDays: 0 }); await go(base + '/two?off'); ok('history can be off', !ctx.history.recent('two?off').length); saveSettings({ historyDays: 365 });
    // planner
    const { next } = require('../src/planner'), D = (...a) => new Date(...a); ok('31st repeats on the last day of short months', next({ date: '2026-01-31', time: '10:00', repeat: 'monthly' }, D(2026, 1, 1)).getDate() === 28); ok('29 February birthday', next({ date: '2024-02-29', time: '', repeat: 'yearly' }, D(2025, 0, 1)).getDate() === 28); ok('weekly', next({ date: '2026-01-05', time: '09:00', repeat: 'weekly' }, D(2026, 5, 3)).getDay() === 1);
    CMD.plan(w, 'timer', { seconds: 1, label: 'Tea' }); ok('timer rings', await until(() => ctx.planner.fired?.title === 'Tea')); const soon = D(Date.now() + 86400e3); CMD.plan(w, 'save', { title: 'Sam', kind: 'birthday', date: `${soon.getFullYear() - 30}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`, before: 1440 * 7 }); ok('birthday reminds ahead', await until(() => /Sam/.test(ctx.planner.fired.title)), JSON.stringify(ctx.planner.fired)); await sleep(300); ctx.planner.fired = null; await sleep(500); ok('and only once', !ctx.planner.fired);
    await js(ui, '$("#clock").click()'); ok('clock panel', await until(() => js(ov(), 'document.querySelectorAll(".cal button").length===42'))); await sleep(200); await shot('time', ov()); await js(ov(), '[...document.querySelectorAll(".dayhd .btn")][0].click()'); await sleep(200); await shot('time-add', ov());
    for (const v of ['Timer', 'Stopwatch', 'Clock']) { await js(ov(), `[...document.querySelectorAll(".seg button")].find(b=>b.textContent==="${v}").click()`); await sleep(150); await shot('time-' + v, ov()); } w.hideOverlay();
    // hide part of a page
    await go(base + '/'); const pick = w.active.pick(); await sleep(300); const h1 = await js(w.active.wc, '(()=>{const r=document.querySelector("h1").getBoundingClientRect();return[Math.round(r.x+20),Math.round(r.y+15)]})()'); for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) { w.active.wc.sendInputEvent({ type, x: h1[0], y: h1[1], button: 'left', clickCount: 1 }); await sleep(100); } await pick;
    const gone = () => js(w.active.wc, 'getComputedStyle(document.querySelector("h1")).display==="none"'); ok('hides what you click', await until(gone)); saveSettings({ adblock: 'standard' }); await until(() => ctx.blocker, 15000); await go(base + '/two'); await go(base + '/'); ok('and keeps it hidden', await until(gone), JSON.stringify(ctx.settings.data.hidden));
    // the remaining pages
    for (const s of ['look', 'night', 'search', 'sites', 'privacy', 'memory', 'downloads', 'video', 'about']) { w.open('settings/#' + s); await until(() => js(w.active.wc, `location.hash==="#${s}" && document.querySelectorAll("#out .row").length>0`)); await shot('set-' + s); }
    for (const p of ['tor/', 'time/', 'torrent/', 'welcome/', 'library/#extensions', 'library/#passwords', 'library/#history']) { w.open(p); await until(() => !w.active.wc.isLoading()); await shot('p-' + p.replace(/\W/g, '')); }
    w.active.googleBlocked(); ok('Google refusal explains the way in', await until(() => w.bars.some((b) => /Google/.test(b.text)))); await shot('ui-google', ui); w.answer(w.bars[0].id, 'Bring my sign-in'); ok('and leads to import', await until(() => /import\/\?go=1#signins/.test(w.active.wc.getURL())));
    await js(ui, '$("#site").dispatchEvent(new Event("x"))');
  }

  if (part === 'net') { saveSettings({ downloadTwice: false });
    const crypto = require('crypto'), sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), big = crypto.randomBytes(24e6); let live = 0, most = 0, whole = 0;
    // A site that limits every connection to about 6 MB/s, like many real ones.
    const files = http.createServer((q, r) => {
      const plain = q.url.startsWith('/plain'), m = !plain && /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = m ? +m[1] : 0, b = m && m[2] ? +m[2] : big.length - 1; if (!m) whole++;
      r.writeHead(m ? 206 : 200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="big.bin"', 'Content-Length': b - a + 1, ...(plain ? {} : { ETag: '"v1"', 'Accept-Ranges': 'bytes' }), ...(m ? { 'Content-Range': `bytes ${a}-${b}/${big.length}` } : {}) });
      const chunk = q.url.includes('slow') ? 60e3 : 300e3; live++; most = Math.max(most, live); let at = a; const t = setInterval(() => { if (at > b) { clearInterval(t); return r.end(); } r.write(big.subarray(at, Math.min(b + 1, at + chunk))); at += chunk; }, 50); r.on('close', () => { clearInterval(t); live--; });
    }); await new Promise((r) => files.listen(0, '127.0.0.1', r)); const fu = `http://127.0.0.1:${files.address().port}`;
    const D = ctx.downloads, get = async (u, parts) => { saveSettings({ parts }); const t = Date.now(), n = D.list.length; ctx.session.downloadURL(u); await until(() => D.list.length > n); const d = D.list[0]; await until(() => d.state !== 'progressing', 30000); return { d, ms: Date.now() - t }; };
    const one = await get(fu + '/big', 1); most = 0; const six = await get(fu + '/big', 6); console.log(`      1 connection ${one.ms} ms, 6 connections ${six.ms} ms, most at once ${most}`);
    ok('split download is faster', six.d.state === 'completed' && most >= 5 && six.ms < one.ms * 0.55, JSON.stringify([six.d.state, six.d.error])); ok('and the file is identical', sha(fs.readFileSync(six.d.path)) === sha(big) && six.d.path !== one.d.path);
    const plain = await get(fu + '/plain', 6); ok('servers without ranges still work', plain.d.state === 'completed' && sha(fs.readFileSync(plain.d.path)) === sha(big));
    ctx.session.downloadURL(fu + '/big?slow'); await until(() => D.list.length === 4 && D.list[0].segs && D.list[0].got > 3e6); const p = D.list[0]; CMD.downloadDo(w, p.id, 'pause'); await until(() => p.state === 'paused'); const had = p.got; await sleep(400); ok('pauses', p.got === had && had < big.length && p.state === 'paused', JSON.stringify([had, p.got, big.length, p.state])); w.open('library/#downloads'); await sleep(400); await shot('downloads'); CMD.downloadDo(w, p.id, 'resume'); await until(() => p.state === 'completed', 15000); ok('resumes to an identical file', sha(fs.readFileSync(p.path)) === sha(big), p.state + ' ' + p.error);
    files.close();

    // torrent between two programs on this PC, with no outside network
    const { default: WebTorrent } = await import('webtorrent'), seeder = new WebTorrent({ dht: false, tracker: false, lsd: false, natUpnp: false, natPmp: false, utp: false }), vid = path.join(tmp, 'show'); fs.mkdirSync(vid); 
    const webm = Buffer.from(await js(w.active.wc, `(async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d');const r=new MediaRecorder(c.captureStream(20)),o=[];r.ondataavailable=e=>o.push(e.data);r.start();for(let i=0;i<30;i++){g.fillStyle='hsl('+i*12+' 80% 50%)';g.fillRect(0,0,320,180);await new Promise(r=>setTimeout(r,50))}await new Promise(k=>{r.onstop=k;r.stop()});return Array.from(new Uint8Array(await new Blob(o).arrayBuffer()))})()`));
    fs.writeFileSync(path.join(vid, 'movie.webm'), webm); fs.writeFileSync(path.join(vid, 'notes.txt'), 'hello torrent'); fs.writeFileSync(path.join(vid, 'extra.bin'), big.subarray(0, 3e6));
    const seed = await new Promise((r) => seeder.seed(vid, { announceList: [] }, r)); 
    w.addTab({ url: seed.magnetURI }); ok('magnet link opens the viewer', await until(() => /^browser553:\/\/torrent/.test(w.active.wc.getURL()))); ok('asks before showing your IP', await until(() => js(w.active.wc, 'document.body.textContent.includes("can see your IP")'))); await shot('torrent-ask');
    const hash = await ctx.torrents.add(seed.magnetURI, `127.0.0.1:${seeder.torrentPort}`).catch((e) => e); ok('torrent engine starts', hash === seed.infoHash, String(hash));
    w.active.wc.loadURL('browser553://torrent/?h=' + hash); ok('shows the files', await until(() => js(w.active.wc, 'document.querySelectorAll(".f").length===3'), 15000));
    await js(w.active.wc, '[...document.querySelectorAll(".btn")].find(b=>b.textContent==="Play").click()', true); ok('plays the video while it downloads', await until(() => js(w.active.wc, 'document.querySelector("video")?.readyState>=2 && document.querySelector("video").videoWidth===320'), 12000), await js(w.active.wc, 'document.querySelector("video")?.error?.message||"no video"')); await shot('torrent');
    const job = () => ctx.torrents.jobs.get(hash); ok('leaves other files alone', job().files.find((f) => f.name === 'extra.bin').got < 200e3, JSON.stringify(job().files)); await CMD.torrentKeep(w, hash, job().files.map((f) => f.i), true);
    ok('downloads the rest correctly', await until(() => job().files.every((f) => f.done), 15000) && await until(() => sha(fs.readFileSync(path.join(ctx.torrents.dir, 'show/extra.bin'))) === sha(big.subarray(0, 3e6)), 3000), [fs.readdirSync(ctx.torrents.dir, { recursive: true })].join()); CMD.torrentWatch(w, hash, null); ok('stops sharing when finished', await until(() => job().stopped && job().peers === 0)); await shot('torrent-done');
    saveSettings({ ip: 'tor' }); ok('torrents refuse to run while the IP is hidden', await ctx.torrents.add('magnet:?xt=urn:btih:' + 'a'.repeat(40)).then(() => false, (e) => /real IP/.test(e.message))); await ctx.applyNetwork();
    CMD.torrentRemove(w, hash); await new Promise((r) => seeder.destroy(r));

    // hidden IP: nothing may load outside the proxy
    ok('no Tor, no connection', await ctx.session.fetch('https://example.com/').then(() => false, () => true)); w.addTab({ url: 'http://abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefab.onion/' }); ok('onion link leads to the Tor page', await until(() => /^browser553:\/\/tor/.test(w.active.wc.getURL()), 15000), w.active.wc.getURL()); ok('no stray words on the Tor page', !/false|null|undefined/.test(await js(w.active.wc, 'document.body.innerText'))); await shot('tor');
    const net2 = require('net'), asked = [], socks = net2.createServer((s) => { s.on('error', () => {}); s.once('data', () => { s.write(Buffer.from([5, 0])); s.once('data', (b) => { asked.push(b.subarray(5, 5 + b[4]).toString()); s.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0])); s.once('data', () => { s.end('HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 28\r\nConnection: close\r\n\r\n<title>Hidden</title>secret!'); }); }); }); }); await new Promise((r) => socks.listen(0, '127.0.0.1', r));
    ctx.tor.port = socks.address().port; ctx.tor.state = 'on'; await ctx.applyNetwork(); await go('http://abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefab.onion/'); ok('onion sites load through Tor', await until(() => w.active.title === 'Hidden') && asked.some((x) => x.endsWith('.onion')), JSON.stringify(asked)); ok('onion visits are not in history', !ctx.history.recent('.onion').length);
    saveSettings({ ip: 'direct' }); await ctx.applyNetwork(); const tw = ctx.newWindow({ tor: true }); await until(() => tw.active); asked.length = 0; tw.active.wc.loadURL('http://plain.example/').catch(() => {}); ok('Tor window sends everything through Tor', await until(() => asked.includes('plain.example')), JSON.stringify(asked)); ok('WebRTC cannot reveal the IP there', tw.active.wc.getWebRTCIPHandlingPolicy() === 'disable_non_proxied_udp', tw.active.wc.getWebRTCIPHandlingPolicy()); tw.win.close(); ctx.tor.port = 0; ctx.tor.state = 'off'; await ctx.applyNetwork(); socks.close();

    // privacy on ordinary pages
    PAGES['/fp'] = '<title>FP</title><canvas id=c></canvas><script>const g=c.getContext("2d");g.font="20px Arial";g.fillText("hello",5,30);window.fp=c.toDataURL()+navigator.hardwareConcurrency</script>'; const fp = async (host) => { await go(`http://${host}:${PORT}/fp`); return js(w.active.wc, 'c.toDataURL()'); };
    const a = await fp('127.0.0.1'), a2 = await fp('127.0.0.1'), b = await fp('localhost'); saveSettings({ fingerprint: false }); const raw = await fp('127.0.0.1'); saveSettings({ fingerprint: true }); ok('fingerprint: same on one site, different on another, never the real one', a === a2 && a !== b && a !== raw && b !== raw, [a === a2, a !== b, a !== raw].join());
    await go(base + '/two'); w.active.wc.loadURL(base + '/two?keep=1&utm_source=x&fbclid=y'); ok('tracking tags are removed', await until(() => w.active.wc.getURL() === base + '/two?keep=1'), w.active.wc.getURL());
    let seen = ''; const third = http.createServer((q, r) => { seen = q.headers.cookie || '-'; r.writeHead(200, { 'Set-Cookie': 'track=1', 'Access-Control-Allow-Origin': base, 'Access-Control-Allow-Credentials': 'true' }); r.end('x'); }); await new Promise((r) => third.listen(0, r)); const tu = `http://localhost:${third.address().port}/`; await ctx.session.cookies.set({ url: tu, name: 'old', value: '1' }); await js(w.active.wc, `fetch("${tu}",{credentials:"include"}).then(()=>1)`); ok('other companies’ cookies are blocked', seen === '-' && !(await ctx.session.cookies.get({ name: 'track' })).length, seen); third.close();
  }

  const kit = { w, ui, ctx, CMD, js, ok, until, sleep, shot, go, base, PAGES, saveSettings, tmp, toUrl };
  if (['window', 'sets', 'pages', 'files', 'ai', 'desk'].includes(part)) await require('./new')[part](kit);

  if (['keys', 'stays', 'hands', 'seats', 'human', 'full', 'make', 'dress', 'exts', 'fixes', 'squeeze', 'stuck', 'hello', 'totals', 'frame'].includes(part)) await require('./latest')[part](kit);
  if (['groups', 'side', 'first', 'drag', 'fresh', 'detect'].includes(part)) await require('./side')[part](kit);

  if (process.env.PROBE) await require(process.env.PROBE)(kit);

  if (part === 'google') {
    // A stand-in for Google's pages, so no real account or request is involved.
    ctx.session.protocol.handle('https', (q) => new Response('<title>G</title>' + new URL(q.url).pathname, { headers: { 'Content-Type': 'text/html' } }));
    const bar = () => w.bars.some((b) => /Google/.test(b.text));
    await go('https://accounts.google.com/v3/signin/identifier'); ok('help shows on the sign-in page', await until(bar)); await go('https://accounts.google.com/v3/signin/rejected'); await sleep(600); ok('and stays when Google refuses', bar());
    saveSettings({ adblock: 'off' }); await go('https://www.youtube.com/'); ok('and leaves on other pages', !bar()); const yt = w.active; await js(yt.wc, 'window.old=1');
    await js(yt.wc, '1'); await go('https://www.youtube.com/'); await js(w.active.wc, 'window.old=1'); w.open('import/?go=1#signins'); const imp = w.active; ctx.noAuto = true; { const c = require('../src/importer').rootOf('chrome'); if (c.startsWith(tmp)) { fs.mkdirSync(path.join(c, 'Default'), { recursive: true }); fs.writeFileSync(path.join(c, 'Default/Preferences'), '{}'); } } await until(() => js(imp.wc, '!!document.querySelector("h1")')); await js(imp.wc, 'P={id:"chrome|Default",browser:"Google Chrome",name:"Google Chrome",google:"x",extensions:[]};void go({signins:true})'); await sleep(200); ok('by-hand steps show for Chrome', await until(() => js(imp.wc, 'document.querySelector("#sign ol")?.textContent.includes("Load unpacked")')), await js(imp.wc, 'document.body.innerText')); await shot('steps');
    const dir = await until(() => ctx.bridgeDir), brave = 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';
    if (!fs.existsSync(brave)) console.log('      Brave is not installed, so the transfer was not tried'); else {
      const b = require('child_process').spawn(brave, ['--user-data-dir=' + path.join(tmp, 'braveprof'), '--headless=new', '--no-first-run', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
      try {
        let n = 0, buf = ''; const wait = new Map(); b.stdio[4].on('data', (x) => { buf += x; let i; while ((i = buf.indexOf('\0')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (wait.has(m.id)) { wait.get(m.id)(m.result || m.error); wait.delete(m.id); } } });
        const cdp = (method, params = {}, sessionId) => new Promise((r) => { const id = ++n; wait.set(id, r); b.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
        const { id } = await cdp('Extensions.loadUnpacked', { path: dir }), sw = await until(async () => (await cdp('Target.getTargets')).targetInfos.find((x) => x.type === 'service_worker' && x.url.includes(id)), 15000); ok('helper loads in the real Brave', !!sw);
        const { sessionId } = await cdp('Target.attachToTarget', { targetId: sw.targetId, flatten: true }), ev = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); return r.result.value ?? r.exceptionDetails?.exception?.description; };
        await until(async () => (await ev('typeof send')) === 'function', 8000);
        const put = (host, name, o = {}) => `chrome.cookies.set({url:"https://${host}/",name:"${name}",value:"fake",secure:true,${o.host ? '' : 'domain:".' + host + '",'}expirationDate:Date.now()/1000+99999})`;
        await ev(`Promise.all([${[put('google.com', 'SID'), put('google.com', '__Secure-1PSID'), put('youtube.com', '__Secure-3PSID'), put('youtube.com', 'LOGIN_INFO'), put('accounts.google.com', '__Host-GAPS', { host: true })]}]).then(()=>1)`);
        const sent = await ev('send()'); ok('sends the sign-ins', sent === 5, String(sent));
      } finally { require('child_process').spawnSync('taskkill', ['/pid', String(b.pid), '/t', '/f']); }
      ok('Google sign-in is recognised', await until(() => js(imp.wc, 'document.querySelector("#sign").textContent.includes("Google sign-in is here")')), await js(imp.wc, 'document.querySelector("#sign").textContent')); await shot('done'); ok('YouTube reloads', await until(() => yt.wc && js(yt.wc, 'typeof old==="undefined"')));
      w.activate(yt); await go('https://accounts.google.com/v3/signin/identifier'); await sleep(600); ok('no more nagging once signed in', !bar());
    }
    ctx.session.protocol.unhandle('https');
  }

  if (part === 'youtube') {
    const log = []; w.active.wc.on('console-message', (e) => log.push(e.message)); await until(() => ctx.blocker, 25000); ok('ad blocker is on', ctx.settings.data.adblock === 'strong' && !!ctx.blocker);
    const videos = () => js(w.active.wc, '[...document.querySelectorAll("a[href*=\\"/watch\\"] img")].filter(i=>i.naturalWidth>50).length');
    w.active.wc.loadURL('https://www.youtube.com/results?search_query=nasa').catch(() => {}); ok('YouTube shows real thumbnails', await until(async () => (await videos()) > 1, 25000), String(await videos().catch(String))); await shot('results');
    const href = await js(w.active.wc, 'document.querySelector("ytd-video-renderer a[href*=\\"/watch\\"]")?.href'); w.active.wc.loadURL(href).catch(() => {});
    ok('a video keeps the YouTube icon', await until(() => js(ui, 'document.querySelector(".tab.on img.fav,.tab img.fav")?.naturalWidth>15'), 9000));
    ok('a video plays', await until(() => js(w.active.wc, 'document.querySelector("video.html5-main-video, video")?.currentTime>1'), 30000), await js(w.active.wc, 'document.querySelector("#movie_player")?.innerText?.slice(0,200)').catch(String)); await shot('watch');
    const bad = log.filter((x) => /already been declared|Maximum call stack/.test(x)); ok('blocker scripts no longer collide', !bad.length, bad.slice(0, 3).join(' | '));
    w.active.wc.loadURL('https://www.youtube.com/').catch(() => {}); await until(async () => (await videos()) > 3, 12000); await shot('home');
  }


  if (part === 'online') {
    await until(() => ctx.blocker, 20000); ok('ad blocker loaded', !!ctx.blocker);
    await go('https://example.com/'); const st = await js(w.active.wc, 'fetch("https://securepubads.g.doubleclick.net/tag/js/gpt.js",{mode:"no-cors"}).then(()=>"loaded",()=>"blocked")'); ok('ads are blocked', st === 'blocked', st);
    const { installExtension } = require('electron-chrome-web-store'); const x = await installExtension('eimadpbcbfnmbkopoojfekhnkhdbieeh', { session: ctx.session, extensionsPath: path.join(tmp, 'data/Extensions') }).catch((e) => e); ok('installs Dark Reader from the Chrome Web Store', x.name === 'Dark Reader', String(x));
    ok('its button shows in the toolbar', await until(() => js(ui, 'document.querySelectorAll("browser-action-list")[0].shadowRoot.querySelectorAll(".action").length>=2')));
    await js(ui, `document.querySelector("browser-action-list").shadowRoot.querySelector('[id="eimadpbcbfnmbkopoojfekhnkhdbieeh"]').click()`); ok('its popup opens', await until(() => webContents.getAllWebContents().some((z) => /eimadpbc.*popup/.test(z.getURL())), 5000)); await shot('ui-ext', ui);
    console.log('user agent:', w.active.wc.getUserAgent());
  }
  await go(base + '/'); w.open('library/#history'); await sleep(500); await shot('library'); await go('browser553://newtab/'); await sleep(300); await shot('newtab'); await shot('ui', ui);
  ok('no errors in any Browser553 page', !errs.length, errs.join(' | ')); console.log('memory MB', CMD.memory());
  // Closing a window that still has several tabs used to throw.
  for (const how of ['close', 'destroy']) {
    const before = failed.length; CMD.newWindow(w, false); const x = [...ctx.windows].at(-1);
    for (let i = 0; i < 3; i++) x.addTab({ url: base + '/' }); await sleep(600); x.win[how](); await sleep(500);
    ok('window full of tabs goes away cleanly: ' + how, failed.length === before && !ctx.windows.has(x));
  }
  console.log(`\n${pass} passed, ${failed.length} failed`); failed.forEach((f) => console.log('  - ' + f));
  server.close(); app.exit(failed.length ? 1 : 0);
})().catch((e) => { console.log('FAIL  crashed', e); app.exit(3); });
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
