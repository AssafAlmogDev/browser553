'use strict';
// Builds the ad blocker's lists away from the browser's main thread. Downloads go through the browser, so your proxy or Tor still applies.
const { parentPort, workerData } = require('worker_threads'), kit = require('@ghostery/adblocker');
let n = 0; const wait = new Map(); parentPort.on('message', ({ id, text }) => { wait.get(id)(text); wait.delete(id); });
// Which rules come from the tracker lists, and which from the lists against cookie notices: the rest are about ads.
const ids = { track: new Set(), other: new Set() }, note = (url, t) => { const k = /privacy\.txt$/.test(url) ? 'track' : /cookie|annoyance/.test(url) ? 'other' : ''; if (k) for (const f of kit.parseFilters(t, {}).networkFilters) ids[k].add(f.getId() >>> 0); };
const get = (url) => new Promise((ok, no) => { const id = ++n; wait.set(id, (t) => { if (t === null) return no(new Error(url + ' did not load')); note(url, t); ok(new Response(t)); }); parentPort.postMessage({ id, url }); });
kit.FiltersEngine.fromLists(get, workerData.lists, { enableCompression: false }).then((e) => { const sorted = (s) => Uint32Array.from(s).sort(), track = sorted(ids.track), other = sorted(ids.other); parentPort.postMessage({ done: e.serialize(), ids: Uint32Array.of(track.length, ...track, ...other) }); parentPort.unref(); }, (e) => { throw e; });
