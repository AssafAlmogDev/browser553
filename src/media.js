'use strict';
// Saving videos, sound and pictures from a link, and turning speech into text.
const fs = require('fs'), path = require('path'), os = require('os'), { randomUUID } = require('crypto'), { BrowserWindow } = require('electron'), engines = require('./engines'), { ffmpeg, kindOf, extOf, freeName } = require('./files');
const safe = (s) => String(s || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120) || 'Download';
const un = (s) => String(s || '').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#x27;/gi, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x2F;/gi, '/').replace(/&amp;/g, '&');
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac', 'audio/webm': 'webm' };
// What went wrong, in plain words.
function why(e, host) {
  const t = String(e.all || e.message || e);
  if (/not a bot|captcha|robot/i.test(t)) return `${host} asks to prove that you’re not a robot, so it can’t be saved from here. Browser553 doesn’t get around such checks. Try again later, or watch it on the site.`;
  if (/DRM|protected content/i.test(t)) return 'This video is copy-protected. It can’t be saved.';
  if (/members?-only|private video|log.?in|sign.?in|authentication|cookies|account/i.test(t)) return `${host} only shows this to people who are signed in, so it can’t be saved from here.`;
  if (/not available in your country|geo/i.test(t)) return 'This video isn’t available in your country.';
  if (/Unsupported URL|no video|No media|There's no video/i.test(t)) return 'No video was found behind this link. Copy the link of the video or the post itself.';
  if (/does not exist|unavailable|removed|404/i.test(t)) return 'This video doesn’t exist any more, or it’s private.';
  if (/getaddrinfo|timed out|Connection|resolve/i.test(t)) return `${host} could not be reached. Check your connection.`;
  return 'This link could not be read. ' + (t.trim().split('\n').at(-1) || '').replace(/^ERROR:\s*/, '').slice(0, 180);
}
module.exports = (ctx, CMD, { broadcast }) => {
  const jobs = new Map(), say = (job, o) => broadcast('media', { job: job.id, ...o }, 'tool'), have = () => ({ ffmpeg: !!ffmpeg() });
  const web = (u) => { let x; try { x = new URL(String(u).trim().replace(/^(?!https?:)/i, 'https://')); } catch { throw new Error('That isn’t a link.'); } if (!/^https?:$/.test(x.protocol) || !x.hostname.includes('.')) throw new Error('That isn’t a link to a website.'); return x; };
  const fetch1 = (u, o = {}) => (ctx.mediaFetch || ((x, y) => ctx.session.fetch(x, y)))(u, { credentials: 'include', ...o });
  const begin = (id) => { const j = { id: String(id || randomUUID()), stop: new AbortController(), dir: path.join(os.tmpdir(), 'b553media-' + randomUUID()) }; fs.mkdirSync(j.dir, { recursive: true }); jobs.set(j.id, j); return j; }, end = (j) => { jobs.delete(j.id); fs.promises.rm(j.dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); };
  const need = (...l) => { const miss = l.filter((x) => (x === 'ffmpeg' ? !ffmpeg() : !engines.where(x))); return miss.length ? miss : null; }, must = (...l) => { const m = need(...l); if (m) throw new Error('First download ' + m.map((x) => engines.LIST[x].name).join(' and ') + '.'); };

  // ---- reading a link ----
  // Your own sign-in for this one site, only after you said so. It lives in the job's folder, which is removed when the job ends.
  async function lend(j, url) {
    const u = new URL(url), at = /(^|\.)youtu\.?be(\.com)?$/.test(u.hostname) ? 'https://www.youtube.com/' : u.href, l = await ctx.session.cookies.get({ url: at }); if (!l.length) throw new Error('You aren’t signed in to this site in Browser553. Open it in a tab, sign in, and try again.'); const f = path.join(j.dir, 'me.txt');
    await fs.promises.writeFile(f, '# Netscape HTTP Cookie File\n' + l.filter((c) => !/[\t\r\n]/.test(c.name + c.value)).map((c) => [(c.httpOnly ? '#HttpOnly_' : '') + c.domain, c.domain.startsWith('.') ? 'TRUE' : 'FALSE', c.path, c.secure ? 'TRUE' : 'FALSE', Math.round(c.expirationDate || 0), c.name, c.value].join('\t')).join('\n') + '\n'); return ['--cookies', f];
  }
  // Reddit only answers a real page, so the post is opened in a page you don't see and read from there.
  async function inPage(url) {
    const w = new BrowserWindow({ show: false, width: 1100, height: 800, webPreferences: { session: ctx.session, sandbox: true, contextIsolation: true, backgroundThrottling: false } }); w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); const t0 = Date.now(); w.loadURL(url).catch(() => {});
    const code = `(()=>{const p=document.querySelector('shreddit-post');if(!p||document.readyState==='loading')return null;const g=(n)=>p.getAttribute(n)||'',q=p.querySelector('gallery-carousel');return{type:g('post-type'),title:g('post-title'),author:g('author'),to:g('content-href'),thumb:document.querySelector('meta[property="og:image"]')?.content||'',pics:q?[...q.querySelectorAll('img')].map((i)=>i.src||i.dataset.lazySrc||''):[]}})()`;
    try { while (Date.now() - t0 < 20000) { await new Promise((k) => setTimeout(k, 500)); const d = await w.webContents.executeJavaScriptInIsolatedWorld(553, [{ code }]).catch(() => null); if (d) return d; } return null; } finally { w.destroy(); }
  }
  async function yt(j, args, line) {
    const exe = engines.where('ytdlp'), deno = engines.where('deno'), ff = ffmpeg(), me = j.mine ? await lend(j, args.at(-1)) : [];
    return engines.run(exe, ['--ignore-config', '--no-playlist', '-I', '1', '--no-warnings', '--encoding', 'utf-8', '--socket-timeout', '20', ...(deno ? ['--js-runtimes', 'deno:' + deno] : []), ...(ff ? ['--ffmpeg-location', ff] : []), ...me, ...args], { job: j, line, cwd: j.dir });
  }
  // Websites change often, and an old copy stops working. So a copy that is two weeks old is replaced, if that works.
  const keepNew = async () => { if (engines.where('ytdlp') && engines.age('ytdlp') > 14 * 864e5 && !ctx.testDir) await engines.get(ctx, 'ytdlp').catch(() => {}); };
  // A post on Reddit, read with the browser itself, as you would see it.
  async function reddit(u) {
    const m = /\/comments\/(\w+)/.exec(u.pathname) || /^\/(\w+)$/.exec(u.hostname === 'redd.it' ? u.pathname : ''), sub = /\/s\/\w+/.test(u.pathname); if (!m && !sub) throw new Error('Copy the link of the post itself: open the post, then copy its address.');
    const p = await (ctx.redditPage || inPage)(m ? `https://www.reddit.com/comments/${m[1]}/` : u.href); if (!p) throw new Error('Reddit didn’t show this post. Open Reddit in a tab, sign in if it asks, and try again.');
    const full = (x) => { const k = /-v0-(\w+)\.(jpe?g|png|gif|webp)/i.exec(x) || /(?:i|preview)\.redd\.it\/(\w+)\.(jpe?g|png|gif|webp)/i.exec(x); return k ? `https://i.redd.it/${k[1]}.${k[2]}` : ''; }, pics = [...new Set((p.type === 'image' ? [p.to] : p.pics).map(full).filter(Boolean))], out = { title: p.title, site: 'Reddit', by: p.author ? 'u/' + p.author : '', thumb: pics[0] || p.thumb, pics };
    if (/^https:\/\/v\.redd\.it\/\w+$/.test(p.to)) {
      const r = await fetch1(p.to + '/DASHPlaylist.mpd').catch(() => null), mpd = r?.ok ? await r.text() : '', video = {}; let sound = '', most = 0; for (const [, head, name] of mpd.matchAll(/<Representation\b([^>]*)>[\s\S]*?<BaseURL>([^<]+)<\/BaseURL>/g)) { const h = +/\bheight="(\d+)"/.exec(head)?.[1], rate = +/bandwidth="(\d+)"/.exec(head)?.[1] || 1, url = new URL(un(name), p.to + '/').href; if (h) video[h] = url; else if (rate > most) { most = rate; sound = url; } } const hs = Object.keys(video).map(Number).sort((a, b) => b - a);
      if (!hs.length) throw new Error('Reddit didn’t send this video. Try again in a moment.'); const long = /mediaPresentationDuration="PT(?:(\d+)H)?(?:(\d+)M)?([\d.]+)S"/.exec(mpd); return { ...out, reddit: { video, sound }, long: long ? (+long[1] || 0) * 3600 + (+long[2] || 0) * 60 + +long[3] : 0, heights: hs, video: true, sound: !!sound };
    }
    if (pics.length) return out; if (/^https?:/.test(p.to) && !/(^|\.)reddit\.com$/.test(new URL(p.to).hostname)) return { ...(await read(p.to)), title: p.title, other: p.to }; throw new Error('This post has no video or picture in it.');
  }
  // Any page: the file itself, or the pictures and videos it names.
  async function page(u) {
    const stop = AbortSignal.timeout(20000), r = await fetch1(u.href, { signal: stop }).catch(() => null); if (!r) return null; const type = (r.headers.get('content-type') || '').split(';')[0].toLowerCase(), last = decodeURIComponent(u.pathname.split('/').pop() || '').replace(/\.\w+$/, '') || u.hostname;
    if (/^(image|video|audio)\//.test(type)) { r.body?.cancel?.().catch(() => {}); const k = type.split('/')[0], ext = TYPES[type] || extOf(u.pathname) || 'bin'; return k === 'image' ? { title: last, site: u.hostname, thumb: u.href, pics: [u.href] } : { title: last, site: u.hostname, file: u.href, ext, video: k === 'video', sound: true, heights: [], size: +r.headers.get('content-length') || 0, pics: [] }; }
    if (!r.ok || !/html/.test(type)) { r.body?.cancel?.().catch(() => {}); return null; }
    const t = (await r.text()).slice(0, 4e6), at = r.url || u.href, abs = (x) => { try { const y = new URL(un(x), at); return /^https?:$/.test(y.protocol) ? y.href : ''; } catch { return ''; } }, meta = (n) => [...t.matchAll(/<meta\b[^>]*>/gi)].map((x) => x[0]).filter((x) => new RegExp(`(?:property|name)\\s*=\\s*["']?${n}["'\\s>]`, 'i').test(x)).map((x) => /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(x)).map((x) => x && (x[1] ?? x[2])).filter(Boolean);
    const imgs = [...t.matchAll(/<img\b[^>]*>/gi)].map((x) => { const set = /srcset\s*=\s*["']([^"']+)/i.exec(x[0])?.[1].split(/,\s+/).map((y) => y.trim().split(/\s+/)).sort((a, b) => parseFloat(b[1] || 0) - parseFloat(a[1] || 0))[0]?.[0], w = +/\bwidth\s*=\s*["']?(\d+)/i.exec(x[0])?.[1]; return w && w < 120 ? '' : set || /\bsrc\s*=\s*["']([^"']+)/i.exec(x[0])?.[1] || ''; }).filter((x) => x && !/^data:|\.svg(\?|$)|sprite|pixel|avatar|icon/i.test(x));
    const pics = [...new Set([...meta('og:image(?::secure_url|:url)?'), ...meta('twitter:image(?::src)?'), ...imgs].map(abs).filter(Boolean))].slice(0, 48), vid = [...meta('og:video(?::secure_url|:url)?'), ...[...t.matchAll(/<(?:video|source)\b[^>]*\bsrc\s*=\s*["']([^"']+)/gi)].map((x) => x[1])].map(abs).find((x) => /\.(mp4|webm|mov)(\?|$)/i.test(x));
    return { title: un(meta('og:title')[0] || /<title[^>]*>([^<]*)/i.exec(t)?.[1] || u.hostname).trim(), site: u.hostname, thumb: pics[0] || '', pics, ...(vid ? { file: vid, ext: extOf(new URL(vid).pathname), video: true, sound: true, heights: [] } : {}) };
  }
  async function read(url, j = { dir: os.tmpdir() }) {
    const u = web(url), host = u.hostname.replace(/^www\./, '');
    if (/(^|\.)reddit\.com$|^redd\.it$/.test(host)) return reddit(u); if (/^(i|preview)\.redd\.it$/.test(host) || /\.(jpe?g|png|gif|webp|avif|mp4|webm|mp3|m4a|wav|ogg|flac)$/i.test(u.pathname)) { const d = await page(u); if (d && (d.file || d.pics.length)) return d; }
    let bad = null; if (engines.where('ytdlp')) { await keepNew(); try {
      const d = JSON.parse(await yt(j, ['-J', '--', u.href])), x = d._type === 'playlist' ? d.entries?.[0] : d; if (!x) throw new Error('no video'); const f = x.formats || [], hs = [...new Set(f.filter((k) => k.vcodec !== 'none' && k.height).map((k) => k.height))].sort((a, b) => b - a), video = f.some((k) => k.vcodec !== 'none' && (k.height || k.vcodec || /mp4|webm/.test(k.ext))) && !/^(mp3|m4a|opus|ogg|wav|flac)$/.test(x.ext || '');
      const plain = /^(Generic|HTML5MediaEmbed)$/.test(x.extractor_key || 'Generic'), more = plain || !video ? await page(u).catch(() => null) : null, by = x.uploader || x.channel || '';
      return { title: (plain && more?.title) || x.title, site: plain ? host : x.extractor_key, by: by.includes('@') ? '' : by, thumb: x.thumbnail || '', long: x.duration || 0, live: !!x.is_live, heights: hs, video, sound: f.some((k) => k.acodec && k.acodec !== 'none') || !f.some((k) => k.acodec === 'none'), pics: [...new Set([x.thumbnail, ...(more?.pics || [])].filter(Boolean))], yt: true };
    } catch (e) { if (j.stopped) throw e; if (/^You aren’t signed in/.test(e.message)) throw e; bad = why(e, host); } }
    const d = await page(u); if (d && (d.file || d.pics.length)) return { ...d, ...(bad ? { bad } : { more: !engines.where('ytdlp') }) };
    if (bad) throw new Error(bad); if (!engines.where('ytdlp')) return { title: host, site: host, pics: [], more: true }; throw new Error('No video or picture was found behind this link.');
  }
  // ---- fetching it ----
  async function pull(j, u, to, part = [0, 1]) {
    const r = await fetch1(u, { signal: j.stop.signal }).catch(() => null); if (!r?.ok || !r.body) throw new Error(j.stopped ? 'Stopped.' : 'The website didn’t send the file.'); const all = +r.headers.get('content-length') || 0, out = await fs.promises.open(to, 'w'); let got = 0, last = 0;
    try { for await (const b of r.body) { await out.write(b); got += b.length; if (Date.now() - last > 200) { last = Date.now(); say(j, { part: all ? part[0] + (got / all) * part[1] : null, got }); } } } catch (e) { throw j.stopped ? new Error('Stopped.') : e; } finally { await out.close(); } return { to, type: (r.headers.get('content-type') || '').split(';')[0] };
  }
  const biggest = (d) => fs.readdirSync(d).map((f) => path.join(d, f)).filter((f) => !/\.(part|ytdl|json|temp)$/i.test(f) && fs.statSync(f).isFile()).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
  // what: both, video or sound. Gives a file in the job's own folder.
  async function take(j, url, d, { what = 'both', height = 0, type } = {}) {
    const ff = (args, long) => { const t = long ? (s) => say(j, { part: Math.min(1, s / long), what: 'Converting' }) : () => {}; j.kill = () => t.proc?.kill(); return ctx.files.run(args, t).catch((e) => { throw j.stopped ? new Error('Stopped.') : e; }); }; let src;
    if (d.reddit) { must('ffmpeg'); const h = (height && d.heights.find((x) => x <= height)) || (height ? d.heights.at(-1) : d.heights[0]), v = d.reddit.video[h], a = d.reddit.sound && what !== 'video' ? path.join(j.dir, 'a.mp4') : null, p = what !== 'sound' ? path.join(j.dir, 'v.mp4') : null; if (what === 'sound' && !a) throw new Error('This video has no sound.'); if (p) await pull(j, v, p, [0, a ? 0.85 : 1]); if (a) await pull(j, d.reddit.sound, a, p ? [0.85, 0.15] : [0, 1]); if (!p) src = a; else { src = path.join(j.dir, 'out.mp4'); await ff(['-i', p, ...(a ? ['-i', a, '-map', '0:v', '-map', '1:a'] : []), '-c', 'copy', '-movflags', '+faststart', src]); } }
    else if (d.file && !d.yt) { src = path.join(j.dir, 'file.' + (d.ext || 'mp4')); await pull(j, d.file, src); if (what === 'video' && d.video) { must('ffmpeg'); const q = path.join(j.dir, 'quiet.' + (d.ext || 'mp4')); await ff(['-i', src, '-an', '-c', 'copy', q]); src = q; } }
    else {
      must('ytdlp'); const merge = ffmpeg(), cap = height ? `[height<=${+height}]` : ''; let phase = 0;
      await yt(j, ['--newline', '--progress', '--progress-template', 'download:b553 %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s', '-f', what === 'sound' ? 'ba/b[height<=480]/b' : what === 'video' ? `bv*${cap}/bv*/b` : merge ? `bv*${cap}+ba/b${cap}/bv*+ba/b` : `b${cap}/b`, ...(what === 'sound' ? [] : ['-S', 'res,vcodec:h264,ext:mp4:m4a', ...(merge ? ['--merge-output-format', 'mp4/mkv'] : [])]), '-o', 'file.%(ext)s', '--', url], (l) => { if (/^\[download\] Destination/.test(l)) phase++; const m = /^b553 (\S+) (\S+) (\S+) (\S+)/.exec(l); if (m) { const all = +m[2] || +m[3] || 0; say(j, { part: all ? Math.min(1, +m[1] / all) : null, got: +m[1] || 0, speed: +m[4] || 0, what: phase > 1 ? 'Sound' : '' }); } else if (/^\[(Merger|ExtractAudio|Fixup)/.test(l)) say(j, { part: 1, what: 'Putting it together' }); }).catch((e) => { throw j.stopped ? new Error('Stopped.') : new Error(why(e, new URL(web(url)).hostname.replace(/^www\./, ''))); });
      src = biggest(j.dir); if (!src) throw new Error('Nothing was downloaded.'); if (what === 'video' && merge) { const q = path.join(j.dir, 'quiet' + path.extname(src)); await ff(['-i', src, '-an', '-c', 'copy', q]); src = q; }
    }
    if (type && type !== extOf(src)) { must('ffmpeg'); const q = path.join(j.dir, 'done.' + type); const t = d.long ? (s) => say(j, { part: Math.min(1, s / d.long), what: 'Converting' }) : () => {}; j.kill = () => t.proc?.kill(); await ctx.files.convert(src, q, { quality: 85, media: true, keep: true }, t).catch((e) => { throw new Error(j.stopped ? 'Stopped.' : /does not contain any stream/i.test(e.message) ? 'This has no sound.' : e.message); }); src = q; } return src;
  }
  const keep = async (w, src, name) => { const to = await ctx.place(w, name); if (!to) return null; await fs.promises.copyFile(src, to); ctx.note(to); return { id: ctx.files.add(to), name: path.basename(to), size: fs.statSync(to).size }; };

  // ---- speech to text ----
  async function speech(j, src, { model = 'base', lang = 'auto', english } = {}) {
    must('ffmpeg', 'whisper', model); const wav = path.join(j.dir, 'speech.wav'); let long = 0; say(j, { what: 'Getting the sound ready', part: null }); const t = (s) => { long = Math.max(long, s); }; j.kill = () => t.proc?.kill();
    await ctx.files.run(['-i', src, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], t).catch((e) => { throw new Error(j.stopped ? 'Stopped.' : /does not contain any stream|matches no streams/i.test(e.message) ? 'There is no sound in this file.' : e.message); }); long = (fs.statSync(wav).size - 44) / 32000; if (long < 0.3) throw new Error('There is no sound in this file.');
    const lines = []; let found = ''; say(j, { what: 'Listening', part: 0, long }); const sec = (x) => x.split(':').reduce((a, b) => a * 60 + +b, 0);
    await engines.run(engines.where('whisper'), ['-m', engines.where(model), '-f', wav, '-l', /^[a-z]{2,3}$/.test(lang) ? lang : 'auto', ...(english ? ['-tr'] : []), ...(model === 'base' ? [] : ['-bs', '2', '-bo', '2']), '-sns', '-pp', '-t', String(Math.max(1, Math.min(8, os.cpus().length - 1)))], { job: j, quiet: true, cwd: path.dirname(engines.where('whisper')), line: (l, err) => {
      const m = !err && /^\[([\d:.]+) --> ([\d:.]+)\]\s*(.*)$/.exec(l); if (m) { const x = { from: sec(m[1]), to: Math.min(long, sec(m[2])), text: m[3].trim() }, p = lines.at(-1); if (!x.text || /^[[(][^\])]*[\])]$/.test(x.text) && /blank|silence/i.test(x.text)) return; if (p && lines.at(-2)?.text === x.text && p.text === x.text) return; lines.push(x); say(j, { line: x, part: Math.min(1, x.to / long), what: 'Listening' }); return; }
      const g = err && /auto-detected language: (\w+)/.exec(l); if (g) { found = g[1]; say(j, { lang: found }); } const q = err && /progress =\s*(\d+)%/.exec(l); if (q) say(j, { part: Math.max(+q[1] / 100, (lines.at(-1)?.to || 0) / long), what: 'Listening' });
    } }).catch((e) => { throw j.stopped ? new Error('Stopped.') : (ctx.logError(new Error('Transcriber: ' + String(e.all || e.message).slice(-600))), new Error('The transcriber stopped with an error. Try another model, or download it again.')); });
    return { lines, lang: found || lang, long };
  }
  const job = async (id, fn) => { const j = begin(id); try { return await fn(j); } finally { end(j); } };
  const linkInfo = new Map(), known = async (url, j) => { if (!linkInfo.has(url)) linkInfo.set(url, { ...(await read(url, j)), mine: j.mine }); const d = linkInfo.get(url); j.mine = d.mine; return d; };
  Object.assign(CMD, {
    engines: () => engines.info(have()), engineGet: async (_w, id) => { await engines.get(ctx, id, (o) => broadcast('engine', o, 'tool')); return engines.info(have()); }, engineStop: (_w, id) => engines.stop(id), engineKept: () => engines.kept(), engineDrop: async (_w, id) => { if (jobs.size) throw new Error('Something is still running. Stop it first, then try again.'); await engines.drop(id); return engines.info(have()); },
    linkLook: (_w, url, id, mine) => job(id, async (j) => { j.mine = mine === true; linkInfo.delete(url); if (linkInfo.size > 30) linkInfo.clear(); const { reddit: _r, file: _f, other: _o, ...d } = await known(url, j); return d; }),
    linkGet: (w, url, o = {}, id) => job(id, async (j) => { const d = await known(url, j), src = await take(j, d.other || web(url).href, d, { what: ['both', 'video', 'sound'].includes(o.what) ? o.what : 'both', height: +o.height || 0, type: /^(mp4|webm|mkv|mp3|m4a|wav|flac|ogg|opus)$/.test(o.type) ? o.type : '' }); return keep(w, src, safe(d.title) + path.extname(src)); }),
    linkPics: (w, url, l, id) => job(id, async (j) => { const d = await known(url, j), out = []; for (const [i, u] of (Array.isArray(l) ? l : []).filter((x) => d.pics.includes(x)).entries()) { const r = await pull(j, u, path.join(j.dir, 'p' + i)), ext = TYPES[r.type] || extOf(new URL(u).pathname) || 'jpg'; const k = await keep(w, r.to, `${safe(d.title)}${d.pics.length > 1 ? ' ' + (d.pics.indexOf(u) + 1) : ''}.${ext}`); if (!k) break; out.push(k); } return out; }),
    speech: (w, from, o = {}, id) => job(id, async (j) => { let src, title; if (from.url) { j.mine = from.mine === true; if (j.mine) linkInfo.delete(from.url); const d = await known(from.url, j); title = d.title; if (!d.yt && !d.file && !d.reddit) throw new Error(d.bad || (d.more ? 'First download yt-dlp.' : 'No video or sound was found behind this link.')); say(j, { what: 'Getting the sound', part: 0 }); src = await take(j, d.other || web(from.url).href, d, { what: d.file ? 'both' : 'sound' }); } else { src = ctx.files.path(from.id); title = path.basename(src, path.extname(src)); if (!['video', 'audio'].includes(kindOf(src))) throw new Error('That isn’t a video or a sound file.'); } return { title, ...(await speech(j, src, o)) }; }),
    mediaStop: (_w, id) => { const j = jobs.get(String(id)); if (j) { j.stopped = true; j.stop.abort(); j.kill?.(); } },
  });
  ctx.mediaJobs = jobs;
};
Object.assign(module.exports, { why, safe });
