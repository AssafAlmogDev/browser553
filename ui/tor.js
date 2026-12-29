const p = new URLSearchParams(location.search), url = p.get('url'), m = $('#m');
let was;
function draw(t) {
  const on = t.state === 'on', busy = t.state === 'installing' || t.state === 'connecting';
  const start = h('button', { className: 'btn main', disabled: busy, onclick: () => call('torStart') }, t.installed ? 'Connect' : 'Get Tor and connect');
  m.replaceChildren(h('h1', {}, on ? 'Tor is on' : url ? 'This address needs Tor' : 'Tor'), h('p', { className: 'lead' }, on ? 'Onion sites open in any window. Open a Tor window to hide your IP address from every site you visit there.' : 'Tor passes your traffic through three volunteers, so sites can’t see your IP address. It also opens .onion sites. It’s slower than normal browsing.'),
    busy && h('div', { className: 'note', role: 'status' }, h('p', {}, (t.state === 'installing' ? 'Downloading from the Tor Project… ' : 'Connecting… ') + t.percent + '%'), h('div', { className: 'bar', style: { '--p': t.percent + '%' } }, h('i'))), t.error && h('p', { className: 'note bad', role: 'alert' }, t.error),
    h('div', { className: 'acts' }, on ? [h('button', { className: 'btn main', onclick: () => call('torWindow', url) }, 'Open a Tor window'), h('button', { className: 'btn', onclick: () => call('torStop') }, 'Disconnect')] : start),
    !t.installed && !busy && h('p', { className: 'lead', style: { 'margin-top': '18px' } }, 'Downloads about 20 MB from torproject.org and checks it before use.'),
    h('p', { className: 'lead', style: { 'margin-top': '26px' } }, 'For anything where being identified would put you at risk, use the official Tor Browser. It makes everyone look the same, which Browser553 can’t fully do.'));
  if (on && was && was !== 'on') { if (p.get('window')) call('torWindow', url); else if (url) call('go', url); }
  was = t.state;
}
browser553.on('tor', draw); ready.then(async () => draw(await call('tor')));
