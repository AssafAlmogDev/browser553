'use strict';
// Pops a video out from any frame of a page, using the same code as the Browser553 PiP extension.
const fs = require('fs');
const path = require('path');
const core = fs.readFileSync(path.join(__dirname, '../extensions/browser553-pip/core.js'), 'utf8');
const run = (frame, mode, gesture = false) => Promise.race([
  frame.executeJavaScript(`(()=>{${core};return b553Pip(${JSON.stringify(mode)})})()`, gesture).catch(() => 0),
  new Promise((r) => setTimeout(r, mode === 'score' ? 600 : 4000, 0)),
]);

async function pip(wc, mode = 'toggle') {
  if (!wc || wc.isDestroyed()) return false;
  const frames = wc.mainFrame.framesInSubtree;
  if (mode !== 'start') {
    const open = await Promise.all(frames.map((f) => run(f, 'isOpen')));
    const i = open.findIndex(Boolean);
    if (i >= 0) { await run(frames[i], 'exit', true); return 'closed'; }
    if (mode === 'exit') return false;
  }
  const scores = await Promise.all(frames.map((f) => run(f, mode === 'start' ? 'scorePlaying' : 'score')));
  const best = scores.indexOf(Math.max(...scores));
  if (!(scores[best] > 0)) return false;
  return (await run(frames[best], 'enter', true)) === true ? 'opened' : false;
}
async function isOpen(wc) {
  return (await Promise.all(wc.mainFrame.framesInSubtree.map((f) => run(f, 'isOpen')))).some(Boolean);
}
module.exports = { pip, isOpen };
