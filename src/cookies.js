'use strict';
// The cookie button: every cookie of the site you are on, and what may happen with them.
// Rule per site: keep, delete when the browser closes, or never allow.
const { parse } = require('tldts-experimental');
// www.shop.co.il and pay.shop.co.il are one site.
const base = (h) => parse('https://' + h, { allowPrivateDomains: true }).domain || h;
const same = (d, h) => { d = d.replace(/^\./, ''); return d === h || h.endsWith('.' + d) || d.endsWith('.' + h); };
module.exports = (ctx, CMD) => {
  const S = () => ctx.settings.data, inList = (l, h) => l.some((x) => same(h, x));
  const rule = (h) => (inList(S().cookiesBlock, h) ? 'block' : inList(S().cookiesKeep, h) ? 'keep' : S().cookiesForgetAll || inList(S().cookiesForget, h) ? 'close' : 'keep');
  const at = (w) => { const t = w.active; let u; try { u = new URL(t.url); } catch {} if (!u || !/^https?:$/.test(u.protocol)) throw new Error('Open a website first.'); return { t, u, ses: t.wc.session }; };
  const drop = async (ses, l) => { for (const c of [].concat(l)) await ses.cookies.remove(`http${c.secure ? 's' : ''}://${String(c.domain).replace(/^\./, '')}${c.path || '/'}`, c.name); await ses.cookies.flushStore(); };
  const list = async (ses, h) => (await ses.cookies.get({})).filter((c) => same(c.domain, h)).map(({ name, value, domain, hostOnly, path, secure, httpOnly, session, expirationDate, sameSite }) => ({ name, value, domain, hostOnly, path, secure, httpOnly, session, expirationDate, sameSite }));
  ctx.cookiesBlocked = (url) => { try { return S().cookiesBlock.length > 0 && inList(S().cookiesBlock, new URL(url).hostname); } catch { return false; } };
  // Pages can also make cookies with a script; on sites you blocked those are removed at once.
  ctx.watchCookies = (ses) => ses.cookies.on('changed', (_e, c, _why, removed) => { if (!removed && S().cookiesBlock.length && S().cookiesBlock.some((h) => same(c.domain, h))) drop(ses, c).catch(() => {}); });
  // On closing, and again on starting in case the PC went off in between.
  ctx.tidyCookies = async () => { const s = S(); if (!s.cookiesForgetAll && !s.cookiesForget.length && !s.cookiesBlock.length) return; const l = await ctx.session.cookies.get({}); await drop(ctx.session, l.filter((c) => { const h = c.domain.replace(/^\./, ''); return rule(h) !== 'keep'; })); };
  Object.assign(CMD, {
    siteCookies: async (w) => { const { u, ses } = at(w), h = base(u.hostname); return { host: h, rule: rule(h), all: S().cookiesForgetAll, isPrivate: w.isPrivate, list: (await list(ses, h)).sort((a, b) => a.name.localeCompare(b.name)) }; },
    siteCookieSave: async (w, c, old) => { const { u, ses } = at(w), d = String(c.domain || u.hostname); if (!same(d, base(u.hostname))) throw new Error('That cookie belongs to another site.'); await ctx.putCookie(ses, { path: '/', secure: u.protocol === 'https:', hostOnly: !c.domain, sameSite: 'lax', ...c, domain: d }, old); },
    siteCookieRemove: async (w, l) => { const { u, ses } = at(w); await drop(ses, l ? [].concat(l).filter((c) => same(c.domain, base(u.hostname))) : await list(ses, base(u.hostname))); },
    siteCookieRule: async (w, how) => { const { u, ses } = at(w), h = base(u.hostname), s = S(), not = (l) => l.filter((x) => !same(h, x)); const o = { cookiesBlock: not(s.cookiesBlock), cookiesKeep: not(s.cookiesKeep), cookiesForget: not(s.cookiesForget) }; if (how === 'block') { o.cookiesBlock.push(h); } else if (how === 'close') o.cookiesForget.push(h); else if (s.cookiesForgetAll) o.cookiesKeep.push(h); CMD.save(w, o); if (how === 'block') await drop(ses, await list(ses, h)); },
    // One press: leaves no traces. Pressing again brings back what you had.
    reallyPrivate: (w, on) => { const s = S(), KEYS = ['historyDays', 'cookiesForgetAll', 'block3p', 'fingerprint', 'cleanLinks', 'gpc', 'httpsOnly', 'startup'], strict = { historyDays: 0, cookiesForgetAll: true, block3p: true, fingerprint: true, cleanLinks: true, gpc: true, httpsOnly: true, startup: 'newtab' };
      if (on) { const was = Object.fromEntries(KEYS.map((k) => [k, s[k]])); if (!s.privateWas) ctx.set('privateWas', was); CMD.save(w, { ...strict, ...(s.adblock === 'off' ? { adblock: 'strong' } : {}) }); } else { const was = s.privateWas || { historyDays: -1, cookiesForgetAll: false, startup: 'restore' }; ctx.set('privateWas', null); CMD.save(w, was); } },
    keepHistory: (w, on) => CMD.save(w, { historyDays: on ? (S().historyWas || -1) : 0, ...(on ? {} : { historyWas: S().historyDays || -1 }) }),
  });
};
module.exports.same = same;
