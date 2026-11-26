// Adulthood: the shared Transport & Delivery career. Rules only (no network, no database).
// Taxi and Delivery stay two separate apps with their own level, rating and earnings.
// This file is the one driver profile behind both: a career tier, a shared reputation, job history and earnings.
// Basic jobs are open to everyone; the tier unlocks advanced jobs and a small pay bonus on every job.

export const TIERS = [
  { n: 0, name: 'Rookie', jobs: 0, rep: 0 },
  { n: 1, name: 'Driver', jobs: 10, rep: 0 },
  { n: 2, name: 'Professional', jobs: 30, rep: 3.8 },
  { n: 3, name: 'Expert', jobs: 80, rep: 4.2 },
];
export const REP_MIN_RATED = 5;          // the reputation rule only counts once you have 5 rated jobs
export const HISTORY_MAX = 20;
export const DAYS_MAX = 7;
const r1 = (x) => Math.round(x * 10) / 10;

export const jobsDone = (st) => Math.floor((st.fares || 0) + (st.deliv || 0));
export const ratedJobs = (st) => Math.floor((st.rateN || 0) + (st.drateN || 0));
export const reputation = (st) => { const n = ratedJobs(st); return n ? r1(((st.rateSum || 0) + (st.drateSum || 0)) / n) : 0; };
const meets = (t, st) => jobsDone(st) >= t.jobs && (ratedJobs(st) < REP_MIN_RATED || reputation(st) >= t.rep);
export function tierOf(st) { let best = 0; for (const t of TIERS) if (meets(t, st)) best = t.n; else break; return best; }
export const payBonus = (tier) => 1 + 0.02 * tier;      // +2% per tier on every taxi fare and delivery
export const roundPay = (n) => Math.round(n / 100) * 100;
export const stars = (left, total) => (left >= total * 0.5 ? 5 : left >= total * 0.2 ? 4 : 3);

// What the next tier needs, in words.
export function nextNeed(st) {
  const cur = tierOf(st), t = TIERS[cur + 1];
  if (!t) return null;
  const parts = [];
  if (jobsDone(st) < t.jobs) parts.push(`${t.jobs - jobsDone(st)} more jobs`);
  if (t.rep && ratedJobs(st) >= REP_MIN_RATED && reputation(st) < t.rep) parts.push(`reputation ${t.rep} ★ (yours is ${reputation(st)})`);
  return { name: t.name, jobs: t.jobs, rep: t.rep, text: parts.join(' and ') || 'Keep going' };
}

// ---------- history stored on the player's progress: prog.cj (last jobs) and prog.ce (earnings per day) ----------
export const emptyCareer = () => ({ cj: [], ce: {} });
export function parseCareer(raw, d) {
  d.cj = Array.isArray(raw && raw.cj) ? raw.cj.filter((x) => x && (x.a === 'taxi' || x.a === 'delivery') && Number.isFinite(x.pay)).slice(-HISTORY_MAX)
    .map((x) => ({ t: Number.isFinite(x.t) ? x.t : 0, a: x.a, k: typeof x.k === 'string' ? x.k.slice(0, 12) : '', pay: Math.max(0, Math.min(1e9, x.pay)), s: Math.max(0, Math.min(5, Math.floor(x.s) || 0)) })) : [];
  d.ce = {};
  if (raw && raw.ce && typeof raw.ce === 'object') for (const k of Object.keys(raw.ce).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort().slice(-DAYS_MAX)) if (Number.isFinite(raw.ce[k])) d.ce[k] = Math.max(0, Math.min(1e12, raw.ce[k]));
}
export function recordJob(prog, job, day, now) {
  prog.cj.push({ t: now, a: job.a, k: job.k, pay: job.pay, s: job.s });
  while (prog.cj.length > HISTORY_MAX) prog.cj.shift();
  prog.ce[day] = (prog.ce[day] || 0) + job.pay;
  for (const k of Object.keys(prog.ce).sort().slice(0, -DAYS_MAX)) delete prog.ce[k];
}

// The shared profile the two apps show.
export function careerView(prog, vehicleTier) {
  const st = prog.st, tier = tierOf(st), T = TIERS[tier];
  return {
    tier, name: T.name, jobs: jobsDone(st), rep: reputation(st), rated: ratedJobs(st), bonus: Math.round((payBonus(tier) - 1) * 100),
    earned: Math.floor((st.taxiM || 0) + (st.delM || 0)), next: nextNeed(st), vehicle: vehicleTier || '',
    history: prog.cj.slice().reverse(), days: Object.entries(prog.ce).map(([day, amt]) => ({ day, amt })),
  };
}
