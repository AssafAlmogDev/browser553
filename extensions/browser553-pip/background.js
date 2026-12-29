// Toolbar button and Alt+P (when the extension is used in another browser, such as Brave).
chrome.action.onClicked.addListener(async (tab) => {
  const target = { tabId: tab.id, allFrames: true };
  const ask = async (mode) => chrome.scripting.executeScript({ target, func: (m) => (typeof b553Pip === 'function' ? b553Pip(m) : 0), args: [mode] });
  const open = (await ask('isOpen')).find((r) => r.result);
  const frame = open || (await ask('score')).filter((r) => r.result > 0).sort((a, b) => b.result - a.result)[0];
  if (frame) await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frame.frameId] }, func: () => b553Pip('toggle') });
});
