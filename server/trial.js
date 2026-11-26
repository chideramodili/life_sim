// Adulthood: solo time-trials. You race the clock on a fixed course; the time earns a medal. Rules only (no network, no database).
// The courses are the same for everyone in a city (built from a fixed seed), so a best time means something. A cash prize is paid only the
// first time you reach each medal on a course, so repeating a course cannot be used to farm money.
import { makeRoute } from './race.js';

export const COURSES = [
  { id: 'dash', name: 'Quick Dash', format: 'sprint', seed: 11 },
  { id: 'city', name: 'City Run', format: 'sprint', seed: 23 },
  { id: 'strip', name: 'Drag Strip', format: 'drag', seed: 37 },
];
export const COURSE_BY_ID = new Map(COURSES.map((c) => [c.id, c]));
export const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];
export const REWARD = [0, 3000, 8000, 20000];     // cash, once per course for each medal reached
export const TRIAL_XP = 20;                        // a little XP per finished run
export const MIN_GAP_SECONDS = 0;                  // (no cooldown: nothing to farm)

const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; };
const cache = new Map();
// The same course every time for a city (null when the city has no room for one).
export function courseRoute(layout, cityId, course) {
  const key = `${cityId}:${course.id}`;
  if (!cache.has(key)) cache.set(key, makeRoute(layout, course.format, seeded(course.seed + hash(cityId))));
  return cache.get(key);
}
export function routeLength(route) { let d = 0, prev = route.start; for (const c of route.cps) { d += Math.hypot(c.x - prev.x, c.z - prev.z); prev = c; } return d; }
// Medal times in milliseconds, from the length of the course.
export function parsOf(route) {
  const L = routeLength(route);
  return { gold: Math.round((L / 16 + 6) * 1000), silver: Math.round((L / 12 + 6) * 1000), bronze: Math.round((L / 9 + 8) * 1000) };
}
export const timeLimitMs = (pars) => pars.bronze * 2;
export const medalFor = (ms, pars) => (ms <= pars.gold ? 3 : ms <= pars.silver ? 2 : ms <= pars.bronze ? 1 : 0);
// Cash for the medals reached now that were not reached before.
export const rewardFor = (before, now) => { let sum = 0; for (let m = before + 1; m <= now; m++) sum += REWARD[m]; return sum; };
// Keeps only well-formed saved results.
export function parseTrials(raw) {
  let o = null; try { o = raw ? JSON.parse(raw) : null; } catch { o = null; }
  const out = {};
  if (o && typeof o === 'object') for (const c of COURSES) { const t = o[c.id]; if (t && Number.isFinite(t.best) && t.best > 0) out[c.id] = { best: Math.round(t.best), medal: Math.max(0, Math.min(3, Math.floor(Number(t.medal) || 0))) }; }
  return out;
}
