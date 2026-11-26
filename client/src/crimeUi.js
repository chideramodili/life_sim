// Adulthood: crime and fines. A Steal button at the Market, a Fines panel at the Police Station, and a banner while you are held.
import { hideOtherPanels } from './panels.js';

const naira = (n) => `₦${Number(n).toLocaleString('en-NG')}`;
const $ = (id) => document.getElementById(id);

export function initCrime(socket) {
  let fines = { list: [], total: 0, overdue: 0, wanted: false, atStation: false };
  let room = null;

  function render() {
    const body = $('finesBody');
    body.replaceChildren();
    const head = document.createElement('div');
    head.className = 'finesHead';
    head.textContent = fines.list.length ? `You owe ${naira(fines.total)}` : 'Your record is clean.';
    body.appendChild(head);
    if (fines.wanted) {
      const w = document.createElement('div');
      w.className = 'finesWarn';
      w.textContent = 'Police are looking for you. Pay your overdue fines.';
      body.appendChild(w);
    }
    for (const f of fines.list) {
      const line = document.createElement('div');
      line.className = 'trainLine';
      const l = document.createElement('span');
      l.textContent = `Day ${f.day} · ${f.label} · ${naira(f.amount)}${f.overdue ? ' (overdue)' : f.dueIn ? ` (${f.dueIn}h at this price)` : ''}`;
      const b = document.createElement('button');
      b.textContent = 'Pay';
      b.addEventListener('click', () => socket.emit('payFine', f.id));
      line.append(l, b);
      body.appendChild(line);
    }
    if (fines.list.length > 1) {
      const all = document.createElement('button');
      all.className = 'finesAll';
      all.textContent = 'Pay all I can';
      all.addEventListener('click', () => socket.emit('payFine', 'all'));
      body.appendChild(all);
    }
    if (wv && wv.total) { const rb = document.createElement('button'); rb.className = 'finesAll'; rb.textContent = 'See my crime record'; rb.addEventListener('click', () => { wpanel.hidden = false; wpaint(); }); body.appendChild(rb); }
    if (!fines.atStation && fines.list.length) {
      const n = document.createElement('div');
      n.className = 'finesNote';
      n.textContent = 'Fines are paid at the Police Station counter.';
      body.appendChild(n);
    }
  }


  // ----- Wanted level: a star pill while you are wanted (tap it for the evidence and your record) -----
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const wpill = mk('button'); wpill.id = 'wantedPill'; wpill.hidden = true;
  const wpanel = mk('div', 'panel'); wpanel.id = 'wantedPanel'; wpanel.hidden = true;
  const whead = mk('div', 'sheetHead'); whead.append(mk('span', '', 'Wanted level'));
  const wclose = mk('button', 'closeX', '×'); wclose.setAttribute('aria-label', 'Close'); whead.append(wclose);
  const wbody = mk('div'); wpanel.append(whead, wbody);
  document.body.append(wpill, wpanel);
  const wst = document.createElement('style');
  wst.textContent = '#wantedPill { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 6px); left: 50%; transform: translateX(-50%); z-index: 7; border: 0; border-radius: 16px; padding: 4px 12px; font-weight: 700; letter-spacing: 2px; background: rgba(120, 20, 20, .88); color: #ffd54a; }'
    + '#wantedPanel { top: 48px; left: 50%; transform: translateX(-50%); width: min(340px, calc(100vw - 24px)); box-sizing: border-box; z-index: 9; max-height: 70vh; overflow-y: auto; background: var(--bg); }'
    + '.wnRow { padding: 8px 10px; margin: 6px 0; border-radius: 10px; background: var(--bg2); border: 0.5px solid var(--line); font-size: 12px; } .wnRow b { display: block; font-size: 13px; }';
  document.head.append(wst);
  let wv = null;
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const wpaint = () => {
    wbody.replaceChildren();
    if (!wv) return;
    wbody.append(mk('div', 'wnRow', wv.level ? `${stars(wv.level)}  Level ${wv.level}. ${wv.next ? 'Heat ' + wv.heat + ' of ' + wv.next + ' for the next star.' : 'Maximum heat.'} It fades if you stay out of trouble.` : 'You are not wanted. Your record is below.'));
    if (wv.searching) wbody.append(mk('div', 'wnRow', 'The police are investigating and looking for you. Keep your head down, bribe an officer, or lie low until the evidence fades.'));
    if (wv.evidence.length) { wbody.append(mk('div', 'wnRow', 'Evidence against you')); for (const e of wv.evidence) { const r = mk('div', 'wnRow'); r.append(mk('b', '', e.label), mk('span', '', `${e.src.join(', ') || 'no witnesses'} · fades in ${e.minsLeft} min`)); wbody.append(r); } }
    if (wv.record.length) { wbody.append(mk('div', 'wnRow', `Crime record (${wv.total} in total)`)); for (const r of wv.record) { const d = mk('div', 'wnRow'); d.append(mk('b', '', r.label), mk('span', '', r.src.join(', ') || 'nobody saw it')); wbody.append(d); } }
  };
  socket.on('wanted', (v) => { wv = v; wpill.hidden = !v.level; wpill.textContent = stars(v.level).slice(0, v.level); if (!v.level) wpanel.hidden = true; if (!wpanel.hidden) wpaint(); });
  wpill.addEventListener('click', () => { wpanel.hidden = !wpanel.hidden; if (!wpanel.hidden) wpaint(); });
  wclose.addEventListener('click', () => { wpanel.hidden = true; });
  socket.on('fines', (v) => { fines = v; render(); });
  socket.on('me', (m) => {
    room = m.room;
    $('stealBtn').hidden = !(m.room === 'market' && !m.trip);
    $('finesBtn').hidden = m.room !== 'police';
    const j = $('jailBanner');
    if (m.jail > 0 && m.room === 'police') {
      j.hidden = false;
      j.textContent = `Held at the station: ${m.jail}s`;
    } else j.hidden = true;
    if (m.room !== 'police' && !$('finesPanel').hidden) $('finesPanel').hidden = true;
  });
  $('stealBtn').addEventListener('click', () => socket.emit('steal'));
  $('finesBtn').addEventListener('click', () => {
    hideOtherPanels('finesPanel');
    render();
    $('finesPanel').hidden = !$('finesPanel').hidden;
  });
  $('finesClose').addEventListener('click', () => { $('finesPanel').hidden = true; });
  render();
}
