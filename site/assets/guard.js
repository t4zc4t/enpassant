// no context menu, view-source or dev tools shortcuts outside text fields, and a warning in the console
// against pasting code there (people get talked into it)
const typing = e => e.target.closest?.('input, textarea, [contenteditable="true"]');
document.addEventListener('contextmenu', e => { if (!typing(e)) e.preventDefault(); });
document.addEventListener('keydown', e => {
  const k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (k === 'f12' || (mod && e.shiftKey && ['i', 'j', 'c', 'k'].includes(k)) || (mod && e.altKey && ['i', 'j', 'c'].includes(k)) || (mod && ['u', 's'].includes(k) && !typing(e))) e.preventDefault();
});
document.addEventListener('dragstart', e => { if (e.target.closest?.('img')) e.preventDefault(); });
console.log('%cStop', 'color:#E8475B;font:700 42px sans-serif');
console.log('%cThis is a browser tool for developers. If someone told you to paste something here, it is a scam and can take over your accounts.', 'font:16px sans-serif');
