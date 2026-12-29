// A program of yours: what it says, an answer line, and its own page once that is up.
const m = $('#m'), id = new URLSearchParams(location.search).get('id'); let from = 0, was = null, at = 0;
const out = h('pre', { dir: 'auto', role: 'log' }), st = h('span', { className: 'st1' }), acts = h('div', { className: 'acts' }), inp = h('input', { className: 'field', placeholder: 'Type an answer for the program and press Enter', 'aria-label': 'Answer', spellcheck: false }), line = h('form', { className: 'in1', onsubmit: (e) => { e.preventDefault(); call('appInput', id, inp.value); inp.value = ''; } }, inp, h('button', { className: 'btn' }, 'Send')), name = h('h1'), file = h('p', { className: 'path' });
const clean = (t) => t.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\r(?!\n)/g, '\n');
async function look() {
  const x = await call('appInfo', id, from); if (!x) { m.replaceChildren(h('h1', {}, 'Not here any more'), h('p', { className: 'lead' }, 'This address was removed. You can add it again with the tag button on a new tab.')); return; }
  if (x.at !== at) { at = x.at; if (from) { from = 0; out.textContent = ''; return look(); } }
  document.title = x.name; name.textContent = x.name; file.textContent = x.path; if (x.text) { const low = out.scrollHeight - out.scrollTop - out.clientHeight < 40; out.append(clean(x.text)); if (low) out.scrollTop = out.scrollHeight; } from = x.next;
  const k = [x.there, x.running, x.code, x.error, x.page, x.ready].join(); if (k !== was) {
    was = k; st.className = 'st1' + (x.running ? ' on' : x.error || x.code || !x.there ? ' bad' : ''); st.textContent = !x.there ? 'The file isn’t there any more' : x.error ? x.error : x.running ? (x.page && !x.ready ? 'Starting…' : 'Running') : x.code === null ? 'Not running' : x.code ? `Stopped with an error (${x.code})` : 'Finished';
    const go = (cmd) => async () => { try { await call(cmd, id); } catch (e) { tell(why(e)); } look(); };
    acts.replaceChildren(...[x.running ? button('Stop', go('appStop'), '', 'stop') : x.there && button(x.at ? 'Run again' : 'Run', go('appStart'), 'main', 'play'), x.ready && button('Open its page', () => { location.href = x.page; }, 'main'), button('Show the file', () => call('appShow', id), '', 'folder')].filter(Boolean)); line.hidden = !x.running; out.hidden = x.mode !== 'tab';
    // Its page opens by itself once. Coming back here with Back keeps you here.
    if (x.running && x.ready && sessionStorage['went' + id] !== String(x.at)) { sessionStorage['went' + id] = String(x.at); location.href = x.page; }
  }
}
m.replaceChildren(h('div', { className: 'top1' }, name, st), file, acts, out, line);
ready.then(async () => { for (;;) { if (!document.hidden) await look().catch(() => {}); await new Promise((r) => setTimeout(r, 350)); } });
