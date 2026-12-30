// Makes release.zip from a finished build: node scripts/release.js <folder the build is in> [notes.md]
// Also makes latest.json, the small file browsers read to see if there is a new version. Upload both to the release.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), root = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || path.join(root, 'dist'));
const app = path.join(out, 'Browser553-win32-x64'), stage = path.join(out, 'release'), zip = path.join(root, 'release.zip');
fs.rmSync(stage, { recursive: true, force: true }); fs.mkdirSync(stage); fs.renameSync(app, path.join(stage, 'Browser553'));
try {
  for (const f of ['Install.cmd', 'install.ps1']) fs.copyFileSync(path.join(__dirname, f), path.join(stage, f));
  fs.copyFileSync(path.join(root, 'README.md'), path.join(stage, 'README.md')); fs.rmSync(zip, { force: true });
  execFileSync(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/tar.exe'), ['-a', '-cf', zip, '-C', stage, 'Browser553', 'Install.cmd', 'install.ps1', 'README.md']);
} finally { fs.renameSync(path.join(stage, 'Browser553'), app); fs.rmSync(stage, { recursive: true, force: true }); }
console.log('Made', zip, (fs.statSync(zip).size / 1e6).toFixed(0) + ' MB');
const bytes = fs.readFileSync(zip), notes = process.argv[3] ? fs.readFileSync(process.argv[3], 'utf8') : ''; fs.writeFileSync(path.join(root, 'latest.json'), JSON.stringify({ v: require('../package.json').version, notes, size: bytes.length, hash: require('crypto').createHash('sha256').update(bytes).digest('hex') }));
