'use strict';
// Spotify, Netflix and similar need a licensed browser. This opens Edge, Chrome or Brave in a separate profile of its own
// and lets the AI use it. You sign in there yourself, once. Your normal profile in that browser is never touched.
const path = require('path'), { spawn } = require('child_process'), protect = require('./protect');
class Outside {
  constructor(ctx, dir) { this.ctx = ctx; this.dir = dir; this.tabs = new Map(); this.waiting = new Map(); this.n = 0; }
  get open() { return !!this.proc && this.proc.exitCode === null; }
  async start(url) {
    const s = this.ctx.settings.data, b = protect.chosen(s); if (!b) throw new Error('This website needs Edge, Chrome or Brave, and none of them is installed.');
    // A private pipe, so no other program or website can connect to it.
    const p = this.proc = spawn(protect.find(b.id), ['--remote-debugging-pipe', '--user-data-dir=' + path.join(this.dir, b.id), '--no-first-run', '--no-default-browser-check', ...(this.testArgs || []), url], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }); this.name = b.name;
    let rest = Buffer.alloc(0); p.stdio[4].on('data', (d) => { rest = Buffer.concat([rest, d]); let i; while ((i = rest.indexOf(0)) >= 0) { const m = rest.subarray(0, i).toString('utf8'); rest = rest.subarray(i + 1); try { this.got(JSON.parse(m)); } catch {} } });
    const gone = () => { if (this.proc !== p) return; this.proc = null; this.tabs.clear(); for (const w of this.waiting.values()) w[1](new Error('That browser window was closed.')); this.waiting.clear(); }; p.on('exit', gone); p.on('error', gone); p.stdio[3].on('error', () => {}); p.stdio[4].on('error', () => {});
    await this.send('Target.setDiscoverTargets', { discover: true });
  }
  send(method, params = {}, sessionId) {
    if (!this.open) return Promise.reject(new Error('That browser window was closed.')); const id = ++this.n; this.proc.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
    return new Promise((ok, no) => { const t = setTimeout(() => { this.waiting.delete(id); no(new Error('That browser didn’t answer.')); }, 25000); this.waiting.set(id, [(v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }]); });
  }
  got(m) {
    if (m.id) { const w = this.waiting.get(m.id); this.waiting.delete(m.id); if (w) m.error ? w[1](new Error(m.error.message)) : w[0](m.result); return; }
    const i = m.params?.targetInfo, find = () => [...this.tabs.values()].find((t) => t.session === m.sessionId);
    if ((m.method === 'Target.targetCreated' || m.method === 'Target.targetInfoChanged') && i.type === 'page') { const t = this.tabs.get(i.targetId); if (t) { t.title = i.title; t.url = i.url; } else this.tabs.set(i.targetId, this.make(i)); }
    if (m.method === 'Target.targetDestroyed') this.tabs.delete(m.params.targetId);
    if (m.method === 'Page.frameStartedLoading') { const t = find(); if (t && m.params.frameId === t.target) t.loading = true; } if (m.method === 'Page.frameStoppedLoading') { const t = find(); if (t && m.params.frameId === t.target) t.loading = false; }
  }
  // Looks like one of the browser's own tabs to the AI tools.
  make(i) {
    const me = this, t = { out: true, target: i.targetId, id: 9000 + (this.count = (this.count || 0) + 1), title: i.title, url: i.url, loading: false, wake() {} };
    t.ready = () => (t.going = t.going || (async () => { t.session = (await me.send('Target.attachToTarget', { targetId: t.target, flatten: true })).sessionId; await me.send('Page.enable', {}, t.session); })());
    // Runs beside the page, not in it. A new page needs a new place to run.
    t.run = async (code) => { await t.ready(); const go = async () => { if (t.at !== t.url || !t.world) { t.at = t.url; t.world = (await me.send('Page.createIsolatedWorld', { frameId: t.target, worldName: 'browser553' }, t.session)).executionContextId; } return me.send('Runtime.evaluate', { expression: code, contextId: t.world, awaitPromise: true, returnByValue: true, userGesture: true }, t.session); }; let r; try { r = await go(); } catch { t.world = 0; r = await go(); } if (r.exceptionDetails) throw new Error('The page didn’t allow that.'); return r.result.value; };
    t.wc = {
      insertText: async (text) => { await t.ready(); return me.send('Input.insertText', { text }, t.session); },
      key: async (key) => { await t.ready(); const k = KEYS[key]; for (const type of ['keyDown', 'keyUp']) await me.send('Input.dispatchKeyEvent', { type, key: k[0], code: k[1], windowsVirtualKeyCode: k[2], ...(type === 'keyDown' && k[3] ? { text: k[3] } : {}) }, t.session); },
      shot: async () => { await t.ready(); return (await me.send('Page.captureScreenshot', { format: 'png' }, t.session)).data; },
      back: async () => { await t.ready(); const x = await me.send('Page.getNavigationHistory', {}, t.session); if (x.currentIndex > 0) await me.send('Page.navigateToHistoryEntry', { entryId: x.entries[x.currentIndex - 1].id }, t.session); },
    };
    t.close = () => me.send('Target.closeTarget', { targetId: t.target }); t.front = () => me.send('Target.activateTarget', { targetId: t.target }).catch(() => {}); return t;
  }
  async go(url) {
    if (!/^https?:\/\//i.test(url)) throw new Error('Only http and https addresses.'); let id;
    if (!this.open) { await this.start(url); for (let i = 0; i < 80 && !this.tabs.size; i++) await new Promise((r) => setTimeout(r, 250)); id = [...this.tabs.keys()].at(-1); } else id = (await this.send('Target.createTarget', { url })).targetId;
    for (let i = 0; i < 20 && !this.tabs.has(id); i++) await new Promise((r) => setTimeout(r, 100)); const t = this.tabs.get(id); if (!t) throw new Error('That browser didn’t open.'); t.loading = true; await t.ready(); for (let i = 0; i < 80; i++) { if (await t.run("document.readyState==='complete'&&location.href!=='about:blank'").catch(() => { t.world = 0; return false; })) { t.loading = false; break; } await new Promise((r) => setTimeout(r, 250)); } return t;
  }
  stop() { const p = this.proc; if (!this.open) return; this.send('Browser.close').catch(() => {}); setTimeout(() => { if (p.exitCode === null) p.kill(); }, 3000); }
}
const KEYS = { Enter: ['Enter', 'Enter', 13, '\r'], Escape: ['Escape', 'Escape', 27], Tab: ['Tab', 'Tab', 9], Space: [' ', 'Space', 32, ' '], Up: ['ArrowUp', 'ArrowUp', 38], Down: ['ArrowDown', 'ArrowDown', 40], Left: ['ArrowLeft', 'ArrowLeft', 37], Right: ['ArrowRight', 'ArrowRight', 39], Backspace: ['Backspace', 'Backspace', 8] };
module.exports = { Outside, KEYS };
