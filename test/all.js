// Runs the independent parts of the test at the same time, invisibly and without sound.
const path = require('path'), quiet = require('./quiet');
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ['window', 'sets', 'pages', 'files', 'ai', 'desk', 'groups', 'side', 'first', 'drag', 'detect', 'fresh', 'keys', 'stays', 'hands', 'seats', 'human', 'full', 'make', 'dress', 'exts', 'fixes', 'restore', 'browse', 'look', 'data', 'tools', 'net', 'google', 'online', 'youtube'];
const run = (PART) => new Promise((done) => {
  const t = Date.now(); let out = '';
  const p = quiet(path.join(__dirname, PART === 'restore' ? 'restore.js' : 'run.js'), { PART });
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code) => { console.log('=== ' + PART + ' (' + ((Date.now() - t) / 1000).toFixed(1) + ' s, exit ' + code + ')\n' + out.trim() + '\n'); done(code); });
});
// Two at a time: more than that starves a small PC and causes false failures.
const codes = [], next = async () => { while (parts.length) codes.push(await run(parts.shift())); };
Promise.all([next(), next()]).then(() => process.exit(codes.some(Boolean) ? 1 : 0));
