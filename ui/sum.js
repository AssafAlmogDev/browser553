// ---- calculator: understands "20% of 90", "(3+4)^2", "sqrt(2)" ----
function calc(src) {
  let s = src.toLowerCase().replace(/,(?=\d{3}(\D|$))/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/%\s*of\b/g, '%*'), i = 0; const F = { sqrt: Math.sqrt, sin: (x) => Math.sin(x * R), cos: (x) => Math.cos(x * R), tan: (x) => Math.tan(x * R), asin: (x) => Math.asin(x) / R, acos: (x) => Math.acos(x) / R, atan: (x) => Math.atan(x) / R, log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp }, R = calc.rad ? 1 : Math.PI / 180;
  const ws = () => { while (/\s/.test(s[i] || '')) i++; }, eat = (c) => { ws(); if (s[i] === c) { i++; return true; } return false; }, bad = () => { throw new Error('bad'); };
  const sum = () => { let v = mul(); for (;;) { if (eat('+')) { const [r, p] = part(); v = p ? v + v * r : v + r; } else if (eat('-')) { const [r, p] = part(); v = p ? v - v * r : v - r; } else return v; } }; let pct = false;
  const part = () => { pct = false; const a = i, v = mul(); return [v, pct && /^\s*[\d.]+\s*%\s*$/.test(s.slice(a, i))]; };
  const mul = () => { let v = pow(); for (;;) { ws(); if (eat('*')) v *= pow(); else if (eat('/')) v /= pow(); else if (/^mod\b/.test(s.slice(i))) { i += 3; v %= pow(); } else if (/[(a-z]/.test(s[i] || '')) v *= pow(); else return v; } };
  const pow = () => { if (eat('-')) return -pow(); if (eat('+')) return pow(); const v = post(); return eat('^') ? v ** pow() : v; };
  const post = () => { let v = atom(); for (;;) { if (eat('%')) { v /= 100; pct = true; } else if (eat('!')) { if (v < 0 || v > 170 || v % 1) bad(); let f = 1; for (let k = 2; k <= v; k++) f *= k; v = f; } else return v; } };
  const atom = () => { ws(); const n = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i)); if (n) { i += n[0].length; return +n[0]; } if (calc.x != null && s[i] === 'x') { i++; return calc.x; } if (eat('(')) { const v = sum(); if (!eat(')')) { ws(); if (i < s.length) bad(); } return v; } const w = /^[a-z]+/.exec(s.slice(i)); if (!w) bad(); i += w[0].length; if (w[0] === 'pi') return Math.PI; if (w[0] === 'e') return Math.E; if (w[0] === 'ans') return calc.ans || 0; if (!Object.hasOwn(F, w[0])) bad(); return F[w[0]](post()); };
  const v = sum(); ws(); if (i < s.length || !isFinite(v)) bad(); return +v.toPrecision(14);
}
if (typeof module === 'object' && module.exports) module.exports = calc;
