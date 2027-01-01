'use strict';
// What you see of an AI at work, drawn over the page: a pointer that travels, a frame around what it touches,
// a label, and light over the lines it reads. Websites can't see or change it.
// Both the drawing and the real mouse follow this path: it starts and stops softly, with a slight curve.
function path(a, b, t, straight) {
  const e = t * t * t * (t * (t * 6 - 15) + 10), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, c = straight ? 0 : Math.min(36, d * 0.07) * Math.sin(Math.PI * e);
  return { x: a.x + dx * e + (dy / d) * c, y: a.y + dy * e - (dx / d) * c };
}
const time = (a, b, pace) => Math.round(Math.min(620, 150 + Math.hypot(b.x - a.x, b.y - a.y) * 0.45) * pace);

/* global document, innerWidth, innerHeight, requestAnimationFrame, NodeFilter, getComputedStyle */
function draw(o, along) {
  let k = globalThis.__b553ai;
  if (!k || !k.host.isConnected) {
    const host = document.createElement('div'); host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;transition:opacity .25s';
    const r = host.attachShadow({ mode: 'closed' });
    r.innerHTML = `<style>
      .f{position:fixed;inset:0;box-shadow:inset 0 0 0 4px #7b5cff,inset 0 0 40px #7b5cff55}
      .b{position:fixed;border-radius:9px;box-shadow:0 0 0 3px #7b5cff,0 0 0 9px #7b5cff44;opacity:0;transition:opacity .2s}
      .b.slide{transition:all .35s} .b.in{animation:in .28s cubic-bezier(.2,.9,.3,1.3)} @keyframes in{from{transform:scale(1.06);opacity:0}}
      .p{position:fixed;left:0;top:0;width:26px;height:26px;will-change:transform;filter:drop-shadow(0 2px 4px #0007)} .p.slide{transition:transform .45s cubic-bezier(.3,.8,.3,1)}
      .a{display:block;transform-origin:4px 2px} .a.go{animation:press .26s} @keyframes press{40%{transform:scale(.76)}}
      .t{position:absolute;left:24px;top:20px;background:#7b5cff;color:#fff;font:600 13px/1.3 "Segoe UI",sans-serif;padding:5px 11px;border-radius:99px;white-space:nowrap;max-width:320px;overflow:hidden;text-overflow:ellipsis}
      .p.l .t{left:auto;right:24px} .p.u .t{top:auto;bottom:20px}
      .t i{display:inline-block;width:4px;height:4px;margin-left:4px;border-radius:50%;background:#fff;vertical-align:middle;animation:dot .9s 14 both} .t i:nth-of-type(2){animation-delay:.15s} .t i:nth-of-type(3){animation-delay:.3s} @keyframes dot{0%,70%,100%{opacity:.35;transform:none}35%{opacity:1;transform:translateY(-3px)}}
      .r{position:absolute;left:-12px;top:-12px;width:28px;height:28px;border-radius:50%;border:3px solid #7b5cff;opacity:0} .r.go{animation:g .5s} @keyframes g{from{opacity:1;transform:scale(.3)}to{opacity:0;transform:scale(1.7)}}
      .s{position:absolute;left:-22px;top:-2px;width:18px;height:30px;color:#7b5cff;opacity:0} .s.go{animation:s .5s 2} @keyframes s{0%{opacity:0;transform:rotate(var(--d)) translateY(-9px)}40%{opacity:1}100%{opacity:0;transform:rotate(var(--d)) translateY(11px)}}
      .m{position:fixed;border-radius:4px;background:#7b5cff;opacity:0;transform-origin:left;animation:read .7s ease-out both} @keyframes read{0%{opacity:0;transform:scaleX(0)}45%{opacity:.26;transform:none}100%{opacity:0;transform:none}}
      .c{position:fixed;inset:14px;opacity:0;border-radius:14px;box-shadow:0 0 0 3px #fff,0 0 0 2000px #7b5cff2e} .c.go{animation:c .45s ease-out} @keyframes c{from{opacity:1;transform:scale(1.02)}to{opacity:0;transform:none}}
    </style><div class=f></div><div class=x></div><div class=c></div><div class=b></div><div class=p><svg class=a viewBox="0 0 24 24" width=26 height=26><path d="M4 2l15 11-7 1-4 7z" fill="#7b5cff" stroke="#fff" stroke-width=1.6 /></svg><svg class=s viewBox="0 0 18 30" fill=none stroke=currentColor stroke-width=3.4 stroke-linecap=round stroke-linejoin=round><path d="M3 6l6 6 6-6M3 16l6 6 6-6"/></svg><div class=r></div><div class=t></div></div>`;
    document.documentElement.append(host); k = globalThis.__b553ai = { host, q: (s) => r.querySelector(s), run: 0 };
  }
  const q = k.q, p = q('.p'), box = q('.b'), play = (s) => { const e = q(s); e.classList.remove('go'); void e.getBoundingClientRect(); e.classList.add('go'); };
  const put = (x, y) => { k.x = x; k.y = y; p.style.transform = `translate3d(${x - 4}px,${y - 2}px,0)`; p.classList.toggle('l', x > innerWidth - 190); p.classList.toggle('u', y > innerHeight - 60); };
  clearTimeout(k.t); clearTimeout(k.t2); q('.x').textContent = '';
  if (o.off) { k.run++; k.host.style.display = 'none'; return ''; }
  k.host.style.display = ''; k.host.style.opacity = 1;
  q('.t').textContent = o.say || 'AI'; if (o.busy) for (let i = 0; i < 3; i++) q('.t').append(document.createElement('i'));
  if (k.x == null) { p.classList.remove('slide'); const f = o.from || { x: innerWidth / 2, y: innerHeight / 2 }; put(Math.max(4, Math.min(innerWidth - 20, f.x)), Math.max(4, Math.min(innerHeight - 20, f.y))); void p.getBoundingClientRect(); }
  p.classList.toggle('slide', !o.human); box.classList.toggle('slide', !o.human);
  const e = o.item && globalThis.__b553items?.[o.item - 1];
  const frame = () => { const b = e.getBoundingClientRect(); Object.assign(box.style, { left: b.x - 3 + 'px', top: b.y - 3 + 'px', width: b.width + 6 + 'px', height: b.height + 6 + 'px', opacity: 1 }); return b; };
  if (e?.isConnected && !o.human) {
    e.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = frame(); put(Math.max(4, Math.min(innerWidth - 30, b.x + Math.min(b.width / 2, 90))), Math.max(4, Math.min(innerHeight - 40, b.y + b.height / 2)));
  } else if (!o.tap) box.style.opacity = 0;
  if (o.to) {
    const run = ++k.run, a = { x: k.x, y: k.y }, start = performance.now(), step = () => { if (run !== k.run) return; const t = Math.min(1, (performance.now() - start) / (o.ms || 1)), at = along(a, o.to, t, o.straight); put(at.x, at.y); if (t < 1) return void requestAnimationFrame(step); if (e?.isConnected) { frame(); box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); } };
    step();
  }
  if (o.tap) { play('.r'); play('.a'); }
  if (o.wheel) { q('.s').style.setProperty('--d', { up: '180deg', top: '180deg', left: '90deg', right: '-90deg' }[o.wheel] || '0deg'); play('.s'); }
  if (o.snap) play('.c');
  if (o.read) {
    // Light runs over the lines in view, from top to bottom.
    const l = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), g = document.createRange(); let n = 0;
    while (w.nextNode() && n++ < 1500 && l.length < 200) { const d = w.currentNode; if (d.data.trim().length < 12 || !d.parentElement || getComputedStyle(d.parentElement).visibility === 'hidden') continue; g.selectNodeContents(d); for (const b of g.getClientRects()) if (b.width > 40 && b.height > 6 && b.height < 90 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth + 2) l.push(b); }
    l.sort((a, b) => a.top - b.top || a.left - b.left); const every = Math.max(1, Math.ceil(l.length / 26)), pick = l.filter((_, i) => i % every === 0);
    pick.forEach((b, i) => { const m = document.createElement('div'); m.className = 'm'; m.style.cssText = `left:${b.x - 3}px;top:${b.y - 1}px;width:${b.width + 6}px;height:${b.height + 2}px;animation-delay:${Math.round(i * Math.min(60, 1100 / pick.length))}ms`; q('.x').append(m); });
    k.t2 = setTimeout(() => { q('.x').textContent = ''; }, 2200);
  }
  k.t = setTimeout(() => { k.host.style.opacity = 0; k.t = setTimeout(() => { k.host.style.display = 'none'; }, 260); }, o.human ? 30000 : 12000);
  return e ? (e.innerText || e.value || e.getAttribute('aria-label') || e.title || '').trim().replace(/\s+/g, ' ').slice(0, 60) : '';
}
const SHOW = (o) => `(${draw})(${JSON.stringify(o)},${path})`;

// Runs code that scrolls at once, and then shows the way there instead of a jump. Lists inside the page too.
const SMOOTH = (code, item, pace = 1) => `(async()=>{const root=document.scrollingElement||document.documentElement,l=[root];for(let x=${item ? `globalThis.__b553items?.[${+item - 1}]` : 'document.elementFromPoint(innerWidth/2,innerHeight/2)'};x;x=x.parentNode||x.host)if(x.nodeType===1&&x!==root&&(x.scrollHeight>x.clientHeight||x.scrollWidth>x.clientWidth))l.push(x);
const a=l.map(x=>[x,x.scrollLeft,x.scrollTop]),out=${code};const m=a.map(([x,p,q])=>[x,p,q,x.scrollLeft,x.scrollTop]).filter(v=>Math.abs(v[1]-v[3])+Math.abs(v[2]-v[4])>1);if(!m.length||document.visibilityState!=='visible')return out;
const far=Math.max(...m.map(v=>Math.hypot(v[1]-v[3],v[2]-v[4]))),ms=Math.min(950,220+Math.sqrt(far)*14)*${+pace},put=t=>{const e=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;for(const [x,p,q,r,s] of m)x.scrollTo({left:p+(r-p)*e,top:q+(s-q)*e,behavior:'instant'})};put(0);
await new Promise(ok=>{let end=false;const s=performance.now(),done=()=>{if(end)return;end=true;put(1);ok()},f=()=>{if(end)return;const t=(performance.now()-s)/ms;if(t>=1)return done();put(t);requestAnimationFrame(f)};f();setTimeout(done,ms+300)});return out})()`;
// Brings an item into view, only if it isn't already.
const SEE = (n) => `(()=>{const e=globalThis.__b553items?.[${+n - 1}];if(!e?.isConnected)return false;const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,k=y>70&&y<innerHeight-70&&x>0&&x<innerWidth&&document.elementFromPoint(x,y);if(!k||!(e===k||e.contains(k)||k.contains(e)||k.shadowRoot))e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});return true})()`;
module.exports = { path, time, SHOW, SMOOTH, SEE };
