importScripts('config.js');
async function send() {
  const api = (fn, ...a) => fn(...a).catch(() => []);
  // Unpartitioned cookies only: those are the ones that hold sign-ins.
  const cookies = await chrome.cookies.getAll({});
  const tabs = (await api(chrome.tabs.query, {})).filter((t) => /^https?:/.test(t.url || '') && !t.incognito)
    .map((t) => ({ url: t.url, title: t.title, pinned: t.pinned }));
  const res = await fetch(`http://127.0.0.1:${BRIDGE.port}/bridge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + BRIDGE.token },
    body: JSON.stringify({ cookies, tabs }),
  });
  if (!res.ok) throw new Error(res.status === 403 ? 'This copy is out of date. Remove it and load the folder again.' : 'Browser553 could not read the data.');
  return cookies.length;
}
chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m === 'send') { send().then((n) => reply({ n }), (e) => reply({ error: /fetch/i.test(e.message) ? 'Browser553 is not listening. Open the Import page in Browser553 first.' : e.message })); return true; }
});
