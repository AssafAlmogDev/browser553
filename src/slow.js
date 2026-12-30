'use strict';
// Finds the tabs that slow the PC down. A look every 15 seconds costs next to nothing.
const { app } = require('electron'), os = require('os');
module.exports = (ctx, CMD) => {
  const cores = os.cpus().length || 1; let last = new Map(), at = 0, now = new Map(); const busy = new Map(), left = new Map();
  // How much of the whole processor each process used since the last look.
  const look = () => { const t = Date.now(), m = app.getAppMetrics(), next = new Map(), secs = (t - at) / 1000; now = new Map(); for (const p of m) { const c = p.cpu.cumulativeCPUUsage, id = p.pid; next.set(id, c); const was = last.get(id); now.set(id, { cpu: c != null && was != null && secs > 0.4 ? Math.max(0, Math.min(100, ((c - was) / secs / cores) * 100)) : p.cpu.percentCPUUsage || 0, mb: Math.round((p.memory.privateBytes || p.memory.workingSetSize) / 1024) }); } last = next; at = t; };
  const pids = (t) => { try { return [...new Set([t.wc.getOSProcessId(), ...t.wc.mainFrame.framesInSubtree.map((f) => f.osProcessId)])]; } catch { return []; } };
  const all = () => { const l = [...ctx.windows].flatMap((w) => w.tabs).filter((t) => t.wc && !t.wc.isDestroyed()), users = new Map(), own = new Map(l.map((t) => [t, pids(t)])); for (const p of own.values()) for (const id of p) users.set(id, (users.get(id) || 0) + 1);
    // A process shared by several tabs is split between them.
    return l.map((t) => { let cpu = 0, mb = 0, shared = false; for (const id of own.get(t)) { const x = now.get(id), n = users.get(id); if (!x) continue; cpu += x.cpu / n; mb += x.mb / n; if (n > 1) shared = true; } return { t, cpu, mb: Math.round(mb), shared }; }).sort((a, b) => b.cpu - a.cpu || b.mb - a.mb); };
  ctx.tabLoad = async () => { if (Date.now() - at > 20000) { look(); await new Promise((r) => setTimeout(r, 900)); } if (Date.now() - at > 700) look(); return all(); };
  const watch = async () => {
    if (!ctx.settings.data.slowTell || ctx.quitting) return; look();
    for (const { t, cpu, mb } of all()) {
      const heavy = (cpu > 22 || cpu * cores > 90 || mb > 1600) && !t.wc.isCurrentlyAudible() && !t.win.shown(t) && !/^browser553:/.test(t.url), n = heavy ? (busy.get(t) || 0) + 1 : 0; busy.set(t, n); if (n < 3 || (left.get(t) || 0) > Date.now() || !t.win.tabs.includes(t)) continue; left.set(t, Date.now() + 3600e3);
      const x = await t.win.ask(`“${(t.title || t.shownUrl).slice(0, 50)}” is slowing your PC (${mb > 1600 ? (mb / 1024).toFixed(1) + ' GB of memory' : Math.round(cpu) + '% of the processor'}).`, ['Put it to sleep', 'Show all tabs', 'Leave it'], { key: 'slow tab' }); if (x === 'Put it to sleep' && t.win.tabs.includes(t)) t.sleep(true); if (x === 'Show all tabs') t.win.open('stats/#tabs'); return;
    }
    for (const t of [...busy.keys()]) if (!t.win.tabs?.includes(t)) { busy.delete(t); left.delete(t); }
  };
  ctx.slowWatch = watch; const timer = setInterval(() => watch().catch(() => {}), 15000); timer.unref?.();
  const find = (id) => [...ctx.windows].flatMap((w) => w.tabs).find((t) => t.id === id);
  Object.assign(CMD, {
    tabLoad: async (w) => (await ctx.tabLoad()).filter(({ t }) => !t.hush || t.win === w).map(({ t, cpu, mb, shared }) => ({ id: t.id, title: t.title || t.shownUrl || 'New tab', url: t.shownUrl, icon: t.icon, cpu: Math.round(cpu * 10) / 10, mb, shared, front: t.win.shown(t), here: t === w.active, sound: t.wc?.isCurrentlyAudible() })),
    tabSleep: (_w, id) => { const t = find(id); if (t && !t.win.shown(t)) t.sleep(true); }, tabClose: (_w, id) => { const t = find(id); if (t) t.win.removeTab(t); },
  });
};
