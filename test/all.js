// Runs the independent parts of the test at the same time, invisibly and without sound.
const path = require('path'), quiet = require('./quiet');
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ['window', 'sets', 'pages', 'files', 'ai', 'desk', 'groups', 'side', 'first', 'drag', 'detect', 'fresh', 'keys', 'stays', 'hands', 'seats', 'human', 'full', 'make', 'dress', 'exts', 'fixes', 'squeeze', 'stuck', 'hello', 'totals', 'frame', 'restore', 'browse', 'look', 'data', 'tools', 'net', 'google', 'online', 'youtube'];
const run = (PART) => new Promise((done) => {
  const t = Date.now(); let out = '';
  const p = quiet(path.join(__dirname, PART === 'restore' ? 'restore.js' : 'run.js'), { PART });
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code) => { console.log('=== ' + PART + ' (' + ((Date.now() - t) / 1000).toFixed(1) + ' s, exit ' + code + ')\n' + out.trim() + '\n'); done(code); });
});
// Two at a time: more than that starves a small PC and causes false failures.
const codes = [], next = async () => { while (parts.length) codes.push(await run(parts.shift())); };
Promise.all([next(), next()]).then(() => process.exit(codes.some(Boolean) ? 1 : 0));
// What earlier runs couldn't delete because a program still held it. Newer folders may belong to a run that is still going.
{ const fs = require('fs'), path = require('path'), dir = require('os').tmpdir(); for (const d of fs.readdirSync(dir)) if (/^browser553-test-\w{6}$/.test(d)) try { const p = path.join(dir, d); if (Date.now() - fs.statSync(p).mtimeMs > 36e5) fs.rmSync(p, { recursive: true, force: true }); } catch {} }
