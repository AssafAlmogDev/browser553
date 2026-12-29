const m = $('#m'), p = new URLSearchParams(location.search), fatal = h('p', { className: 'bad', role: 'alert' });
let hash = p.get('h'), watching = null, media = null, shown = '';
const can = (f) => /\.(mp4|m4v|webm|mkv|mov|ogv|avi|ts|mp3|m4a|flac|ogg|opus|wav|aac|jpe?g|png|gif|webp|txt|nfo|srt)$/i.test(f.name), isPic = (f) => /\.(jpe?g|png|gif|webp)$/i.test(f.name), isText = (f) => /\.(txt|nfo|srt)$/i.test(f.name), isAudio = (f) => /\.(mp3|m4a|flac|ogg|opus|wav|aac)$/i.test(f.name);
const hashOf = (r) => { hash = r; history.replaceState(null, '', '?h=' + r); call('torrent', r).then((j) => j && draw(j)); };
const add = async (link, url) => { fatal.textContent = ''; m.replaceChildren(h('h1', {}, 'Looking for people who have this…'), h('p', { className: 'lead' }, 'This can take a minute if few people are sharing it.'), fatal, h('span', { className: 'spin' })); try { hashOf(await call('torrentAdd', link, url)); } catch (e) { home(); fatal.textContent = why(e); } };
// Asking first matters: joining a torrent shows your IP address to everyone in it.
function begin() {
  const link = p.get('m'), url = p.get('u'); if (!link && !url) return home();
  if (S.torrentOk) return add(link, url);
  const name = link ? new URLSearchParams(link.slice(8)).get('dn') : decodeURIComponent(url.split('/').pop().split('?')[0]), keep = h('input', { type: 'checkbox', className: 'check', id: 'k' });
  m.replaceChildren(h('h1', {}, name || 'Open this torrent?'), h('div', { className: 'note' }, h('p', {}, 'Everyone sharing this torrent can see your IP address. A VPN hides it.'), h('label', { style: { display: 'flex', gap: '9px', 'align-items': 'center' } }, keep, 'Don’t ask again'), h('div', { className: 'acts' }, h('button', { className: 'btn main', onclick: async () => { if (keep.checked) await call('save', { torrentOk: true }); add(link, url); } }, 'Open it'), h('button', { className: 'btn', onclick: () => call('go', 'browser553://newtab/') }, 'Cancel'))));
}
async function home() {
  document.title = 'Torrents'; const box = h('input', { className: 'field', placeholder: 'Paste a magnet link', 'aria-label': 'Magnet link' }), l = await call('torrentsAll');
  m.replaceChildren(h('h1', {}, 'Torrents'), h('p', { className: 'lead' }, 'Paste a magnet link to see what’s inside, watch it straight away or download it.'), h('form', { className: 'add', onsubmit: (e) => { e.preventDefault(); const v = box.value.trim(); if (v) call('go', v); } }, box, h('button', { className: 'btn main' }, 'Open'), h('button', { type: 'button', className: 'btn', onclick: async () => { try { const r = await call('torrentFile'); if (r) hashOf(r); } catch (e) { fatal.textContent = why(e); } } }, 'Open a file')), fatal,
    ...l.map((j) => h('div', { className: 'f' }, h('div', { className: 'w' }, h('b', {}, j.name || j.hash), h('small', {}, `${size(j.got)} of ${size(j.size)}`)), h('button', { className: 'btn sm', onclick: () => hashOf(j.hash) }, 'Open'))));
}
async function play(f) {
  watching = f.i; const src = await call('torrentWatch', hash, f.i); if (!src) return;
  if (isPic(f)) media = h('img', { className: 'pic', src, alt: f.name });
  else if (isText(f)) { media = h('pre', {}, 'Loading…'); fetch(src).then((r) => r.text()).then((t) => { media.textContent = t.slice(0, 400000); }).catch(() => { media.textContent = 'Could not open this file.'; }); }
  else {
    media = h(isAudio(f) ? 'audio' : 'video', { controls: true, autoplay: true, src });
    media.onerror = () => { media.replaceWith((media = h('div', { className: 'note' }, h('p', {}, 'This kind of video can’t play in the browser. Download it, then open it in a player such as VLC.'), h('button', { className: 'btn main', onclick: () => save([f.i], true) }, 'Download it')))); };
  }
  $('#stage').replaceChildren(media); scrollTo({ top: 0, behavior: 'smooth' });
}
const save = async (files, on) => { try { await call('torrentKeep', hash, files, on); } catch (e) { fatal.textContent = why(e); } };
// Built once, then only the numbers change, so a playing video is never interrupted.
function draw(j) {
  document.title = j.name || 'Torrent';
  const key = j.hash + j.files.length;
  if (shown !== key) {
    shown = key;
    const main = j.files.filter(can).filter((f) => !isText(f) && !isPic(f)).sort((a, b) => b.size - a.size)[0];
    m.replaceChildren(h('h1', {}, j.name || 'Getting the file list…'), h('div', { id: 'stage' }), fatal,
      h('div', { className: 'acts' }, main && h('button', { className: 'btn main', onclick: () => play(main) }, icon('play'), 'Play'), j.files.length > 0 && h('button', { className: 'btn', onclick: () => save(j.files.map((f) => f.i), true) }, icon('down'), 'Download all'), h('button', { className: 'btn', id: 'pause' }), h('button', { className: 'btn', onclick: () => { call('torrentRemove', hash); } }, 'Close torrent')),
      h('div', { className: 'stats' }, [['down', 'Download speed'], ['ups', 'Upload speed'], ['peers', 'People connected'], ['got', 'Downloaded'], ['eta', 'Time left'], ['up', 'Shared'], ['ratio', 'Share ratio']].map(([k, l]) => h('div', {}, h('b', { id: 's-' + k }, '–'), h('small', {}, l)))),
      h('h2', {}, j.files.length === 1 ? '1 file' : j.files.length + ' files'), ...j.files.map((f) => h('div', { className: 'f' }, h('div', { className: 'w' }, h('b', {}, f.path), h('small', { id: 'n' + f.i }), h('div', { className: 'bar' }, h('i', { id: 'b' + f.i }))), can(f) && h('button', { className: 'btn sm', onclick: () => play(f) }, isPic(f) || isText(f) ? 'View' : 'Play'), h('button', { className: 'btn sm', id: 'd' + f.i }))),
      h('p', { className: 'lead', style: { 'margin-top': '22px' }, id: 'more' }));
  }
  const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; }, want = j.files.filter((f) => f.keep || f.i === watching), left = want.reduce((n, f) => n + f.size - f.got, 0);
  set('s-down', size(j.down) + '/s'); set('s-ups', size(j.upSpeed) + '/s'); set('s-peers', String(j.peers)); set('s-got', size(j.got)); set('s-up', size(j.up)); set('s-ratio', j.ratio.toFixed(2)); set('s-eta', !want.length ? '–' : left <= 0 ? 'Done' : j.down ? span(left / j.down) : 'Waiting');
  for (const f of j.files) { set('n' + f.i, f.done ? size(f.size) + ', complete' : `${size(f.got)} of ${size(f.size)}`); document.getElementById('b' + f.i)?.style.setProperty('--p', (f.size ? (f.got / f.size) * 100 : 100) + '%'); const b = document.getElementById('d' + f.i); if (b) { set('d' + f.i, f.keep ? (f.done ? 'Show in folder' : 'Stop') : 'Download'); b.onclick = () => (f.keep && f.done ? call('torrentShow', hash, f.i) : save([f.i], !f.keep)); } }
  const ps = $('#pause'); if (ps) { ps.textContent = j.stopped ? 'Continue' : 'Pause'; ps.onclick = () => call('torrentPause', hash, !j.stopped); }
  set('more', [j.ready && `${j.pieces} pieces of ${size(j.pieceSize)}`, `${j.trackers} trackers`, j.private && 'private torrent', j.created && 'made ' + new Date(j.created).toLocaleDateString(), j.comment, 'Sharing stops when your files are finished.', j.warn].filter(Boolean).join(' · '));
}
browser553.on('torrent', (j) => { if (j.hash === hash) draw(j); });
browser553.on('torrent-error', (t) => { fatal.textContent = t; });
browser553.on('torrent-gone', (x) => { if (x === hash) { hash = null; shown = ''; watching = null; history.replaceState(null, '', '?'); home(); } });
ready.then(async () => { if (hash) { const j = await call('torrent', hash); if (j) return draw(j); hash = null; } begin(); });
