'use strict';
const path = require('path');
const { BrowserWindow, WebContentsView, Menu, dialog, screen } = require('electron');
const { nightCSS, nightNow, nightColor } = require('./night');
const { pip, isOpen } = require('./pip');
const Themes = require('../ui/themes'), { parse } = require('tldts-experimental');

const TAB_PRELOAD = path.join(__dirname, 'preload-tab.js');
const isInternal = (u) => /^browser553:/i.test(u || '');
const siteOf = (u) => { if (!/^https?:/i.test(u || '')) return ''; try { const h = new URL(u).hostname; return parse(h).domain || h; } catch { return ''; } };
const isWeb = (u) => /^https?:/i.test(u || '');
let nextId = 1;
const picker = () => new Promise((done) => {
  const box = document.createElement('div'); box.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none;background:#ff3b6b44;outline:3px solid #ff3b6b;border-radius:4px';
  const tip = document.createElement('div'); tip.textContent = 'Click what you want to hide. Esc to cancel.'; tip.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none;left:50%;top:14px;transform:translateX(-50%);background:#111;color:#fff;font:600 14px "Segoe UI",sans-serif;padding:10px 16px;border-radius:99px';
  document.documentElement.append(box, tip); let el = null;
  const path = (e) => {
    const out = [];
    for (let n = e; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
      if (n.id && !/\d{3,}/.test(n.id) && document.querySelectorAll('#' + CSS.escape(n.id)).length === 1) { out.unshift('#' + CSS.escape(n.id)); break; }
      const cls = [...n.classList].filter((c) => !/\d{3,}|active|hover|open/.test(c)).slice(0, 2).map((c) => '.' + CSS.escape(c)).join(''), same = [...(n.parentElement ? n.parentElement.children : [])].filter((x) => x.tagName === n.tagName);
      out.unshift(n.tagName.toLowerCase() + cls + (same.length > 1 && !cls ? ':nth-of-type(' + (same.indexOf(n) + 1) + ')' : ''));
    }
    return out.join('>');
  };
  const move = (e) => { el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return; const r = el.getBoundingClientRect(); Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); };
  const stop = (v) => { box.remove(); tip.remove(); removeEventListener('mousemove', move, true); removeEventListener('click', click, true); removeEventListener('keydown', esc, true); done(v); };
  const click = (e) => { e.preventDefault(); e.stopImmediatePropagation(); stop(el && el !== document.body && el !== document.documentElement ? path(el) : null); };
  const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); stop(null); } };
  addEventListener('mousemove', move, true); addEventListener('click', click, true); addEventListener('keydown', esc, true);
});

class Tab {
  constructor(win, o) {
    this.win = win;
    this.id = nextId++;
    this.url = o.url || 'browser553://newtab/';
    this.title = o.title || '';
    this.icon = o.icon || null;
    this.priv = !!o.priv && !win.isPrivate; // one private tab in a normal window
    this.pinned = !!o.pinned; this.group = o.group || null; this.restored = !!o.asleep;
    this.history = o.history || null;
    this.lastActive = Date.now();
    this.loading = false;
    if (o.webContents) this.wake(o.webContents);
  }
  get hush() { return this.win.isPrivate || this.priv; }
  get asleep() { return !this.view; }
  get wc() { return (this.view && this.view.webContents) || null; }

  wake(adopted) {
    if (this.view) return;
    const { win } = this, { ctx } = win;
    this.view = new WebContentsView({
      ...(adopted ? { webContents: adopted } : {}),
      webPreferences: win.tabPrefs(this.priv),
    });
    this.view.setBackgroundColor(Themes.find(ctx.settings.data).card);
    this.view.setBorderRadius(win.fullscreenTab || win.bare ? 0 : ctx.settings.data.radius);
    if (!adopted) this.view.webContents.setZoomFactor(ctx.settings.data.defaultZoom / 100);
    this.view.setVisible(false);
    const wc = this.wc;
    ctx.tabs.set(wc.id, this);
    win.win.contentView.addChildView(this.view);
    wc.setWebRTCIPHandlingPolicy(ctx.rtc(win));
    // The extension library selects every tab it is told about, which pulled background tabs to the front.
    if (!this.hush) { ctx.addingTab = true; try { ctx.extensions.addTab(wc, win.win); } finally { ctx.addingTab = false; } const a = win.active; if (a && a !== this && a.wc && !a.hush) ctx.extensions.selectTab(a.wc); }
    this.listen(wc); ctx.wireUpload(this, wc);
    if (adopted) return;
    if (ctx.handOff(this, this.url)) { /* shows its own page */ }
    // If the old back/forward list can't be restored, open the page itself instead of staying empty.
    else if (this.history && this.history.entries.length) { const u = this.url; wc.navigationHistory.restore(this.history).catch(() => { if (!wc.isDestroyed() && !wc.getURL()) wc.loadURL(u).catch(() => {}); }); }
    else wc.loadURL(this.url).catch(() => {});
    this.history = null;
  }

  listen(wc) {
    const { win } = this, { ctx } = win;
    const changed = () => win.changed();
    ctx.wireShortcuts(wc, win);
    wc.on('did-start-loading', () => { this.loading = true; this.slowly(); changed(); });
    wc.on('did-stop-loading', () => {
      this.loading = false; clearTimeout(this.slowTimer); changed();
      if (!this.icon && isWeb(this.url)) { this.icon = new URL(this.url).origin + '/favicon.ico'; if (this.records(this.url)) ctx.history.setIcon(this.url, this.icon); }
    });
    wc.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) { this.waiting = true; this.goingTo = e.url; } });
    wc.on('focus', () => { if (win.shown(this) && win.active !== this) win.activate(this); });
    wc.on('did-finish-load', () => { ctx.applySite(this); ctx.seeLanguage?.(this).catch(() => {}); });
    wc.on('did-navigate', (_e, url) => {
      const before = this.url; this.waiting = false; this.nightKey = null;
      this.night();
      this.setUrl(url);
      this.blocked = 0; this.blocks = null; this.heard = false;
      // Keep the icon while moving around one site, and use the remembered one at once on a site you know.
      const host = (u) => { try { return new URL(u).host; } catch { return ''; } };
      if (host(before) !== host(url) || !this.icon) this.icon = (isWeb(url) && !this.hush && ctx.history.iconFor(host(url))) || null;
      win.dropBars(this);
      this.googleHelp(url);
      if (this.records(url)) ctx.history.visit(url, wc.getTitle());
      changed(); ctx.saveSession();
    });
    wc.on('did-navigate-in-page', (_e, url, main) => {
      if (!main) return;
      this.setUrl(url);
      this.googleHelp(url);
      if (this.records(url)) ctx.history.visit(url, wc.getTitle());
      changed(); ctx.saveSession();
    });
    wc.on('page-title-updated', (_e, title) => {
      this.title = title;
      if (this.records(this.url)) ctx.history.setTitle(this.url, title);
      changed();
    });
    wc.on('page-favicon-updated', (_e, icons) => {
      const good = icons.filter((i) => /^https?:/.test(i) || /^data:image\//.test(i)); this.icon = good.find((i) => /\.(png|svg)([?#]|$)|^data:/i.test(i)) || good[0] || this.icon;
      if (this.icon && this.records(this.url)) ctx.history.setIcon(this.url, this.icon);
      changed();
    });
    wc.on('audio-state-changed', () => { if (wc.isCurrentlyAudible()) this.heard = true; changed(); });
    wc.on('zoom-changed', (_e, dir) => ctx.zoom(win, dir === 'in' ? 1 : -1)); // Ctrl + scroll
    wc.on('did-frame-finish-load', () => { if ((this.volume ?? 1) !== 1) ctx.setVolume(this, this.volume); });
    wc.on('did-fail-load', (_e, code, desc, url, main) => {
      if (!main || code === -3 || isInternal(url)) return;
      const onion = /^https?:\/\/[^/]+\.onion([/:?#]|$)/i.test(url);
      if ((onion || win.tor || ctx.settings.data.ip === 'tor') && ctx.tor.state !== 'on') return void wc.loadURL('browser553://tor/?' + new URLSearchParams({ url })).catch(() => {});
      const plain = ctx.plainOnly?.(wc.id, url, code); if (plain) return void wc.loadURL('browser553://error/?' + new URLSearchParams({ url: plain, code: 'http' })).catch(() => {});
      const bad = code <= -200 && code > -300 && ctx.badCerts.get(new URL(url).hostname);
      wc.loadURL('browser553://error/?' + new URLSearchParams({ url, desc, code, ...(bad && !bad.revoked ? { ends: bad.ends, starts: bad.starts } : {}) })).catch(() => {});
    });
    const id0 = wc.id;
    // A frozen page can't answer, so the browser offers a way out.
    wc.on('unresponsive', async () => { if (this.hung || this.wc !== wc) return; this.hung = true; const r = await win.ask('This page isn’t responding.', ['Reload it', 'Wait'], { tab: this, key: 'hung' + id0, sticky: true }); if (r === 'Reload it' && this.hung && this.wc === wc) this.restartPage(this.url); });
    wc.on('responsive', () => { this.hung = false; const b = win.bars.find((x) => x.key === 'hung' + id0); if (b) win.answer(b.id); });
    wc.on('render-process-gone', (_e, d) => {
      if (this.restarting) { const u = this.restarting; this.restarting = null; this.hung = false; return void wc.loadURL(u).catch(() => {}); }
      if (d.reason !== 'clean-exit') wc.loadURL('browser553://error/?' + new URLSearchParams({ url: this.url, desc: 'This page stopped working', code: d.reason })).catch(() => {});
    });
    // Websites must never be able to open Browser553's own pages, which can change settings.
    wc.on('will-frame-navigate', (e) => {
      if (isInternal(e.url) && !isInternal(wc.getURL())) return e.preventDefault();
      if (!e.isMainFrame) return;
      // A file dropped on the page opens in the built-in viewer.
      if (/^file:/i.test(e.url)) { e.preventDefault(); return void ctx.openPath(win, e.url, this); }
      if (ctx.handOff(this, e.url)) e.preventDefault();
    });
    wc.on('will-redirect', (e) => { if (isInternal(e.url)) e.preventDefault(); else if (e.isMainFrame && ctx.handOff(this, e.url)) e.preventDefault(); });
    wc.on('enter-html-full-screen', () => win.setPageFullscreen(this, true));
    wc.on('leave-html-full-screen', () => win.setPageFullscreen(null, false));
    wc.on('found-in-page', (_e, r) => win.send('found', { n: r.activeMatchOrdinal, of: r.matches }));
    wc.on('context-menu', (_e, p) => this.contextMenu(p));
    const id = (this.wcId = wc.id);
    wc.on('destroyed', () => { ctx.tabs.delete(id); if (this.view && this.wcId === id && !this.sleeping) win.removeTab(this); });
    wc.on('close', () => { if (this.view && !this.sleeping) win.removeTab(this); });
    // Some sites open middle-clicked links with a script, and Chromium then calls that a normal new tab. It should stay behind too.
    wc.on('before-mouse-event', (_e, m) => { if (m.button === 'middle' && (m.type === 'mouseUp' || m.type === 'mouseDown')) this.middleAt = Date.now(); });
    wc.on('will-prevent-unload', (e) => { if (leave(win)) e.preventDefault(); });
    wc.on('did-navigate', () => { this.unsaved = false; this.wakeKin(); });
    wc.setWindowOpenHandler(({ url, disposition, features }) => {
      const behind = disposition === 'background-tab' || Date.now() - (this.middleAt || 0) < 700;
      if (!/^(https?|about|blob|data|chrome-extension):/i.test(url) && url !== '') return { action: 'deny' };
      if (ctx.isProtected(url)) { win.addTab({ url, after: this, active: !behind }); return { action: 'deny' }; }
      if (disposition === 'new-window' && features && !behind) {
        return { action: 'allow', outlivesOpener: true, overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ctx.icon, webPreferences: win.tabPrefs(this.priv) } };
      }
      return {
        action: 'allow', outlivesOpener: true, // or closing this page would close the new one too
        createWindow: (opts) => {
          const t = win.addTab({ url, webContents: opts.webContents, after: this, active: !behind });
          t.wake();
          return t.wc;
        },
      };
    });
    wc.on('did-create-window', (w) => { w.removeMenu(); ctx.wirePopup(w); });
  }

  setUrl(url) { this.url = url; }
  // A server that takes the call but never answers would leave an empty page. Say so, and offer ways around it.
  slowly() {
    clearTimeout(this.slowTimer); const wc = this.wc;
    this.slowTimer = setTimeout(async () => {
      if (this.wc !== wc || !this.waiting || !this.loading || !isWeb(this.goingTo)) return; const { ctx } = this.win, url = this.goingTo, host = new URL(url).hostname, tor = !this.win.tor && ctx.settings.data.ip !== 'tor';
      const r = await this.win.ask(`${host} isn’t answering. The site may be down, or your network may block it.`, ['Keep waiting', ...(tor ? ['Open through Tor'] : []), 'Saved copy'], { tab: this, key: 'slow' });
      if (r === 'Open through Tor') this.win.addTab({ url: 'browser553://tor/?window=1&url=' + encodeURIComponent(url), after: this });
      if (r === 'Saved copy') wc.loadURL('https://web.archive.org/web/2/' + url).catch(() => {});
    }, 9000);
  }
  // Should this page be remembered?
  records(url) {
    const s = this.win.ctx.settings.data;
    if (!isWeb(url) || this.hush || s.historyDays === 0) return false;
    const h = new URL(url).hostname;
    return !h.endsWith('.onion') && !s.historyNever.some((x) => h === x || h.endsWith('.' + x));
  }
  // Google refuses sign-in from browsers it does not know. Point to the way that works, before you type your password for nothing.
  async googleHelp(url) {
    if (!/^https:\/\/accounts\.google\.com\/.*(signin|ServiceLogin|identifier|rejected|disallowed_useragent)/i.test(url) || this.hush) return;
    if (/rejected|disallowed_useragent/.test(url) || !(await this.win.ctx.googleIn())) this.googleBlocked();
  }
  async googleBlocked() {
    const r = await this.win.ask('Google usually refuses to sign in here. Bring your sign-in from your other browser instead, no password needed.', ['Bring my sign-in', 'Close'], { tab: this, key: 'google' });
    if (r === 'Bring my sign-in') this.win.open('import/?go=1#signins');
  }
  // Other tabs of the same website. They share its storage and take turns with it, so a paused one can hold up all the others,
  // also after a refresh: it may have been stopped in the middle of its turn.
  kin() { const me = siteOf(this.url), ses = this.wc?.session; return !me || !ses ? [] : [...this.win.ctx.tabs.values()].filter((t) => t !== this && t.wc && !t.wc.isDestroyed() && t.wc.session === ses && siteOf(t.url) === me); }
  needed() { return this.win.shown(this) || this.kin().some((t) => t.win.shown(t) || t.wc.isCurrentlyAudible()); }
  wakeKin() { if (this.win.shown(this)) for (const t of this.kin()) t.thaw(); }
  // Stops all scripts in a hidden tab. It continues exactly where it was when you come back.
  async freeze() {
    const wc = this.wc, { ctx } = this.win, s = ctx.settings.data;
    if (!s.freeze || !wc || this.frozen || this.needed() || this.loading || isInternal(this.url) || wc.isCurrentlyAudible() || wc.isDevToolsOpened() || ctx.usingMedia.has(wc.id) || (wc.debugger.isAttached() && !wc.b553up)) return false;
    // Sites allowed to notify you (chat, mail) must keep running.
    let origin; try { origin = new URL(this.url).origin; } catch { return false; }
    if (ctx.permissions.data[origin + ' notifications'] || await isOpen(wc) || this.needed() || this.wc !== wc) return false;
    try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await wc.debugger.sendCommand('HeapProfiler.collectGarbage').catch(() => {}); /* gives back about a sixth of its memory */ if (this.needed() || this.wc !== wc) { if (!wc.isDestroyed() && !wc.b553up) wc.debugger.detach(); return false; } await wc.debugger.sendCommand('Page.setWebLifecycleState', { state: 'frozen' }); this.frozen = true; } catch { return false; }
    if (this.needed()) { await this.thaw(); return false; }
    return true;
  }
  async thaw() {
    clearTimeout(this.freezeTimer);
    const wc = this.wc; if (!wc || !this.frozen) return;
    this.frozen = false;
    try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await wc.debugger.sendCommand('Page.setWebLifecycleState', { state: 'active' }); if (!wc.b553up) wc.debugger.detach(); } catch (e) { if (!wc.isDestroyed()) console.error('Waking a tab:', e.message); }
  }
  // "Block something on this page": click it once and it stays hidden.
  async pick() {
    const wc = this.wc, host = new URL(this.url).hostname;
    const sel = await wc.mainFrame.executeJavaScript(`(${picker})()`, true).catch(() => null);
    if (!sel || typeof sel !== 'string' || sel.length > 400 || /[{}]/.test(sel)) return;
    await wc.insertCSS(sel + '{display:none!important}', { cssOrigin: 'user' });
    this.win.ctx.saveSettings({ hidden: [...this.win.ctx.settings.data.hidden, { host, sel }] });
    this.win.send('toast', 'Hidden here from now on. Undo it from the lock icon.');
  }
  get shownUrl() {
    if (/^browser553:\/\/newtab\/?/.test(this.url)) return '';
    if (/^browser553:\/\/error\//.test(this.url)) return new URL(this.url).searchParams.get('url') || '';
    return this.url;
  }

  async night() {
    const wc = this.wc;
    if (!wc || isInternal(wc.getURL())) return; // Browser553 pages dim themselves
    const css = nightCSS(this.win.ctx.settings.data.night), old = this.nightKey;
    this.nightKey = null;
    const mine = (this.nightRun = (this.nightRun || 0) + 1);
    try {
      const key = css ? await wc.insertCSS(css, { cssOrigin: 'user' }) : null;
      if (old) await wc.removeInsertedCSS(old);
      if (mine === this.nightRun) this.nightKey = key;
      else if (key) await wc.removeInsertedCSS(key);
    } catch { /* page went away */ }
  }

  // Ends a frozen page and opens an address in its place.
  // Refresh, from the button and from the keyboard. Works on a page that no longer answers too.
  refresh(hard) {
    if (/^browser553:\/\/error/.test(this.url)) return void this.wc.loadURL(this.shownUrl).catch(() => {});
    if (this.hung) return this.restartPage(this.url);
    this.wakeKin(); this.unfreeze(this.url); if (hard) this.wc.reloadIgnoringCache(); else this.wc.reload();
  }
  restartPage(url) { this.restarting = url; this.wc.forcefullyCrashRenderer(); }
  // Going somewhere else needs the old page to answer. If it is frozen it never will, so it is ended after three seconds.
  async unfreeze(url) {
    const wc = this.wc, ping = (ms) => Promise.race([wc.mainFrame.executeJavaScript('1').catch(() => 1), new Promise((r) => setTimeout(r, ms, 0))]);
    this.leavingTo = url; if (this.asking) return; this.asking = true; let moved = false; const went = () => { moved = true; }; wc.on('did-navigate', went);
    const here = () => !moved && this.wc === wc && !wc.isDestroyed();
    // Twice, because some pages only freeze in the code they run when you leave.
    try { for (let i = 0; i < 2 && here(); i++) { if (i) await new Promise((r) => setTimeout(r, 1500)); if (here() && !(await ping(2500)) && here() && !(await ping(1000)) && here() && !this.restarting && !wc.isDevToolsOpened()) { this.restartPage(this.leavingTo); break; } } } catch {} finally { this.asking = false; if (!wc.isDestroyed()) wc.off('did-navigate', went); }
  }
  // Frees the page's memory but keeps its place and back/forward list.
  async sleep(force) {
    await this.thaw(); // a frozen page cannot answer the questions below
    const wc = this.wc;
    if (!wc || wc.isDestroyed() || this.wc !== wc || this.win.shown(this) || this.loading || this.unsaved) return false;
    if (!force) {
      if (wc.isCurrentlyAudible() || wc.isDevToolsOpened() || this.win.ctx.usingMedia.has(wc.id)) return false;
      if (await isOpen(wc) || this.wc !== wc || wc.isDestroyed()) return false;
      // Never throw away something half-typed.
      const typed = isWeb(this.url) && await Promise.race([
        wc.mainFrame.executeJavaScript(`[...document.querySelectorAll('input,textarea,[contenteditable=true]')].some(e=>e.isContentEditable?e.textContent.trim():!['hidden','checkbox','radio','submit','button'].includes(e.type)&&e.value&&e.value!==e.defaultValue)`).catch(() => true),
        new Promise((r) => setTimeout(r, 800, true)),
      ]);
      if (typed || this.wc !== wc || this.win.shown(this)) return false;
    }
    if (isInternal(this.url)) { await lastSave(wc); if (this.wc !== wc || this.win.shown(this)) return false; }
    this.snapshot(); this.saved = true;
    this.drop(); this.saved = false;
    this.win.changed();
    return true;
  }
  snapshot() {
    if (!this.wc) return;
    const h = this.wc.navigationHistory, entries = h.getAllEntries();
    this.history = entries.length ? { entries, index: h.getActiveIndex() } : null;
  }
  drop() {
    const v = this.view;
    if (!v) return;
    this.sleeping = true; const own = !this.saved && isInternal(this.url);
    this.win.dropBars(this); clearTimeout(this.freezeTimer); this.frozen = false;
    this.win.ctx.usingMedia.delete(this.wcId);
    if (!this.win.win.isDestroyed()) this.win.win.contentView.removeChildView(v);
    this.view = null; this.nightKey = null;
    const wc = v.webContents; // already gone when the page closed itself
    if (wc && !wc.isDestroyed()) { const end = () => { if (!wc.isDestroyed()) wc.close(); }; if (own) lastSave(wc).then(() => setTimeout(() => { end(); void v; })); else end(); }
    this.sleeping = false;
  }

  contextMenu(p) { this.win.ctx.contextMenu(this, p); }
}

// The browser's own pages save by themselves a moment after you type. This lets them finish before they go.
// Whoever waits for it must close the page in a later turn: closing it from inside its own answer can crash Chromium.
const lastSave = (wc) => Promise.race([wc.isDestroyed() || wc.isLoading() ? null : wc.executeJavaScript('(async()=>{document.activeElement?.blur?.();await new Promise(r=>setTimeout(r));await globalThis.b553keep?.()})()').catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
// A page with unsaved work: ask before it goes.
const leave = (w) => dialog.showMessageBoxSync(w.win, { type: 'question', buttons: ['Stay', 'Leave without saving'], defaultId: 0, cancelId: 0, noLink: true, message: 'You have changes that aren’t saved.' }) === 1;

// These appear without taking the keyboard away from what you are doing.
const QUIET = new Set(['suggest', 'zoom', 'tabcard', 'ring']);
// Stays open while you fetch a file from another window or from the clipboard history.
const STAY = new Set(['upload', 'share', 'update', 'detect', 'shot']);

// The bare window. At the start it is made first and fills itself in while the rest of the browser gets ready.
const shell = (ctx, bounds, bar) => new BrowserWindow({
  width: 1280, height: 820, ...bounds, minWidth: 520, minHeight: 380, show: false,
  title: 'Browser553', icon: ctx.icon,
  titleBarStyle: 'hidden', titleBarOverlay: bar,
  backgroundColor: Themes.find(ctx.settings.data).bg,
  webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), sandbox: false, contextIsolation: true },
});
const earlyWindow = (ctx, bounds) => {
  const o = { win: shell(ctx, bounds, Browser553Window.prototype.overlayColors.call({ ctx })), ready: true }; o.waiting = new Promise((r) => { o.claimed = r; });
  o.id = o.win.webContents.id; o.win.show(); o.win.loadURL('browser553://ui/index.html'); return o; // shown at once, in your theme's colour
};

class Browser553Window {
  constructor(ctx, { isPrivate = false, tor = false, bounds, show = true } = {}) {
    this.ctx = ctx;
    this.isPrivate = isPrivate;
    this.tor = tor;
    this.tabs = [];
    this.groups = [];
    this.active = null;
    this.closed = [];
    this.bars = [];
    this.slot = { x: 8, y: 90, width: 1000, height: 600 };
    this.panes = null; // split screen: { tabs, mode, a: sizes along the main direction, b: sizes across }
    const early = isPrivate || tor ? null : ctx.early; if (early) ctx.early = null;
    this.win = early ? early.win : shell(ctx, bounds, this.overlayColors());
    ctx.windows.add(this);
    if (show) { const appear = () => { if (!this.win.isDestroyed()) this.win.show(); }; if (early?.ready) appear(); else this.win.once('ready-to-show', appear); }
    ctx.wireShortcuts(this.win.webContents, this);
    early?.claimed(); this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    if (!early) this.win.loadURL('browser553://ui/index.html' + (tor ? '?tor' : isPrivate ? '?private' : ''));
    this.win.on('resize', () => { if (this.overlayKind !== 'ring' && !STAY.has(this.overlayKind)) this.hideOverlay(); this.layout(); });
    this.win.on('move', () => { if (this.overlayKind !== 'ring' && !STAY.has(this.overlayKind)) this.hideOverlay(); });
    this.win.on('leave-full-screen', () => { this.userFull = false; this.full(false); if (this.fullscreenTab) this.fullscreenTab.wc?.mainFrame.executeJavaScript('document.exitFullscreen()').catch(() => {}); });
    this.win.on('close', (e) => { ctx.saveSession(true); if (ctx.keepInTray(this)) { e.preventDefault(); this.win.hide(); return; } if (!ctx.leaving && !this.canClose()) { e.preventDefault(); return; } if (!this.kept && !ctx.leaving) { e.preventDefault(); if (this.keeping) return; this.keeping = true; this.lastSaves().then(() => setTimeout(() => { this.kept = true; if (!this.win.isDestroyed()) this.win.close(); })); return; } this.closing = true; });
    this.win.on('closed', () => { this.closing = true; ctx.windows.delete(this); for (const t of this.tabs) t.drop(); const o = this.overlay && this.overlay.webContents; if (o && !o.isDestroyed()) o.close(); const v = this.side && this.side.webContents; if (v && !v.isDestroyed()) v.close(); ctx.windowClosed(this); });
  }
  tabPrefs(priv) {
    return { session: this.tor ? this.ctx.torSession() : this.isPrivate || priv ? this.ctx.privateSession() : this.ctx.session, nodeIntegrationInSubFrames: true, preload: TAB_PRELOAD, sandbox: true, contextIsolation: true, spellcheck: this.ctx.settings.data.spell, scrollBounce: true, navigateOnDragDrop: true, plugins: true, minimumFontSize: this.ctx.settings.data.minFont || undefined };
  }
  overlayColors() {
    const s = this.ctx.settings.data, t = Themes.find(s);
    let c = Themes.vars(t)['--frame'];
    if (this.isPrivate) return { color: '#00000000', symbolColor: '#ffffff', height: 40 }; // the private bar is always dark
    if (nightNow(s.night)) { const n = nightColor(s.night); c = '#' + [1, 3, 5].map((i, k) => Math.round(parseInt(c.slice(i, i + 2), 16) * n[k] / 255).toString(16).padStart(2, '0')).join(''); }
    return { color: '#00000000', symbolColor: c, height: 40 };
  }
  send(name, data) { if (!this.win.isDestroyed()) this.win.webContents.send('browser553:' + name, data); }

  // Many events fire at once while a page loads; send the UI one update for all of them.
  changed() {
    if (this.pending) return;
    this.pending = setTimeout(() => { this.pending = null; if (!this.closing && !this.win.isDestroyed()) this.send('state', this.state()); if (!this.closing && this.sideOn && this.side) this.side.webContents.send('browser553:ai-page', this.pageInfo()); }, 16);
  }
  state() {
    const a = this.active, wc = a && a.wc, h = wc && wc.navigationHistory;
    return {
      groups: this.groups, aiside: !!this.sideOn, translated: !!this.active && !!this.ctx.isTranslated?.(this.active.url),
      panes: this.panesShown() ? { mode: this.panes.mode, list: this.paneRects().map((r, i) => ({ id: this.panes.tabs[i].id, ...r })), a: this.panes.a, b: this.panes.b } : null,
      tabs: this.tabs.map((t) => ({ page: isInternal(t.url) ? new URL(t.url).host : null, split: !!this.panes && this.panes.tabs.includes(t), id: t.id, host: t.url && !isInternal(t.url) ? (URL.canParse(t.url) ? new URL(t.url).hostname : '') : '', waiting: t.loading && !!t.waiting, title: t.title || t.shownUrl || (t.priv ? 'Private tab' : 'New tab'), priv: t.priv, g: t.group || 0, icon: t.icon, ai: !this.isPrivate && this.ctx.mcp?.live?.tab === t, loading: t.loading, pinned: t.pinned, asleep: t.asleep,
        audible: !!t.wc && t.wc.isCurrentlyAudible(), muted: !!t.wc && t.wc.isAudioMuted() })),
      ai: this.isPrivate ? null : this.ctx.mcp?.view(this) || null, active: a && a.id, url: a ? a.shownUrl : '', unsure: !!a && this.ctx.certPassed(a.shownUrl), loading: !!a && a.loading, noads: this.ctx.settings.data.adblock === 'off' || this.ctx.adPause > Date.now() || (!!a && !isInternal(a.url) && !!this.ctx.adRule?.(a.shownUrl)), waiting: !!a && a.loading && !!a.waiting, internal: !a || isInternal(a.url),
      back: !!h && h.canGoBack(), forward: !!h && h.canGoForward(),
      zoom: wc ? Math.round(wc.getZoomFactor() * 100) : 100, site: a ? (({ name, alias, url, scope, show } = {}) => (name ? { name, alias, url, scope: scope || 'site', show: show !== false, origin: new URL(url).origin } : null))(this.ctx.siteFor(a.shownUrl) || undefined) : null, sound: [...this.ctx.windows].some((w) => w.tabs.some((t) => t.wc && t.wc.isCurrentlyAudible())),
      marked: !!a && this.ctx.bookmarks.data.some((b) => b.url === a.url),
      login: !!a && !a.hush && this.ctx.loginsFor(a.url).length > 0,
      bars: this.bars.filter((b) => !b.tab || b.tab === a).map(({ id, text, actions }) => ({ id, text, actions })),
    };
  }

  addTab(o = {}) {
    if (o.priv == null && o.after?.priv && o.url) o = { ...o, priv: true }; // links in a private tab stay private
    // A link opened from a grouped tab joins its group. A tab you open yourself doesn't.
    if (o.group === undefined && o.after?.group && (o.url || o.webContents)) o = { ...o, group: o.after.group }; if (o.group && !this.group(o.group)) o = { ...o, group: null };
    const s = this.ctx.settings.data; if (!o.url && !o.webContents) o = { ...o, url: this.ctx.newTabUrl() }; if (!o.after && o.index == null && !o.asleep && s.tabPlace === 'next' && this.active) o = { ...o, after: this.active };
    const t = new Tab(this, o);
    if (o.active !== false && !o.asleep) this.ctx.mood?.leave(this, t);
    const at = o.index ?? (o.after ? this.tabs.indexOf(o.after) + 1 : this.tabs.length);
    this.tabs.splice(Math.max(at, this.tabs.filter((x) => x.pinned && x !== t).length * (t.pinned ? 0 : 1)), 0, t); if (this.groups.length) this.tidyGroups();
    if (o.active !== false) this.activate(t);
    else if (!o.asleep) t.wake();
    this.changed(); this.ctx.saveSession();
    return t;
  }
  activate(t) {
    if (!t || this.active === t || this.closing || this.win.isDestroyed()) return;
    const prev = this.active;
    this.active = t;
    this.hideOverlay();
    t.wake();
    t.lastActive = Date.now();
    const inSplit = this.panesShown();
    for (const x of inSplit ? this.panes.tabs : [t]) { x.wake(); x.view.setVisible(true); this.win.contentView.addChildView(x.view); x.thaw(); x.wakeKin(); }
    this.layout();
    for (const x of this.tabs) if (x.view && !this.shown(x)) x.view.setVisible(false);
    // Draw again right away: a tab that was hidden for long can come back empty otherwise.
    const wc = t.wc; wc.invalidate(); setTimeout(() => { if (this.active === t && t.wc === wc && !wc.isDestroyed()) { wc.invalidate(); if (!wc.getURL() && !wc.isLoading() && isWeb(t.url)) wc.loadURL(t.url).catch(() => {}); } }, 250);
    if (prev && prev.view && !this.shown(prev)) { prev.lastActive = Date.now(); for (const x of [prev, ...prev.kin()]) if (!x.win.shown(x)) { clearTimeout(x.freezeTimer); x.freezeTimer = setTimeout(() => x.freeze(), 20000); } }
    if (!t.hush) this.ctx.extensions.selectTab(t.wc);
    if (this.aiKey && !this.win.isFocused()) this.point(t); else if (/^browser553:\/\/newtab/.test(t.url)) { this.win.webContents.focus(); this.send('focus-omnibox'); } else t.wc.focus();
    if (this.ctx.settings.data.autoPip) {
      if (prev && prev.wc && prev.wc.isCurrentlyAudible()) pip(prev.wc, 'start').then((r) => { if (r === 'opened') prev.autoPipped = true; });
      if (t.autoPipped) { t.autoPipped = false; pip(t.wc, 'exit'); }
    }
    this.changed(); this.ctx.saveSession();
  }
  lastSaves() { return Promise.all(this.tabs.filter((t) => t.wc && isInternal(t.url)).map((t) => lastSave(t.wc))); }
  // Shows you the tab it is about, then asks.
  canClose() { const t = this.tabs.find((x) => x.unsaved); if (!t) return true; if (this.active !== t) this.activate(t); return leave(this); }
  removeTab(t) {
    const i = this.tabs.indexOf(t);
    if (i < 0 || this.closing) return;
    if (t.unsaved && !leave(this)) return;
    if (this.tabs.length === 1 && this.ctx.settings.data.lastTab === 'newtab' && !/^browser553:\/\/newtab/.test(t.url)) this.addTab({ active: false });
    const mate = this.panes && this.panes.tabs.includes(t) ? this.panes.tabs.find((x) => x !== t) : null; if (mate) this.unsplit(t, true);
    try { if (t.wc && !t.wc.isDestroyed()) t.snapshot(); } catch {}
    if (!isInternal(t.url) && !t.priv) { this.closedAt = [...(this.closedAt || []).slice(-20), Date.now()]; this.closed.push({ url: t.url, title: t.title, icon: t.icon, history: t.history, pinned: t.pinned, group: t.group, index: i }); this.closed.splice(0, this.closed.length - 25); }
    if (this.fullscreenTab === t) this.setPageFullscreen(null, false);
    this.tabs.splice(i, 1);
    if (this.active === t) {
      this.active = null;
      if (this.tabs.length) this.activate(mate || this.tabs[Math.min(i, this.tabs.length - 1)]);
    }
    else if (mate) this.layout(); // the tabs that were next to it take its place
    t.drop(); if (t.priv) this.ctx.tidyPrivate();
    if (!this.tabs.length) this.win.close(); else { if (this.groups.length) this.tidyGroups(); this.changed(); this.ctx.saveSession(); }
  }
  // Gives a page the keyboard, but never takes you out of the window you are in.
  point(t) { if (!this.aiKey || this.win.isFocused()) t.wc.focus(); }
  // The AI in this window needs you, while you may be in another one.
  nudge() { if (!this.aiKey || this.win.isFocused()) return; this.win.flashFrame(true); this.win.once('focus', () => this.win.flashFrame(false)); }
  calm() { this.win.setBackgroundThrottling?.(true); for (const t of this.tabs) if (t.wc) t.wc.setBackgroundThrottling(true); }
  reopen() { const c = this.closed.pop(); if (c) this.addTab(c); }
  move(id, to) {
    const i = this.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const [t] = this.tabs.splice(i, 1), pins = this.tabs.filter((x) => x.pinned).length;
    to = Math.max(t.pinned ? 0 : pins, Math.min(to, t.pinned ? pins : this.tabs.length));
    this.tabs.splice(to, 0, t);
    // Dropped between two tabs of a group: it joins. Dropped away from its own group: it leaves.
    const a = this.tabs[to - 1]?.group, b = this.tabs[to + 1]?.group; if (a && a === b) t.group = a; else if (t.group && a !== t.group && b !== t.group) t.group = null;
    if (this.groups.length) this.tidyGroups();
    this.changed(); this.ctx.saveSession();
  }
  pin(t) { t.pinned = !t.pinned; this.move(t.id, t.pinned ? this.tabs.length : 0); }
  step(d) { if (this.tabs.length) this.activate(this.tabs[(this.tabs.indexOf(this.active) + d + this.tabs.length) % this.tabs.length]); }
  tabMenu(t) {
    const m = [
      { label: 'New tab', click: () => this.addTab({ after: t }) },
      { label: 'Duplicate', click: () => { t.snapshot(); this.addTab({ url: t.url, title: t.title, after: t, history: t.history }); } },
      { label: t.pinned ? 'Unpin' : 'Pin', click: () => this.pin(t) },
      { label: t.wc && t.wc.isAudioMuted() ? 'Unmute' : 'Mute', enabled: !!t.wc, click: () => { t.wc.setAudioMuted(!t.wc.isAudioMuted()); this.changed(); } },
      ...(this.panes && this.panes.tabs.includes(t) ? [{ label: 'Take out of split screen', click: () => this.unsplit(t) }] : t !== this.active ? [{ label: 'Open in split screen', enabled: !this.panes || this.panes.tabs.length < 4, click: () => this.split(t) }] : []),
      ...(t.pinned ? [] : [{ label: 'Tab group', submenu: this.groupMenu(t) }]),
      { label: 'Put to sleep', enabled: !t.asleep && !this.shown(t), click: () => t.sleep(true) },
      { type: 'separator' },
      { label: 'Reopen closed tab', enabled: this.closed.length > 0, click: () => this.reopen() },
      { label: 'Close other tabs', enabled: this.tabs.length > 1, click: () => { this.activate(t); this.tabs.filter((x) => x !== t && !x.pinned).forEach((x) => this.removeTab(x)); } },
      { label: 'Close', click: () => this.removeTab(t) },
    ];
    Menu.buildFromTemplate(m).popup({ window: this.win });
  }

  // ---- split screen ----
  shown(t) { return t === this.active || (this.panesShown() && this.panes.tabs.includes(t)); }
  panesShown() { return !!this.panes && this.panes.tabs.includes(this.active); }
  // Puts a tab next to the one in front. `where`: left, right, top, bottom, or nothing for the usual place.
  split(t, where) {
    const a = this.active, mode = where ? (where === 'left' || where === 'right' ? 'row' : 'col') : this.panes ? this.panes.mode : this.ctx.settings.data.splitMode;
    if (!t || t === a) t = this.tabs.filter((x) => x !== a && !(this.panes && this.panes.tabs.includes(x))).sort((x, y) => y.lastActive - x.lastActive)[0] || this.addTab({ active: false, after: a });
    if (!this.panesShown()) this.panes = { tabs: [a], mode, a: [1], b: [1, 1] }; const p = this.panes; if (p.tabs.includes(t) || p.tabs.length > 3) return;
    p.tabs.splice(where === 'left' || where === 'top' ? p.tabs.indexOf(a) : p.tabs.indexOf(a) + 1, 0, t); if (p.tabs.length === 2 && where) p.mode = mode; else if (p.tabs.length > 2 && where && p.mode !== mode) p.mode = 'grid';
    p.a = p.tabs.map(() => 1); p.b = [1, 1]; this.active = null; this.activate(t);
  }
  unsplit(t, quiet) { const p = this.panes; if (!p) return; const was = this.active; if (t) p.tabs = p.tabs.filter((x) => x !== t); if (!t || p.tabs.length < 2) this.panes = null; else p.a = p.tabs.map(() => 1); if (!quiet) { this.active = null; this.activate(was); } }
  splitMode(mode, a, b) { const p = this.panes; if (!p) return; if (['row', 'col', 'grid', 'main'].includes(mode)) p.mode = mode; const ok = (l, n) => Array.isArray(l) && l.length === n && l.every((x) => x > 0.05 && x < 50); if (ok(a, p.tabs.length)) p.a = a; if (ok(b, 2)) p.b = b; this.layout(); this.changed(); }
  paneRects() {
    const { tabs, mode, a, b } = this.panes, n = tabs.length, g = this.ctx.settings.data.splitGap, s = this.slot, cut = (len, l) => { const sum = l.reduce((x, y) => x + y, 0), room = len - g * (l.length - 1); let at = 0; return l.map((w) => { const size = (room * w) / sum, r = [Math.round(at), Math.round(size)]; at += size + g; return r; }); }, box = (x, y, w, h) => ({ x: s.x + x, y: s.y + y, width: Math.max(1, w), height: Math.max(1, h) });
    if (mode === 'row' || (n === 2 && mode === 'main')) return cut(s.width, a).map(([x, w]) => box(x, 0, w, s.height)); if (mode === 'col') return cut(s.height, a).map(([y, h]) => box(0, y, s.width, h));
    if (mode === 'main') { const [[x0, w0], [x1, w1]] = cut(s.width, b); return [box(x0, 0, w0, s.height), ...cut(s.height, a.slice(1)).map(([y, h]) => box(x1, y, w1, h))]; }
    const xs = cut(s.width, a.slice(0, 2)), ys = cut(s.height, b); return n === 2 ? xs.map(([x, w]) => box(x, 0, w, s.height)) : tabs.map((_t, i) => { const [y, h] = ys[i >> 1]; if (n === 3 && i === 2) return box(0, y, s.width, h); const [x, w] = xs[i % 2]; return box(x, y, w, h); });
  }

  // Internal pages open once: jump to the tab if it is already there.
  open(page) {
    const url = 'browser553://' + page;
    const host = new URL(url).host, hit = this.tabs.find((t) => isInternal(t.url) && new URL(t.url).host === host);
    if (hit) { this.activate(hit); if (hit.wc.getURL() !== url) hit.wc.loadURL(url); }
    else if (this.active && /^browser553:\/\/newtab/.test(this.active.url)) { this.active.wc.loadURL(url); this.active.wc.focus(); }
    else this.addTab({ url, after: this.active });
  }

  setPageFullscreen(tab, on) {
    if (on ? tab !== this.active : !this.fullscreenTab) return;
    const was = this.fullscreenTab;
    this.fullscreenTab = on ? tab : null;
    // By now Chromium has already made the window full screen, so only F11 tells whether you wanted that before the video.
    if (on) this.win.setFullScreen(true); else if (!this.userFull) this.win.setFullScreen(false);
    (on ? tab : was).view?.setBorderRadius(on || this.bare ? 0 : this.ctx.settings.data.radius);
    this.layout();
  }
  // F11: only the page. The bars come back while the mouse is at the top, or while you type in them.
  full(on = !this.userFull) {
    clearInterval(this.fullTimer); this.userFull = on; this.peek = false; if (on !== this.win.isFullScreen() && !(this.fullscreenTab && !on)) this.win.setFullScreen(on); this.setBare(on); if (!on) return;
    this.hideOverlay(); this.active?.wc?.focus();
    this.fullTimer = setInterval(() => {
      if (this.closing || this.win.isDestroyed()) return clearInterval(this.fullTimer); if (this.fullscreenTab) return;
      const p = (this.ctx.cursor || (() => screen.getCursorScreenPoint()))(), b = this.win.getBounds(), x = p.x - b.x, y = p.y - b.y, inside = x >= 0 && x < b.width && y >= 0 && y < b.height, s = this.slot || {}, side = s.x > 60 && x < (this.peek ? s.x + 12 : 2);
      this.setBare(!(this.overlayKind || this.win.webContents.isFocused() || (inside && (side || y < (this.peek ? (s.y || 90) + 12 : 2)))));
    }, 120);
  }
  setBare(on) { this.peek = !on; if (!!this.bare === on) return; this.bare = on; for (const t of this.tabs) t.view?.setBorderRadius(on || this.fullscreenTab === t ? 0 : this.ctx.settings.data.radius); this.layout(); }
  layout() {
    if (!this.active || !this.active.view || this.win.isDestroyed()) return;
    const [width, height] = this.win.getContentSize(); if (this.side) { const r = this.sideSlot, on = this.sideOn && !this.fullscreenTab && !this.bare && r && r.width > 40; this.side.setVisible(!!on); if (on) this.side.setBounds(r); }
    if (this.fullscreenTab) { this.win.contentView.addChildView(this.active.view); return this.active.view.setBounds({ x: 0, y: 0, width, height }); }
    const slot = this.slot; if (this.bare) this.slot = { x: 0, y: 0, width, height }; try { if (this.panesShown()) { const r = this.paneRects(); return this.panes.tabs.forEach((t, i) => t.view && t.view.setBounds(r[i])); }
    this.active.view.setBounds(this.slot); } finally { this.slot = slot; }
  }
  setSlot(r) { this.slot = Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, Math.max(0, Math.round(+r[k] || 0))])); this.layout(); if (this.panes) this.changed(); }

  // ---- the AI beside the page ----
  aiSide(on = !this.sideOn, quiet) {
    if (this.isPrivate) return this.send('toast', 'The AI doesn’t look at private windows'); this.sideOn = on; if (!quiet) this.ctx.set('aiSideOpen', on);
    if (on && !this.side) {
      const v = this.side = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), sandbox: true, contextIsolation: true } }), wc = v.webContents; v.setBackgroundColor('#00000000'); v.setBorderRadius(this.ctx.settings.data.radius); v.setVisible(false); this.win.contentView.addChildView(v);
      wc.setWindowOpenHandler(() => ({ action: 'deny' })); wc.on('will-navigate', (e) => e.preventDefault()); this.ctx.wireShortcuts(wc, this); wc.loadURL('browser553://ai/?side').catch(() => {});
    }
    this.changed(); this.layout(); if (on && !quiet) this.side.webContents.focus(); if (!on) this.active?.wc?.focus();
  }
  setSideSlot(r) { this.sideSlot = Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, Math.max(0, Math.round(+r[k] || 0))])); this.layout(); }
  pageInfo() { const t = this.active; return t && !t.hush && isWeb(t.shownUrl) ? { id: t.id, title: t.title || t.shownUrl, url: t.shownUrl, icon: t.icon } : null; }

  // Ask the window's own page to open a small panel, since it knows where the buttons are.
  pop(kind, data) { this.send('pop', { kind, data }); }

  // One floating layer above the page, shared by the address suggestions and the quick panel.
  showOverlay(kind, rect, data) {
    if (!this.overlay) {
      this.overlay = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), sandbox: true, contextIsolation: true } });
      this.overlay.setBackgroundColor('#00000000');
      const wc = this.overlay.webContents;
      wc.on('will-navigate', (e) => e.preventDefault());
      wc.on('blur', () => { if (!this.staying && !QUIET.has(this.overlayKind) && !STAY.has(this.overlayKind)) { this.panelClosedAt = Date.now(); this.closedKind = this.overlayKind; this.hideOverlay(); } });
      this.ctx.wireShortcuts(wc, this);
      this.overlayReady = wc.loadURL('browser553://ui/overlay.html');
    }
    // Clicking the menu button while the panel is open closes it.
    if (!QUIET.has(kind) && !STAY.has(kind) && (this.overlayKind === kind || (this.closedKind === kind && Date.now() - (this.panelClosedAt || 0) < 250))) return this.hideOverlay();
    if (this.overlayKind === 'upload' && kind !== 'upload') { if (QUIET.has(kind) && kind !== 'ring') return; this.upload?.cancel(); }
    this.overlayKind = kind;
    this.overlayRect = rect;
    this.overlayReady.then(() => {
      if (this.overlayKind !== kind) return;
      // A view without a size is never laid out, so give it its place first. The page then reports the height it needs.
      const old = this.overlay.getBounds();
      this.overlay.setBounds({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: this.overlay.getVisible() && old.height ? old.height : 1 });
      this.win.contentView.addChildView(this.overlay); this.overlay.setVisible(true);
      this.overlay.webContents.send('browser553:show', { kind, data });
    });
  }
  sizeOverlay(h) {
    if (!this.overlayKind) return;
    const r = this.overlayRect, max = this.win.getContentSize()[1] - r.y - 6;
    this.overlay.setBounds({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.min(Math.ceil(h), max) });
    this.win.contentView.addChildView(this.overlay);
    this.overlay.setVisible(true);
    if (!QUIET.has(this.overlayKind) && !this.overlay.webContents.isFocused()) this.overlay.webContents.focus();
  }
  hideOverlay() {
    if (!this.overlayKind) return; const was = this.overlayKind;
    this.overlayKind = null; if (was === 'shot') this.shot = null; if (was === 'upload') this.upload?.cancel(); if (was === 'share') this.share?.(null);
    this.overlay.setVisible(false); this.overlay.webContents.send('browser553:overlay-off');
    this.send('overlay-hidden');
  }

  // Small question bars under the toolbar (permissions, save password, and so on).
  ask(text, actions, { tab = null, key = text, sticky = false } = {}) {
    const same = this.bars.find((b) => b.key === key && b.tab === tab);
    if (same) return new Promise((r) => same.waiting.push(r));
    return new Promise((r) => {
      this.bars.push({ id: nextId++, key, text, actions, tab, sticky, waiting: [r] });
      this.changed();
    });
  }
  answer(id, choice) {
    const i = this.bars.findIndex((b) => b.id === id);
    if (i < 0) return;
    const [b] = this.bars.splice(i, 1);
    b.waiting.forEach((r) => r(choice));
    this.changed();
  }
  dropBars(tab) { for (const b of this.bars.filter((x) => x.tab === tab && !x.sticky)) this.answer(b.id, null); }
}
Object.assign(Browser553Window.prototype, require('./groups').parts);
module.exports = { earlyWindow, Browser553Window, isInternal, isWeb };
