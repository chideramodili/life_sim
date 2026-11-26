// Adulthood: player-to-player robbery. Pure rules (no network, no database).
// Only two ONLINE players standing close together in the street. Pocket cash only; the bank is never touched. Offline players are safe.
// The robber's attack (combat, strength, stamina, experience) is weighed against the victim's defence. Safer areas help the victim.
import { ATTR_IDS, attrValue } from './attrs.js';

export const CFG = {
  range: 3.5,                       // metres between the two players
  minLevel: Number(process.env.PVP_MIN_LEVEL || 3),   // beginner protection, for robber AND victim
  graceMs: Number(process.env.PVP_GRACE_MS ?? 3 * 60 * 1000),           // a player who just logged in cannot be robbed for 3 minutes
  minCash: 2000,                    // victim must carry at least this
  takeShare: 0.15, takeCap: 25000, takeMin: 500,
  robberCooldownMs: 8 * 60 * 1000,  // between two robberies by the same player
  immuneMs: 20 * 60 * 1000,         // after being robbed you are left alone for 20 minutes
  dailyMax: 5,                      // robberies per robber per day
  failHurt: 12, winHurtVictim: 8,   // health lost by the robber on a failure / by the victim when overpowered
};
export const ATTACK_W = { combat: 0.4, strength: 0.3, stamina: 0.2, experience: 0.1 };
export function attackRating(a, level) {
  let t = 0, ws = 0;
  for (const k of ATTR_IDS) { const w = ATTACK_W[k] || 0; t += attrValue(a, level, k) * w; ws += w; }
  return Math.round(ws ? t / ws : 0);
}
export const night = (hour) => hour >= 20 || hour < 5;
export const takeAmount = (cash) => Math.max(CFG.takeMin, Math.min(CFG.takeCap, Math.round(cash * CFG.takeShare)));

export const emptyPv = () => ({ last: 0, day: 0, n: 0, hit: 0, by: {} });
export function parsePv(raw) {
  const d = emptyPv();
  if (!raw || typeof raw !== 'object') return d;
  const n = (v) => (Number.isFinite(v) ? Math.max(0, v) : 0);
  d.last = n(raw.last); d.day = n(raw.day); d.n = Math.floor(n(raw.n)); d.hit = n(raw.hit);
  if (raw.by && typeof raw.by === 'object') for (const k of Object.keys(raw.by).slice(0, 30)) d.by[k] = n(raw.by[k]);
  return d;
}

// Can `a` rob `b` right now? Returns { ok:true } or { ok:false, why }.
// a, b: { id, userId, city, room, x, z, cash, level, jailed, busy, joinedAt, online, pv }. ctx: { now, day, friends }
export function check(a, b, ctx) {
  const now = ctx.now;
  if (process.env.PVP_OFF === '1') return { ok: false, why: 'Robbing players is switched off.' };
  if (!b || !a || a.userId === b.userId) return { ok: false, why: 'Nobody to rob.' };
  if (!a.online || !b.online) return { ok: false, why: 'That player is not around.' };
  if (a.room !== 'street' || b.room !== 'street' || a.city !== b.city) return { ok: false, why: 'You can only rob someone in the street.' };
  if (a.jailed || a.busy) return { ok: false, why: 'Not now.' };
  if (b.jailed || b.busy) return { ok: false, why: 'They are not in a position to be robbed right now.' };
  if (Math.hypot(a.x - b.x, a.z - b.z) > CFG.range) return { ok: false, why: 'Get closer first.' };
  if (a.level < CFG.minLevel) return { ok: false, why: `You must be level ${CFG.minLevel} to rob people.` };
  if (b.level < CFG.minLevel) return { ok: false, why: 'That player is under beginner protection.' };
  if (ctx.friends) return { ok: false, why: 'You cannot rob a friend.' };
  if (now - (b.joinedAt || 0) < CFG.graceMs) return { ok: false, why: 'They just arrived. Give them a moment.' };
  if (b.cash < CFG.minCash) return { ok: false, why: 'They are not carrying enough cash to bother with.' };
  if (now - (b.pv.hit || 0) < CFG.immuneMs) return { ok: false, why: 'They were just robbed. Leave them alone.' };
  if (now - (a.pv.last || 0) < CFG.robberCooldownMs) return { ok: false, why: 'Lie low for a while before your next robbery.' };
  if ((a.pv.day === ctx.day ? a.pv.n : 0) >= CFG.dailyMax) return { ok: false, why: 'You have robbed enough people today.' };
  if (now - ((a.pv.by || {})[b.userId] || 0) < 24 * 3600 * 1000) return { ok: false, why: 'You already robbed them today.' };
  return { ok: true };
}

// Odds of the robbery succeeding.
export function odds(attack, defence, zoneScore, hour) {
  let o = 0.45 + (attack - defence) / 150;
  o *= 1 - Math.max(0, Math.min(100, zoneScore || 0)) / 250;
  if (night(hour)) o += 0.05;
  return Math.max(0.1, Math.min(0.85, o));
}
// Roll it. Returns { win, amount, hurtRobber, hurtVictim }.
export function resolve(victimCash, attack, defence, zoneScore, hour, rand = Math.random) {
  const o = odds(attack, defence, zoneScore, hour);
  if (rand() < o) { const amount = Math.min(victimCash, takeAmount(victimCash)); return { win: true, amount, hurtRobber: 0, hurtVictim: CFG.winHurtVictim, odds: o }; }
  return { win: false, amount: 0, hurtRobber: CFG.failHurt, hurtVictim: 0, odds: o };
}
export function record(pvA, pvB, victimId, now, day) {
  pvA.last = now; pvA.n = pvA.day === day ? pvA.n + 1 : 1; pvA.day = day; pvA.by[victimId] = now;
  const keys = Object.keys(pvA.by); if (keys.length > 30) { keys.sort((x, y) => pvA.by[x] - pvA.by[y]); for (const k of keys.slice(0, keys.length - 30)) delete pvA.by[k]; }
  if (pvB) pvB.hit = now;
}
