'use strict';
// Night mode: a dimming layer drawn over each page. Pure CSS, so there is no lag and no extra window.
function nightNow(n, date = new Date()) {
  if (!n.auto) return n.on;
  const t = date.getHours() * 60 + date.getMinutes();
  const m = (s) => { const [h, x] = String(s).split(':'); return +h * 60 + +x; };
  const a = m(n.from), b = m(n.to);
  return n.on || (a <= b ? t >= a && t < b : t >= a || t < b);
}
function nightColor(n) {
  const k = 1 - Math.min(85, Math.max(0, n.level)) / 100, w = Math.min(100, Math.max(0, n.warm)) / 100;
  return [255 * k, 255 * k * (1 - 0.28 * w), 255 * k * (1 - 0.62 * w)].map(Math.round);
}
function nightCSS(n) {
  if (!nightNow(n)) return '';
  // Blending costs GPU time on video, so it is only used when warmth is on.
  const paint = n.warm > 0
    ? `background:rgb(${nightColor(n)})!important;mix-blend-mode:multiply!important;opacity:1!important`
    : `background:#000!important;mix-blend-mode:normal!important;opacity:${Math.min(85, n.level) / 100}!important`;
  const k = 1 - Math.min(85, n.level) / 100;
  return `html::after{content:""!important;display:block!important;position:fixed!important;inset:0!important;width:auto!important;height:auto!important;margin:0!important;transform:none!important;visibility:visible!important;pointer-events:none!important;z-index:2147483647!important;${paint}}
  :fullscreen:not(html){filter:brightness(${k})!important}`;
}
module.exports = { nightNow, nightColor, nightCSS };
