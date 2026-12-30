'use strict';
// Turns plain writing with a few marks (# heading, **bold**, *italic*, - list, 1. list) into a document.
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const runs = (s) => { const out = []; let at = 0; for (const m of s.matchAll(/\*\*(.+?)\*\*|__(.+?)__|(?<![*\w])\*([^*\s][^*]*?)\*(?![*\w])/g)) { if (m.index > at) out.push({ t: s.slice(at, m.index) }); at = m.index + m[0].length; out.push(m[3] ? { t: m[3], i: true } : { t: m[1] || m[2], b: true }); } if (at < s.length) out.push({ t: s.slice(at) }); return out; };
const parse = (text) => String(text || '').replace(/\r/g, '').replace(/\\n/g, '\n').split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() && !/^\s*(-{3,}|\*{3,})\s*$/.test(l)).map((l) => { let m; if ((m = /^\s*(#{1,6})\s+(.*)/.exec(l))) return { k: 'h', n: Math.min(3, Math.max(2, m[1].length)), r: runs(m[2].replace(/\*\*/g, '')) }; if ((m = /^\s*[-*•]\s+(.*)/.exec(l))) return { k: 'ul', r: runs(m[1]) }; if ((m = /^\s*\d+[.)]\s+(.*)/.exec(l))) return { k: 'ol', r: runs(m[1]) }; return { k: 'p', r: runs(l.trim()) }; });
const inner = (r) => r.map((x) => (x.b ? `<b>${esc(x.t)}</b>` : x.i ? `<i>${esc(x.t)}</i>` : esc(x.t))).join('');
const plain = (r) => r.map((x) => x.t).join('');
// The title often comes again as the first line. One is enough.
const blocks = (title, text) => { const l = parse(text), same = (s) => s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(); if (l.length && title && same(plain(l[0].r)) === same(title)) l.shift(); return l; };
const html = (title, text, bold = true) => { let out = title ? `<h1>${bold ? '<b>' : ''}${esc(title)}${bold ? '</b>' : ''}</h1>` : '', open = ''; for (const b of blocks(title, text)) { const li = b.k === 'ul' || b.k === 'ol'; if (open && open !== b.k) { out += `</${open}>`; open = ''; } if (li && !open) { out += `<${b.k}>`; open = b.k; } out += li ? `<li>${inner(b.r)}</li>` : b.k === 'h' ? `<h${b.n}>${inner(b.r)}</h${b.n}>` : `<p>${inner(b.r)}</p>`; } return out + (open ? `</${open}>` : ''); };
module.exports = { html, blocks, plain, runs };
