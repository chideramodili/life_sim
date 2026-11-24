// Physical attributes and the Personal Defence Rating. Pure rules, no sockets.
// Strength, stamina, combat training and defensive skills are trained (0-100). Experience follows the player level.
export const ATTR_IDS = ['strength', 'stamina', 'combat', 'defence', 'experience'];
export const ATTR_LABEL = { strength: 'Strength', stamina: 'Stamina', combat: 'Combat training', defence: 'Defensive skills', experience: 'Experience' };
const DEFAULT_W = { strength: 0.3, stamina: 0.2, combat: 0.2, defence: 0.2, experience: 0.1 };
function weights() {
  try { const w = JSON.parse(process.env.PDR_WEIGHTS || 'null'); if (w && ATTR_IDS.every((k) => Number.isFinite(w[k]) && w[k] >= 0)) return w; } catch { /* use default */ }
  return DEFAULT_W;
}
// Gym programs. gain = base points per session before the limits below.
export const PROGRAMS = {
  weights:  { label: 'Lift weights',  attr: 'strength', room: 'gym', cost: 400, energy: 12, gain: 1.8, text: 'Strength' },
  cardio:   { label: 'Cardio',        attr: 'stamina',  room: 'gym', cost: 300, energy: 14, gain: 1.8, text: 'Stamina' },
  boxing:   { label: 'Boxing class',  attr: 'combat',   room: 'gym', cost: 700, energy: 14, gain: 1.5, text: 'Combat training' },
  treadmill:{ label: 'Treadmill (at home)', attr: 'stamina', room: 'house', cost: 0, energy: 10, gain: 1.0, text: 'Stamina' },
  selfdef:  { label: 'Self-defence',  attr: 'defence',  room: 'gym', cost: 700, energy: 12, gain: 1.5, text: 'Defensive skills' },
};
export const PROGRAM_IDS = Object.keys(PROGRAMS);
export const COOLDOWN_MS = Number(process.env.TRAIN_COOLDOWN_MS || 20000);   // between two sessions of the same program
export const DAILY_SESSIONS = 5;                                             // full-value sessions per program per day, then nothing until tomorrow
export const dayKey = (now = Date.now()) => Math.floor((now + 3600000) / 86400000);   // Lagos day

export function parseAttrs(raw) {
  let o = {}; try { o = JSON.parse(raw || '{}') || {}; } catch { o = {}; }
  const out = { day: Number.isFinite(o.day) ? o.day : 0, n: {} };
  for (const k of ATTR_IDS) out[k] = k === 'experience' ? 0 : Math.max(0, Math.min(100, Number(o[k]) || 0));
  for (const id of PROGRAM_IDS) out.n[id] = o.n && Number.isFinite(o.n[id]) ? Math.max(0, Math.min(DAILY_SESSIONS, Math.floor(o.n[id]))) : 0;
  return out;
}
export const attrValue = (a, level, k) => (k === 'experience' ? Math.max(0, Math.min(100, level)) : a[k]);
export function defenceRating(a, level) {
  const w = weights(); let t = 0, ws = 0;
  for (const k of ATTR_IDS) { t += attrValue(a, level, k) * w[k]; ws += w[k]; }
  return Math.round(ws ? t / ws : 0);
}
// One session. Returns { ok, gain, left } or { ok:false, why }. Mutates a.
export function train(a, id, now = Date.now(), cd) {
  const pr = PROGRAMS[id]; if (!pr) return { ok: false, why: 'Unknown training.' };
  const today = dayKey(now);
  if (a.day !== today) { a.day = today; for (const k of PROGRAM_IDS) a.n[k] = 0; }
  if (cd && cd[id] && now - cd[id] < COOLDOWN_MS) return { ok: false, why: 'Rest a moment before the next set.' };
  const done = a.n[id];
  if (done >= DAILY_SESSIONS) return { ok: false, why: `You have trained enough ${pr.text.toLowerCase()} today. Come back tomorrow.` };
  const cur = a[pr.attr];
  // Diminishing returns: each session today is worth less, and so is each point you already have.
  const gain = Math.round(pr.gain * (1 - done * 0.15) * Math.max(0.15, 1 - cur / 110) * 100) / 100;
  a.n[id] = done + 1;
  a[pr.attr] = Math.min(100, Math.round((cur + gain) * 100) / 100);
  if (cd) cd[id] = now;
  return { ok: true, gain, left: DAILY_SESSIONS - a.n[id] };
}
export function attrsInfo(a, level) {
  const today = dayKey();
  return {
    list: ATTR_IDS.map((k) => ({ id: k, label: ATTR_LABEL[k], v: Math.round(attrValue(a, level, k) * 10) / 10 })),
    rating: defenceRating(a, level),
    programs: PROGRAM_IDS.map((id) => ({ id, label: PROGRAMS[id].label, attr: PROGRAMS[id].text, cost: PROGRAMS[id].cost, energy: PROGRAMS[id].energy, left: DAILY_SESSIONS - (a.day === today ? a.n[id] : 0) })),
  };
}
