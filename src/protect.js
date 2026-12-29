'use strict';
// Netflix, Spotify and similar use protected video or sound that needs a licence Browser553 doesn't have.
// They open in a clean window of a browser on this PC that does have it.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const env = (k) => process.env[k] || '';
const WHERE = {
  edge: ['Edge', [[env('ProgramFiles(x86)'), 'Microsoft/Edge/Application/msedge.exe'], [env('ProgramFiles'), 'Microsoft/Edge/Application/msedge.exe']]],
  chrome: ['Chrome', [[env('ProgramFiles'), 'Google/Chrome/Application/chrome.exe'], [env('ProgramFiles(x86)'), 'Google/Chrome/Application/chrome.exe'], [env('LOCALAPPDATA'), 'Google/Chrome/Application/chrome.exe']]],
  brave: ['Brave', [[env('ProgramFiles'), 'BraveSoftware/Brave-Browser/Application/brave.exe'], [env('LOCALAPPDATA'), 'BraveSoftware/Brave-Browser/Application/brave.exe']]],
};
const find = (id) => { for (const [base, rel] of WHERE[id][1]) if (base && fs.existsSync(path.join(base, rel))) return path.join(base, rel); return null; };
const list = () => Object.keys(WHERE).filter(find).map((id) => ({ id, name: WHERE[id][0] }));
const SITES = ['netflix.com', 'open.spotify.com', 'disneyplus.com', 'max.com', 'hbomax.com', 'hulu.com', 'primevideo.com', 'tv.apple.com', 'music.apple.com', 'peacocktv.com', 'paramountplus.com', 'crunchyroll.com', 'listen.tidal.com', 'tidal.com', 'deezer.com', 'music.amazon.com', 'dazn.com', 'now.tv', 'mubi.com', 'viaplay.com', 'discoveryplus.com', 'starz.com', 'mgmplus.com', 'fubo.tv', 'sling.com', 'tv.youtube.com', 'espn.com', 'britbox.com', 'channel4.com', 'itv.com', 'skygo.sky.com', 'wowtv.de', 'rtlplus.de', 'joyn.de', 'canalplus.com', 'movistarplus.es', 'stan.com.au', 'binge.com.au', 'kayosports.com.au', 'crave.ca', 'hotstar.com', 'jiocinema.com', 'zee5.com', 'sonyliv.com', 'shahid.net', 'osnplus.com', 'globoplay.globo.com', 'hidive.com', 'play.qobuz.com', 'app.napster.com', 'hbogo.com', 'yes.co.il', 'sting-tv.co.il'];
const isProtected = (url, s) => { let h; try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return false; h = u.hostname; } catch { return false; } const has = (l) => l.some((d) => h === d || h.endsWith('.' + d)); return s.protectedIn !== 'off' && !has(s.protectedNever) && has([...SITES, ...s.protectedMore]) && !/^(help|jobs|about|support|developer|newsroom|media|research|investor|careers)\./.test(h); };
// The choice in settings, or the first browser found. Edge is on every Windows PC and plays the best quality.
const chosen = (s) => { const l = list(); return l.find((b) => b.id === s.protectedIn) || l[0] || null; };
function open(url, s, id) {
  const b = (id && list().find((x) => x.id === id)) || chosen(s); if (!b || !/^https:\/\//.test(url)) return null;
  spawn(find(b.id), s.protectedApp ? ['--app=' + url] : [url], { detached: true, stdio: 'ignore' }).unref();
  return b;
}
module.exports = { find, list, isProtected, chosen, open, SITES };
