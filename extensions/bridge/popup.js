b.onclick = async () => {
  b.disabled = true; s.textContent = 'Sending…';
  const r = await chrome.runtime.sendMessage('send');
  s.textContent = r.error || `Sent ${r.n} cookies. You can remove this extension now.`;
  b.disabled = false;
};
