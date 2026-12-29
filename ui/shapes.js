// Turns a rough hand-drawn stroke into a clean shape, or returns null when it isn't clearly one. paint553 has the same rules in Recognizer.cs.
// Gives { k: 'line', a, b }, { k: 'oval', c, r1, r2, t, circle } or { k: 'poly', p, name }.
const Shapes = (() => {
  const { hypot, abs, max, min, sqrt, atan2, cos, sin, PI, round } = Math, N = 72, dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
  const length = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]); return s; };
  function even(p, n) { // n points, evenly spread along the stroke
    const step = length(p) / (n - 1), r = [p[0]]; let acc = 0; if (!(step > 0)) return r;
    for (let i = 1; i < p.length; i++) { let a = p[i - 1], d = dist(a, p[i]); while (d > 0 && acc + d >= step && r.length < n - 1) { const t = (step - acc) / d; a = [a[0] + (p[i][0] - a[0]) * t, a[1] + (p[i][1] - a[1]) * t]; r.push(a); d = dist(a, p[i]); acc = 0; } acc += d; }
    r.push(p.at(-1)); return r;
  }
  const box = (p) => { const x = p.map((q) => q[0]), y = p.map((q) => q[1]); return hypot(max(...x) - min(...x), max(...y) - min(...y)); };
  const segDist = (q, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? max(0, min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / l)) : 0; return hypot(q[0] - a[0] - t * x, q[1] - a[1] - t * y); };
  // Joins the ends. A line drawn past the corner is cut where it crosses.
  function close(p, diag) {
    const n = p.length, k = Math.floor(n / 5), step = length(p) / n; let best = Infinity, a = 0, b = n - 1;
    for (let i = 0; i < k; i++) for (let j = n - k; j < n; j++) { const s = dist(p[i], p[j]) + 0.35 * step * (i + n - 1 - j); if (s < best) { best = s; a = i; b = j; } }
    return { p: p.slice(a, b + 1), gap: dist(p[a], p[b]) / diag };
  }
  // The best polygon with k sides: every way of cutting the loop into k straight runs is weighed.
  function sums(p) { const s = [[0, 0, 0, 0, 0]]; for (let i = 0; i < p.length * 2; i++) { const [x, y] = p[i % p.length], q = s[i]; s.push([q[0] + x, q[1] + y, q[2] + x * x, q[3] + y * y, q[4] + x * y]); } return s; }
  function run(s, i, j) { const n = j - i, d = [0, 1, 2, 3, 4].map((k) => s[j][k] - s[i][k]), mx = d[0] / n, my = d[1] / n, xx = d[2] - n * mx * mx, yy = d[3] - n * my * my, xy = d[4] - n * mx * my, m = (xx + yy) / 2, o = sqrt((xx - yy) ** 2 / 4 + xy * xy); return { e: max(0, m - o), at: [mx, my], t: 0.5 * atan2(2 * xy, xx - yy) }; }
  function polygon(p, s, cost, k, diag) {
    const n = p.length, least = 5; let best = Infinity, cut = null;
    for (let f = 0; f < n / k + 1; f++) {
      let prev = new Float64Array(n + 1).fill(Infinity); const from = []; prev[0] = 0;
      for (let q = 1; q <= k; q++) { const now = new Float64Array(n + 1).fill(Infinity), w = new Int16Array(n + 1); for (let j = q * least; j <= n; j++) for (let i = (q - 1) * least; i <= j - least; i++) { const v = prev[i] + cost[(f + i) % n][j - i]; if (v < now[j]) { now[j] = v; w[j] = i; } } from.push(w); prev = now; }
      if (prev[n] < best) { best = prev[n]; cut = []; let j = n; for (let q = k - 1; q >= 0; q--) { j = from[q][j]; cut.unshift((f + j) % n); } }
    }
    if (!cut) return null; const sides = cut.map((a, i) => { const b = cut[(i + 1) % k], c = (b - a + n) % n || n, trim = Math.floor(c / 7); return run(s, a + trim, a + c - trim); }), c = [];
    for (let i = 0; i < k; i++) { // corners are where the straight runs meet, also when the pen stopped short
      const u = sides[(i + k - 1) % k], v = sides[i], d = sin(v.t - u.t); if (abs(d) < 0.3) return null; const t = ((v.at[0] - u.at[0]) * sin(v.t) - (v.at[1] - u.at[1]) * cos(v.t)) / d, x = [u.at[0] + t * cos(u.t), u.at[1] + t * sin(u.t)]; if (min(dist(x, p[cut[i]]), dist(x, p[(cut[i] + n - 1) % n])) > 0.24 * diag) return null; c.push(x);
    }
    let turn = 0; for (let i = 0; i < k; i++) { const a = c[i], b = c[(i + 1) % k], d = c[(i + 2) % k], z = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]); if (dist(a, b) < 0.13 * diag) return null; if (turn && z * turn < 0) return null; turn = z; }
    return { c, e: p.reduce((v, q) => v + min(...c.map((a, i) => segDist(q, a, c[(i + 1) % k]))), 0) / n / diag };
  }
  function ellipse(p, diag) {
    const n = p.length, m = [p.reduce((v, q) => v + q[0], 0) / n, p.reduce((v, q) => v + q[1], 0) / n]; let A = 0, cx = 0, cy = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < n; i++) { const a = [p[i][0] - m[0], p[i][1] - m[1]], q = p[(i + 1) % n], d = [q[0] - m[0], q[1] - m[1]], k = a[0] * d[1] - d[0] * a[1]; A += k / 2; cx += ((a[0] + d[0]) * k) / 6; cy += ((a[1] + d[1]) * k) / 6; xx += ((a[0] * a[0] + a[0] * d[0] + d[0] * d[0]) * k) / 12; yy += ((a[1] * a[1] + a[1] * d[1] + d[1] * d[1]) * k) / 12; xy += ((a[0] * d[1] + 2 * a[0] * a[1] + 2 * d[0] * d[1] + d[0] * a[1]) * k) / 24; }
    if (abs(A) < 0.02 * diag * diag) return null; cx /= A; cy /= A; xx = xx / A - cx * cx; yy = yy / A - cy * cy; xy = xy / A - cx * cy; const c = [m[0] + cx, m[1] + cy], h = (xx + yy) / 2, o = sqrt((xx - yy) ** 2 / 4 + xy * xy), r1 = 2 * sqrt(max(1e-9, h + o)), r2 = 2 * sqrt(max(1e-9, h - o)), t = 0.5 * atan2(2 * xy, xx - yy);
    const e = p.reduce((v, q) => { const x = q[0] - c[0], y = q[1] - c[1], k = hypot((x * cos(t) + y * sin(t)) / r1, (y * cos(t) - x * sin(t)) / r2); return v + abs(1 - 1 / max(k, 0.05)) * hypot(x, y); }, 0) / n / diag; return { c, r1, r2, t, e };
  }
  const near = (a, by, tol) => { const n = round(a / by) * by; return abs(a - n) < tol ? n : null; }, D = PI / 180, mean = (c) => [c.reduce((v, q) => v + q[0], 0) / c.length, c.reduce((v, q) => v + q[1], 0) / c.length], back = (c, m) => { const n = mean(c); return c.map((q) => [q[0] + m[0] - n[0], q[1] + m[1] - n[1]]); };
  const angle = (c, i) => { const n = c.length, a = c[(i + n - 1) % n], b = c[(i + 1) % n], q = c[i], t = atan2(b[1] - q[1], b[0] - q[0]) - atan2(a[1] - q[1], a[0] - q[0]); return abs(atan2(sin(t), cos(t))) / D; };
  function rect(c) {
    if (c.some((_q, i) => abs(angle(c, i) - 90) > 16)) return null; const a = [c[1][0] - c[0][0] + c[2][0] - c[3][0], c[1][1] - c[0][1] + c[2][1] - c[3][1]], d = [c[3][0] - c[0][0] + c[2][0] - c[1][0], c[3][1] - c[0][1] + c[2][1] - c[1][1]]; let w = hypot(...a) / 2, h = hypot(...d) / 2, t = atan2(a[1], a[0]); t = near(t, PI / 2, 11 * D) ?? t; const square = min(w, h) / max(w, h) > 0.9; if (square) w = h = (w + h) / 2;
    const u = [cos(t) * w / 2, sin(t) * w / 2], s = -sin(t) * d[0] + cos(t) * d[1] < 0 ? -1 : 1, v = [(-sin(t) * h / 2) * s, (cos(t) * h / 2) * s], m = mean(c); return { k: 'poly', name: square ? 'square' : 'rectangle', p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [m[0] + x * u[0] + y * v[0], m[1] + x * u[1] + y * v[1]]) };
  }
  function triangle(c) {
    const i = [0, 1, 2].sort((a, b) => abs(angle(c, a) - 90) - abs(angle(c, b) - 90))[0], m = mean(c);
    if (abs(angle(c, i) - 90) <= 8) { // meant as a right angle
      const q = c[i], a = c[(i + 1) % 3], b = c[(i + 2) % 3], la = dist(a, q), lb = dist(b, q), ta = atan2(a[1] - q[1], a[0] - q[0]), tb = atan2(b[1] - q[1], b[0] - q[0]), side = sin(tb - ta) > 0 ? 1 : -1, x = tb - side * PI / 2; let t = atan2(sin(ta) + sin(x), cos(ta) + cos(x)); t = near(t, PI / 2, 9 * D) ?? t;
      return { k: 'poly', name: 'right triangle', p: back([q, [q[0] + la * cos(t), q[1] + la * sin(t)], [q[0] + lb * cos(t + side * PI / 2), q[1] + lb * sin(t + side * PI / 2)]], m) };
    }
    c = c.map((q) => [...q]); for (let j = 0; j < 3; j++) { const a = c[j], b = c[(j + 1) % 3], x = abs(b[0] - a[0]), y = abs(b[1] - a[1]); if (y < 0.1 * x) a[1] = b[1] = (a[1] + b[1]) / 2; else if (x < 0.1 * y) a[0] = b[0] = (a[0] + b[0]) / 2; } return { k: 'poly', name: 'triangle', p: c };
  }
  function closed(p, gap) {
    const diag = box(p), len = length(p), l = even(p, N), s = sums(l), n = l.length; if (n < N) return null; const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); if (min(max(...xs) - min(...xs), max(...ys) - min(...ys)) < 0.06 * diag) return null;
    const cost = l.map((_q, i) => { const r = new Float64Array(n + 1); for (let c = 2; c <= n; c++) r[c] = run(s, i, i + c).e; return r; }), E = ellipse(l, diag); if (!E) return null; const P = {}; for (const k of [3, 4, 5, 6]) P[k] = polygon(l, s, cost, k, diag);
    const good = (k) => P[k] && P[k].e < { 3: 0.034, 4: 0.034, 5: 0.013, 6: 0.012 }[k] && P[k].e < E.e * { 3: 1.05, 4: 1.25, 5: 0.5, 6: 0.45 }[k] && len < 1.3 * (length(P[k].c) + dist(P[k].c[0], P[k].c.at(-1))); let k = good(3) ? 3 : 0;
    if (good(4) && (!k || P[4].e < 0.62 * P[3].e)) k = 4; if (good(5) && (!k || P[5].e < 0.5 * P[k].e)) k = 5; if (good(6) && (!k || P[6].e < 0.5 * P[k].e)) k = 6;
    if (k) { const c = P[k].c; return k === 3 ? triangle(c) : (k === 4 && rect(c)) || { k: 'poly', name: ['quadrilateral', 'pentagon', 'hexagon'][k - 4], p: c }; }
    if (gap > 0.2 || E.e > 0.036 || len > 1.25 * PI * (3 * (E.r1 + E.r2) - sqrt((3 * E.r1 + E.r2) * (E.r1 + 3 * E.r2)))) return null; const circle = E.r2 / E.r1 > 0.8, r = sqrt(E.r1 * E.r2); return { k: 'oval', c: E.c, r1: circle ? r : E.r1, r2: circle ? r : E.r2, t: circle ? 0 : near(E.t, PI / 2, 10 * D) ?? E.t, circle };
  }
  function recognise(raw, px = 1) {
    if (raw.length < 4) return null; const diag = box(raw); if (diag < 30 * px) return null; const p = even(raw, 96), len = length(p), a = p[0], b = p.at(-1), chord = dist(a, b);
    if (chord > 0.9 * len && max(...p.map((q) => segDist(q, a, b))) < 0.055 * chord + 1.5 * px) { const t = near(atan2(b[1] - a[1], b[0] - a[0]), PI / 4, 4.5 * D), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return t === null ? { k: 'line', a, b } : { k: 'line', a: [m[0] - cos(t) * chord / 2, m[1] - sin(t) * chord / 2], b: [m[0] + cos(t) * chord / 2, m[1] + sin(t) * chord / 2] }; }
    const c = close(p, diag); return c.gap > 0.3 ? null : closed(c.p, c.gap);
  }
  return { recognise };
})();
if (typeof module !== 'undefined') module.exports = Shapes;
