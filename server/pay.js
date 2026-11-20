// Adulthood: subscriptions paid through Paystack, fully automatic.
//  1. The player taps Subscribe; the server asks Paystack for a payment page and sends the player there.
//  2. The player pays on Paystack's own page (card, bank transfer, USSD). The money goes to YOUR Paystack balance, and Paystack pays it out
//     to the bank account you set in the Paystack dashboard.
//  3. Paystack tells this server ("webhook", signed with your secret key) and the server switches the VIP tier on for 31 days.
//     Every month Paystack charges the card again by itself and the VIP time is extended. If a payment fails or the player cancels, VIP simply ends.
// Nothing is trusted from the browser: the tier and amount come from Paystack, the signature is checked, each payment is counted once.
// Settings (Railway variables): PAYSTACK_SECRET_KEY (sk_test_... to try it, sk_live_... for real money), CLIENT_URL (your Vercel address),
// optional VIP_PRICES="3000,7000,15000" (naira per month for tiers 1, 2, 3).
import crypto from 'node:crypto';

const DAY = 86400000, PERIOD = 31 * DAY;
export const TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold'];
const secret = () => process.env.PAYSTACK_SECRET_KEY || '';
const api = () => (process.env.PAYSTACK_API_BASE || 'https://api.paystack.co').replace(/\/$/, '');
const clientUrl = () => (process.env.CLIENT_URL || '').replace(/\/$/, '');
export function prices() {
  const a = String(process.env.VIP_PRICES || '3000,7000,15000').split(',').map((x) => Math.floor(Number(x)));
  return [0, ...[0, 1, 2].map((i) => (Number.isFinite(a[i]) && a[i] >= 100 ? a[i] : [3000, 7000, 15000][i]))];   // naira, index = tier
}
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export function createPay({ db, setVipLive, notifyUser }) {
  for (const sql of [
    'CREATE TABLE IF NOT EXISTS payments (ref TEXT PRIMARY KEY, user_id INTEGER NOT NULL, tier INTEGER NOT NULL, amount INTEGER NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS pay_plans (tier INTEGER NOT NULL, price INTEGER NOT NULL, code TEXT NOT NULL, PRIMARY KEY (tier, price))',
  ]) db.exec(sql);
  const add = (col, def) => { try { db.exec(`ALTER TABLE users ADD COLUMN ${col} ${def}`); } catch { /* exists */ } };
  add('vip_until', 'INTEGER NOT NULL DEFAULT 0');   // when the paid VIP ends (0 = no end: given by the owner)
  add('pay_email', 'TEXT'); add('pay_cust', 'TEXT'); add('pay_sub', 'TEXT'); add('pay_token', 'TEXT');
  add('vip_auto', 'INTEGER NOT NULL DEFAULT 0');    // 1 while a monthly subscription is running
  const S = {
    user: db.prepare('SELECT * FROM users WHERE id = ?'),
    byCust: db.prepare('SELECT * FROM users WHERE pay_cust = ?'),
    byEmail: db.prepare('SELECT * FROM users WHERE pay_email = ? COLLATE NOCASE ORDER BY id LIMIT 1'),
    planGet: db.prepare('SELECT code FROM pay_plans WHERE tier = ? AND price = ?'),
    planPut: db.prepare('INSERT OR REPLACE INTO pay_plans (tier, price, code) VALUES (?, ?, ?)'),
    planTier: db.prepare('SELECT tier, price FROM pay_plans WHERE code = ?'),
    pay: db.prepare('INSERT OR IGNORE INTO payments (ref, user_id, tier, amount, kind, at) VALUES (?, ?, ?, ?, ?, ?)'),
    setVip: db.prepare('UPDATE users SET vip = ?, vip_until = ? WHERE id = ?'),
    setCust: db.prepare('UPDATE users SET pay_cust = COALESCE(?, pay_cust), pay_email = COALESCE(?, pay_email) WHERE id = ?'),
    setSub: db.prepare('UPDATE users SET pay_sub = ?, pay_token = ?, vip_auto = 1 WHERE id = ?'),
    setAuto: db.prepare('UPDATE users SET vip_auto = ? WHERE id = ?'),
    expired: db.prepare('SELECT id FROM users WHERE vip > 0 AND vip_until > 0 AND vip_until < ?'),
    clear: db.prepare('UPDATE users SET vip = 0, vip_until = 0, vip_auto = 0 WHERE id = ?'),
  };

  async function ps(path, method = 'GET', body = null) {
    const r = await fetch(api() + path, { method, headers: { Authorization: `Bearer ${secret()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.status === false) throw new Error(j.message || `Paystack error ${r.status}`);
    return j;
  }

  // One monthly plan per tier and price (created on Paystack the first time it is needed; changing the price makes a new plan).
  async function planFor(tier) {
    const price = prices()[tier], have = S.planGet.get(tier, price);
    if (have) return have.code;
    const j = await ps('/plan', 'POST', { name: `Adulthood ${TIER_NAMES[tier]} VIP`, amount: price * 100, interval: 'monthly', currency: 'NGN' });
    S.planPut.run(tier, price, j.data.plan_code);
    return j.data.plan_code;
  }

  // Switch the VIP on (or extend it). Each payment reference is counted once, so a repeated message from Paystack changes nothing.
  function grant({ ref, userId, tier, amountKobo, kind }) {
    const u = S.user.get(userId);
    if (!u || !(tier >= 1 && tier <= 3)) return { ok: false, why: 'unknown' };
    if (!(amountKobo >= prices()[tier] * 100)) return { ok: false, why: 'amount' };
    if (S.pay.run(ref, userId, tier, Math.round(amountKobo / 100), kind, Date.now()).changes === 0) return { ok: true, again: true };
    const now = Date.now();
    const base = u.vip === tier && u.vip_until > now ? u.vip_until : now;
    const until = base + PERIOD;
    S.setVip.run(tier, until, userId);
    setVipLive(userId, tier);
    notifyUser(userId, `⭐ ${TIER_NAMES[tier]} VIP is on until ${new Date(until).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. Thank you!`);
    return { ok: true, until };
  }

  function userFromCharge(d) {
    const md = d.metadata && typeof d.metadata === 'object' ? d.metadata : {};
    if (Number.isInteger(md.userId)) return S.user.get(md.userId);
    if (d.customer && d.customer.customer_code) { const u = S.byCust.get(d.customer.customer_code); if (u) return u; }
    if (d.customer && d.customer.email) return S.byEmail.get(d.customer.email);
    return null;
  }

  function onCharge(d) {
    if (!d || d.status !== 'success' || d.currency !== 'NGN' || typeof d.reference !== 'string') return { ok: false, why: 'status' };
    const u = userFromCharge(d);
    if (!u) return { ok: false, why: 'user' };
    const md = d.metadata && typeof d.metadata === 'object' ? d.metadata : {};
    let tier = Number.isInteger(md.tier) ? md.tier : 0;
    if (d.plan && d.plan.plan_code) { const t = S.planTier.get(d.plan.plan_code); if (t) tier = t.tier; }
    if (d.customer && d.customer.customer_code) S.setCust.run(d.customer.customer_code, d.customer.email || null, u.id);
    return grant({ ref: d.reference, userId: u.id, tier, amountKobo: d.amount, kind: md.userId ? 'first' : 'renewal' });
  }

  // Paystack calls this URL (set it in the Paystack dashboard: Settings > API Keys & Webhooks > Webhook URL). The body arrives raw so the signature can be checked.
  function webhook(req, res) {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    if (!secret()) return res.sendStatus(503);
    const want = crypto.createHmac('sha512', secret()).update(raw).digest('hex'), got = String(req.headers['x-paystack-signature'] || '');
    if (got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) return res.sendStatus(400);
    let ev; try { ev = JSON.parse(raw.toString('utf8')); } catch { return res.sendStatus(400); }
    try {
      const d = ev.data || {};
      if (ev.event === 'charge.success') onCharge(d);
      else if (ev.event === 'subscription.create') {
        const u = userFromCharge(d);
        if (u && d.subscription_code) { S.setSub.run(d.subscription_code, d.email_token || null, u.id); if (d.customer && d.customer.customer_code) S.setCust.run(d.customer.customer_code, d.customer.email || null, u.id); }
      } else if (ev.event === 'subscription.disable' || ev.event === 'subscription.not_renew') {
        const u = userFromCharge(d); if (u) S.setAuto.run(0, u.id);
      }
    } catch (e) { console.warn('pay webhook:', e.message); }
    res.sendStatus(200);
  }

  const lastTry = new Map();
  function routes(app, { authUser }) {
    // What the VIP screen needs: prices, whether payments are switched on, the player's own status.
    app.get('/api/pay/status', (req, res) => {
      const u = authUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' });
      const f = S.user.get(u.id);
      res.json({ on: Boolean(secret() && clientUrl()), prices: prices(), names: TIER_NAMES, tier: f.vip, until: f.vip_until, auto: f.vip_auto === 1, email: f.pay_email || '' });
    });
    app.post('/api/pay/subscribe', async (req, res) => {
      const u = authUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' });
      if (!secret() || !clientUrl()) return res.status(503).json({ error: 'Payments are not switched on yet.' });
      const tier = Math.floor(Number(req.body && req.body.tier)), email = String((req.body && req.body.email) || '').trim();
      if (!(tier >= 1 && tier <= 3)) return res.status(400).json({ error: 'Pick a tier.' });
      if (!EMAIL.test(email)) return res.status(400).json({ error: 'Enter a real email address (Paystack sends your receipt there).' });
      if (!(req.body && req.body.adult === true)) return res.status(400).json({ error: 'You must confirm you are 18 or older and accept the terms.' });
      if (Date.now() - (lastTry.get(u.id) || 0) < 4000) return res.status(429).json({ error: 'Wait a few seconds.' });
      lastTry.set(u.id, Date.now());
      try {
        const plan = await planFor(tier);
        const reference = `ad_${u.id}_${tier}_${crypto.randomBytes(6).toString('hex')}`;
        const j = await ps('/transaction/initialize', 'POST', { email, amount: prices()[tier] * 100, currency: 'NGN', plan, reference, callback_url: `${clientUrl()}/?paid=1`, metadata: { userId: u.id, tier } });
        S.setCust.run(null, email, u.id);
        res.json({ url: j.data.authorization_url, reference });
      } catch (e) { console.warn('pay subscribe:', e.message); res.status(502).json({ error: 'Could not reach the payment service. Try again in a moment.' }); }
    });
    // After the player comes back from Paystack: ask Paystack directly (so VIP turns on even if the webhook is slow).
    app.get('/api/pay/verify', async (req, res) => {
      const u = authUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' });
      const ref = String(req.query.reference || '');
      if (!/^ad_\d+_\d_[0-9a-f]{12}$/.test(ref) || !secret()) return res.status(400).json({ error: 'Bad reference.' });
      try {
        const j = await ps(`/transaction/verify/${encodeURIComponent(ref)}`);
        const d = j.data || {};
        if (!d.metadata || d.metadata.userId !== u.id) return res.status(403).json({ error: 'That payment is not yours.' });
        const r = onCharge(d);
        res.json({ ok: Boolean(r.ok), status: d.status });
      } catch (e) { res.status(502).json({ error: 'Could not check the payment yet.' }); }
    });
    app.post('/api/pay/cancel', async (req, res) => {
      const u = authUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' });
      const f = S.user.get(u.id);
      if (!f.pay_sub || !f.pay_token) return res.status(400).json({ error: 'No monthly subscription to cancel.' });
      try { await ps('/subscription/disable', 'POST', { code: f.pay_sub, token: f.pay_token }); S.setAuto.run(0, u.id); res.json({ ok: true, until: f.vip_until }); }
      catch (e) { res.status(502).json({ error: 'Could not cancel just now. Try again.' }); }
    });
  }

  // Paid VIP ends by itself when the time is up (VIP given by the owner has no end).
  function sweep() { for (const r of S.expired.all(Date.now())) { S.clear.run(r.id); setVipLive(r.id, 0); notifyUser(r.id, 'Your VIP has ended. You can subscribe again in Look → VIP.'); } }
  return { webhook, routes, sweep, grant, vipValid: (row) => (row.vip > 0 && !(row.vip_until > 0 && row.vip_until < Date.now()) ? row.vip : 0) };
}
