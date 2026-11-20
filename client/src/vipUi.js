// Adulthood: the VIP screen (Look → VIP). Shows the three tiers, takes the player to Paystack to pay, and shows when VIP ends / lets them cancel the monthly renewal.
// All the money logic is on the server (server/pay.js); this screen only asks it and shows the answer.
let box = null;
const FEATURES = [
  ['Bronze', ['Blue dot by your name', 'Gold crown over your head', '💎 Premium items in the 3D character creator']],
  ['Silver', ['Everything in Bronze', 'More perks coming soon']],
  ['Gold', ['Everything in Silver', 'More perks coming soon']],
];
const money = (n) => '₦' + Number(n).toLocaleString('en-NG');
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function openVip({ server, getToken, getEmail }) {
  if (box) return;
  const call = async (path, body) => {
    const r = await fetch(server + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + getToken() }, body: body ? JSON.stringify(body) : undefined });
    return { ok: r.ok, d: await r.json().catch(() => ({})) };
  };
  box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(20,12,34,.98);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:max(12px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) 24px max(14px,env(safe-area-inset-left));color:#fff4e0;font-family:system-ui,sans-serif';
  document.body.appendChild(box);
  const close = () => { box.remove(); box = null; };
  const el = (t, css, txt) => { const e = document.createElement(t); if (css) e.style.cssText = css; if (txt !== undefined) e.textContent = txt; return e; };
  const render = (st) => {
    box.textContent = '';
    const wrap = el('div', 'max-width:760px;margin:0 auto');
    const head = el('div', 'display:flex;justify-content:space-between;align-items:center;gap:8px');
    head.append(el('div', 'font-size:20px;font-weight:800', '⭐ VIP'));
    const x = el('button', 'border:0;border-radius:14px;padding:8px 14px;font:inherit;font-weight:800;background:rgba(255,255,255,.16);color:#fff4e0', '✕ Close'); x.onclick = close; head.append(x);
    wrap.append(head);
    if (!st) { wrap.append(el('p', 'color:#d9c9e8', 'Loading…')); box.append(wrap); return; }
    if (!st.on) wrap.append(el('p', 'background:rgba(255,200,87,.16);color:#ffc857;padding:8px 12px;border-radius:10px', 'Payments are not open yet. Come back soon!'));
    if (st.tier > 0) {
      const s = el('div', 'margin:10px 0;padding:10px 12px;border-radius:12px;background:rgba(46,158,91,.2)');
      s.append(el('div', 'font-weight:800', `You are ${st.names[st.tier]} VIP` + (st.until > 0 ? ` until ${day(st.until)}` : ' (no end date)')));
      if (st.until > 0) s.append(el('div', 'font-size:13px;color:#d9c9e8;margin-top:2px', st.auto ? 'Renews every month by itself.' : 'Will not renew. Subscribe again to keep it.'));
      if (st.auto) { const c = el('button', 'margin-top:8px;border:0;border-radius:12px;padding:7px 12px;font:inherit;background:rgba(255,255,255,.16);color:#fff4e0', 'Cancel monthly renewal'); c.onclick = async () => { c.disabled = true; const r = await call('/api/pay/cancel', {}); msg.textContent = r.ok ? 'Renewal cancelled. Your VIP stays until the date above.' : (r.d.error || 'Could not cancel.'); load(); }; s.append(c); }
      wrap.append(s);
    }
    const email = el('input', 'width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:0;font:inherit;margin:6px 0'); email.type = 'email'; email.placeholder = 'Your email (Paystack sends your receipt here)'; email.value = st.email || getEmail() || '';
    const adult = el('input'); adult.type = 'checkbox';
    const lab = el('label', 'display:flex;gap:8px;align-items:flex-start;font-size:13px;color:#d9c9e8;margin:6px 0'); lab.append(adult, el('span', '', 'I am 18 or older. I understand this is a monthly subscription paid to the game owner through Paystack, I can cancel it any time here, and time already paid for is not refunded.'));
    const msg = el('div', 'min-height:18px;font-size:13px;color:#ffc857;margin:6px 0');
    wrap.append(email, lab, msg);
    const grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px');
    for (let t = 1; t <= 3; t++) {
      const c = el('div', 'padding:12px;border-radius:14px;background:rgba(255,255,255,.08);border:1px solid ' + (st.tier === t ? '#2e9e5b' : 'rgba(255,255,255,.16)'));
      c.append(el('div', 'font-weight:800;font-size:16px', ['', '🥉 ', '🥈 ', '🥇 '][t] + st.names[t]), el('div', 'font-size:20px;font-weight:800;color:#ffc857;margin:2px 0 6px', money(st.prices[t]) + ' / month'));
      for (const f of FEATURES[t - 1][1]) c.append(el('div', 'font-size:13px;color:#d9c9e8;margin:2px 0', '• ' + f));
      const b = el('button', 'margin-top:10px;width:100%;border:0;border-radius:12px;padding:10px;font:inherit;font-weight:800;background:#ffc857;color:#2b1b3d', st.tier === t ? 'Extend 31 days' : 'Subscribe'); b.disabled = !st.on;
      b.onclick = async () => {
        msg.textContent = '';
        if (!adult.checked) { msg.textContent = 'Please tick the box first (18+ and terms).'; return; }
        b.disabled = true; msg.textContent = 'Opening Paystack…';
        const r = await call('/api/pay/subscribe', { tier: t, email: email.value.trim(), adult: true });
        if (r.ok && r.d.url) { window.location.href = r.d.url; return; }
        msg.textContent = r.d.error || 'Could not start the payment.'; b.disabled = false;
      };
      c.append(b); grid.append(c);
    }
    wrap.append(grid, el('p', 'font-size:12px;color:#a995c4', 'Secure payment by Paystack (card, bank transfer, USSD). We never see your card details.'));
    box.append(wrap);
  };
  const load = async () => { try { const r = await call('/api/pay/status'); render(r.ok ? r.d : { on: false, tier: 0, names: ['', 'Bronze', 'Silver', 'Gold'], prices: [0, 0, 0, 0] }); } catch { render({ on: false, tier: 0, names: ['', 'Bronze', 'Silver', 'Gold'], prices: [0, 0, 0, 0] }); } };
  render(null); load();
}

// When the player comes back from Paystack (the address carries ?paid=1&reference=...), ask the server to confirm the payment.
export async function finishPayment({ server, getToken, say }) {
  const q = new URLSearchParams(location.search), ref = q.get('reference') || q.get('trxref');
  if (!q.get('paid') || !ref) return;
  history.replaceState(null, '', location.pathname);
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`${server}/api/pay/verify?reference=${encodeURIComponent(ref)}`, { headers: { Authorization: 'Bearer ' + getToken() } });
      const d = await r.json().catch(() => ({}));
      if (d.ok) return;   // the server tells the player in the game
      if (d.status === 'abandoned' || d.status === 'failed') { say('The payment was not completed.'); return; }
    } catch { /* try again */ }
    await new Promise((res) => setTimeout(res, 3000));
  }
  say('Your payment is still being confirmed. Your VIP will switch on by itself in a minute.');
}
