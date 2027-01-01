// The frame around every opened file: title bar, tools, the file itself, a side panel and a line at the bottom.
// One press leaves only the file.
const Frame = (() => {
  const head = h('header', { className: 'fxt' }), tools = h('div', { className: 'tools', role: 'toolbar', 'aria-label': 'Tools' }), under = h('div', { className: 'fxo', hidden: true }), out = h('div', { className: 'fxsay' }), body = h('div', { className: 'fxb' }), side = h('aside', { className: 'fxp', hidden: true }), info = h('span', { className: 'grow' }), right = h('span', { className: 'fxz' }), foot = h('footer', { className: 'fxs' }, info, right);
  const root = h('div', { className: 'fx' }, head, tools, under, out, h('div', { className: 'fxm' }, body, side), foot);
  const pill = h('div', { className: 'fxpill' }, h('button', { title: 'Show the tools again (Esc)', onclick: () => bare(false) }, icon('edit'), 'Tools'), h('button', { title: 'Fill the whole screen', 'aria-label': 'Fill the whole screen', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) }, icon('full')));
  let kind = 'file', changed = false;
  const keyOn = () => 'bare.' + kind;
  function bare(on, keep = true) { document.body.classList.toggle('bare', on); if (!on && document.fullscreenElement) document.exitFullscreen(); if (keep) try { on ? localStorage.setItem(keyOn(), 1) : localStorage.removeItem(keyOn()); } catch {} dispatchEvent(new Event('bare')); dispatchEvent(new Event('resize')); }
  const isBare = () => document.body.classList.contains('bare');
  // What you chose last time for this kind of file counts again.
  const start = (k) => { kind = k; root.dataset.kind = k; let on = false; try { on = !!localStorage.getItem(keyOn()); } catch {} if (on) bare(true, false); };
  const hide = () => h('button', { className: 'fk', title: 'Hide the tools, only the file (F8)', 'data-f': 'bare', onclick: () => bare(true) }, icon('full'), h('span', {}, 'Only the file'));
  addEventListener('keydown', (e) => { if (e.key === 'F8') { e.preventDefault(); bare(!isBare()); } else if (e.key === 'Escape' && isBare() && !document.fullscreenElement) bare(false); });
  // A tool: a picture with its name under it, like in any editor.
  const tool = (ic, label, fn, title, more = {}) => h('button', { type: 'button', className: 'fk', title: title || label, onclick: fn, ...more }, icon(ic), h('span', {}, label));
  const group = (...l) => { const k = l.filter(Boolean); return k.length ? h('div', { className: 'fg' }, k) : ''; };
  const field = (label, ...l) => h('label', { className: 'fl' }, h('span', {}, label), ...l);
  const slider = (label, o, fn) => { const v = h('output', {}, o.value + (o.unit || '')), e = h('input', { type: 'range', ...o, unit: undefined }); e.oninput = () => { v.textContent = e.value + (o.unit || ''); fn?.(+e.value); }; const box = h('label', { className: 'fl' }, h('span', {}, label, v), e); box.set = (x) => { e.value = x; v.textContent = x + (o.unit || ''); }; box.get = () => +e.value; return box; };
  // Panels share the right side; pressing the same tool again closes it.
  let shown = null;
  const panel = (ic, label, make, title, closed) => { const b = tool(ic, label, () => (shown === b ? shut() : open()), title, { ariaPressed: 'false' }); const open = () => { shut(); shown = b; b.ariaPressed = 'true'; side.replaceChildren(h('div', { className: 'fxph' }, h('b', {}, title || label), h('button', { className: 'ic1', title: 'Close', onclick: () => shut() }, icon('x'))), ...[].concat(make()).filter(Boolean)); side.hidden = false; dispatchEvent(new Event('resize')); }; b.shut = closed; b.open = open; return b; };
  const shut = () => { if (!shown) return; const b = shown; shown = null; b.ariaPressed = 'false'; side.hidden = true; side.replaceChildren(); b.shut?.(); dispatchEvent(new Event('resize')); };
  const dirty = (on) => { if (changed === on) return; changed = on; call('unsaved', on); head.classList.toggle('mod', on); };
  addEventListener('beforeunload', (e) => { if (changed) e.preventDefault(); });
  return { root, head, tools, under, out, body, side, info, right, foot, pill, bare, isBare, start, hide, tool, group, field, slider, panel, shut, dirty, get changed() { return changed; } };
})();
