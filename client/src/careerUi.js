// Adulthood: the shared Transport & Delivery career card. The Taxi app and the Delivery Depot app both show it,
// because it is one driver profile: tier, reputation, earnings, recent jobs and the advanced jobs still locked.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const naira = (n) => '₦' + Math.round(n).toLocaleString('en-NG');
let styled = false;
function style() {
  if (styled) return; styled = true;
  const st = document.createElement('style');
  st.textContent = '.crCard { padding: 10px; margin: 8px 0; border-radius: 12px; background: var(--bg2); border: 0.5px solid var(--line); }'
    + '.crTop { display: flex; justify-content: space-between; gap: 8px; font-weight: 700; } .crSub { font-size: 12px; opacity: .8; margin-top: 2px; }'
    + '.crHist { margin-top: 6px; border-top: 0.5px solid var(--line); padding-top: 4px; } .crHist div { display: flex; justify-content: space-between; font-size: 12px; padding: 2px 0; }'
    + '.crLock { opacity: .5; } .crDays { display: flex; align-items: flex-end; gap: 4px; height: 38px; margin-top: 6px; } .crDays i { flex: 1; background: var(--hi); border-radius: 3px 3px 0 0; min-height: 2px; }';
  document.head.append(st);
}
const KIND = { standard: 'Standard ride', long: 'Long ride', vip: 'VIP ride', parcel: 'Parcel', express: 'Express', heavy: 'Heavy', long_: 'Long haul' };
const nameOf = (h) => (h.a === 'delivery' && h.k === 'long' ? KIND.long_ : KIND[h.k] || h.k);
// c: the career object from the server. locked: [{icon,title,need}] advanced jobs not open yet.
export function careerCard(c, locked = []) {
  style();
  const box = el('div', 'crCard');
  box.append(el('div', 'crTop', `🏅 Career: ${c.name}`), el('div', 'crSub', `${c.jobs} jobs · reputation ${c.rated ? c.rep + ' ★' : 'not rated yet'} · earned ${naira(c.earned)} · +${c.bonus}% pay on every job`));
  if (c.next) box.append(el('div', 'crSub', `Next: ${c.next.name} needs ${c.next.text}.`));
  else box.append(el('div', 'crSub', 'You are at the top tier.'));
  for (const l of locked) box.append(el('div', 'crSub crLock', `🔒 ${l.icon ? l.icon + ' ' : ''}${l.title}: unlocks at ${l.need}`));
  if (c.days.length) {
    const max = Math.max(...c.days.map((d) => d.amt), 1), bars = el('div', 'crDays');
    for (const d of c.days) { const i = el('i'); i.style.height = Math.max(5, (d.amt / max) * 100) + '%'; i.title = `${d.day}: ${naira(d.amt)}`; bars.append(i); }
    box.append(el('div', 'crSub', 'Earnings, last days'), bars);
  }
  if (c.history.length) {
    const h = el('div', 'crHist');
    for (const j of c.history.slice(0, 6)) { const r = el('div'); r.append(el('span', '', `${j.a === 'taxi' ? '🚕' : '📦'} ${nameOf(j)}${j.s ? ' · ' + '★'.repeat(j.s) : ''}`), el('span', '', naira(j.pay))); h.append(r); }
    box.append(el('div', 'crSub', 'Recent jobs'), h);
  }
  return box;
}
