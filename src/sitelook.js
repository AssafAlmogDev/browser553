'use strict';
// Websites in your browser's own style: the colours and pattern a page gets. The work itself happens in preload-shield.js.
const fs = require('fs'), path = require('path'), Themes = require('../ui/themes');
// The patterns are the ones of the new tab page, so there is only one place where they are drawn.
let drawn; const patterns = () => { if (!drawn) { drawn = {}; const css = fs.readFileSync(path.join(__dirname, '../ui/newtab.css'), 'utf8'); for (const m of css.matchAll(/\[data-pattern=(\w+)\] body\{background:([^}]+)\}/g)) drawn[m[1]] = m[2]; } return drawn; };
const css = (s) => {
  const t = Themes.find(s), v = Themes.vars(t), dark = Themes.isDark(t), rename = (x) => x.replace(/var\(--(\w+)\)/g, 'var(--b5-$1)');
  const pattern = s.siteLook === 'pattern' && (patterns()[s.pattern === 'horizon' ? 'grid' : s.pattern] || ''), [bg, size] = (pattern || 'var(--card)').split(';background-size:'), tiled = !/vmax|vmin|conic-gradient\(from 0deg at 50%|100deg/.test(bg);
  const mix = (n) => `color-mix(in srgb,var(--b5-text) ${n}%,var(--b5-card))`;
  return `@media screen{:root{--b5-card:${t.card};--b5-text:${t.text};--b5-bg:${t.bg};--b5-bg2:${t.bg2};--b5-accent:${t.accent};--b5-on:${v['--on-accent']};--b5-soft:${mix(5)};--b5-dot:color-mix(in srgb,${t.accent} 11%,transparent);--b5-line:${mix(16)};--b5-dim:${mix(76)}}
html:not([b5p]){background:${rename(bg)}!important;${size ? `background-size:${size}!important;` : ''}${tiled ? '' : 'background-attachment:fixed!important;'}color-scheme:${dark ? 'dark' : 'light'}!important}
[b5g=t]{background:transparent!important}[b5g=b]{background:var(--b5-card)!important}[b5g="1"]{background:${mix(5)}!important}[b5g="2"]{background:${mix(9)}!important}[b5g="3"]{background:${mix(14)}!important}[b5g="4"]{background:${mix(20)}!important}[b5g=a]{background:var(--b5-accent)!important}
[b5c=x]{color:var(--b5-text)!important}[b5c=d]{color:var(--b5-dim)!important}[b5c=f]{color:${mix(64)}!important}[b5c=o]{color:var(--b5-on)!important}[b5l]{border-color:var(--b5-line)!important}
[b5e]>[contenteditable]:not([contenteditable=false]){color:var(--b5-text)!important;caret-color:var(--b5-text)!important}[b5e="2"]>[contenteditable]:not([contenteditable=false]){background-color:var(--b5-card)!important}
[b5q~=b0]::before,[b5q~=a0]::after{background:none!important}[b5q~=b1]::before,[b5q~=a1]::after{background:var(--b5-card)!important}
[b5f=x]{fill:var(--b5-text)!important}[b5f=o]{fill:var(--b5-on)!important}[b5f=s]{fill:var(--b5-card)!important}[b5s=x]{stroke:var(--b5-text)!important}[b5s=o]{stroke:var(--b5-on)!important}[b5s=s]{stroke:var(--b5-card)!important}
[b5g],[b5c]{transition-property:opacity,transform,translate,scale,rotate,width,height,max-height,top,left,right,bottom,visibility!important}[b5x]{transition:none!important}:is(a,button,[role=button])[b5g]:hover{filter:brightness(${dark ? 1.18 : 0.95})}::selection{background:var(--b5-accent);color:var(--b5-on)}}`;
};
let key, made; const siteLook = (s) => { if (s.siteLook === 'off') return null; const t = Themes.find(s), k = JSON.stringify([t, s.siteLook, s.pattern]); if (k !== key) { key = k; made = { css: css(s), card: t.card, text: t.text, accent: t.accent, on: Themes.vars(t)['--on-accent'], id: k }; } return made; };
module.exports = { siteLook };
