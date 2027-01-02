'use strict';
// Ad and tracker blocking, cookie rules, tracking-link cleanup, HTTPS upgrades and fingerprint protection.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const { app, ipcMain } = require('electron');
const { parse } = require('tldts-experimental');
const shield = require('./page-shield'), youtube = require('./yt-rules');
const { file, JsonFile } = require('./store');
const inList = (l, v) => { let a = 0, b = l.length - 1; while (a <= b) { const m = (a + b) >> 1; if (l[m] === v) return true; if (l[m] < v) a = m + 1; else b = m - 1; } return false; };
// An ad, a tracker, or something else such as a cookie notice. Rules the blocker merged have no list of their own any more; there the address decides.
const kindOf = (url, filter, ids) => { if (filter && ids && !String(filter).startsWith('(?:')) { const id = filter.getId() >>> 0; if (inList(ids.track, id)) return 'trackers'; return inList(ids.other, id) ? 'other' : 'ads'; } return /(^|[^a-z])(ads?|adv|advert\w*|ad(server|sense|unit|choices|sys|nxs|form)\w*|banners?|sponsor\w*|prebid|doubleclick|googlesyndication|taboola|outbrain|criteo)([^a-z]|$)/i.test(url) ? 'ads' : 'trackers'; };

// google.co.il, google.de and so on belong with google.com.
const domain = (u) => { try { const p = parse(u), d = p.domain || p.hostname || ''; return /^google\.(com?\.)?[a-z]{2}$/.test(d) ? 'google.com' : d; } catch { return ''; } };
const hostname = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
const isLocal = (h) => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[|169\.254\.)/.test(h) || h.endsWith('.localhost') || h.endsWith('.local') || !h.includes('.');
// Sites run by one company need each other's cookies to keep you signed in.
const FAMILIES = [['google.com', 'youtube.com', 'gstatic.com', 'googleapis.com', 'googleusercontent.com', 'googlevideo.com', 'ytimg.com', 'gmail.com'], ['microsoft.com', 'live.com', 'microsoftonline.com', 'office.com', 'outlook.com', 'bing.com', 'msauth.net', 'xbox.com'], ['facebook.com', 'instagram.com', 'messenger.com', 'fbcdn.net', 'threads.net'], ['amazon.com', 'twitch.tv', 'ttvnw.net'], ['discord.com', 'discordapp.com'], ['twitter.com', 'x.com', 'twimg.com'], ['steampowered.com', 'steamcommunity.com', 'steamstatic.com']];
const family = new Map(FAMILIES.flatMap((f, i) => f.map((d) => [d, i])));
const related = (a, b) => a === b || !a || !b || (family.has(a) && family.get(a) === family.get(b));
const JUNK = /^(utm_\w+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|mc_eid|mc_cid|igshid|igsh|yclid|_hsenc|_hsmi|mkt_tok|vero_id|twclid|ttclid|li_fat_id|oly_enc_id|oly_anon_id|s_cid|epik|srsltid|_openstat|ml_subscriber\w*)$/i;
const BRAVE = 'https://raw.githubusercontent.com/brave/adblock-lists/master/';
const EXTRA = [BRAVE + 'brave-unbreak.txt', BRAVE + 'brave-lists/brave-firstparty.txt', BRAVE + 'brave-lists/brave-specific.txt'];

module.exports = Object.assign(setup, { kindOf });
function setup(ctx) {
  const S = () => ctx.settings.data, seedBase = crypto.randomBytes(16);
  // Pages without encryption: tried securely first, and otherwise only after a warning, unless you trust the site.
  const httpAllowed = new Set(), upgraded = new Map(), stopped = new Map(), plainOk = (h) => httpAllowed.has(h) || S().httpTrusted.includes(h);
  // Some old sites never answer on their secure address. Nobody should wait half a minute for that.
  const waiting = new Map(), patient = (id, h, plain) => { clearTimeout(waiting.get(id)); waiting.set(id, setTimeout(() => { waiting.delete(id); const t = ctx.tabs.get(id); if (!S().httpWarn || !t?.wc || t.wc.isDestroyed() || !t.wc.isLoadingMainFrame()) return; t.wc.loadURL('browser553://error/?' + new URLSearchParams({ url: plain, code: 'http', slow: 1 })).catch(() => {}); }, 8000)); }, answered = (id) => { clearTimeout(waiting.get(id)); waiting.delete(id); };
  const topOf = (d) => { try { return (d.frame && d.frame.top && d.frame.top.url) || (d.webContents && !d.webContents.isDestroyed() && d.webContents.getURL()) || ''; } catch { return ''; } };
  const off = (key, url) => S()[key].includes(hostname(url));
  // Turned off for example.com also means www.example.com.
  const adRule = ctx.adRule = (url) => { const h = hostname(url); return S().adblockOff.find((d) => h === d || h.endsWith('.' + d)) || ''; };
  const adsOn = (url) => S().adblock !== 'off' && !!ctx.blocker && !adRule(url) && !(ctx.adPause > Date.now());
  const allowed = (top, url) => { const l = S().adAllow; if (!l.length) return false; const a = domain(top) || hostname(top), b = domain(url) || hostname(url); return l.some((x) => x.site === a && x.host === b); };
  let kit, ids = null;
  // How many were stopped since the start. Only two numbers and a date, and nothing from private tabs.
  const totals = ctx.adTotals = new JsonFile('blocked.json', { ads: 0, trackers: 0, since: 0 }); let saving = 0;
  const readIds = async (cache) => { try { const b = await fs.promises.readFile(cache + '.ids'), a = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); ids = { track: a.subarray(1, 1 + a[0]), other: a.subarray(1 + a[0]) }; } catch { ids = null; } };

  async function load(force) {
    if (S().adblock === 'off') return;
    kit = kit || require('@ghostery/adblocker');
    const level = S().adblock, cache = file(`adblock-${level}-3.bin`), older = file(`adblock-${level}-2.bin`);
    if (ctx.blocker && ctx.blockerLevel === level && !force) return;
    const lists = [...(level === 'strong' ? [...kit.fullLists, ...EXTRA] : kit.adsAndTrackingLists), ...S().adLists];
    const use = (e) => { if (S().adblock === level) { ctx.blocker = e; ctx.blockerLevel = level; } }; // you may have picked another level meanwhile
    const engine = async (from = cache) => kit.FiltersEngine.deserialize(await fs.promises.readFile(from));
    const stale = force || !fs.existsSync(cache) || !fs.existsSync(cache + '.ids') || Date.now() - fs.statSync(cache).mtimeMs > 86400e3;
    // Start with yesterday's lists at once, then refresh in the background.
    if (!fs.existsSync(cache) && fs.existsSync(older)) fs.renameSync(older, cache + '.old'); const start = fs.existsSync(cache) ? cache : cache + '.old';
    if (fs.existsSync(start) && !force) { try { await readIds(cache); use(await engine(start)); } catch (e) { console.error('Ad list cache:', e.message); } }
    if (stale || !ctx.blocker) { try { await refresh(lists, cache); fs.rmSync(cache + '.old', { force: true }); await readIds(cache); use(await engine()); } catch (e) { console.error('Ad lists could not be updated:', e.message); } }
  }
  // Building the lists takes seconds, so it happens in a separate process. Pages keep loading meanwhile.
  async function refresh(lists, cache) {
    const own = (await Promise.all(youtube.SOURCES.map((u) => getList(u).catch(() => '')))).map(youtube.rules), fresh = own[0].length > 3 ? own.flat() : [];
    const w = new Worker(path.join(__dirname, 'lists-worker.js'), { workerData: { lists } });
    try {
      const made = await new Promise((ok, no) => {
        w.on('message', async (m) => { if (m.done) return ok(m); let text = await getList(m.url).catch((e) => { console.error('Ad list:', e.message); return null; }); if (text && fresh.length && /ublock-origin\/(quick-fixes|filters)\.txt$/.test(m.url)) text = youtube.without(text) + (/quick-fixes/.test(m.url) ? '\n' + fresh.join('\n') : ''); try { w.postMessage({ id: m.id, text }); } catch {} });
        w.once('error', no); w.once('exit', (c) => no(new Error('stopped ' + c)));
      });
      await fs.promises.writeFile(cache + '.ids', Buffer.from(made.ids.buffer)); await fs.promises.writeFile(cache + '.tmp', made.done); await fs.promises.rename(cache + '.tmp', cache);
    } finally { w.terminate(); }
  }
  const getList = async (url) => { try { const r = await ctx.session.fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return await r.text(); } catch (e) { if (EXTRA.includes(url) || S().adLists.includes(url)) return ''; throw e; } };
  const request = (d) => {
    let source = ''; try { source = (d.resourceType === 'subFrame' ? topOf(d) : d.frame && d.frame.url) || ''; } catch {}
    return kit.Request.fromRawDetails({ requestId: String(d.id), sourceUrl: /^http/.test(source) ? source : d.referrer || topOf(d), type: d.resourceType || 'other', url: d.url });
  };
  const count = (d, filter, ses) => { ctx.blocked = (ctx.blocked || 0) + 1; if (ses === ctx.session) { const k = kindOf(d.url, filter, ids); if (k !== 'other') { totals.data[k]++; totals.data.since ||= Date.now(); if (!saving) saving = setTimeout(() => { saving = 0; totals.save(); }, 20000); } } const t = d.webContents && ctx.tabs.get(d.webContents.id); if (t) { t.blocked = (t.blocked || 0) + 1; const h = domain(d.url) || hostname(d.url), m = t.blocks = t.blocks || new Map(); if (m.has(h) || m.size < 300) m.set(h, (m.get(h) || 0) + 1); } };

  function clean(url) {
    if (!url.includes('?')) return url;
    const i = url.indexOf('?'), h = url.indexOf('#', i), q = url.slice(i + 1, h < 0 ? undefined : h), parts = q.split('&'), keep = parts.filter((p) => !JUNK.test(p.split('=')[0]));
    return keep.length === parts.length ? url : url.slice(0, i) + (keep.length ? '?' + keep.join('&') : '') + (h < 0 ? '' : url.slice(h));
  }

  function guard(ses) {
    const all = { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] };
    ses.registerPreloadScript({ id: 'b553-shield', type: 'frame', filePath: path.join(__dirname, 'preload-shield.js') });
    ses.registerPreloadScript({ id: 'b553-cosmetic', type: 'frame', filePath: require.resolve('@ghostery/adblocker-electron-preload') });
    ses.webRequest.onBeforeRequest(all, (d, cb) => {
      try {
        if (d.resourceType === 'mainFrame') {
          let url = S().cleanLinks && d.method === 'GET' ? clean(d.url) : d.url;
          const h = hostname(url);
          if (url.startsWith('http:') && !isLocal(h) && !h.endsWith('.onion') && !plainOk(h)) {
            const again = Date.now() - (upgraded.get(url) || 0) < 10000; // the secure address sent us straight back
            if (S().httpsOnly && d.method === 'GET' && !again) { if (upgraded.size > 500) upgraded.clear(); upgraded.set(url, Date.now()); upgraded.set(h, Date.now()); patient(d.webContentsId, h, url); url = 'https:' + url.slice(5); }
            else if (S().httpWarn) { stopped.set(d.webContentsId, url); return cb({ cancel: true }); }
          }
          return cb(url === d.url ? {} : { redirectURL: url });
        }
        const top = topOf(d);
        if (!adsOn(top) || /^(chrome-extension|browser553):/.test(top) || allowed(top, d.url)) return cb({});
        const { redirect, match, filter } = ctx.blocker.match(request(d));
        if (redirect) { count(d, filter, ses); return cb({ redirectURL: redirect.dataUrl }); }
        if (match) { count(d, filter, ses); return cb({ cancel: true }); }
      } catch (e) { console.error('Request filter:', e.message); }
      cb({});
    });
    ses.webRequest.onBeforeSendHeaders(all, (d, cb) => {
      const h = d.requestHeaders, me = domain(d.url);
      if (S().gpc) { h['Sec-GPC'] = '1'; h.DNT = '1'; }
      if (ctx.cookiesBlocked(d.url) || (d.resourceType !== 'mainFrame' && ctx.cookiesBlocked(topOf(d)))) for (const k of Object.keys(h)) if (k.toLowerCase() === 'cookie') delete h[k];
      if (d.resourceType !== 'mainFrame') {
        const top = topOf(d);
        if (/^http/.test(top) && !related(domain(top), me)) {
          if (S().block3p && !off('cookies3pOn', top)) for (const k of Object.keys(h)) if (k.toLowerCase() === 'cookie') delete h[k];
          if (h.Referer) try { h.Referer = new URL(h.Referer).origin + '/'; } catch {}
        }
      }
      // The stream player may use the sign-in you allowed, only for requests to that same site.
      if (/^browser553:\/\/view\//.test(topOf(d)) && S().streamLogins.length) return void ctx.streamCookie(ses, d.url).then((c) => { if (c) h.Cookie = c; }, () => {}).then(() => cb({ requestHeaders: h }));
      cb({ requestHeaders: h });
    });
    ses.webRequest.onHeadersReceived(all, (d, cb) => {
      if (d.resourceType === 'mainFrame') answered(d.webContentsId);
      const h = d.responseHeaders || {}; let changed = false;
      try {
        const top = topOf(d);
        if ((d.resourceType === 'mainFrame' || d.resourceType === 'subFrame') && adsOn(d.resourceType === 'mainFrame' ? d.url : top)) {
          const csp = ctx.blocker.getCSPDirectives(request(d));
          if (csp) { const key = Object.keys(h).find((k) => k.toLowerCase() === 'content-security-policy') || 'content-security-policy'; h[key] = [...(h[key] || []), csp]; changed = true; }
        }
        if (d.resourceType !== 'mainFrame' && S().block3p && /^http/.test(top) && !related(domain(top), domain(d.url)) && !off('cookies3pOn', top)) {
          for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie') { delete h[k]; changed = true; }
        }
        if (ctx.cookiesBlocked(d.url) || (d.resourceType !== 'mainFrame' && ctx.cookiesBlocked(top))) for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie') { delete h[k]; changed = true; }
        // Lets the built-in viewer read streams you opened in it.
        if (/^browser553:\/\/view\//.test(top)) { for (const k of Object.keys(h)) if (k.toLowerCase() === 'access-control-allow-origin') delete h[k]; h['Access-Control-Allow-Origin'] = ['*']; changed = true; }
      } catch (e) { console.error('Response filter:', e.message); }
      cb(changed ? { responseHeaders: h } : {});
    });
  }

  const together = (l) => `\n(()=>{const B553S={p:{}},B553G={};${[...new Set(l)].map((s) => `\ntry{((scriptletGlobals)=>{${s.replace(/if\(safeSelf\.safe\)return safeSelf\.safe;/g, 'if(B553S.safe)return B553S.safe;').replace(/\bsafeSelf\.safe\b/g, 'B553S.safe').replace(/\bproxyApplyFn\.(?=[a-zA-Z])/g, 'B553S.p.')}\n})(B553G)}catch{}`).join('')}\n})();`;
  const cosmetics = (url, extra) => ctx.blocker.getCosmeticsFilters({ url, hostname: hostname(url), domain: domain(url), getBaseRules: false, getInjectionRules: false, getExtendedRules: false, getRulesFromHostname: false, getRulesFromDOM: false, ...extra });
  ipcMain.on('browser553:shield', (e, href) => {
    const out = { css: '', code: shield.volume + shield.drm };
    try {
      if (!e.senderFrame?.parent && /^http/.test(href)) out.look = ctx.lookFor(href, e.sender);
      const top = (e.senderFrame && e.senderFrame.top && e.senderFrame.top.url) || href, http = /^http/.test(href), page = /^http/.test(top) ? top : href;
      // Google's sign-in page is told the truth about this PC: a disguise there only looks suspicious.
      if (S().fingerprint && !off('fingerprintOff', page) && hostname(page) !== 'accounts.google.com' && /^http/.test(page)) {
        const seed = crypto.createHash('sha256').update(seedBase).update(domain(page)).digest().readInt32LE();
        out.code += shield.disguise(seed);
      }
      if (S().ytHeal && href === top && /^https:\/\/(www|m|music)\.youtube\.com\//.test(href)) out.code += shield.heal;
      if (http && adsOn(page)) {
        const c = cosmetics(href, { getInjectionRules: true, getRulesFromHostname: true, getBaseRules: href !== top });
        if (c.active !== false) {
          out.css = c.styles;
          // Each script gets its own scope, so they can't collide. What they all need, the browser's own untouched functions, is shared:
          // when each kept its own copy, every script ran the ones before it twice, and YouTube froze for many seconds.
          if (c.scripts.length) out.code += together(c.scripts);
        }
        out.css += S().hidden.filter((x) => x.host === hostname(page)).map((x) => `${x.sel}{display:none!important}`).join('\n');
      }
    } catch (err) { console.error('Page shield:', err.message); }
    e.returnValue = out;
  });
  ipcMain.handle('@ghostery/adblocker/is-mutation-observer-enabled', () => true);
  ipcMain.handle('@ghostery/adblocker/inject-cosmetic-filters', (e, url, msg) => {
    if (!adsOn(url)) return;
    const c = cosmetics(url, msg ? { getRulesFromDOM: true, classes: msg.classes, hrefs: msg.hrefs, ids: msg.ids } : { getBaseRules: true, getRulesFromHostname: true });
    if (c.active !== false && c.styles && !e.sender.isDestroyed()) e.sender.insertCSS(c.styles, { cssOrigin: 'user' }).catch(() => {});
  });
  // Did this page fail because it only exists without encryption? Then the warning is shown instead of an error.
  const plainOnly = (id, url, code) => { const s = stopped.get(id); if (code === -20 && s) { stopped.delete(id); return s; } if (!S().httpWarn || !url.startsWith('https:')) return null; const h = hostname(url); return Date.now() - (upgraded.get(h) || 0) < 60000 && ([-100, -101, -102, -107, -118, -310, -324].includes(code) || (code <= -200 && code > -300)) ? 'http:' + url.slice(6) : null; };
  const listsAt = () => { try { return fs.statSync(file(`adblock-${S().adblock}-3.bin`)).mtimeMs; } catch { return 0; } };
  return { listsAt, load, guard, clean, domain, hostname, isLocal, httpAllowed, plainOnly };
}
