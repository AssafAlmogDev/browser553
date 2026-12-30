'use strict';
// YouTube changes its ads every few days. The ready-made lists follow weeks later, so these rules come straight from where they are written.
const SOURCES = ['quick-fixes.txt', 'filters.txt'].map((f) => 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/' + f);
const RULE = /^(?!!)[^#\s]*youtube[^#\s]*##\+js\((.*)\)\s*$/;
// The parts of a rule are divided by commas, unless one is written as \, or stands between quotes.
function parts(s) {
  const out = []; let i = 0;
  while (i <= s.length) {
    while (s[i] === ' ') i++; const q = s[i]; if (q === "'" || q === '"' || q === '`') { const m = new RegExp(`${q}\\s*(,|$)`).exec(s.slice(i + 1)); if (m) { out.push(s.slice(i + 1, i + 1 + m.index)); i += 1 + m.index + m[0].length; if (!m[1]) break; continue; } }
    let a = ''; while (i < s.length && s[i] !== ',') { if (s[i] === '\\' && s[i + 1] === ',') { a += ','; i += 2; } else a += s[i++]; } out.push(a.trim()); if (i >= s.length) break; i++;
  }
  return out;
}
// Leaves out what is meant for other browsers.
function forUs(text) {
  const on = [], out = [], is = (x) => { x = x.trim(); return x[0] === '!' ? !is(x.slice(1)) : x === 'env_chromium' || x === 'ext_ublock'; };
  for (const l of text.split(/\r?\n/)) { const m = /^!#(if|else|endif)\b(.*)/.exec(l); if (!m) { if (on.every(Boolean)) out.push(l); } else if (m[1] === 'if') on.push(m[2].split('||').some((o) => o.split('&&').every(is))); else if (m[1] === 'else') on.push(!on.pop()); else on.pop(); }
  return out;
}
const rules = (text) => forUs(text).flatMap((l) => { const m = RULE.exec(l); return m ? [l.slice(0, l.indexOf('##+js(')) + '##+js(' + parts(m[1]).map((a, n) => (n ? encodeURIComponent(a) : a)).join(', ') + ')'] : []; });
const without = (text) => text.split('\n').filter((l) => !RULE.test(l)).join('\n');
module.exports = { SOURCES, rules, without, parts };
