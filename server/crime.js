// Adulthood: crime foundation. Pure rules (no network, no database): crime records, evidence and wanted levels 0-5.
// Every crime goes in your record. How wanted you become depends on how serious the crime was AND on how much evidence it left:
// a police officer who saw it, a witness, a security guard, or a CCTV camera (CCTV and guards come from the area's security score).
// Evidence fades with time, so your wanted level falls back to 0 if you keep your head down. Phase 7 (the police system) will act on it.

export const CRIMES = {
  speeding: { label: 'Speeding', sev: 1 },
  redlight: { label: 'Running a red light', sev: 1 },
  theft: { label: 'Theft at the Market', sev: 2 },
  assault: { label: 'Assault', sev: 3 },
  hitrun: { label: 'Hit and run', sev: 3 },
  evading: { label: 'Evading police', sev: 3 },
  robbery: { label: 'Robbery', sev: 4 },
};
const BASE_PTS = [0, 6, 12, 20, 32, 48];                 // by severity 1..5
export const STARS_AT = [0, 8, 20, 40, 65, 95];          // heat needed for wanted level 0..5
export const EVIDENCE_CAP = 1.5;                         // more witnesses than this do not make it worse
export const FADE_MIN = (sev) => 4 + sev * 4;            // minutes the evidence lasts: 8 min for speeding ... 20 min for robbery
export const REC_MAX = 30, EV_MAX = 40;
export const SRC = {
  police: { w: 1.0, text: 'seen by police' },
  cctv: { w: 0.8, text: 'caught on CCTV' },
  guard: { w: 0.7, text: 'reported by a guard' },
  witness: { w: 0.6, text: 'seen by a witness' },
};
export const wantedLevel = (heat) => { let l = 0; for (let i = 1; i < STARS_AT.length; i++) if (heat >= STARS_AT[i]) l = i; return l; };

import { emptyPv, parsePv } from './pvp.js';
export const emptyCrime = () => ({ rec: [], ev: [], tot: {}, pv: emptyPv() });
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
export function parseCrime(raw) {
  let o = raw;
  if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch { o = null; } }
  const d = emptyCrime();
  if (!o || typeof o !== 'object') return d;
  if (Array.isArray(o.rec)) d.rec = o.rec.filter((r) => r && CRIMES[r.c]).slice(-REC_MAX).map((r) => ({ c: r.c, t: num(r.t, 0, 1e15), src: Array.isArray(r.src) ? r.src.filter((s) => SRC[s]).slice(0, 4) : [], pts: num(r.pts, 0, 1000) }));
  if (Array.isArray(o.ev)) d.ev = o.ev.filter((e) => e && CRIMES[e.c]).slice(-EV_MAX).map((e) => ({ c: e.c, pts: num(e.pts, 0, 1000), exp: num(e.exp, 0, 1e15), src: Array.isArray(e.src) ? e.src.filter((s) => SRC[s]).slice(0, 4) : [] }));
  if (o.tot && typeof o.tot === 'object') for (const k of Object.keys(CRIMES)) if (o.tot[k]) d.tot[k] = Math.floor(num(o.tot[k], 0, 1e6));
  d.pv = parsePv(o.pv);
  return d;
}

// Which evidence did this crime leave? ctx: { police: seen by a police officer, zone: area security score 0-100, night, guards: a guard is on the property }.
export function gatherEvidence(ctx, rand = Math.random) {
  const src = [];
  if (ctx.police) src.push('police');
  const zone = Math.max(0, Math.min(100, ctx.zone || 0));
  if (zone >= 35 && rand() < 0.2 + zone / 150) src.push('cctv');
  if ((ctx.guards || zone >= 60) && rand() < 0.5) src.push('guard');
  if (ctx.victim || rand() < (ctx.night ? 0.3 : 0.55)) src.push('witness');   // a victim always saw it
  return src;
}
export const evidenceMult = (src) => Math.min(EVIDENCE_CAP, src.reduce((s, k) => s + SRC[k].w, 0));
export const pointsFor = (crime, src) => Math.round(BASE_PTS[CRIMES[crime].sev] * evidenceMult(src) * 10) / 10;

export function prune(st, now) { st.ev = st.ev.filter((e) => e.exp > now); }
export function heat(st, now) { return st.ev.reduce((s, e) => (e.exp > now ? s + e.pts : s), 0); }
export const levelOf = (st, now) => wantedLevel(heat(st, now));

// Add a crime to the record. Always recorded; only crimes with evidence raise heat.
export function commit(st, crime, now, ctx, rand = Math.random) {
  if (!CRIMES[crime]) return null;
  prune(st, now);
  const before = wantedLevel(heat(st, now));
  const src = gatherEvidence(ctx || {}, rand), pts = pointsFor(crime, src);
  st.rec.push({ c: crime, t: now, src, pts });
  while (st.rec.length > REC_MAX) st.rec.shift();
  st.tot[crime] = (st.tot[crime] || 0) + 1;
  if (pts > 0) { st.ev.push({ c: crime, pts, exp: now + FADE_MIN(CRIMES[crime].sev) * 60000, src }); while (st.ev.length > EV_MAX) st.ev.shift(); }
  return { src, pts, before, after: wantedLevel(heat(st, now)) };
}
// Lower the heat by a fraction (0-1): every piece of evidence loses that share of its points.
export function coolDown(st, frac) { for (const e of st.ev) e.pts = Math.round(e.pts * (1 - Math.max(0, Math.min(1, frac))) * 10) / 10; st.ev = st.ev.filter((e) => e.pts > 0); }
// Serving a sentence wipes the evidence (the record stays).
export function clearEvidence(st) { const had = st.ev.length > 0; st.ev = []; return had; }

export function view(st, now) {
  prune(st, now);
  const h = heat(st, now), level = wantedLevel(h);
  return {
    level, heat: Math.round(h), searching: level >= 2, next: level >= 5 ? null : STARS_AT[level + 1],
    evidence: st.ev.map((e) => ({ label: CRIMES[e.c].label, src: e.src.map((s) => SRC[s].text), minsLeft: Math.max(1, Math.ceil((e.exp - now) / 60000)) })).reverse(),
    record: st.rec.slice(-8).reverse().map((r) => ({ label: CRIMES[r.c].label, sev: CRIMES[r.c].sev, t: r.t, src: r.src.map((s) => SRC[s].text) })),
    total: Object.values(st.tot).reduce((a, b) => a + b, 0),
  };
}
