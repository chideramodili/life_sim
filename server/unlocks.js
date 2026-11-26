// Adulthood: shop unlock rules in one place. A shop item may carry a requirement; the server decides if a player meets it, and the phone
// shows locked items greyed out with what is needed. Requirements use what the game already tracks: player level, achievements, counters.
//   { level: 10 }                      reach level 10
//   { stat: 'races', n: 5 }            have done 5 of a counted thing (key from the progression stats)
//   { ach: 'a_shift50' }               have earned an achievement
//   { soon: true }                     not released yet ("Coming soon"): nobody can buy it
import { levelNow, ACHIEVEMENTS, UNLOCKS } from './progress.js';

const STAT_LABEL = { races: 'races', raceWins: 'race wins', deliv: 'deliveries', fares: 'taxi fares', shifts: 'work shifts', trips: 'trips', dates: 'dates', party: 'parties' };
const ACH_NAME = new Map(ACHIEVEMENTS.map((a) => [a.id, a.name]));
const unlockAt = (what) => (UNLOCKS.find((u) => u[1] === what) || [1])[0];   // the level the progression table gives for something

// What an item needs: one place that says who can buy what.
const CLOTHES = new Set(['outfit', 'top', 'jacket', 'bottom', 'shoes']);
const ACCESSORIES = new Set(['accessories', 'earrings', 'hat']);
export function styleReq(item, luxury) {
  const r = {};
  if (CLOTHES.has(item.k)) r.level = unlockAt('New clothing collection');
  if (ACCESSORIES.has(item.k)) r.level = unlockAt('Special character accessories');
  if (luxury) r.level = Math.max(r.level || 0, 10);
  if (item.k === 'tattoos') r.stat = { k: 'races', n: 5 };
  return Object.keys(r).length ? r : null;
}
export const vehicleReq = (level) => (level > 1 ? { level } : null);

// null when the player meets the requirement, else { kind: 'locked' | 'soon', text }.
export function lockOf(req, prog) {
  if (!req) return null;
  if (req.soon) return { kind: 'soon', text: 'Coming soon' };
  const miss = [];
  if (req.level && levelNow(prog) < req.level) miss.push(`Level ${req.level}`);
  if (req.stat && ((prog.st && prog.st[req.stat.k]) || 0) < req.stat.n) miss.push(`Finish ${req.stat.n} ${STAT_LABEL[req.stat.k] || req.stat.k}`);
  if (req.ach && !(prog.ach && prog.ach[req.ach])) miss.push(`Achievement: ${ACH_NAME.get(req.ach) || req.ach}`);
  return miss.length ? { kind: 'locked', text: miss.join(' and ') } : null;
}
