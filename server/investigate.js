// Adulthood: police investigations, pursuits and arrests. Pure rules (no network, no database).
// Phase 5 (crime.js) decides how wanted you are. This decides what the police do about it:
//  - level 1: they only ask around. Level 2+: they investigate and can find you on the street.
//  - on foot, an officer closes in and you choose: surrender, run, or bribe. Driving, a real chase starts (existing chase system).
//  - an arrest turns the crimes behind your evidence into fines and a spell in the cells; the evidence is then cleared.
import { CRIMES } from './crime.js';

export const CFG = {
  tickMs: 20000,                      // how often the police roll for each wanted player
  minLevel: 2,                        // below this they only ask around
  find: [0, 0, 0.07, 0.13, 0.22, 0.35],   // chance per roll to find you, by wanted level
  graceMs: 90 * 1000,                 // after a pursuit ends, no new one for 90 s
  answerMs: 12000,                    // time to answer an officer; no answer = you surrender
  bribeMaxLevel: 4,                   // a 5-star case cannot be bought off
  bribePerLevel: 3000,
  runCool: 0.5,                       // a successful escape removes half of your heat
};
export const night = (hour) => hour >= 20 || hour < 5;

// Chance this roll finds a wanted player on foot. Secure areas (patrols, CCTV) make it likelier; night makes it a little harder.
export function findChance(level, zone, hour, standingStill = false) {
  if (process.env.POLICE_FIND !== undefined) return Number(process.env.POLICE_FIND);
  if (level < CFG.minLevel) return 0;
  const base = CFG.find[Math.min(5, level)];
  const area = 0.6 + Math.max(0, Math.min(100, zone || 0)) / 100 * 0.9;
  return Math.min(0.9, base * area * (night(hour) ? 0.8 : 1) * (standingStill ? 1.2 : 1));
}
export const bribeCost = (level) => CFG.bribePerLevel * level;
export const canBribe = (level) => level <= CFG.bribeMaxLevel;

// Can the police start something with this player right now?
export function eligible(p, now, level) {
  if (process.env.POLICE_OFF === '1') return false;
  if (level < CFG.minLevel) return false;
  if (p.room !== 'street' || p.jailed || p.trip || p.pursuit) return false;
  if (now - (p.pursuitLast || 0) < CFG.graceMs) return false;
  return true;
}

// Which crimes does the evidence point to? Distinct crime ids, most serious first.
export function chargesOf(st, now) {
  const seen = new Set();
  for (const e of st.ev) if (e.exp > now && CRIMES[e.c]) seen.add(e.c);
  return [...seen].sort((a, b) => CRIMES[b].sev - CRIMES[a].sev);
}
// Sentence in seconds for an arrest: the longest charge, a little more for every extra charge and for the wanted level.
export function sentence(baseJails, level, mult = 1) {
  const top = baseJails.length ? Math.max(...baseJails) : 45;
  return Math.round((top + 15 * (baseJails.length - 1 > 0 ? baseJails.length - 1 : 0) + 10 * level) * mult);
}

// Each answer to the officer. Returns { free, text, mult (sentence multiplier if arrested), cool (heat removed 0-1), clear (all evidence gone), pay }.
export function resolve(choice, ctx, rand = Math.random) {
  const { level, stamina = 0, cash = 0 } = ctx;
  if (choice === 'run') {
    const odds = Math.max(0.1, Math.min(0.8, 0.55 + stamina / 200 - 0.08 * level));
    if (rand() < odds) return { free: true, cool: CFG.runCool, text: 'You ducked down an alley and lost the officer. The heat is still on, but lower.' };
    return { free: false, mult: 1.5, text: 'You ran but the officer caught you. Running made it worse.' };
  }
  if (choice === 'bribe') {
    const cost = bribeCost(level);
    if (!canBribe(level)) return { free: false, mult: 1.5, text: 'This case is too big. The officer refused your money and arrested you.' };
    if (cash < cost) return { free: false, mult: 1, text: `You did not have ₦${cost.toLocaleString('en-NG')} to offer. You were arrested.` };
    const odds = 0.65 - 0.1 * (level - 1);
    if (rand() < odds) return { free: true, clear: true, pay: cost, text: `The officer took ₦${cost.toLocaleString('en-NG')} and looked the other way. Your case has gone quiet.` };
    return { free: false, mult: 1.5, pay: cost, text: `The officer took ₦${cost.toLocaleString('en-NG')} and arrested you anyway.` };
  }
  return { free: false, mult: 0.75, text: 'You surrendered quietly. The officer put in a good word.' };   // surrender / no answer
}

// A hired driver in a chase (you are in the car). Returns 'escape', 'caught' or (only at 5 stars) 'bolt': the driver panics and runs.
// Skill comes from the car's upgrades; the wanted level and a secure area (patrols, CCTV) work against it.
export function driverChase(ctx, rand = Math.random) {
  const { level, zone = 0, engine = 0, trans = 0, tires = 0, brakes = 0 } = ctx;
  let skill = 0.55 + 0.06 * engine + 0.04 * trans + 0.04 * tires + 0.03 * brakes - 0.09 * level - Math.max(0, Math.min(100, zone)) / 400;
  skill = Math.max(0.1, Math.min(0.85, skill));
  if (level >= 5 && rand() < 0.12) return 'bolt';
  return rand() < skill ? 'escape' : 'caught';
}
