'use strict';
// Tor: fetched from the Tor Project only when you ask for it, checked, then run in the background.
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { file } = require('./store');
const BASE = 'https://dist.torproject.org/torbrowser/';

class Tor {
  constructor(ctx) { this.ctx = ctx; this.state = 'off'; this.percent = 0; this.port = 0; }
  get exe() { return path.join(file('tor'), 'tor', 'tor.exe'); }
  get installed() { return fs.existsSync(this.exe); }
  info() { return { installed: this.installed, state: this.state, percent: this.percent, error: this.error || null }; }
  set(state, percent = 0, error = null) { Object.assign(this, { state, percent, error }); this.ctx.broadcast('tor', this.info()); }

  async install() {
    const get = async (u) => { const r = await this.ctx.session.fetch(u); if (!r.ok) throw new Error('The Tor website answered ' + r.status); return r; };
    const list = await (await get(BASE)).text();
    const version = [...list.matchAll(/href="(\d+(?:\.\d+)+)\/"/g)].map((m) => m[1]).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
    if (!version) throw new Error('Could not find a Tor version to download.');
    const name = `tor-expert-bundle-windows-x86_64-${version}.tar.gz`;
    const sums = await (await get(`${BASE}${version}/sha256sums-signed-build.txt`)).text();
    const want = (sums.split('\n').find((l) => l.trim().endsWith(name)) || '').trim().split(/\s+/)[0];
    if (!/^[0-9a-f]{64}$/.test(want)) throw new Error('No checksum for this Tor version, so it was not downloaded.');
    const r = await get(`${BASE}${version}/${name}`), total = +r.headers.get('content-length') || 25e6, parts = []; let got = 0;
    for await (const c of r.body) { parts.push(Buffer.from(c)); got += c.length; this.set('installing', Math.round((got / total) * 100)); }
    const data = Buffer.concat(parts);
    if (crypto.createHash('sha256').update(data).digest('hex') !== want) throw new Error('The download did not match its checksum, so it was thrown away.');
    const dir = file('tor'), tmp = file('tor-download.tar.gz');
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(tmp, data);
    try { await new Promise((ok, no) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xzf', tmp, '-C', dir], (e) => (e ? no(e) : ok()))); } finally { fs.rmSync(tmp, { force: true }); }
    if (!this.installed) throw new Error('The Tor package did not contain tor.exe.');
  }

  async start() {
    if (this.starting) return this.starting;
    if (this.state === 'on') return;
    this.starting = (async () => {
      try {
        if (!this.installed) { this.set('installing'); await this.install(); }
        this.set('connecting');
        const port = await new Promise((ok, no) => { const s = net.createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
        const dir = path.dirname(this.exe), data = path.join(file('tor'), 'state'), geo = path.join(file('tor'), 'data');
        const args = ['--ignore-missing-torrc', '-f', path.join(data, 'torrc'), '--SocksPort', `127.0.0.1:${port} IsolateSOCKSAuth`, '--DataDirectory', data, '--ClientOnly', '1', '--__OwningControllerProcess', String(process.pid), '--Log', 'notice stdout'];
        if (fs.existsSync(path.join(geo, 'geoip'))) args.push('--GeoIPFile', path.join(geo, 'geoip'), '--GeoIPv6File', path.join(geo, 'geoip6'));
        fs.mkdirSync(data, { recursive: true });
        await new Promise((ok, no) => {
          const p = (this.proc = spawn(this.exe, args, { cwd: dir, windowsHide: true })); let last = '';
          const timer = setTimeout(() => { p.kill(); no(new Error('Tor could not connect. Your network may block it.')); }, 120000);
          p.stdout.on('data', (d) => { last = String(d); const m = [...last.matchAll(/Bootstrapped (\d+)%/g)].at(-1); if (m) { this.set('connecting', +m[1]); if (+m[1] === 100) { clearTimeout(timer); ok(); } } });
          p.on('error', (e) => { clearTimeout(timer); no(e); });
          p.on('exit', () => { clearTimeout(timer); this.proc = null; this.port = 0; no(new Error('Tor stopped: ' + last.trim().slice(-160))); if (this.state === 'on') { this.set('off', 0, 'Tor stopped unexpectedly.'); this.ctx.applyNetwork(); } });
        });
        this.port = port;
        this.set('on', 100);
      } catch (e) { this.set('off', 0, e.message); throw e; } finally { this.starting = null; await this.ctx.applyNetwork(); }
    })();
    return this.starting;
  }
  stop() { const p = this.proc; this.state = 'off'; this.port = 0; if (p) p.kill(); this.set('off'); return this.ctx.applyNetwork(); }
}

// Everything is "fail closed": if Tor is meant to be used but is not running, nothing loads, so nothing leaks.
const DEAD = '127.0.0.1:1';
function proxyFor(mode, torPort, custom) {
  if (mode === 'tor') return { mode: 'fixed_servers', proxyRules: `socks5://${torPort ? '127.0.0.1:' + torPort : DEAD}` };
  const rest = mode === 'proxy' && custom ? custom.replace(/^socks5h?:\/\//i, 'SOCKS5 ').replace(/^socks4?:\/\//i, 'SOCKS ').replace(/^https:\/\//i, 'HTTPS ').replace(/^http:\/\//i, 'PROXY ') : 'DIRECT';
  const pac = `function FindProxyForURL(u,h){if(h==="localhost"||h==="127.0.0.1"||h==="[::1]")return "DIRECT";if(dnsDomainIs(h,".onion"))return "${torPort ? 'SOCKS5 127.0.0.1:' + torPort : 'PROXY ' + DEAD}";return "${rest}"}`;
  return { mode: 'pac_script', pacScript: 'data:application/x-ns-proxy-autoconfig;base64,' + Buffer.from(pac).toString('base64') };
}
module.exports = { Tor, proxyFor };
