'use strict';
// Makes files smaller without losing anything. The picture, page or document inside stays exactly the same: only the way it is
// packed gets better. Every result is unpacked again and compared with the original, and thrown away if anything differs.
const zlib = require('zlib');

// ---- shortest possible prefix codes ----
// Lengths of at most `max` bits for the given counts (package-merge).
function lengths(freq, max) {
  const out = new Uint8Array(freq.length), leaves = []; for (let i = 0; i < freq.length; i++) if (freq[i] > 0) leaves.push({ w: freq[i], s: i });
  if (!leaves.length) return out; if (leaves.length === 1) { out[leaves[0].s] = 1; return out; } leaves.sort((a, b) => a.w - b.w || a.s - b.s);
  let prev = []; for (let b = 0; b < max; b++) { const pairs = []; for (let i = 0; i + 1 < prev.length; i += 2) pairs.push({ w: prev[i].w + prev[i + 1].w, a: prev[i], b: prev[i + 1] }); const next = []; let i = 0, j = 0; while (i < leaves.length || j < pairs.length) next.push(j >= pairs.length || (i < leaves.length && leaves[i].w <= pairs[j].w) ? leaves[i++] : pairs[j++]); prev = next; }
  const walk = (n) => { const st = [n]; while (st.length) { const x = st.pop(); if (x.a) st.push(x.a, x.b); else out[x.s]++; } }; for (let i = 0; i < 2 * leaves.length - 2; i++) walk(prev[i]); return out;
}
class Bits { // lowest bit first, as in zip and PNG
  constructor(n) { this.b = new Uint8Array(n || 65536); this.n = 0; this.v = 0; this.c = 0; }
  put(v, n) { this.v |= v << this.c; this.c += n; while (this.c >= 8) { if (this.n === this.b.length) { const x = new Uint8Array(this.b.length * 2); x.set(this.b); this.b = x; } this.b[this.n++] = this.v & 255; this.v >>>= 8; this.c -= 8; } }
  end() { if (this.c) this.put(0, 8 - this.c); return Buffer.from(this.b.buffer, 0, this.n); }
}

// ---- deflate, searched for the cheapest way through ----
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const LS = new Uint8Array(259), DS = new Uint8Array(32769); for (let i = 0, l = 3; l < 259; l++) { while (i < 28 && LB[i + 1] <= l) i++; LS[l] = i; } for (let i = 0, d = 1; d < 32769; d++) { while (i < 29 && DB[i + 1] <= d) i++; DS[d] = i; }
// For each place, the nearest earlier copy for every length that can be had.
function matches(d, from, to) {
  const start = Math.max(0, from - 32768), head = new Int32Array(65536).fill(-1), prev = new Int32Array(to - start), at = new Uint32Array(to - from + 1); let cap = (to - from) * 2 + 1024, L = new Uint16Array(cap), D = new Uint16Array(cap), n = 0;
  for (let i = start; i < to; i++) {
    if (i >= from) at[i - from] = n;
    if (i + 2 >= to) continue; const h = Math.imul((d[i] << 16) | (d[i + 1] << 8) | d[i + 2], 0x9e3779b1) >>> 16;
    if (i >= from) { const lim = Math.min(258, to - i); let p = head[h], best = 2, tries = 300; while (p >= 0 && i - p <= 32768 && tries-- > 0) { if (d[p + best] === d[i + best] && d[p] === d[i] && d[p + 1] === d[i + 1]) { let l = 0; while (l < lim && d[p + l] === d[i + l]) l++; if (l > best) { if (n === cap) { cap *= 2; const a = new Uint16Array(cap), b = new Uint16Array(cap); a.set(L); b.set(D); L = a; D = b; } L[n] = l; D[n++] = i - p - 1; best = l; if (l >= lim) break; } } p = prev[p - start]; } }
    prev[i - start] = head[h]; head[h] = i;
  }
  at[to - from] = n; return { at, L, D };
}
const bitsOf = (freq) => { let t = 0; for (const x of freq) t += x; const lg = Math.log2(t || 1), out = new Float64Array(freq.length); for (let i = 0; i < out.length; i++) out[i] = freq[i] ? Math.max(0.5, lg - Math.log2(freq[i])) : lg + 1; return out; };
// The cheapest way through d[a..b) when symbols cost what `ll` and `dd` say.
function cheapest(d, base, m, a, b, ll, dd) {
  const n = b - a, cost = new Float64Array(n + 1).fill(Infinity), len = new Uint16Array(n + 1), dis = new Uint16Array(n + 1), lc = new Float64Array(259), dc = new Float64Array(30); let same = false; cost[0] = 0; for (let l = 3; l < 259; l++) lc[l] = ll[257 + LS[l]] + LX[LS[l]]; for (let i = 0; i < 30; i++) dc[i] = dd[i] + DX[i];
  for (let i = 0; i < n; i++) { const c = cost[i], t = c + ll[d[a + i]]; if (t < cost[i + 1]) { cost[i + 1] = t; len[i + 1] = 1; } const e = m.at[a + i - base + 1], room = n - i; if (e > m.at[a + i - base] && m.L[e - 1] === 258 && room >= 258) { if (same) { const y = c + lc[258] + dc[DS[m.D[e - 1] + 1]]; if (y < cost[i + 258]) { cost[i + 258] = y; len[i + 258] = 258; dis[i + 258] = m.D[e - 1]; } continue; } same = true; } else same = false; // in a long even stretch only the longest step matters
    for (let k = m.at[a + i - base], l = 3; k < e; k++) { const top = Math.min(m.L[k], room), dist = m.D[k], x = c + dc[DS[dist + 1]]; for (; l <= top; l++) { const y = x + lc[l]; if (y < cost[i + l]) { cost[i + l] = y; len[i + l] = l; dis[i + l] = dist; } } } }
  const sl = [], sd = []; for (let i = n; i > 0; i -= len[i]) { if (len[i] === 1) { sl.push(d[a + i - 1]); sd.push(0); } else { sl.push(len[i]); sd.push(dis[i] + 1); } } return { l: Uint16Array.from(sl.reverse()), d: Uint16Array.from(sd.reverse()) };
}
function count(s, a = 0, b = s.l.length) { const ll = new Float64Array(286), dd = new Float64Array(30); for (let i = a; i < b; i++) if (s.d[i]) { ll[257 + LS[s.l[i]]]++; dd[DS[s.d[i]]]++; } else ll[s.l[i]]++; ll[256] = 1; return { ll, dd }; }
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function tree(l, d) { // how the code lengths themselves are written down
  let hl = 286, hd = 30; while (hl > 257 && !l[hl - 1]) hl--; while (hd > 1 && !d[hd - 1]) hd--; const all = [...l.subarray(0, hl), ...d.subarray(0, hd)]; let best = null;
  for (let way = 0; way < 4; way++) { const out = []; for (let i = 0; i < all.length;) { let r = 1; while (i + r < all.length && all[i + r] === all[i]) r++; const v = all[i]; i += r; if (!v) { while (r >= 11 && !(way & 1)) { const k = Math.min(138, r); out.push([18, k - 11, 7]); r -= k; } while (r >= 3) { const k = Math.min(10, r); out.push([17, k - 3, 3]); r -= k; } } else { out.push([v, 0, 0]); r--; while (r >= 3 && !(way & 2)) { const k = Math.min(6, r); out.push([16, k - 3, 2]); r -= k; } } while (r-- > 0) out.push([v, 0, 0]); } const f = new Float64Array(19); for (const [s] of out) f[s]++; const c = lengths(f, 7); let hc = 19; while (hc > 4 && !c[ORDER[hc - 1]]) hc--; let bits = 14 + hc * 3; for (const [s, , x] of out) bits += c[s] + x; if (!best || bits < best.bits) best = { bits, out, c, hc, hl, hd }; }
  return best;
}
const codeSet = (f) => { const l = lengths(f.ll, 15), d = lengths(f.dd, 15); if (!d.some((x) => x)) d[0] = 1; return { l, d }; };
function price(f) { const { l, d } = codeSet(f); let t = 3 + tree(l, d).bits; for (let i = 0; i < 286; i++) t += f.ll[i] * (l[i] + (i > 256 ? LX[i - 257] : 0)); for (let i = 0; i < 30; i++) t += f.dd[i] * (d[i] + DX[i]); return t; }
function codes(len) { const n = new Uint16Array(17), next = new Uint16Array(17), out = new Uint16Array(len.length); for (const l of len) if (l) n[l]++; for (let i = 1, c = 0; i < 17; i++) { c = (c + (i > 1 ? n[i - 1] : 0)) << 1; next[i] = c; } for (let i = 0; i < len.length; i++) if (len[i]) { let c = next[len[i]]++, r = 0; for (let k = 0; k < len[i]; k++) { r = (r << 1) | (c & 1); c >>= 1; } out[i] = r; } return out; }
function write(w, s, last) { const f = count(s), { l, d } = codeSet(f), t = tree(l, d), lc = codes(l), dc = codes(d), cc = codes(t.c); w.put(last ? 1 : 0, 1); w.put(2, 2); w.put(t.hl - 257, 5); w.put(t.hd - 1, 5); w.put(t.hc - 4, 4); for (let i = 0; i < t.hc; i++) w.put(t.c[ORDER[i]], 3); for (const [x, v, n] of t.out) { w.put(cc[x], t.c[x]); if (n) w.put(v, n); } for (let i = 0; i < s.l.length; i++) { if (!s.d[i]) w.put(lc[s.l[i]], l[s.l[i]]); else { const a = LS[s.l[i]], b = DS[s.d[i]]; w.put(lc[257 + a], l[257 + a]); if (LX[a]) w.put(s.l[i] - LB[a], LX[a]); w.put(dc[b], d[b]); if (DX[b]) w.put(s.d[i] - DB[b], DX[b]); } } w.put(lc[256], l[256]); }
const plain = (b, ways = [[0, 8], [0, 9]]) => { let best = null; for (const [strategy, memLevel] of ways) { const r = zlib.deflateRawSync(b, { level: 9, memLevel, strategy }); if (!best || r.length < best.length) best = r; } return best; };
// `hard` searches much longer. Very big pieces are always done the quick way.
function deflate(buf, hard, say = () => {}, ways) {
  const quick = plain(buf, ways); if (!hard || buf.length < 32 || buf.length > 12e6) return quick; const w = new Bits(quick.length + 1024), BIG = 1 << 20;
  for (let from = 0; from < buf.length; from += BIG) {
    const to = Math.min(buf.length, from + BIG), m = matches(buf, from, to); let ll = new Float64Array(286).fill(8), dd = new Float64Array(30).fill(5), s = null; for (let i = 0; i < 5; i++) { s = cheapest(buf, from, m, from, to, ll, dd); const f = count(s); ll = bitsOf(f.ll); dd = bitsOf(f.dd); }
    // Cut it where the contents change, so each part gets codes of its own.
    let parts = []; for (let a = 0; a < s.l.length; a += 3000) { const b = Math.min(s.l.length, a + 3000), f = count(s, a, b); parts.push({ a, b, f, p: price(f) }); } for (let again = true; again && parts.length > 1;) { again = false; const next = []; for (let i = 0; i < parts.length; i++) { const x = next.at(-1), y = parts[i]; if (x) { const f = { ll: x.f.ll.map((v, k) => v + y.f.ll[k]), dd: x.f.dd.map((v, k) => v + y.f.dd[k]) }; f.ll[256] = 1; const p = price(f); if (p <= x.p + y.p) { next[next.length - 1] = { a: x.a, b: y.b, f, p }; again = true; continue; } } next.push(y); } parts = next; }
    let at = from, k = 0; for (const [i, q] of parts.entries()) { let end = at; for (; k < q.b; k++) end += s.d[k] ? s.l[k] : 1; let f = q.f, best = null, bp = Infinity; for (let r = 0; r < 6; r++) { const t = cheapest(buf, from, m, at, end, bitsOf(f.ll), bitsOf(f.dd)); f = count(t); const p = price(f); if (p < bp) { bp = p; best = t; } else if (r > 2) break; } write(w, best, to === buf.length && i === parts.length - 1); at = end; }
    say(to / buf.length);
  }
  const out = w.end(); return out.length < quick.length && zlib.inflateRawSync(out).equals(buf) ? Buffer.from(out) : quick;
}
const adler = (b) => { let a = 1, c = 0; for (let i = 0; i < b.length;) { const e = Math.min(b.length, i + 3800); for (; i < e; i++) { a += b[i]; c += a; } a %= 65521; c %= 65521; } return ((c << 16) | a) >>> 0; };
const zwrap = (b, hard, say, ways) => { const t = Buffer.alloc(4); t.writeUInt32BE(adler(b)); return Buffer.concat([Buffer.from([0x78, 0xda]), deflate(b, hard, say, ways), t]); };

// ---- PNG: the same pixels, written more cleverly ----
function png(buf, hard, say = () => {}) {
  if (buf.length < 57 || buf.readUInt32BE(0) !== 0x89504e47) return null; const list = []; let p = 8; while (p + 12 <= buf.length) { const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8); if (p + 12 + n > buf.length) return null; list.push({ t, d: buf.subarray(p + 8, p + 8 + n) }); p += 12 + n; if (t === 'IEND') break; }
  if (p !== buf.length || list.some((c) => ['acTL', 'fdAT', 'CgBI'].includes(c.t)) || list[0].t !== 'IHDR') return null; // moving pictures and special kinds stay as they are
  const h = list[0].d, W = h.readUInt32BE(0), H = h.readUInt32BE(4); let depth = h[8], type = h[9]; const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type]; if (!ch || W * H * ch > 2.5e8) return null; const idat = Buffer.concat(list.filter((c) => c.t === 'IDAT').map((c) => c.d)), raw = zlib.inflateSync(idat), crc = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(zlib.crc32(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const build = (head, extra, data) => { const out = [buf.subarray(0, 8), crc('IHDR', head)]; let done = false; for (const c of list.slice(1)) { if (c.t === 'IDAT') { if (!done) { done = true; for (const [t, d] of extra) out.push(crc(t, d)); out.push(crc('IDAT', data)); } } else out.push(crc(c.t, c.d)); } return Buffer.concat(out); };
  if (h[12]) { const out = build(h, [], zwrap(raw, hard, say)); return out.length < buf.length ? out : null; }
  let bpp = Math.max(1, (ch * depth) >> 3), row = Math.ceil((W * ch * depth) / 8); if (raw.length !== (row + 1) * H) return null;
  let px = unfilter(raw, row, H, bpp), head = h, extra = []; const sure = px; let back = (x) => x;
  // Fewer bytes for a pixel, when no colour gets lost by it.
  const keep = new Set(list.map((c) => c.t)); if (depth === 8 && (type === 2 || type === 6) && !['tRNS', 'bKGD', 'sBIT', 'hIST', 'PLTE', 'sPLT'].some((t) => keep.has(t))) {
    const n = W * H, map = new Map(); let solid = true; for (let i = 0, o = 0; i < n; i++, o += ch) { const a = ch === 4 ? px[o + 3] : 255; if (a !== 255) solid = false; if (map.size < 257) { const k = ((px[o] << 24) | (px[o + 1] << 16) | (px[o + 2] << 8) | a) >>> 0; if (!map.has(k)) map.set(k, map.size); } else if (!solid) break; }
    if (map.size <= 256) { const cols = [...map.keys()].sort((a, b) => (a & 255) - (b & 255) || a - b), idx = new Map(cols.map((c, i) => [c, i])), bits = cols.length <= 2 ? 1 : cols.length <= 4 ? 2 : cols.length <= 16 ? 4 : 8, r2 = Math.ceil((W * bits) / 8), q = Buffer.alloc(r2 * H); for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += ch) { const k = ((px[o] << 24) | (px[o + 1] << 16) | (px[o + 2] << 8) | (ch === 4 ? px[o + 3] : 255)) >>> 0; q[y * r2 + ((x * bits) >> 3)] |= idx.get(k) << (8 - bits - ((x * bits) & 7)); }
      const pal = Buffer.alloc(cols.length * 3), al = []; cols.forEach((c, i) => { pal[i * 3] = c >>> 24; pal[i * 3 + 1] = c >>> 16; pal[i * 3 + 2] = c >>> 8; if ((c & 255) !== 255) al.push(c & 255); }); extra = [['PLTE', pal], ...(al.length ? [['tRNS', Buffer.from(al)]] : [])]; const C = ch; back = (v) => { const o = Buffer.alloc(W * H * C); for (let y = 0, z = 0; y < H; y++) for (let x = 0; x < W; x++, z += C) { const i = (v[y * r2 + ((x * bits) >> 3)] >> (8 - bits - ((x * bits) & 7))) & ((1 << bits) - 1); o[z] = pal[i * 3]; o[z + 1] = pal[i * 3 + 1]; o[z + 2] = pal[i * 3 + 2]; if (C === 4) o[z + 3] = i < al.length ? al[i] : 255; } return o; }; px = q; row = r2; bpp = 1; type = 3; depth = bits;
    } else if (ch === 4 && solid) { const q = Buffer.alloc(n * 3); for (let i = 0; i < n; i++) { q[i * 3] = px[i * 4]; q[i * 3 + 1] = px[i * 4 + 1]; q[i * 3 + 2] = px[i * 4 + 2]; } back = (v) => { const o = Buffer.alloc(n * 4, 255); for (let i = 0; i < n; i++) { o[i * 4] = v[i * 3]; o[i * 4 + 1] = v[i * 3 + 1]; o[i * 4 + 2] = v[i * 3 + 2]; } return o; }; px = q; row = W * 3; bpp = 3; type = 2; }
    if (type !== h[9]) { head = Buffer.from(h); head[8] = depth; head[9] = type; }
  }
  const tries = [], level = px.length < 2e6 ? 7 : 4; for (const way of [0, 1, 2, 3, 4, 5]) { const f = filter(px, row, H, bpp, way); tries.push({ f, n: zlib.deflateRawSync(f, { level }).length }); say(0.05 * (way + 1)); } if (type === h[9]) tries.push({ f: raw, n: zlib.deflateRawSync(raw, { level }).length });
  tries.sort((a, b) => a.n - b.n); let best = null; const top = tries.filter((t, i) => !i || (i === 1 && t.n < tries[0].n * 1.03)); for (const [i, t] of (hard ? top.slice(0, 1) : top).entries()) { const z = zwrap(t.f, hard, (x) => say(0.3 + 0.7 * ((i + x) / top.length)), [[type === 3 ? 0 : 1, 9]]); if (!best || z.length < best.length) best = z; }
  if (!back(unfilter(zlib.inflateSync(best), row, H, bpp)).equals(sure)) return null; const out = build(head, extra, best); return out.length < buf.length ? out : null;
}
const paeth = (a, b, c) => { const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c); return x <= y && x <= z ? a : y <= z ? b : c; };
function unfilter(raw, row, H, bpp) { const o = Buffer.alloc(row * H); for (let y = 0; y < H; y++) { const f = raw[y * (row + 1)], s = y * (row + 1) + 1, t = y * row; for (let i = 0; i < row; i++) { const a = i >= bpp ? o[t + i - bpp] : 0, b = y ? o[t + i - row] : 0, c = y && i >= bpp ? o[t + i - row - bpp] : 0, v = raw[s + i]; o[t + i] = f === 0 ? v : f === 1 ? v + a : f === 2 ? v + b : f === 3 ? v + ((a + b) >> 1) : v + paeth(a, b, c); } } return o; }
function filter(px, row, H, bpp, way) { const o = Buffer.alloc((row + 1) * H), t = [0, 1, 2, 3, 4].map(() => new Uint8Array(row)); for (let y = 0; y < H; y++) { const s = y * row; let pick = way, low = Infinity; for (let f = 0; f < 5; f++) { if (way < 5 && f !== way) continue; const r = t[f]; let sum = 0; for (let i = 0; i < row; i++) { const a = i >= bpp ? px[s + i - bpp] : 0, b = y ? px[s + i - row] : 0, c = y && i >= bpp ? px[s + i - row - bpp] : 0, v = px[s + i]; const q = (f === 0 ? v : f === 1 ? v - a : f === 2 ? v - b : f === 3 ? v - ((a + b) >> 1) : v - paeth(a, b, c)) & 255; r[i] = q; sum += q < 128 ? q : 256 - q; } if (way === 5 && sum < low) { low = sum; pick = f; } } o[y * (row + 1)] = pick; o.set(t[pick], y * (row + 1) + 1); } return o; }

// ---- JPG: the same numbers inside, with better codes ----
const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
function readJpg(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null; const keep = [], dc = [], ac = []; let p = 2, f = null, ri = 0, scans = 0;
  for (;;) {
    if (buf[p] !== 0xff) return null; while (buf[p + 1] === 0xff) p++; const m = buf[p + 1]; p += 2; if (m === 0xd9) break; if (m === undefined || (m >= 0xd0 && m <= 0xd8)) return null; const n = buf.readUInt16BE(p), s = buf.subarray(p + 2, p + n), all = buf.subarray(p - 2, p + n); p += n;
    if (m === 0xc4) { for (let i = 0; i < s.length;) { const t = s[i++], c = s.subarray(i, i + 16); i += 16; let k = 0; for (const x of c) k += x; const v = s.subarray(i, i + k); i += k; (t >> 4 ? ac : dc)[t & 15] = table(c, v); } } else if (m === 0xdd) ri = s.readUInt16BE(0); else if (m === 0xc0 || m === 0xc1 || m === 0xc2) { if (f || s[0] !== 8) return null; f = { prog: m === 0xc2, h: s.readUInt16BE(1), w: s.readUInt16BE(3), head: s, c: [] }; if (!f.h || !f.w || f.w * f.h > 1.2e8) return null; for (let i = 0; i < s[5]; i++) f.c.push({ id: s[6 + i * 3], h: s[7 + i * 3] >> 4, v: s[7 + i * 3] & 15 }); f.H = Math.max(...f.c.map((c) => c.h)); f.V = Math.max(...f.c.map((c) => c.v)); f.mx = Math.ceil(f.w / (8 * f.H)); f.my = Math.ceil(f.h / (8 * f.V)); for (const c of f.c) { c.w = Math.ceil(Math.ceil((f.w * c.h) / f.H) / 8); c.hh = Math.ceil(Math.ceil((f.h * c.v) / f.V) / 8); c.sw = f.mx * c.h; c.q = new Int16Array(c.sw * f.my * c.v * 64); } } else if (m === 0xda) {
      if (!f) return null; scans++; const k = s[0], cs = []; for (let i = 0; i < k; i++) { const c = f.c.find((x) => x.id === s[1 + i * 2]); if (!c) return null; cs.push({ c, d: dc[s[2 + i * 2] >> 4], a: ac[s[2 + i * 2] & 15] }); } p = scan(buf, p, f, cs, s[1 + k * 2], s[2 + k * 2], s[3 + k * 2] >> 4, s[3 + k * 2] & 15, ri); if (p < 0) return null;
    } else if (m >= 0xc3 && m <= 0xcf) return null; else { if (scans && m === 0xdb) return null; if (m === 0xe2 && s.toString('latin1', 0, 3) === 'MPF') return null; keep.push(all); } // several pictures in one file point at each other
  }
  return f && scans && p === buf.length ? { f, keep } : null;
}
function table(c, v) { const look = new Int32Array(65536).fill(-1); let code = 0, k = 0; for (let l = 1; l <= 16; l++) { for (let i = 0; i < c[l - 1]; i++) { const a = code << (16 - l); look.fill((l << 8) | v[k++], a, a + (1 << (16 - l))); code++; } code <<= 1; } return look; }
function scan(buf, p, f, cs, ss, se, ah, al, ri) {
  let v = 0, n = 0, bad = false, eob = 0, over = 0; const fill = () => { while (n <= 16) { let b = buf[p]; if (b === 0xff) { if (buf[p + 1] === 0) p += 2; else { b = 0; if (++over > 64) bad = true; } } else if (b === undefined) { b = 0; bad = true; } else p++; v = ((v << 8) | b) & 0xffffffff; n += 8; } };
  const sym = (t) => { if (n < 16) fill(); const e = t[(v >>> (n - 16)) & 65535]; if (e < 0) { bad = true; return 0; } n -= e >> 8; return e & 255; }, get = (k) => { if (!k) return 0; if (n < k) fill(); n -= k; return (v >>> n) & ((1 << k) - 1); }, ext = (x, k) => (k && x < 1 << (k - 1) ? x - (1 << k) + 1 : x), p1 = 1 << al;
  const block = (e, q, o) => {
    if (!f.prog) { const k = sym(e.d); q[o] = e.c.p += ext(get(k), k); for (let i = 1; i < 64;) { const s = sym(e.a), r = s >> 4, b = s & 15; if (!b) { if (r < 15) break; i += 16; continue; } i += r; if (i > 63) { bad = true; break; } q[o + ZZ[i++]] = ext(get(b), b); } return; }
    if (!ss) { if (!ah) { const k = sym(e.d); q[o] = (e.c.p += ext(get(k), k)) << al; } else if (get(1)) q[o] |= p1; return; }
    if (!ah) { if (eob) { eob--; return; } for (let i = ss; i <= se;) { const s = sym(e.a), r = s >> 4, b = s & 15; if (!b) { if (r < 15) { eob = (1 << r) - 1 + get(r); break; } i += 16; continue; } i += r; if (i > 63) { bad = true; break; } q[o + ZZ[i++]] = ext(get(b), b) * p1; } return; }
    let i = ss; const fix = (z) => { if (get(1) && !(q[z] & p1 && 0)) { if (!(Math.abs(q[z]) & p1)) q[z] += q[z] > 0 ? p1 : -p1; } }; if (!eob) for (; i <= se; i++) { const s = sym(e.a); let r = s >> 4, x = 0; if (s & 15) x = get(1) ? p1 : -p1; else if (r < 15) { eob = (1 << r) + get(r); break; } for (; i <= se; i++) { const z = o + ZZ[i]; if (q[z]) fix(z); else if (r-- === 0) { if (x) q[z] = x; break; } } if (bad) return; } if (eob) { for (; i <= se; i++) { const z = o + ZZ[i]; if (q[z]) fix(z); } eob--; }
  };
  const one = cs.length === 1, c0 = cs[0].c, total = one ? c0.w * c0.hh : f.mx * f.my; for (const e of cs) { e.c.p = 0; if ((!ss && !ah && !e.d) || ((ss || !f.prog) && !e.a)) return -1; }
  for (let i = 0; i < total; i++) {
    if (ri && i && i % ri === 0) { n = 0; v = 0; eob = 0; over = 0; while (!(buf[p] === 0xff && buf[p + 1] >= 0xd0 && buf[p + 1] <= 0xd7)) if (++p >= buf.length) return -1; p += 2; for (const e of cs) e.c.p = 0; }
    if (one) block(cs[0], c0.q, (((i / c0.w) | 0) * c0.sw + (i % c0.w)) * 64); else { const mx = i % f.mx, my = (i / f.mx) | 0; for (const e of cs) for (let y = 0; y < e.c.v; y++) for (let x = 0; x < e.c.h; x++) block(e, e.c.q, ((my * e.c.v + y) * e.c.sw + mx * e.c.h + x) * 64); } if (bad) return -1;
  }
  while (!(buf[p] === 0xff && buf[p + 1] !== 0 && buf[p + 1] !== 0xff)) if (++p >= buf.length) return -1; return p;
}
// One scan as a list of codes and loose bits, written once the best codes are known.
class Scan {
  constructor() { this.n = 0; this.s = new Int16Array(1 << 16); this.v = new Int32Array(1 << 16); this.f = [new Float64Array(257), new Float64Array(257)]; }
  add(tab, sym, v, k) { if (this.n === this.s.length) { const a = new Int16Array(this.n * 2), b = new Int32Array(this.n * 2); a.set(this.s); b.set(this.v); this.s = a; this.v = b; } this.s[this.n] = sym < 0 ? -1 : (tab << 8) | sym; this.v[this.n++] = (k << 16) | v; if (sym >= 0) this.f[tab][sym]++; }
  end(head, ids, ac) {
    const dht = [], cd = []; for (const t of [0, 1]) { const f = this.f[t]; if (!f.some((x) => x)) continue; f[256] = 0.001; const l = lengths(f, 16), c = new Uint8Array(16), vals = []; const top = Math.max(...l); for (let k = 1; k <= 16; k++) for (let i = 0; i < 256; i++) if (l[i] === k) { c[k - 1]++; vals.push(i); } void top; const code = new Int32Array(256); let x = 0, j = 0; for (let k = 1; k <= 16; k++) { for (let i = 0; i < c[k - 1]; i++) code[vals[j++]] = x++; x <<= 1; } cd[t] = { l, code }; const s = Buffer.from([0xff, 0xc4, 0, 0, (ac << 4) | t, ...c, ...vals]); s.writeUInt16BE(s.length - 2, 2); dht.push(s); }
    let o = Buffer.alloc(this.n * 3 + 1024), n = 0, acc = 0, bits = 0; const put = (v, k) => { for (let left = k; left > 0;) { const take = Math.min(left, 8 - bits); acc = (acc << take) | ((v >>> (left - take)) & ((1 << take) - 1)); bits += take; left -= take; if (bits === 8) { if (n + 4 > o.length) o = Buffer.concat([o, Buffer.alloc(o.length)]); o[n++] = acc; if (acc === 255) o[n++] = 0; acc = 0; bits = 0; } } };
    for (let i = 0; i < this.n; i++) { const s = this.s[i]; if (s >= 0) { const c = cd[s >> 8]; put(c.code[s & 255], c.l[s & 255]); } const k = this.v[i] >> 16; if (k) put(this.v[i] & 65535, k); } if (bits) put(255, 8 - bits); const sos = Buffer.from([0xff, 0xda, 0, 6 + 2 * ids.length, ids.length, ...ids.flat(), ...head]); return [...dht, sos, Buffer.from(o.subarray(0, n))];
  }
}
const size = (x) => 32 - Math.clz32(x);
function dcScan(f, ah, al) { const s = new Scan(); for (const c of f.c) c.p = 0; const one = f.c.length === 1, put = (c, i, o) => { const v = c.q[o] >> al; if (ah) return s.add(0, -1, v & 1, 1); const d = v - c.p; c.p = v; const k = size(Math.abs(d)); s.add(i ? 1 : 0, k, d < 0 ? (d - 1) & ((1 << k) - 1) : d, k); }; if (one) { const c = f.c[0]; for (let y = 0; y < c.hh; y++) for (let x = 0; x < c.w; x++) put(c, 0, (y * c.sw + x) * 64); } else for (let my = 0; my < f.my; my++) for (let mx = 0; mx < f.mx; mx++) f.c.forEach((c, i) => { for (let y = 0; y < c.v; y++) for (let x = 0; x < c.h; x++) put(c, i, ((my * c.v + y) * c.sw + mx * c.h + x) * 64); }); return s.end([0, 0, (ah << 4) | al], f.c.map((c, i) => [c.id, (i ? 1 : 0) << 4]), 0); }
function acScan(c, ss, se, ah, al) {
  const s = new Scan(); let run = 0, held = []; const loose = (l) => { for (let i = 0; i < l.length; i += 16) { let v = 0, k = 0; for (; k < 16 && i + k < l.length; k++) v = (v << 1) | l[i + k]; s.add(0, -1, v, k); } }, flush = () => { if (run) { const k = size(run) - 1; s.add(0, k << 4, run & ((1 << k) - 1), k); run = 0; loose(held); held = []; } };
  for (let y = 0; y < c.hh; y++) for (let x = 0; x < c.w; x++) {
    const o = (y * c.sw + x) * 64, q = c.q; let r = 0;
    if (!ah) { for (let i = ss; i <= se; i++) { const v = q[o + ZZ[i]], a = Math.abs(v) >> al; if (!a) { r++; continue; } flush(); while (r > 15) { s.add(0, 0xf0, 0, 0); r -= 16; } const k = size(a); s.add(0, (r << 4) | k, v < 0 ? ~a & ((1 << k) - 1) : a, k); r = 0; } if (r && ++run === 0x7fff) flush(); continue; }
    let last = 0; for (let i = ss; i <= se; i++) if (Math.abs(q[o + ZZ[i]]) >> al === 1) last = i; let b = [];
    for (let i = ss; i <= se; i++) { const v = q[o + ZZ[i]], a = Math.abs(v) >> al; if (!a) { r++; continue; } while (r > 15 && i <= last) { flush(); s.add(0, 0xf0, 0, 0); r -= 16; loose(b); b = []; } if (a > 1) { b.push(a & 1); continue; } flush(); s.add(0, (r << 4) | 1, v < 0 ? 0 : 1, 1); loose(b); b = []; r = 0; }
    if (r || b.length) { run++; held.push(...b); if (run === 0x7fff || held.length > 900) flush(); }
  }
  flush(); return s.end([ss, se, (ah << 4) | al], [[c.id, 0]], 1);
}
function jpg(buf, _hard, say = () => {}) {
  const r = readJpg(buf); if (!r) return null; say(0.3); const { f, keep } = r, [Y, ...rest] = f.c, sof = Buffer.concat([Buffer.from([0xff, 0xc2, 0, f.head.length + 2]), f.head]), memo = new Map(), a = (c, ...x) => { const k = c.id + ':' + x; if (!memo.has(k)) memo.set(k, acScan(c, ...x)); return memo.get(k); }, len = (l) => l.reduce((n, b) => n + b.length, 0);
  // Two ways to order the details, and for each colour the cheaper one.
  const pickOf = (c, first) => { const one = [a(c, 1, 5, 0, 0), a(c, 6, 63, 0, 0)], whole = [a(c, 1, 63, 0, 0)], step = first ? [a(c, 1, 5, 0, 2), a(c, 6, 63, 0, 2), a(c, 1, 63, 2, 1), a(c, 1, 63, 1, 0)] : [a(c, 1, 63, 0, 1), a(c, 1, 63, 1, 0)]; return [one, whole, step].sort((x, y) => len(x.flat()) - len(y.flat()))[0]; };
  const d1 = [dcScan(f, 0, 0)], d2 = [dcScan(f, 0, 1), dcScan(f, 1, 0)], d = len(d1.flat()) <= len(d2.flat()) ? d1 : d2; say(0.45); const ys = pickOf(Y, true); say(0.75); const cs = rest.map((c) => pickOf(c, false)); const out = Buffer.concat([Buffer.from([0xff, 0xd8]), ...keep, sof, ...d[0], ...ys[0], ...cs.flatMap((x) => x[0]), ...ys.slice(1).flat(), ...d.slice(1).flat(), ...cs.flatMap((x) => x.slice(1).flat()), Buffer.from([0xff, 0xd9])]); if (out.length >= buf.length) return null; say(0.9);
  const t = readJpg(out); if (!t) return null; for (const [i, c] of f.c.entries()) for (let y = 0; y < c.hh; y++) { const s = y * c.sw * 64, e = s + c.w * 64; if (Buffer.compare(Buffer.from(c.q.buffer, s * 2, (e - s) * 2), Buffer.from(t.f.c[i].q.buffer, s * 2, (e - s) * 2))) return null; } return out;
}

// ---- zip, and everything that is a zip inside: Word, Excel, PowerPoint, EPUB ----
function zip(buf, hard, say = () => {}, { inside = false } = {}) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0 || e < buf.length - 65557) return null; const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); if (n === 65535 || p === 0xffffffff || buf.readUInt16LE(e + 4)) return null; const list = [];
  for (let i = 0; i < n; i++) { if (buf.readUInt32LE(p) !== 0x02014b50) return null; const a = buf.readUInt16LE(p + 28), b = buf.readUInt16LE(p + 30), c = buf.readUInt16LE(p + 32), x = { c: Buffer.from(buf.subarray(p, p + 46 + a + b + c)), at: buf.readUInt32LE(p + 42), name: buf.toString('utf8', p + 46, p + 46 + a), flag: buf.readUInt16LE(p + 8), how: buf.readUInt16LE(p + 10), crc: buf.readUInt32LE(p + 16), z: buf.readUInt32LE(p + 20), n: buf.readUInt32LE(p + 24) }; if (x.at === 0xffffffff || x.z === 0xffffffff || x.n === 0xffffffff) return null; list.push(x); p += x.c.length; } if (list.length && Math.min(...list.map((x) => x.at))) return null; // something else sits in front
  const whole = list.reduce((a, x) => a + x.z + 1, 0), signed = list.some((x) => /^(_xmlsignatures|META-INF)\//i.test(x.name) && /sig|\.(sf|rsa|dsa|ec)$/i.test(x.name)), out = []; let pos = 0, done = 0;
  for (const x of [...list].sort((a, b) => a.at - b.at)) {
    if (buf.readUInt32LE(x.at) !== 0x04034b50) return null; const nl = buf.readUInt16LE(x.at + 26), xl = buf.readUInt16LE(x.at + 28), h = Buffer.from(buf.subarray(x.at, x.at + 30 + nl + xl)); x.from = x.at + h.length; let d = buf.subarray(x.from, x.from + x.z); if (d.length !== x.z) return null;
    if (!(x.flag & 1) && (x.how === 8 || (x.how === 0 && x.name !== 'mimetype')) && x.n < 2e8) { let raw = x.how ? zlib.inflateRawSync(d, { maxOutputLength: x.n + 1 }) : d; if (raw.length !== x.n || zlib.crc32(raw) !== x.crc) return null; const f = (q) => say((done + q * x.z) / whole); if (inside && !signed && /\.(png|jpe?g)$/i.test(x.name)) { const q = (/png$/i.test(x.name) ? png : jpg)(raw, hard, f); if (q) { raw = q; x.crc = zlib.crc32(raw); x.n = raw.length; if (x.how === 0) { d = raw; x.z = d.length; } } } const z = deflate(raw, hard, f); if (z.length < raw.length && (z.length < d.length || raw.length !== x.n)) { d = z; x.how = 8; } else if (raw.length <= d.length || x.how === 0) { d = raw; x.how = 0; } else if (x.crc !== x.c.readUInt32LE(16)) { d = z; x.how = 8; } x.z = d.length; }
    const flag = x.flag & ~8; h.writeUInt16LE(flag, 6); h.writeUInt16LE(x.how, 8); h.writeUInt32LE(x.crc, 14); h.writeUInt32LE(x.z, 18); h.writeUInt32LE(x.n, 22); x.c.writeUInt16LE(flag, 8); x.c.writeUInt16LE(x.how, 10); x.c.writeUInt32LE(x.crc, 16); x.c.writeUInt32LE(x.z, 20); x.c.writeUInt32LE(x.n, 24); x.c.writeUInt32LE(pos, 42); out.push(h, d); pos += h.length + d.length; done += x.z + 1; say(Math.min(1, done / whole));
  }
  const dir = Buffer.concat(list.map((x) => x.c)), end = Buffer.from(buf.subarray(e)); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(pos, 16); const r = Buffer.concat([...out, dir, end]); if (r.length >= buf.length) return null;
  for (const x of list) { const at = x.c.readUInt32LE(42), s = at + 30 + r.readUInt16LE(at + 26) + r.readUInt16LE(at + 28), d = r.subarray(s, s + x.z); if (r.readUInt32LE(at) !== 0x04034b50 || (x.flag & 1 || (x.how !== 0 && x.how !== 8) ? !d.equals(buf.subarray(x.from, x.from + x.z)) : zlib.crc32(x.how ? zlib.inflateRawSync(d) : d) !== x.crc)) return null; } return r;
}

// ---- PDF ----
async function pdf(buf, hard, say = () => {}) {
  if (/\/ByteRange\s*\[/.test(buf.toString('latin1'))) throw new Error('This PDF is signed. Changing it would break the signature, so it stays as it is.');
  const { PDFDocument, PDFName, PDFRawStream, PDFRef, PDFDict, PDFArray, PDFStream } = require('../ui/pdf-lib.js'), N = (k) => PDFName.of(k); let doc; try { doc = await PDFDocument.load(buf, { updateMetadata: false }); } catch (e) { if (/encrypt/i.test(e.message)) throw new Error('This PDF is locked with a password, so it stays as it is.'); throw e; }
  const c = doc.context, seen = new Set(), go = [c.trailerInfo.Root, c.trailerInfo.Info, c.trailerInfo.Encrypt, c.trailerInfo.ID]; while (go.length) { const x = go.pop(); if (x instanceof PDFRef) { if (!seen.has(x)) { seen.add(x); go.push(c.lookup(x)); } } else if (x instanceof PDFArray) go.push(...x.asArray()); else if (x instanceof PDFDict) go.push(...x.values()); else if (x instanceof PDFStream) go.push(...x.dict.values()); }
  const all = c.enumerateIndirectObjects(); for (const [r] of all) if (!seen.has(r)) c.delete(r); // old versions that nothing uses any more
  const l = all.filter(([r, o]) => seen.has(r) && o instanceof PDFRawStream), whole = l.reduce((n, [, o]) => n + o.contents.length + 1, 0), sum = (b) => require('crypto').createHash('sha256').update(b).digest('hex'), want = new Map(); let done = 0;
  for (const [r, o] of l) { const d = o.dict, old = Buffer.from(o.contents), f = (q) => say((done + q * old.length) / whole); let fl = d.lookup(N('Filter')); if (fl instanceof PDFArray) fl = fl.size() === 1 ? fl.lookup(0) : 'many'; const k = fl === undefined ? '' : String(fl); let now = null, add = false;
    try { if (k === '/FlateDecode') { const raw = zlib.inflateSync(old, { maxOutputLength: 3e8 }); now = zwrap(raw, hard, f); if (now.length < old.length) want.set(r.toString(), sum(raw)); } else if (k === '/DCTDecode') now = jpg(old, hard, f); else if (!k && old.length > 60 && !d.has(N('DecodeParms')) && !d.has(N('F')) && String(d.lookup(N('Type'))) !== '/Metadata') { now = zwrap(old, hard, f); add = true; if (now.length + 20 < old.length) want.set(r.toString(), sum(old)); } } catch { now = null; }
    if (now && now.length + (add ? 20 : 0) < old.length) { if (add) d.set(N('Filter'), N('FlateDecode')); c.assign(r, PDFRawStream.of(d, now)); } if (!want.has(r.toString())) want.set(r.toString(), sum(now && now.length < old.length ? now : old)); done += old.length + 1; say(done / whole); }
  const out = Buffer.from(await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false })), t = await PDFDocument.load(out, { updateMetadata: false }); if (t.getPageCount() !== doc.getPageCount()) return null;
  // Every stream in the new file is opened again and compared. Pictures were compared when they were made.
  for (const [r] of l) { const o = t.context.lookup(r), b = o instanceof PDFRawStream && Buffer.from(o.contents), w = want.get(r.toString()); if (!b || (sum(b) !== w && sum(zlib.inflateSync(b)) !== w)) return null; } return out.length < buf.length ? out : null;
}

const gz = (buf, hard, say) => { if (buf[0] !== 0x1f || buf[3] & 0xe0) return null; let p = 10; const fl = buf[3]; if (fl & 4) p += 2 + buf.readUInt16LE(p); for (const b of [8, 16]) if (fl & b) p = buf.indexOf(0, p) + 1; if (fl & 2) p += 2; const raw = zlib.gunzipSync(buf), t = Buffer.alloc(8); t.writeUInt32LE(zlib.crc32(raw)); t.writeUInt32LE(raw.length >>> 0, 4); const out = Buffer.concat([buf.subarray(0, p), deflate(raw, hard, say), t]); return out.length < buf.length && zlib.gunzipSync(out).equals(raw) ? out : null; };
const office = (b, h, s) => zip(b, h, s, { inside: true }), HOW = { png, jpg, jpeg: jpg, jfif: jpg, pdf, zip, gz, cbz: zip, ...Object.fromEntries(['docx', 'xlsx', 'pptx', 'docm', 'xlsm', 'pptm', 'dotx', 'potx', 'odt', 'ods', 'odp', 'epub'].map((k) => [k, office])) };
module.exports = { HOW, KINDS: Object.keys(HOW), deflate, png, jpg, zip, pdf };

// In a process of its own: whatever it needed is given back when it ends, and a strange file can't take the browser down.
if (process.parentPort && process.argv.includes('--squeeze')) process.parentPort.once('message', async ({ data: o }) => { const fs = require('fs'), tell = (m) => process.parentPort.postMessage(m); let last = 0; try { const out = await HOW[o.ext](fs.readFileSync(o.from), o.hard, (x) => { if (Date.now() - last > 150) { last = Date.now(); tell({ part: x }); } }); if (out) fs.writeFileSync(o.to, out); tell({ done: true, size: out ? out.length : 0 }); } catch (e) { tell({ error: e.message }); } });
