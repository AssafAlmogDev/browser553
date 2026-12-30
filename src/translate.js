'use strict';
// Translates a whole website the way Google Translate's website mode does: the page opens through its translated address.
// Google fetches the page itself, so it only works for pages anyone can see, and only happens when you ask for it.
const { app } = require('electron');
const isWeb = (u) => /^https?:/i.test(u || ''), HOST = '.translate.goog';
const LANGS = ['iw', 'en', 'ar', 'ru', 'fr', 'de', 'es', 'it', 'pt', 'nl', 'pl', 'uk', 'ro', 'tr', 'el', 'hu', 'cs', 'sv', 'da', 'no', 'fi', 'bg', 'sr', 'hr', 'sk', 'lt', 'lv', 'et', 'fa', 'hi', 'bn', 'ur', 'am', 'th', 'vi', 'id', 'ms', 'tl', 'zh-CN', 'zh-TW', 'ja', 'ko', 'ka', 'hy', 'az', 'kk'];
const names = new Map(); const code = (l) => { l = String(l || '').trim(); if (l.length > 3 && !/[-_]/.test(l)) { if (!names.size) for (const k of LANGS) for (const w of ['en', k === 'iw' ? 'he' : k]) try { names.set(new Intl.DisplayNames([w], { type: 'language' }).of(k === 'iw' ? 'he' : k).toLowerCase(), k); } catch {} if (names.has(l.toLowerCase())) return names.get(l.toLowerCase()); } if (/^(he|iw)\b/i.test(l)) return 'iw'; if (/^zh\b/i.test(l)) return /tw|hk|hant/i.test(l) ? 'zh-TW' : 'zh-CN'; if (/^(nb|nn|no)\b/i.test(l)) return 'no'; return l.split(/[-_]/)[0].toLowerCase(); };
const isDone = (u) => { try { return new URL(u).hostname.endsWith(HOST); } catch { return false; } };
// example.com/a?b=1 → example-com.translate.goog/a?b=1&_x_tr_sl=auto&_x_tr_tl=iw
function there(url, to) {
  const u = new URL(isDone(url) ? back(url) : url); if (!isWeb(u.href) || !u.hostname.includes('.') || /^[\d.]+$/.test(u.hostname) || u.hostname.startsWith('[') || u.port) throw new Error('Google can’t reach that page, so it can’t be translated.');
  const plain = u.protocol === 'http:'; u.protocol = 'https:'; u.hostname = u.hostname.replace(/-/g, '--').replace(/\./g, '-') + HOST; u.searchParams.set('_x_tr_sl', 'auto'); u.searchParams.set('_x_tr_tl', to); u.searchParams.set('_x_tr_hl', to); if (plain) u.searchParams.set('_x_tr_sch', 'http'); return u.href;
}
function back(url) {
  const u = new URL(url); if (!u.hostname.endsWith(HOST)) return url; const http = u.searchParams.get('_x_tr_sch') === 'http'; u.hostname = u.hostname.slice(0, -HOST.length).replace(/--/g, '\0').replace(/-/g, '.').replace(/\0/g, '-'); if (http) u.protocol = 'http:'; for (const k of [...u.searchParams.keys()]) if (k.startsWith('_x_tr_')) u.searchParams.delete(k); return u.href;
}
module.exports = (ctx, CMD, { saveSettings }) => {
  const S = () => ctx.settings.data, target = () => (S().trTo && S().trTo !== 'auto' ? S().trTo : code(app.getLocale())), name = (l) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(l === 'iw' ? 'he' : l); } catch { return l; } }, hostOf = (u) => { try { return new URL(isDone(u) ? back(u) : u).hostname; } catch { return ''; } };
  const asked = new Set(), known = () => new Set([target(), ...S().trKnow.map(code)]);
  ctx.translate = (t, to) => { to = to ? code(to) : target(); if (!/^[a-z]{2,3}(-(CN|TW))?$/.test(to)) throw new Error('Unknown language.'); if (!isWeb(t.url)) throw new Error('Only websites can be translated.'); t.wake(); const u = there(t.url, to); t.wc.loadURL(u).catch(() => {}); return u; };
  ctx.untranslate = (t) => { if (isDone(t.url)) t.wc.loadURL(back(t.url)).catch(() => {}); };
  ctx.isTranslated = isDone; ctx.translateTo = target;
  // Looks at what language the page says it is in, and falls back on its letters.
  const SEE = `(()=>{const l=(document.documentElement.lang||document.querySelector('meta[http-equiv="content-language" i]')?.content||'').trim();const t=(document.body?.innerText||'').slice(0,4000);const n=t.replace(/[^\\p{L}]/gu,'').length;const has=(r)=>(t.match(r)||[]).length/Math.max(1,n);const s=has(/[\\u0590-\\u05ff]/g)>.3?'iw':has(/[\\u0400-\\u04ff]/g)>.4?'ru':has(/[\\u0600-\\u06ff]/g)>.4?'ar':has(/[\\u3040-\\u30ff]/g)>.15?'ja':has(/[\\uac00-\\ud7af]/g)>.3?'ko':has(/[\\u4e00-\\u9fff]/g)>.4?'zh-CN':has(/[\\u0370-\\u03ff]/g)>.4?'el':'';return{l,s,n}})()`;
  ctx.seeLanguage = async (t) => {
    const s = S(), url = t.url; if (s.trAuto === 'off' || t.hush || !isWeb(url) || isDone(url) || t.trOff === hostOf(url)) return; const h = hostOf(url), to = target(); if (/(^|\.)(google|translate)\./.test(h)) return;
    const site = s.trSites.includes(h); if (!site && asked.has(h)) return; const r = await t.wc.executeJavaScriptInIsolatedWorld(5531, [{ code: SEE }]).catch(() => null); if (!r || r.n < 200 || t.url !== url) return; const lang = r.s && !(r.s === 'ru' && /^(uk|bg|sr|mk|be|kk)/i.test(r.l)) && !(r.s === 'ar' && /^(fa|ur)/i.test(r.l)) ? r.s : code(r.l);
    if (!lang || !LANGS.includes(lang) || known().has(lang)) return; let can = true; try { there(url, to); } catch { can = false; } if (!can) return; if (site || s.trAuto === 'always') return ctx.translate(t, to); asked.add(h);
    const say = ['Translate', 'Always on this site', `Never for ${name(lang)}`, 'Not now'], x = await t.win.ask(`This page is in ${name(lang)}. Translate it to ${name(to)}?`, say, { tab: t, key: 'translate' }); if (x === say[0]) ctx.translate(t, to); if (x === say[1]) { saveSettings({ trSites: [...new Set([...S().trSites, h])] }); ctx.translate(t, to); } if (x === say[2]) saveSettings({ trKnow: [...new Set([...S().trKnow, lang])] });
  };
  Object.assign(CMD, {
    translate: (w, to) => { const t = w.active; w.hideOverlay(); return ctx.translate(t, to); },
    translateFlip: (w) => { const t = w.active; if (!isWeb(t.url)) return w.send('toast', 'Open a website first'); if (isDone(t.url)) return CMD.translateBack(w); try { ctx.translate(t); } catch (e) { w.send('toast', e.message); } },
    translateBack: (w) => { const t = w.active; t.trOff = hostOf(t.url); w.hideOverlay(); ctx.untranslate(t); },
    translateInfo: (w) => { const t = w.active, h = hostOf(t.url); return { on: isDone(t.url), host: h, to: target(), langs: LANGS.map((l) => [l, name(l)]).sort((a, b) => a[1].localeCompare(b[1])), always: S().trSites.includes(h), auto: S().trAuto }; },
    translateSite: (w, on) => { const h = hostOf(w.active.url); if (h) saveSettings({ trSites: on ? [...new Set([...S().trSites, h])] : S().trSites.filter((x) => x !== h) }); },
  });
};
Object.assign(module.exports, { there, back, code });
