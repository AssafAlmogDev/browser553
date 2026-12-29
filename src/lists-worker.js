'use strict';
// Builds the ad blocker's lists away from the browser's main thread. Downloads go through the browser, so your proxy or Tor still applies.
const { parentPort, workerData } = require('worker_threads'), kit = require('@ghostery/adblocker');
let n = 0; const wait = new Map(); parentPort.on('message', ({ id, text }) => { wait.get(id)(text); wait.delete(id); });
const get = (url) => new Promise((ok, no) => { const id = ++n; wait.set(id, (t) => (t === null ? no(new Error(url + ' did not load')) : ok(new Response(t)))); parentPort.postMessage({ id, url }); });
kit.FiltersEngine.fromLists(get, workerData.lists, { enableCompression: false }).then((e) => { parentPort.postMessage({ done: e.serialize() }); parentPort.unref(); }, (e) => { throw e; });
