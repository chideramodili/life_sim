// Property security and neighbourhood security. Pure rules, no sockets (see index.js for the requests).
// A house's Security Rating (0-100) is worked out from what is really installed AND still working, never from how rich the owner is.
export const DAY_MS = 24 * 3600 * 1000;
export const CATEGORIES = [[80, 'Very high'], [60, 'High'], [35, 'Moderate'], [0, 'Low']];
export const categoryOf = (score) => { for (const [from, name] of CATEGORIES) if (score >= from) return name; return 'Low'; };

// Equipment is bought level by level. pts = rating points at each level, up = running cost per day (0 = none).
export const ITEMS = {
  door:     { label: 'Reinforced door',  icon: '🚪', price: [40000, 90000, 180000],  pts: [5, 10, 15],  up: [0, 0, 0],          needs: false, text: 'Harder to force open.' },
  gate:     { label: 'Security gate',    icon: '🛑', price: [60000, 130000, 250000], pts: [3, 6, 10],   up: [0, 0, 0],          needs: false, text: 'Keeps strangers off the property.' },
  cctv:     { label: 'CCTV cameras',     icon: '📹', price: [50000, 120000, 260000], pts: [4, 8, 12],   up: [1500, 3000, 5000], needs: true,  text: 'Detects and records. It does not stop a robbery by itself.' },
  alarm:    { label: 'Alarm system',     icon: '🚨', price: [45000, 110000, 240000], pts: [4, 8, 12],   up: [1000, 2000, 3500], needs: true,  text: 'Alerts you, your guards and the police.' },
  light:    { label: 'Security lighting', icon: '💡', price: [25000, 70000],         pts: [3, 6],       up: [500, 1000],        needs: true,  text: 'Fewer dark corners outside.' },
  response: { label: 'Emergency response', icon: '🚓', price: [100000, 300000],      pts: [5, 10],      up: [3000, 8000],       needs: true,  text: 'Faster help. Never instant.' },
};
export const ITEM_IDS = Object.keys(ITEMS);
// Guards: salary per day, rating points each. Total guard points are capped.
export const GUARDS = [
  { id: 0, label: 'Basic guard',    pay: 3000,  pts: 6,  text: 'Watches the property.' },
  { id: 1, label: 'Trained guard',  pay: 7000,  pts: 10, text: 'Notices trouble sooner and responds better.' },
  { id: 2, label: 'Advanced guard', pay: 15000, pts: 15, text: 'Can step in to stop an intruder.' },
  { id: 3, label: 'Elite guard',    pay: 30000, pts: 20, text: 'Top protection and emergency response.' },
];
export const SHIFTS = [{ id: 0, label: 'Day (6am-6pm)', mult: 1 }, { id: 1, label: 'Night (6pm-6am)', mult: 1 }, { id: 2, label: 'Around the clock', mult: 1.8 }];
export const MAX_GUARDS = 4;
const GUARD_CAP = 35;
export const PAY_DAYS = [1, 3, 7];
export const HIRE_DAYS = 3;                         // a new guard is paid 3 days up front

export const emptySec = () => ({ door: 0, gate: 0, cctv: 0, alarm: 0, light: 0, response: 0, upTo: 0, guards: [], auto: true });
export function cleanSec(o) {
  const s = emptySec(); if (!o || typeof o !== 'object') return s;
  for (const k of ITEM_IDS) s[k] = Number.isInteger(o[k]) ? Math.max(0, Math.min(ITEMS[k].price.length, o[k])) : 0;
  s.upTo = Number.isFinite(o.upTo) ? Math.max(0, o.upTo) : 0;
  s.auto = o.auto !== false;
  if (Array.isArray(o.guards)) for (const g of o.guards.slice(0, MAX_GUARDS)) if (g && Number.isInteger(g.t) && g.t >= 0 && g.t < GUARDS.length) s.guards.push({ t: g.t, sh: Number.isInteger(g.sh) && g.sh >= 0 && g.sh <= 2 ? g.sh : 2, until: Number.isFinite(g.until) ? g.until : 0 });
  return s;
}
export const isEmpty = (s) => !s || (ITEM_IDS.every((k) => !s[k]) && !s.guards.length);
export const salaryOf = (g) => Math.round(GUARDS[g.t].pay * SHIFTS[g.sh].mult);
export const upkeepPerDay = (s) => ITEM_IDS.reduce((t, k) => t + (s[k] ? ITEMS[k].up[s[k] - 1] : 0), 0);
export const guardsPerDay = (s) => s.guards.reduce((t, g) => t + salaryOf(g), 0);
const onDuty = (g, hour) => g.sh === 2 || (g.sh === 0 ? hour >= 6 && hour < 18 : hour >= 18 || hour < 6);

// Rating right now. Equipment that needs power or servicing only counts while the running costs are paid; guards only count while paid and on shift.
export function rating(s, now = Date.now(), hour = 12) {
  const powered = now < s.upTo, parts = {};
  let total = 0;
  for (const k of ITEM_IDS) {
    const lv = s[k]; if (!lv) { parts[k] = { lv: 0, on: false, pts: 0 }; continue; }
    const on = !ITEMS[k].needs || powered, pts = on ? ITEMS[k].pts[lv - 1] : 0;
    parts[k] = { lv, on, pts }; total += pts;
  }
  let gp = 0, paid = 0, onShift = 0;
  for (const g of s.guards) { if (now >= g.until) continue; paid++; if (onDuty(g, hour)) { onShift++; gp += GUARDS[g.t].pts; } }
  gp = Math.min(GUARD_CAP, gp); total += gp;
  return { score: Math.min(100, Math.round(total)), cat: categoryOf(Math.round(total)), parts, guardPts: gp, guardsPaid: paid, guardsOnDuty: onShift, powered };
}
export function costFor(s, days) { return (upkeepPerDay(s) + guardsPerDay(s)) * days; }
export function pay(s, days, now = Date.now()) {   // extend the running costs by `days`
  if (upkeepPerDay(s)) s.upTo = Math.max(now, s.upTo) + days * DAY_MS;
  for (const g of s.guards) g.until = Math.max(now, g.until) + days * DAY_MS;
}

// ---------- Neighbourhoods ----------
export const ZONE = 500;                                  // metres: the city is cut into 500 m security zones
const hash = (a, b, c) => { let h = Math.imul(a * 73856093 ^ b * 19349663 ^ c * 83492791, 2654435761) >>> 0; h ^= h >>> 15; return (Math.imul(h, 2246822519) >>> 0) / 4294967296; };
const hashStr = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; };
export const zoneOf = (x, z) => [Math.floor(x / ZONE), Math.floor(z / ZONE)];
export const zoneName = (i, j) => `Zone ${String.fromCharCode(65 + ((i % 26) + 26) % 26)}${((j % 100) + 100) % 100}`;
// Score of a zone: a steady base per zone, plus police nearby, plus the houses that are well protected, plus any event adjustment.
export function zoneScore(cityId, i, j, policeDoors, houseBonus = 0, adj = 0) {
  let s = 25 + hash(i, j, hashStr(cityId)) * 45;
  const cx = (i + 0.5) * ZONE, cz = (j + 0.5) * ZONE;
  let near = 0; for (const d of policeDoors) { const dd = Math.hypot(d.x - cx, d.z - cz); if (dd < 900) near = Math.max(near, 1 - dd / 900); }
  s += near * 25 + houseBonus + adj;
  return Math.max(0, Math.min(100, Math.round(s)));
}
// Chance of a street robbery in a zone, scaled 0-1 (very high security: rare; low: common). Used by the robbery system.
export const robberyChance = (score) => (score >= 80 ? 0.1 : score >= 60 ? 0.25 : score >= 35 ? 0.55 : 1);

// ---------- Automatic payment ----------
// Every day-worth is paid just before it runs out, so protection never lapses while the owner has money.
export const AUTO_WINDOW = 6 * 3600 * 1000;
// What is due right now: [{ what: 'power'|'guard', index, cost }]
export function dueNow(s, now = Date.now()) {
  const out = [];
  if (upkeepPerDay(s) && s.upTo - now < AUTO_WINDOW) out.push({ what: 'power', cost: upkeepPerDay(s) });
  s.guards.forEach((g, index) => { if (g.until - now < AUTO_WINDOW) out.push({ what: 'guard', index, cost: salaryOf(g) }); });
  return out;
}
export function payOne(s, d, now = Date.now()) {
  if (d.what === 'power') s.upTo = Math.max(now, s.upTo) + DAY_MS;
  else { const g = s.guards[d.index]; if (g) g.until = Math.max(now, g.until) + DAY_MS; }
}
