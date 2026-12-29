// electron(script, env): starts Electron on an invisible desktop with the sound off. Nothing appears on screen.
const { spawn } = require('child_process'), path = require('path'), root = path.join(__dirname, '..');
module.exports = (script, env = {}, extra = '') => spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'quiet.ps1'), '-CommandLine', `"${path.join(root, 'node_modules/electron/dist/electron.exe')}" --mute-audio ${extra} "${script}"`, '-Dir', root], { env: { ...process.env, ...env }, windowsHide: true });
if (require.main === module) { const p = module.exports(path.resolve(process.argv[2])); p.stdout.pipe(process.stdout); p.stderr.pipe(process.stderr); p.on('exit', (c) => process.exit(c)); }
