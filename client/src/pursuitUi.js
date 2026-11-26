// Adulthood: the police pursuit screen. An officer closes in on a wanted player; the server decides everything.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fmt = (n) => '₦' + Math.round(n).toLocaleString('en-NG');

export function initPursuit(socket) {
  const box = el('div');
  box.id = 'polBox'; box.style.cssText = 'position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:rgba(6,10,28,.6)';
  document.body.append(box);
  let timer = 0, current = null;
  const close = () => { clearInterval(timer); box.hidden = true; box.textContent = ''; current = null; };
  box.hidden = true; const sync = () => { box.style.display = box.hidden ? 'none' : 'flex'; };
  const show = () => { box.hidden = false; sync(); };
  const hide = () => { close(); sync(); };

  socket.on('pursuit', (r) => {
    clearInterval(timer); current = r; box.textContent = ''; show();
    const card = el('div', 'robCard');
    card.append(el('div', 'robTitle', '🚓 Police! Stop right there'));
    card.append(el('div', 'robText', `You are wanted (level ${r.level}).${r.charges && r.charges.length ? ' Suspected of: ' + r.charges.join(', ') + '.' : ''}`));
    const left = el('div', 'robLeft'); card.append(left);
    const row = el('div', 'robBtns');
    const mk = (label, choice, cls) => { const b = el('button', cls || 'hbGo', label); b.addEventListener('click', () => { if (!current) return; socket.emit('pursuitChoice', { id: r.id, choice }); for (const x of row.children) x.disabled = true; }); return b; };
    row.append(mk('Surrender', 'surrender', 'hbGo alt'), mk('Run', 'run'));
    if (r.bribe) row.append(mk(`Bribe ${fmt(r.bribe)}`, 'bribe'));
    card.append(row, el('div', 'robHint', 'Surrendering gets a shorter sentence. Running uses your Stamina and is worse if it fails. A bribe can make the case go quiet, but not always. No answer = you surrender.'));
    box.append(card);
    let ms = r.ms; left.textContent = `${Math.ceil(ms / 1000)} s`;
    timer = setInterval(() => { ms -= 250; left.textContent = ms > 0 ? `${Math.ceil(ms / 1000)} s` : ''; if (ms <= -3000) hide(); }, 250);
  });
  socket.on('pursuitResult', (r) => {
    clearInterval(timer); box.textContent = ''; show();
    const card = el('div', 'robCard');
    card.append(el('div', 'robTitle', r.free ? '✅ You got away' : '🚔 You were arrested'), el('div', 'robText', r.text));
    const ok = el('button', 'hbGo', 'OK'); ok.addEventListener('click', hide); card.append(ok);
    box.append(card); setTimeout(() => { if (!box.hidden) hide(); }, 9000);
  });
}
