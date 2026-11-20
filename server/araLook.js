// Adulthood: the 3D character ("Ara") a player can choose. The browser sends the settings; here they are checked and cleaned,
// so nobody can store anything but known options and numbers. Premium items need to be owned (right now: the player must be a subscriber, vip > 0,
// until the real store exists; then this is the one place to check ownership).
import { CAT, START, premiumUsed } from './araCatalog.js';

const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 1000) / 1000)) : d);
const HEX = /^#[0-9a-fA-F]{6}$/;
const idOf = (k, v, d) => (typeof v === 'string' && CAT[k].some((x) => x.id === v) ? v : d);

export function cleanAra(v) {
  if (!v || typeof v !== 'object') return null;
  const p = { ...START, modifiers: {}, accessories: [], tattoos: [] };
  p.name = 'Player';
  if (typeof v.beardColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.beardColor)) p.beardColor = v.beardColor;
  p.ageYears = Math.round(num(v.ageYears, 18, 90, 25));
  for (const k of ['gender', 'height', 'weight', 'muscle', 'proportions', 'african', 'asian', 'caucasian']) p[k] = num(v[k], 0, 1, START[k]);
  p.skin = typeof v.skin === 'string' && HEX.test(v.skin) ? v.skin : 'auto';
  p.hairColor = typeof v.hairColor === 'string' && HEX.test(v.hairColor) ? v.hairColor : undefined;
  if (p.hairColor === undefined) delete p.hairColor;
  for (const k of ['hair', 'facialHair', 'outfit', 'top', 'jacket', 'bottom', 'shoes', 'hat', 'earrings', 'eyes', 'eyebrows']) {
    const id = idOf(k, v[k], undefined);
    if (id !== undefined) p[k] = id; else if (START[k] !== undefined) p[k] = START[k]; else delete p[k];
  }
  for (const [k, list] of [['accessories', CAT.accessories], ['tattoos', CAT.tattoos]]) {
    const out = [];
    for (const id of Array.isArray(v[k]) ? v[k] : []) if (typeof id === 'string' && list.some((x) => x.id === id) && !out.includes(id) && out.length < 10) out.push(id);
    p[k] = out;
  }
  if (v.modifiers && typeof v.modifiers === 'object') {
    let n = 0;
    for (const [id, val] of Object.entries(v.modifiers)) { if (n >= 80) break; if (/^[a-z0-9_]{1,48}$/i.test(id) && Number.isFinite(val)) { p.modifiers[id] = num(val, -1, 1, 0); n++; } }
  }
  p.detail = 'low';
  return p;
}

export const araPremium = (p) => premiumUsed(p);
