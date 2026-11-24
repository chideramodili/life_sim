// Random NPC street robbery. Pure rules: when it can happen, what it can take, how each response turns out.
import { robberyChance } from './security.js';

export const CFG = {
  tickMs: 20000,                    // how often the game rolls for each eligible player
  baseChance: 0.022,                // chance per roll before the area, time and player adjustments (about one incident every 15 min in a low-security area at night)
  cooldownMs: 15 * 60 * 1000,       // after one incident, no other for 15 minutes
  dailyMax: 5,                      // at most 5 incidents per player per day
  minLevel: Number(process.env.ROBBERY_MIN_LEVEL || 3),   // beginner protection
  graceMs: 3 * 60 * 1000,           // nothing in the first 3 minutes after you log in
  minCash: 2000,                    // a robber does not bother with less
  takeShare: 0.15,                  // takes 15% of pocket cash...
  takeCap: 15000,                   // ...but never more than this (whichever is lower)
  takeMin: 500,
  answerMs: 15000,                  // time to answer; no answer = you hand it over
};
export const CHOICES = ['cooperate', 'run', 'resist', 'call'];
export const night = (hour) => hour >= 20 || hour < 5;
export const callAvailable = (zoneScore) => zoneScore >= 35;      // help only comes where there is some security

export function eligible(p, now, ctx) {
  if (process.env.ROBBERY_OFF === '1') return false;
  if (p.room !== 'street' || p.rob || p.trip || p.shift || p.jailUntil > now || ctx.inRace || p.drive) return false;
  if (ctx.level < CFG.minLevel) return false;
  if (now - (p.joinedAt || 0) < CFG.graceMs && process.env.ROBBERY_FORCE !== '1') return false;
  if (p.cash < CFG.minCash) return false;
  if (now - (p.lastMove || 0) > 60000) return false;               // standing still / away from the keyboard
  if (process.env.ROBBERY_FORCE === '1') return true;
  if (now - (p.robLast || 0) < CFG.cooldownMs) return false;
  if ((p.robDay && p.robDay.d === ctx.day ? p.robDay.n : 0) >= CFG.dailyMax) return false;
  return true;
}
// Probability of an incident on one roll.
export function chance(zoneScore, hour, defenceRating) {
  if (process.env.ROBBERY_FORCE === '1') return 1;
  const timeMult = night(hour) ? 1.6 : 0.6;
  const deterrent = 1 - 0.3 * Math.min(1, defenceRating / 100);   // a strong-looking target is picked a little less often
  return CFG.baseChance * robberyChance(zoneScore) * timeMult * deterrent;
}
export const takeAmount = (cash) => Math.max(CFG.takeMin, Math.min(CFG.takeCap, Math.round(cash * CFG.takeShare)));

// Each response. Returns { win, text, lose, hurt }.
export function resolve(choice, p, ctx, rand = Math.random) {
  const amount = Math.min(p.cash, ctx.amount);
  if (choice === 'cooperate') return { win: false, lose: amount, hurt: 0, text: `You handed over ₦${amount}. The robber ran off.` };
  if (choice === 'run') {
    const odds = Math.max(0.1, Math.min(0.85, 0.2 + (ctx.stamina / 100) * 0.55 + (p.energy > 40 ? 0.1 : 0)));
    if (rand() < odds) return { win: true, lose: 0, hurt: 0, text: 'You sprinted away and lost him. You kept your cash.' };
    return { win: false, lose: amount, hurt: 5, text: `He caught you. You lost ₦${amount} and got shoved around.` };
  }
  if (choice === 'resist') {
    const threat = 0.25 + rand() * 0.35;                                  // every robber is a little different
    const odds = Math.max(0.1, Math.min(0.8, 0.1 + (ctx.defence / 100) * 0.65 - threat * 0.25 + 0.15));
    if (rand() < odds) return { win: true, lose: 0, hurt: 0, text: 'You fought back and the robber ran away. You kept your cash.' };
    return { win: false, lose: amount, hurt: 15, text: `You fought back but he overpowered you. You lost ₦${amount} and got hurt.` };
  }
  if (choice === 'call') {
    if (!ctx.canCall) return { win: false, lose: amount, hurt: 0, text: `Nobody was close enough to help. You lost ₦${amount}.` };
    const odds = Math.max(0.2, Math.min(0.8, 0.15 + (ctx.zoneScore / 100) * 0.65));
    if (rand() < odds) return { win: true, lose: 0, hurt: 0, text: 'You shouted for help. People and a patrol came running and the robber fled.' };
    return { win: false, lose: amount, hurt: 0, text: `Help came too late. You lost ₦${amount}.` };
  }
  return { win: false, lose: amount, hurt: 0, text: `You lost ₦${amount}.` };
}
