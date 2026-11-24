// Adulthood: the street robbery screen. The server decides everything; this only shows the choice and the result.
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fmt = (n) => '₦' + Math.round(n).toLocaleString('en-NG');

export function initRobbery(socket, hooks = {}) {
  const box = el('div'); box.id = 'robBox'; box.hidden = true;
  document.body.append(box);
  let timer = 0, current = null;
  const close = () => { clearInterval(timer); box.hidden = true; box.textContent = ''; current = null; };

  socket.on('robbery', (r) => {
    clearInterval(timer); current = r; box.textContent = ''; box.hidden = false;
    if (hooks.start) hooks.start(r);
    const card = el('div', 'robCard');
    card.append(el('div', 'robTitle', '🕶️ A stranger blocks your way'), el('div', 'robText', `"Give me your money!" He wants ${fmt(r.amount)} from your pocket. Your bank savings are safe. Area: ${r.area} security.`));
    const left = el('div', 'robLeft'); card.append(left);
    const row = el('div', 'robBtns');
    const mk = (label, choice, cls) => { const b = el('button', cls || 'hbGo', label); b.addEventListener('click', () => { if (!current) return; socket.emit('robberyChoice', { id: r.id, choice }); for (const x of row.children) x.disabled = true; left.textContent = '…'; }); return b; };
    row.append(mk('Hand it over', 'cooperate', 'hbGo alt'), mk('Run', 'run'), mk('Fight back', 'resist'));
    if (r.canCall) row.append(mk('Call for help', 'call'));
    card.append(row, el('div', 'robHint', 'Running uses your Stamina. Fighting uses your Personal Defence Rating. Help only comes where there is some security. If you do nothing, you hand it over.'));
    box.append(card);
    let ms = r.ms; left.textContent = `${Math.ceil(ms / 1000)} s`;
    timer = setInterval(() => { ms -= 250; left.textContent = ms > 0 ? `${Math.ceil(ms / 1000)} s` : ''; if (ms <= -3000) close(); }, 250);
  });
  socket.on('robberyResult', (r) => {
    clearInterval(timer); box.hidden = false; box.textContent = '';
    if (hooks.end) hooks.end(r);
    const card = el('div', 'robCard');
    card.append(el('div', 'robTitle', r.win ? '✅ You got away' : '💸 You were robbed'), el('div', 'robText', r.text));
    const ok = el('button', 'hbGo', 'OK'); ok.addEventListener('click', close); card.append(ok);
    box.append(card); setTimeout(() => { if (!box.hidden) close(); }, 9000);
  });
}
