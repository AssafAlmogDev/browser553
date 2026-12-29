const q = new URLSearchParams(location.search), code = q.get('code'), host = hostOf(q.get('url') || '');
const reason = { '-105': `There is no website at ${host}. Check the spelling.`, '-106': 'You are offline. Check your internet connection.', '-102': `${host} refused the connection.`, '-118': `${host} took too long to answer.` };
if (+code <= -200 && +code > -300) { $('#t').textContent = 'This site isn’t safe to open'; $('#d').textContent = `${host} could not prove who it is (${q.get('desc')}). Someone may be interfering with your connection, so Browser553 stopped here.`; }
else $('#d').textContent = reason[code] || `${host}: ${q.get('desc')}`;
$('#r').onclick = () => call('go', q.get('url'));
// Old sites without encryption: let the person decide.
if (/^https:/.test(q.get('url')) && ['-100', '-101', '-102', '-107', '-118', '-324'].includes(code)) $('#r').after(h('button', { className: 'btn', style: { 'margin-left': '8px' }, onclick: () => call('insecure', q.get('url')) }, 'Try without encryption'));
