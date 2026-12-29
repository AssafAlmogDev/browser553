'use strict';
// Price watch and price comparison. Shops are opened in a hidden page with no cookies of yours.
const { BrowserWindow, Notification, app, session } = require('electron'), { randomUUID } = require('crypto');
const SHOPS = {
  IL: [['Zap', 'https://www.zap.co.il/search.aspx?keyword=%s'], ['KSP', 'https://ksp.co.il/web/cat/?search=%s'], ['Ivory', 'https://www.ivory.co.il/catalog.php?act=cat&q=%s'], ['Bug', 'https://www.bug.co.il/search?q=%s'], ['LastPrice', 'https://www.lastprice.co.il/category.asp?q=%s'], ['TMS', 'https://tms.co.il/?s=%s&post_type=product'], ['Shufersal', 'https://www.shufersal.co.il/online/he/search?text=%s'], ['Amazon', 'https://www.amazon.com/s?k=%s'], ['eBay', 'https://www.ebay.com/sch/i.html?_nkw=%s&LH_BIN=1'], ['AliExpress', 'https://www.aliexpress.com/w/wholesale-%s.html']],
  US: [['Amazon', 'https://www.amazon.com/s?k=%s'], ['eBay', 'https://www.ebay.com/sch/i.html?_nkw=%s&LH_BIN=1'], ['Walmart', 'https://www.walmart.com/search?q=%s'], ['Best Buy', 'https://www.bestbuy.com/site/searchpage.jsp?st=%s&intl=nosplash'], ['Newegg', 'https://www.newegg.com/p/pl?d=%s'], ['Target', 'https://www.target.com/s?searchTerm=%s']],
  GB: [['Amazon', 'https://www.amazon.co.uk/s?k=%s'], ['eBay', 'https://www.ebay.co.uk/sch/i.html?_nkw=%s&LH_BIN=1'], ['PriceSpy', 'https://pricespy.co.uk/search?search=%s'], ['Argos', 'https://www.argos.co.uk/search/%s/'], ['Currys', 'https://www.currys.co.uk/search?q=%s']],
  DE: [['Idealo', 'https://www.idealo.de/preisvergleich/MainSearchProductCategory.html?q=%s'], ['Geizhals', 'https://geizhals.de/?fs=%s'], ['Amazon', 'https://www.amazon.de/s?k=%s'], ['eBay', 'https://www.ebay.de/sch/i.html?_nkw=%s&LH_BIN=1']],
};
SHOPS.other = [['Amazon', 'https://www.amazon.com/s?k=%s'], ['eBay', 'https://www.ebay.com/sch/i.html?_nkw=%s&LH_BIN=1'], ['AliExpress', 'https://www.aliexpress.com/w/wholesale-%s.html'], ['Newegg', 'https://www.newegg.com/global/p/pl?d=%s']];
const MONEY = { IL: 'ILS', US: 'USD', GB: 'GBP' };

// Runs inside the shop's page.
const inPage = function () {
  const SYM = { '₪': 'ILS', 'ש"ח': 'ILS', '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', 'zł': 'PLN', '₺': 'TRY' };
  const num = (s) => { s = String(s).replace(/[\s\u00a0\u200e\u200f']/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); const n = parseFloat(s); return n > 0 && n < 1e8 ? n : null; };
  const host = location.hostname, home = /\.co\.il$|\.il$/.test(host) ? 'ILS' : /\.uk$/.test(host) ? 'GBP' : /\.(de|fr|it|es|nl|ie|at)$/.test(host) ? 'EUR' : 'USD';
  const RE = /(ILS|USD|EUR|GBP|US ?\$|₪|\$|€|£|zł|₺|₹|¥)\s*(\d[\d.,\s\u00a0']*)|(\d[\d.,\u00a0']*)\s*(₪|ש"ח|€|£|\$|zł|₺|ILS|EUR|USD|GBP)/;
  const price = (t) => { const m = RE.exec(String(t).replace(/[\u200e\u200f]/g, '')); if (!m) return null; const v = num(m[2] || m[3]), c = (m[1] || m[4]).replace(/^US ?\$/, 'USD'); return v ? { value: v, currency: SYM[c] || c } : null; };
  function product() {
    const out = { title: '', image: '' }, meta = (k) => document.querySelector(`meta[property="${k}"],meta[name="${k}"],meta[itemprop="${k}"]`)?.content;
    const walk = (o, d = 0) => { if (!o || typeof o !== 'object' || d > 7) return null; if (Array.isArray(o)) { for (const x of o) { const r = walk(x, d + 1); if (r) return r; } return null; } if (/Product/.test([].concat(o['@type']).join())) return o; return walk(o['@graph'] || o.mainEntity || o.itemOffered, d + 1); };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) try {
      const p = walk(JSON.parse(s.textContent)); if (!p) continue; const of = [].concat(p.offers || p.hasVariant?.[0]?.offers || []).flatMap((o) => (o.offers ? o.offers : [o]))[0]; const v = num(of?.price ?? of?.lowPrice ?? of?.priceSpecification?.price ?? of?.priceSpecification?.[0]?.price);
      out.title = String(p.name || ''); out.image = [].concat(p.image || [])[0]?.url || [].concat(p.image || [])[0] || ''; out.code = p.gtin13 || p.gtin || p.gtin12 || p.mpn || p.sku || ''; if (v) { out.value = v; out.currency = of.priceCurrency || of.priceSpecification?.priceCurrency || home; break; }
    } catch {}
    if (!out.value) { const v = num(meta('product:price:amount') || meta('og:price:amount') || meta('price')); if (v) { out.value = v; out.currency = meta('product:price:currency') || meta('og:price:currency') || meta('priceCurrency') || home; } }
    if (!out.value) for (const q of ['[itemprop=price]', '#corePrice_feature_div .a-offscreen', '.a-price .a-offscreen', '.x-price-primary', '[data-testid*=price i]', '[class*=current-price i]', '[class*=sale-price i]', '[class*=product-price i]', '[id*=price i]', '[class*=price i]']) {
      for (const e of [...document.querySelectorAll(q)].slice(0, 12)) { const r = e.getBoundingClientRect(); if (e.content && num(e.content)) { out.value = num(e.content); out.currency = document.querySelector('[itemprop=priceCurrency]')?.content || home; break; } if (!r.width || /line-through/.test(getComputedStyle(e).textDecorationLine)) continue; const p = price(e.textContent.slice(0, 80)); if (p) { Object.assign(out, p); break; } } if (out.value) break;
    }
    out.title = (out.title || meta('og:title') || document.querySelector('h1')?.textContent || document.title).trim().replace(/\s+/g, ' ').slice(0, 160); out.image = String(out.image || meta('og:image') || ''); try { out.image = out.image && new URL(out.image, location.href).href; } catch { out.image = ''; }
    out.url = document.querySelector('link[rel=canonical]')?.href || location.href; return out;
  }
  function results(want = '') {
    const seen = new Set(), out = [], nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    const words = (t) => [...new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 || /\d/.test(w)))], asked = words(want), tight = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const tidy = (t) => String(t || '').replace(/\s+/g, ' ').replace(/opens in a new window( or tab)?|\d(\.\d)? out of 5 stars\.?|\d* product ratings? -|new listing|להשוואת מחירים|לפרטים ורכישה של|לחצו כאן|נפתח בחלון חדש|\(\d+ used & new offers\)/gi, '').trim();
    const real = (t) => { const k = t.replace(new RegExp(RE.source, 'g'), '').replace(/[^\p{L}\p{N}]/gu, ''); return k.length > 6 && t.length < 260 && !/^(under|over|up to|from|מעל|עד|₪|\d[\d,]* ?-)/i.test(t); }, score = (t) => { const k = tight(t); return asked.filter((w) => k.includes(w)).length; };
    while ((n = nodes.nextNode()) && out.length < 60) {
      let e = n.parentElement; if (!/[\d]/.test(n.data) || !e || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(e.tagName)) continue;
      let p = price(n.data); for (let i = 0; !p && i < 3 && e.parentElement; i++) { e = e.parentElement; const t = e.textContent.replace(/[\s\u202a-\u202e]+/g, ' ').trim(); if (t.length > 40) break; p = price(t); } if (!p) continue;
      if (/line-through/.test(getComputedStyle(e).textDecorationLine) || e.closest('s,del,strike')) continue;
      // Climb to the card: the smallest box that also holds a product link and a real title.
      let card = e; for (let i = 0; i < 16 && card.parentElement && card.parentElement !== document.body; i++) {
        card = card.parentElement; if (card.textContent.length > 15000) break; const links = [...card.querySelectorAll('a[href]'), ...(card.closest('a[href]') ? [card.closest('a[href]')] : [])].filter((a) => /^https?:/.test(a.href)); if (!links.length) continue;
        const names = []; for (const a of links) { const im = a.querySelector('img'); for (const t of [a.querySelector('h2,h3,h4,[class*=title i],[class*=name i]')?.textContent, a.title, a.textContent, im?.title, im?.alt, a.getAttribute('aria-label')]) names.push([a, tidy(t)]); }
        for (const x of card.querySelectorAll('h2,h3,h4,[class*=title i],[class*=name i]')) names.push([x.closest('a[href]') || x.querySelector('a[href]') || links[0], tidy(x.textContent)]);
        const l = names.filter(([a, t]) => a && real(t)).map(([a, t]) => [a, t, score(t)]).sort((a, b) => b[2] - a[2] || a[1].length - b[1].length)[0]; if (!l || (asked.length && !l[2] && l[1].length < 25)) continue;
        const url = l[0].href.split('#')[0]; if (!seen.has(url)) { seen.add(url);
          // A crossed-out higher price in the same card means it is on sale.
          let was = 0; for (const o of card.querySelectorAll('s,del,strike,[class*=old i],[class*=was i],[class*=strike i],[class*=regular i],[class*=before i],.a-text-price')) { const k = price(o.textContent.slice(0, 60)); if (k && k.currency === p.currency && k.value > p.value * 1.02 && k.value < p.value * 12) { was = k.value; break; } }
          const all = card.textContent.replace(/\d+ used & new/gi, ''), im = card.querySelector('img'); out.push({ ...p, was, free: /free (shipping|delivery)|משלוח (חינם|חינמי)|משלוח בחינם/i.test(all), out: /out of stock|sold out|אזל מהמלאי|אזל המלאי|לא במלאי/i.test(all), used: /pre-?owned|refurbished|renewed|open box|parts only|for parts|\bused\b|damaged|snapped|מחודש|משומש|יד שני/i.test(all) || /\bworking\b/i.test(l[1]), title: l[1].slice(0, 200), url, image: /^https/.test(im?.currentSrc || im?.dataset.src || im?.src || '') ? im.currentSrc || im.dataset.src || im.src : '' }); } break;
      }
    }
    return out;
  }
  // Coupon codes written on a page, with the words around them.
  function coupons() {
    const out = [], seen = new Set(), NO = /^(code|codes|coupon|coupons|promo|here|copy|show|html|http|https|www|free|sale|store|shop|click|none|with|your|that|this|from|june|july|error|admin|null|true|false|\d{1,3}|(19|20)\d\d|[\d-]+|right|today|exclusive|verified|offer|offers|deal|deals|discount|details|terms|lifespan|working|cashback|email|online|utf-?8|iphone\d*|ps5|usb-?c)$/i;
    const add = (code, e, sure) => { code = String(code || '').trim().replace(/^["'“”״׳]+|["'“”״׳.,]+$/g, ''); if (!/^[A-Za-z0-9][A-Za-z0-9_-]{3,19}$/.test(code) || NO.test(code) || seen.has(code.toUpperCase()) || (!sure && !/\d/.test(code) && code !== code.toUpperCase())) return;
      let b = e; while (b.parentElement && !b.textContent.includes(code)) b = b.parentElement; for (let k; (k = [...b.children].find((x) => x.textContent.includes(code)));) b = k; for (let i = 0; i < 5 && b.parentElement && b.textContent.trim().length < code.length + 14; i++) b = b.parentElement; const t = b.textContent.replace(/\s+/g, ' ').trim(), at = Math.max(0, t.indexOf(code)), say = t.slice(Math.max(0, at - 130), at + 130).trim(); const off = /(\d{1,2}) ?%|(?:₪|\$|€|£) ?(\d{1,4})|(\d{1,4}) ?(?:₪|ש["״]ח)/.exec(say); const till = /(?:until|expires?|valid (?:till|until|thru|through)|ends|בתוקף עד|תקף עד|עד(?: ה-?)?)[^\d]{0,18}(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)/i.exec(say);
      if (/expired|פג תוקף|לא בתוקף/i.test(say) || /":/.test(say) || /^(…|\.\.\.|\*)/.test(t.slice(t.indexOf(code) + code.length))) return; // expired, page code, or a code the site shows only half of
      seen.add(code.toUpperCase()); out.push({ code, say, off: off ? off[0].trim() : '', till: till ? till[1] : '' }); };
    for (const e of document.querySelectorAll('[data-clipboard-text],[data-code],[data-coupon],[data-coupon-code]')) add(e.dataset.clipboardText || e.dataset.code || e.dataset.coupon || e.dataset.couponCode, e, true);
    for (const e of document.querySelectorAll('[class*=code i],[class*=coupon i],code')) if (e.children.length < 2 && e.textContent.trim().length < 21 && /[A-Z\d]{4}/.test(e.textContent)) add(e.textContent, e);
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && out.length < 40) { if (!/code|coupon|קוד|קופון/i.test(n.data) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement?.tagName)) continue; const t = n.parentElement.parentElement && n.parentElement.parentElement.textContent.length < 400 ? n.parentElement.parentElement.textContent : n.parentElement.textContent; for (const x of t.matchAll(/(?:(?:coupon|promo|discount|voucher)?\s*\bcode\b|\bcoupon\b|קוד(?: ה?(?:קופון|הנחה|הטבה))?|קופון)(\s*(?:is\b|:|-|–|=)?\s*["“'״׳]?\s*)([A-Za-z0-9][A-Za-z0-9_-]{3,19})(?![\w%])(?!\s*%)/gi)) if (/\d/.test(x[2]) || /[:="“'״׳–-]/.test(x[1])) add(x[2], n.parentElement); }
    return out;
  }
  // Results of a web search page: links that lead to other sites, one per page, with their longest text.
  function links() { const m = new Map(), me = location.hostname.split('.').slice(-2).join('.'); for (const a of document.querySelectorAll('a[href^="http"]')) { const h = a.hostname, t = a.textContent.replace(/<style[^]*?<\/style>/g, '').replace(/\s+/g, ' ').trim(); if (h.endsWith(me) || /(^|\.)(youtube|facebook|instagram|tiktok|x|twitter|reddit|wikipedia|linkedin|hackerone|google|apple|microsoft|mozilla|bing|msn|didomi|qwant|ecosia|brave|yelp|pinterest)\./.test(h) || t.length < 13 || a.closest('footer,nav,header')) continue; const u = a.href.split('#')[0], o = m.get(u), bad = (x) => /^https?:|›/.test(x); if (!o || (bad(o.title) && !bad(t)) || (bad(o.title) === bad(t) && o.title.length < t.length && t.length < 200)) m.set(u, { url: u, title: t }); } return [...m.values()]; }
  return { product, results, coupons, links };
};
const code = (what, arg = '') => `(${inPage})().${what}(${JSON.stringify(arg)})`;
const words = (s) => [...new Set(String(s).toLowerCase().normalize('NFKD').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 || /\d/.test(w)))];
const HEB = /[\u05d0-\u05ea]/, isIL = (u) => { try { return /\.il$/.test(new URL(u.replace('%s', '')).hostname); } catch { return false; } };
// How sure we are that it is the same thing. Model numbers count most, and "case for ..." counts against.
const ADDON = /\b(case|cover|cable|adapter|charger|protector|skin|strap|stand|mount|replacement|sticker|manual|box only|holder|film|cushions?|ear ?pads?|hinge|headband)\b/i, HADD = /^(\S+\s+)?(ל?כיסוי|מגן|נרתיק|מטען|כבל|רצועה|מעמד|כריות|מדבקה)/;
function match(want, got) {
  const a = words(want), b = new Set(words(got)), tight = String(got).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); if (!a.length) return 0; let have = 0, all = 0; for (const w of a) { const k = /\d/.test(w) ? 3 : 1; all += k; if (b.has(w) || (k === 3 && w.length > 3 && tight.includes(w))) have += k; } let s = have / all;
  // A model name must be there as a whole: WF-1000XM5 isn't WH-1000XM5.
  for (const m of String(want).match(/\b[a-z]+-?\d[\w-]*/gi) || []) if (!tight.includes(m.toLowerCase().replace(/[^a-z0-9]/g, ''))) s *= 0.7; if (!/replacement|assembly|connector|part/i.test(want) && /\b(replacement|assembly|connector|spare parts?|for parts)\b/i.test(got)) s *= 0.4;
  if (!ADDON.test(want) && ADDON.test(got) && (/\b(for|fits|compatible)\b/i.test(got) || ADDON.test(got.split(/\s+/).slice(-2).join(' ')) || ADDON.test(got.split(/\s+/).slice(0, 3).join(' ')))) s *= 0.4; if (!HADD.test(want) && HADD.test(got)) s *= 0.4; return s;
}
const publicSite = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /\.[a-z]{2,}$/i.test(x.hostname) && !/\.(local|lan|home|internal|localhost)$/i.test(x.hostname); } catch { return false; } };
class Prices {
  constructor(ctx) { this.ctx = ctx; this.pages = new Set(); setInterval(() => this.checkAll(), 30 * 60000); setTimeout(() => this.checkAll(), 90000); }
  get list() { return this.ctx.prices.data; }
  region() { const s = this.ctx.settings.data.priceRegion; if (s !== 'auto') return s; const c = app.getLocaleCountryCode(); return SHOPS[c] ? c : 'other'; }
  every() { const s = this.ctx.settings.data; return this.ctx.testShops || (s.priceShops.length ? s.priceShops.map((x) => [x.name, x.url]) : SHOPS[this.region()] || SHOPS.other); }
  shops() { const s = this.ctx.settings.data; return this.every().filter(([n, u]) => !s.priceOff.includes(n) && (s.priceFrom !== 'il' || isIL(u))); }
  // Finds pages on the web without your cookies. Two engines, because either may be busy.
  // One search at a time, and the same search isn't repeated.
  web(q, n = 8) { const c = (this.found = this.found || new Map()), k = q + n; if (c.has(k) && !this.ctx.testWeb) return c.get(k); const p = (this.line = (this.line || Promise.resolve()).then(() => this.search(q, n), () => this.search(q, n))); c.set(k, p); p.then((l) => { if (!l.length) c.delete(k); }, () => c.delete(k)); return p; }
  async search(q, n) { const he = this.region() === 'IL', e = encodeURIComponent(q); if (this.ctx.testWeb) return this.ctx.testWeb(q); for (const u of [`https://www.ecosia.org/search?q=${e}`, `https://www.qwant.com/?t=web&q=${e}${he ? '&locale=he_IL' : ''}`, `https://search.brave.com/search?q=${e}`]) { const r = await this.look(u, code('links'), (x) => x.length > 4, 12000).catch(() => null); if (r?.length > 2) { const seen = new Set(); return r.filter((x) => { const h = new URL(x.url).hostname; return !seen.has(h) && seen.add(h); }).slice(0, n); } } return []; }
  // Coupon codes for a shop: its own page first, then what the web says. Nobody can know a code works before trying it, so each says where it came from.
  async coupons(shop, say = () => {}) {
    shop = String(shop).trim().slice(0, 80); if (!shop) throw new Error('Type a shop.'); let host = ''; const known = this.every().find(([n]) => n.toLowerCase() === shop.toLowerCase()); try { host = new URL(known ? known[1] : /^https?:/.test(shop) ? shop : /\.[a-z]{2,}$/i.test(shop) ? 'https://' + shop : 'x:').hostname.replace(/^www\./, ''); } catch {}
    const name = known ? known[0] : host ? host.split('.')[0] : shop, il = this.region() === 'IL', year = new Date().getFullYear(), found = new Map(), votes = this.ctx.settings.data.couponVotes, state = { shop: name, host, done: 0, all: 1 };
    const list = () => [...found.values()].filter((c) => ![...found.keys()].some((k) => k !== c.code.toUpperCase() && k.endsWith(c.code.toUpperCase()) && c.from.length < 2)).map((c) => ({ ...c, vote: votes[name.toLowerCase() + ':' + c.code.toUpperCase()] || 0 })).sort((a, b) => b.vote - a.vote || b.own - a.own || b.from.length - a.from.length || !!b.off - !!a.off), tell = () => say({ ...state, list: list() }); tell();
    const home = host && isIL('https://' + host), qs = home || (il && /[\u05d0-\u05ea]/.test(name)) ? [`קוד קופון ${name} ${year}`, `קופונים ${host || name}`] : il ? [`${name} coupon code ${year}`, `קוד קופון ${name}`] : [`${name} coupon code ${year}`, `${name} promo code`], pages = new Map(); if (host && !this.ctx.testDir) for (const u of [`https://couponfollow.com/site/${host}`, `https://www.wethrift.com/codes/${host}`]) if (!isIL('https://' + host)) pages.set(new URL(u).hostname, { url: u, title: name }); if (host) pages.set(host, { url: this.ctx.testDir ? shop : 'https://' + host + '/', own: true }); for (const r of (await Promise.all(qs.map((q) => this.web(q, 7)))).flat()) { const h = new URL(r.url).hostname; if (!pages.has(h)) pages.set(h, r); }
    const left = [...pages.values()].slice(0, 10); state.all = left.length; tell();
    const work = async () => { for (let p; (p = left.shift());) { const r = await this.look(p.url, code('coupons'), (x) => x.length > 0, 7000).catch(() => null), h = new URL(p.url).hostname.replace(/^www\./, ''), own = !!p.own || (!!host && (h === host || h.endsWith('.' + host)));
      // A page about many shops only counts where the shop is named next to the code.
      for (const c of r || []) { const k = c.code.toUpperCase(), about = own || (p.title || '').toLowerCase().includes(name.toLowerCase()) || c.say.toLowerCase().includes(name.toLowerCase()); if (!about) continue; const o = found.get(k); if (o) { if (!o.from.some((f) => f.host === h)) o.from.push({ host: h, url: p.url }); o.own = o.own || own; o.off = o.off || c.off; o.till = o.till || c.till; } else found.set(k, { ...c, own, from: [{ host: h, url: p.url }] }); } state.done++; tell(); } };
    await Promise.all([work(), work(), work(), work()]); return { ...state, over: true, list: list() };
  }
  money() { const s = this.ctx.settings.data.priceMoney; return s !== 'auto' ? s : MONEY[app.getLocaleCountryCode()] || (['DE', 'FR', 'IT', 'ES', 'NL', 'IE', 'AT', 'BE', 'PT', 'FI', 'GR'].includes(app.getLocaleCountryCode()) ? 'EUR' : 'USD'); }
  async rates() { if (!this.fx || Date.now() - this.fx.at > 12 * 3600e3) { try { const r = await (await this.ses().fetch('https://api.frankfurter.dev/v1/latest?base=USD')).json(); this.fx = { at: Date.now(), ...r.rates, USD: 1 }; } catch { this.fx = this.fx || null; } } return this.fx; }
  turn(v, from, to) { return from === to ? v : this.fx && this.fx[from] && this.fx[to] ? (v / this.fx[from]) * this.fx[to] : null; }
  ses() { if (!this.s) { this.s = session.fromPartition('browser553-shops'); this.ctx.setupQuiet(this.s); } return this.s; }
  // Opens a page nobody sees, reads it, closes it.
  async look(url, js, good, ms = 14000) {
    if (!publicSite(url) && !this.ctx.testDir) return null; // never plain http, and never devices in your home
    const w = new BrowserWindow({ show: false, width: 1280, height: 1600, webPreferences: { session: this.ses(), sandbox: true, contextIsolation: true, backgroundThrottling: false, images: false } }); this.pages.add(w); w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-redirect', (e) => { if (!this.ctx.testDir && !publicSite(e.url)) e.preventDefault(); });
    const end = Date.now() + ms;
    try { w.loadURL(url).catch(() => {}); let r = null, same = 0, last = ''; while (Date.now() < end) { await new Promise((k) => setTimeout(k, 700)); if (w.isDestroyed()) return null; r = await Promise.race([w.webContents.executeJavaScript(js).catch(() => null), new Promise((k) => setTimeout(k, 2500, null))]); if (r && good(r)) { await new Promise((k) => setTimeout(k, 500)); return (await w.webContents.executeJavaScript(js).catch(() => null)) || r; } const k = r && !w.webContents.isLoading() ? JSON.stringify(r).length + '' : ''; same = k && k === last ? same + 1 : 0; last = k; if (same > (Array.isArray(r) && !r.length ? 7 : 4)) break; } return r; } finally { this.pages.delete(w); if (!w.isDestroyed()) w.destroy(); }
  }
  async here(t) { const p = await t.wc.mainFrame.executeJavaScript(code('product')).catch(() => null); return p ? { ...p, url: t.url, watched: this.list.some((x) => x.url === t.url) } : null; }
  async compare(q, say = () => {}) { const run = (this.run = {}), s0 = this.ctx.settings.data;
    q = String(q).trim().slice(0, 140); if (!q) throw new Error('Type what you are looking for.'); const to = this.money(); await this.rates(); const shops = this.shops(), out = [], state = shops.map(([name]) => ({ name, state: 'looking' })), left = shops.map((s, i) => [...s, i]); if (!shops.length && !s0.priceWeb) throw new Error('Every shop is turned off. Turn one on first.');
    const tell = () => say({ q, money: to, shops: state, offers: out.toSorted((a, b) => a.cost - b.cost).slice(0, 150) }); tell();
    const work = async () => { for (let s; (s = left.shift()) && this.run === run;) { const [name, u, i] = s; const r = await this.look(u.replace('%s', () => encodeURIComponent(q)), code('results', q), (x) => x.filter((o) => match(q, o.title) >= 0.6).length > 2).catch(() => null);
      const hits = (r || []).map((o) => ({ ...o, shop: name, il: isIL(u), he: HEB.test(o.title), fit: match(q, o.title), cost: this.turn(o.value, o.currency, to) })).filter((o) => o.fit >= 0.6 && o.cost).sort((a, b) => b.fit - a.fit || a.cost - b.cost).slice(0, 12); out.push(...hits); state[i].state = hits.length ? 'done' : r && r.length ? 'nothing' : 'blocked'; state[i].n = hits.length; tell(); } };
    // Shops that aren't in the list: read the price on the product pages a web search finds.
    const more = async () => { if (!s0.priceWeb) return; const k = state.push({ name: 'Other shops', state: 'looking' }) - 1; tell(); const il = s0.priceFrom === 'il', known = shops.concat(this.every()).map(([, u]) => new URL(u.replace('%s', '')).hostname.replace(/^www\./, '')); const l = (await this.web(q + (this.region() === 'IL' ? ' מחיר קנייה' : ' price buy'), 12)).filter((x) => { const h = new URL(x.url).hostname.replace(/^www\./, ''); return !known.includes(h) && !s0.priceOff.includes(h) && (!il || isIL(x.url)); }).slice(0, 7); let n = 0;
      for (const x of l) { if (this.run !== run) return; const p = await this.look(x.url, code('product'), (r) => r.value > 0, 7000).catch(() => null), h = new URL(x.url).hostname.replace(/^www\./, ''), fit = p ? match(q, p.title) : 0, cost = p?.value && this.turn(p.value, p.currency, to); if (cost && fit >= 0.6) { n++; out.push({ value: p.value, currency: p.currency, title: p.title, image: p.image, url: x.url, was: 0, shop: h, web: true, il: isIL(x.url), he: HEB.test(p.title), fit, cost }); state[k].n = n; tell(); } } state[k].state = n ? 'done' : 'nothing'; tell(); };
    await Promise.all([work(), work(), work(), work(), more()]);
    // A price far below the middle is nearly always a part or a trick, so it is marked instead of crowned.
    const best = out.filter((o) => o.fit >= 0.75), mid = best.map((o) => o.cost).sort((a, b) => a - b)[Math.floor(best.length / 2)]; for (const o of out) o.odd = !!mid && o.cost < mid * 0.35; tell();
    return { q, money: to, shops: state, offers: out.sort((a, b) => a.odd - b.odd || a.cost - b.cost).slice(0, 150) };
  }
  watch(p, target) { if (!p.value || !/^https?:/.test(p.url)) throw new Error('No price was found on this page.'); const old = this.list.find((x) => x.url === p.url); if (old) { old.target = +target || 0; } else this.list.unshift({ id: randomUUID(), url: p.url, title: String(p.title).slice(0, 160), image: p.image || '', currency: p.currency, value: p.value, first: p.value, target: +target || 0, log: [[Date.now(), p.value]], checked: Date.now() }); this.changed(); }
  changed() { this.ctx.prices.save(); this.ctx.broadcast('prices', this.list, 'prices'); }
  async check(x) {
    const p = await this.look(x.url, code('product'), (r) => r.value > 0).catch(() => null); x.checked = Date.now(); x.failed = !p || !p.value || p.currency !== x.currency; if (x.failed) return this.changed();
    const was = x.value; x.value = p.value; if (p.value !== was) x.log.push([Date.now(), p.value]); x.log = x.log.slice(-200); const hit = x.target ? p.value <= x.target && was > x.target : p.value < was * 0.995;
    if (hit) { const m = (v) => new Intl.NumberFormat(undefined, { style: 'currency', currency: x.currency }).format(v); x.dropped = Date.now(); this.told = { title: 'Price dropped: ' + m(p.value), body: `${x.title}\nIt was ${m(was)}.` }; if (!this.ctx.testDir && Notification.isSupported()) { const n = new Notification({ ...this.told, icon: this.ctx.icon }); n.on('click', () => this.ctx.openPage(x.url)); n.show(); } } this.changed();
  }
  async checkAll(force) { if (this.busy) return; this.busy = true; try { const every = this.ctx.settings.data.priceHours * 3600e3; for (const x of [...this.list]) if (force || Date.now() - x.checked > every) await this.check(x); } finally { this.busy = false; } }
}
module.exports = { Prices, match, code, SHOPS };
