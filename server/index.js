// Adulthood: game server. Accounts, rooms, needs, story, chat, work, player themes, the shared clock,
// opening hours, city events, rent and bills, a personal Home, and serving the built game.
// The server owns the truth (accounts, money, positions, trips) and saves it to a database.
// Browsers only send requests.
import { cleanAra, araPremium } from './araLook.js';
import { PREMIUM_ITEMS, PREMIUM_BY_KEY, premiumKeys } from './araCatalog.js';
import { createPay } from './pay.js';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadChapter, createEngine, parseState } from './story.js';
import { cleanText, allow } from './moderation.js';
import { createTraffic } from './traffic.js';
import { trafficLevel } from './world.js';
import { phaseAt, stateOf, junctionAt, axisOfHeading } from './signals.js';
import { VEH, topSpeed, crashOutcome, newDrive, stepSpeed, moveDrive, POLICE, newChase, chaseTick, lineOfSight } from './driving.js';
import { SPEED_LIMIT, PATROL_SEE, CHECK_REACH, CHECK_CHANCE, CHECK_COOLDOWN_MS, checkpointsOf, OFFENCES, STEAL, ARREST_JAIL_SEC, PATROL_EVERY_MS, PATROL_CHANCE, cleanFines, newFine, fineView, totalDue, overdueTotal, payFine, payOldestFirst, stealOutcome, wantedByPolice } from './police.js';
import { getCity, CITY, DOOR_REACH, routeBetween, pointOnRoute } from './city.js';
import { planFor, stepWork } from './workstyle.js';
import { restoreBackup, startBackups, finalBackup } from './backup.js';
import { speedFor, slide, findPath, roomBlockedFn, roomSolids } from './movement.js';
import * as MAPS from './district.js';
import * as REAL from './realcity.js';
import { createRealTraffic } from './realtraffic.js';
import { MOVE_FEE, CITIES, CITY_IDS, DEFAULT_CITY, isCity, parseCity, TICKETS, TICKET_IDS, ticketQuote, distanceBetween, HIGHWAY, neighbour, gateAt, arrivalFrom, placeName } from './cities.js';
import { landMult, lotPrice, SELL_TO_GAME, BUILDING_BACK, MARKET_FEE, isAsk, marketNet } from './land.js';
import { MAX_LOTS, SELL_LAND, BIZ_MAX_LEVEL, isAuto, autoStep as bizAutoStep, buildingValue, UPGRADE_COST, STOCK_CAP, KINDS, KIND_IDS, isKind, priceOf, validName, isOpen as bizOpenNow, newBiz, step as bizStep, buyStock, payStaff, hire as bizHire, doDuty, DUTIES, DUTY_IDS, dutyLeft, STAFF_WAGE, STAFF_MAX, STAFF_BOOST, HIRE_FEE } from './business.js';
import { LAPTOPS, LAPTOP_IDS, parseLaptop, laptopTier, buyLaptop, laptopWhy } from './laptops.js';
import { PHONES, PHONE_IDS, parsePhones, serializePhones, buyPhone, usePhone, hasCamera } from './phones.js';
import { newChess, chessMove, chessStatus, legalMoves, newTwentyOne, twentyOneAct, handValue, newWordRace, wordGuess, GAME_KINDS, WORD_ROUNDS } from './games.js';
import { MAX_FRIENDS, MAX_REQUESTS_OUT, DM_KEEP, DM_SHOW, PHONE_RE, NAME_RE, newPhone, phoneText, checkTransfer, transferLimits } from './friends.js';
import {
  DAY_MIN, REAL_MS_PER_DAY, timeText, gameMinutesFor, advanceClock, realMsPerGameMin, periodAt, DAY_CYCLE, PERIODS,
  isOpen, hoursText, minutesUntilClose,
  BILLS, BILL_IDS, parseBills, billStatus, tickBills, quote, applyPayment, consequences,
  EVENTS, EVENT_IDS, pickEvent, effectiveTravel,
} from './world.js';
import {
  SKILLS, SKILL_IDS, xpForLevel, MAX_LEVEL, parseSkills, levelOf, progressOf, studyRule, STUDY, PRACTICE, STUDY_MODES,
  JOBS, jobById, jobInCity, qualifies, JOB_MIN_REP, shiftMs, perkOf, INTERVIEW, needsInterview, startInterview, gradeInterview, STRESS, SICK, clampStress, burnoutNext, sickChance,
} from './skills.js';
import * as SEC from './security.js';
import * as ROB from './robbery.js';
import { PROGRAMS, train as trainAttr, parseAttrs, attrsInfo, defenceRating, dayKey } from './attrs.js';
import {
  VEHICLES, VEHICLE_IDS, parseVehicles, travelFor, NPCS, NPC_IDS, QUESTS, parseNet, relOf, relLabel, REL_MAX,
  peopleIn, present, topicVisible, pickTip, overheard,
  REP, repTier, clampRep, payBonus, relBonus,
} from './social.js';
import { STAFF, parseStaff, staffInfo, hire as hireStaff, fire as fireStaff, payWages, HOME_SLOWDOWN, DRIVER_ENERGY, lookOk } from './staff.js';
import {
  LOAN, CREDIT, parseBank, bankInfo, tickBank, openAccount, deposit, withdraw, takeLoan, payInstallment, payoffLoan, payDebt,
  garnish, addScore, addFlow,
} from './bank.js';
import { DATE_COST, DATE_LOVE, DATE_COOLDOWN, MARRY_LOVE, RING, WEDDING_GIFT, DIVORCE_FEE, ASK_SECONDS, DATE_FX, coupleView, canMarry, stageName } from './love.js';
import { PARTY_COST, PARTY_SECONDS, PARTY_RADIUS, PARTY_COOLDOWN_MS, GUEST_PAY, GUEST_CAP, TICK_FX, NAMES as PARTY_NAMES } from './party.js';
import * as REC from './recreation.js';
import * as HS from './house.js';
import { FORMATS, CLASSES, SPLITS, START_RADIUS, COUNTDOWN_SECONDS, CP_REACH as RACE_REACH, FINISH_WINDOW_SECONDS, LOBBY_SECONDS, MAX_SPEED, checkConfig, makeRoute, totalCheckpoints, targetOf, raceSeconds, payouts, classOk, stakeXp, MIN_ENTRY_FLOOR, MIN_ENTRY_CAP, MAX_PLAYERS, MAX_LAPS } from './race.js';
import { DAY_MS as RENT_DAY, RENT_MIN, RENT_MAX, MAX_DAYS as RENT_MAX_DAYS, MAX_TENANCIES, RENT_FEE, isRent, isDays, ownerNet as rentNet, startCost as rentStart, newLease, extend as rentExtendRule, parse as parseRent, stringify as rentText } from './rent.js';
import { UPGRADES, UP_IDS, UP_MAX, upgradeCost, upOf, upTotal, GARAGE_COST, GARAGE_SLOTS, LOT_SLOTS, LOT_FEE, VALET_FEE, ZONE_RADIUS, parseGarage, lotsFor, zoneAt, parkedIn, isParked } from './garage.js';
import { pickPeers, okSignal, CALL_RING_SECONDS } from './voice.js';
import { buildBoards } from './boards.js';
import { SPECIALS, SPECIAL_IDS, SPECIAL_SECONDS, CHEST_COUNT, CHEST_REACH, CHECKPOINTS, CP_REACH, CHEST_PAY, RALLY_PAY, RALLY_PRIZES, spreadPoints, SHOP, SHOP_ITEM } from './special.js';
import { FARE_KINDS, makeRequest, baseFare, stars as taxiStars, tipFor, taxiLevel, taxiNext, TAXI_REACH, REQUEST_SECONDS } from './taxi.js';
import * as CR from './crime.js';
import * as PVP from './pvp.js';
import * as INV from './investigate.js';
import { tierOf, careerView, recordJob, payBonus as careerBonus, roundPay, stars as jobStars, TIERS } from './career.js';
import { makeOffers, finalPay, courierLevel, NEXT_AT, REACH, KINDS as DELIV_KINDS } from './delivery.js';
import { record as progRecord, checkAch, progView, claim as progClaim, grandfather, levelNow, needVehicle, NEED_EXCLUSIVE_LOT, dayKey as progDay } from './progress.js';
import { legacyRefund } from './legacyFashion.js';
import { lockOf, vehicleReq } from './unlocks.js';
import { COURSES, COURSE_BY_ID, MEDALS, TRIAL_XP, courseRoute, routeLength, parsOf, timeLimitMs, medalFor, rewardFor, parseTrials } from './trial.js';
import { SELL_BACK, workSetup, centerOf, faceAngle, placedOf, LUXURY, homeSolids, parseHome, homeInfo, effectsOf, buyItem, recolorItem, sellItem, placeItem, putAway, paint, setLights } from './home.js';

// ---------- Settings ----------
const PORT = process.env.PORT || 8080;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*'; // set this to your real site before launch
let DB_FILE = process.env.DB_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'game.db');
const AUTH_LIMIT = Number(process.env.AUTH_LIMIT) || 10;          // wrong passwords or codes per IP per 15 minutes
const SIGNUP_LIMIT = Number(process.env.SIGNUP_LIMIT) || AUTH_LIMIT * 2; // new accounts per IP per 15 minutes
const SESSION_DAYS = 30;
const SAVE_EVERY_MS = 10000;
const NEEDS_TICK_MS = Number(process.env.NEEDS_TICK_MS) || 5000;   // how often needs are updated
const NEEDS_SPEED = Number(process.env.NEEDS_SPEED) || 1;          // 2 = needs drop twice as fast, 0.5 = half as fast
const ADMIN_KEY = process.env.ADMIN_KEY || '';                      // set this to read chat reports. Empty means the report list is off
const WORK_COOLDOWN_MS = process.env.WORK_COOLDOWN_MS !== undefined ? Number(process.env.WORK_COOLDOWN_MS) : 5 * 60 * 1000;
const WORK_ENERGY = 10;        // energy a shift costs
const WORK_MIN_ENERGY = 20;    // too tired to work below this
// The shared world clock. 1 game day = 1 real hour. CLOCK_SPEED=6 makes a game day 10 real minutes (good for demos).
const CLOCK_SPEED = Number(process.env.CLOCK_SPEED) || 1;
const START_CLOCK_MIN = 7 * 60;           // a brand new world starts on Day 1 (Monday) at 07:00
const IGNORE_HOURS = process.env.IGNORE_HOURS === '1'; // 1 = every venue is always open (for testing)
// City events: first one after EVENT_FIRST_MS, then one every 15 to 35 real minutes. Set EVENT_EVERY_MS to make them frequent.
const EVENT_EVERY_MS = Number(process.env.EVENT_EVERY_MS) || 0;
const EVENT_FIRST_MS = EVENT_EVERY_MS || 10 * 60 * 1000;
const CLOSE_GRACE_MS = Number(process.env.CLOSE_GRACE_MS || 25000); // after closing, you have this long to walk out before you are put outside
// INTERVIEW_SEED makes the questions repeatable, for tests only.
const INTERVIEW_RAND = process.env.INTERVIEW_SEED ? (() => { let s = Number(process.env.INTERVIEW_SEED) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })() : Math.random;
const INTERVIEWS_ON = process.env.INTERVIEWS !== '0'; // skilled jobs hold an interview first (INTERVIEWS=0 turns them off for the old tests)
const WARN_BEFORE_CLOSE_MS = 30000;      // "closes soon" appears 30 real seconds before closing time
const SICK_RISK = process.env.SICK_RISK_PER_MIN !== undefined ? Number(process.env.SICK_RISK_PER_MIN) : SICK.riskPerMin; // 1 = always catch a cold (testing)
const STUDY_COOLDOWN_MS = process.env.STUDY_COOLDOWN_MS !== undefined ? Number(process.env.STUDY_COOLDOWN_MS) : 3000;
const NPC_COOLDOWN_MS = process.env.NPC_COOLDOWN_MS !== undefined ? Number(process.env.NPC_COOLDOWN_MS) : 5 * 60 * 1000; // wait between repeat chats with the same person
const TIP_COOLDOWN_MS = process.env.TIP_COOLDOWN_MS !== undefined ? Number(process.env.TIP_COOLDOWN_MS) : 60 * 1000;
const CLOCK_TICK_MS = 1000;               // clock, bills, and events are checked once a second
const ACTION_COOLDOWN_MS = process.env.ACTION_COOLDOWN_MS !== undefined ? Number(process.env.ACTION_COOLDOWN_MS) : 1000;

const BOUNDS = 10;             // every room runs from -10 to 10 on x and z
const SPEED = 3;               // units per second
const TICK_MS = 50;            // 20 server ticks per second
const START_CASH = 5000;
const START_FOOD = 70;
const START_ROOM = 'plaza';
// New accounts begin in their own empty Home, so they learn it is theirs and can furnish it. (The tests set NEW_ACCOUNT_ROOM=plaza.)
const NEW_ACCOUNT_ROOM = process.env.NEW_ACCOUNT_ROOM || 'home';
const COLORS = ['#ff6b4a', '#ffc857', '#2ec4b6', '#3a86ff', '#ff4d8d', '#3ddc97'];

// Each room is a venue with its own player cap. Add more venues here.
// hours: null = always open. Times are game hours (a game day is one real hour). Past midnight: close is smaller than open.
// "solo" rooms (your Home) are private: every player gets their own copy.
const ROOMS = {
  plaza:  { name: 'Plaza',  color: '#4a3668', accent: '#ffc857', cap: 20, hours: null },
  district: { name: 'Real map', color: '#2f4a3a', accent: '#7ad7ff', cap: 40, hours: null, hidden: true },   // the walkable real-map area (Abuja, Enugu)
  gym:    { name: 'Gym',    color: '#2f5d62', accent: '#ff6b4a', cap: 12, hours: { open: 5, close: 23 } },
  market: { name: 'Market', color: '#6b4a2f', accent: '#3ddc97', cap: 20, hours: { open: 6, close: 20 } },
  jobs:   { name: 'Jobs Center', color: '#3b4a6b', accent: '#3a86ff', cap: 15, hours: { open: 7, close: 21 } },
  shop:   { name: 'Shop',        color: '#6b3b4f', accent: '#ff4d8d', cap: 15, hours: { open: 7, close: 22 } },
  library:  { name: 'Library',   color: '#3d4f3a', accent: '#f4d35e', cap: 15, hours: { open: 8, close: 20 } },
  pharmacy: { name: 'Pharmacy',  color: '#2d5a63', accent: '#8be0b0', cap: 10, hours: { open: 8, close: 21 } },
  garage: { name: 'Kanis Motors',  color: '#454552', accent: '#ff9f1c', cap: 10, hours: { open: 8, close: 19 } },
  club:   { name: 'Night Club',  color: '#2a1050', accent: '#c77dff', cap: 20, hours: { open: 20, close: 5 } },
  hotel:  { name: 'Grand Hotel', color: '#5a3b2e', accent: '#ffb347', cap: 20, hours: null },
  eventcenter: { name: 'Event Centre', color: '#2b3a67', accent: '#7ae0ff', cap: 30, hours: { open: 10, close: 23 } },
  depot:  { name: 'Delivery Depot', color: '#4a5a3a', accent: '#ffb02e', cap: 15, hours: { open: 6, close: 22 } },
  bank:   { name: 'Bank',        color: '#27493f', accent: '#f4d35e', cap: 10, hours: { open: 8, close: 18 } },
  boutique: { name: 'Boutique',  color: '#4a2f55', accent: '#ff7eb6', cap: 12, hours: { open: 10, close: 20 } },
  homestore: { name: 'Home Store', color: '#5a4a2f', accent: '#ff9f1c', cap: 12, hours: { open: 9, close: 19 } },
  biz:    { name: 'Business', color: '#4a3f33', accent: '#3ddc97', cap: 12, hours: null, hidden: true },
  friendhome: { name: "Friend's Home", color: '#5b4636', accent: '#8be0b0', cap: 99, hours: null, solo: true, hidden: true },
  police: { name: 'Police Station', color: '#34476b', accent: '#5aa0ff', cap: 25, hours: null },
  hospital: { name: 'Hospital',  color: '#3f6275', accent: '#ff5c5c', cap: 20, hours: null },
  airport: { name: 'Airport', color: '#3d4a5c', accent: '#7ad7ff', cap: 25, hours: null },
  terminal: { name: 'Central Terminal', color: '#5a5040', accent: '#ffc857', cap: 25, hours: null },
  home:   { name: 'Home',        color: '#5b4636', accent: '#8be0b0', cap: 1,  hours: null, solo: true },
  // The outdoor hub. Every building has a door on this street. It is long and thin (see boundsOf).
  street: { name: 'Main Street', color: '#3b3b40', accent: '#ffc857', cap: 40, hours: null, outdoor: true },
};
const HOME = 'home';

// How far a player can walk in each room. Interiors are 20x20. The city is big (see city.js) and has solid buildings.
// Every city is its own map with its own buildings, walls and traffic (see cities.js). Lagos is the first one.
const CITY_CTX = {};
const noTraffic = { cars: [], parked: [], bays: [], lanes: [], step: () => [], blocked: () => false, view: () => [], setLevel() {}, carAhead: () => null, copCars: () => [], HIT_MIN: 2.5 };
for (const id of CITY_IDS) {
  // A city with real map tiles is the real city; otherwise the old generated one
  const realLay = process.env.OLD_CITY === '1' ? null : REAL.layoutFor(id, CITIES[id].seed);
  if (realLay) { const hub = REAL.get(id); CITY_CTX[id] = { id, def: CITIES[id], real: true, half: hub.half, layout: realLay, walls: { blocked: hub.blocked }, checkpoints: [], traffic: createRealTraffic(hub, CITIES[id].seed) }; continue; }
  const g = getCity(CITIES[id].seed);
  CITY_CTX[id] = { id, def: CITIES[id], layout: g.city, walls: g.walls, checkpoints: checkpointsOf(g.city), traffic: createTraffic(g.city, g.walls.blocked, { brake: process.env.TRAFFIC_NO_BRAKE !== '1' }) };
}
const LAGOS = CITY_CTX[DEFAULT_CITY];
const ctxOf = (p) => CITY_CTX[p.city] || LAGOS;
const CITY_LAYOUT = LAGOS.layout; // houses and homes are in Lagos for now
const boundsOf = (id, city) => (id === 'street' ? (city && CITY_CTX[city] && CITY_CTX[city].real ? { bx: CITY_CTX[city].half - 2, bz: CITY_CTX[city].half - 2 } : { bx: CITY.bx, bz: CITY.bz }) : id === 'district' ? { bx: MAPS.HALF, bz: MAPS.HALF } : { bx: BOUNDS, bz: BOUNDS });
// Tap-to-walk paths: the old street is searched whole; a real city is far too big, so search a box around the trip.
const pathBox = (p, b, street, tx, tz, cell = 1) => {
  if (street && ctxOf(p).real) { const h = Math.min(260, Math.max(60, Math.hypot(tx - p.x, tz - p.z) / 2 + 50)); return { bx: h, bz: h, ox: (p.x + tx) / 2, oz: (p.z + tz) / 2, cell, limit: 40000 }; }
  return street ? { bx: b.bx, bz: b.bz, cell: 1 } : { bx: b.bx, bz: b.bz, cell: 0.5 };
};
// Where you appear on the street when nothing says otherwise: the old city's start, or the front of the real city's Plaza
const spawnOf = (cityId) => { const c = CITY_CTX[cityId] || LAGOS; if (!c.real || process.env.CITY_SPAWN) return CITY.spawn; const d = c.layout.doors.plaza || c.layout.doors.shop || { x: 0, z: 0 }; const a = d.ry || 0; return { x: d.x + Math.sin(a) * 2.5, z: d.z + Math.cos(a) * 2.5 }; };
const CITY_SPEED = 1.7;          // outdoors you walk briskly, because the city is big
const INSIDE_EXIT = { x: 0, z: 9.5 }; // the door out of every building, on its south wall
// Plots: every player has a house on a plot in a residential area. (With more players than plots, two players share the same spot. Homes are still private.)
const homeCtx = (p) => CITY_CTX[p.homeCity] || LAGOS; // the city your house is in
const plotOf = (p) => { const pl = homeCtx(p).layout.plots; return pl[p.plot % pl.length]; };
// Where is the door for this building, for this player? Your own house is on your own plot.
const doorFor = (p, id) => (id === HOME ? (p.city === p.homeCity ? plotOf(p).door : null) : ctxOf(p).layout.doors[id] || null);
const isVenueDoor = (id) => id === HOME || Object.hasOwn(CITY_LAYOUT.doors, id);

// Travel options: price in naira and trip time in seconds (placeholders).
const TRAVEL = {
  walk: { cost: 0,    seconds: 8 },
  bus:  { cost: 200,  seconds: 4 },
  taxi: { cost: 1500, seconds: 1 },
};

// The six needs. 100 is full. Toilet drops faster than the others.
const NEEDS = ['food', 'energy', 'fun', 'social', 'clean', 'toilet'];
const NEED_LABELS = { food: 'Food', energy: 'Energy', fun: 'Fun', social: 'Social', clean: 'Clean', toilet: 'Toilet' };
// Points lost per MINUTE while online (100 is full). Time to empty from full: food 100 min, energy 143,
// fun 80, social 125, clean 143, toilet 62. Change these numbers to tune the pace.
const DECAY_PER_MIN = { food: 1.0, energy: 0.7, fun: 1.25, social: 0.8, clean: 0.7, toilet: 1.6 };

// One action fixes one need. Prices and gains are placeholders to tune.
const ACTIONS = {
  eat:    { need: 'food',   label: 'Eat',    cost: 500, gain: 30 },
  // You sleep in your own bed. (SLEEP_ANYWHERE=1 is only for the tests.)
  sleep:  { need: 'energy', label: 'Sleep',  cost: 0,   gain: 40, ...(process.env.SLEEP_ANYWHERE ? {} : { onlyRoom: 'home' }) },
  play:   { need: 'fun',    label: 'Play',   cost: 200, gain: 30 },
  chat:   { need: 'social', label: 'Chat',   cost: 0,   gain: 25, needsCompany: true },
  shower: { need: 'clean',  label: 'Shower', cost: 0,   gain: 40 },
  toilet: { need: 'toilet', label: 'Go',     cost: 0,   gain: 60 },
  // Only works in one room. The game shows this button instead of Play while you are there.
  dance:  { need: 'fun',    label: 'Dance',  cost: 1000, gain: 50, onlyRoom: 'club' },
  // The Grand Hotel: a paid night away from home. The Event Centre: a ticket to whatever is on tonight.
  hotelsleep: { need: 'energy', label: 'Book a night', cost: 8000, gain: 65, onlyRoom: 'hotel' },
  event:  { need: 'fun',    label: 'Attend event', cost: 3000, gain: 60, onlyRoom: 'eventcenter' },
};
// Inside a house a player built (room 'biz' on a lot with a house and no business): what it has, and whether you own it.
// Owners can sleep, eat, wash, use the toilet and relax if the house has the right furniture; visitors (when it is open) can sleep over and use the toilet.
const HOUSE_NEEDS = { sleep: ['bed'], eat: ['fridge', 'stove', 'supplies'], shower: ['bath'], toilet: ['toilet'], play: ['tv', 'sofa', 'desk'] };
const HOUSE_NOUN = { bed: 'a bed', fridge: 'a fridge or a cooker', bath: 'a bath', toilet: 'a toilet', tv: 'a TV, sofa or desk' };
function houseUse(p) {
  if (p.room !== 'biz') return null;
  const rec = LOTS[p.city] && LOTS[p.city].get(p.bizLot);
  if (!rec || !rec.house || !rec.house.cfg || rec.biz) return null;
  return { rec, own: rec.owner === p.userId, kinds: new Set(((p.lv === 1 ? rec.house.cfg.up : p.lv === -1 ? rec.house.cfg.down : rec.house.cfg) || { furn: [] }).furn.map((f) => f.k)) };   // the furniture on the floor you are standing on
}
const GUEST_SLEEP_GAIN = 55;  // sleeping over at a friend's house (better than a bench, worse than your own bed)
const HOME_SLEEP_GAIN = 70;   // sleeping in your own bed (power on)
const NO_POWER_SLEEP_GAIN = 25;
const NO_POWER_SHOWER_GAIN = 15;

export const EYE_IDS = ['brown', 'hazel', 'green', 'blue', 'grey', 'amber'];
export const HAIR_IDS = ['brown', 'black', 'chestnut', 'auburn', 'ginger', 'blonde', 'grey', 'white'];
export const STYLE_IDS = ['original', 'bald', 'buzz', 'low', 'curls', 'afro', 'cornrows', 'braids', 'locs', 'knots', 'bun', 'ponytail', 'puffs'];
export const FACE_N = 7;   // face sliders (nose width/length, lips, mouth width, jaw, chin, face width), each -3..3
export const SKIN_COUNT = 12;   // 0 is the model's own tone, then lighter to darker tints
const cleanLook = (v, cur) => {
  const o = v && typeof v === 'object' ? v : {};
  return {
    body: o.body === 'woman' || o.body === 'man' ? o.body : cur.body,
    eyes: EYE_IDS.includes(o.eyes) ? o.eyes : cur.eyes,
    skin: Number.isInteger(o.skin) && o.skin >= 0 && o.skin < SKIN_COUNT ? o.skin : cur.skin,
    hair: HAIR_IDS.includes(o.hair) ? o.hair : cur.hair,
    style: STYLE_IDS.includes(o.style) ? o.style : cur.style || 'original',
    face: Array.isArray(o.face) && o.face.length === FACE_N && o.face.every((n) => Number.isInteger(n) && n >= -3 && n <= 3) ? o.face : (Array.isArray(cur.face) ? cur.face : new Array(FACE_N).fill(0)),
  };
};
// Second-generation bodies (Superhero male / female). Mirrors client/src/person2.js.
export const SKIN2_COUNT = 12;
export const EYES2_IDS = ['brown', 'hazel', 'green', 'blue', 'grey', 'amber'];
export const HAIRSTYLES2 = { m: ['none', 'buzzed', 'parted'], f: ['none', 'buzzedf', 'buns', 'long'] };
export const HAIRCOL2_IDS = ['black', 'darkbrown', 'brown', 'chestnut', 'auburn', 'ginger', 'blonde', 'grey', 'white'];
export const BEARDS2_IDS = ['none', 'beard'];
export const cleanLook2 = (v) => {
  const o = v && typeof v === 'object' ? v : {};
  const g = o.g === 'f' ? 'f' : 'm';
  const cl = (n) => (Number.isInteger(n) ? Math.max(-2, Math.min(2, n)) : 0);
  return {
    g,
    skin: Number.isInteger(o.skin) && o.skin >= 0 && o.skin < SKIN2_COUNT ? o.skin : 3,
    eyes: EYES2_IDS.includes(o.eyes) ? o.eyes : 'brown',
    hs: HAIRSTYLES2[g].includes(o.hs) ? o.hs : (g === 'f' ? 'long' : 'buzzed'),
    hc: HAIRCOL2_IDS.includes(o.hc) ? o.hc : 'black',
    bd: g === 'm' && BEARDS2_IDS.includes(o.bd) ? o.bd : 'none',
    ht: cl(o.ht), bl: cl(o.bl),
  };
};
export const look2Str = (l) => [l.g, l.skin, l.eyes, l.hs, l.hc, l.bd, l.ht, l.bl].join('.');   // compact form sent in every snapshot
const parseLook2 = (t) => { if (!t) return null; try { const o = JSON.parse(t); return o && typeof o === 'object' ? cleanLook2(o) : null; } catch { return null; } };
// A player's look. Only these values are accepted, so nobody can store anything else.
const THEME_PRESETS = ['sunset', 'fresh', 'night'];
const THEME_ACCENTS = ['coral', 'orange', 'gold', 'mint', 'teal', 'sky', 'pink', 'lavender'];
const THEME_SIZES = ['normal', 'large'];
function cleanTheme(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
  return {
    preset: THEME_PRESETS.includes(t.preset) ? t.preset : 'sunset',
    accent: THEME_ACCENTS.includes(t.accent) ? t.accent : null,
    size: THEME_SIZES.includes(t.size) ? t.size : 'normal',
  };
}
function parseTheme(json) {
  try {
    return json ? cleanTheme(JSON.parse(json)) : null;
  } catch {
    return null;
  }
}

// The story. Chapter 1 lives in chapter1.json. Mistakes in that file are reported when the server starts.
const story = createEngine(loadChapter(Object.keys(ROOMS)));
const STORY_TICK_MS = Number(process.env.STORY_TICK_MS) || 1000;

// Your job is the one you took at the Jobs Center. Story jobs (from Chapter 1) and skill jobs are listed in skills.js.
// Players saved before the Jobs Center board existed keep the job their story result gave them.
const jobOf = (p) => jobById(p.jobId);
// Three job slots: one main job and two part-time jobs ('part' and 'extra'). Each has its own shift cooldown and shift count.
const SLOTS = {
  main: { id: 'jobId', last: 'lastWork', shifts: 'shiftsOnJob', taken: 'jobTakenAt' },
  part: { id: 'job2Id', last: 'lastWork2', shifts: 'shiftsOnJob2', taken: 'jobTakenAt2' },
  extra: { id: 'job3Id', last: 'lastWork3', shifts: 'shiftsOnJob3', taken: 'jobTakenAt3' },
};
const slotJob = (p, slot) => jobById(p[SLOTS[slot].id]);
const eventMult = () => (world.event && world.event.payMult) || 1;
// What one shift of this job pays this player right now (event, reputation, and skill perks all included).
const payFor = (p, job) => Math.round(job.pay * eventMult() * payBonus(p.rep) * perkOf(job, p.skills).payMult);
// How long a shift takes. SHIFT_SCALE=0 makes shifts instant (used by the old tests).
const SHIFT_SCALE = process.env.SHIFT_SCALE !== undefined ? Number(process.env.SHIFT_SCALE) : 1;
// While you are on a shift you stay where you are: these requests are refused until it is over or you cancel it.
const SHIFT_LOCKED = new Set(['moveTo', 'act', 'study', 'applyJob', 'quitJob', 'buyMedicine', 'laptopBuy', 'buyVehicle', 'travel', 'enter', 'goOutside', 'drive', 'driveInput', 'visit', 'train', 'steal']);

// ---------- Database ----------
// Some hosts (serverless-style, e.g. a read-only /var/task) do not let the app write next to its own code.
// Try the chosen folder, then the system temp folder. Temp is wiped on restart, so set DB_FILE to a persistent disk and use the MongoDB backup.
try { fs.mkdirSync(path.dirname(DB_FILE), { recursive: true }); fs.accessSync(path.dirname(DB_FILE), fs.constants.W_OK); }
catch (e) {
  const alt = path.join((await import('node:os')).tmpdir(), 'adulthood-data', 'game.db');
  console.warn(`[data] cannot write to ${path.dirname(DB_FILE)} (${e.code}). Using ${alt} instead. It is NOT permanent: set DB_FILE to a persistent disk, or rely on the MongoDB backup.`);
  DB_FILE = alt;
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
}
await restoreBackup(DB_FILE);   // on a host that wipes its disk: bring the last copy back from MongoDB first
const db = new DatabaseSync(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass_hash  TEXT NOT NULL,
    cash       INTEGER NOT NULL,
    food       INTEGER NOT NULL,
    room       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_seen  INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mutes (
    user_id  INTEGER NOT NULL,
    muted_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, muted_id)
  );
  CREATE TABLE IF NOT EXISTS reports (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id   INTEGER NOT NULL,
    reported_id   INTEGER NOT NULL,
    reported_name TEXT NOT NULL,
    messages      TEXT NOT NULL,
    room          TEXT,
    created_at    INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS world (
    k TEXT PRIMARY KEY,
    v TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  -- Land and player businesses. One row per owned lot (lot ids are per city).
  CREATE TABLE IF NOT EXISTS lots (
    city  TEXT NOT NULL,
    lot   INTEGER NOT NULL,
    owner INTEGER NOT NULL,
    kind  TEXT,
    name  TEXT,
    level INTEGER NOT NULL DEFAULT 1,
    stock INTEGER NOT NULL DEFAULT 0,
    till  INTEGER NOT NULL DEFAULT 0,
    frac  REAL NOT NULL DEFAULT 0,
    built INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (city, lot)
  );
  -- Every bank movement is written here. bal = change to savings, cash = change to wallet.
  CREATE TABLE IF NOT EXISTS ledger (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    kind       TEXT NOT NULL,
    bal        INTEGER NOT NULL,
    cash       INTEGER NOT NULL,
    bal_after  INTEGER NOT NULL,
    cash_after INTEGER NOT NULL,
    note       TEXT,
    game_min   INTEGER NOT NULL,
    at         INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ledger_user ON ledger (user_id, id);
  -- Friends. A request makes two rows: (sender, target, 'out') and (target, sender, 'in'). Accepting makes both 'friend'.
  -- Dating and married couples (a is always the smaller id).
  CREATE TABLE IF NOT EXISTS couples (
    a      INTEGER NOT NULL,
    b      INTEGER NOT NULL,
    status TEXT NOT NULL,
    love   REAL NOT NULL DEFAULT 0,
    at     INTEGER NOT NULL,
    last_date INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (a, b)
  );
  CREATE INDEX IF NOT EXISTS couples_b ON couples (b);
  -- Race stakes held in escrow. A row exists only while a race holds the money; on a restart any leftover rows are refunded.
  CREATE TABLE IF NOT EXISTS race_escrow (
    race    TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    amount  INTEGER NOT NULL,
    PRIMARY KEY (race, user_id)
  );
  CREATE TABLE IF NOT EXISTS friendships (
    a      INTEGER NOT NULL,
    b      INTEGER NOT NULL,
    status TEXT NOT NULL,
    at     INTEGER NOT NULL,
    PRIMARY KEY (a, b)
  );
  -- Private messages between friends.
  CREATE TABLE IF NOT EXISTS dms (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    from_id INTEGER NOT NULL,
    to_id   INTEGER NOT NULL,
    body    TEXT NOT NULL,
    kind    TEXT NOT NULL DEFAULT 'text',
    at      INTEGER NOT NULL,
    read    INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS dms_pair ON dms (from_id, to_id, id);
  CREATE INDEX IF NOT EXISTS dms_to ON dms (to_id, read);
  -- Money sent between friends, kept so daily limits and disputes can be checked.
  CREATE TABLE IF NOT EXISTS transfers (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    from_id INTEGER NOT NULL,
    to_id   INTEGER NOT NULL,
    amount  INTEGER NOT NULL,
    at      INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS transfers_from ON transfers (from_id, at);
`);

// Upgrade older databases in place: add the new columns if they are missing.
const existingColumns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
for (const [n, d] of [['mgmt', "TEXT NOT NULL DEFAULT ''"], ['staff', 'INTEGER NOT NULL DEFAULT 0'], ['owed', 'REAL NOT NULL DEFAULT 0'], ['ask', 'INTEGER NOT NULL DEFAULT 0'], ['lease', "TEXT NOT NULL DEFAULT ''"], ['house', "TEXT NOT NULL DEFAULT ''"]]) {
  if (!db.prepare('PRAGMA table_info(lots)').all().some((c) => c.name === n)) db.exec(`ALTER TABLE lots ADD COLUMN ${n} ${d}`);
}
const addColumn = (name, ddl) => {
  if (!existingColumns.includes(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${ddl}`);
};
for (const n of ['energy', 'fun', 'social', 'clean', 'toilet']) addColumn(n, 'INTEGER NOT NULL DEFAULT 70');
addColumn('garage', "TEXT NOT NULL DEFAULT ''");   // private garage + parked vehicles (JSON)
addColumn('look2', 'TEXT');
addColumn('trials', "TEXT NOT NULL DEFAULT ''");
addColumn('crime', "TEXT NOT NULL DEFAULT ''");   // crime record and live evidence (JSON, see crime.js)   // solo time-trial bests and medals (JSON)
addColumn('ara_own', "TEXT NOT NULL DEFAULT ''");   // premium 3D character items the player has bought (JSON list of "category:id")
addColumn('ara', 'TEXT');               // optional 3D character settings (JSON), null = the classic character
addColumn('ara_v', 'INTEGER NOT NULL DEFAULT 0');             // new-generation character (JSON), null until the player has chosen one
addColumn('recovery_hash', 'TEXT');
addColumn('email', 'TEXT');             // verified email (password reset by email)
addColumn('mail_code', 'TEXT');         // sha256 of the 6-digit code we emailed
addColumn('mail_exp', 'INTEGER');       // when that code stops working (ms)
addColumn('mail_kind', 'TEXT');         // 'verify:<address>' or 'reset'
addColumn('mail_tries', 'INTEGER');
addColumn('mail_sent', 'INTEGER');      // last send time (ms), to slow down spam
addColumn('story', 'TEXT');
addColumn('last_work', 'INTEGER NOT NULL DEFAULT 0');
addColumn('theme', 'TEXT');
addColumn('bills', 'TEXT');
addColumn('skills', 'TEXT');
addColumn('vehicles', 'TEXT');
addColumn('net', 'TEXT');
addColumn('rep', 'REAL NOT NULL DEFAULT 0');
addColumn('job_id', 'TEXT');
addColumn('job2_id', 'TEXT');
addColumn('handsets', 'TEXT');
addColumn('laptop', 'TEXT');
addColumn('job3_id', 'TEXT');
addColumn('job_city', 'TEXT');
addColumn('staff_json', 'TEXT');   // hired driver / cleaner / cook
addColumn('last_work3', 'INTEGER NOT NULL DEFAULT 0');
addColumn('city', 'TEXT');
addColumn('home_city', 'TEXT');
addColumn('vip', 'INTEGER NOT NULL DEFAULT 0');   // subscriber tier 0-3: blue dot by the name, crown over the head (set by the owner for now; no payments yet)
addColumn('livein', 'TEXT');   // 'city:lot' of the house you built and live in (your old rent stops)
addColumn('last_work2', 'INTEGER NOT NULL DEFAULT 0');
addColumn('stress', 'REAL NOT NULL DEFAULT 0');
addColumn('sick', 'INTEGER NOT NULL DEFAULT 0');
addColumn('house_stock', "TEXT NOT NULL DEFAULT '{}'");   // furniture for built houses, bought at the Home Store: { kind: count }
addColumn('attrs', "TEXT NOT NULL DEFAULT ''");   // trained attributes (JSON), see attrs.js
addColumn('health', 'REAL NOT NULL DEFAULT 100');   // 0-100, drains when sick/starving/exhausted, recovers when fed and rested
addColumn('burnout', 'INTEGER NOT NULL DEFAULT 0');
addColumn('bank', 'TEXT');
addColumn('home', 'TEXT');
addColumn('wardrobe', 'TEXT');
addColumn('body', "TEXT NOT NULL DEFAULT 'man'");
addColumn('eyes', "TEXT NOT NULL DEFAULT 'brown'");
addColumn('skin', 'INTEGER NOT NULL DEFAULT 0');
addColumn('style', "TEXT NOT NULL DEFAULT 'original'");
addColumn('hair', "TEXT NOT NULL DEFAULT 'brown'");
addColumn('phone', 'TEXT');
addColumn('face', 'TEXT');
addColumn('look_done', 'INTEGER NOT NULL DEFAULT 1');   // 0 until a new account has made its character
addColumn('start_min', 'INTEGER NOT NULL DEFAULT 0');
addColumn('fines', 'TEXT');
addColumn('jail_until', 'INTEGER NOT NULL DEFAULT 0');
addColumn('plot', 'INTEGER');

db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());

// Every query uses placeholders (?), so user input can never change the query itself.
const q = {
  lotsAll: db.prepare('SELECT l.*, u.username AS ownerName FROM lots l JOIN users u ON u.id = l.owner'),
  lotSet: db.prepare('INSERT OR REPLACE INTO lots (city, lot, owner, kind, name, level, stock, till, frac, built, staff, owed, ask, mgmt, lease, house) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
  lotDel: db.prepare('DELETE FROM lots WHERE city = ? AND lot = ?'),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  setBody: db.prepare('UPDATE users SET body = ? WHERE id = ?'),
  setStock: db.prepare('UPDATE users SET house_stock = ? WHERE id = ?'),
  setAra: db.prepare('UPDATE users SET ara = ?, ara_v = ? WHERE id = ?'),
  setLook2: db.prepare('UPDATE users SET look2 = ?, body = ? WHERE id = ?'),
  setEyes: db.prepare('UPDATE users SET eyes = ? WHERE id = ?'),
  lookDone: db.prepare('UPDATE users SET look_done = 1 WHERE id = ?'),
  setLook: db.prepare('UPDATE users SET body = ?, eyes = ?, skin = ?, hair = ?, style = ?, face = ? WHERE id = ?'),
  insertUser: db.prepare('INSERT INTO users (username, pass_hash, recovery_hash, cash, food, room, created_at, last_seen, phone, start_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
  saveExtra: db.prepare('UPDATE users SET laptop = ?, job3_id = ?, last_work3 = ?, job_city = ?, staff_json = ? WHERE id = ?'),
  saveUser: db.prepare('UPDATE users SET cash = ?, food = ?, energy = ?, fun = ?, social = ?, clean = ?, toilet = ?, room = ?, story = ?, last_work = ?, bills = ?, skills = ?, job_id = ?, job2_id = ?, last_work2 = ?, handsets = ?, city = ?, home_city = ?, stress = ?, sick = ?, burnout = ?, vehicles = ?, net = ?, rep = ?, bank = ?, home = ?, wardrobe = ?, fines = ?, jail_until = ?, last_seen = ?, garage = ?, health = ?, attrs = ? WHERE id = ?'),
  addLedger: db.prepare('INSERT INTO ledger (user_id, kind, bal, cash, bal_after, cash_after, note, game_min, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
  pruneLedger: db.prepare('DELETE FROM ledger WHERE user_id = ? AND id NOT IN (SELECT id FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 300)'),
  ledgerOf: db.prepare('SELECT id, kind, bal, cash, bal_after, cash_after, note, game_min, at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT ?'),
  setCredentials: db.prepare('UPDATE users SET pass_hash = ?, recovery_hash = ? WHERE id = ?'),
  setRecovery: db.prepare('UPDATE users SET recovery_hash = ? WHERE id = ?'),
  setTheme: db.prepare('UPDATE users SET theme = ? WHERE id = ?'),
  getWorld: db.prepare('SELECT v FROM world WHERE k = ?'),
  setWorld: db.prepare('INSERT INTO world (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
  deleteUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
  mutedIds: db.prepare('SELECT muted_id FROM mutes WHERE user_id = ?'),
  mutedNames: db.prepare('SELECT u.username FROM mutes m JOIN users u ON u.id = m.muted_id WHERE m.user_id = ? ORDER BY u.username'),
  muteCount: db.prepare('SELECT COUNT(*) AS c FROM mutes WHERE user_id = ?'),
  addMute: db.prepare('INSERT OR IGNORE INTO mutes (user_id, muted_id) VALUES (?, ?)'),
  delMute: db.prepare('DELETE FROM mutes WHERE user_id = ? AND muted_id = ?'),
  insertReport: db.prepare('INSERT INTO reports (reporter_id, reported_id, reported_name, messages, room, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
  reportsBy: db.prepare('SELECT COUNT(*) AS c FROM reports WHERE reporter_id = ? AND created_at > ?'),
  dupReport: db.prepare('SELECT 1 AS x FROM reports WHERE reporter_id = ? AND reported_id = ? AND created_at > ?'),
  allReports: db.prepare('SELECT r.id, ru.username AS reporter, r.reported_name AS reported, r.messages, r.room, r.created_at FROM reports r JOIN users ru ON ru.id = r.reporter_id ORDER BY r.id DESC LIMIT 50'),
  nextPlot: db.prepare('SELECT COALESCE(MAX(plot) + 1, 0) AS n FROM users'),
  setHomeCity: db.prepare('UPDATE users SET home_city = ? WHERE id = ?'),
  setLiveIn: db.prepare('UPDATE users SET livein = ? WHERE id = ?'),
  setPlot: db.prepare('UPDATE users SET plot = ? WHERE id = ?'),
  userByPhone: db.prepare('SELECT * FROM users WHERE phone = ?'),
  setPhone: db.prepare('UPDATE users SET phone = ? WHERE id = ?'),
  friendRows: db.prepare('SELECT f.b AS id, f.status AS status, u.username AS name, u.plot AS plot, u.home_city AS homeCity FROM friendships f JOIN users u ON u.id = f.b WHERE f.a = ? ORDER BY u.username'),
  boardRows: db.prepare('SELECT id, username, cash, bank FROM users ORDER BY last_seen DESC LIMIT 5000'),
  escrowSet: db.prepare('INSERT OR REPLACE INTO race_escrow (race, user_id, amount) VALUES (?, ?, ?)'),
  escrowDel: db.prepare('DELETE FROM race_escrow WHERE race = ?'),
  escrowDelOne: db.prepare('DELETE FROM race_escrow WHERE race = ? AND user_id = ?'),
  escrowAll: db.prepare('SELECT * FROM race_escrow'),
  addCash: db.prepare('UPDATE users SET cash = cash + ? WHERE id = ?'),
  coupleOf: db.prepare('SELECT * FROM couples WHERE a = ? OR b = ?'),
  coupleSet: db.prepare('INSERT OR REPLACE INTO couples (a, b, status, love, at, last_date) VALUES (?, ?, ?, ?, ?, ?)'),
  coupleDel: db.prepare('DELETE FROM couples WHERE a = ? AND b = ?'),
  friendRel: db.prepare('SELECT status FROM friendships WHERE a = ? AND b = ?'),
  friendCount: db.prepare("SELECT COUNT(*) AS c FROM friendships WHERE a = ? AND status = 'friend'"),
  outCount: db.prepare("SELECT COUNT(*) AS c FROM friendships WHERE a = ? AND status = 'out'"),
  setFriend: db.prepare('INSERT OR REPLACE INTO friendships (a, b, status, at) VALUES (?, ?, ?, ?)'),
  delFriend: db.prepare('DELETE FROM friendships WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)'),
  isMuted: db.prepare('SELECT 1 AS x FROM mutes WHERE user_id = ? AND muted_id = ?'),
  insertDm: db.prepare('INSERT INTO dms (from_id, to_id, body, kind, at) VALUES (?, ?, ?, ?, ?)'),
  dmThread: db.prepare('SELECT id, from_id, body, kind, at FROM dms WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?) ORDER BY id DESC LIMIT ?'),
  dmRead: db.prepare('UPDATE dms SET read = 1 WHERE to_id = ? AND from_id = ? AND read = 0'),
  dmUnread: db.prepare('SELECT from_id AS id, COUNT(*) AS c FROM dms WHERE to_id = ? AND read = 0 GROUP BY from_id'),
  dmPrune: db.prepare('DELETE FROM dms WHERE ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)) AND id NOT IN (SELECT id FROM dms WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?) ORDER BY id DESC LIMIT ?)'),
  receivedSince: db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM transfers WHERE to_id = ? AND at > ?'),
  setBank: db.prepare('UPDATE users SET bank = ? WHERE id = ?'),
  setAraOwn: db.prepare('UPDATE users SET ara_own = ? WHERE id = ?'),
  setTrials: db.prepare('UPDATE users SET trials = ? WHERE id = ?'),
  setCrime: db.prepare('UPDATE users SET crime = ? WHERE id = ?'),
  sentSince: db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM transfers WHERE from_id = ? AND at > ?'),
  insertTransfer: db.prepare('INSERT INTO transfers (from_id, to_id, amount, at) VALUES (?, ?, ?, ?)'),
  creditCash: db.prepare('UPDATE users SET cash = cash + ? WHERE id = ?'),
  insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
  sessionByHash: db.prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
};

// ---------- The shared world: clock and city events ----------
// The clock only moves while the server runs, and its time is saved, so a restart never skips ahead.
const world = {
  gameMin: Number(q.getWorld.get('game_min')?.v),
  event: null,            // { id, ...EVENTS[id], endsAt }
  lastEventId: null,
  nextEventAt: Date.now() + EVENT_FIRST_MS,
  lastTick: Date.now(),
};
if (!Number.isFinite(world.gameMin) || world.gameMin < 0) world.gameMin = START_CLOCK_MIN;
const saveWorld = () => q.setWorld.run('game_min', String(Math.floor(world.gameMin * 100) / 100));
const minuteOfDay = () => ((Math.floor(world.gameMin) % DAY_MIN) + DAY_MIN) % DAY_MIN;
const msPerGameMin = () => realMsPerGameMin(world.gameMin % DAY_MIN, CLOCK_SPEED);   // right now (changes with the part of the day)
const msPerGameMinAvg = () => REAL_MS_PER_DAY / DAY_MIN / CLOCK_SPEED;                // the day's average, for "about X real time" estimates

// Is this venue open right now? (Home and the Plaza never close.)
const venueOpen = (roomId) => IGNORE_HOURS || isOpen(ROOMS[roomId].hours, minuteOfDay());
const closedText = (roomId) => `${ROOMS[roomId].name} is closed. Open ${hoursText(ROOMS[roomId].hours)}.`;

// ---------- Passwords and sessions ----------
const scrypt = (pw, salt) =>
  new Promise((resolve, reject) => crypto.scrypt(pw, salt, 64, (err, key) => (err ? reject(err) : resolve(key))));

// Passwords are never stored. We store a salted, slow hash of each one.
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
async function checkPassword(pw, stored) {
  const [saltHex, keyHex] = stored.split(':');
  const key = await scrypt(pw, Buffer.from(saltHex, 'hex'));
  const expected = Buffer.from(keyHex, 'hex');
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}
const DUMMY_HASH = await hashPassword('not-a-real-password'); // keeps unknown-user logins as slow as real ones

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// A recovery code lets a player reset a forgotten password without email.
// It is shown once, then stored only as a hash. No 0, O, 1, I, or L, to avoid mix-ups.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newRecoveryCode() {
  let s = '';
  for (let i = 0; i < 16; i++) s += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return s.match(/.{4}/g).join('-');
}
const normalizeCode = (c) => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');

function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex'); // 64 characters
  q.insertSession.run(sha256(token), userId, Date.now() + SESSION_DAYS * 86400000);
  return token; // only the hash of the token is stored
}
function userFromToken(token) {
  if (typeof token !== 'string' || token.length !== 64) return null;
  const row = q.sessionByHash.get(sha256(token), Date.now());
  return row ? q.userById.get(row.user_id) : null;
}

// Limit on sign-up attempts and WRONG passwords or codes, per IP address.
// Good logins do not count, and tries made while blocked do not extend the wait.
const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
function recent(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < WINDOW_MS);
  attempts.set(key, list);
  return list;
}
// kind 'fail' counts wrong passwords and codes. kind 'signup' counts new-account attempts separately.
const isBlocked = (ip, kind = 'fail') => recent(`${kind}:${ip}`).length >= (kind === 'signup' ? SIGNUP_LIMIT : AUTH_LIMIT);
const recordAttempt = (ip, kind = 'fail') => recent(`${kind}:${ip}`).push(Date.now());
setInterval(() => attempts.clear(), 60 * 60 * 1000).unref();

// ---------- Web API (for the login screen and for Postman) ----------
const USER_RE = /^[A-Za-z0-9_]{3,16}$/;
const app = express();
// Behind a hosting service's proxy, set TRUST_PROXY=1 so the login limit sees each player's real address.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
// Subscriptions (Paystack). The webhook needs the raw body (to check its signature), so it is registered before the JSON reader.
const pay = createPay({
  db,
  setVipLive: (uid, tier) => { for (const p of players.values()) if (p.userId === uid) p.vip = tier; },
  notifyUser: (uid, msg) => { for (const p of players.values()) if (p.userId === uid) notice(p, msg); },
});
app.post('/api/pay/webhook', express.raw({ type: '*/*', limit: '100kb' }), pay.webhook);
app.use(express.json({ limit: '2kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (process.env.TEST_FRAME !== '1') res.setHeader('X-Frame-Options', 'DENY');   // (TEST_FRAME=1: tests only, lets the test browser show the creator frame from this server)
  res.setHeader('Access-Control-Allow-Origin', CLIENT_ORIGIN);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer /, '');
pay.routes(app, { authUser: (req) => userFromToken(bearer(req)) });
setTimeout(() => pay.sweep(), 5000).unref();
setInterval(() => pay.sweep(), 10 * 60 * 1000).unref();

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.post('/api/signup', async (req, res) => {
  try {
    if (isBlocked(req.ip, 'signup')) return res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    recordAttempt(req.ip, 'signup');
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !USER_RE.test(username)) {
      return res.status(400).json({ error: 'Username must be 3 to 16 letters, numbers, or underscores.' });
    }
    const email = typeof (req.body || {}).email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (mailQ.byEmail.get(email)) return res.status(409).json({ error: 'That email is already used by another account.' });
    if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
      return res.status(400).json({ error: 'Password must be 8 to 100 characters.' });
    }
    if (q.userByName.get(username)) return res.status(409).json({ error: 'That username is taken.' });
    const hash = await hashPassword(password);
    const recoveryCode = newRecoveryCode();
    const recoveryHash = await hashPassword(normalizeCode(recoveryCode));
    const now = Date.now();
    let id;
    try {
      id = Number(q.insertUser.run(username, hash, recoveryHash, START_CASH, START_FOOD, NEW_ACCOUNT_ROOM, now, now, freshPhone(), Math.floor(world.gameMin / DAY_MIN) * DAY_MIN).lastInsertRowid);
    } catch {
      return res.status(409).json({ error: 'That username is taken.' });
    }
    mailQ.setEmail.run(email, id);   // linked straight away: it is where a forgotten password is sent
    { const l = cleanLook(req.body, { body: req.body.body === 'woman' ? 'woman' : 'man', eyes: 'brown', skin: 0, hair: 'brown', style: 'original' }); q.setLook.run(l.body, l.eyes, l.skin, l.hair, l.style, JSON.stringify(l.face), id); if (req.body.body === undefined) db.prepare('UPDATE users SET look_done = 0 WHERE id = ?').run(id); }   // the game client sends no look: the editor opens after sign-up

    sendMail(email, 'Welcome to Adulthood', `Hi ${username}, your account is ready. This email address is now linked to it, so you can use it to reset your password if you ever forget it.`).catch(() => {});
    res.status(201).json({ token: newSession(id), username, recoveryCode });
  } catch (err) {
    console.error('signup failed', err);
    res.status(500).json({ error: 'Something went wrong. Try again.' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    if (isBlocked(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 100) {
      return res.status(400).json({ error: 'Enter a username and password.' });
    }
    const user = username.includes('@') && username.length <= 254 ? mailQ.byEmail.get(username.trim().toLowerCase()) : q.userByName.get(username);
    const ok = await checkPassword(password, user ? user.pass_hash : DUMMY_HASH);
    // One message for both cases, so nobody can use it to find out which usernames exist.
    if (!user || !ok) {
      recordAttempt(req.ip);
      return res.status(401).json({ error: 'Wrong username or password.' });
    }
    res.json({ token: newSession(user.id), username: user.username });
  } catch (err) {
    console.error('login failed', err);
    res.status(500).json({ error: 'Something went wrong. Try again.' });
  }
});

app.get('/api/me', (req, res) => {
  const user = userFromToken(bearer(req));
  if (!user) return res.status(401).json({ error: 'Not logged in.' });
  const live = byUser.get(user.id);
  const src = live || user;
  const needs = {};
  for (const n of NEEDS) needs[n] = Math.round(src[n]);
  res.json({
    username: user.username,
    cash: src.cash,
    food: src.food,
    needs,
    room: live ? (live.trip ? live.trip.to : live.room) : user.room,
    online: Boolean(live),
  });
});

// Forgot your password? Send your username, your recovery code, and a new password.
// Success changes the password, logs the account out everywhere, and gives a NEW recovery code.
app.post('/api/reset', async (req, res) => {
  try {
    if (isBlocked(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    const { username, recoveryCode, newPassword } = req.body || {};
    if (typeof username !== 'string' || typeof recoveryCode !== 'string' || recoveryCode.length > 40) {
      return res.status(400).json({ error: 'Fill in every field.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 100) {
      return res.status(400).json({ error: 'Password must be 8 to 100 characters.' });
    }
    const user = q.userByName.get(username);
    const stored = user && user.recovery_hash ? user.recovery_hash : DUMMY_HASH;
    const match = await checkPassword(normalizeCode(recoveryCode), stored);
    // One message for every failure, so nobody can use it to find out which usernames exist.
    if (!user || !user.recovery_hash || !match) {
      recordAttempt(req.ip);
      return res.status(401).json({ error: 'Wrong username or recovery code.' });
    }
    const newCode = newRecoveryCode();
    const passHash = await hashPassword(newPassword);
    const recHash = await hashPassword(normalizeCode(newCode));
    q.setCredentials.run(passHash, recHash, user.id);
    q.deleteUserSessions.run(user.id);
    dropLive(user.id);
    res.json({ recoveryCode: newCode });
  } catch (err) {
    console.error('reset failed', err);
    res.status(500).json({ error: 'Something went wrong. Try again.' });
  }
});

// ---------- Email (password reset) ----------
// $0 setup: create a free Brevo account, verify your sender email there, then start the server with
//   BREVO_API_KEY=xkeysib-...   MAIL_FROM=you@gmail.com
// Without those, emails are printed in the server window instead (fine for testing on your laptop).
const MAIL_FROM = process.env.MAIL_FROM || '';
async function sendMail(to, subject, text) {
  if (process.env.BREVO_API_KEY && MAIL_FROM) {
    try {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: 'Adulthood', email: MAIL_FROM }, to: [{ email: to }], subject, textContent: text }),
      });
      if (!r.ok) console.error('mail failed', r.status, await r.text().catch(() => ''));
      return r.ok;
    } catch (e) { console.error('mail failed', e.message); return false; }
  }
  console.log(`[mail] to=${to} subject="${subject}" ${text.replace(/\s+/g, ' ')}`);
  return true;
}
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const MAIL_COOLDOWN_MS = 60 * 1000, MAIL_CODE_MS = 15 * 60 * 1000;
const sixDigits = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const mailQ = {
  setCode: db.prepare('UPDATE users SET mail_code = ?, mail_exp = ?, mail_kind = ?, mail_tries = 0, mail_sent = ? WHERE id = ?'),
  clearCode: db.prepare('UPDATE users SET mail_code = NULL, mail_exp = NULL, mail_kind = NULL, mail_tries = 0 WHERE id = ?'),
  tries: db.prepare('UPDATE users SET mail_tries = mail_tries + 1 WHERE id = ?'),
  setEmail: db.prepare('UPDATE users SET email = ? WHERE id = ?'),
  byEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
};
// Only a code that matches, is not expired, and has fewer than 5 wrong guesses works. Returns true once.
function mailCodeOk(user, code, kind) {
  if (!user || typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  if (!user.mail_code || !user.mail_kind || !user.mail_kind.startsWith(kind) || Date.now() > (user.mail_exp || 0) || (user.mail_tries || 0) >= 5) return false;
  if (sha256(code) !== user.mail_code) { mailQ.tries.run(user.id); return false; }
  return true;
}

// Add or change the email on your account (logged in). We email a 6-digit code to confirm the address is yours.
app.post('/api/email/add', async (req, res) => {
  try {
    const user = userFromToken(bearer(req));
    if (!user) return res.status(401).json({ error: 'Not logged in.' });
    const email = typeof (req.body || {}).email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ error: 'That does not look like an email address.' });
    if (Date.now() - (user.mail_sent || 0) < MAIL_COOLDOWN_MS) return res.status(429).json({ error: 'Wait a minute before asking for another code.' });
    const other = mailQ.byEmail.get(email);
    if (other && other.id !== user.id) return res.status(409).json({ error: 'That email is already used by another account.' });
    const code = sixDigits();
    mailQ.setCode.run(sha256(code), Date.now() + MAIL_CODE_MS, `verify:${email}`, Date.now(), user.id);
    await sendMail(email, 'Confirm your email for Adulthood', `Your confirmation code is ${code}. It works for 15 minutes. If you did not ask for this, ignore this email.`);
    res.json({ ok: true });
  } catch (err) { console.error('email add failed', err); res.status(500).json({ error: 'Something went wrong. Try again.' }); }
});
app.get('/api/email', (req, res) => { const user = userFromToken(bearer(req)); if (!user) return res.status(401).json({ error: 'Not logged in.' }); res.json({ email: user.email || null }); });
app.post('/api/email/verify', async (req, res) => {
  try {
    const user = userFromToken(bearer(req));
    if (!user) return res.status(401).json({ error: 'Not logged in.' });
    if (isBlocked(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    if (!mailCodeOk(user, (req.body || {}).code, 'verify:')) { recordAttempt(req.ip); return res.status(401).json({ error: 'Wrong or expired code.' }); }
    const email = user.mail_kind.slice('verify:'.length);
    const other = mailQ.byEmail.get(email);
    if (other && other.id !== user.id) return res.status(409).json({ error: 'That email is already used by another account.' });
    mailQ.setEmail.run(email, user.id);
    mailQ.clearCode.run(user.id);
    res.json({ ok: true, email });
  } catch (err) { console.error('email verify failed', err); res.status(500).json({ error: 'Something went wrong. Try again.' }); }
});

// Forgot password, step 1: send a code to the account's verified email. Same answer whether or not the account exists.
app.post('/api/reset-email/request', async (req, res) => {
  try {
    if (isBlocked(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    const who = typeof (req.body || {}).who === 'string' ? req.body.who.trim() : '';
    if (!who || who.length > 254) return res.status(400).json({ error: 'Type your username or email.' });
    const user = who.includes('@') ? mailQ.byEmail.get(who.toLowerCase()) : q.userByName.get(who);
    if (user && user.email && Date.now() - (user.mail_sent || 0) >= MAIL_COOLDOWN_MS) {
      const code = sixDigits();
      mailQ.setCode.run(sha256(code), Date.now() + MAIL_CODE_MS, 'reset', Date.now(), user.id);
      await sendMail(user.email, 'Reset your Adulthood password', `Your password reset code is ${code}. It works for 15 minutes. If you did not ask for this, ignore this email and your password stays the same.`);
    } else recordAttempt(req.ip);
    res.json({ ok: true });
  } catch (err) { console.error('reset-email request failed', err); res.status(500).json({ error: 'Something went wrong. Try again.' }); }
});
// Step 2: the 6-digit code plus a new password.
app.post('/api/reset-email/confirm', async (req, res) => {
  try {
    if (isBlocked(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    const { who, code, newPassword } = req.body || {};
    if (typeof who !== 'string' || typeof code !== 'string') return res.status(400).json({ error: 'Fill in every field.' });
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 100) return res.status(400).json({ error: 'Password must be 8 to 100 characters.' });
    const user = who.includes('@') ? mailQ.byEmail.get(who.trim().toLowerCase()) : q.userByName.get(who.trim());
    if (!user || !mailCodeOk(user, code.trim(), 'reset')) { recordAttempt(req.ip); return res.status(401).json({ error: 'Wrong or expired code.' }); }
    const newCode = newRecoveryCode();
    q.setCredentials.run(await hashPassword(newPassword), await hashPassword(normalizeCode(newCode)), user.id);
    mailQ.clearCode.run(user.id);
    q.deleteUserSessions.run(user.id);
    dropLive(user.id);
    res.json({ recoveryCode: newCode });
  } catch (err) { console.error('reset-email confirm failed', err); res.status(500).json({ error: 'Something went wrong. Try again.' }); }
});

// For accounts without a recovery code (or to replace a lost one): needs login plus the password.
app.post('/api/recovery-code', async (req, res) => {
  try {
    const user = userFromToken(bearer(req));
    if (!user) return res.status(401).json({ error: 'Not logged in.' });
    if (isBlocked(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    const { password } = req.body || {};
    if (typeof password !== 'string' || password.length > 100 || !(await checkPassword(password, user.pass_hash))) {
      recordAttempt(req.ip);
      return res.status(401).json({ error: 'Wrong password.' });
    }
    const code = newRecoveryCode();
    q.setRecovery.run(await hashPassword(normalizeCode(code)), user.id);
    res.json({ recoveryCode: code });
  } catch (err) {
    console.error('recovery code failed', err);
    res.status(500).json({ error: 'Something went wrong. Try again.' });
  }
});

// Chat reports for you, the owner. Off unless ADMIN_KEY is set. Send it in an "x-admin-key" header.
function adminOk(req, res) {
  if (!ADMIN_KEY) {
    res.status(404).json({ error: 'Not found.' });
    return false;
  }
  if (isBlocked(req.ip)) {
    res.status(429).json({ error: 'Too many attempts. Try again in about 15 minutes.' });
    return false;
  }
  const given = crypto.createHash('sha256').update(String(req.headers['x-admin-key'] || '')).digest();
  const real = crypto.createHash('sha256').update(ADMIN_KEY).digest();
  if (!crypto.timingSafeEqual(given, real)) {
    recordAttempt(req.ip);
    res.status(401).json({ error: 'Wrong admin key.' });
    return false;
  }
  return true;
}
app.get('/api/admin/reports', (req, res) => {
  if (!adminOk(req, res)) return;
  res.json(q.allReports.all().map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() })));
});

// Owner testing tools (also need ADMIN_KEY). Start a city event now: POST {"id":"flash_sale"} (or "none" to end it).
app.post('/api/admin/event', (req, res) => {
  if (!adminOk(req, res)) return;
  const id = req.body && req.body.id;
  if (id === 'none') {
    endEvent();
    return res.json({ ok: true });
  }
  if (typeof id !== 'string' || !Object.hasOwn(EVENTS, id)) return res.status(400).json({ error: `id must be one of: ${EVENT_IDS.join(', ')}, none` });
  startEvent(id);
  res.json({ ok: true });
});
// Give or take away a subscriber level: POST {"user":"NAME","tier":0-3}. Tier 0 removes the dot and crown.
app.post('/api/admin/vip', (req, res) => {
  if (!adminOk(req, res)) return;
  const u = q.userByName.get(String((req.body && req.body.user) || ''));
  if (!u) return res.status(404).json({ error: 'No such player.' });
  const tier = Math.floor(Number(req.body && req.body.tier));
  if (!Number.isFinite(tier) || tier < 0 || tier > 3) return res.status(400).json({ error: 'tier must be 0, 1, 2 or 3.' });
  db.prepare('UPDATE users SET vip = ?, vip_until = 0 WHERE id = ?').run(tier, u.id);   // given by the owner: no end date
  for (const p of players.values()) if (p.userId === u.id) p.vip = tier;
  res.json({ ok: true, user: u.username, tier });
});
// The bank record for one player (for you, the owner): GET /api/admin/ledger?user=NAME&limit=100.
app.get('/api/admin/ledger', (req, res) => {
  if (!adminOk(req, res)) return;
  const u = q.userByName.get(String(req.query.user || ''));
  if (!u) return res.status(404).json({ error: 'No such player.' });
  const limit = Math.max(1, Math.min(300, Math.floor(Number(req.query.limit) || 100)));
  res.json({
    user: u.username,
    bank: parseBank(u.bank),
    ledger: q.ledgerOf.all(u.id, limit).map((r) => ({ ...r, at: new Date(r.at).toISOString() })),
  });
});
// Jump the world clock to a time of day: POST {"hour": 22}. Handy for seeing night and closing times.
app.post('/api/admin/clock', (req, res) => {
  if (!adminOk(req, res)) return;
  const hour = Number(req.body && req.body.hour);
  if (!Number.isFinite(hour) || hour < 0 || hour >= 24) return res.status(400).json({ error: 'hour must be 0 to 23.' });
  const day = Math.floor(world.gameMin / DAY_MIN);
  world.gameMin = day * DAY_MIN + Math.floor(hour) * 60;
  saveWorld();
  res.json({ ok: true, time: timeText(minuteOfDay()) });
});

app.post('/api/logout', (req, res) => {
  const token = bearer(req);
  if (typeof token === 'string' && token.length === 64) q.deleteSession.run(sha256(token));
  res.sendStatus(204);
});

// ---------- The built game ----------
// After "npm run build" in the client folder, this server also serves the game page,
// so the whole game runs from one address. During development this is skipped.
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist');
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, {
    maxAge: '1h',
    setHeaders: (res, file) => { if (/(^|[\\/])(sw\.js|manifest\.webmanifest)$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); },
  }));
  app.get(/^\/(?!api\/|socket\.io\/).*/, (req, res) => res.sendFile(path.join(DIST, 'index.html')));
  console.log('Serving the built game from client/dist');
}

// ---------- Game server ----------
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: CLIENT_ORIGIN } });

const players = new Map();  // socket id -> player
const byUser = new Map();   // user id -> player (one live session per account)

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
// Safe lookup: rejects names like "constructor" that exist on every object.
const has = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);

// Players in a room, plus players already on their way there (they hold a spot).
function occupancy(roomId, city = DEFAULT_CITY) {
  let n = 0;
  for (const p of players.values()) {
    if ((p.room === roomId && p.city === city) || (p.trip && p.trip.to === roomId && (p.trip.city || p.city) === city)) n++;
  }
  return n;
}

// The live "space" a player is in. Everyone in the Plaza shares one. Every player's Home is their own private copy.
// Every city has its own copy of every place, so people in different cities never meet. Lagos keeps the plain room names.
const spaceKey = (roomId, userId, city = DEFAULT_CITY) => (ROOMS[roomId] && ROOMS[roomId].solo ? `${roomId}:${userId}` : city === DEFAULT_CITY ? roomId : `${roomId}@${city}`);
const spaceOf = (p) => (p.room === 'friendhome' ? `home:${p.visiting}` : p.room === 'biz' ? `biz:${p.city}:${p.bizLot}` : p.room ? spaceKey(p.room, p.userId, p.city) : null);

function roomInfo(id, p = null) {
  const r = ROOMS[id];
  const b = boundsOf(id, p ? p.city : null);
  const info = { id, name: placeName(p ? p.city : DEFAULT_CITY, id, r.name), color: r.color, accent: r.accent, bounds: b.bx, bx: b.bx, bz: b.bz, solo: Boolean(r.solo) };
  const ctx = p ? ctxOf(p) : LAGOS;
  if (r.outdoor) {
    // The layout is the same for everyone in a city. The only thing that is yours is your own plot (in Lagos).
    info.city = ctx.layout;
    info.real = Boolean(ctx.real);
    info.cityId = ctx.id;
    info.cityName = ctx.def.name;
    info.theme = ctx.def.theme;
    if (ctx.id !== DEFAULT_CITY) info.name = ctx.def.name;
    info.parked = ctx.traffic.parked;
    info.bays = ctx.traffic.bays;
    info.names = Object.fromEntries(Object.keys(ctx.layout.doors).map((k) => [k, placeName(ctx.id, k, ROOMS[k].name)]));
    info.accents = Object.fromEntries(Object.keys(ctx.layout.doors).map((k) => [k, ROOMS[k].accent]));
    info.myPlot = p && ctx.id === p.homeCity ? plotOf(p).id : -1;
    const vv = p ? visitVenues(p) : null;
    info.visit = vv ? [...vv] : null;
  } else if (id === 'district') {
    const m = p ? MAPS.get(p.city) : null;
    info.district = p ? p.city : null;
    info.name = m ? `${ctx.def.name} · Real map` : 'Real map';
    info.cityName = ctx.def.name;
    info.pois = m ? m.pois.map((q) => ({ i: q.i, id: q.id, n: q.n, k: q.k, x: q.x, z: q.z, e: q.room ? 1 : 0 })) : [];
  } else if (id === 'biz') {
    info.exit = INSIDE_EXIT;
    const rec = p ? LOTS[p.city].get(p.bizLot) : null;
    if (rec && rec.house && rec.house.cfg && !rec.biz) { info.name = `${rec.ownerName}'s house`; info.house = rec.house.cfg; info.bizLot = p.bizLot; info.owner = rec.ownerName; info.accent = '#c9a227'; info.houseOwn = rec.owner === p.userId; }
    if (rec && rec.biz) { info.name = rec.biz.name; info.bizKind = rec.biz.kind; info.bizLot = p.bizLot; info.bizLevel = rec.biz.level; info.bizStaff = rec.biz.staff || 0; info.accent = { cafe: '#ff9f1c', minimart: '#4cc9a0', salon: '#ff7eb6', gym: '#7ad7ff' }[rec.biz.kind] || r.accent; info.owner = rec.ownerName; }
  } else if (id === 'friendhome') {
    info.exit = INSIDE_EXIT;
    if (p && p.visiting) { const h = byUser.get(p.visiting); info.hostName = h ? h.name : 'a friend'; }
  } else if (isVenueDoor(id)) { info.exit = INSIDE_EXIT; if (id === 'airport') { info.cityId = ctx.id; info.cityName = ctx.def.name; } if (id === 'terminal') { info.stations = ctx.layout.stations; info.cityId = ctx.id; info.cityName = ctx.def.name; } }
  return info;
}

// Public data that every player in a space may see.
function snapshot(key) {
  return [...players.values()]
    .filter((p) => spaceOf(p) === key)
    .map((p) => {
      const o = { id: p.id, name: p.name, x: p.x, z: p.z, color: p.color };
      if (p.riding) { o.ride = p.riding; o.ry = p.ry || 0; if (p.drive) { const vm = VEHICLES[activeVehicle(p, p.drive.kind)]; if (vm && vm.model) o.rm = vm.model; }
        else if (p.trip && p.trip.ride && p.trip.ride.drv && p.staff.driver) { const vm = VEHICLES[activeVehicle(p, 'car')]; if (vm && vm.model) { o.rm = vm.model; o.dv = p.staff.driver.look || 'chauffeur'; } } }
      if (p.shift) { o.work = p.shift.plan ? p.shift.plan.style : 1; if (p.shift.plan && p.shift.at) o.wf = Math.round(p.face * 100) / 100; }
      if (p.sit) { o.sit = 1; if (p.sitF != null) o.sf = p.sitF; }
      else if (p.anim && p.anim.k === 10 && p.sitF != null) o.sf = p.sitF;
      if (p.lying) o.lie = 1;
      if (p.anim && p.anim.until > Date.now()) o.an = p.anim.k;
      if (p.body === 'woman') o.b = 1;
      if (p.vip > 0) o.vp = p.vip;
      if (p.look2) o.v2 = look2Str(p.look2);
      if (p.ara) o.ar = p.araV;
      if (p.lv) o.lv = p.lv;
      if (p.eyes && p.eyes !== 'brown') o.e = p.eyes;
      if (p.skin) o.s = p.skin;
      if (p.hair && p.hair !== 'brown') o.h = p.hair;
      if (p.style && p.style !== 'original') o.y = p.style;
      if (p.faceShape && p.faceShape.some(Boolean)) o.f = p.faceShape;
      return o;
    });
}

const notice = (p, text) => p.socket.emit('notice', text);
const sendStory = (p) => p.socket.emit('story', story.view(p));
const sendMutes = (p) => p.socket.emit('mutes', q.mutedNames.all(p.userId).map((r) => r.username));
// What the browser needs to draw the clock. It counts on its own between updates.
const clockInfo = () => ({ gameMin: world.gameMin, msPerMin: msPerGameMin(), cycle: DAY_CYCLE, period: DAY_CYCLE === 'periods' ? periodAt(world.gameMin % DAY_MIN).id : null });
const eventInfo = () => (world.event
  ? { id: world.event.id, title: world.event.title, text: world.event.text, secondsLeft: Math.max(0, Math.ceil((world.event.endsAt - Date.now()) / 1000)) }
  : null);
function billsInfo(p) {
  return {
    list: BILL_IDS.map((id) => {
      const qt = quote(p.bills, id);
      return {
        id, label: BILLS[id].label, who: BILLS[id].who, status: qt.status, left: Math.round(p.bills[id]),
        amount: qt.amount, fee: qt.fee, total: qt.total, canPay: qt.canPay,
        note: qt.status === 'due' ? BILLS[id].due : qt.status === 'overdue' ? BILLS[id].bad : '',
      };
    }),
    cons: consequences(p.bills),
    msPerMin: msPerGameMinAvg(),
  };
}
const sendBills = (p) => p.socket.emit('bills', billsInfo(p));

// What this player can travel by right now (walk, bus, taxi, plus anything they own), with any city event applied.
const travelOf = (p) => effectiveTravel(travelFor(TRAVEL, p.vehicles), world.event);
const allFlags = (p) => [...p.story.flags, ...p.net.flags];

// ----- Quests: the game tells every active quest when something happens -----
function questEvent(p, kind, data = {}) {
  for (const [id, q] of Object.entries(p.net.quests)) {
    if (q.done || q.ready) continue;
    const step = QUESTS[id].steps[q.step];
    if (!step || step.kind !== kind) continue;
    if (kind === 'visit' && step.room !== data.room) continue;
    if (kind === 'talk' && step.npc !== data.npc) continue;
    if (kind === 'practice' && step.skill !== data.skill) continue;
    q.prog++;
    if (q.prog < (step.n || 1)) continue;
    q.prog = 0;
    q.step++;
    if (q.step >= QUESTS[id].steps.length) {
      q.ready = true;
      notice(p, `Quest ready: report back to ${NPCS[QUESTS[id].giver].name}.`);
    } else {
      notice(p, `Quest step done: ${QUESTS[id].title}. Next: ${QUESTS[id].steps[q.step].text}.`);
    }
  }
}
function questsInfo(p) {
  return Object.entries(p.net.quests).filter(([, q]) => !q.done).map(([id, q]) => {
    const def = QUESTS[id];
    const step = def.steps[q.step];
    const count = step && step.n > 1 ? ` (${q.prog}/${step.n})` : '';
    return { id, title: def.title, ready: q.ready, text: q.ready ? `Report back to ${NPCS[def.giver].name}` : `${step.text}${count}` };
  });
}

// ----- People -----
function peopleInfo(p) {
  const here = p.room ? peopleIn(p.room, minuteOfDay()) : [];
  return {
    here: here.map((id) => ({ id, name: NPCS[id].name, role: NPCS[id].role, rel: Math.round(relOf(p.net, id)), relLabel: relLabel(relOf(p.net, id)) })),
    quests: questsInfo(p),
  };
}
const sendPeople = (p) => p.socket.emit('people', peopleInfo(p));
function dialogFor(p, npcId, line) {
  const npc = NPCS[npcId];
  const now = Date.now();
  const topics = npc.topics.filter((t) => topicVisible(p.net, npcId, t)).map((t) => {
    let why = '';
    if (t.minRep !== undefined && p.rep < t.minRep) why = 'They do not trust you yet';
    else if (t.cost && p.cash < t.cost) why = `Costs ₦${t.cost.toLocaleString('en-US')}`;
    else if ((p.npcCd[`${npcId}:${t.id}`] || 0) > now) why = 'Come back a little later';
    return { id: t.id, label: t.label, why };
  });
  return { id: npcId, name: npc.name, role: npc.role, rel: Math.round(relOf(p.net, npcId)), relLabel: relLabel(relOf(p.net, npcId)), line, topics };
}
function addRel(p, npcId, n) {
  n = n > 0 ? Math.max(1, n + relBonus(p.rep)) : n; // a good name makes friends faster, a shady one slower
  const before = relLabel(relOf(p.net, npcId));
  p.net.rel[npcId] = Math.min(REL_MAX, relOf(p.net, npcId) + n);
  const after = relLabel(relOf(p.net, npcId));
  if (after !== before) notice(p, `You and ${NPCS[npcId].name} are now: ${after}.`);
}
// Change reputation. Only the server calls this, for things it has checked itself.
function addRep(p, n, why) {
  const before = repTier(p.rep).label;
  p.rep = clampRep(p.rep + n);
  const after = repTier(p.rep).label;
  if (after !== before) notice(p, `Your reputation is now: ${after}.`);
  else if (why) notice(p, `${n > 0 ? 'Reputation up' : 'Reputation down'}: ${why}.`);
}
// Add skill XP and announce a level-up. Returns the new level.
function addXp(p, skill, n) {
  const before = levelOf(p.skills[skill]);
  p.skills[skill] = Math.min(xpForMax, p.skills[skill] + n);
  const after = levelOf(p.skills[skill]);
  if (after > before) notice(p, `${SKILLS[skill].label} is now level ${after}!`);
  return after;
}

// ----- Skills and jobs -----
// Why can this player NOT do this kind of study right now? Empty text means they can.
function whyNotStudy(p, skill, mode) {
  const rule = studyRule(skill, mode);
  if (!rule) return 'Not available for this skill';
  if (p.sick) return 'You are sick';
  if (p.burnout) return 'You are burned out. Rest first.';
  if (p.skills[skill] >= xpForMax) return 'Maxed out';
  if (skill === 'coding' && !p.laptop) return 'You need a laptop first. Buy one at the Shop';
  if (p.room !== rule.room) return `Go to the ${ROOMS[rule.room].name}`;
  if (!venueOpen(rule.room)) return `${ROOMS[rule.room].name} is closed`;
  const cons = consequences(p.bills);
  if (rule.needs && rule.needs.includes('power') && cons.noPower) return 'No power at home';
  if (rule.needs && rule.needs.includes('data') && cons.noData) return 'Out of data';
  if (rule.needsCompany && !hasCompany(p)) return 'Needs another player here';
  if (p.cash < rule.cost) return `Costs ₦${rule.cost.toLocaleString('en-US')}`;
  if (p.energy < rule.energy) return 'Too tired';
  return '';
}
const xpForMax = xpForLevel(MAX_LEVEL);
function skillsInfo(p) {
  return SKILL_IDS.map((id) => {
    const pr = progressOf(p.skills[id]);
    const modes = {};
    for (const m of STUDY_MODES) {
      const rule = studyRule(id, m);
      modes[m] = rule ? { label: rule.label, cost: rule.cost, xp: rule.xp, where: ROOMS[rule.room].name, why: whyNotStudy(p, id, m) } : null;
    }
    return { id, label: SKILLS[id].label, level: pr.level, into: pr.into, need: pr.need, modes };
  });
}

// ---------- Property and neighbourhood security (rules in security.js) ----------
const gameHourNow = () => Math.floor((world.gameMin % 1440) / 60);
const secOf = (rec) => (rec.house.sec || (rec.house.sec = SEC.emptySec()));
function secView(rec) {
  const s = secOf(rec), now = Date.now(), hr = gameHourNow(), r = SEC.rating(s, now, hr);
  const duty = (g) => now < g.until && (g.sh === 2 || (g.sh === 0 ? hr >= 6 && hr < 18 : hr >= 18 || hr < 6));
  return {
    auto: s.auto, score: r.score, cat: r.cat, powered: r.powered, perDay: SEC.upkeepPerDay(s) + SEC.guardsPerDay(s), upkeepDay: SEC.upkeepPerDay(s), guardDay: SEC.guardsPerDay(s),
    daysLeft: SEC.upkeepPerDay(s) ? Math.max(0, Math.round(((s.upTo - now) / SEC.DAY_MS) * 10) / 10) : null,
    items: SEC.ITEM_IDS.map((k) => ({ id: k, lv: s[k], on: r.parts[k].on, pts: r.parts[k].pts })),
    guards: s.guards.map((g) => ({ t: g.t, sh: g.sh, pay: SEC.salaryOf(g), daysLeft: Math.max(0, Math.round(((g.until - now) / SEC.DAY_MS) * 10) / 10), onDuty: duty(g) })),
  };
}
const secRating = (rec) => (rec && rec.house && rec.house.cfg ? SEC.rating(secOf(rec), Date.now(), gameHourNow()).score : 0);
const HOOD_CACHE = {};
const hoodBonusMap = (city) => {   // how much the well-protected houses in each zone lift that zone, refreshed every 30 s
  const c = HOOD_CACHE[city]; if (c && Date.now() - c.at < 30000) return c.map;
  const map = new Map(), lots = CITY_CTX[city].layout.lots;
  for (const [id, rec] of LOTS[city]) { const sc = secRating(rec); if (!sc || !lots[id]) continue; const [i, j] = SEC.zoneOf(lots[id].x, lots[id].z), k = `${i},${j}`; map.set(k, Math.min(12, (map.get(k) || 0) + sc / 12)); }
  HOOD_CACHE[city] = { at: Date.now(), map }; return map;
};
const ZONE_NAMES = new Map();
// A zone is named after the longest named road inside it ("Osborne Road area"), from the OpenStreetMap data; a plain code if it has none.
function zoneLabel(city, i, j) {
  const key = `${city}:${i},${j}`; let n = ZONE_NAMES.get(key); if (n) return n;
  n = SEC.zoneName(i, j);
  try {
    const hub = REAL.get(city);
    if (hub) {
      const cx = (i + 0.5) * SEC.ZONE, cz = (j + 0.5) * SEC.ZONE, t = hub.tileJson(Math.floor((cx + hub.half) / hub.T), Math.floor((cz + hub.half) / hub.T));
      const len = new Map();
      for (const r of (t && t.roads) || []) if (r.n) for (let q = 1; q < r.p.length; q++) {
        const a = r.p[q - 1], b = r.p[q], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        if (Math.floor(mx / SEC.ZONE) === i && Math.floor(mz / SEC.ZONE) === j) len.set(r.n, (len.get(r.n) || 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
      }
      let best = '', bl = 0; for (const [name, l] of len) if (l > bl) { bl = l; best = name; }
      if (best) n = `${best} area`;
    }
  } catch { /* keep the code name */ }
  ZONE_NAMES.set(key, n); return n;
}
const HOOD_ADJ = {};   // city -> { 'i,j': points }, room for city events and government work later
function hoodAt(city, x, z) {
  const ctx = CITY_CTX[city]; if (!ctx) return null;
  const [i, j] = SEC.zoneOf(x, z), k = `${i},${j}`;
  const police = ctx.layout.doors.police ? [ctx.layout.doors.police] : [];
  const score = SEC.zoneScore(city, i, j, police, hoodBonusMap(city).get(k) || 0, (HOOD_ADJ[city] && HOOD_ADJ[city][k]) || 0);
  return { key: `${city}:${k}`, name: zoneLabel(city, i, j), score, cat: SEC.categoryOf(score) };
}
const sendHood = (p, force) => {
  if (p.room !== 'street') { if (p.hoodKey) { p.hoodKey = ''; p.socket.emit('hood', null); } return; }
  const h = hoodAt(p.city, p.x, p.z); if (!h) return;
  const sig = `${h.key}:${h.cat}`; if (!force && p.hoodKey === sig) return;
  p.hoodKey = sig; p.hood = h; p.socket.emit('hood', { name: h.name, cat: h.cat, score: h.score });
};
setInterval(() => { for (const p of players.values()) if (p.socket) sendHood(p); }, 2000).unref();
// Automatic payment of guards and security equipment, one day at a time, from the owner's cash (online or offline).
// Takes `amount` from cash first, then from the savings balance of an open bank account. Works for online owners and offline ones.
function secTake(o, row, bk, id, amount) {
  const cash = o ? o.cash : row.cash, bal = bk && bk.open ? bk.bal : 0;
  if (cash + bal < amount) return false;
  const fromCash = Math.min(cash, amount), fromBank = amount - fromCash;
  if (o) o.cash -= fromCash; else if (fromCash) { q.creditCash.run(-fromCash, id); row.cash -= fromCash; }
  if (fromBank) bk.bal -= fromBank;
  return true;
}
function secAutoTick() {
  const now = Date.now();
  for (const city of CITY_IDS) for (const [id, rec] of LOTS[city]) {
    const s = rec.house && rec.house.sec; if (!s || !s.auto || SEC.isEmpty(s)) continue;
    const due = SEC.dueNow(s, now); if (!due.length) continue;
    const o = byUser.get(rec.owner), row = o ? null : q.userById.get(rec.owner);
    if (!o && !row) continue;
    const bk = o ? o.bank : parseBank(row.bank), bankBefore = bk.bal;
    let paid = 0, lapsed = false;
    for (const d of due) {
      if (!secTake(o, row, bk, rec.owner, d.cost)) { lapsed = true; continue; }
      paid += d.cost; SEC.payOne(s, d, now);
    }
    if (!o && bk.bal !== bankBefore) q.setBank.run(JSON.stringify(bk), rec.owner);
    if (paid) { if (o) notice(o, `Security paid automatically: ₦${paid}.`); saveLot(city, id); }
    if (lapsed && (!s.warnedAt || now - s.warnedAt > 6 * 3600 * 1000)) { s.warnedAt = now; if (o) notice(o, 'Not enough cash or savings to pay your security. Guards and equipment will stop working.'); }
  }
}
setInterval(secAutoTick, Number(process.env.SEC_TICK_MS) || 60000).unref();


// ---------- Random NPC street robbery (rules in robbery.js) ----------
// Only online players, only on foot in the street, never inside a house, shop or bunker, never offline. Pocket cash only; the bank is untouched.
const robRand = () => (process.env.ROBBERY_RAND !== undefined ? Number(process.env.ROBBERY_RAND) : Math.random());
const robCtx = (p) => ({ level: levelNow(p.bank.prog), day: dayKey(), inRace: Boolean(raceOf(p)) });
function robberyStart(p, force) {
  const hood = hoodAt(p.city, p.x, p.z) || { score: 50, cat: 'Moderate' }, now = Date.now(), ctx = robCtx(p);
  if (p.rob) return;
  const amount = ROB.takeAmount(p.cash);
  p.rob = { id: Math.random().toString(36).slice(2, 8), amount, zone: hood.score, until: now + ROB.CFG.answerMs };
  p.robLast = now;
  p.robDay = p.robDay && p.robDay.d === ctx.day ? { d: ctx.day, n: p.robDay.n + 1 } : { d: ctx.day, n: 1 };
  p.stress = clampStress(p.stress + 4);
  p.socket.emit('robbery', { id: p.rob.id, amount, ms: ROB.CFG.answerMs, canCall: ROB.callAvailable(hood.score), area: hood.cat });
  p.rob.timer = setTimeout(() => robberyAnswer(p, 'cooperate', p.rob && p.rob.id), ROB.CFG.answerMs + 500);
}
function robberyAnswer(p, choice, id) {
  const r = p.rob; if (!r || r.id !== id || !p.socket.connected) return;
  clearTimeout(r.timer); p.rob = null;
  if (p.room !== 'street') { p.socket.emit('robberyResult', { win: true, lose: 0, text: 'You slipped inside and lost him.' }); return; }
  const lvl = levelNow(p.bank.prog);
  const res = ROB.resolve(choice, p, { amount: r.amount, stamina: p.attrs.stamina, defence: defenceRating(p.attrs, lvl), zoneScore: r.zone, canCall: ROB.callAvailable(r.zone) }, robRand);
  p.cash = Math.max(0, p.cash - res.lose);
  if (res.hurt) p.health = Math.max(1, p.health - res.hurt);
  p.socket.emit('robberyResult', { win: res.win, lose: res.lose, text: res.text, hurt: res.hurt });
  notice(p, res.text);
}
setInterval(() => {
  const now = Date.now();
  for (const p of players.values()) {
    if (!p.socket || !p.socket.connected) continue;
    const ctx = robCtx(p);
    if (!ROB.eligible(p, now, ctx)) continue;
    const hood = hoodAt(p.city, p.x, p.z); if (!hood) continue;
    if (Math.random() < ROB.chance(hood.score, gameHourNow(), defenceRating(p.attrs, ctx.level))) robberyStart(p);
  }
}, Number(process.env.ROBBERY_TICK_MS) || ROB.CFG.tickMs).unref();
const atBoutique = (p) => p.room === 'boutique' && venueOpen('boutique');
function sendAraShop(p, force = true) {
  const here = atBoutique(p);
  if (!force && here === p.araHere) return;
  p.araHere = here;
  p.socket.emit('araShop', { here, items: PREMIUM_ITEMS.map((x) => ({ key: x.key, label: x.label, group: x.group, price: x.price, k: x.k, id: x.id, lock: lockOf(x.req, p.bank.prog) })), owned: [...p.araOwn], vip: p.vip > 0 });
}
const sendAttrs = (p) => p.socket.emit('attrs', attrsInfo(p.attrs, levelNow(p.bank.prog)));
const sendSkills = (p) => p.socket.emit('skills', skillsInfo(p));
function phonesInfo(p) {
  return {
    here: p.room === 'shop' && venueOpen('shop'),
    active: p.handsets.active,
    list: PHONE_IDS.map((id) => ({ id, label: PHONES[id].label, brand: PHONES[id].brand, cost: PHONES[id].cost, camera: PHONES[id].camera, color: PHONES[id].color, text: PHONES[id].text, owned: p.handsets.owned.includes(id) })),
  };
}
function laptopsInfo(p) {
  return {
    here: p.room === 'shop' && venueOpen('shop'),
    owned: p.laptop,
    list: LAPTOP_IDS.map((id) => ({ id, label: LAPTOPS[id].label, tier: LAPTOPS[id].tier, color: LAPTOPS[id].color, text: LAPTOPS[id].text, cost: LAPTOPS[id].cost, price: Math.max(0, LAPTOPS[id].cost - (p.laptop ? Math.floor(LAPTOPS[p.laptop].cost / 2) : 0)), owned: p.laptop === id, better: laptopTier(p.laptop) < LAPTOPS[id].tier })),
  };
}
const sendLaptops = (p) => p.socket.emit('laptops', laptopsInfo(p));
const sendPhones = (p) => p.socket.emit('phones', phonesInfo(p));
// Skill, story and laptop requirements together.
function qualifyP(p, job) {
  const q = qualifies(job, allFlags(p), p.skills, p.rep);
  if (!q.ok) return q;
  const w = laptopWhy(job, p.laptop);
  return w ? { ok: false, why: w } : q;
}
// Where a new job goes: the main slot, or the first free part-time slot (null when both part-time slots are full).
function slotFor(p, job) {
  if (!job.part) return 'main';
  if (!p.job2Id) return 'part';
  if (!p.job3Id) return 'extra';
  return null;
}
// Visiting another city: you may only enter a few public places, plus the workplace of a job you took in that city.
// (Friends' houses and plots you own are handled separately.) At home in your own city you can enter everything.
const VISITOR_VENUES = ['jobs', 'club', 'hotel', 'eventcenter', 'terminal', 'airport', 'hospital'];
const jobCityOf = (p, slot) => p.jobCity[slot] || p.homeCity;
function visitVenues(p) {
  if (p.city === p.homeCity) return null;
  const ok = new Set(VISITOR_VENUES);
  for (const sl of ['main', 'part', 'extra']) {
    const j = slotJob(p, sl);
    if (j && !j.remote && jobCityOf(p, sl) === p.city) ok.add(j.room);
  }
  return ok;
}
const visitText = (p) => `You are only visiting ${CITIES[p.city].name}. You can go to the Jobs Center, the hotel, the Event Centre, the club and transport here, or to a workplace where you got a job.`;
function jobSummary(p, slot, now) {
  const j = slotJob(p, slot);
  if (!j) return null;
  const perk = perkOf(j, p.skills);
  return { cityId: jobCityOf(p, slot), cityName: CITIES[jobCityOf(p, slot)].name, title: j.title, pay: payFor(p, j), perk: perk.text, part: Boolean(j.part), room: j.room, open: venueOpen(j.room), hours: hoursText(ROOMS[j.room].hours), cooldownLeft: Math.max(0, Math.ceil((p[SLOTS[slot].last] + WORK_COOLDOWN_MS - now) / 1000)) };
}
function jobsInfo(p) {
  const mult = (world.event && world.event.payMult) || 1;
  return {
    here: p.room === 'jobs' && venueOpen('jobs'),
    current: p.jobId,
    current2: p.job2Id,
    current3: p.job3Id,
    list: JOBS.filter((j) => jobInCity(j, p.city)).filter((j) => !j.hidden || qualifyP(p, j).ok || (j.hidden && allFlags(p).includes(j.flag))).map((j) => {
      const q = qualifyP(p, j);
      return {
        id: j.id, title: j.title, part: Boolean(j.part), perk: perkOf(j, p.skills).text, pay: payFor(p, j), where: j.remote ? 'Home (remote)' : placeName(p.city, j.room, ROOMS[j.room].name),
        req: (j.req ? `${SKILLS[j.req.skill].label} ${j.req.level}${j.ref && allFlags(p).includes(j.ref) ? ' (referral)' : ''}` : j.hidden ? 'Referral' : j.flag ? 'Story' : 'None') + (j.laptop ? ` + ${LAPTOPS[LAPTOP_IDS.find((id) => LAPTOPS[id].tier >= j.laptop)].label}+` : ''),
        qualified: q.ok, why: q.why,
      };
    }),
  };
}
// The vehicle of this kind the player drives: the last one of that kind in their list (using one moves it to the end).
const activeVehicle = (p, kind) => { for (let k = p.vehicles.length - 1; k >= 0; k--) if (VEHICLES[p.vehicles[k]].kind === kind && !isParked(p.garage, p.vehicles[k])) return p.vehicles[k]; return null; };
function vehiclesInfo(p) {
  return {
    here: p.room === 'garage' && venueOpen('garage'),
    list: VEHICLE_IDS.map((id) => ({ id, label: VEHICLES[id].label, cost: VEHICLES[id].cost, text: VEHICLES[id].text, tier: VEHICLES[id].tier, kind: VEHICLES[id].kind, model: VEHICLES[id].model || null, owned: p.vehicles.includes(id), using: activeVehicle(p, VEHICLES[id].kind) === id, lock: lockOf(vehicleReq(needVehicle(VEHICLES[id].tier)), p.bank.prog) })),
  };
}
const sendVehicles = (p) => p.socket.emit('vehicles', vehiclesInfo(p));
const hasCar = (p) => Boolean(activeVehicle(p, 'car'));
const sendStaff = (p) => p.socket.emit('staff', staffInfo(p.staff, p.cash, hasCar(p)));

// ----- Bank: every movement of money goes through bankCommit, so there is always a record -----
// Saves the player and writes the transaction lines in ONE database step. Either both happen or neither.
// ---------- Levels, missions and achievements (rules in progress.js; the state lives in p.bank.prog) ----------
const ownedLots = (p) => { let n = 0; for (const city of CITY_IDS) for (const rec of LOTS[city].values()) if (rec.owner === p.userId) n++; return n; };
const progCtx = (p) => ({ cash: p.cash, bal: p.bank.bal, vehicles: p.vehicles.length, friends: p.friendRowsCache ? p.friendRowsCache.filter((r) => r.status === 'friend').length : 0, lots: ownedLots(p) });
function progApply(p, r) {
  if (r.cash) p.cash += r.cash;
  for (const m of r.msgs) notice(p, m);
  if (r.cash || r.msgs.length) p.progDirty = true;
}
// Something happened that counts towards missions: ev is shift, earn, place, buy, chat, knock, save, act, trip, send, spend.
function progGain(p, ev, n = 1, room) {
  if (!p || !p.bank) return;
  progApply(p, progRecord(p.bank.prog, ev, n, Date.now(), p.name, room));
  p.progDirty = true;
}
const needLevel = (p, lvl, what) => {
  if (levelNow(p.bank.prog) >= lvl) return false;
  notice(p, `${what} unlocks at level ${lvl}. You are level ${levelNow(p.bank.prog)}. Check the Activities app.`);
  return true;
};
// ---------- Shared Transport & Delivery career (rules in career.js; Taxi and Delivery are separate apps on one driver profile) ----------
const carTierOf = (p) => { const id = activeVehicle(p, 'car'); return id ? VEHICLES[id].tier : ''; };
const careerOf = (p) => careerView(p.bank.prog, carTierOf(p));
const tierNow = (p) => tierOf(p.bank.prog.st);
function careerDone(p, a, k, pay, s, before) {
  recordJob(p.bank.prog, { a, k, pay, s }, progDay(Date.now()), Date.now());
  const after = tierNow(p);
  if (after > before) notice(p, `Career tier ${TIERS[after].name}! Advanced jobs are open and every job pays ${after * 2}% more.`);
}
// ---------- Delivery Driver career (rules in delivery.js; the job lives in p.deliv until it is done) ----------
const DELIV_KIND = Object.fromEntries(DELIV_KINDS.map((k) => [k.id, k]));
const pointName = (p, pt) => (pt.venue ? placeName(ctxOf(p).id, pt.venue, ROOMS[pt.venue].name) : `House ${pt.plot + 1}`);
const delivView = (p) => {
  const st = p.bank.prog.st, lvl = courierLevel(st.deliv);
  const now = Date.now(), j = p.deliv;
  return {
    career: careerOf(p), locked: DELIV_KINDS.filter((k) => (k.tier || 0) > tierNow(p)).map((k) => ({ id: k.id, title: k.title, icon: k.icon, need: TIERS[k.tier].name })),
    here: p.room === 'depot' && venueOpen('depot'), level: lvl, deliveries: st.deliv, next: NEXT_AT(st.deliv), earned: Math.floor(st.delM), hasRide: Boolean(activeVehicle(p, 'car') || activeVehicle(p, 'bike')),
    offers: (p.dOffers || []).map((o, i) => ({ i, kind: o.kind, title: DELIV_KIND[o.kind].title, icon: DELIV_KIND[o.kind].icon, text: DELIV_KIND[o.kind].text, pick: pointName(p, o.pick), drop: pointName(p, o.drop), route: o.route, limit: o.limit, pay: o.pay })),
    job: j ? { kind: j.kind, title: DELIV_KIND[j.kind].title, icon: DELIV_KIND[j.kind].icon, stage: j.stage, pay: j.pay, secondsLeft: Math.max(0, Math.ceil((j.endsAt - now) / 1000)), pick: { ...j.pick, name: pointName(p, j.pick) }, drop: { ...j.drop, name: pointName(p, j.drop) } } : null,
  };
};
const sendDeliv = (p) => p.socket.emit('delivery', delivView(p));
function delivFinish(p, why) {
  if (!p.deliv) return;
  p.deliv = null;
  if (why) notice(p, why);
  sendDeliv(p);
}
setInterval(() => {
  const now = Date.now();
  for (const p of players.values()) {
    const j = p.deliv;
    if (!j) continue;
    if (p.city !== j.city || jailLeft(p)) { delivFinish(p, 'The delivery was cancelled.'); continue; }
    if (p.trip) continue;   // walking out through the Map is fine; the clock keeps running
    if (now > j.endsAt) { delivFinish(p, 'Too late! The customer cancelled the delivery.'); continue; }
    if (p.room !== 'street' || !p.drive) continue;       // you must be driving, on the street
    const t = j.stage === 'pickup' ? j.pick : j.drop;
    if (Math.hypot(p.x - t.x, p.z - t.z) > REACH) continue;
    if (j.stage === 'pickup') {
      j.stage = 'deliver';
      notice(p, `Package collected! Now drive to ${pointName(p, j.drop)}.`);
      sendDeliv(p);
    } else {
      const before = courierLevel(p.bank.prog.st.deliv), tBefore = tierNow(p);
      const pay = finalPay(j, now), dstars = jobStars(j.endsAt - now, (j.limit + 15) * 1000);
      p.deliv = null;
      p.cash += pay;
      addFlow(p.bank, pay);
      progGain(p, 'delivery'); progGain(p, 'delmoney', pay); progGain(p, 'earn', pay); progGain(p, 'drate', dstars);
      careerDone(p, 'delivery', j.kind, pay, dstars, tBefore);
      notice(p, `Delivered! You earned ₦${pay.toLocaleString('en-NG')}.`);
      const after = courierLevel(p.bank.prog.st.deliv);
      if (after > before) notice(p, `Courier level ${after}! Deliveries now pay ${Math.round((after - 1) * 5)}% more.`);
      save(p);
      sendDeliv(p);
    }
  }
}, 1000);

// ---------- Taxi Driver career (rules in taxi.js; p.taxi = { on, req, job }) ----------
const taxiState = (p) => (p.taxi || (p.taxi = { on: false, req: null, job: null, nextAt: 0 }));
const fareOf = (p, rq) => roundPay(baseFare(rq, taxiLevel(p.bank.prog.st.fares)) * careerBonus(tierNow(p)));
const taxiView = (p) => {
  const t = taxiState(p), st = p.bank.prog.st, lvl = taxiLevel(st.fares), now = Date.now();
  const rq = t.req, j = t.job;
  return {
    on: t.on, level: lvl, fares: st.fares, next: taxiNext(st.fares), earned: Math.floor(st.taxiM), career: careerOf(p), kinds: FARE_KINDS.map((k) => ({ id: k.id, title: k.title, need: TIERS[k.tier].name, open: k.tier <= tierNow(p) && (!k.vip || ['Classic', 'Premium', 'Luxury', 'Supercar'].includes(carTierOf(p))), vip: Boolean(k.vip) })), rating: st.rateN ? Math.round((st.rateSum / st.rateN) * 10) / 10 : 0,
    hasCar: Boolean(activeVehicle(p, 'car')),
    request: rq ? { name: rq.name, pick: pointName(p, rq.pick), drop: pointName(p, rq.drop), ride: rq.ride, kind: rq.kind, fare: fareOf(p, rq), secondsLeft: Math.max(0, Math.ceil((rq.expires - now) / 1000)) } : null,
    job: j ? { name: j.name, stage: j.stage, fare: j.fare, secondsLeft: Math.max(0, Math.ceil((j.endsAt - now) / 1000)), pick: { ...j.pick, name: pointName(p, j.pick) }, drop: { ...j.drop, name: pointName(p, j.drop) } } : null,
  };
};
const sendTaxi = (p) => p.socket.emit('taxi', taxiView(p));
function taxiEnd(p, why) {
  const t = taxiState(p);
  t.job = null; t.req = null; t.nextAt = Date.now() + 6000;
  if (why) notice(p, why);
  sendTaxi(p);
}
setInterval(() => {
  const now = Date.now();
  for (const p of players.values()) {
    const t = p.taxi;
    if (!t || !t.on) continue;
    const j = t.job;
    if (p.city !== t.city || jailLeft(p)) { t.on = false; taxiEnd(p, 'You went off duty.'); continue; }
    const car = p.drive && p.drive.kind === 'car';
    if (!j) {
      if (t.req && now > t.req.expires) { t.req = null; t.nextAt = now + 5000; sendTaxi(p); }
      if (!t.req && car && p.room === 'street' && !p.deliv && now >= t.nextAt) {
        const r = makeRequest(ctxOf(p).layout, { x: p.x, z: p.z }, Math.random, tierNow(p), carTierOf(p));
        t.nextAt = now + 8000 + Math.random() * 7000;
        if (r) { t.req = { ...r, expires: now + REQUEST_SECONDS * 1000 }; notice(p, 'New taxi request!'); sendTaxi(p); }
      }
      continue;
    }
    if (p.trip) continue;
    if (now > j.endsAt) { taxiEnd(p, j.stage === 'pickup' ? 'Too late! The passenger found another ride.' : 'Too slow! The passenger got out and left without paying.'); continue; }
    if (p.room !== 'street' || !car) continue;
    const pt = j.stage === 'pickup' ? j.pick : j.drop;
    if (Math.hypot(p.x - pt.x, p.z - pt.z) > TAXI_REACH) continue;
    if (j.stage === 'pickup') {
      j.stage = 'deliver'; j.endsAt = now + j.dropLimit * 1000; j.total = j.dropLimit * 1000;
      notice(p, `${j.name} is in. Take them to ${pointName(p, j.drop)}.`);
      sendTaxi(p);
    } else {
      const before = taxiLevel(p.bank.prog.st.fares), tBefore = tierNow(p);
      const st = taxiStars(j.endsAt - now, j.total), tip = tipFor(j.fare, st), pay = j.fare + tip;
      t.job = null; t.nextAt = now + 6000;
      p.cash += pay; addFlow(p.bank, pay);
      progGain(p, 'fare'); progGain(p, 'taxim', pay); progGain(p, 'earn', pay); progGain(p, 'rate', st);
      careerDone(p, 'taxi', j.kind || 'standard', pay, st, tBefore);
      notice(p, `Fare done! ${'★'.repeat(st)} You earned ₦${pay.toLocaleString('en-NG')}${tip ? ` (₦${tip.toLocaleString('en-NG')} tip)` : ''}.`);
      const after = taxiLevel(p.bank.prog.st.fares);
      if (after > before) notice(p, `Taxi level ${after}! Fares now pay ${Math.round((after - 1) * 5)}% more.`);
      save(p); sendTaxi(p);
    }
  }
}, 1000);

// ---------- Special Events (rules in special.js): one at a time, for everyone; a token shop to spend what they earn ----------
const SPECIAL_EVERY_MS = Number(process.env.SPECIAL_EVERY_MS) || 0;
const nextSpecialIn = () => SPECIAL_EVERY_MS || (40 + Math.random() * 30) * 60 * 1000;
world.special = null;                                           // { id, endsAt, cities: { cityId: { chests | cps } }, results: [{ name, ms }], paid }
world.nextSpecialAt = Date.now() + (SPECIAL_EVERY_MS || 20 * 60 * 1000);
world.lastSpecial = null;
const tidy = (pt) => ({ x: pt.x, z: pt.z });
function startSpecial(id) {
  const def = SPECIALS[id], cities = {};
  for (const cid of CITY_IDS) {
    const pts = spreadPoints(CITY_CTX[cid].layout, id === 'hunt' ? CHEST_COUNT : CHECKPOINTS, Math.random, id === 'hunt' ? 70 : 90);
    cities[cid] = id === 'hunt' ? { chests: pts.map((pt) => ({ ...tidy(pt), got: false })) } : { cps: pts.map(tidy) };
  }
  world.special = { id, endsAt: Date.now() + SPECIAL_SECONDS * 1000, cities, results: [] };
  world.lastSpecial = id;
  for (const p of players.values()) { p.rally = null; notice(p, `${def.icon} ${def.title} has started! Open Activities, then Events.`); sendSpecial(p); }
}
function endSpecial() {
  const sp = world.special;
  if (!sp) return;
  world.special = null;
  world.nextSpecialAt = Date.now() + nextSpecialIn();
  const top = [...sp.results].sort((a, b) => a.ms - b.ms).slice(0, 3);
  top.forEach((r, i) => {
    const pr = RALLY_PRIZES[i], pl = [...players.values()].find((x) => x.userId === r.userId);
    if (pl) { pl.cash += pr.cash; pl.bank.prog.tok += pr.tok; pl.progDirty = true; notice(pl, `Rally place ${i + 1}! +₦${pr.cash.toLocaleString('en-NG')} and ${pr.tok} tokens.`); save(pl); }
  });
  for (const p of players.values()) { p.rally = null; notice(p, `${SPECIALS[sp.id].title} is over.`); sendSpecial(p); }
}
const myRally = (p) => { const sp = world.special; return sp && sp.id === 'rally' && p.rally && p.rally.city === p.city ? p.rally : null; };
function specialView(p) {
  const sp = world.special, now = Date.now(), pr = p.bank.prog;
  const out = { tokens: pr.tok, nextInSeconds: sp ? 0 : Math.max(0, Math.ceil((world.nextSpecialAt - now) / 1000)),
    shop: SHOP.map((s) => ({ id: s.id, name: s.name, text: s.text, cost: s.cost, owned: Boolean(s.badge && pr.bd.includes(s.badge)) })), active: null };
  if (!sp) return out;
  const def = SPECIALS[sp.id], c = sp.cities[p.city] || {};
  const a = { id: sp.id, icon: def.icon, title: def.title, text: def.text, secondsLeft: Math.max(0, Math.ceil((sp.endsAt - now) / 1000)), target: null };
  if (sp.id === 'hunt') {
    const left = (c.chests || []).filter((x) => !x.got);
    a.found = (c.chests || []).length - left.length; a.total = (c.chests || []).length;
    let best = null, bd = 1e9; for (const ch of left) { const d = Math.hypot(ch.x - p.x, ch.z - p.z); if (d < bd) { bd = d; best = ch; } }
    if (best) a.target = { x: best.x, z: best.z, name: 'Treasure chest' };
  } else {
    const r = myRally(p);
    a.joined = Boolean(r); a.total = (c.cps || []).length; a.found = r ? r.idx : 0;
    if (r && r.idx < a.total) a.target = { ...c.cps[r.idx], name: `Checkpoint ${r.idx + 1}` };
    a.finished = Boolean(r && r.done); a.myMs = r && r.done ? r.ms : 0;
    a.results = [...sp.results].sort((x, y) => x.ms - y.ms).slice(0, 5).map((x) => ({ name: x.name, ms: x.ms }));
  }
  out.active = a;
  return out;
}
const sendSpecial = (p) => p.socket.emit('special', specialView(p));
setInterval(() => {
  const now = Date.now();
  if (!world.special) { if (now >= world.nextSpecialAt) { const pool = SPECIAL_IDS.filter((x) => x !== world.lastSpecial); startSpecial(pool[Math.floor(Math.random() * pool.length)] || SPECIAL_IDS[0]); } return; }
  const sp = world.special;
  if (now >= sp.endsAt) return endSpecial();
  for (const p of players.values()) {
    if (p.room !== 'street' || p.trip || jailLeft(p)) continue;
    const c = sp.cities[p.city];
    if (!c) continue;
    if (sp.id === 'hunt') {
      const ch = c.chests.find((x) => !x.got && Math.hypot(x.x - p.x, x.z - p.z) <= CHEST_REACH);
      if (!ch) continue;
      ch.got = true;
      const cash = CHEST_PAY.cash + Math.floor(Math.random() * 5) * 1000;
      p.cash += cash; addFlow(p.bank, cash); p.bank.prog.tok += CHEST_PAY.tok;
      progGain(p, 'chest'); progGain(p, 'earn', cash);
      notice(p, `🧰 Treasure found! +₦${cash.toLocaleString('en-NG')} and ${CHEST_PAY.tok} token.`);
      save(p);
      for (const q of players.values()) if (q.city === p.city) sendSpecial(q);
      if (CITY_IDS.every((cid) => sp.cities[cid].chests.every((x) => x.got))) endSpecial();
    } else {
      const r = myRally(p);
      if (!r || r.done || !p.drive || p.drive.kind !== 'car') continue;
      const pt = c.cps[r.idx];
      if (!pt || Math.hypot(pt.x - p.x, pt.z - p.z) > CP_REACH) continue;
      r.idx++;
      if (r.idx < c.cps.length) { notice(p, `Checkpoint ${r.idx} of ${c.cps.length}!`); sendSpecial(p); continue; }
      r.done = true; r.ms = now - r.startAt;
      sp.results.push({ userId: p.userId, name: p.name, ms: r.ms });
      p.cash += RALLY_PAY.cash; addFlow(p.bank, RALLY_PAY.cash); p.bank.prog.tok += RALLY_PAY.tok;
      progGain(p, 'rally'); progGain(p, 'earn', RALLY_PAY.cash);
      notice(p, `🏁 Finished in ${(r.ms / 1000).toFixed(1)} s! +₦${RALLY_PAY.cash.toLocaleString('en-NG')} and ${RALLY_PAY.tok} token. Prizes for the top 3 are paid when the rally ends.`);
      save(p);
      for (const q of players.values()) sendSpecial(q);
    }
  }
}, 1000);
// ---------- Relationships (rules in love.js; table couples) ----------
const coupleRow = (uid) => q.coupleOf.get(uid, uid) || null;
const partnerId = (c, uid) => (c.a === uid ? c.b : c.a);
const nameOfUser = (uid) => (q.userById.get(uid) || {}).username || 'someone';
function loveView(p) {
  const now = Date.now(), c = coupleRow(p.userId);
  const out = { partner: null, ask: null, costs: { date: DATE_COST, ring: RING, gift: WEDDING_GIFT, divorce: DIVORCE_FEE, needLove: MARRY_LOVE }, candidates: [] };
  if (c) {
    const oid = partnerId(c, p.userId), v = coupleView(c, now);
    out.partner = { name: nameOfUser(oid), online: byUser.has(oid), ...v, stage: stageName(c.status), canMarry: canMarry(c, now) };
  } else {
    const rel = new Set((p.friendRowsCache || q.friendRows.all(p.userId)).filter((r) => r.status === 'friend').map((r) => r.id));
    for (const o of players.values()) if (o !== p && rel.has(o.userId) && !coupleRow(o.userId)) out.candidates.push(o.name);
  }
  const a = p.loveAskIn;
  if (a && now - a.at < ASK_SECONDS * 1000) out.ask = { from: a.name, kind: a.kind };
  else p.loveAskIn = null;
  return out;
}
const sendLove = (p) => p.socket.emit('love', loveView(p));
const loveBoth = (a, b) => { sendLove(a); if (b) sendLove(b); };

// ---------- Parties (rules in party.js): hosted on the street, shared by everyone in the city ----------
const PARTIES = new Map();   // host user id -> { hostId, host, city, x, z, name, endsAt, guests: Set(userId) }
const partyList = (p) => [...PARTIES.values()].filter((x) => x.city === p.city).map((x) => ({ host: x.host, name: x.name, x: x.x, z: x.z, secondsLeft: Math.max(0, Math.ceil((x.endsAt - Date.now()) / 1000)), guests: x.guests.size, mine: x.hostId === p.userId, here: p.room === 'street' && Math.hypot(p.x - x.x, p.z - x.z) <= PARTY_RADIUS, dist: p.room === 'street' ? Math.round(Math.hypot(p.x - x.x, p.z - x.z)) : -1 }));
const sendParties = (p) => p.socket.emit('parties', { list: partyList(p), cost: PARTY_COST, perGuest: GUEST_PAY, minutes: Math.round(PARTY_SECONDS / 60), cooldownLeft: Math.max(0, Math.ceil(((p.partyLast || 0) + PARTY_COOLDOWN_MS - Date.now()) / 1000)) });
const sendPartiesCity = (city) => { for (const o of players.values()) if (o.city === city) sendParties(o); };
setInterval(() => {
  const now = Date.now();
  for (const [hid, pt] of PARTIES) {
    if (now >= pt.endsAt) {
      PARTIES.delete(hid);
      const h = liveUser(hid);
      if (h) notice(h, `Your party is over. ${pt.guests.size} guest${pt.guests.size === 1 ? '' : 's'} came.`);
      sendPartiesCity(pt.city);
      continue;
    }
    for (const o of players.values()) {
      if (o.city !== pt.city || o.room !== 'street' || o.trip || jailLeft(o)) continue;
      if (Math.hypot(o.x - pt.x, o.z - pt.z) > PARTY_RADIUS) continue;
      for (const [k, v] of Object.entries(TICK_FX)) o[k] = Math.min(100, o[k] + v);
      if (o.userId === hid || pt.guests.has(o.userId)) continue;
      pt.guests.add(o.userId);
      notice(o, `🎉 You joined ${pt.host}'s party! Fun and social go up while you stay.`);
      progGain(o, 'party');
      const h = liveUser(hid);
      if (h && pt.guests.size <= GUEST_CAP) { h.cash += GUEST_PAY; addFlow(h.bank, GUEST_PAY); progGain(h, 'earn', GUEST_PAY); notice(h, `${o.name} joined your party! +₦${GUEST_PAY.toLocaleString('en-NG')}`); }
      sendPartiesCity(pt.city);
    }
  }
}, 5000);

// ---------- Recreation / Fun Spots (rules in recreation.js). Five spots per city: swim, cinema, fish, dance, football. One activity at a time; the server runs every timer. ----------
const REC_CACHE = {};
const spotsOf = (city) => REC_CACHE[city] || (REC_CACHE[city] = REC.spotsFor(CITY_CTX[city].layout, city));
const recNeed = (p, fx) => { for (const k of ['fun', 'social', 'clean', 'energy']) if (fx[k]) p[k] = Math.max(0, Math.min(100, p[k] + fx[k])); };
const recSpot = (p, kind, r = REC.REACH) => spotsOf(p.city).find((s) => s.kind === kind && REC.near(s, p, r)) || null;
const recRoom = (p) => REC.capRoom(p.recEarn, Date.now()).room;
function recPay(p, want) {   // cash from recreation is capped per hour
  const cr = REC.capRoom(p.recEarn, Date.now());
  const n = Math.max(0, Math.min(want, cr.room));
  p.recEarn = REC.addEarn(cr.state, n, Date.now());
  if (n) { p.cash += n; addFlow(p.bank, n); progGain(p, 'earn', n); }
  return n;
}
function recActive(p) {
  const r = p.rec;
  if (!r) return null;
  const now = Date.now();
  if (r.kind === 'swim' || r.kind === 'cinema') return { kind: r.kind, endsIn: Math.max(0, r.endsAt - now), total: r.total, withFriend: Boolean(r.withFriend) };
  if (r.kind === 'fish') return { kind: 'fish', state: r.state, catches: r.catches, earned: r.earned, last: r.last || '' };
  if (r.kind === 'dance') return { kind: 'dance', startsIn: Math.max(0, r.t0 + 0 - now), t0In: r.t0 - now, leadMs: REC.DANCE_LEAD_MS, beatMs: REC.BEAT_MS, beats: REC.DANCE_BEATS, hits: r.taps.length };
  if (r.kind === 'football') return { kind: 'football', left: r.left, goals: r.goals, last: r.last || '' };
  return null;
}
function recView(p) {
  const spots = spotsOf(p.city).map((s) => ({ kind: s.kind, x: s.x, z: s.z, icon: REC.SPOTS[s.kind].icon, title: REC.SPOTS[s.kind].title, text: REC.SPOTS[s.kind].text, fee: REC.SPOTS[s.kind].fee, dist: Math.round(Math.hypot(p.x - s.x, p.z - s.z)), here: REC.near(s, p) }));
  const fbWait = Math.max(0, Math.ceil(((p.recFb || 0) + REC.KICK_COOLDOWN_MS - Date.now()) / 1000));
  return { spots, active: recActive(p), cap: { room: recRoom(p), max: REC.EARN_CAP }, fbWait, fish: REC.FISH.map((f) => ({ name: f.name, min: f.min, max: f.max })), goalPay: REC.GOAL_PAY, kicks: REC.KICKS };
}
const sendRec = (p) => p.socket.emit('rec', recView(p));
function recEnd(p, text) { p.rec = null; if (text) notice(p, text); sendRec(p); }
function recDone(p, kind, fx, text) {
  recNeed(p, fx);
  progGain(p, 'rec');
  if (fx.xp) progGain(p, 'xp', fx.xp);
  notice(p, text);
  save(p);
}
setInterval(() => {
  const now = Date.now();
  for (const p of players.values()) {
    const r = p.rec;
    if (!r) continue;
    const spot = spotsOf(p.city).find((s) => s.kind === r.kind);
    if (p.room !== 'street' || p.trip || p.drive || jailLeft(p) || r.city !== p.city || !spot || !REC.near(spot, p, REC.STAY)) { recEnd(p, 'You walked away, so the activity stopped.'); continue; }
    if (r.kind === 'swim' || r.kind === 'cinema') {
      if (r.kind === 'cinema' && !r.withFriend) for (const o of players.values()) if (o !== p && o.rec && o.rec.kind === 'cinema' && o.city === p.city && isFriend(p, o)) { r.withFriend = true; o.rec.withFriend = true; }
      if (now >= r.endsAt) {
        const f = REC.FX[r.kind];
        const fx = { ...f, social: (f.social || 0) + (r.withFriend ? f.friendSocial || 0 : 0) };
        recDone(p, r.kind, fx, r.kind === 'swim' ? '🏊 What a swim! Fun and clean are way up.' : `🎬 Great film!${r.withFriend ? ' Watching with a friend gave extra social.' : ''}`);
        recEnd(p, '');
      }
    } else if (r.kind === 'fish') {
      if (r.state === 'wait' && now - r.castAt >= r.biteAt) { r.state = 'bite'; p.socket.emit('recBite'); }
      else if (r.state === 'bite' && now - r.castAt > r.biteAt + REC.BITE_WINDOW_MS + REC.LATENCY_MS) { r.state = 'idle'; r.last = 'It got away. Be quicker next time.'; sendRec(p); }
    } else if (r.kind === 'dance') {
      if (now >= r.t0 + REC.danceDoneAt()) {
        const hits = REC.danceScore(r.taps);
        const fx = REC.danceFx(hits);
        progGain(p, 'dance', hits >= 5 ? 1 : 0);
        recDone(p, 'dance', fx, `💃 ${hits} of ${REC.DANCE_BEATS} beats on time. ${hits >= 6 ? 'You own that floor!' : hits >= 3 ? 'Nice moves.' : 'Keep practising.'}`);
        recEnd(p, '');
      }
    }
  }
}, 250);

// ---------- Leaderboards (rules in boards.js): rebuilt at most every 30 seconds from the saved players plus everyone online ----------
let boardUsers = [], boardAt = 0;
function boardsFor(p) {
  const now = Date.now();
  if (now - boardAt > 30000) {
    boardAt = now;
    boardUsers = q.boardRows.all().map((r) => ({ id: r.id, name: r.username, cash: r.cash, bank: parseBank(r.bank) }));
  }
  const live = new Map([...players.values()].map((o) => [o.userId, { id: o.userId, name: o.name, cash: o.cash, bank: o.bank }]));
  return buildBoards(boardUsers.map((u) => live.get(u.id) || u), p.userId);
}

// ---------- Voice chat (rules in voice.js): proximity voice and friend calls. The audio goes phone to phone; the server picks who may connect. ----------
// Audio goes phone to phone. On many mobile networks (carrier NAT) that needs a relay (TURN). Three ways to give one:
//  1) VOICE_TURN_URL / VOICE_TURN_USER / VOICE_TURN_PASS (any TURN service), or
//  2) VOICE_METERED_URL = the full "credentials" link from a free metered.ca account (20 GB a month free); fetched at start and every hour.
let VOICE_ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, ...(process.env.VOICE_TURN_URL ? [{ urls: process.env.VOICE_TURN_URL.split(','), username: process.env.VOICE_TURN_USER || '', credential: process.env.VOICE_TURN_PASS || '' }] : [])];
const VOICE_STATIC = VOICE_ICE;
async function refreshVoiceIce() {
  const url = process.env.VOICE_METERED_URL;
  if (!url) return;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    if (Array.isArray(j) && j.length && j.every((x) => x && x.urls)) { VOICE_ICE = [...VOICE_STATIC, ...j.slice(0, 8).map((x) => ({ urls: x.urls, username: x.username, credential: x.credential }))]; console.log(`Voice relay servers loaded (${j.length}).`); }
  } catch (e) { console.log('Voice relay fetch failed:', e.message); }
}
refreshVoiceIce();
setInterval(refreshVoiceIce, 3600000).unref();
const voiceMuted = (a, b) => a.muted.has(b.userId) || b.muted.has(a.userId);
const sendCall = (p) => {
  const c = p.call ? liveUser(p.call) : null;
  p.socket.emit('call', { with: c ? c.name : null, ring: p.callIn && Date.now() - p.callIn.at < CALL_RING_SECONDS * 1000 ? p.callIn.name : null });
};
function voiceTick() {
  const on = [...players.values()].filter((o) => o.voiceOn);
  for (const p of on) {
    if (p.call && (!liveUser(p.call) || !liveUser(p.call).voiceOn)) { p.call = null; sendCall(p); }
    if (p.callIn && Date.now() - p.callIn.at >= CALL_RING_SECONDS * 1000) { p.callIn = null; sendCall(p); }
    const others = on.filter((o) => o !== p).map((o) => ({ userId: o.userId, name: o.name, sid: o.socket.id, x: o.x, z: o.z, city: o.city, room: o.room, space: spaceOf(o) }));
    const peers = pickPeers(p, spaceOf(p), others, (a, b) => voiceMuted(a, byUser.get(b.userId)), p.call);
    p.voiceSet = new Set(peers.map((x) => x.id));
    const sig = JSON.stringify(peers);
    if (sig !== p.voiceSig) { p.voiceSig = sig; p.socket.emit('voicePeers', { peers }); }
  }
}
setInterval(voiceTick, 1000);

// ---------- Garage and parking (rules in garage.js): private home garage + public car parks ----------
const LOT_CACHE = {};
const lotsOf = (cityId) => LOT_CACHE[cityId] || (LOT_CACHE[cityId] = lotsFor(CITY_CTX[cityId].layout, (id) => placeName(cityId, id, ROOMS[id] ? ROOMS[id].name : id)));
const homeDoorOf = (p) => (p.city === p.homeCity ? plotOf(p).door : null);
const zoneOfPlayer = (p) => (p.room === 'street' && !p.trip ? zoneAt({ x: p.x, z: p.z }, homeDoorOf(p), p.garage.g, lotsOf(p.city)) : null);
const whereName = (p, s) => (s.at === 'home' ? 'Home garage' : ((lotsOf(s.city).find((l) => l.id === s.at)) || { name: 'Car park' }).name);
function garageView(p) {
  const z = zoneOfPlayer(p), gar = p.garage;
  const lots = lotsOf(p.city).map((l) => ({ id: l.id, name: l.name, x: l.x, z: l.z, dist: p.room === 'street' ? Math.round(Math.hypot(p.x - l.x, p.z - l.z)) : -1 }));
  const hd = homeDoorOf(p);
  return {
    hasGarage: gar.g, garageCost: ownsHouse(p.userId) ? 0 : GARAGE_COST, slots: GARAGE_SLOTS, lotSlots: LOT_SLOTS, lotFee: LOT_FEE, valetFee: VALET_FEE,
    inHomeCity: p.city === p.homeCity, home: hd ? { x: hd.x, z: hd.z, dist: p.room === 'street' ? Math.round(Math.hypot(p.x - hd.x, p.z - hd.z)) : -1 } : null,
    zone: z ? { at: z.at, name: z.name } : null, lots,
    usedHome: parkedIn(gar, 'home', p.homeCity).length, usedLots: parkedIn(gar, 'lots', p.city).length,
    vehicles: p.vehicles.map((id) => {
      const s = gar.v[id], v = VEHICLES[id];
      return { id, label: v.label, kind: v.kind, tier: v.tier, parked: Boolean(s), where: s ? whereName(p, s) : null, city: s ? s.city : null, here: s ? s.city === p.city : true, active: !s && activeVehicle(p, v.kind) === id, here_zone: s && z ? s.at === z.at : false, ups: UP_IDS.map((c) => { const lv = upOf(gar, id)[c]; return { cat: c, label: UPGRADES[c].label, text: UPGRADES[c].text, level: lv, max: UP_MAX, cost: lv < UP_MAX ? upgradeCost(v.cost, c, lv + 1) : 0 }; }), kmh: Math.round(VEH[v.kind].max * v.speed * (1 + 0.04 * upOf(gar, id).engine) * 3.6) };
    }),
  };
}
const sendGarage = (p) => p.socket.emit('garage', garageView(p));
const sendVeh = (p) => { sendGarage(p); sendVehicles(p); };

// ---------- Racing (rules in race.js): player-created races, stakes in escrow, server-checked checkpoints ----------
const RACES = new Map();     // id -> race
let raceSeq = 0;
const raceOf = (p) => { for (const r of RACES.values()) if (r.entries.has(p.userId)) return r; return null; };
const raceUpTotal = (p, kind) => { const v = activeVehicle(p, kind); return v ? upTotal(upOf(p.garage, v)) : null; };
// Can this player enter a race with this vehicle rule right now?
function raceEligible(p, cls) {
  const kinds = ['car', 'bike'].filter((k) => activeVehicle(p, k));
  if (!kinds.length) return { ok: false, why: 'You need a vehicle that is not parked. See the Garage app.' };
  const okKind = kinds.find((k) => classOk(cls, k, raceUpTotal(p, k)));
  return okKind ? { ok: true, kind: okKind } : { ok: false, why: `Your vehicle does not fit the rule: ${CLASSES[cls]}.` };
}
const racePool = (r) => [...r.entries.values()].reduce((n, e) => n + e.stake, 0);
const raceNote = (r, msg) => { for (const id of r.entries.keys()) { const o = liveUser(id); if (o) notice(o, msg); } };
function raceDist(r, o) { return o && o.room === 'street' && o.city === r.city ? Math.round(Math.hypot(o.x - r.route.start.x, o.z - r.route.start.z)) : -1; }
// ----- Solo time-trials (rules in trial.js): the server runs the clock and checks every checkpoint; the course is the same for everyone -----
function trialView(p) {
  const lay = ctxOf(p).layout, now = Date.now(), t = p.trial;
  const courses = [];
  for (const c of COURSES) {
    const route = courseRoute(lay, p.city, c); if (!route) continue;
    const s = p.trials[c.id];
    courses.push({ id: c.id, name: c.name, km: Math.round(routeLength(route) / 100) / 10, pars: parsOf(route), best: s ? s.best : 0, medal: s ? s.medal : 0, dist: p.room === 'street' ? Math.round(Math.hypot(p.x - route.start.x, p.z - route.start.z)) : -1 });
  }
  return {
    courses, medals: MEDALS,
    run: t ? { id: t.id, name: COURSE_BY_ID.get(t.id).name, state: t.state, goIn: t.state === 'countdown' ? Math.max(0, Math.ceil((t.goAt - now) / 1000)) : 0, elapsedMs: t.state === 'running' ? Math.max(0, now - t.goAt) : 0, progress: { done: t.idx, total: t.route.cps.length }, target: t.state === 'running' ? t.route.cps[t.idx] : t.route.start } : null,
  };
}
function trialEnd(p, msg) { p.trial = null; if (msg) notice(p, msg); sendRace(p); }
function trialFinish(p, ms) {
  const t = p.trial, c = COURSE_BY_ID.get(t.id), medal = medalFor(ms, t.pars), prev = p.trials[t.id] || { best: 0, medal: 0 };
  const pay = rewardFor(prev.medal, medal);
  const rec = { best: prev.best ? Math.min(prev.best, ms) : ms, medal: Math.max(prev.medal, medal) };
  p.trials[t.id] = rec;
  q.setTrials.run(JSON.stringify(p.trials), p.userId);
  if (pay > 0) { p.cash += pay; addFlow(p.bank, pay); progGain(p, 'earn', pay); }
  progGain(p, 'race'); progGain(p, 'racexp', TRIAL_XP);
  const secs = (ms / 1000).toFixed(1), best = rec.best === ms && prev.best ? ' New personal best!' : '';
  notice(p, `⏱ ${c.name}: ${secs} s. ${medal ? `${MEDALS[medal]} medal.` : 'No medal this time.'}${best}${pay ? ` You earned ₦${pay.toLocaleString('en-NG')}.` : ''}`);
  p.trial = null; save(p); sendRace(p);
}
function trialTick() {
  const now = Date.now();
  for (const p of players.values()) {
    const t = p.trial; if (!t) continue;
    if (p.room !== 'street' || p.city !== t.city) { trialEnd(p, 'Time trial cancelled: you left the street.'); continue; }
    if (t.state === 'countdown') { if (now >= t.goAt) { t.state = 'running'; t.lastAt = now; notice(p, '⏱ GO!'); sendRace(p); } continue; }
    const ms = now - t.goAt;
    if (ms > timeLimitMs(t.pars)) { trialEnd(p, 'Time trial over: you ran out of time.'); continue; }
    if (!p.drive) continue;
    const tg = t.route.cps[t.idx];
    if (Math.hypot(p.x - tg.x, p.z - tg.z) > RACE_REACH) continue;
    const prev = t.idx === 0 ? t.route.start : t.route.cps[t.idx - 1];
    if (now - t.lastAt < (Math.hypot(tg.x - prev.x, tg.z - prev.z) / MAX_SPEED) * 1000) continue;   // faster than possible
    t.idx++; t.lastAt = now;
    if (t.idx >= t.route.cps.length) trialFinish(p, ms); else { notice(p, `Checkpoint ${t.idx} / ${t.route.cps.length}`); sendRace(p); }
  }
}
setInterval(trialTick, 250);
function raceView(p) {
  const now = Date.now(), mine = raceOf(p);
  const sum = (r) => ({ id: r.id, name: r.name, format: FORMATS[r.format].label, laps: r.laps, count: r.entries.size, max: r.max, minEntry: r.minEntry, split: SPLITS[r.split].label, cls: CLASSES[r.cls], pool: racePool(r), vis: r.vis, creator: r.creatorName, km: Math.round(raceLengthKm(r) * 10) / 10 });
  const out = {
    cfg: { minFloor: MIN_ENTRY_FLOOR, minCap: MIN_ENTRY_CAP, maxPlayers: MAX_PLAYERS, maxLaps: MAX_LAPS, formats: Object.entries(FORMATS).map(([id, f]) => ({ id, label: f.label, text: f.text })), classes: Object.entries(CLASSES).map(([id, l]) => ({ id, label: l })), splits: Object.entries(SPLITS).map(([id, x]) => ({ id, label: x.label })) },
    list: [...RACES.values()].filter((r) => r.city === p.city && r.state === 'open' && r.vis === 'public' && r !== mine).map(sum),
    mine: null, last: p.lastRace || null, cash: p.cash, trials: trialView(p),
  };
  if (mine) {
    const me = mine.entries.get(p.userId), t = mine.state === 'running' || mine.state === 'countdown' ? null : null;
    const idx = me.idx;
    const target = mine.state === 'running' && !me.done ? targetOf(mine, idx) : (mine.state === 'open' || mine.state === 'countdown') ? mine.route.start : null;
    out.mine = {
      ...sum(mine), state: mine.state, isCreator: mine.creatorId === p.userId, code: mine.creatorId === p.userId && mine.vis === 'private' ? mine.code : null, myStake: me.stake,
      goIn: mine.state === 'countdown' ? Math.max(0, Math.ceil((mine.goAt - now) / 1000)) : 0,
      elapsedMs: mine.state === 'running' ? Math.max(0, now - mine.goAt) : 0,
      progress: { done: idx, total: totalCheckpoints(mine) }, finished: me.done, myMs: me.ms || 0, target,
      entries: [...mine.entries.entries()].map(([id, e]) => ({ name: e.name, stake: e.stake, dist: raceDist(mine, liveUser(id)), done: e.done, ms: e.ms || 0, idx: e.idx })),
    };
  }
  return out;
}
const raceLengthKm = (r) => { let d = 0, prev = r.route.start; for (let l = 0; l < r.laps; l++) for (const c of r.route.cps) { d += Math.hypot(c.x - prev.x, c.z - prev.z); prev = c; } return d / 1000; };
const sendRace = (p) => p.socket.emit('race', raceView(p));
const sendRaceCity = (city) => { for (const o of players.values()) if (o.city === city) sendRace(o); };
const raceRefundOne = (r, uid, why) => {
  const e = r.entries.get(uid);
  if (!e) return;
  r.entries.delete(uid); q.escrowDelOne.run(r.id, uid);
  const o = liveUser(uid);
  if (o) { o.cash += e.stake; if (why) notice(o, why); save(o); sendRace(o); } else q.addCash.run(e.stake, uid);
};
function raceCancel(r, why) {
  for (const uid of [...r.entries.keys()]) raceRefundOne(r, uid, `${why} Your ₦${r.entries.get(uid).stake.toLocaleString('en-NG')} was refunded.`);
  q.escrowDel.run(r.id); RACES.delete(r.id); sendRaceCity(r.city);
}
function raceFinish(r) {
  if (r.state === 'done') return;
  r.state = 'done';
  const places = r.results.slice();                                   // user ids in finish order
  if (!places.length) { for (const uid of [...r.entries.keys()]) raceRefundOne(r, uid, `Nobody finished ${r.name}, so every stake was refunded.`); q.escrowDel.run(r.id); RACES.delete(r.id); sendRaceCity(r.city); return; }
  const stakes = Object.fromEntries([...r.entries].map(([id, e]) => [id, e.stake]));
  const pay = payouts(stakes, places, r.split);
  const rows = places.map((id, i) => ({ place: i + 1, name: r.entries.get(id).name, ms: r.entries.get(id).ms, won: pay[id] || 0 }));
  const dnf = [...r.entries].filter(([id]) => !places.includes(id)).map(([, e]) => e.name);
  const pool = racePool(r);
  for (const [uid, e] of r.entries) {
    const place = places.indexOf(uid) + 1, amt = pay[uid] || 0, o = liveUser(uid);
    if (amt > 0) { if (o) { o.cash += amt; addFlow(o.bank, amt); } else q.addCash.run(amt, uid); }
    if (o) {
      progGain(o, 'race'); progGain(o, 'racexp', stakeXp(e.stake, r.minEntry));
      if (place >= 1 && place <= 3 && places.length >= 2) progGain(o, 'podium');
      if (place === 1 && r.entries.size >= 2) progGain(o, 'racewin');
      if (amt > 0) { progGain(o, 'racewon', amt); progGain(o, 'earn', amt); }
      o.lastRace = { name: r.name, pool, rows, dnf, place, won: amt };
      notice(o, place ? `🏁 You finished ${place}${place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'} in ${r.name}${amt ? ` and won ₦${amt.toLocaleString('en-NG')}` : ''}.` : `🏁 ${r.name} is over. You did not finish, so your stake was lost.`);
      save(o);
    }
  }
  q.escrowDel.run(r.id);
  const city = r.city;
  for (const uid of r.entries.keys()) { const o = liveUser(uid); if (o) o.raceBeacon = null; }
  RACES.delete(r.id);
  for (const uid of r.entries.keys()) { const o = liveUser(uid); if (o) { r.entries.delete(uid); sendRace(o); } }
  sendRaceCity(city);
}
setInterval(() => {
  const now = Date.now();
  for (const r of [...RACES.values()]) {
    if (r.state === 'open') {
      if (now - r.openedAt > LOBBY_SECONDS * 1000) { raceCancel(r, 'Nobody started the race in time.'); continue; }
      for (const uid of [...r.entries.keys()]) if (!liveUser(uid)) { if (uid === r.creatorId) { raceCancel(r, 'The creator left.'); break; } raceRefundOne(r, uid); }
      continue;
    }
    if (r.state === 'countdown') {
      if (now >= r.goAt) { r.state = 'running'; r.endsAt = r.goAt + raceSeconds(r) * 1000; raceNote(r, '🏁 GO!'); sendRaceCity(r.city); }
      continue;
    }
    if (r.state !== 'running') continue;
    for (const [uid, e] of r.entries) {
      if (e.done) continue;
      const o = liveUser(uid);
      if (!o || !o.drive || o.room !== 'street' || o.city !== r.city) continue;
      const tg = targetOf(r, e.idx);
      if (Math.hypot(o.x - tg.x, o.z - tg.z) > RACE_REACH) continue;
      const prev = e.idx === 0 ? r.route.start : targetOf(r, e.idx - 1);
      const need = (Math.hypot(tg.x - prev.x, tg.z - prev.z) / MAX_SPEED) * 1000;        // faster than this is not possible
      if (now - e.lastAt < need) continue;
      e.idx++; e.lastAt = now;
      if (e.idx >= totalCheckpoints(r)) {
        e.done = true; e.ms = now - r.goAt; r.results.push(uid);
        if (!r.firstAt) r.firstAt = now;
        notice(o, `🏁 You finished in ${(e.ms / 1000).toFixed(1)} s! Waiting for the others…`);
      } else notice(o, `Checkpoint ${e.idx} / ${totalCheckpoints(r)}`);
      sendRace(o);
    }
    const allDone = [...r.entries.values()].every((e) => e.done);
    if (allDone || now > r.endsAt || (r.firstAt && now - r.firstAt > FINISH_WINDOW_SECONDS * 1000)) raceFinish(r);
  }
}, 250);
setInterval(() => { for (const p of players.values()) if (raceOf(p)) sendRace(p); }, 2000);

function sendProg(p) {
  progApply(p, progRecord(p.bank.prog, null, 0, Date.now(), p.name));   // pays unclaimed rewards after a reset
  p.progDirty = false;
  p.socket.emit('progress', progView(p.bank.prog, progCtx(p), Date.now(), p.name));
}
setInterval(() => {
  for (const p of players.values()) {
    if (p.drive) { p.driveMs = (p.driveMs || 0) + 3000; if (p.driveMs >= 60000) { p.driveMs -= 60000; progGain(p, 'drive', 1); } }
    if (p.trip) continue;
    progApply(p, progRecord(p.bank.prog, null, 0, Date.now(), p.name));   // day change and level-ups
    progApply(p, checkAch(p.bank.prog, progCtx(p)));
    if (p.progDirty) sendProg(p);
  }
}, 3000);

function bankCommit(p, entries) {
  if (!entries.length) return;
  try {
    db.exec('BEGIN');
    save(p);
    // The "after" numbers are worked out backwards from where the player is now, so every line is exact.
    let bal = p.bank.bal;
    let cash = p.cash;
    const rows = [];
    for (let i = entries.length - 1; i >= 0; i--) {
      rows[i] = { e: entries[i], bal, cash };
      bal -= entries[i].bal;
      cash -= entries[i].cash;
    }
    const now = Date.now();
    for (const r of rows) q.addLedger.run(p.userId, r.e.kind, r.e.bal, r.e.cash, r.bal, r.cash, String(r.e.note || '').slice(0, 120), Math.floor(world.gameMin), now);
    q.pruneLedger.run(p.userId, p.userId);
    db.exec('COMMIT');
  } catch (err) {
    console.error('bank commit failed', err);
    try { db.exec('ROLLBACK'); } catch { /* nothing to roll back */ }
  }
  p.ledgerSig = null; // the record changed, so send it again
}
const ledgerView = (p) => q.ledgerOf.all(p.userId, 12).map((r) => ({ id: r.id, kind: r.kind, bal: r.bal, cash: r.cash, balAfter: r.bal_after, note: r.note, day: Math.floor(r.game_min / DAY_MIN) + 1 }));
// Sends the bank screen data, but only when it changed (the clock ticks once a second, the data rarely does).
function sendBank(p, force = false) {
  const info = bankInfo(p.bank, p.room === 'bank' && venueOpen('bank'));
  const sig = JSON.stringify(info);
  if (!force && sig === p.bankSig && p.ledgerSig !== null) return;
  p.bankSig = sig;
  if (p.ledgerSig === null || p.ledgerSig === undefined) {
    p.ledgerCache = ledgerView(p);
    p.ledgerSig = 'ok';
  }
  p.socket.emit('bank', { ...info, ledger: p.ledgerCache || [] });
}
// ----- Friends, private messages, phone numbers, sending money -----
function freshPhone() {
  for (let i = 0; i < 50; i++) {
    const n = newPhone();
    if (!q.userByPhone.get(n)) return n;
  }
  return newPhone();
}
const liveUser = (id) => byUser.get(id) || null;
const isFriend = (a, b) => (q.friendRel.get(a, b) || {}).status === 'friend';
const markFriendsDirty = (id) => { const t = liveUser(id); if (t) t.friendsDirty = true; };
// The friends screen. The database part is cached and refreshed when something changes (or every 15 seconds); who is online and who is nearby is live.
function sendFriends(p, force = false) {
  const now = Date.now();
  if (p.friendsDirty || !p.friendRowsCache || now - p.friendsAt > 15000) {
    p.friendRowsCache = q.friendRows.all(p.userId);
    p.unreadCache = new Map(q.dmUnread.all(p.userId).map((r) => [r.id, r.c]));
    p.friendsDirty = false;
    p.friendsAt = now;
  }
  const rows = p.friendRowsCache;
  const related = new Set(rows.map((r) => r.id));
  const here = [];
  for (const o of players.values()) {
    if (o === p || spaceOf(o) !== spaceOf(p) || related.has(o.userId) || p.muted.has(o.userId)) continue;
    here.push(o.name);
  }
  let unread = 0;
  const friends = rows.filter((r) => r.status === 'friend').map((r) => {
    const u = p.unreadCache.get(r.id) || 0;
    unread += u;
    return { name: r.name, online: byUser.has(r.id), unread: u };
  });
  const info = {
    phone: phoneText(p.phone),
    limits: transferLimits(p.bank),
    friends,
    incoming: rows.filter((r) => r.status === 'in').map((r) => r.name),
    outgoing: rows.filter((r) => r.status === 'out').map((r) => r.name),
    here: here.sort().slice(0, 30),
    unread,
    max: MAX_FRIENDS,
  };
  const sig = JSON.stringify(info);
  if (!force && sig === p.friendsSig) return;
  p.friendsSig = sig;
  p.socket.emit('friends', info);
  // Where your friends live, so their houses get name signs on the street.
  const nPlots = ctxOf(p).layout.plots.length;
  const homes = rows.filter((r) => r.status === 'friend' && Number.isInteger(r.plot) && parseCity(r.homeCity) === p.city).map((r) => ({ name: r.name, plot: r.plot % nPlots, online: byUser.has(r.id) }));
  p.socket.emit('friendHomes', homes);
}
const socialGate = (p) => {
  if (p.trip) return 'Wait until you arrive.';
  if (!allow(p.socialTimes, 12, 10000)) return 'Slow down a little.';
  return '';
};
// Find a player by the username or phone number someone typed. Returns the database row or null.
function findPlayer(req) {
  if (!req || typeof req !== 'object') return null;
  if (typeof req.phone === 'string') {
    const n = req.phone.replace(/[\s-]/g, '');
    return PHONE_RE.test(n) ? q.userByPhone.get(n) || null : null;
  }
  if (typeof req.name === 'string' && NAME_RE.test(req.name)) return q.userByName.get(req.name) || null;
  return null;
}
// Store one private message and deliver it to whoever is online.
function deliverDm(from, toId, toName, body, kind = 'text') {
  const at = Date.now();
  q.insertDm.run(from.userId, toId, body, kind, at);
  q.dmPrune.run(from.userId, toId, toId, from.userId, from.userId, toId, toId, from.userId, DM_KEEP);
  from.socket.emit('dm', { with: toName, mine: true, text: body, kind, at });
  const t = liveUser(toId);
  if (t) {
    t.friendsDirty = true;
    t.socket.emit('dm', { with: from.name, mine: false, text: body, kind, at });
  }
  from.friendsDirty = true;
}

// ----- Home and furniture -----
// Sends your furniture and paint to you, but only when it changed. Where you are decides which buttons work.
function sendHome(p, force = false) {
  const where = p.room === HOME ? 'home' : p.room === 'homestore' && venueOpen('homestore') ? 'store' : null;
  const info = homeInfo(p.home, where);
  const sig = JSON.stringify([info.items, info.wall, info.floor, info.lights, where, info.effects]);
  if (!force && sig === p.homeSig) return;
  p.homeSig = sig;
  p.socket.emit('home', info);
  for (const v of visitorsOf(p)) v.socket.emit('visitHome', homeInfo(p.home, null)); // the host redecorated
}
// Home requests start here: you must be in the right place, it must be open, and requests are rate limited.
function homeGate(p, room) {
  if (p.trip) return 'Wait until you arrive.';
  if (p.room !== room) return room === HOME ? 'Do that at your Home.' : 'Furniture is bought and sold at the Home Store.';
  if (!venueOpen(room)) return closedText(room);
  if (!allow(p.homeTimes, 25, 5000)) return 'Slow down a little.';
  return '';
}
// Apply a furniture result: move the cash, save right away, tell the player.
function homeApply(p, res) {
  if (!res.ok) {
    notice(p, res.why);
    return false;
  }
  p.cash += res.cash;
  if (res.cash) save(p); // money changed, so save at once (placing and moving are saved with the regular save)
  if (res.msg) notice(p, res.msg);
  sendHome(p, true);
  return true;
}

// Every bank request starts here: must be at the Bank, it must be open, and requests are rate limited.
function bankGate(p) {
  if (p.trip) return 'Wait until you arrive.';
  if (p.room !== 'bank') return 'Go to the Bank first.';
  if (!venueOpen('bank')) return closedText('bank');
  if (!allow(p.bankTimes, 6, 5000)) return 'Slow down a little.';
  return '';
}
// Apply the result of a bank rule: move the wallet cash, write the record, tell the player.
function bankApply(p, res) {
  if (!res.ok) {
    notice(p, res.why);
    return false;
  }
  p.cash += res.cash;
  { const dep = res.entries.find((e) => e.kind === 'deposit'); if (dep) progGain(p, 'save', dep.bal); }
  bankCommit(p, res.entries);
  if (res.msg) notice(p, res.msg);
  sendBank(p, true);
  return true;
}
const sendJobs = (p) => p.socket.emit('jobs', jobsInfo(p));
const wellnessOf = (p) => ({ health: Math.round(p.health), stress: Math.round(p.stress), sick: p.sick, burnout: p.burnout });

// City events: one at a time, for everyone. Rules for each one live in world.js.
function startEvent(id) {
  const def = EVENTS[id];
  world.event = { id, ...def, endsAt: Date.now() + def.seconds * 1000 };
  world.lastEventId = id;
  io.emit('event', eventInfo());
  for (const p of players.values()) {
    p.socket.emit('travel', travelOf(p));
    notice(p, `${def.title}! ${def.text}`);
  }
}
function endEvent() {
  if (!world.event) return;
  const title = world.event.title;
  world.event = null;
  world.nextEventAt = Date.now() + (EVENT_EVERY_MS || (15 + Math.random() * 20) * 60 * 1000);
  io.emit('event', null);
  for (const p of players.values()) {
    p.socket.emit('travel', travelOf(p));
    notice(p, `${title} is over.`);
  }
}

const needsOf = (p) => Object.fromEntries(NEEDS.map((n) => [n, Math.round(p[n])]));
const round1 = (v) => Math.round(v * 10) / 10;

// The last chat messages, kept so a report can quote what the server really saw (never what the reporter claims).
const chatLog = [];

// Is anyone else in the same room? (Chatting needs company.)
const hasCompany = (p) => [...players.values()].some((o) => o !== p && spaceOf(o) === spaceOf(p));

// Mood comes from the average of all needs.
function mood(p) {
  const score = Math.round(NEEDS.reduce((sum, n) => sum + p[n], 0) / NEEDS.length);
  return { score, label: score >= 70 ? 'Happy' : score >= 45 ? 'Okay' : 'Down' };
}

// Log a player out of the game server right now (used for a second login, or after a password reset).
function dropLive(userId) {
  const live = byUser.get(userId);
  if (!live) return;
  save(live);
  byUser.delete(userId);
  players.delete(live.id);
  live.socket.emit('kicked');
  live.socket.disconnect(true);
}

// ---------- Saving ----------
function save(p) {
  let room = p.trip ? p.trip.to : p.room; // a traveller is saved at their destination
  if (room === 'friendhome') room = 'street'; // a visitor wakes up outside next time
  q.saveUser.run(p.cash, round1(p.food), round1(p.energy), round1(p.fun), round1(p.social), round1(p.clean), round1(p.toilet), room, JSON.stringify(p.story), p.lastWork, JSON.stringify(p.bills), JSON.stringify(p.skills), p.jobId, p.job2Id, p.lastWork2 || 0, serializePhones(p.handsets), p.city, p.homeCity, round1(p.stress), p.sick ? 1 : 0, p.burnout ? 1 : 0, JSON.stringify(p.vehicles), JSON.stringify(p.net), round1(p.rep), JSON.stringify(p.bank), JSON.stringify(p.home), null, JSON.stringify(p.fines), p.jailUntil || 0, Date.now(), JSON.stringify(p.garage), round1(p.health), JSON.stringify(p.attrs), p.userId);
  q.saveExtra.run(p.laptop, p.job3Id, p.lastWork3 || 0, JSON.stringify(p.jobCity || {}), JSON.stringify(p.staff || {}), p.userId);
}
function saveAll() {
  try {
    db.exec('BEGIN');
    saveWorld();
    for (const p of players.values()) save(p);
    for (const city of CITY_IDS) for (const id of LOTS[city].keys()) saveLot(city, id);
    db.exec('COMMIT');
  } catch (err) {
    console.error('save failed', err);
    try { db.exec('ROLLBACK'); } catch { /* nothing to roll back */ }
  }
}
setInterval(saveAll, SAVE_EVERY_MS);
startBackups(db, DB_FILE);

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  saveAll();
  await finalBackup(db, DB_FILE);
  db.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Put a player into a room straight away (no trip). Used when a venue closes or the landlord locks the door.
// This can push a room slightly over its cap for a moment, which is better than leaving someone stranded.
// Boxes you cannot walk through where you are now: the room's own props plus, at home, the furniture placed there.
const _houseSolidsCache = new WeakMap();
const houseSolids = (cfg, lv = 0) => { let s = _houseSolidsCache.get(cfg); if (!s) { s = {}; _houseSolidsCache.set(cfg, s); } if (!s[lv]) s[lv] = HS.solids(cfg, lv); return s[lv]; };
// Bunker access: the owner and the friends they invited, up to the bunker's capacity (the owner counts).
const bunkerAllowed = (p, rec) => Boolean(rec && rec.house && rec.house.cfg && rec.house.cfg.sd && (rec.owner === p.userId || (rec.house.bunker || []).includes(p.userId)));
const bunkerInside = (p, rec) => { let n = 0; for (const o of players.values()) if (o !== p && o.room === 'biz' && o.city === p.city && o.bizLot === p.bizLot && o.lv === -1) n++; return n; };
const bunkerOpenFor = (p, rec) => bunkerAllowed(p, rec) && bunkerInside(p, rec) < HS.bunkerCapacity(rec.house.cfg);
const _lockCache = new WeakMap();
const bunkerLock = (cfg) => { let b = _lockCache.get(cfg); if (!b) { const q = HS.stairRect(cfg, cfg.sd); b = [q.x0 - 0.2, q.z0 - 0.2, q.x1 + 0.2, q.z1 + 0.2]; _lockCache.set(cfg, b); } return b; };
const bunkerStairsAt = (cfg, p) => HS.stairT(cfg, p.x, p.z, cfg.sd) >= 0;
function bunkerEject(o, rec) {   // put someone back at the top of the stairs, on the ground floor
  const cfg = rec.house.cfg, [dx, dz] = HS.DIRS[cfg.sd.r], c = HS.cellCenter(cfg, cfg.sd.x - dx, cfg.sd.z - dz);
  o.lv = 0; o.x = o.tx = c.x; o.z = o.tz = c.z; o.path = null; o.run = false;
}
const houseCfgOf = (p) => { if (p.room !== 'biz') return null; const rec = LOTS[p.city].get(p.bizLot); return rec && rec.house && rec.house.cfg ? rec.house.cfg : null; };
function extraSolids(p) {
  if (p.room === HOME) return homeSolids(p.home);
  if (p.room === 'friendhome') { const host = byUser.get(p.visiting); return host ? homeSolids(host.home) : []; }
  if (p.room === 'biz') {
    const rec = LOTS[p.city].get(p.bizLot);
    if (rec && rec.house && rec.house.cfg) {
      const cfg = rec.house.cfg;
      // The bunker stairs are locked for anyone who was not invited, and when the bunker is full.
      if (cfg.sd && (p.lv || 0) === 0 && !bunkerOpenFor(p, rec)) return houseSolids(cfg, 0).concat([bunkerLock(cfg)]);
      return houseSolids(cfg, p.lv || 0);
    }
  }
  return null;
}
const HOSPITAL_BEDS = [{ x: -8, z: -5.9 }, { x: -1, z: -5.9 }]; // the middle bed holds the ambient patient
// Walk to a seat and sit (the chair is solid, so the walk goes AROUND the other furniture). f = the way the seat faces.
// fx = one of the top-class fixtures (bed, tub, toilet): the long animation plays there instead of a plain sit.
const FX_REACH = { bed: 2.1, tub: 2.7, toilet: 1.7 }, FX_MS = { bed: 5000, tub: 4500, toilet: 3500 };
function goSit(p, x, z, f, fx = null) {
  p.sitTo = { x, z, f: Number.isFinite(f) ? Math.round((((f % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 100) / 100 : null, fx, reach: fx ? FX_REACH[fx] : 1.5, until: Date.now() + 12000 };
  p.tx = x; p.tz = z; p.run = false; p.path = null;
  const b = boundsOf(p.room, p.city); p.tx = clamp(p.tx, -b.bx, b.bx); p.tz = clamp(p.tz, -b.bz, b.bz);
  if (Math.hypot(p.tx - p.x, p.tz - p.z) > 1.2) {
    const street = p.room === 'street';
    const blocked = street ? (px, pz) => ctxOf(p).walls.blocked(px, pz) : roomBlockedFn(p.room, extraSolids(p));
    const path = findPath(blocked, { x: p.x, z: p.z }, { x: p.tx, z: p.tz }, pathBox(p, b, street, p.tx, p.tz));
    if (path && path.length) { p.path = path; p.pathKey = `${p.tx},${p.tz}`; }
  }
}
// The top-class pieces (king bed, hot tub, gold toilet) get a short animation when you sleep, shower or go.
function startFixture(p, kind) {
  const it = p.room === HOME ? placedOf(p.home, LUXURY[kind]) : null;
  if (!it || p.shift || p.trip || p.lying || p.fxEnd || p.wfh) return;
  const c = centerOf(it);
  p.sit = false; p.anim = null; p.auto = null;
  // lying on the bed: head to the headboard side (the bed's head is its west end when it is not turned)
  goSit(p, c.x, c.z, faceAngle(it.rot) + (kind === 'bed' ? Math.PI / 2 : 0), kind);
}
// Arrived at a fixture: lie down on the bed, or sit in the tub or on the toilet, for a few seconds.
function fixtureOn(p, st, from, now) {
  const ms = FX_MS[st.fx];
  p.fxEnd = { at: now + ms, out: { x: from.x, z: from.z } };
  p.frozenUntil = now + ms + 300;
  if (st.fx === 'bed') p.anim = { k: 10, until: now + ms };
  else p.sit = true;
}
// A work shift at home starts once you are sitting at the desk, not before.
function beginShift(p, slot, job) {
  const now = Date.now();
  const ms = Math.round(shiftMs(job, perkOf(job, p.skills).level) * SHIFT_SCALE);
  p.shift = { slot, jobId: job.id, room: job.room, start: now, end: now + ms, plan: planFor(job.id), i: 0, at: 0 };
  p.tx = p.x; p.tz = p.z; // stand still (a job with a work routine walks to its first stop on the next tick)
  if (ms <= 0) return finishShift(p);
  notice(p, `Shift started: ${job.title}. About ${Math.ceil(ms / 1000)} seconds. You cannot leave until it is done.`);
}
function getUp(p) {
  if (!p.lying) return;
  p.lying = false; p.bedAt = null; p.anim = null;
  p.z = p.tz = -4; // beside the bed
}
function moveNow(p, roomId, x = roomId === 'street' ? spawnOf(p.city).x : 0, z = roomId === 'street' ? spawnOf(p.city).z : 0, city = p.city) {
  const old = spaceOf(p);
  if (old) p.socket.leave(old);
  p.room = roomId;
  const prevCity = p.city;
  p.city = isCity(city) ? city : DEFAULT_CITY;
  if (roomId === HOME) p.city = p.homeCity; // your home is in the city you live in
  if (p.city !== prevCity) { p.friendsSig = ''; sendFriends(p, true); } // friends' houses differ in each city
  if (roomId === 'street' || roomId === HOME) p.fromDistrict = null;
  p.trip = null;
  p.fxEnd = null; p.wfh = null; p.sitTo = null; p.frozenUntil = 0;
  p.lv = 0;   // you always arrive on the ground floor
  if (p.lying) { p.lying = false; p.bedAt = null; p.anim = null; }
  p.x = p.tx = x;
  p.z = p.tz = z;
  p.warnedClose = false;
  p.socket.join(spaceOf(p));
  p.socket.emit('room', roomInfo(roomId, p));
  if (roomId === 'street') sendLots(p);
  questEvent(p, 'visit', { room: roomId });
  if (roomId !== 'street' && roomId !== HOME) progGain(p, 'place', 1, roomId);
}

// ----- Rides: bus, taxi or your own vehicle along the city roads (only from the street) -----
const TRAIN_FARE = 400;
const PATROL_MS = Number(process.env.PATROL_MS) || PATROL_EVERY_MS;
const RIDE_SPEED = { bus: 13, taxi: 19, car: 21, bike: 7 }; // metres per second
const RIDE_WAIT = { bus: 6, taxi: 3, car: 0, bike: 0 }; // seconds waiting for it to come
function startRide(p, method, mode, toId) {
  const door = doorFor(p, toId);
  if (!door) return false;
  const realCity = Boolean(ctxOf(p).real);
  // The real cities have no street grid to follow yet: the ride goes straight there (and is quicker, because the real city is big)
  const route = realCity ? (REAL.roadRoute(p.city, { x: p.x, z: p.z }, door) || { points: [{ x: p.x, z: p.z }, { x: door.x, z: door.z }], total: Math.max(1, Math.hypot(door.x - p.x, door.z - p.z)), start: { x: p.x, z: p.z }, end: { x: door.x, z: door.z } }) : routeBetween(ctxOf(p).layout, { x: p.x, z: p.z }, door);
  const slow = method === 'bike' ? 1 : (world.event && world.event.travelTime) || 1;
  const rush = method === 'bus' || method === 'taxi' ? (world.event && world.event.travelTime ? 1.5 : 1) : 1;
  const rideSec = Math.max(4, route.total / (RIDE_SPEED[method] * (realCity ? 5 : 1)) * slow);
  const now = Date.now();
  const waitEnd = now + RIDE_WAIT[method] * rush * 1000;
  p.tx = p.x; p.tz = p.z;
  p.trip = { to: 'street', label: ROOMS[toId].name, start: now, end: waitEnd + rideSec * 1000, ride: { k: method, drv: method === 'car' && Boolean(p.staff.driver), route, door: { x: door.x, z: door.z }, waitEnd, rideEnd: waitEnd + rideSec * 1000, v0: route.total / rideSec, s: 0, delay: 0, blockedFor: 0, free: 0 } };
  return true;
}
// The vehicle keeps to its route but slows and stops for a car in its way (it used to drive straight through traffic).
const RIDE_LANE = { bus: 2.4, taxi: 2.2, car: 2.2, bike: 1.8 }; // metres to the side of the road centre
const RIDE_HALF_LEN = { bus: 5, taxi: 2.1, car: 2.1, bike: 1 };
function stepRide(p, now, dt) {
  const r = p.trip.ride;
  if (now < r.waitEnd) return;
  let f = 1;
  {
    const tr = ctxOf(p).traffic;
    const gap = tr.carAhead(p.x, p.z, p.ry || 0, 9, RIDE_HALF_LEN[r.k] || 2.1);
    if (gap !== null) f = Math.max(0, Math.min(1, (gap - 1.5) / 6));
    r.blockedFor = f < 0.05 ? r.blockedFor + dt : 0;
    // Stuck for a long time (two vehicles waiting for each other)? That one car drives off the map instead, so nobody deadlocks.
    if (r.blockedFor > 8 && tr.carAhead.last) { tr.carAhead.last.on = false; tr.carAhead.last.v = 0; r.blockedFor = 0; }
  }
  r.s += r.v0 * f * dt;
  r.delay += (1 - f) * dt;
  p.trip.end = p.trip.start + (r.waitEnd - p.trip.start) + ((r.route.total / r.v0) + r.delay) * 1000;
  if (r.s >= r.route.total) return finishRide(p, 'Arrived at ' + p.trip.label + '.');
  const s = r.s;
  const pt = pointOnRoute(r.route.points, s);
  // Keep to the lane the traffic uses on this road (same side as the cars going your way), clear of the railway pillars that stand in the middle of the road; ease in and out at both ends.
  const off = (RIDE_LANE[r.k] || 2) * Math.min(1, s / 8, (r.route.total - s) / 8);
  p.x = p.tx = pt.x + Math.cos(pt.ry) * off; p.z = p.tz = pt.z + Math.sin(pt.ry) * off; p.ry = pt.ry; p.riding = r.k;
}
function finishRide(p, text) {
  const r = p.trip.ride;
  p.trip = null; p.riding = null;
  p.x = p.tx = r.door.x; p.z = p.tz = r.door.z;
  notice(p, text);
}

const RECOVER_MS = Number(process.env.RECOVER_MS) || 3200;
function arrive(p) {
  const to = p.trip.to;
  const label = p.trip.label || ROOMS[to].name;
  const at = p.trip.at;
  const tripCity = p.trip.city, drv = p.trip.drive, byAmbulance = Boolean(p.trip.ambulance);
  moveNow(p, to, at ? at.x : undefined, at ? at.z : undefined, tripCity || p.city);
  // After a car hit you wake up in the first hospital bed for a few seconds, then stand up.
  if (byAmbulance && to === 'hospital') {
    p.x = p.tx = -8; p.z = p.tz = -5.9;
    p.anim = { k: 9, until: Date.now() + RECOVER_MS };
    p.frozenUntil = Date.now() + RECOVER_MS;
  }
  if (drv) beginDrive(p, drv.kind, drv.ry); // you drove in along the highway: you are still at the wheel
  // Things can change while someone is travelling.
  if (to === HOME && consequences(p.bills).locked) {
    moveNow(p, START_ROOM);
    return notice(p, 'Your landlord locked you out while you travelled. Pay your rent in Bills.');
  }
  if (!venueOpen(to)) {
    moveNow(p, START_ROOM);
    return notice(p, `${ROOMS[to].name} closed while you travelled. You are at the Plaza.`);
  }
  notice(p, `Arrived at ${label}.`);
}

// ----- Visiting a friend's house -----
const KNOCK_WAIT_MS = 30000;
const MAX_VISITORS = 6;
const visitorsOf = (host) => [...players.values()].filter((v) => v.room === 'friendhome' && v.visiting === host.userId);
function enterFriendHome(v, host) {
  const old = spaceOf(v);
  if (old) v.socket.leave(old);
  v.room = 'friendhome';
  v.visiting = host.userId;
  v.trip = null;
  v.x = v.tx = 0; v.z = v.tz = 8;
  v.socket.join(spaceOf(v));
  v.socket.emit('room', roomInfo('friendhome', v));
  v.socket.emit('visitHome', homeInfo(host.home, null));
  notice(v, `${host.name} let you in.`);
}
// Send a visitor back out onto the street in front of the host's door.
function showOut(v, text) {
  const host = byUser.get(v.visiting);
  const hp = host ? plotOf(host) : CITY_LAYOUT.plots[0];
  moveNow(v, 'street', hp.door.x, hp.door.z, host ? host.homeCity : DEFAULT_CITY);
  v.visiting = null;
  if (text) notice(v, text);
}

// ----- Police: fines, theft, jail -----
const jailLeft = (p) => Math.max(0, Math.ceil(((p.jailUntil || 0) - Date.now()) / 1000));
function sendFines(p, force = false) {
  const gm = world.gameMin;
  const view = {
    list: p.fines.map((f) => fineView(f, gm)),
    total: totalDue(p.fines, gm),
    overdue: overdueTotal(p.fines, gm),
    wanted: wantedByPolice(p.fines, gm),
    atStation: p.room === 'police',
  };
  const sig = JSON.stringify(view);
  if (!force && sig === p.finesSig) return;
  p.finesSig = sig;
  p.socket.emit('fines', view);
}
// ----- Crime record, evidence and wanted level (rules in crime.js) -----
const crimeSave = (p) => q.setCrime.run(JSON.stringify(p.crime), p.userId);
function sendWanted(p, force = false) {
  const v = CR.view(p.crime, Date.now());
  const sig = JSON.stringify([v.level, v.evidence.length, v.record.length, v.total]);
  if (!force && sig === p.wantedSig) return;
  const was = p.wantedSig ? JSON.parse(p.wantedSig)[0] : v.level;
  p.wantedSig = sig;
  p.socket.emit('wanted', v);
  if (!force && v.level < was) notice(p, v.level ? `The heat is dropping. Wanted level ${v.level}.` : 'The heat is off. You are no longer wanted.');
}
// police: an officer saw it. The area's security score decides whether CCTV or a guard caught it too.
function crimeDo(p, id, police = false, victim = false) {
  const h = p.city && p.room === 'street' ? hoodAt(p.city, p.x, p.z) : null;
  const r = CR.commit(p.crime, id, Date.now(), { police, victim, zone: h ? h.score : 0, night: ROB.night(gameHourNow()) });
  if (!r) return;
  crimeSave(p);
  sendWanted(p, true);
  if (r.after > r.before) notice(p, `Wanted level ${r.after} (${CR.CRIMES[id].label}${r.src.length ? ': ' + r.src.map((k) => CR.SRC[k].text).join(', ') : ''}).`);
}
setInterval(() => { for (const p of players.values()) if (p.crime) sendWanted(p); }, 3000);   // evidence fades: the wanted level falls on its own
function lockUp(p, secs, text) {
  if (CR.clearEvidence(p.crime)) { crimeSave(p); sendWanted(p, true); }
  p.jailUntil = Date.now() + secs * 1000;
  moveNow(p, 'police', 0, 0);
  notice(p, text);
  sendFines(p, true);
  save(p);
}

// ----- Police investigation, pursuit and arrest (rules in investigate.js) -----
// Wanted level 2+: the police look for you. On foot an officer closes in and you choose; driving, the existing chase starts.
function arrest(p, mult, text, pay = 0) {
  const now = Date.now(), level = CR.levelOf(p.crime, now);
  const charges = INV.chargesOf(p.crime, now).filter((k) => OFFENCES[k]);
  let total = 0; const jails = [];
  for (const k of charges) { const f = newFine(p.fines, k, world.gameMin); if (f) total += f.base; jails.push(OFFENCES[k].jailSec); addRep(p, OFFENCES[k].rep, 'the police arrested you'); }
  if (pay) { p.cash = Math.max(0, p.cash - pay); q.addLedger.run(p.userId, 'bribe', 0, -pay, p.bank.bal, p.cash, 'Bribe', Math.floor(world.gameMin), now); p.ledgerSig = null; }
  p.drive = null; p.riding = null;
  const secs = INV.sentence(jails, level, mult);
  lockUp(p, secs, `${text} You are held for ${secs} s${total ? ` and charged ₦${total.toLocaleString('en-NG')} in fines` : ''}.`);
}
// Your hired driver is loyal: when the police find you in the car they try to get away. It can go either way (rules in investigate.js).
function driverChase(p, level, zone) {
  const now = Date.now(); p.pursuitLast = now;
  const vid = activeVehicle(p, 'car'), up = vid ? upOf(p.garage, vid) : {};
  const out = INV.driverChase({ level, zone, engine: (up && up.engine) || 0, trans: (up && up.trans) || 0, tires: (up && up.tires) || 0, brakes: (up && up.brakes) || 0 }, robRand);
  if (out === 'escape') { CR.coolDown(p.crime, INV.CFG.runCool); crimeSave(p); sendWanted(p, true); return notice(p, 'The police gave chase, but your driver lost them in the back streets. The heat is lower now.'); }
  const r = p.trip.ride; p.trip = null; p.riding = null; p.x = p.tx = r.door.x; p.z = p.tz = r.door.z;
  if (out === 'bolt') { delete p.staff.driver; return arrest(p, 1.25, 'Your driver panicked and ran. The police pulled you over. '); }
  arrest(p, 1.25, 'Your driver could not shake the police. You are both pulled over. ');
}
function pursuitStart(p) {
  if (p.pursuit) return;
  const now = Date.now(), level = CR.levelOf(p.crime, now);
  const id = Math.random().toString(36).slice(2, 8);
  p.pursuit = { id, level, until: now + INV.CFG.answerMs };
  p.pursuitLast = now;
  p.socket.emit('pursuit', { id, level, ms: INV.CFG.answerMs, bribe: INV.canBribe(level) ? INV.bribeCost(level) : null, charges: INV.chargesOf(p.crime, now).map((k) => CR.CRIMES[k].label) });
  p.pursuit.timer = setTimeout(() => pursuitAnswer(p, 'surrender', p.pursuit && p.pursuit.id), INV.CFG.answerMs + 500);
}
function pursuitAnswer(p, choice, id) {
  const r = p.pursuit; if (!r || r.id !== id || !p.socket.connected) return;
  clearTimeout(r.timer); p.pursuit = null; p.pursuitLast = Date.now();
  if (p.room !== 'street') { p.socket.emit('pursuitResult', { free: true, text: 'You slipped inside and the officer lost you.' }); return; }
  const lvl = CR.levelOf(p.crime, Date.now());
  const res = INV.resolve(choice, { level: lvl, stamina: p.attrs.stamina, cash: p.cash }, robRand);
  p.socket.emit('pursuitResult', { free: res.free, text: res.text });
  if (res.free) {
    if (res.clear) CR.clearEvidence(p.crime); else if (res.cool) CR.coolDown(p.crime, res.cool);
    if (res.pay) { p.cash = Math.max(0, p.cash - res.pay); q.addLedger.run(p.userId, 'bribe', 0, -res.pay, p.bank.bal, p.cash, 'Bribe', Math.floor(world.gameMin), Date.now()); p.ledgerSig = null; }
    crimeSave(p); sendWanted(p, true); notice(p, res.text);
  } else arrest(p, res.mult, res.text, res.pay || 0);
}
setInterval(() => {
  const now = Date.now();
  for (const p of players.values()) {
    if (!p.socket || !p.socket.connected || !p.crime) continue;
    const level = CR.levelOf(p.crime, now);
    if (p.trip && p.trip.ride && p.trip.ride.drv && now >= p.trip.ride.waitEnd && level >= INV.CFG.minLevel && now - (p.pursuitLast || 0) > INV.CFG.graceMs) {
      const hood0 = hoodAt(p.city, p.x, p.z);
      if (Math.random() < INV.findChance(level, hood0 ? hood0.score : 0, gameHourNow())) driverChase(p, level, hood0 ? hood0.score : 0);
      continue;
    }
    if (!INV.eligible({ room: p.room, jailed: now < (p.jailUntil || 0), trip: p.trip, pursuit: p.pursuit, pursuitLast: p.pursuitLast }, now, level)) continue;
    const hood = hoodAt(p.city, p.x, p.z);
    if (Math.random() >= INV.findChance(level, hood ? hood.score : 0, gameHourNow(), now - (p.lastMove || 0) > 20000)) continue;
    if (p.drive) { if (!p.wanted) { p.pursuitLast = now; startChase(p, 'evading', 'Police spotted your car. Lose them, or pull over!'); } }
    else if (!p.shift) pursuitStart(p);
  }
}, Number(process.env.POLICE_TICK_MS) || INV.CFG.tickMs).unref();
const stealRand = () => (process.env.STEAL_CATCH === '1' ? 0 : process.env.STEAL_CATCH === '0' ? 0.99 : Math.random());

// ----- Driving and the police chase -----
const drivingBusy = (p) => Boolean(p.drive);
function startChase(p, offence, text) {
  const now = Date.now();
  if (!p.wanted) {
    p.wanted = newChase(now, [offence]);
    crimeDo(p, offence, offence === 'speeding' || offence === 'evading');
    notice(p, text || 'The police are after you! Lose them, or pull over and take the fine.');
  } else if (!p.wanted.offences.has(offence)) {
    p.wanted.offences.add(offence);
    crimeDo(p, offence, offence === 'speeding' || offence === 'evading');
    notice(p, text || 'More trouble with the police!');
  }
}
// Turn what you did into fines and a spell in the cells.
function settleOffences(p, why) {
  const w = p.wanted;
  const kinds = w ? [...w.offences] : [];
  if (w && now_() - w.since > 8000 && !w.offences.has('evading') && w.cops.length) { kinds.push('evading'); crimeDo(p, 'evading', true); }
  let jail = 0, total = 0, rep = 0;
  for (const k of kinds) {
    const f = newFine(p.fines, k, world.gameMin);
    if (f) total += f.base;
    jail = Math.max(jail, OFFENCES[k].jailSec);
    rep += OFFENCES[k].rep;
  }
  if (rep) addRep(p, rep, 'the police caught you');
  p.wanted = null;
  p.drive = null;
  p.riding = null;
  return { jail, total };
}
const now_ = () => Date.now();
function arrestPlayer(p) {
  const { jail, total } = settleOffences(p);
  lockUp(p, jail || 60, `Arrested! Fines: ₦${total.toLocaleString('en-NG')}. You are held at the Police Station.`);
}
// ----- Land and businesses -----
// LOTS[city] is a Map of lot id -> { owner, ownerName, biz } for lots somebody owns. Empty lots are not in it.
// A restart wipes live races, so give back every stake still held in escrow.
for (const r of q.escrowAll.all()) { q.addCash.run(r.amount, r.user_id); }
db.exec('DELETE FROM race_escrow');
const LOTS = {};
const parseMgmt = (t) => { try { const m = JSON.parse(t || '{}'); return { rep: Number.isFinite(m.rep) ? Math.max(0, Math.min(100, m.rep)) : 50, promoUntil: Number(m.promoUntil) || 0, cd: m.cd && typeof m.cd === 'object' ? m.cd : {} }; } catch { return { rep: 50, promoUntil: 0, cd: {} }; } };
for (const id of CITY_IDS) LOTS[id] = new Map();
for (const r of q.lotsAll.all()) {
  if (!LOTS[r.city]) continue;
  const rr = parseRent(r.lease);
  LOTS[r.city].set(r.lot, { owner: r.owner, ownerName: r.ownerName, ask: r.ask || 0, rentAsk: rr.ask, lease: rr.lease, house: HS.parse(r.house), biz: r.kind && isKind(r.kind) ? { kind: r.kind, name: r.name || KINDS[r.kind].label, level: r.level, stock: r.stock, till: r.till, frac: r.frac, built: r.built, staff: r.staff || 0, owed: r.owed || 0, ...parseMgmt(r.mgmt) } : null });
}
let lotsDirty = false;
const saveLot = (city, id) => {
  const rec = LOTS[city].get(id);
  if (!rec) q.lotDel.run(city, id);
  else { const b = rec.biz; q.lotSet.run(city, id, rec.owner, b ? b.kind : null, b ? b.name : null, b ? b.level : 1, b ? b.stock : 0, b ? Math.round(b.till) : 0, b ? b.frac : 0, b ? b.built : 0, b ? b.staff || 0 : 0, b ? b.owed || 0 : 0, rec.ask || 0, b ? JSON.stringify({ rep: Math.round((b.rep ?? 50) * 10) / 10, promoUntil: b.promoUntil || 0, cd: b.cd || {} }) : '', rentText(rec.rentAsk, rec.lease), HS.stringify(rec.house)); }
};
// What a lot costs today: its starting price times how scarce land is in that city and how long land has been gaining value.
// extra = -1 asks "what would it be after one more lot is back on the market".
const cityLotCount = (city) => CITY_CTX[city].layout.lots.length;
const landNow = (city, l, extra = 0) => lotPrice(l.price, landMult(Math.max(0, LOTS[city].size + extra), cityLotCount(city)));
const ownsHouse = (userId) => { for (const c of CITY_IDS) for (const rec of LOTS[c].values()) if (rec.owner === userId && rec.house && rec.house.cfg) return true; return false; };
const houseCost = (rec) => (rec.house && rec.house.cfg ? HS.houseValue(rec.house.cfg) : 0);
const sellToGame = (city, l, rec) => Math.round(landNow(city, l, -1) * SELL_TO_GAME) + (rec.biz ? Math.round(buildingValue(rec.biz) * BUILDING_BACK) : 0) + Math.round(houseCost(rec) * BUILDING_BACK);
// Who runs a business: the owner, or the tenant while it is rented out.
const opId = (rec) => (rec.lease ? rec.lease.tenant : rec.owner);
const tenancies = (userId) => { const out = []; for (const c of CITY_IDS) for (const [id, rec] of LOTS[c]) if (rec.lease && rec.lease.tenant === userId) out.push({ city: c, id, rec }); return out; };
const lotWorth = (city, l, rec) => landNow(city, l, 0) + (rec.biz ? buildingValue(rec.biz) : 0) + houseCost(rec);
// Money for somebody who may be offline.
const payUser = (userId, amount, text) => {
  const o = [...players.values()].find((x) => x.userId === userId);
  if (o) { o.cash += amount; if (text) notice(o, text); } else q.creditCash.run(amount, userId);
};
// ----- Furniture for built houses: bought at the Home Store into your stock, placed in the House Builder (which only charges for the structure).
const STOCK_MAX = 60;
function parseStock(t) {
  let o = {}; try { o = JSON.parse(t || '{}'); } catch { /* empty */ }
  const out = {};
  if (o && typeof o === 'object') for (const k of HS.FURN_IDS) { const n = Math.floor(Number(o[k])); if (n > 0) out[k] = Math.min(STOCK_MAX, n); }
  return out;
}
// How many of each kind are placed across a player's built houses (skip = 'city:id' of the one being edited).
function houseUsed(userId, skip = '') {
  const used = {};
  for (const c of CITY_IDS) for (const [id, rec] of LOTS[c]) {
    if (rec.owner !== userId || !rec.house || !rec.house.cfg || skip === `${c}:${id}`) continue;
    for (const [k, n] of Object.entries(HS.furnCount(rec.house.cfg))) used[k] = (used[k] || 0) + n;
  }
  return used;
}
function stockMissing(p, cfg, skip) {
  const need = HS.furnCount(cfg), used = houseUsed(p.userId, skip), out = [];
  for (const [k, n] of Object.entries(need)) { const free = Math.max(0, (p.houseStock[k] || 0) - (used[k] || 0)); if (n > free) out.push({ k, n: n - free }); }
  return out;
}
const missingText = (m) => `Buy at the Home Store first: ${m.map((x) => `${x.n}× ${HS.FURN[x.k].label}`).join(', ')}.`;
function sendStock(p) {
  p.socket.emit('houseStock', { stock: p.houseStock, used: houseUsed(p.userId), list: HS.FURN_IDS.map((k) => ({ k, label: HS.FURN[k].label, price: HS.FURN[k].price, icon: HS.FURN[k].icon })), back: SELL_BACK });
}
// One time: furniture that was charged inside the builder is refunded in cash and taken out of the houses; owners buy it again at the Home Store.
if (!q.getWorld.get('house_furn_refund_v1')) {
  const owed = new Map();
  for (const c of CITY_IDS) for (const [id, rec] of LOTS[c]) {
    if (!rec.house) continue;
    let touched = false;
    if (rec.house.cfg) { const v = HS.costOf(rec.house.cfg).furnitureValue; if (v > 0) { owed.set(rec.owner, (owed.get(rec.owner) || 0) + v); touched = true; } HS.clearFurn(rec.house.cfg); }
    if (rec.house.draft) { HS.clearFurn(rec.house.draft); touched = true; }
    if (touched) saveLot(c, id);
  }
  for (const [uid, v] of owed) if (uid) q.creditCash.run(Math.round(v), uid);
  q.setWorld.run('house_furn_refund_v1', '1');
  if (owed.size) console.log(`house furniture refunded to ${owed.size} owner(s): ${[...owed].map(([u, v]) => u + '=' + v).join(', ')}`);
}
const lotViews = (city) => CITY_CTX[city].layout.lots.map((l) => {
  const rec = LOTS[city].get(l.id);
  return { id: l.id, owner: rec ? rec.ownerName : null, kind: rec && rec.biz ? rec.biz.kind : null, name: rec && rec.biz ? rec.biz.name : null, level: rec && rec.biz ? rec.biz.level : 0, soldOut: Boolean(rec && rec.biz && rec.biz.stock <= 0), ask: rec && rec.ask ? rec.ask : 0, rent: rec && rec.rentAsk && !rec.lease ? rec.rentAsk : 0, leased: Boolean(rec && rec.lease), house: rec && rec.house && rec.house.cfg ? rec.house.cfg : null, price: rec ? 0 : landNow(city, l) };
});
const sendLots = (p) => p.socket.emit('lots', { city: p.city, list: lotViews(p.city) });
const broadcastLots = (city) => { const key = spaceKey('street', 0, city); if (io.sockets.adapter.rooms.has(key)) io.to(key).emit('lots', { city, list: lotViews(city) }); };
const lotNear = (p, id, outdoorsOnly = false) => {
  if (!Number.isInteger(id) || p.trip || p.drive || jailLeft(p)) { if (Number.isInteger(id)) notice(p, 'Not right now.'); return null; }
  const l = ctxOf(p).layout.lots[id];
  if (!l) return null;
  if (p.room === 'biz') return !outdoorsOnly && p.bizLot === id ? l : null; // inside the business: the counter is right here
  if (p.room !== 'street') { notice(p, 'Go out onto the street first.'); return null; }
  if (Math.hypot(p.x - l.door.x, p.z - l.door.z) > 5) { notice(p, 'Walk up to the lot first.'); return null; }
  return l;
};
function bizInfo(p, id) {
  const l = ctxOf(p).layout.lots[id];
  if (!l) return null;
  const rec = LOTS[p.city].get(id);
  const own = Boolean(rec && rec.owner === p.userId);
  const mine = Boolean(rec && opId(rec) === p.userId);
  const info = { id, city: p.city, price: landNow(p.city, l), sell: rec && own && !rec.lease ? sellToGame(p.city, l, rec) : 0, ask: rec && own ? rec.ask || 0 : 0, value: rec && own ? lotWorth(p.city, l, rec) : 0, owner: rec ? rec.ownerName : null, mine, tenant: Boolean(mine && !own), leasedOut: Boolean(own && rec.lease), tenantName: rec && rec.lease ? rec.lease.tenantName : null, rentAsk: rec && own && !rec.lease ? rec.rentAsk || 0 : 0, rent: rec && rec.lease && (own || mine) ? { perDay: rec.lease.rent, left: Math.max(0, Math.round((rec.lease.until - Date.now()) / 1000)), dayMs: RENT_DAY } : null, rentMin: RENT_MIN, rentMax: RENT_MAX, owned: LOTS_OWNED(p), max: MAX_LOTS, kinds: [] };
  if (mine && !rec.biz) info.kinds = KIND_IDS.map((k) => ({ id: k, label: KINDS[k].label, build: KINDS[k].build, item: KINDS[k].item, price: KINDS[k].price }));
  if (rec && rec.biz) {
    const b = rec.biz;
    info.biz = { kind: b.kind, label: KINDS[b.kind].label, name: b.name, level: b.level, item: KINDS[b.kind].item, price: priceOf(b.kind, b.level), open: bizOpenNow(b.kind, minuteOfDay()), hours: KINDS[b.kind].hours, soldOut: b.stock <= 0, staff: b.staff || 0 };
    if (mine) Object.assign(info.biz, { stock: b.stock, cap: STOCK_CAP(b.level), till: Math.round(b.till), cost: KINDS[b.kind].cost, upgrade: own && b.level < BIZ_MAX_LEVEL ? UPGRADE_COST[b.level + 1] : null, maxLevel: BIZ_MAX_LEVEL, staffMax: STAFF_MAX(b.level), wage: STAFF_WAGE, hireFee: HIRE_FEE, boost: Math.round(STAFF_BOOST * 100), owed: Math.round(b.owed || 0), auto: isAuto(b), rep: Math.round(b.rep ?? 50), promoLeft: Math.max(0, Math.ceil(((b.promoUntil || 0) - Date.now()) / 1000)), duties: DUTY_IDS.map((d) => ({ id: d, label: DUTIES[d].label, text: DUTIES[d].text, wait: dutyLeft(b, d, Date.now()) })) });
  }
  return info;
}
const LOTS_OWNED = (p) => { let n = 0; for (const rec of LOTS[p.city].values()) if (rec.owner === p.userId) n++; for (const c of CITY_IDS) if (c !== p.city) for (const rec of LOTS[c].values()) if (rec.owner === p.userId) n++; return n; };
// Staff figures are drawn from the room info, so people standing inside get a fresh copy when the team changes.
const refreshInside = (p, id) => { for (const o of players.values()) if (o.room === 'biz' && o.city === p.city && o.bizLot === id) o.socket.emit('room', roomInfo('biz', o)); };
const sendBiz = (p, id) => { const i = bizInfo(p, id); if (i) p.socket.emit('biz', i); };
// A lease ends (ran out, or the tenant left). The tenant gets the deposit and whatever is in the till; the owner takes the business back.
function endLease(city, id, rec, why) {
  const L = rec.lease;
  if (!L) return;
  const till = rec.biz ? Math.round(rec.biz.till) : 0;
  const back = L.deposit + till;
  const name = rec.biz ? rec.biz.name : 'the property';
  if (rec.biz) rec.biz.till = 0;
  rec.lease = null; rec.rentAsk = 0;
  payUser(L.tenant, back, `Your lease on ${name} ${why}. You got your ₦${L.deposit.toLocaleString('en-US')} deposit${till ? ` and ₦${till.toLocaleString('en-US')} from the till` : ''} back.`);
  payUser(rec.owner, 0, `${L.tenantName}'s lease on ${name} ${why}. It is yours to run again (the rental listing is off).`);
  saveLot(city, id);
  broadcastLots(city);
  for (const o of players.values()) if (o.city === city && o.room === 'biz' && o.bizLot === id) { o.socket.emit('room', roomInfo('biz', o)); sendBiz(o, id); }
}
// Townspeople buy while a business is open and has stock. Runs every few seconds, whether or not anyone is online.
let lastBizTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = (now - lastBizTick) / 1000;
  lastBizTick = now;
  const mod = minuteOfDay();
  for (const city of CITY_IDS) {
    let changed = false;
    for (const [id, rec] of LOTS[city]) {
      if (rec.lease && rec.lease.until <= now) { endLease(city, id, rec, 'ran out'); changed = true; }
      if (!rec.biz) continue;
      const open = bizOpenNow(rec.biz.kind, mod);
      const sold = bizStep(rec.biz, dt, open);
      if (rec.biz.staff) {
        lotsDirty = true;
        if (payStaff(rec.biz, dt, open)) { const ow = [...players.values()].find((o) => o.userId === opId(rec)); if (ow) notice(ow, `${rec.biz.name} could not pay its wages and a staff member quit.`); }
      }
      if (isAuto(rec.biz)) {
        const r = bizAutoStep(rec.biz);
        if (r.bought) { lotsDirty = true; changed = true; }
        // Send the profit to the owner, at most once a minute so the notices do not pile up.
        if (r.send && now - (rec.biz.lastSend || 0) > 60000) {
          rec.biz.lastSend = now; rec.biz.till -= r.send; lotsDirty = true;
          payUser(opId(rec), r.send, `You earned ₦${r.send.toLocaleString('en-US')} from ${rec.biz.name}.`);
          { const ow = liveUser(opId(rec)); if (ow) { addFlow(ow.bank, r.send); progGain(ow, 'earn', r.send); } }
        }
      }
      if (sold > 0) { lotsDirty = true; if (rec.biz.stock <= 0) changed = true; }
    }
    if (changed) broadcastLots(city);
  }
}, 5000).unref();
setInterval(() => {
  if (!lotsDirty) return;
  lotsDirty = false;
  for (const city of CITY_IDS) for (const id of LOTS[city].keys()) saveLot(city, id);
}, 30000).unref();

// ----- Between cities -----
function ticketsInfo(p) {
  return {
    here: p.room === 'terminal' || p.room === 'airport',
    place: p.room,
    city: p.city,
    cityName: CITIES[p.city].name,
    home: { city: p.homeCity, name: CITIES[p.homeCity].name, fee: MOVE_FEE, here: p.homeCity === p.city },
    list: CITY_IDS.filter((id) => id !== p.city).map((id) => ({
      to: id, name: CITIES[id].name,
      options: TICKET_IDS.filter((m) => TICKETS[m].venue === p.room).map((m) => { const t = ticketQuote(m, p.city, id); return { method: m, label: TICKETS[m].label, text: TICKETS[m].text, cost: t.cost, secs: t.secs }; }),
    })),
  };
}
const sendTickets = (p) => p.socket.emit('tickets', ticketsInfo(p));
// Leave the city by car through the gate at the end of the boulevard. The next city is a minute's drive away.
function takeHighway(p, side, now) {
  const dest = neighbour(p.city, side);
  if (!dest) {
    if (now - (p.gateNote || 0) > 4000) { p.gateNote = now; notice(p, 'The road ends here. There is no city this way.'); }
    return;
  }
  if (p.drive.kind !== 'car') {
    if (now - (p.gateNote || 0) > 4000) { p.gateNote = now; notice(p, 'Bicycles cannot use the highway. Take a car.'); }
    return;
  }
  if (p.cash < HIGHWAY.fuel) {
    if (now - (p.gateNote || 0) > 4000) { p.gateNote = now; notice(p, `The highway needs ₦${HIGHWAY.fuel.toLocaleString('en-US')} of fuel.`); }
    return;
  }
  const from = side === 'east' ? 'west' : 'east';
  const arr = arrivalFrom(side, CITY.bx);
  p.cash -= HIGHWAY.fuel;
  stopDriving(p);
  p.socket.leave(spaceOf(p));
  p.room = null;
  p.trip = { to: 'street', city: dest, label: `${CITIES[dest].name} (by road)`, at: { x: arr.x, z: arr.z }, drive: { kind: 'car', ry: arr.ry }, start: now, end: now + HIGHWAY.secs * 1000 };
  notice(p, `On the highway to ${CITIES[dest].name}. Fuel ₦${HIGHWAY.fuel.toLocaleString('en-US')}.`);
}

// Get behind the wheel at the player's position, facing ry.
function beginDrive(p, kind, ry) {
  const vid = activeVehicle(p, kind);
  p.drive = newDrive(kind, p.x, p.z, ry, vid ? VEHICLES[vid].speed : 1);
  p.drive.up = vid ? upOf(p.garage, vid) : {};
  p.driveIn = { steer: 0, thr: 0 };
  p.tx = p.x; p.tz = p.z;
  p.riding = kind; p.ry = ry;
}
function stopDriving(p) {
  p.drive = null;
  p.riding = null;
  p.driveIn = { steer: 0, thr: 0 };
  p.tx = p.x; p.tz = p.z;
}

// A car hit this player. Slow bumps only shake you; a real hit means an ambulance, a hospital bill and a rough day.
function hurtByCar(p, speed) {
  const now = Date.now();
  if (p.hitUntil && now < p.hitUntil) return;
  p.hitUntil = now + 10000;
  if (speed < LAGOS.traffic.HIT_MIN) return notice(p, 'A car bumped into you. Watch where you walk!');
  const fee = Math.min(p.cash, Math.round(1500 + speed * 900));
  p.cash -= fee;
  p.energy = Math.max(5, p.energy - 25);
  p.stress = clampStress(p.stress + 20);
  q.addLedger.run(p.userId, 'hospital', 0, -fee, p.bank.bal, p.cash, 'Hospital bill', Math.floor(world.gameMin), now);
  p.ledgerSig = null;
  p.socket.leave(spaceOf(p));
  p.room = null;
  p.trip = { to: 'hospital', label: 'Hospital', ambulance: true, start: now, end: now + 8000 };
  save(p);
  notice(p, `A car hit you! An ambulance is taking you to the hospital. Bill: ₦${fee.toLocaleString('en-NG')}.`);
}

// Only logged-in players may connect. The token comes from the login screen.
io.use((socket, next) => {
  const user = userFromToken(socket.handshake.auth && socket.handshake.auth.token);
  if (!user) return next(new Error('auth'));
  socket.data.user = user;
  next();
});


// Pay out a finished shift. Everything is decided here: pay, stress, energy, reputation, burnout.
function finishShift(p) {
  const sh = p.shift;
  p.shift = null;
  if (!sh) return;
  const S = SLOTS[sh.slot];
  const job = jobById(sh.jobId);
  if (!job || p[S.id] !== job.id) return;
  const now = Date.now();
  const perk = perkOf(job, p.skills);
  const mult = eventMult();
  const pay = payFor(p, job);
  const energyCost = Math.max(1, WORK_ENERGY - perk.energyCut);
  p.stress = clampStress(p.stress + Math.max(1, (job.stress || STRESS.work) - perk.stressCut));
  p[S.shifts]++;
  if (job.rep) addRep(p, job.rep);
  questEvent(p, 'shifts');
  if (!p.burnout && burnoutNext(p.stress, false)) {
    p.burnout = true;
    notice(p, 'You are burned out! You cannot work or study until your stress comes down.');
  }
  p[S.last] = now;
  // After a loan default part of your pay goes to the debt until it is cleared.
  const gar = garnish(p.bank, pay);
  p.cash += gar.rest;
  addFlow(p.bank, pay);
  progGain(p, 'shift'); progGain(p, 'earn', pay);
  p.energy = Math.max(0, p.energy - energyCost);
  notice(p, `Shift done. +₦${gar.rest.toLocaleString('en-US')}${mult > 1 ? ` (${world.event.title} x${mult}!)` : ''}${perk.payMult > 1 ? ` (skill bonus +${Math.round((perk.payMult - 1) * 100)}%)` : ''}. Energy −${energyCost}.${gar.take ? ` ₦${gar.take.toLocaleString('en-US')} went to your bank debt.` : ''}`);
  if (gar.take) {
    bankCommit(p, [{ kind: 'garnish', bal: 0, cash: 0, note: `₦${gar.take} of shift pay paid toward debt` }]);
    sendBank(p);
  }
}
function cancelShift(p, text) {
  if (!p.shift) return;
  p.shift = null;
  if (text) notice(p, text);
}

// ---------- Walking to a place on foot: you step out of the building, walk along the street, and go in (or Skip) ----------
const AUTO_TIMEOUT_MS = 180000;
const inBuilding = (p) => Boolean(p.room && p.room !== 'street' && (isVenueDoor(p.room) || p.room === 'biz' || p.room === 'friendhome'));
function startAuto(p, to) { p.auto = { to, stage: p.room === 'street' ? 'walk' : 'exit', since: Date.now(), d0: 0, repath: 0 }; p.sit = false; }
function stopAuto(p, text) { p.auto = null; if (text) notice(p, text); }
// Came in from the real map? Then the way out is back to that place's door in the real map, not the city street.
function backToDistrict(p) {
  const b = p.fromDistrict;
  if (!b || b.city !== p.city || !MAPS.has(p.city)) { p.fromDistrict = null; return false; }
  p.fromDistrict = null;
  moveNow(p, 'district', b.x, b.z);
  return true;
}
// Out of whatever building you are in, onto the street in front of its door.
function exitBuilding(p) {
  if (p.room === 'biz') { const l = ctxOf(p).layout.lots[p.bizLot]; return moveNow(p, 'street', l ? l.door.x : spawnOf(p.city).x, l ? l.door.z : spawnOf(p.city).z); }
  if (p.room === 'friendhome') return showOut(p);
  if (backToDistrict(p)) return;
  const d = doorFor(p, p.room);
  if (d) moveNow(p, 'street', d.x, d.z);
}
// Go through the door of the place you were walking to. Returns true if you are in.
function enterAuto(p, id) {
  const dest = ROOMS[id];
  if (id === HOME && p.city !== p.homeCity) { stopAuto(p, `Your home is in ${CITIES[p.homeCity].name}.`); return false; }
  { const vv = visitVenues(p); if (vv && !vv.has(id)) { stopAuto(p, visitText(p)); return false; } }
  if (id === HOME && consequences(p.bills).locked) { stopAuto(p, 'Your landlord changed the lock. Pay your rent in Bills to get back in.'); return false; }
  if (!venueOpen(id)) { stopAuto(p, closedText(id)); return false; }
  if (!dest.solo && occupancy(id, p.city) >= dest.cap) { stopAuto(p, `${dest.name} is full right now.`); return false; }
  p.auto = null;
  moveNow(p, id, 0, 8);
  return true;
}
function autoStep(p, now) {
  const a = p.auto;
  if (!a) return;
  if (p.trip || p.drive || p.shift || jailLeft(p) || now - a.since > AUTO_TIMEOUT_MS) return stopAuto(p, p.shift ? 'Finish your shift first.' : a.stage && now - a.since > AUTO_TIMEOUT_MS ? 'You gave up walking.' : null);
  if (a.stage === 'exit') {
    if (!inBuilding(p)) { a.stage = 'walk'; return; }
    p.tx = INSIDE_EXIT.x; p.tz = 8.5; p.path = null; p.run = false;
    if (Math.hypot(p.x - INSIDE_EXIT.x, p.z - 8.5) <= DOOR_REACH - 0.6) { exitBuilding(p); a.stage = 'walk'; }
    return;
  }
  if (p.room !== 'street') return stopAuto(p);
  const door = doorFor(p, a.to);
  if (!door) return stopAuto(p);
  const dist = Math.hypot(p.x - door.x, p.z - door.z);
  if (!a.d0) a.d0 = Math.max(dist, 1);
  if (dist <= DOOR_REACH - 0.8) { enterAuto(p, a.to); return; }
  if (!p.path || now > a.repath) {
    // (re)plan the way: around buildings, trees and lamp posts
    a.repath = now + 4000;
    const b = boundsOf('street', p.city);
    p.tx = door.x; p.tz = door.z; p.run = false;
    const path = findPath((x, z) => ctxOf(p).walls.blocked(x, z), { x: p.x, z: p.z }, { x: p.tx, z: p.tz }, pathBox(p, b, true, p.tx, p.tz));
    if (path && path.length) { p.path = path; p.pathKey = `${p.tx},${p.tz}`; }
  }
}
setInterval(() => { const now = Date.now(); for (const p of players.values()) if (p.auto) autoStep(p, now); }, 200);

// ---------- Minigames: chess, 21 and Word Race between two players standing in the same place ----------
const games = new Map();          // id -> { id, kind, ps: [playerA, playerB], st, last, over, ... }
let gameSeq = 1;
const GAME_REWARD = { fun: 20, social: 15 };
const GAME_INVITE_MS = 60000;
const gameOf = (p) => (p.gameId ? games.get(p.gameId) : null);
const sqName = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
function gameView(g, who) {
  const base = { id: g.id, kind: g.kind, you: who, names: g.ps.map((x) => x.name), over: g.over, winner: g.winner, why: g.why || '' };
  if (g.kind === 'chess') {
    const turnIdx = g.st.turn === 'w' ? 0 : 1;
    const legal = {};
    if (!g.over && turnIdx === who) for (const m of legalMoves(g.st)) (legal[m.from] = legal[m.from] || []).push(m.to);
    return { ...base, b: g.st.b.join(''), turn: turnIdx, status: g.status, last: g.last || null, legal };
  }
  if (g.kind === 'twentyone') {
    const mine = g.st.hands[who], theirs = g.st.hands[1 - who];
    return { ...base, turn: g.st.turn, mine, mineValue: handValue(mine), theirCount: theirs.length, theirs: g.over ? theirs : null, theirValue: g.over ? handValue(theirs) : null, stood: g.st.stood };
  }
  return { ...base, round: g.st.round, rounds: WORD_ROUNDS, word: g.over ? null : g.st.shown[g.st.round], score: g.st.score, lastGuess: g.lastGuess || null };
}
function pushGame(g) { g.ps.forEach((p, i) => p.socket.emit('game', gameView(g, i))); }
function endGame(g, winner, why) {
  if (g.over && g.closed) return;
  g.over = true; g.winner = winner; g.why = why || g.why || '';
  g.closed = true;
  pushGame(g);
  for (const p of g.ps) {
    p.gameId = null;
    if (why !== 'left') {
      p.fun = Math.min(100, p.fun + GAME_REWARD.fun);
      p.social = Math.min(100, p.social + GAME_REWARD.social);
    }
  }
  const msg = winner === -1 ? 'It was a draw.' : null;
  g.ps.forEach((p, i) => { try { notice(p, msg || (winner === i ? 'You won!' : 'You lost.') + (why === 'left' ? ' Your opponent left.' : '')); } catch { /* player gone */ } });
  setTimeout(() => games.delete(g.id), 30000);
}
function newGameSession(kind, a, b) {
  const g = { id: gameSeq++, kind, ps: [a, b], space: spaceOf(a), over: false, winner: null, why: '', closed: false };
  if (kind === 'chess') { g.st = newChess(); g.status = 'playing'; }
  else if (kind === 'twentyone') g.st = newTwentyOne();
  else g.st = newWordRace();
  games.set(g.id, g);
  a.gameId = g.id; b.gameId = g.id;
  pushGame(g);
  return g;
}

io.on('connection', (socket) => {
  const user = socket.data.user;

  // One live session per account, so money can never be duplicated across tabs.
  dropLive(user.id);

  // Load the saved state fresh from the database.
  const saved = q.userById.get(user.id);
  let room = has(ROOMS, saved.room) ? saved.room : START_ROOM;
  const bills = parseBills(saved.bills);
  // Saved in a venue that is closed now, or in a home that is locked? Start at the Plaza instead.
  if (!venueOpen(room) || room === 'biz' || room === 'district' || (room === HOME && consequences(bills).locked)) room = START_ROOM;
  if ((saved.jail_until || 0) > Date.now()) room = 'police'; // still serving time
  const myHomeCity = parseCity(saved.home_city);
  const homeCity = room === HOME || room === 'friendhome' ? myHomeCity : parseCity(saved.city);
  if (!ROOMS[room].solo && occupancy(room, homeCity) >= ROOMS[room].cap) room = START_ROOM;
  if (!ROOMS[room].solo && occupancy(room, homeCity) >= ROOMS[room].cap) {
    socket.emit('full');
    socket.disconnect(true);
    return;
  }

  const oldFashion = legacyRefund(saved.wardrobe);   // the retired clothes shop: paid back once, the wardrobe is then cleared on the next save
  const p = {
    id: socket.id,
    userId: user.id,
    socket,
    name: user.username,
    room,
    city: homeCity,
    homeCity: myHomeCity,
    livein: user.livein || null,
    vip: Math.max(0, Math.min(3, pay.vipValid(user) || 0)),
    trip: null,
    x: room === 'street' ? spawnOf(homeCity).x : 0, z: room === 'street' ? spawnOf(homeCity).z : 0, tx: room === 'street' ? spawnOf(homeCity).x : 0, tz: room === 'street' ? spawnOf(homeCity).z : 0,
    color: COLORS[user.id % COLORS.length],
    cash: saved.cash + oldFashion,
    food: saved.food,
    energy: saved.energy,
    fun: saved.fun,
    social: saved.social,
    clean: saved.clean,
    toilet: saved.toilet,
    lastMove: 0,
    lastAct: {},
    story: parseState(saved.story),
    bills,
    billState: Object.fromEntries(BILL_IDS.map((id) => [id, billStatus(bills[id])])),
    payTimes: [],
    skills: parseSkills(saved.skills),
    attrs: parseAttrs(saved.attrs),
    trainCd: {},
    joinedAt: Date.now(),
    rob: null,
    vehicles: parseVehicles(saved.vehicles),
    net: parseNet(saved.net),
    npcCd: {},
    tipCd: {},
    rep: Number.isFinite(saved.rep) ? clampRep(saved.rep) : 0,
    repCd: {},
    bank: parseBank(saved.bank),
    bankTimes: [],
    crCd: {},
    home: parseHome(saved.home),
    houseStock: parseStock(saved.house_stock),
    garage: parseGarage(saved.garage, new Set(Object.keys(VEHICLES))),
    homeTimes: [],
    faceShape: (() => { try { const a = JSON.parse(saved.face); return Array.isArray(a) && a.length === FACE_N && a.every((n) => Number.isInteger(n) && n >= -3 && n <= 3) ? a : new Array(FACE_N).fill(0); } catch { return new Array(FACE_N).fill(0); } })(),
    lookDone: saved.look_done !== 0,
    look2: parseLook2(saved.look2),
    ara: (() => { try { return saved.ara ? cleanAra(JSON.parse(saved.ara)) : null; } catch { return null; } })(),
    araV: Number.isInteger(saved.ara_v) ? saved.ara_v : 0,
    trials: parseTrials(saved.trials),
    crime: CR.parseCrime(saved.crime),
    trial: null,
    araOwn: (() => { try { return new Set((JSON.parse(saved.ara_own || '[]') || []).filter((k) => PREMIUM_BY_KEY.has(k))); } catch { return new Set(); } })(),
    body: saved.body === 'woman' ? 'woman' : 'man',
    eyes: EYE_IDS.includes(saved.eyes) ? saved.eyes : 'brown',
    skin: Number.isInteger(saved.skin) && saved.skin >= 0 && saved.skin < SKIN_COUNT ? saved.skin : 0,
    hair: HAIR_IDS.includes(saved.hair) ? saved.hair : 'brown',
    style: STYLE_IDS.includes(saved.style) ? saved.style : 'original',
    fines: cleanFines(saved.fines),
    jailUntil: saved.jail_until || 0,
    lastSteal: 0,
    visiting: null,
    drive: null,
    driveIn: { steer: 0, thr: 0 },
    driveAt: 0,
    wanted: null,
    inJunction: null,
    knocks: new Map(),
    lastKnock: 0,
    lastPatrol: Date.now(),
    finesSig: null,
    socialTimes: [],
    stockTimes: [],
    dmTimes: [],
    friendsDirty: true,
    friendsAt: 0,
    friendsSig: null,
    friendRowsCache: null,
    unreadCache: new Map(),
    phone: null,
    jobTakenAt: 0,
    shiftsOnJob: 0,
    jobId: null,
    job2Id: null,
    job3Id: null,
    jobCity: (() => { try { const o = JSON.parse(saved.job_city || '{}'); const r = {}; for (const k of ['main', 'part', 'extra']) if (typeof o[k] === 'string' && Object.hasOwn(CITIES, o[k])) r[k] = o[k]; return r; } catch { return {}; } })(),
    laptop: parseLaptop(saved.laptop),
    staff: parseStaff(saved.staff_json),
    lastWork3: saved.last_work3 || 0,
    shiftsOnJob3: 0,
    jobTakenAt3: 0,
    handsets: parsePhones(saved.handsets),
    lastWork2: saved.last_work2 || 0,
    shiftsOnJob2: 0,
    jobTakenAt2: 0,
    shift: null,
    stress: Number.isFinite(saved.stress) ? saved.stress : 0,
    sick: Boolean(saved.sick),
    burnout: Boolean(saved.burnout),
    sickMin: 0,
    health: Number.isFinite(saved.health) ? Math.max(1, Math.min(100, saved.health)) : 100,
    lastStudy: 0,
    lastJobChange: 0,
    warnedClose: false,
    lastWork: saved.last_work || 0,
    lastReport: 0,
    chatTimes: [],
    themeTimes: [],
    theme: parseTheme(saved.theme),
    muted: new Set(q.mutedIds.all(user.id).map((r) => r.muted_id)),
  };
  // An old save with a story job but no chosen job keeps the story job.
  p.jobId = jobById(saved.job_id) ? saved.job_id : (JOBS.find((j) => j.flag && !j.part && p.story.flags.includes(j.flag)) || {}).id || null;
  p.job2Id = jobById(saved.job2_id) && jobById(saved.job2_id).part ? saved.job2_id : null;
  p.job3Id = jobById(saved.job3_id) && jobById(saved.job3_id).part && saved.job3_id !== p.job2Id ? saved.job3_id : null;
  // An older save may have a part-time job in the main slot: move it to the part-time slot.
  if (p.jobId && jobById(p.jobId).part) { if (!p.job2Id) p.job2Id = p.jobId; p.jobId = null; }
  // Everyone gets an in-game phone number (older accounts get theirs the first time they log in).
  if (!user.phone) {
    user.phone = freshPhone();
    q.setPhone.run(user.phone, user.id);
  }
  p.phone = user.phone;
  // Everyone gets a house plot the first time they log in. The numbers are handed out in order of joining.
  if (saved.plot === null || saved.plot === undefined) {
    saved.plot = q.nextPlot.get().n;
    q.setPlot.run(saved.plot, user.id);
  }
  p.plot = saved.plot;
  players.set(socket.id, p);
  // On a shift you cannot walk off, enter a door, travel, study, drive and so on.
  socket.use((packet, next) => {
    if (p.shift && SHIFT_LOCKED.has(packet[0])) return notice(p, 'You are on a shift. Finish it, or cancel it first.');
    next();
  });
  byUser.set(user.id, p);
  socket.join(spaceKey(room, user.id, p.city));
  socket.emit('welcome', {
    needAra: !p.ara,   // everyone builds a 3D character (new accounts, and old players who still have the classic one); the classic body is for NPCs only
    startDay: Math.floor((Number(saved.start_min) || 0) / DAY_MIN),
    id: socket.id,
    username: user.username,
    travel: travelOf(p),
    needs: NEEDS.map((id) => ({ id, label: NEED_LABELS[id] })),
    actions: ACTIONS,
  });
  socket.emit('room', roomInfo(room, p));
  if (room === 'street') sendLots(p);
  sendStory(p);
  sendMutes(p);
  socket.emit('theme', p.theme);
  socket.emit('clock', clockInfo());
  socket.emit('event', eventInfo());
  sendBills(p);
  sendSkills(p);
  sendAttrs(p);
  sendAraShop(p);
  sendPeople(p);
  grandfather(p.bank.prog, p.cash + p.bank.bal);
  sendBank(p, true);
  sendProg(p);
  sendDeliv(p);
  sendHome(p, true);
  if (oldFashion > 0) { save(p); notice(p, `The old clothes and perfume shop has closed. You were paid back ₦${oldFashion.toLocaleString('en-NG')} for what you owned. New looks are in Boutique > 3D Styles.`); }
  sendFines(p, true);
  sendWanted(p, true);
  sendFriends(p, true);
  sendVehicles(p);
  sendStaff(p);

  // Request: walk to a point. The server validates and clamps it.
  socket.on('setBody', (v) => {
    if (v !== 'man' && v !== 'woman') return;
    p.body = v;
    q.setBody.run(v, p.userId);
  });
  // The character editor saves the whole look at once. Every value is checked against the lists above.
  socket.on('setLook', (v) => {
    const l = cleanLook(v, { ...p, face: p.faceShape });
    if (p.lookDone) l.body = p.body;   // the body (man or woman) is chosen once, when the account is made
    else { p.lookDone = true; q.lookDone.run(p.userId); }
    p.body = l.body; p.eyes = l.eyes; p.skin = l.skin; p.hair = l.hair; p.style = l.style;
    p.faceShape = l.face; q.setLook.run(l.body, l.eyes, l.skin, l.hair, l.style, JSON.stringify(l.face), p.userId);
  });
  // New-generation character. Chosen once (the body, man or woman, then stays); the rest can be edited later.
  socket.on('setLook2', (v) => {
    const l = cleanLook2(v);
    if (p.look2) { l.g = p.look2.g; const l2 = cleanLook2(l); Object.assign(l, l2); }   // the body is locked once chosen
    p.look2 = l;
    p.body = l.g === 'f' ? 'woman' : 'man';
    if (!p.lookDone) { p.lookDone = true; q.lookDone.run(p.userId); }
    q.setLook2.run(JSON.stringify(l), p.body, p.userId);
  });
  // The 3D character (optional). null goes back to the classic character. Premium items are refused unless owned.
  socket.on('setAra', (v) => {
    if (!allow(p.socialTimes, 6, 10000)) return;
    const fail = (msg) => { notice(p, msg); socket.emit('araResult', { ok: false, msg }); };
    if (v === null) return fail('Everyone has a 3D character now.');
    const a = cleanAra(v);
    if (!a) return fail('That character could not be saved.');
    // Premium items must be bought (Boutique > 3D Styles). A subscriber (VIP) may wear any of them while the subscription lasts.
    const locked = premiumKeys(a).filter((k) => !p.araOwn.has(k));
    if (locked.length && !(p.vip > 0)) {
      const names = locked.slice(0, 3).map((k) => `${PREMIUM_BY_KEY.get(k).label} (₦${PREMIUM_BY_KEY.get(k).price})`).join(', ');
      return fail(`Locked items: ${names}${locked.length > 3 ? ` and ${locked.length - 3} more` : ''}. Buy them in the Boutique under 3D Styles, or pick free ones.`);
    }
    p.ara = a; p.araV += 1;
    q.setAra.run(JSON.stringify(a), p.araV, p.userId);
    // Shops and body-specific items follow the 3D character: the low end of the slider is a woman, the high end a man.
    { const nb = Number(a.gender) < 0.5 ? 'woman' : 'man'; if (nb !== p.body) { p.body = nb; db.prepare('UPDATE users SET body = ? WHERE id = ?').run(nb, p.userId); } }
    notice(p, 'Your 3D character is saved.');
    socket.emit('araResult', { ok: true, msg: 'Saved.' });
  });
  // The Boutique's 3D Styles: premium creator items are bought one by one and kept forever.
  socket.on('araShopGet', () => { if (allow(p.socialTimes, 12, 10000)) sendAraShop(p); });
  socket.on('araBuy', (req) => {
    if (!req || typeof req.key !== 'string' || !allow(p.socialTimes, 12, 10000)) return;
    const it = PREMIUM_BY_KEY.get(req.key); if (!it) return;
    if (!atBoutique(p)) return notice(p, p.room === 'boutique' ? closedText('boutique') : 'Looks are sold at the Boutique.');
    if (p.araOwn.has(it.key)) return notice(p, `You already own ${it.label}.`);
    { const lk = lockOf(it.req, p.bank.prog); if (lk) return notice(p, `${it.label} is locked: ${lk.text}.`); }
    if (p.cash < it.price) return notice(p, `Not enough cash. ${it.label} costs ₦${it.price}.`);
    p.cash -= it.price; p.araOwn.add(it.key);
    q.setAraOwn.run(JSON.stringify([...p.araOwn]), p.userId);
    progGain(p, 'buy'); progGain(p, 'spend', it.price);
    notice(p, `${it.label} unlocked. Wear it in the character creator.`);
    sendAraShop(p);
  });
  // Someone else's 3D character settings (the browser asks once, when it sees a new version in the snapshot).
  socket.on('araGet', (sid) => {
    if (typeof sid !== 'string' || !allow(p.socialTimes, 40, 10000)) return;
    const t = players.get(sid);
    if (t && t.ara) socket.emit('araData', { id: t.id, v: t.araV, p: t.ara });
  });
  // Eye colour: only the listed colours are accepted.
  socket.on('setEyes', (v) => {
    if (typeof v !== 'string' || !EYE_IDS.includes(v)) return;
    p.eyes = v;
    q.setEyes.run(v, p.userId);
  });
  // Rest in a free hospital bed when you are sick (or get up again). You recover twice as fast while lying down.
  socket.on('restBed', () => {
    if (p.lying) return getUp(p);
    if (p.trip || p.drive || p.shift || p.riding || jailLeft(p) || p.room !== 'hospital') return notice(p, 'Beds are in the Hospital.');
    if (!p.sick) return notice(p, 'You are not sick. The beds are for patients.');
    const used = new Set([...players.values()].filter((o) => o.lying && o.room === 'hospital').map((o) => o.bedAt));
    const bed = HOSPITAL_BEDS.find((b) => !used.has(b.x));
    if (!bed) return notice(p, 'All the beds are taken. Wait a moment.');
    p.lying = true; p.bedAt = bed.x; p.sit = false;
    p.x = p.tx = bed.x; p.z = p.tz = bed.z;
    p.anim = { k: 9, until: Date.now() + 1e11 };
    notice(p, 'You lie down to rest. Tap Get up when you feel better.');
  });
  // Sit down where you stand (or stand up again). Walking anywhere stands you up.
  // The browser says which chair it found nearby ({ x, z }); the player walks to it and then sits. Without a chair it just stands up.
  socket.on('sit', (seat) => {
    if (p.fxEnd) return;
    if (p.sit) { p.sit = false; p.sitTo = null; return; }
    if (p.trip || p.drive || p.shift || p.riding || jailLeft(p) || !p.room) return notice(p, 'You cannot sit down right now.');
    if (!seat || !Number.isFinite(seat.x) || !Number.isFinite(seat.z) || Math.hypot(seat.x - p.x, seat.z - p.z) > 9) return notice(p, 'There is no chair nearby to sit on.');
    goSit(p, seat.x, seat.z, seat.f);
  });
  socket.on('moveTo', (t) => {
    if (p.trip || p.drive) return;
    if (p.frozenUntil && Date.now() < p.frozenUntil) return; // still in the hospital bed
    if (p.lying) getUp(p);
    p.sitTo = null; p.wfh = null;
    if (p.sit && t && Number.isFinite(t.x) && Number.isFinite(t.z) && Math.hypot(t.x - p.x, t.z - p.z) > 0.3) p.sit = false;
    const now = Date.now();
    if (now - p.lastMove < 50) return; // ignore floods
    p.lastMove = now;
    if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) return;
    if (p.auto) p.auto = null; // you took over
    const b = boundsOf(p.room, p.city);
    p.tx = clamp(t.x, -b.bx, b.bx);
    p.tz = clamp(t.z, -b.bz, b.bz);
    p.run = t.r === 1 || t.r === true;
    p.path = null;
    if (p.anim && Math.hypot(p.tx - p.x, p.tz - p.z) > 0.3) p.anim = null;
    // A tap (not a held joystick or key) finds its way around buildings, trees and furniture.
    if (!(t.d === 1 || t.d === true) && Math.hypot(p.tx - p.x, p.tz - p.z) > 1.2) {
      const street = p.room === 'street';
      const blocked = street ? (x, z) => ctxOf(p).walls.blocked(x, z) : roomBlockedFn(p.room, extraSolids(p));
      const path = findPath(blocked, { x: p.x, z: p.z }, { x: p.tx, z: p.tz }, pathBox(p, b, street, p.tx, p.tz));
      if (path && path.length) { p.path = path; p.pathKey = `${p.tx},${p.tz}`; }
    }
  });

  // Request: do an action that fixes a need (eat, sleep, play, chat, shower, toilet).
  // The server checks the money, the company, and the cooldown. The browser never decides.
  socket.on('act', (type) => {
    if (!has(ACTIONS, type)) return;
    if (p.trip) return notice(p, 'Wait until you arrive.');
    const now = Date.now();
    if (now - (p.lastAct[type] || 0) < ACTION_COOLDOWN_MS) return notice(p, 'Slow down a little.');
    const a = ACTIONS[type];
    const hu = HOUSE_NEEDS[type] ? houseUse(p) : null;
    if (hu) {
      const items = HOUSE_NEEDS[type], have = items.some((k) => hu.kinds.has(k));
      if (!hu.own && type !== 'sleep' && type !== 'toilet') return notice(p, 'This is not your house. You can sleep over or use the toilet.');
      if (!have) return notice(p, `This house has no ${HOUSE_NOUN[items[0]]}. ${hu.own ? 'Add one in the House Builder.' : ''}`.trim());
      const a2 = ACTIONS[type];
      if (p.cash < a2.cost) return notice(p, `Not enough cash. ${a2.label} costs ₦${a2.cost}.`);
      const power2 = !consequences(p.bills).noPower;
      let gain2 = a2.gain, extra2 = '';
      if (type === 'sleep') { gain2 = !hu.own ? GUEST_SLEEP_GAIN : power2 ? HOME_SLEEP_GAIN : NO_POWER_SLEEP_GAIN; extra2 = !hu.own ? ' A friend\'s spare bed.' : power2 ? ' Your own bed!' : ' No power, no fan. Poor sleep.'; }
      if (type === 'shower' && !power2) { gain2 = NO_POWER_SHOWER_GAIN; extra2 = ' Cold water only.'; }
      p.lastAct[type] = now; progGain(p, 'act'); p.cash -= a2.cost;
      p[a2.need] = Math.min(100, p[a2.need] + gain2);
      const calm2 = type === 'sleep' && hu.own && power2 ? STRESS.sleepHome : STRESS.actions[type];
      if (calm2 !== undefined) p.stress = clampStress(p.stress + calm2);
      return notice(p, `${a2.label}: ${NEED_LABELS[a2.need]} +${gain2}.${extra2}`);
    }
    const guestSleep = type === 'sleep' && p.room === 'friendhome'; // a friend let you in: you may sleep over
    if (a.onlyRoom && p.room !== a.onlyRoom && !guestSleep) return notice(p, `${a.label} only works at the ${ROOMS[a.onlyRoom].name}.`);
    if (a.needsCompany && !hasCompany(p)) return notice(p, 'Nobody here to chat with.');
    if (p.cash < a.cost) return notice(p, `Not enough cash. ${a.label} costs ₦${a.cost}.`);
    // The place changes how well an action works: your own bed beats a bench, and no power means a bad night.
    let gain = a.gain;
    let extra = '';
    if (guestSleep) { gain = GUEST_SLEEP_GAIN; extra = ' A friend\'s spare bed.'; }
    const power = !consequences(p.bills).noPower;
    if (p.room === HOME && type === 'sleep') {
      gain = power ? HOME_SLEEP_GAIN : NO_POWER_SLEEP_GAIN;
      extra = power ? ' Your own bed!' : ' No power, no fan. Poor sleep.';
    }
    if (p.room === HOME && power) {
      const fx = effectsOf(p.home);
      if (type === 'sleep' && fx.sleep) gain += fx.sleep;
      if (type === 'eat' && fx.eat) gain += fx.eat;
      if (type === 'play' && fx.fun) gain += fx.fun;
    }
    if (p.room === HOME && type === 'shower' && !power) {
      gain = NO_POWER_SHOWER_GAIN;
      extra = ' Cold water only.';
    }
    const ev = world.event;
    if (ev && ev.funMult && type === 'play' && p.room === ev.funRoom) {
      gain = Math.min(100, Math.round(gain * ev.funMult));
      extra = ` ${ev.title} bonus!`;
    }
    p.lastAct[type] = now;
    progGain(p, 'act');
    p.cash -= a.cost;
    p[a.need] = Math.min(100, p[a.need] + gain);
    const calm = (type === 'sleep' && p.room === HOME && power) || type === 'hotelsleep' ? STRESS.sleepHome : STRESS.actions[type];
    if (calm !== undefined) p.stress = clampStress(p.stress + calm);
    notice(p, `${a.label}: ${NEED_LABELS[a.need]} +${gain}.${extra}`);
    if (p.room === HOME && (type === 'sleep' || type === 'shower' || type === 'toilet')) startFixture(p, type === 'sleep' ? 'bed' : type === 'shower' ? 'tub' : 'toilet');
    if (type === 'dance') questEvent(p, 'dance');
    if (type === 'event') {
      p.social = Math.min(100, p.social + 15);
      const shows = ['Live concert', 'Comedy night', 'Fashion show', 'Gospel night', 'Tech meetup', 'Book launch'];
      notice(p, `${shows[Math.floor(minuteOfDay() / 60) % shows.length]} tonight! Social +15.`);
    }
  });

  // Request: save the player's look. Only known values are kept.
  socket.on('setTheme', (req) => {
    if (!allow(p.themeTimes, 10, 10000)) return;
    const t = cleanTheme(req);
    if (!t) return;
    p.theme = t;
    q.setTheme.run(JSON.stringify(t), p.userId);
  });

  // Request: send a chat message to everyone in the room. Rules live in moderation.js.
  socket.on('chat', (text) => {
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (p.room === HOME) return notice(p, 'You are home alone. Go somewhere public to chat.');
    if (consequences(p.bills).noData) return notice(p, 'You are out of data. Renew it in Bills to chat.');
    if (!allow(p.chatTimes, 5, 10000)) return notice(p, 'You are sending messages too fast.');
    const r = cleanText(text);
    if (r.error) return notice(p, r.error);
    // The filter masked something rude. That is checked here, by the server, never reported by another player.
    const stars = (x) => (String(x).match(/\*/g) || []).length;
    if (stars(r.text) > stars(text) && Date.now() - (p.repCd.toxic || 0) > REP.toxicCooldownMs) {
      p.repCd.toxic = Date.now();
      addRep(p, REP.toxic, 'watch your language');
    }
    chatLog.push({ userId: p.userId, name: p.name, text: r.text, t: Date.now() });
    if (chatLog.length > 300) chatLog.shift();
    const msg = { sid: p.id, name: p.name, text: r.text };
    // Players who muted this sender never receive it.
    for (const o of players.values()) {
      if (spaceOf(o) === spaceOf(p) && !o.muted.has(p.userId)) o.socket.emit('chat', msg);
    }
    // Someone nearby may overhear a keyword and answer, privately, with a tip.
    const now = Date.now();
    for (const npcId of peopleIn(p.room, minuteOfDay())) {
      if (!overheard(npcId, r.text) || now - (p.tipCd[npcId] || 0) < TIP_COOLDOWN_MS) continue;
      const tip = pickTip(p.net, npcId);
      if (!tip) continue;
      p.tipCd[npcId] = now;
      const key = `tip:${npcId}:${tip.i}`;
      let text = tip.text;
      if (tip.cash && !p.net.seen[key]) {
        p.net.seen[key] = true;
        p.cash += tip.cash;
        text += ` (+₦${tip.cash.toLocaleString('en-US')})`;
      }
      addRel(p, npcId, 1);
      p.socket.emit('chat', { sid: `npc:${npcId}`, name: NPCS[npcId].name, text });
    }
  });

  // Request: report a player. The server saves their last few messages itself, so a report cannot fake what was said.
  socket.on('report', (req) => {
    if (!req || typeof req.sid !== 'string') return;
    const target = players.get(req.sid);
    if (!target || target === p) return notice(p, 'You cannot report that player.');
    const now = Date.now();
    if (now - p.lastReport < 10000) return notice(p, 'Please wait a few seconds before another report.');
    if (q.reportsBy.get(p.userId, now - 86400000).c >= 20) return notice(p, 'You have reached the daily report limit.');
    if (q.dupReport.get(p.userId, target.userId, now - 60000)) return notice(p, 'You already reported this player.');
    const lines = chatLog.filter((m) => m.userId === target.userId && now - m.t < 600000).slice(-3).map((m) => m.text);
    q.insertReport.run(p.userId, target.userId, target.name, JSON.stringify(lines), p.room, now);
    p.lastReport = now;
    notice(p, 'Report sent. Thank you.');
  });

  // Requests: mute or unmute a player. Mutes are saved with your account.
  socket.on('mute', (req) => {
    if (!req || typeof req.sid !== 'string') return;
    const target = players.get(req.sid);
    if (!target || target === p) return;
    if (q.muteCount.get(p.userId).c >= 200) return notice(p, 'Your mute list is full.');
    q.addMute.run(p.userId, target.userId);
    p.muted.add(target.userId);
    sendMutes(p);
    notice(p, `Muted ${target.name}.`);
  });
  socket.on('unmute', (name) => {
    if (typeof name !== 'string') return;
    const u = q.userByName.get(name);
    if (!u) return;
    q.delMute.run(p.userId, u.id);
    p.muted.delete(u.id);
    sendMutes(p);
    notice(p, `Unmuted ${u.username}.`);
  });

  // Request: start a shift at your job's location. You stay put and work until it is over (or you cancel). Pay is given at the end.
  // req.slot ('main' or 'part') says which job; when it is left out we pick the job whose workplace you are standing in.
  socket.on('work', (req) => {
    if (p.shift) return notice(p, 'You are already on a shift.');
    if (p.wfh) return notice(p, 'Heading to your desk.');
    if (p.trip) return notice(p, 'Wait until you arrive.');
    let slot = req && typeof req === 'object' && (req.slot === 'part' || req.slot === 'main' || req.slot === 'extra') ? req.slot : null;
    if (!slot) {
      slot = ['main', 'part', 'extra'].find((sl) => { const jb = slotJob(p, sl); return jb && jb.room === p.room && (jb.remote || jobCityOf(p, sl) === p.city); }) || 'main';
    }
    const S = SLOTS[slot];
    const job = slotJob(p, slot);
    if (!job) return notice(p, slot !== 'main' ? 'You do not have a part-time job. Visit the Jobs Center to take one.' : 'You do not have a job. Visit the Jobs Center to take one.');
    if (p.sick) return notice(p, 'You are sick and cannot work. Rest, or buy medicine at the Pharmacy.');
    if (p.burnout) return notice(p, 'You are burned out. Rest, relax, and sleep before working again.');
    if (!job.remote && jobCityOf(p, slot) !== p.city) return notice(p, `This job is in ${CITIES[jobCityOf(p, slot)].name}. Travel there to work.`);
    if (p.room !== job.room) return notice(p, `Your shifts are at the ${placeName(p.city, job.room, ROOMS[job.room].name)}.`);
    if (!venueOpen(job.room)) return notice(p, closedText(job.room));
    const now = Date.now();
    const waitMs = p[S.last] + WORK_COOLDOWN_MS - now;
    if (waitMs > 0) return notice(p, `Next shift in ${Math.ceil(waitMs / 1000)} seconds.`);
    if (p.energy < WORK_MIN_ENERGY) return notice(p, 'Too tired to work. Get some sleep first.');
    if (job.hours && !IGNORE_HOURS && !isOpen(job.hours, minuteOfDay())) return notice(p, `This job only runs ${hoursText(job.hours)}.`);
    if (job.remote) {
      const lw = laptopWhy(job, p.laptop);
      if (lw) return notice(p, `${lw}. Buy one at the Shop.`);
      const cons = consequences(p.bills);
      if (cons.noPower) return notice(p, 'No power at home, so you cannot work. Pay your electricity.');
      if (cons.noData) return notice(p, 'You are out of data, so you cannot work online. Renew it in Bills.');
    }
    // Working from home with a desk and a desk chair: the chair is pulled up to the desk (if it can be), you walk to it, sit,
    // and the shift starts when you are seated. Without a desk and chair you work standing up, as before.
    if (job.remote && p.room === HOME) {
      const ws = workSetup(p.home);
      if (ws.kind === 'blocked') return notice(p, 'Something is blocking your desk chair. Move the chair to your desk yourself, then start the shift.');
      if (ws.kind === 'ready' || ws.kind === 'move') {
        const chair = ws.chair;
        if (ws.kind === 'move') { chair.x = ws.x; chair.z = ws.z; chair.rot = ws.rot; sendHome(p, true); notice(p, 'You pull your chair up to the desk.'); }
        const c = centerOf(chair);
        p.sit = false; p.anim = null;
        p.wfh = { slot };
        return goSit(p, c.x, c.z, faceAngle(chair.rot));
      }
    }
    beginShift(p, slot, job);
  });
  socket.on('cancelShift', () => {
    if (p.shift) cancelShift(p, 'You left your shift early. No pay.');
  });

  // Request: study or practice a skill. The server checks the place, the cost, your energy, and your health.
  socket.on('study', (req) => {
    if (!req || !has(SKILLS, req.skill) || !STUDY_MODES.includes(req.mode)) return;
    if (p.trip) return notice(p, 'Wait until you arrive.');
    const now = Date.now();
    if (now - p.lastStudy < STUDY_COOLDOWN_MS) return notice(p, 'Slow down a little.');
    const why = whyNotStudy(p, req.skill, req.mode);
    if (why) return notice(p, why);
    const rule = studyRule(req.skill, req.mode);
    p.lastStudy = now;
    // Training at the gym shows: dumbbell curls, push-ups or crunches for a few seconds.
    if (p.room === 'gym' && req.skill === 'fitness') p.anim = { k: Number(process.env.GYM_ANIM) || 1 + Math.floor(Math.random() * 3), until: now + Number(process.env.GYM_ANIM_MS || 5000) };
    p.cash -= rule.cost;
    p.energy = Math.max(0, p.energy - rule.energy);
    if (rule.clean) p.clean = Math.max(0, p.clean - rule.clean);
    p.stress = clampStress(p.stress + rule.stress);
    const before = levelOf(p.skills[req.skill]);
    // A study desk in your Home makes online courses worth more.
    const xp = req.mode === 'course' ? Math.round(rule.xp * (1 + effectsOf(p.home).course)) : rule.xp;
    const after = addXp(p, req.skill, xp);
    if (after === before) notice(p, `${rule.label}: ${SKILLS[req.skill].label} +${xp} XP.`);
    questEvent(p, 'study');
    if (req.mode === 'practice') questEvent(p, 'practice', { skill: req.skill });
    if (!p.burnout && burnoutNext(p.stress, false)) {
      p.burnout = true;
      notice(p, 'You are burned out! Rest before you work or study again.');
    }
    sendSkills(p);
    if (after > before) sendJobs(p);
  });

  // Request: a gym session. Builds one of the four trained attributes (limits and diminishing returns are in attrs.js).
  socket.on('train', (id) => {
    if (typeof id !== 'string' || !has(PROGRAMS, id)) return;
    const pr = PROGRAMS[id];
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (pr.room === 'house') { const hu = houseUse(p); if (!hu || !hu.own || !hu.kinds.has('treadmill')) return notice(p, 'Use a treadmill in your own house.'); }
    else if (p.room !== pr.room) return notice(p, 'Go to the Gym to train.');
    if (p.shift) return notice(p, 'Finish your shift first.');
    if (p.health < 15) return notice(p, 'You are too weak to train. Eat and rest first.');
    if (p.cash < pr.cost) return notice(p, `Not enough cash. ${pr.label} costs ₦${pr.cost}.`);
    if (p.energy < pr.energy) return notice(p, 'You are too tired to train.');
    const r = trainAttr(p.attrs, id, Date.now(), p.trainCd);
    if (!r.ok) return notice(p, r.why);
    p.cash -= pr.cost; p.energy = Math.max(0, p.energy - pr.energy); p.clean = Math.max(0, p.clean - 8);
    p.anim = { k: id === 'weights' ? 1 : id === 'cardio' || id === 'treadmill' ? 3 : 2, until: Date.now() + 5000 };
    notice(p, `${pr.label}: ${pr.text} +${r.gain}. ${r.left} session${r.left === 1 ? '' : 's'} left today.`);
    progGain(p, 'act'); sendAttrs(p);
  });

  // Requests: take a job at the Jobs Center, or quit the one you have.
  socket.on('applyJob', (id) => {
    const job = jobById(id);
    if (!job) return;
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (p.room !== 'jobs') return notice(p, 'Go to the Jobs Center to apply.');
    if (!venueOpen('jobs')) return notice(p, closedText('jobs'));
    if (!jobInCity(job, p.city)) return notice(p, `${job.title} is not on offer in ${CITIES[p.city].name}.`);
    if (p.jobId === job.id || p.job2Id === job.id || p.job3Id === job.id) return notice(p, 'That is already your job.');
    if (slotFor(p, job) === null) return notice(p, 'You already have two part-time jobs. Quit one first.');
    const now = Date.now();
    if (now - p.lastJobChange < 5000) return notice(p, 'Slow down a little.');
    const q = qualifyP(p, job);
    if (!q.ok) return notice(p, `You do not qualify yet. ${q.why}.`);
    if (INTERVIEWS_ON && needsInterview(job)) {
      const wait = (p.interviewCool && p.interviewCool[job.id] || 0) + INTERVIEW.retryMs - now;
      if (wait > 0) return notice(p, `They will interview you again in ${Math.ceil(wait / 1000)} seconds.`);
      const iv = startInterview(INTERVIEW_RAND);
      p.interview = { jobId: job.id, right: iv.right, until: now + INTERVIEW.expireMs };
      p.lastJobChange = now;
      return socket.emit('interview', { jobId: job.id, title: job.title, qs: iv.view });
    }
    takeJob(p, job);
  });
  function takeJob(p, job) {
    const sl = slotFor(p, job);
    if (!sl) return notice(p, 'You already have two part-time jobs. Quit one first.');
    const S = SLOTS[sl];
    p.lastJobChange = Date.now();
    p[S.id] = job.id;
    p.jobCity[sl] = job.remote ? p.homeCity : p.city;
    p[S.taken] = Date.now();
    p[S.shifts] = 0;
    notice(p, `You are now a ${job.title}${job.part ? ' (part-time)' : ''}. Shifts are at ${job.remote ? 'Home' : `the ${placeName(p.jobCity[sl], job.room, ROOMS[job.room].name)} in ${CITIES[p.jobCity[sl]].name}`}.`);
    sendJobs(p);
  }
  socket.on('interviewAnswer', (req) => {
    const iv = p.interview;
    if (!iv || !req || typeof req !== 'object') return;
    p.interview = null;
    const job = jobById(iv.jobId);
    if (!job || Date.now() > iv.until) return notice(p, 'The interviewer has left. Apply again.');
    if (p.room !== 'jobs' || p.trip) return notice(p, 'You left the Jobs Center before the interview ended.');
    const q = qualifyP(p, job);
    if (!q.ok) return notice(p, `You do not qualify any more. ${q.why}.`);
    const skill = job.req.skill, bonus = levelOf((p.skills && p.skills[skill]) || 0) >= (job.req.level || 0) + 2;
    const res = gradeInterview(iv.right, req.answers, bonus);
    if (!res) return;
    if (!p.interviewCool) p.interviewCool = {};
    if (res.passed) {
      notice(p, `Interview passed${bonus ? ' (your skills impressed them)' : ''}!`);
      takeJob(p, job);
    } else {
      p.interviewCool[job.id] = Date.now();
      notice(p, `Not this time: ${res.correct} of ${iv.right.length} good answers. You can try again in a minute.`);
    }
    socket.emit('interviewDone', { passed: res.passed });
  });
  socket.on('quitJob', (slotName) => {
    const slot = slotName === 'part' || slotName === 'extra' ? slotName : 'main';
    const S = SLOTS[slot];
    if (!p[S.id]) return;
    // Walking out on a job you never even worked a shift at is ghosting. It costs you your name.
    const ghosted = p[S.shifts] === 0 && Date.now() - p[S.taken] < REP.ghostMs && p[S.taken] > 0;
    p[S.id] = null;
    delete p.jobCity[slot];
    notice(p, slot !== 'main' ? 'You quit your part-time job.' : 'You quit your job.');
    if (ghosted) addRep(p, REP.ghost, 'you ghosted a job');
    sendJobs(p);
  });

  // Request: buy medicine at the Pharmacy to cure a cold at once.
  socket.on('buyMedicine', () => {
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (p.room !== 'pharmacy') return notice(p, 'Medicine is sold at the Pharmacy.');
    if (!venueOpen('pharmacy')) return notice(p, closedText('pharmacy'));
    if (!p.sick) return notice(p, 'You are not sick.');
    if (p.cash < SICK.medicineCost) return notice(p, `Medicine costs ₦${SICK.medicineCost.toLocaleString('en-US')}.`);
    p.cash -= SICK.medicineCost;
    p.sick = false;
    p.health = Math.min(100, p.health + 30);
    p.sickMin = 0;
    notice(p, 'You took the medicine and feel much better.');
  });

  // Request: buy a vehicle at the Kanis Motors. The price comes from the server's table, never from the browser.
  socket.on('buyVehicle', (id) => {
    if (typeof id !== 'string' || !Object.hasOwn(VEHICLES, id)) return;
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (p.room !== 'garage') return notice(p, 'Vehicles are sold at the Kanis Motors.');
    if (!venueOpen('garage')) return notice(p, closedText('garage'));
    if (p.vehicles.includes(id)) return notice(p, 'You already own that.');
    const v = VEHICLES[id];
    if (needLevel(p, needVehicle(v.tier), v.label)) return;
    if (p.cash < v.cost) return notice(p, `${v.label} costs ₦${v.cost.toLocaleString('en-US')}.`);
    p.cash -= v.cost;
    p.vehicles.push(id);
    notice(p, `You bought the ${v.label}! It is now on your Map.`);
    socket.emit('travel', travelOf(p));
    sendVehicles(p);
  });

  // Request: choose which of your cars you drive.
  socket.on('useVehicle', (id) => {
    if (typeof id !== 'string' || !Object.hasOwn(VEHICLES, id) || !p.vehicles.includes(id)) return;
    if (p.drive) return notice(p, 'Park first.');
    if (isParked(p.garage, id)) return notice(p, 'That one is parked. Take it out in the Garage app first.');
    p.vehicles = p.vehicles.filter((x) => x !== id).concat(id);
    notice(p, `You will drive the ${VEHICLES[id].label}.`);
    sendVehicles(p);
  });

  // Phones: the Shop sells better ones. Prices and ownership are decided here.
  socket.on('phonesOpen', () => sendPhones(p));
  // ----- Land and businesses -----
  socket.on('bizOpen', (id) => {
    if (!lotNear(p, id)) return;
    sendBiz(p, id);
  });
  // Walk into a business. Owners can always go in; customers only while it is open.
  socket.on('bizEnter', (id) => {
    const l = lotNear(p, id, true);
    if (!l) return;
    const rec = LOTS[p.city].get(id);
    if (rec && rec.house && rec.house.cfg && !rec.biz) {
      if (rec.owner !== p.userId && !rec.house.open && !isFriend(rec.owner, p.userId)) return notice(p, `${rec.ownerName}'s house is private. Only friends can visit.`);
      let m = 0; for (const o of players.values()) if (o.room === 'biz' && o.city === p.city && o.bizLot === id) m++;
      if (m >= 12) return notice(p, 'The house is full right now.');
      p.bizLot = id;
      return moveNow(p, 'biz', 0, 8);
    }
    if (!rec || !rec.biz) return notice(p, 'Nothing is built here yet.');
    if (opId(rec) !== p.userId && !bizOpenNow(rec.biz.kind, minuteOfDay())) return notice(p, `${rec.biz.name} is closed.`);
    let n = 0;
    for (const o of players.values()) if (o.room === 'biz' && o.city === p.city && o.bizLot === id) n++;
    if (n >= ROOMS.biz.cap) return notice(p, `${rec.biz.name} is full right now.`);
    p.bizLot = id;
    moveNow(p, 'biz', 0, 8);
  });
  socket.on('lotBuy', (id) => {
    const l = lotNear(p, id, true);
    if (!l) return;
    if (LOTS[p.city].has(id)) return notice(p, 'That lot is already sold.');
    if (LOTS_OWNED(p) >= MAX_LOTS) return notice(p, `You can own at most ${MAX_LOTS} lots.`);
    { const prices = CITY_CTX[p.city].layout.lots.map((x) => x.price).sort((a, b) => a - b); if (l.price >= prices[Math.floor(prices.length * 0.75)] && needLevel(p, NEED_EXCLUSIVE_LOT, 'This exclusive lot')) return; }
    const cost = landNow(p.city, l);
    if (p.cash < cost) return notice(p, `That lot costs ₦${cost.toLocaleString('en-US')}.`);
    p.cash -= cost;
    LOTS[p.city].set(id, { owner: p.userId, ownerName: p.name, biz: null });
    saveLot(p.city, id);
    notice(p, `You bought the lot for ₦${cost.toLocaleString('en-US')}. Now build something on it.`);
    broadcastLots(p.city);
    sendBiz(p, id);
  });
  socket.on('lotSell', (id) => {
    const l = lotNear(p, id, true);
    if (!l) return;
    const rec = LOTS[p.city].get(id);
    if (!rec || rec.owner !== p.userId) return notice(p, 'That is not your lot.');
    if (rec.lease || rec.rentAsk) return notice(p, 'Take it off the rental list and wait for any lease to end first.');
    const back = sellToGame(p.city, l, rec) + (rec.biz ? Math.round(rec.biz.till) : 0);
    p.cash += back;
    LOTS[p.city].delete(id);
    saveLot(p.city, id);
    for (const o of [...players.values()]) if (o.room === 'biz' && o.city === p.city && o.bizLot === id) { moveNow(o, 'street', l.door.x, l.door.z, p.city); notice(o, 'The business was sold. You were shown out.'); }
    notice(p, `You sold the lot${rec.biz ? ' and its business' : ''} for ₦${back.toLocaleString('en-US')}.`);
    broadcastLots(p.city);
    sendBiz(p, id);
  });
  socket.on('bizBuild', (req) => {
    if (!req || typeof req !== 'object' || !isKind(req.kind) || !validName(req.name)) return notice(p, 'Pick a kind of business and a name (3 to 20 letters or numbers).');
    const l = lotNear(p, req.id, true);
    if (!l) return;
    const rec = LOTS[p.city].get(req.id);
    if (!rec || rec.owner !== p.userId) return notice(p, 'That is not your lot.');
    if (rec.biz) return notice(p, 'There is already a business here.');
    if (rec.house && rec.house.cfg) return notice(p, 'There is a house on this lot. Demolish it first.');
    const K = KINDS[req.kind];
    if (p.cash < K.build) return notice(p, `A ${K.label} costs ₦${K.build.toLocaleString('en-US')} to build.`);
    p.cash -= K.build;
    rec.biz = newBiz(req.kind, req.name, Date.now());
    saveLot(p.city, req.id);
    notice(p, `${rec.biz.name} is built. Order some stock so you can open.`);
    broadcastLots(p.city);
    sendBiz(p, req.id);
  });
  const myBiz = (id) => {
    const l = lotNear(p, id);
    if (!l) return null;
    const rec = LOTS[p.city].get(id);
    if (!rec || opId(rec) !== p.userId || !rec.biz) { notice(p, rec && rec.lease && rec.owner === p.userId ? `It is rented to ${rec.lease.tenantName} right now.` : 'You do not run a business here.'); return null; }
    return rec;
  };
  socket.on('bizStock', (req) => {
    if (!req || typeof req !== 'object') return;
    const rec = myBiz(req.id);
    if (!rec) return;
    const r = buyStock(rec.biz, Number(req.n), p.cash);
    if (!r.ok) return notice(p, r.why);
    p.cash -= r.cost;
    rec.biz.stock += r.n;
    saveLot(p.city, req.id);
    notice(p, `Ordered ${r.n} for ₦${r.cost.toLocaleString('en-US')}.`);
    broadcastLots(p.city);
    sendBiz(p, req.id);
  });
  socket.on('bizDuty', (req) => {
    if (!req || typeof req !== 'object' || typeof req.duty !== 'string') return;
    if (!allow(p.socialTimes, 12, 10000)) return;
    const rec = myBiz(req.id);
    if (!rec) return;
    const r = doDuty(rec.biz, req.duty, p.cash, bizOpenNow(rec.biz.kind, minuteOfDay()), Date.now());
    if (!r.ok) return notice(p, r.why);
    p.cash -= r.cost;
    notice(p, r.msg);
    progGain(p, 'manage');
    saveLot(p.city, req.id);
    broadcastLots(p.city);
    sendBiz(p, req.id);
  });
  socket.on('bizCollect', (id) => {
    const rec = myBiz(id);
    if (!rec) return;
    const t = Math.round(rec.biz.till);
    if (t <= 0) return notice(p, 'The till is empty.');
    p.cash += t;
    rec.biz.till = 0;
    saveLot(p.city, id);
    notice(p, `You collected ₦${t.toLocaleString('en-US')} from the till.`);
    sendBiz(p, id);
  });
  socket.on('bizHire', (id) => {
    const rec = myBiz(id);
    if (!rec) return;
    const r = bizHire(rec.biz, p.cash);
    if (!r.ok) return notice(p, r.why);
    p.cash -= r.cost;
    rec.biz.staff = (rec.biz.staff || 0) + 1;
    lotsDirty = true;
    notice(p, `You hired a new team member (${rec.biz.staff}). They cost ₦${STAFF_WAGE.toLocaleString('en-US')} an hour, paid from the till.`);
    saveLot(p.city, id);
    refreshInside(p, id);
    sendBiz(p, id);
  });
  socket.on('bizFire', (id) => {
    const rec = myBiz(id);
    if (!rec) return;
    if (!rec.biz.staff) return notice(p, 'You have no staff to let go.');
    rec.biz.staff -= 1;
    if (!rec.biz.staff) rec.biz.owed = 0;
    notice(p, `You let one team member go (${rec.biz.staff} left).`);
    saveLot(p.city, id);
    refreshInside(p, id);
    sendBiz(p, id);
  });
  socket.on('bizUpgrade', (id) => {
    const rec = myBiz(id);
    if (!rec) return;
    if (rec.owner !== p.userId) return notice(p, 'Only the owner can upgrade the building.');
    if (rec.biz.level >= BIZ_MAX_LEVEL) return notice(p, 'It is already at the top level.');
    const cost = UPGRADE_COST[rec.biz.level + 1];
    if (p.cash < cost) return notice(p, `The upgrade costs ₦${cost.toLocaleString('en-US')}.`);
    p.cash -= cost;
    rec.biz.level += 1;
    saveLot(p.city, id);
    notice(p, rec.biz.level >= 4 ? `${rec.biz.name} is now automated. It restocks itself and sends you its profit.` : `${rec.biz.name} is now level ${rec.biz.level}.`);
    broadcastLots(p.city);
    sendBiz(p, id);
  });
  // A customer buys one thing. The money goes into the owner's till.
  socket.on('bizBuy', (id) => {
    const l = lotNear(p, id);
    if (!l) return;
    const rec = LOTS[p.city].get(id);
    if (!rec || !rec.biz) return notice(p, 'There is nothing to buy here.');
    if (opId(rec) === p.userId) return notice(p, 'It is your own shop. Collect from the till instead.');
    const b = rec.biz;
    if (!bizOpenNow(b.kind, minuteOfDay())) return notice(p, `${b.name} is closed.`);
    if (b.stock <= 0) return notice(p, `${b.name} has sold out.`);
    const price = priceOf(b.kind, b.level);
    if (p.cash < price) return notice(p, `That costs ₦${price.toLocaleString('en-US')}.`);
    const now = Date.now();
    if (now - (p.lastBizBuy || 0) < 1000) return;
    p.lastBizBuy = now;
    p.cash -= price;
    b.stock -= 1;
    b.till += price;
    for (const [need, v] of Object.entries(KINDS[b.kind].fx)) p[need] = Math.max(0, Math.min(100, p[need] + v));
    lotsDirty = true;
    notice(p, `You bought a ${KINDS[b.kind].item.toLowerCase()} at ${b.name} for ₦${price.toLocaleString('en-US')}.`);
    if (b.stock <= 0) broadcastLots(p.city);
    sendBiz(p, id);
  });

  // ----- Properties app, and the player land market -----
  const propsOf = () => {
    const out = [];
    for (const c of CITY_IDS) for (const [id, rec] of LOTS[c]) {
      const own = rec.owner === p.userId, rented = Boolean(rec.lease && rec.lease.tenant === p.userId);
      if (!own && !rented) continue;
      const l = CITY_CTX[c].layout.lots[id];
      out.push({ city: c, cityName: CITIES[c].name, id, kind: rec.biz ? rec.biz.kind : (rec.house && rec.house.cfg ? 'house' : null), name: rec.biz ? rec.biz.name : (rec.house && rec.house.cfg ? 'House' : null), level: rec.biz ? rec.biz.level : 0, auto: Boolean(rec.biz && isAuto(rec.biz)), till: rec.biz && !(own && rec.lease) ? Math.round(rec.biz.till) : 0, value: own ? lotWorth(c, l, rec) : 0, ask: own ? rec.ask || 0 : 0, here: c === p.city, rentAsk: own ? rec.rentAsk || 0 : 0, rentedOut: own && rec.lease ? { to: rec.lease.tenantName, perDay: rec.lease.rent, left: Math.max(0, Math.round((rec.lease.until - Date.now()) / 1000)) } : null, rented: rented ? { from: rec.ownerName, perDay: rec.lease.rent, left: Math.max(0, Math.round((rec.lease.until - Date.now()) / 1000)), deposit: rec.lease.deposit } : null });
    }
    return out;
  };
  const sendProps = () => socket.emit('properties', { list: propsOf() });
  socket.on('progClaim', (req) => {
    if (!req || typeof req !== 'object' || !['m', 'a', 'bonus'].includes(req.kind) || (req.kind !== 'bonus' && typeof req.id !== 'string')) return;
    if (!allow(p.socialTimes, 12, 10000)) return;
    progApply(p, progClaim(p.bank.prog, req.kind, req.id, Date.now(), p.name));
    sendProg(p);
    save(p);
  });
  socket.on('deliveryOpen', () => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    if (p.room === 'depot' && !p.deliv && (!p.dOffers || Date.now() - p.dOffersAt > 60000)) {
      const ctx = ctxOf(p), o = ctx.layout.doors.depot;
      const lvl = courierLevel(p.bank.prog.st.deliv);
      p.dOffers = o ? makeOffers(ctx.layout, o, lvl, Math.random, Boolean(activeVehicle(p, 'car')), tierNow(p), careerBonus(tierNow(p))) : [];
      p.dOffersAt = Date.now();
    }
    sendDeliv(p);
  });
  socket.on('deliveryTake', (i) => {
    if (!Number.isInteger(i) || !p.dOffers || !p.dOffers[i]) return;
    if (p.room !== 'depot' || p.trip || jailLeft(p)) return notice(p, 'Take jobs at the Delivery Depot.');
    if (!venueOpen('depot')) return notice(p, closedText('depot'));
    if (p.deliv) return notice(p, 'You already have a delivery.');
    if (p.taxi && p.taxi.job) return notice(p, 'Finish your taxi ride first.');
    if (!(activeVehicle(p, 'car') || activeVehicle(p, 'bike'))) return notice(p, 'You need a bicycle or a car to deliver (one that is not parked). Kanis Motors sells them.');
    const o = p.dOffers[i];
    if (DELIV_KIND[o.kind].car && !Boolean(activeVehicle(p, 'car'))) return notice(p, 'That load needs a car.');
    p.dOffers = null;
    p.deliv = { ...o, stage: 'pickup', city: p.city, endsAt: Date.now() + (o.limit + 15) * 1000 };   // +15 s to walk out and get in your vehicle
    notice(p, `Job taken: pick up at ${pointName(p, o.pick)}. Go outside and drive.`);
    sendDeliv(p);
  });
  if (process.env.DELIV_TEST_TP) socket.on('delivTp', () => { const tj = p.deliv || (p.taxi && p.taxi.job); if (tj) { const t = tj.stage === 'pickup' ? tj.pick : tj.drop; p.x = p.tx = t.x; p.z = p.tz = t.z; if (p.drive) { p.drive.x = t.x; p.drive.z = t.z; } } });   // tests only
  socket.on('taxiOpen', () => { if (allow(p.socialTimes, 12, 10000)) sendTaxi(p); });
  socket.on('taxiDuty', (on) => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    const t = taxiState(p);
    if (on) {
      if (!Boolean(activeVehicle(p, 'car'))) return notice(p, 'You need your own car to drive a taxi. Kanis Motors sells them.');
      if (jailLeft(p)) return;
      t.on = true; t.city = p.city; t.nextAt = Date.now() + 3000;
      notice(p, 'You are on duty. Drive around and requests will come in.');
    } else { t.on = false; t.req = null; t.job = null; }
    sendTaxi(p);
  });
  socket.on('taxiAccept', () => {
    const t = taxiState(p), r = t.req;
    if (!t.on || !r || t.job) return;
    if (Date.now() > r.expires) { t.req = null; return sendTaxi(p); }
    if (p.deliv) return notice(p, 'Finish your delivery first.');
    const fare = fareOf(p, r);
    t.job = { ...r, fare, stage: 'pickup', endsAt: Date.now() + r.pickLimit * 1000 };
    t.req = null;
    notice(p, `Pick up ${r.name} at ${pointName(p, r.pick)}.`);
    sendTaxi(p);
  });
  socket.on('taxiDecline', () => { const t = taxiState(p); if (t.req) { t.req = null; t.nextAt = Date.now() + 5000; sendTaxi(p); } });
  socket.on('taxiCancel', () => { const t = taxiState(p); if (t.job) taxiEnd(p, 'Ride cancelled.'); });
  socket.on('specialOpen', () => { if (allow(p.socialTimes, 12, 10000)) sendSpecial(p); });
  socket.on('rallyJoin', () => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    const sp = world.special;
    if (!sp || sp.id !== 'rally') return notice(p, 'There is no rally right now.');
    if (!Boolean(activeVehicle(p, 'car'))) return notice(p, 'You need your own car for the rally.');
    if (p.rally && p.rally.city === p.city && !p.rally.done) return;
    if (p.rally && p.rally.done) return notice(p, 'You already finished this rally.');
    p.rally = { city: p.city, idx: 0, startAt: Date.now(), done: false, ms: 0 };
    notice(p, 'Rally started! Get in your car and drive through the checkpoints.');
    sendSpecial(p);
  });
  socket.on('shopBuy', (id) => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    const it = typeof id === 'string' ? SHOP_ITEM[id] : null, pr = p.bank.prog;
    if (!it) return;
    if (it.badge && pr.bd.includes(it.badge)) return notice(p, 'You already own that badge.');
    if (pr.tok < it.cost) return notice(p, `You need ${it.cost} tokens. You have ${pr.tok}.`);
    pr.tok -= it.cost;
    if (it.badge) { pr.bd.push(it.badge); notice(p, `You got the ${it.badge} badge!`); }
    else if (it.id === 'refill') { p.food = p.energy = p.fun = p.social = p.clean = p.toilet = 100; notice(p, 'You feel fully recharged.'); }
    else if (it.id === 'cash') { p.cash += 60000; notice(p, '₦60,000 added to your cash.'); }
    else if (it.id === 'xp') { pr.xp += 500; notice(p, 'You read the mentor book: +500 XP.'); }
    p.progDirty = true; save(p); sendSpecial(p);
  });
  if (process.env.SPECIAL_TEST) {
    socket.on('specialTp', () => { const sp = world.special; if (!sp) return; const c = sp.cities[p.city]; const t = sp.id === 'hunt' ? c.chests.find((x) => !x.got) : (myRally(p) ? c.cps[myRally(p).idx] : null); if (t) { p.x = p.tx = t.x; p.z = p.tz = t.z; if (p.drive) { p.drive.x = t.x; p.drive.z = t.z; } } });
    socket.on('specialStart', (id) => startSpecial(id));
  }
  socket.on('loveOpen', () => { if (allow(p.socialTimes, 12, 10000)) sendLove(p); });
  socket.on('loveAsk', (req) => {
    if (!req || typeof req.name !== 'string' || !['date', 'marry'].includes(req.kind)) return;
    if (!allow(p.socialTimes, 12, 10000)) return;
    const t = [...players.values()].find((o) => o.name === req.name);
    if (!t || t === p) return notice(p, 'That player must be online.');
    if (!isFriend(p.userId, t.userId)) return notice(p, 'You can only date a friend.');
    const mine = coupleRow(p.userId), theirs = coupleRow(t.userId);
    if (req.kind === 'date') {
      if (mine) return notice(p, 'You are already in a relationship.');
      if (theirs) return notice(p, `${t.name} is already in a relationship.`);
    } else {
      if (!mine || partnerId(mine, p.userId) !== t.userId) return notice(p, 'You can only propose to your partner.');
      if (mine.status === 'married') return notice(p, 'You are already married.');
      if (!canMarry(mine, Date.now())) return notice(p, 'You need more love and more time together first. Check the Love app.');
      if (p.cash < RING) return notice(p, `A ring costs ₦${RING.toLocaleString('en-NG')}.`);
    }
    t.loveAskIn = { from: p.userId, name: p.name, kind: req.kind, at: Date.now() };
    notice(t, req.kind === 'date' ? `${p.name} asked you out! Open the Love app to answer.` : `${p.name} is proposing to you! Open the Love app to answer.`);
    notice(p, `You asked ${t.name}. Waiting for their answer.`);
    sendLove(t);
  });
  socket.on('loveReply', (req) => {
    if (!req || typeof req.yes !== 'boolean') return;
    const a = p.loveAskIn;
    p.loveAskIn = null;
    if (!a || Date.now() - a.at > ASK_SECONDS * 1000) return sendLove(p);
    const t = [...players.values()].find((o) => o.userId === a.from);
    if (!t) { notice(p, 'They went offline.'); return sendLove(p); }
    if (!req.yes) { notice(t, `${p.name} said no.`); notice(p, 'You said no.'); return sendLove(p); }
    const now = Date.now();
    if (a.kind === 'date') {
      if (coupleRow(p.userId) || coupleRow(t.userId)) { notice(p, 'One of you is already taken.'); return sendLove(p); }
      const lo = Math.min(p.userId, t.userId), hi = Math.max(p.userId, t.userId);
      q.coupleSet.run(lo, hi, 'dating', 5, now, 0);
      notice(p, `You and ${t.name} are now dating! ❤️`); notice(t, `${p.name} said yes! You are now dating ❤️`);
      progGain(p, 'love'); progGain(t, 'love');
    } else {
      const c = coupleRow(p.userId);
      if (!c || partnerId(c, p.userId) !== t.userId || !canMarry(c, now)) { notice(p, 'That is no longer possible.'); return sendLove(p); }
      if (t.cash < RING) { notice(t, 'You can no longer afford the ring.'); notice(p, 'They could not afford the ring.'); return sendLove(p); }
      t.cash -= RING; t.cash += WEDDING_GIFT; p.cash += WEDDING_GIFT;
      q.coupleSet.run(c.a, c.b, 'married', c.love, c.at, c.last_date);
      notice(p, `💍 You married ${t.name}! +₦${WEDDING_GIFT.toLocaleString('en-NG')} wedding gift.`); notice(t, `💍 You married ${p.name}! +₦${WEDDING_GIFT.toLocaleString('en-NG')} wedding gift.`);
      progGain(p, 'wed'); progGain(t, 'wed'); save(t);
    }
    save(p); loveBoth(p, t);
  });
  socket.on('dateNight', () => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    const c = coupleRow(p.userId);
    if (!c) return notice(p, 'You are not in a relationship.');
    const t = [...players.values()].find((o) => o.userId === partnerId(c, p.userId));
    if (!t) return notice(p, 'Your partner must be online.');
    if (spaceOf(t) !== spaceOf(p) || p.trip || t.trip || (p.room === 'street' && Math.hypot(p.x - t.x, p.z - t.z) > 40)) return notice(p, 'You must both be in the same place, close together.');
    const now = Date.now(), wait = coupleView(c, now).dateWait;
    if (wait > 0) return notice(p, `You can go on another date night in ${wait >= 60 ? Math.ceil(wait / 60) + ' min' : wait + ' s'}.`);
    if (p.cash < DATE_COST) return notice(p, `A date night costs ₦${DATE_COST.toLocaleString('en-NG')}.`);
    p.cash -= DATE_COST;
    for (const x of [p, t]) { for (const [k, v] of Object.entries(DATE_FX)) x[k] = Math.min(100, x[k] + v); progGain(x, 'date'); notice(x, `❤️ Date night with ${x === p ? t.name : p.name}! Fun and social up. Love +${DATE_LOVE}.`); }
    q.coupleSet.run(c.a, c.b, c.status, Math.min(100, c.love + DATE_LOVE), c.at, now);
    save(p); save(t); loveBoth(p, t);
  });
  socket.on('loveEnd', () => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    const c = coupleRow(p.userId);
    if (!c) return;
    const fee = c.status === 'married' ? DIVORCE_FEE : 0;
    if (p.cash < fee) return notice(p, `A divorce costs ₦${fee.toLocaleString('en-NG')}.`);
    p.cash -= fee;
    q.coupleDel.run(c.a, c.b);
    const t = liveUser(partnerId(c, p.userId));
    notice(p, c.status === 'married' ? 'You are divorced.' : 'You broke up.');
    if (t) notice(t, `${p.name} ended the relationship.`);
    save(p); sendLove(p); if (t) sendLove(t);
  });
  socket.on('partiesOpen', () => { if (allow(p.socialTimes, 12, 10000)) sendParties(p); });
  socket.on('partyStart', () => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    if (p.room !== 'street' || p.trip || p.drive || jailLeft(p)) return notice(p, 'Go out on the street (on foot) to throw a party.');
    if (PARTIES.has(p.userId)) return notice(p, 'You are already hosting a party.');
    const wait = Math.ceil(((p.partyLast || 0) + PARTY_COOLDOWN_MS - Date.now()) / 1000);
    if (wait > 0) return notice(p, `You can host another party in ${wait >= 60 ? Math.ceil(wait / 60) + ' min' : wait + ' s'}.`);
    if (p.cash < PARTY_COST) return notice(p, `A party costs ₦${PARTY_COST.toLocaleString('en-NG')}.`);
    p.cash -= PARTY_COST; p.partyLast = Date.now();
    PARTIES.set(p.userId, { hostId: p.userId, host: p.name, city: p.city, x: p.x, z: p.z, name: PARTY_NAMES[Math.floor(Math.random() * PARTY_NAMES.length)], endsAt: Date.now() + PARTY_SECONDS * 1000, guests: new Set() });
    progGain(p, 'party'); progGain(p, 'host');
    notice(p, `🎉 Your party has started! Guests nearby get fun and social, and you earn ₦${GUEST_PAY.toLocaleString('en-NG')} per guest.`);
    for (const o of players.values()) if (o !== p && o.city === p.city) notice(o, `🎉 ${p.name} is throwing a party! Open the Party app.`);
    save(p); sendPartiesCity(p.city);
  });
  // ----- Recreation -----
  const recBusy = () => p.room !== 'street' || p.trip || p.drive || jailLeft(p);
  socket.on('recOpen', () => { if (allow(p.socialTimes, 20, 10000)) sendRec(p); });
  socket.on('recStart', (req) => {
    if (!allow(p.socialTimes, 20, 10000)) return;
    const kind = req && req.kind;
    if (!REC.isSpot(kind)) return;
    if (p.rec) return notice(p, 'Finish or stop what you are doing first.');
    if (recBusy()) return notice(p, 'Go out on the street (on foot) to use a fun spot.');
    if (!recSpot(p, kind)) return notice(p, `Walk up to the ${REC.SPOTS[kind].title.toLowerCase()} first. Use "Show me where".`);
    const fee = REC.SPOTS[kind].fee;
    if (kind === 'football') { const w = Math.ceil(((p.recFb || 0) + REC.KICK_COOLDOWN_MS - Date.now()) / 1000); if (w > 0) return notice(p, `The keeper needs a break. Again in ${w} s.`); }
    if (kind !== 'fish' && p.cash < fee) return notice(p, `That costs ₦${fee.toLocaleString('en-NG')}.`);
    const now = Date.now();
    const base = { kind, city: p.city };
    if (kind !== 'fish') p.cash -= fee;
    if (kind === 'swim') p.rec = { ...base, endsAt: now + REC.SWIM_MS, total: REC.SWIM_MS };
    else if (kind === 'cinema') p.rec = { ...base, endsAt: now + REC.CINEMA_MS, total: REC.CINEMA_MS };
    else if (kind === 'fish') p.rec = { ...base, state: 'idle', catches: 0, earned: 0, last: '' };
    else if (kind === 'dance') p.rec = { ...base, t0: now + 400, taps: [], lastTap: 0 };
    else if (kind === 'football') p.rec = { ...base, left: REC.KICKS, goals: 0, last: '' };
    sendRec(p);
  });
  socket.on('recCast', () => {
    const r = p.rec;
    if (!r || r.kind !== 'fish' || r.state !== 'idle' || !allow(p.socialTimes, 30, 10000)) return;
    const fee = REC.SPOTS.fish.fee;
    if (p.cash < fee) return notice(p, `Bait costs ₦${fee.toLocaleString('en-NG')}.`);
    p.cash -= fee;
    r.state = 'wait'; r.castAt = Date.now(); r.biteAt = REC.biteIn(Math.random); r.last = '';
    sendRec(p);
  });
  socket.on('recReel', () => {
    const r = p.rec;
    if (!r || r.kind !== 'fish' || (r.state !== 'wait' && r.state !== 'bite')) return;
    const res = REC.reel(Date.now() - r.castAt, r.biteAt);
    r.state = 'idle';
    if (res === 'early') r.last = 'Too early! You scared the fish away.';
    else if (res === 'late') r.last = 'Too slow. It got away.';
    else {
      const f = REC.rollFish(Math.random);
      const got = recPay(p, f.value);
      r.catches++; r.earned += got;
      r.last = got < f.value ? `You caught a ${f.name} worth ₦${f.value.toLocaleString('en-NG')}, but the market only took ₦${got.toLocaleString('en-NG')} this hour.` : `You caught a ${f.name}! Sold for ₦${got.toLocaleString('en-NG')}.`;
      recNeed(p, { fun: 6 });
      progGain(p, 'fish'); progGain(p, 'xp', f.xp);
      if (r.catches % 3 === 1) progGain(p, 'rec');
      save(p);
    }
    sendRec(p);
  });
  socket.on('recTap', () => {
    const r = p.rec;
    if (!r || r.kind !== 'dance') return;
    const now = Date.now();
    if (now - r.lastTap < REC.TAP_GAP_MS || r.taps.length >= 24) return;
    r.lastTap = now;
    r.taps.push(now - r.t0);
  });
  socket.on('recKick', (dir) => {
    const r = p.rec;
    if (!r || r.kind !== 'football' || r.left <= 0 || !REC.isDir(dir) || !allow(p.socialTimes, 30, 10000)) return;
    const k = REC.kick(dir, Math.random);
    r.left--;
    recNeed(p, REC.kickFx);
    let got = 0;
    if (k.goal) { r.goals++; got = recPay(p, REC.GOAL_PAY); progGain(p, 'goal'); }
    r.last = k.wide ? 'Wide! Off the post.' : k.goal ? `GOAL!${got ? ` +₦${got.toLocaleString('en-NG')}` : ''}` : 'Saved by the keeper.';
    p.socket.emit('recKickResult', { dir, keeper: k.keeper, wide: k.wide, goal: k.goal });
    if (r.left <= 0) {
      p.recFb = Date.now();
      progGain(p, 'rec'); progGain(p, 'xp', 10 + r.goals * 5);
      notice(p, `⚽ Full time: ${r.goals} goal${r.goals === 1 ? '' : 's'} from ${REC.KICKS} kicks.`);
      save(p);
      p.rec = null;
    }
    sendRec(p);
  });
  socket.on('recStop', () => { if (p.rec) recEnd(p, p.rec.kind === 'fish' ? `You packed up. ${p.rec.catches} fish caught, ₦${p.rec.earned.toLocaleString('en-NG')} earned.` : 'You stopped. No refund for the fee.'); });
  if (process.env.REC_TEST) socket.on('recTp', (i) => { const t = spotsOf(p.city)[Number(i) || 0]; if (t) { p.x = p.tx = t.x; p.z = p.tz = t.z; } });
  socket.on('partyEnd', () => { const x = PARTIES.get(p.userId); if (x) { x.endsAt = 0; } });
  socket.on('boardsOpen', () => { if (allow(p.socialTimes, 6, 10000)) p.socket.emit('boards', boardsFor(p)); });
  socket.on('voiceOn', (on) => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    p.voiceOn = on === true; p.voiceSig = ''; p.voiceSet = new Set();
    if (p.voiceOn) socket.emit('voiceCfg', { ice: VOICE_ICE, me: p.userId });
    else { if (p.call) { const c = liveUser(p.call); p.call = null; if (c) { c.call = null; sendCall(c); } } socket.emit('voicePeers', { peers: [] }); sendCall(p); }
  });
  socket.on('voiceSignal', (req) => {
    if (!req || !Number.isInteger(req.to) || !okSignal(req.data) || !p.voiceOn || !(p.voiceSet && p.voiceSet.has(req.to))) return;
    if (!allow(p.voiceSigTimes || (p.voiceSigTimes = []), 120, 5000)) return;
    const o = liveUser(req.to);
    if (!o || !o.voiceOn || voiceMuted(p, o)) return;
    o.socket.emit('voiceSignal', { from: p.userId, data: req.data });
  });
  socket.on('callStart', (name) => {
    if (typeof name !== 'string' || !allow(p.socialTimes, 12, 10000)) return;
    const t = [...players.values()].find((o) => o.name === name);
    if (!t || t === p) return notice(p, 'That player must be online.');
    if (!isFriend(p.userId, t.userId)) return notice(p, 'You can only call friends.');
    if (voiceMuted(p, t)) return notice(p, 'You cannot call that player.');
    if (p.call) return notice(p, 'You are already on a call.');
    if (t.call) return notice(p, `${t.name} is on another call.`);
    t.callIn = { from: p.userId, name: p.name, at: Date.now() };
    notice(p, `Calling ${t.name}…`); notice(t, `📞 ${p.name} is calling you!`);
    sendCall(t);
  });
  socket.on('callAnswer', (yes) => {
    const a = p.callIn; p.callIn = null;
    if (!a || Date.now() - a.at > CALL_RING_SECONDS * 1000) return sendCall(p);
    const t = liveUser(a.from);
    if (!t) { notice(p, 'They hung up.'); return sendCall(p); }
    if (yes !== true) { notice(t, `${p.name} declined your call.`); return sendCall(p); }
    if (p.call || t.call) { notice(p, 'One of you is already on a call.'); return sendCall(p); }
    p.call = t.userId; t.call = p.userId;
    notice(p, `On a call with ${t.name}.`); notice(t, `${p.name} picked up.`);
    sendCall(p); sendCall(t);
  });
  socket.on('callEnd', () => {
    const t = p.call ? liveUser(p.call) : null;
    p.call = null; if (t) { t.call = null; notice(t, `${p.name} ended the call.`); sendCall(t); }
    sendCall(p);
  });
  socket.on('garageOpen', () => { if (allow(p.socialTimes, 20, 10000)) sendGarage(p); });
  if (process.env.GARAGE_TEST) socket.on('garageTp', (w) => { const t = w === 'home' ? homeDoorOf(p) : lotsOf(p.city)[Number(w) || 0]; if (t) { p.x = p.tx = t.x; p.z = p.tz = t.z; } });
  socket.on('vehicleUpgrade', (req) => {
    if (!req || typeof req.id !== 'string' || typeof req.cat !== 'string' || !allow(p.socialTimes, 20, 10000)) return;
    if (!p.vehicles.includes(req.id) || !Object.hasOwn(VEHICLES, req.id) || !UP_IDS.includes(req.cat)) return;
    if (p.drive) return notice(p, 'Park your vehicle first.');
    const up = upOf(p.garage, req.id), lv = up[req.cat];
    if (lv >= UP_MAX) return notice(p, 'That upgrade is already at the top level.');
    const cost = upgradeCost(VEHICLES[req.id].cost, req.cat, lv + 1);
    if (p.cash < cost) return notice(p, `That upgrade costs ₦${cost.toLocaleString('en-NG')}.`);
    p.cash -= cost; addFlow(p.bank, cost);
    p.garage.u[req.id] = { ...up, [req.cat]: lv + 1 };
    progGain(p, 'upgrade');
    notice(p, `${UPGRADES[req.cat].label} level ${lv + 1} fitted to your ${VEHICLES[req.id].label}.`);
    save(p); sendGarage(p);
  });
  socket.on('garageBuild', () => {
    if (!allow(p.socialTimes, 12, 10000)) return;
    if (p.garage.g) return notice(p, 'You already have a garage.');
    const cost = ownsHouse(p.userId) ? 0 : GARAGE_COST;
    if (p.cash < cost) return notice(p, `A private garage costs ₦${GARAGE_COST.toLocaleString('en-NG')} (free if you own a built house).`);
    p.cash -= cost; p.garage.g = true;
    notice(p, `Your private garage is built. It holds ${GARAGE_SLOTS} vehicles. Park next to your front door.`);
    save(p); sendGarage(p);
  });
  socket.on('garagePark', (id) => {
    if (!allow(p.socialTimes, 20, 10000) || typeof id !== 'string' || !p.vehicles.includes(id) || !Object.hasOwn(VEHICLES, id)) return;
    if (isParked(p.garage, id)) return notice(p, 'That vehicle is already parked.');
    if (p.room !== 'street' || p.trip) return notice(p, 'Go out on the street to park.');
    const z = zoneOfPlayer(p);
    if (!z) return notice(p, 'You must be inside your garage area or a car park. See the Garage app.');
    if (p.drive && Math.abs(p.drive.v) > 3) return notice(p, 'Slow down before you park.');
    if (p.drive && activeVehicle(p, p.drive.kind) !== id) return notice(p, 'Get out of your vehicle first.');
    if (z.at === 'home') {
      if (parkedIn(p.garage, 'home', p.homeCity).length >= GARAGE_SLOTS) return notice(p, 'Your garage is full.');
    } else {
      if (parkedIn(p.garage, 'lots', p.city).length >= LOT_SLOTS) return notice(p, `You can keep ${LOT_SLOTS} vehicles in car parks.`);
      if (p.cash < LOT_FEE) return notice(p, `Parking costs ₦${LOT_FEE.toLocaleString('en-NG')}.`);
      p.cash -= LOT_FEE;
    }
    if (p.drive) stopDriving(p);
    p.garage.v[id] = { at: z.at, city: p.city };
    notice(p, `${VEHICLES[id].label} parked at ${z.name}.`);
    save(p); sendVeh(p);
  });
  socket.on('garageTake', (id) => {
    if (!allow(p.socialTimes, 20, 10000) || typeof id !== 'string') return;
    const s = p.garage.v[id];
    if (!s || !p.vehicles.includes(id)) return;
    if (p.room !== 'street' || p.trip) return notice(p, 'Go out on the street first.');
    const z = zoneOfPlayer(p);
    if (!z || z.at !== s.at || s.city !== p.city) return notice(p, 'Go to where it is parked to take it out.');
    delete p.garage.v[id];
    p.vehicles = p.vehicles.filter((x) => x !== id).concat(id);
    notice(p, `You took out your ${VEHICLES[id].label}.`);
    save(p); sendVeh(p);
  });
  socket.on('garageValet', (id) => {
    if (!allow(p.socialTimes, 20, 10000) || typeof id !== 'string') return;
    const s = p.garage.v[id];
    if (!s || !p.vehicles.includes(id)) return;
    if (s.city !== p.city) return notice(p, `It is parked in ${CITIES[s.city] ? CITIES[s.city].name : 'another city'}. Go there first.`);
    if (p.cash < VALET_FEE) return notice(p, `A valet costs ₦${VALET_FEE.toLocaleString('en-NG')}.`);
    p.cash -= VALET_FEE; delete p.garage.v[id];
    p.vehicles = p.vehicles.filter((x) => x !== id).concat(id);
    notice(p, `The valet brought your ${VEHICLES[id].label}.`);
    save(p); sendVeh(p);
  });
  if (process.env.RACE_TEST) socket.on('trialTp', (w) => { const t = p.trial; if (!t) return; const g = w === 'start' ? t.route.start : t.route.cps[t.idx]; p.x = p.tx = g.x; p.z = p.tz = g.z; if (p.drive) { p.drive.x = g.x; p.drive.z = g.z; } });
  if (process.env.RACE_TEST) socket.on('raceTp', (w) => { const r = raceOf(p); if (!r) return; const t = w === 'start' ? r.route.start : targetOf(r, r.entries.get(p.userId).idx); p.x = p.tx = t.x; p.z = p.tz = t.z; if (p.drive) { p.drive.x = t.x; p.drive.z = t.z; } });
  socket.on('raceOpen', () => { if (allow(p.socialTimes, 20, 10000)) sendRace(p); });
  socket.on('trialStart', (req) => {
    if (!req || typeof req.id !== 'string' || !allow(p.socialTimes, 8, 10000)) return;
    const c = COURSE_BY_ID.get(req.id); if (!c) return;
    if (p.trial) return notice(p, 'You are already on a time trial.');
    if (raceOf(p)) return notice(p, 'Finish or leave your race first.');
    if (jailLeft(p)) return;
    if (p.room !== 'street' || p.trip || p.deliv) return notice(p, 'Go out on the street, in your vehicle, to start a time trial.');
    const el = raceEligible(p, 'any'); if (!el.ok) return notice(p, el.why);
    const route = courseRoute(ctxOf(p).layout, p.city, c); if (!route) return notice(p, 'This city has no room for that course.');
    const d = Math.hypot(p.x - route.start.x, p.z - route.start.z);
    if (d > START_RADIUS) return notice(p, `Drive to the start line first (a pillar marks it). You are ${Math.round(d)} m away.`);
    p.trial = { id: c.id, city: p.city, route, pars: parsOf(route), state: 'countdown', goAt: Date.now() + COUNTDOWN_SECONDS * 1000, idx: 0, lastAt: 0 };
    notice(p, `⏱ ${c.name}: starts in ${COUNTDOWN_SECONDS} seconds. Get in your vehicle.`); sendRace(p);
  });
  socket.on('trialCancel', () => { if (p.trial && allow(p.socialTimes, 10, 10000)) trialEnd(p, 'Time trial cancelled.'); });
  socket.on('raceCreate', (req) => {
    if (!allow(p.socialTimes, 8, 10000)) return;
    if (p.trial) return notice(p, 'Finish your time trial first.');
    if (raceOf(p)) return notice(p, 'You are already in a race.');
    if (jailLeft(p)) return;
    const c = checkConfig(req, p.cash);
    if (!c.ok) return notice(p, c.why);
    const el = raceEligible(p, c.cfg.cls);
    if (!el.ok) return notice(p, el.why);
    const route = makeRoute(ctxOf(p).layout, c.cfg.format, Math.random);
    if (!route) return notice(p, 'Could not find a route in this city.');
    const id = 'r' + (++raceSeq) + '-' + Date.now().toString(36);
    const r = { id, city: p.city, creatorId: p.userId, creatorName: p.name, name: c.cfg.name, format: c.cfg.format, laps: c.cfg.laps, max: c.cfg.max, minEntry: c.cfg.minEntry, split: c.cfg.split, cls: c.cfg.cls, vis: c.cfg.vis, code: String(1000 + Math.floor(Math.random() * 9000)), route, entries: new Map(), state: 'open', openedAt: Date.now(), goAt: 0, endsAt: 0, firstAt: 0, results: [] };
    p.cash -= c.cfg.stake;
    r.entries.set(p.userId, { name: p.name, stake: c.cfg.stake, idx: 0, done: false, ms: 0, lastAt: 0 });
    q.escrowSet.run(id, p.userId, c.cfg.stake);
    RACES.set(id, r);
    notice(p, `Race "${r.name}" is open. Your ₦${c.cfg.stake.toLocaleString('en-NG')} stake is held until the race ends.`);
    save(p); sendRaceCity(p.city);
  });
  socket.on('raceJoin', (req) => {
    if (!req || typeof req.id !== 'string' || !allow(p.socialTimes, 10, 10000)) return;
    const r = RACES.get(req.id) || [...RACES.values()].find((x) => x.vis === 'private' && x.city === p.city && x.code === String(req.code || '') && x.state === 'open');
    if (p.trial) return notice(p, 'Finish your time trial first.');
    if (!r || r.state !== 'open') return notice(p, 'That race is not open.');
    if (raceOf(p)) return notice(p, 'You are already in a race.');
    if (r.city !== p.city) return notice(p, 'That race is in another city.');
    if (r.vis === 'private' && String(req.code || '') !== r.code) return notice(p, 'Wrong race code.');
    if (r.entries.size >= r.max) return notice(p, 'That race is full.');
    const stake = Math.floor(Number(req.stake));
    if (!(stake >= r.minEntry)) return notice(p, `You must stake at least ₦${r.minEntry.toLocaleString('en-NG')}.`);
    if (stake > p.cash) return notice(p, 'You do not have enough cash for that stake.');
    const el = raceEligible(p, r.cls);
    if (!el.ok) return notice(p, el.why);
    p.cash -= stake;
    r.entries.set(p.userId, { name: p.name, stake, idx: 0, done: false, ms: 0, lastAt: 0 });
    q.escrowSet.run(r.id, p.userId, stake);
    raceNote(r, `${p.name} joined with a ₦${stake.toLocaleString('en-NG')} stake. Pool: ₦${racePool(r).toLocaleString('en-NG')}.`);
    save(p); sendRaceCity(p.city);
  });
  socket.on('raceRaise', (add) => {
    const r = raceOf(p), a = Math.floor(Number(add));
    if (!r || r.state !== 'open' || !(a > 0) || !allow(p.socialTimes, 10, 10000)) return;
    if (a > p.cash) return notice(p, 'You do not have enough cash.');
    const e = r.entries.get(p.userId);
    p.cash -= a; e.stake += a; q.escrowSet.run(r.id, p.userId, e.stake);
    notice(p, `Your stake is now ₦${e.stake.toLocaleString('en-NG')}. A bigger stake adds to the pool and gives a little extra race XP, but not a bigger share of the prize.`);
    save(p); sendRaceCity(p.city);
  });
  socket.on('raceLeave', () => {
    const r = raceOf(p);
    if (!r || r.state !== 'open') return notice(p, 'You can only leave before the race starts.');
    if (r.creatorId === p.userId) return raceCancel(r, 'The creator cancelled the race.');
    raceRefundOne(r, p.userId, 'You left the race. Your stake was refunded.'); sendRaceCity(p.city);
  });
  socket.on('raceStart', () => {
    const r = raceOf(p);
    if (!r || r.state !== 'open' || r.creatorId !== p.userId) return;
    if (r.entries.size < 2) return notice(p, 'You need at least 2 racers. If nobody joins, cancel and your stake comes back.');
    const away = [...r.entries.keys()].filter((id) => { const d = raceDist(r, liveUser(id)); return d < 0 || d > START_RADIUS; }).map((id) => r.entries.get(id).name);
    if (away.length) return notice(p, `Everyone must be within ${START_RADIUS} m of the start line. Waiting for: ${away.join(', ')}.`);
    r.state = 'countdown'; r.goAt = Date.now() + COUNTDOWN_SECONDS * 1000;
    raceNote(r, `The race starts in ${COUNTDOWN_SECONDS} seconds! Get in your vehicle.`);
    sendRaceCity(p.city);
  });
  socket.on('deliveryCancel', () => { if (p.deliv) delivFinish(p, 'Delivery cancelled.'); });
  socket.on('progOpen', () => { if (allow(p.socialTimes, 12, 10000)) sendProg(p); });
  socket.on('propsOpen', sendProps);
  socket.on('propGo', (req) => {
    if (!req || typeof req !== 'object' || !CITY_CTX[req.city]) return;
    const rec = LOTS[req.city].get(req.id);
    if (!rec || (rec.owner !== p.userId && !(rec.lease && rec.lease.tenant === p.userId))) return notice(p, 'That is not your property.');
    if (p.trip || p.drive || jailLeft(p) || p.shift) return notice(p, 'Not right now.');
    if (req.city !== p.city) return notice(p, `That property is in ${CITIES[req.city].name}. Travel there first.`);
    const l = CITY_CTX[req.city].layout.lots[req.id];
    if (p.frozenUntil && Date.now() < p.frozenUntil) return;
    if (p.room !== 'street') moveNow(p, 'street', l.door.x, l.door.z + 1.5);
    else {
      if (p.lying) getUp(p);
      p.sitTo = null; p.sit = false; p.auto = null;
      p.tx = l.door.x; p.tz = l.door.z + 1.5; p.run = false; p.path = null;
      const b = boundsOf('street', p.city);
      const path = findPath((x, z) => ctxOf(p).walls.blocked(x, z), { x: p.x, z: p.z }, { x: p.tx, z: p.tz }, pathBox(p, b, true, p.tx, p.tz));
      if (path && path.length) { p.path = path; p.pathKey = `${p.tx},${p.tz}`; }
    }
    notice(p, `Heading to ${rec.biz ? rec.biz.name : 'your lot'}.`);
  });
  // Put a lot up for sale to other players (ask 0 takes it off the market). Must be standing at it.
  socket.on('lotAsk', (req) => {
    if (!req || typeof req !== 'object') return;
    const l = lotNear(p, req.id, true);
    if (!l) return;
    const rec = LOTS[p.city].get(req.id);
    if (!rec || rec.owner !== p.userId) return notice(p, 'That is not your lot.');
    if (rec.lease || rec.rentAsk) return notice(p, 'Take it off the rental list and wait for any lease to end first.');
    const ask = Math.round(Number(req.ask));
    if (!ask) { rec.ask = 0; saveLot(p.city, req.id); broadcastLots(p.city); sendBiz(p, req.id); return notice(p, 'Taken off the market.'); }
    const worth = lotWorth(p.city, l, rec);
    if (!isAsk(ask, worth)) return notice(p, `Ask between ₦${Math.ceil(worth * 0.3).toLocaleString('en-US')} and ₦${(worth * 20).toLocaleString('en-US')}.`);
    rec.ask = ask;
    saveLot(p.city, req.id);
    notice(p, `Listed for ₦${ask.toLocaleString('en-US')}. You get ₦${marketNet(ask).toLocaleString('en-US')} after the ${Math.round(MARKET_FEE * 100)}% fee.`);
    broadcastLots(p.city);
    sendBiz(p, req.id);
  });
  socket.on('marketOpen', () => {
    const out = [];
    for (const c of CITY_IDS) for (const [id, rec] of LOTS[c]) {
      if (!rec.ask || rec.owner === p.userId || rec.lease) continue;
      out.push({ city: c, cityName: CITIES[c].name, id, seller: rec.ownerName, ask: rec.ask, kind: rec.biz ? rec.biz.kind : (rec.house && rec.house.cfg ? 'house' : null), name: rec.biz ? rec.biz.name : (rec.house && rec.house.cfg ? 'House' : null), level: rec.biz ? rec.biz.level : 0, auto: Boolean(rec.biz && isAuto(rec.biz)) });
    }
    out.sort((a, b) => a.ask - b.ask);
    socket.emit('market', { list: out.slice(0, 60), owned: LOTS_OWNED(p), max: MAX_LOTS });
  });
  socket.on('marketBuy', (req) => {
    if (!req || typeof req !== 'object' || !CITY_CTX[req.city]) return;
    const rec = LOTS[req.city].get(req.id);
    if (!rec || !rec.ask || rec.lease) return notice(p, 'That lot is no longer for sale.');
    if (rec.owner === p.userId) return notice(p, 'That is your own lot.');
    if (req.ask !== rec.ask) return notice(p, 'The price just changed. Look again.');
    if (LOTS_OWNED(p) >= MAX_LOTS) return notice(p, `You can own at most ${MAX_LOTS} lots.`);
    if (p.cash < rec.ask) return notice(p, `That lot costs ₦${rec.ask.toLocaleString('en-US')}.`);
    const price = rec.ask, seller = rec.owner, what = rec.biz ? rec.biz.name : 'a lot';
    p.cash -= price;
    rec.owner = p.userId; rec.ownerName = p.name; rec.ask = 0; rec.rentAsk = 0; if (rec.house) { rec.house.draft = null; rec.house.open = false; }
    for (const o of [...players.values()]) if (o.room === 'biz' && o.city === req.city && o.bizLot === req.id && o.userId !== p.userId) { const l = CITY_CTX[req.city].layout.lots[req.id]; moveNow(o, 'street', l.door.x, l.door.z, req.city); notice(o, 'The business changed hands. You were shown out.'); }
    saveLot(req.city, req.id);
    payUser(seller, marketNet(price), `${p.name} bought ${what} for ₦${price.toLocaleString('en-US')}. You received ₦${marketNet(price).toLocaleString('en-US')}.`);
    notice(p, `You bought ${what} in ${CITIES[req.city].name} for ₦${price.toLocaleString('en-US')}.`);
    broadcastLots(req.city);
    sendProps();
    socket.emit('marketDone');
  });

  // ----- House building (rules in house.js). Owner of an empty lot designs a house, then builds it for the total cost. -----
  const houseLots = () => {
    const out = [];
    for (const c of CITY_IDS) for (const [id, rec] of LOTS[c]) {
      if (rec.owner !== p.userId) continue;
      const l = CITY_CTX[c].layout.lots[id];
      const mc = HS.maxCells(l);
      const built = rec.house && rec.house.cfg ? rec.house.cfg : null;
      out.push({ city: c, cityName: CITIES[c].name, id, lotW: l.w, lotD: l.d, max: mc, hasBiz: Boolean(rec.biz), leased: Boolean(rec.lease), built, livein: p.livein === `${c}:${id}`, draft: rec.house ? rec.house.draft : null, open: Boolean(rec.house && rec.house.open), cost: built ? HS.costOf(built) : null, sec: built ? secView(rec) : null, bunker: built && built.sd ? { cells: HS.bunkerCells(built), capacity: HS.bunkerCapacity(built), invited: (rec.house.bunker || []).map((id) => (q.userById.get(id) || {}).name).filter(Boolean) } : null });
    }
    return out;
  };
  const sendHouses = () => socket.emit('houses', {
    lots: houseLots(),
    presets: HS.PRESET_IDS.map((k) => ({ id: k, label: HS.PRESETS[k].label, text: HS.PRESETS[k].text, cfg: HS.presetCfg(k), cost: HS.costOf(HS.presetCfg(k)).total })),
    stock: p.houseStock,
    secCatalog: { items: SEC.ITEM_IDS.map((k) => ({ id: k, label: SEC.ITEMS[k].label, icon: SEC.ITEMS[k].icon, text: SEC.ITEMS[k].text, price: SEC.ITEMS[k].price, pts: SEC.ITEMS[k].pts, up: SEC.ITEMS[k].up })), guards: SEC.GUARDS, shifts: SEC.SHIFTS, payDays: SEC.PAY_DAYS, max: SEC.MAX_GUARDS, hireDays: SEC.HIRE_DAYS },
    catalog: { furn: HS.FURN, foundations: HS.FOUNDATIONS, roofs: HS.ROOFS, floors: HS.FLOORS, prices: HS.PRICES, limits: HS.LIMITS, refund: HS.REFUND_SHARE },
  });
  const houseRec = (req) => { const rec = req && typeof req === 'object' && CITY_CTX[req.city] ? LOTS[req.city].get(req.id) : null; return rec && rec.owner === p.userId ? rec : null; };
  socket.on('houseOpen', () => { if (allow(p.socialTimes, 12, 10000)) sendHouses(); });
  socket.on('houseSave', (req) => {   // saving a design is free and may be unfinished
    const rec = houseRec(req);
    if (!rec) return notice(p, 'That is not your lot.');
    if (rec.biz) return notice(p, 'There is a business on this lot.');
    if (!allow(p.socialTimes, 20, 10000)) return;
    const cfg = HS.sanitize(req.cfg);
    if (!cfg) return notice(p, 'That design could not be saved.');
    rec.house = { s: rec.house && rec.house.cfg ? 'built' : 'draft', cfg: rec.house ? rec.house.cfg : null, draft: cfg, open: Boolean(rec.house && rec.house.open), bunker: rec.house && rec.house.bunker ? rec.house.bunker : [], sec: rec.house && rec.house.sec };
    saveLot(req.city, req.id);
    sendHouses();
  });
  socket.on('houseCheck', (req) => {   // live check while designing: is the plan allowed, what does it cost, what would the renovation charge be
    const rec = houseRec(req);
    if (!rec || !allow(p.socialTimes, 60, 10000)) return;
    const l = CITY_CTX[req.city].layout.lots[req.id];
    const mc = HS.maxCells(l);
    const v = HS.validate(req.cfg, mc.w, mc.d);
    const old = rec.house && rec.house.cfg ? HS.costOf(rec.house.cfg).total : 0;
    const miss = v.ok ? stockMissing(p, v.cfg, `${req.city}:${req.id}`) : [];
    socket.emit('houseChecked', { city: req.city, id: req.id, ok: v.ok && !miss.length, why: miss.length ? missingText(miss) : v.why || '', missing: miss, cost: v.cfg ? HS.costOf(v.cfg) : null, charge: v.ok ? HS.renovationCharge(old, v.cost.total) : 0, old });
  });
  socket.on('houseBuild', (req) => {
    const rec = houseRec(req);
    if (!rec) return notice(p, 'That is not your lot.');
    if (rec.biz) return notice(p, 'There is a business on this lot.');
    if (rec.lease) return notice(p, 'This lot is leased out.');
    if (!allow(p.socialTimes, 12, 10000)) return;
    const l = CITY_CTX[req.city].layout.lots[req.id];
    const mc = HS.maxCells(l);
    const v = HS.validate(req.cfg, mc.w, mc.d);
    if (!v.ok) return notice(p, v.why);
    const miss = stockMissing(p, v.cfg, `${req.city}:${req.id}`);
    if (miss.length) return notice(p, missingText(miss));
    const old = rec.house && rec.house.cfg ? HS.costOf(rec.house.cfg).total : 0;
    const charge = HS.renovationCharge(old, v.cost.total);
    if (charge > 0 && p.cash < charge) return notice(p, `That costs ₦${charge.toLocaleString('en-NG')}${old ? ' more' : ''}. You have ₦${Math.round(p.cash).toLocaleString('en-NG')}.`);
    p.cash -= charge;           // a negative charge is a refund
    const wasNew = !old;
    rec.house = { s: 'built', cfg: v.cfg, draft: null, sec: rec.house && rec.house.sec, open: Boolean(rec.house && rec.house.open), bunker: v.cfg.sd && rec.house && rec.house.bunker ? rec.house.bunker.slice(0, HS.bunkerCapacity(v.cfg) - 1) : [] };
    saveLot(req.city, req.id);
    for (const o of [...players.values()]) if (o.room === 'biz' && o.city === req.city && o.bizLot === req.id) { if (o.userId !== p.userId) notice(o, 'The house was rebuilt.'); moveNow(o, 'biz', 0, 8); }
    notice(p, charge > 0 ? `${wasNew ? 'Your house is built' : 'Renovation done'}. You paid ₦${charge.toLocaleString('en-NG')}.` : `Renovation done. You got ₦${(-charge).toLocaleString('en-NG')} back for what you removed.`);
    if (wasNew) progGain(p, 'house', 1);
    broadcastLots(req.city);
    sendHouses(); save(p);
  });
  // Move into a house you built (it needs a bed): the rent on your starter home stops while you live here.
  socket.on('houseMoveIn', (req) => {
    const rec = houseRec(req);
    if (!rec || !rec.house || !rec.house.cfg) return notice(p, 'Build the house first.');
    if (!rec.house.cfg.furn.some((f) => f.k === 'bed')) return notice(p, 'You need a bed in the house before you can live there.');
    p.livein = `${req.city}:${req.id}`; q.setLiveIn.run(p.livein, p.userId);
    notice(p, 'You moved in. Your old rent stops while you live here.'); sendHouses(); sendBills(p);
  });
  socket.on('houseMoveOut', () => {
    if (!p.livein) return;
    p.livein = null; q.setLiveIn.run(null, p.userId);
    notice(p, 'You moved out. Your old rent counts down again.'); sendHouses(); sendBills(p);
  });
  socket.on('houseAccess', (req) => {
    const rec = houseRec(req);
    if (!rec || !rec.house || !rec.house.cfg) return;
    rec.house.open = Boolean(req.open);
    saveLot(req.city, req.id);
    notice(p, rec.house.open ? 'Anyone can visit your house now.' : 'Only friends can visit your house now.');
    sendHouses();
  });
  // Who may use your bunker: you, plus friends you invite (up to its capacity, you included).
  // Property security requests (owner only, house must be built). Equipment is bought level by level; guards and powered equipment need running costs paid.
  const secRec = (req) => { const rec = houseRec(req); if (!rec || !rec.house || !rec.house.cfg) { notice(p, 'Build your house first.'); return null; } return allow(p.socialTimes, 20, 10000) ? rec : null; };
  socket.on('secBuy', (req) => {
    const rec = secRec(req); if (!rec || typeof req.item !== 'string' || !has(SEC.ITEMS, req.item)) return;
    const s = secOf(rec), it = SEC.ITEMS[req.item], lv = s[req.item];
    if (lv >= it.price.length) return notice(p, `${it.label} is already at its best.`);
    if (p.cash < it.price[lv]) return notice(p, `Not enough cash. ${it.label} costs ₦${it.price[lv]}.`);
    p.cash -= it.price[lv]; s[req.item] = lv + 1;
    if (it.needs && Date.now() >= s.upTo) s.upTo = Date.now() + SEC.DAY_MS;   // the first day of running costs is included
    notice(p, `${it.label} level ${lv + 1} installed.`);
    saveLot(req.city, req.id); sendHouses();
  });
  socket.on('secGuard', (req) => {
    const rec = secRec(req); if (!rec) return;
    const s = secOf(rec), t = Number(req.tier), sh = Number(req.shift);
    if (!Number.isInteger(t) || t < 0 || t >= SEC.GUARDS.length || !Number.isInteger(sh) || sh < 0 || sh > 2) return;
    if (s.guards.length >= SEC.MAX_GUARDS) return notice(p, `You can have ${SEC.MAX_GUARDS} guards at most.`);
    const g = { t, sh, until: 0 }, cost = SEC.salaryOf(g) * SEC.HIRE_DAYS;
    if (p.cash < cost) return notice(p, `Not enough cash. Hiring a ${SEC.GUARDS[t].label.toLowerCase()} costs ₦${cost} (${SEC.HIRE_DAYS} days of pay up front).`);
    p.cash -= cost; g.until = Date.now() + SEC.HIRE_DAYS * SEC.DAY_MS; s.guards.push(g);
    notice(p, `${SEC.GUARDS[t].label} hired.`);
    saveLot(req.city, req.id); sendHouses();
  });
  socket.on('secAuto', (req) => {
    const rec = secRec(req); if (!rec) return;
    secOf(rec).auto = Boolean(req.on);
    notice(p, req.on ? 'Automatic payment is on.' : 'Automatic payment is off. Pay manually or protection will lapse.');
    saveLot(req.city, req.id); sendHouses();
  });
  socket.on('secFire', (req) => {
    const rec = secRec(req); if (!rec) return;
    const s = secOf(rec), i = Number(req.index);
    if (!Number.isInteger(i) || i < 0 || i >= s.guards.length) return;
    s.guards.splice(i, 1); notice(p, 'Guard let go.');
    saveLot(req.city, req.id); sendHouses();
  });
  socket.on('secPay', (req) => {
    const rec = secRec(req); if (!rec) return;
    const s = secOf(rec), days = Number(req.days);
    if (!SEC.PAY_DAYS.includes(days)) return;
    const cost = SEC.costFor(s, days);
    if (!cost) return notice(p, 'You have no running costs to pay.');
    if (p.cash < cost) return notice(p, `Not enough cash. ${days} day${days > 1 ? 's' : ''} of security costs ₦${cost}.`);
    p.cash -= cost; SEC.pay(s, days);
    notice(p, `Security paid for ${days} more day${days > 1 ? 's' : ''} (₦${cost}).`);
    saveLot(req.city, req.id); sendHouses();
  });
  socket.on('robberyChoice', (req) => {
    if (!req || typeof req.id !== 'string' || !ROB.CHOICES.includes(req.choice)) return;
    robberyAnswer(p, req.choice, req.id);
  });
  if (process.env.TEST_TP === '1') socket.on('testRob', () => robberyStart(p, true));
  socket.on('hoodGet', () => { if (allow(p.socialTimes, 12, 10000)) sendHood(p, true); });
  socket.on('bunkerAccess', (req) => {
    const rec = houseRec(req);
    if (!rec || !rec.house || !rec.house.cfg || !rec.house.cfg.sd) return notice(p, 'There is no bunker on this lot.');
    if (!allow(p.socialTimes, 20, 10000)) return;
    const name = String(req.name || '').slice(0, 40);
    const list = rec.house.bunker || (rec.house.bunker = []);
    if (req.remove) {
      const row = q.friendRows.all(p.userId).find((r) => r.name === name);
      const id = row ? row.id : (q.userByName.get(name) || {}).id;
      const at = list.indexOf(id);
      if (at < 0) return;
      list.splice(at, 1);
      for (const o of players.values()) if (o.userId === id) { if (o.room === 'biz' && o.city === req.city && o.bizLot === req.id && (o.lv === -1 || bunkerStairsAt(rec.house.cfg, o))) bunkerEject(o, rec); notice(o, `${p.name} took away your access to their bunker.`); }
      notice(p, `${name} can no longer use your bunker.`);
    } else {
      const row = q.friendRows.all(p.userId).find((r) => r.status === 'friend' && r.name === name);
      if (!row) return notice(p, 'You can only invite your friends.');
      if (list.includes(row.id)) return;
      if (list.length + 1 >= HS.bunkerCapacity(rec.house.cfg)) return notice(p, `Your bunker holds ${HS.bunkerCapacity(rec.house.cfg)} people, you included. Make it bigger to invite more.`);
      list.push(row.id);
      const o = byUser.get(row.id); if (o) notice(o, `${p.name} gave you access to their bunker.`);
      notice(p, `${name} can now use your bunker.`);
    }
    saveLot(req.city, req.id);
    sendHouses();
  });
  socket.on('houseDemolish', (req) => {
    const rec = houseRec(req);
    if (!rec || !rec.house || !rec.house.cfg) return notice(p, 'There is no house to demolish.');
    const back = Math.round(HS.houseValue(rec.house.cfg) * HS.REFUND_SHARE);
    for (const o of [...players.values()]) if (o.room === 'biz' && o.city === req.city && o.bizLot === req.id) { const l = CITY_CTX[req.city].layout.lots[req.id]; moveNow(o, 'street', l.door.x, l.door.z, req.city); notice(o, 'The house was demolished. You were shown out.'); }
    rec.house = rec.house.draft ? { s: 'draft', cfg: null, draft: rec.house.draft, open: false, bunker: [] } : null;
    p.cash += back;
    saveLot(req.city, req.id);
    notice(p, `House demolished. You got ₦${back.toLocaleString('en-NG')} back.`);
    broadcastLots(req.city);
    sendHouses(); save(p);
  });

  // ----- Renting businesses to other players -----
  const rentRec = (req) => { if (!req || typeof req !== 'object' || !CITY_CTX[req.city]) return null; const rec = LOTS[req.city].get(req.id); return rec || null; };
  const rentList = () => {
    const out = [];
    for (const c of CITY_IDS) for (const [id, rec] of LOTS[c]) {
      if (!rec.rentAsk || rec.lease || !rec.biz || rec.owner === p.userId) continue;
      out.push({ city: c, cityName: CITIES[c].name, id, owner: rec.ownerName, perDay: rec.rentAsk, kind: rec.biz.kind, name: rec.biz.name, level: rec.biz.level, auto: isAuto(rec.biz), stock: rec.biz.stock, cap: STOCK_CAP(rec.biz.level), staff: rec.biz.staff || 0, rep: Math.round(rec.biz.rep ?? 50), cost: rentStart(rec.rentAsk, 1) });
    }
    out.sort((a, b) => a.perDay - b.perDay);
    return out.slice(0, 60);
  };
  const sendRentals = () => socket.emit('rentals', { list: rentList(), tenancies: tenancies(p.userId).length, max: MAX_TENANCIES, min: RENT_MIN, maxRent: RENT_MAX, maxDays: RENT_MAX_DAYS, dayMs: RENT_DAY, fee: RENT_FEE });
  socket.on('rentOpen', () => { if (allow(p.socialTimes, 12, 10000)) sendRentals(); });
  socket.on('rentListing', (req) => {
    const rec = rentRec(req);
    if (!rec || rec.owner !== p.userId) return notice(p, 'That is not your property.');
    if (!rec.biz) return notice(p, 'Build a business on it first. Only built businesses can be rented.');
    if (rec.lease) return notice(p, 'It is rented out right now.');
    const rent = Math.round(Number(req.rent));
    if (!rent) { rec.rentAsk = 0; saveLot(req.city, req.id); broadcastLots(req.city); sendProps(); return notice(p, 'Taken off the rental list.'); }
    if (rec.ask) return notice(p, 'It is listed for sale. Take it off the market first.');
    if (!isRent(rent)) return notice(p, `Rent per day must be ₦${RENT_MIN.toLocaleString('en-US')} to ₦${RENT_MAX.toLocaleString('en-US')}.`);
    rec.rentAsk = rent;
    saveLot(req.city, req.id);
    notice(p, `Listed for rent at ₦${rent.toLocaleString('en-US')} a day. You get ${Math.round((1 - RENT_FEE) * 100)}% of each payment. The tenant runs it and keeps its profit.`);
    broadcastLots(req.city);
    sendProps();
  });
  socket.on('rentTake', (req) => {
    const rec = rentRec(req);
    if (!rec || !rec.rentAsk || rec.lease || !rec.biz) return notice(p, 'That property is not for rent any more.');
    if (rec.owner === p.userId) return notice(p, 'That is your own property.');
    if (req.rent !== rec.rentAsk) return notice(p, 'The rent just changed. Look again.');
    const days = Math.round(Number(req.days));
    if (!isDays(days)) return notice(p, `Pick 1 to ${RENT_MAX_DAYS} days.`);
    if (tenancies(p.userId).length >= MAX_TENANCIES) return notice(p, `You can rent at most ${MAX_TENANCIES} businesses.`);
    const cost = rentStart(rec.rentAsk, days);
    if (p.cash < cost) return notice(p, `That costs ₦${cost.toLocaleString('en-US')} (${days} day${days > 1 ? 's' : ''} plus a ₦${rec.rentAsk.toLocaleString('en-US')} deposit you get back).`);
    const rentPaid = rec.rentAsk * days;
    p.cash -= cost;
    rec.lease = newLease(p.userId, p.name, rec.rentAsk, days, Date.now());
    rec.rentAsk = 0;
    const net = rentNet(rentPaid);
    payUser(rec.owner, net, `${p.name} rented ${rec.biz.name} for ${days} day${days > 1 ? 's' : ''}. You received ₦${net.toLocaleString('en-US')}.`);
    { const ow = liveUser(rec.owner); if (ow) { addFlow(ow.bank, net); progGain(ow, 'earn', net); progGain(ow, 'lease', 1); } }
    progGain(p, 'rent', 1);
    saveLot(req.city, req.id);
    notice(p, `You rented ${rec.biz.name}. Go there to run it. Order stock, hire staff and collect the till.`);
    broadcastLots(req.city);
    sendProps(); sendRentals();
  });
  socket.on('rentExtend', (req) => {
    const rec = rentRec(req);
    if (!rec || !rec.lease || rec.lease.tenant !== p.userId) return notice(p, 'You are not renting that.');
    const r = rentExtendRule(rec.lease, Math.round(Number(req.days)), Date.now());
    if (!r.ok) return notice(p, r.why);
    if (p.cash < r.cost) return notice(p, `That costs ₦${r.cost.toLocaleString('en-US')}.`);
    p.cash -= r.cost;
    rec.lease.until = r.until;
    const net = rentNet(r.cost);
    payUser(rec.owner, net, `${p.name} paid ₦${net.toLocaleString('en-US')} more rent for ${rec.biz ? rec.biz.name : 'your property'}.`);
    { const ow = liveUser(rec.owner); if (ow) { addFlow(ow.bank, net); progGain(ow, 'earn', net); } }
    saveLot(req.city, req.id);
    notice(p, 'Lease extended.');
    sendProps();
  });
  socket.on('rentEnd', (req) => {
    const rec = rentRec(req);
    if (!rec || !rec.lease || rec.lease.tenant !== p.userId) return notice(p, 'You are not renting that.');
    endLease(req.city, req.id, rec, 'ended');
    sendProps(); sendRentals();
  });

  socket.on('laptopsOpen', () => sendLaptops(p));
  socket.on('laptopBuy', (id) => {
    if (typeof id !== 'string') return;
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (p.shift) return notice(p, 'Finish your shift first.');
    if (p.room !== 'shop') return notice(p, 'Laptops are sold at the Shop.');
    if (!venueOpen('shop')) return notice(p, closedText('shop'));
    const r = buyLaptop(p.laptop, p.cash, id);
    if (!r.ok) return notice(p, r.why);
    p.cash -= r.cost;
    p.laptop = r.laptop;
    notice(p, `You bought a ${LAPTOPS[id].label}${r.trade ? ` (your old laptop was traded in for ₦${r.trade.toLocaleString('en-US')})` : ''}. You can now learn Coding.`);
    sendLaptops(p); sendSkills(p); sendJobs(p);
  });
  socket.on('phoneBuy', (id) => {
    if (typeof id !== 'string') return;
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (p.room !== 'shop') return notice(p, 'Phones are sold at the Shop.');
    if (!venueOpen('shop')) return notice(p, closedText('shop'));
    const r = buyPhone(p.handsets, p.cash, id);
    if (!r.ok) return notice(p, r.why);
    p.cash -= r.cost;
    p.handsets = r.state;
    notice(p, `You bought a ${PHONES[id].label}. It is now your phone.`);
    sendPhones(p);
  });
  socket.on('phoneUse', (id) => {
    if (typeof id !== 'string') return;
    const r = usePhone(p.handsets, id);
    if (!r.ok) return notice(p, r.why);
    p.handsets = r.state;
    notice(p, `You are now using your ${PHONES[id].label}.`);
    sendPhones(p);
  });

  // ----- Friends and messages -----
  socket.on('friendsOpen', () => sendFriends(p, true));
  socket.on('friendAdd', (req) => {
    const why = socialGate(p);
    if (why) return notice(p, why);
    const t = findPlayer(req);
    if (!t) return notice(p, 'No player found. Check the username or phone number.');
    if (t.id === p.userId) return notice(p, 'That is you.');
    const rel = (q.friendRel.get(p.userId, t.id) || {}).status;
    if (rel === 'friend') return notice(p, `You are already friends with ${t.username}.`);
    if (rel === 'out') return notice(p, `You already sent ${t.username} a request.`);
    if (q.isMuted.get(t.id, p.userId) || q.isMuted.get(p.userId, t.id)) return notice(p, 'You cannot add that player.');
    if (q.friendCount.get(p.userId).c >= MAX_FRIENDS) return notice(p, 'Your friends list is full.');
    const now = Date.now();
    if (rel === 'in') {
      // They already asked you, so adding them back makes you friends.
      db.exec('BEGIN');
      q.setFriend.run(p.userId, t.id, 'friend', now);
      q.setFriend.run(t.id, p.userId, 'friend', now);
      db.exec('COMMIT');
      markFriendsDirty(t.id);
      p.friendsDirty = true;
      const o = liveUser(t.id);
      if (o) notice(o, `${p.name} accepted your friend request.`);
      return notice(p, `You and ${t.username} are now friends.`);
    }
    if (q.outCount.get(p.userId).c >= MAX_REQUESTS_OUT) return notice(p, 'You have too many requests waiting. Wait for answers first.');
    db.exec('BEGIN');
    q.setFriend.run(p.userId, t.id, 'out', now);
    q.setFriend.run(t.id, p.userId, 'in', now);
    db.exec('COMMIT');
    p.friendsDirty = true;
    markFriendsDirty(t.id);
    const o = liveUser(t.id);
    if (o) notice(o, `${p.name} sent you a friend request. Open Friends to answer.`);
    notice(p, `Friend request sent to ${t.username}.`);
  });
  socket.on('friendRespond', (req) => {
    const why = socialGate(p);
    if (why) return notice(p, why);
    if (!req || typeof req.name !== 'string' || typeof req.accept !== 'boolean') return;
    const t = findPlayer({ name: req.name });
    if (!t || (q.friendRel.get(p.userId, t.id) || {}).status !== 'in') return;
    db.exec('BEGIN');
    if (req.accept) {
      const now = Date.now();
      q.setFriend.run(p.userId, t.id, 'friend', now);
      q.setFriend.run(t.id, p.userId, 'friend', now);
    } else {
      q.delFriend.run(p.userId, t.id, t.id, p.userId);
    }
    db.exec('COMMIT');
    p.friendsDirty = true;
    markFriendsDirty(t.id);
    if (req.accept) {
      const o = liveUser(t.id);
      if (o) notice(o, `${p.name} accepted your friend request.`);
      notice(p, `You and ${t.username} are now friends.`);
      progGain(p, 'friend'); if (o) progGain(o, 'friend');
    }
  });
  // Remove a friend, cancel a request you sent, or block someone (blocking also mutes them).
  socket.on('friendRemove', (req) => {
    const why = socialGate(p);
    if (why) return notice(p, why);
    if (!req || typeof req.name !== 'string') return;
    const t = findPlayer({ name: req.name });
    if (!t || !q.friendRel.get(p.userId, t.id)) return;
    q.delFriend.run(p.userId, t.id, t.id, p.userId);
    if (req.block === true && q.muteCount.get(p.userId).c < 200) {
      q.addMute.run(p.userId, t.id);
      p.muted.add(t.id);
      sendMutes(p);
    }
    p.friendsDirty = true;
    markFriendsDirty(t.id);
    notice(p, req.block === true ? `Blocked ${t.username}.` : `Removed ${t.username}.`);
  });
  socket.on('dmOpen', (req) => {
    if (!req || typeof req.with !== 'string') return;
    const t = findPlayer({ name: req.with });
    if (!t || !isFriend(p.userId, t.id)) return;
    if (!allow(p.dmTimes, 30, 10000)) return;
    q.dmRead.run(p.userId, t.id);
    p.friendsDirty = true;
    const rows = q.dmThread.all(p.userId, t.id, t.id, p.userId, DM_SHOW).reverse();
    socket.emit('dmThread', { with: t.username, messages: rows.map((r) => ({ mine: r.from_id === p.userId, text: r.body, kind: r.kind, at: r.at })) });
  });
  socket.on('dmSend', (req) => {
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (!req || typeof req.to !== 'string' || typeof req.text !== 'string') return;
    if (!allow(p.dmTimes, 8, 10000)) return notice(p, 'You are sending messages too fast.');
    if (consequences(p.bills).noData) return notice(p, 'You are out of data. Renew it in Bills to send messages.');
    const t = findPlayer({ name: req.to });
    if (!t || !isFriend(p.userId, t.id)) return notice(p, 'You can only message friends.');
    if (q.isMuted.get(t.id, p.userId)) return notice(p, 'Message not delivered.');
    const r = cleanText(req.text);
    if (r.error) return notice(p, r.error);
    deliverDm(p, t.id, t.username, r.text, 'text');
    progGain(p, 'chat'); progGain(p, 'talk', 1, t.username);
  });
  // Share your in-game phone number with a friend. It is sent as a message they can see and keep.
  socket.on('sharePhone', (req) => {
    const why = socialGate(p);
    if (why) return notice(p, why);
    if (!req || typeof req.to !== 'string') return;
    const t = findPlayer({ name: req.to });
    if (!t || !isFriend(p.userId, t.id)) return notice(p, 'You can only share your number with friends.');
    if (q.isMuted.get(t.id, p.userId)) return notice(p, 'Message not delivered.');
    deliverDm(p, t.id, t.username, `My phone number is ${phoneText(p.phone)}`, 'phone');
    notice(p, `Sent your number to ${t.username}.`);
  });
  // Send money to a friend. Limits depend on the age of your account. The server moves the cash and writes the records in one step.
  socket.on('sendMoney', (req) => {
    const why = socialGate(p);
    if (why) return notice(p, why);
    if (!req || typeof req.to !== 'string' || !Number.isInteger(req.amount)) return notice(p, 'Choose a friend and an amount.');
    const t = findPlayer({ name: req.to });
    if (!t || t.id === p.userId || !isFriend(p.userId, t.id)) return notice(p, 'You can only send money to friends.');
    const o0 = liveUser(t.id);
    const sent = q.sentSince.get(p.userId, Date.now() - 24 * 3600 * 1000).s;
    const got = q.receivedSince.get(t.id, Date.now() - 24 * 3600 * 1000).s;
    const toBank = o0 ? o0.bank : parseBank(q.userById.get(t.id).bank);
    const chk = checkTransfer({ amount: req.amount, cash: p.cash, bank: p.bank, toBank, sentToday: sent, receivedToday: got });
    if (!chk.ok) return notice(p, chk.why);
    const amt = req.amount;
    const o = liveUser(t.id);
    try {
      db.exec('BEGIN');
      p.cash -= amt;
      save(p);
      let theirCash;
      let theirBal;
      if (o) {
        o.cash += amt;
        save(o);
        theirCash = o.cash;
        theirBal = o.bank.bal;
      } else {
        q.creditCash.run(amt, t.id);
        const row = q.userById.get(t.id);
        theirCash = row.cash;
        theirBal = parseBank(row.bank).bal;
      }
      const at = Date.now();
      q.insertTransfer.run(p.userId, t.id, amt, at);
      const gm = Math.floor(world.gameMin);
      q.addLedger.run(p.userId, 'sent', 0, -amt, p.bank.bal, p.cash, `To ${t.username}`.slice(0, 120), gm, at);
      q.addLedger.run(t.id, 'received', 0, amt, theirBal, theirCash, `From ${p.name}`.slice(0, 120), gm, at);
      db.exec('COMMIT');
    } catch (err) {
      console.error('transfer failed', err);
      try { db.exec('ROLLBACK'); } catch { /* nothing to roll back */ }
      p.cash += amt; // the database step failed, so give the money back in memory too
      if (o && o.cash >= amt) o.cash -= amt;
      return notice(p, 'The transfer failed. Nothing was sent.');
    }
    // Money moved: both accounts grow a little (higher limits), and it counts towards missions.
    addFlow(p.bank, amt);
    progGain(p, 'send', amt);
    if (o) addFlow(o.bank, amt);
    else { try { const row = q.userById.get(t.id); const b = parseBank(row.bank); addFlow(b, amt); q.setBank.run(JSON.stringify(b), t.id); } catch (e) { console.error('flow update failed', e); } }
    p.ledgerSig = null;
    if (o) o.ledgerSig = null;
    notice(p, `You sent ₦${amt.toLocaleString('en-NG')} to ${t.username}.`);
    if (o) notice(o, `${p.name} sent you ₦${amt.toLocaleString('en-NG')}.`);
    deliverDm(p, t.id, t.username, `Sent ₦${amt.toLocaleString('en-NG')}`, 'money');
  });

  // Requests for furniture. Prices, limits, and where things may go are decided here, never in the browser.
  socket.on('homeBuy', (req) => {
    const why = homeGate(p, 'homestore');
    if (why) return notice(p, why);
    const id = req && typeof req === 'object' ? req.id : req;   // an id on its own still works (old clients)
    homeApply(p, buyItem(p.home, p.cash, id, req && typeof req === 'object' ? req.c : 0));
  });
  // Changing the colour of something you own is free, and works wherever you can decorate.
  socket.on('homeColor', (req) => {
    const why = homeGate(p, HOME);
    if (why) return notice(p, why);
    if (!req || typeof req !== 'object') return;
    homeApply(p, recolorItem(p.home, req.uid, req.c));
  });
  // Furniture for built houses: bought and sold at the Home Store only.
  socket.on('houseStockBuy', (req) => {
    const why = homeGate(p, 'homestore'); if (why) return notice(p, why);
    const k = req && req.k; if (!HS.FURN[k]) return;
    const n = Math.max(1, Math.min(10, Math.floor(Number(req.n)) || 1));
    if ((p.houseStock[k] || 0) + n > STOCK_MAX) return notice(p, `You can own at most ${STOCK_MAX} of one kind.`);
    const cost = HS.FURN[k].price * n;
    if (p.cash < cost) return notice(p, `That costs ₦${cost.toLocaleString('en-NG')}. You have ₦${Math.round(p.cash).toLocaleString('en-NG')}.`);
    p.cash -= cost; p.houseStock[k] = (p.houseStock[k] || 0) + n;
    q.setStock.run(JSON.stringify(p.houseStock), p.userId);
    progGain(p, 'buy'); progGain(p, 'spend', cost);
    notice(p, `Bought ${n}× ${HS.FURN[k].label} for ₦${cost.toLocaleString('en-NG')}. Place it in the House Builder.`);
    save(p); sendStock(p);
  });
  socket.on('houseStockSell', (req) => {
    const why = homeGate(p, 'homestore'); if (why) return notice(p, why);
    const k = req && req.k; if (!HS.FURN[k] || !(p.houseStock[k] > 0)) return;
    if (p.houseStock[k] - (houseUsed(p.userId)[k] || 0) <= 0) return notice(p, 'All of those are placed in your houses. Take one out in the House Builder first.');
    const back = Math.floor(HS.FURN[k].price * SELL_BACK);
    p.houseStock[k] -= 1; if (!p.houseStock[k]) delete p.houseStock[k];
    p.cash += back; q.setStock.run(JSON.stringify(p.houseStock), p.userId);
    notice(p, `Sold ${HS.FURN[k].label} for ₦${back.toLocaleString('en-NG')}.`);
    save(p); sendStock(p);
  });
  socket.on('houseStockGet', () => { if (allow(p.stockTimes, 12, 10000)) sendStock(p); });
  socket.on('homeSell', (uid) => {
    const why = homeGate(p, 'homestore');
    if (why) return notice(p, why);
    homeApply(p, sellItem(p.home, uid));
  });
  socket.on('homePlace', (req) => {
    const why = homeGate(p, HOME);
    if (why) return notice(p, why);
    if (!req || typeof req !== 'object') return;
    homeApply(p, placeItem(p.home, req));
  });
  socket.on('homeAway', (uid) => {
    const why = homeGate(p, HOME);
    if (why) return notice(p, why);
    homeApply(p, putAway(p.home, uid));
  });
  // The map screen draws the city from this: roads, buildings, parks and where each door is. It is the same data the
  // street already uses, so asking for it gives nothing away. Cached per city and rate limited.
  socket.on('cityPlan', () => {
    const now = Date.now();
    if (now - (p.planAt || 0) < 1000) return;
    p.planAt = now;
    const ctx = ctxOf(p);
    if (!ctx.planJson) {
      const c = ctx.layout;
      if (ctx.real) { const rp = REAL.planOf(ctx.id); ctx.planJson = { real: true, bx: 1200, bz: 1200, roadsEW: [], roadsNS: [], parks: [], tracks: [], doors: c.doors, buildings: [], ...rp }; }
      else ctx.planJson = {
        bx: c.bx, bz: c.bz, roadsEW: c.roadsEW, roadsNS: c.roadsNS, parks: c.parks, tracks: c.tracks, doors: c.doors,
        buildings: c.buildings.map((b) => ({ x: b.x, z: b.z, w: b.w, d: b.d, k: b.k })),
      };
    }
    const own = p.city === p.homeCity ? plotOf(p).door : null;
    const vv = visitVenues(p);
    const plan = vv ? { ...ctx.planJson, doors: Object.fromEntries(Object.entries(ctx.planJson.doors).filter(([k]) => vv.has(k))) } : ctx.planJson;
    socket.emit('cityPlan', { city: p.city, plan, home: own ? { x: own.x, z: own.z } : null });
  });
  socket.on('homeLights', (on) => {
    const why = homeGate(p, HOME);
    if (why) return notice(p, why);
    homeApply(p, setLights(p.home, on));
  });
  socket.on('homePaint', (req) => {
    const why = homeGate(p, HOME);
    if (why) return notice(p, why);
    homeApply(p, paint(p.home, p.cash, req));
  });

  // Requests at the Bank. The browser sends only WHAT it wants (and an amount for deposits and withdrawals).
  // Prices, fees, limits, and who may borrow are decided here, never in the browser.
  const bankAmount = (v) => (typeof v === 'number' ? v : NaN);
  socket.on('bankOpen', () => {
    const why = bankGate(p);
    if (why) return notice(p, why);
    bankApply(p, openAccount(p.bank));
  });
  socket.on('bankDeposit', (amount) => {
    const why = bankGate(p);
    if (why) return notice(p, why);
    bankApply(p, deposit(p.bank, p.cash, bankAmount(amount)));
  });
  socket.on('bankWithdraw', (amount) => {
    const why = bankGate(p);
    if (why) return notice(p, why);
    bankApply(p, withdraw(p.bank, bankAmount(amount)));
  });
  socket.on('loanTake', (amount) => {
    const why = bankGate(p);
    if (why) return notice(p, why);
    bankApply(p, takeLoan(p.bank, bankAmount(amount)));
  });
  socket.on('loanPay', (kind) => {
    const why = bankGate(p);
    if (why) return notice(p, why);
    if (kind !== 'installment' && kind !== 'payoff') return;
    const before = p.bank.loan ? { age: p.bank.loan.age, missed: p.bank.loan.missed } : null;
    const ok = bankApply(p, kind === 'payoff' ? payoffLoan(p.bank, p.cash) : payInstallment(p.bank, p.cash));
    // A loan repaid properly (it ran at least two game days and no payment was missed) earns a little reputation.
    if (ok && before && !p.bank.loan && before.missed === 0 && before.age >= LOAN.payoffAgeMin) addRep(p, 2, 'you repaid your loan');
  });
  socket.on('debtPay', () => {
    const why = bankGate(p);
    if (why) return notice(p, why);
    bankApply(p, payDebt(p.bank, p.cash));
  });

  // Requests: talk to someone in the room, then pick what to say. Everything is checked here.
  socket.on('npcTalk', (id) => {
    if (typeof id !== 'string' || !Object.hasOwn(NPCS, id)) return;
    if (p.trip || !p.room) return;
    if (NPCS[id].room !== p.room || !present(id, minuteOfDay())) return notice(p, 'They are not here right now.');
    const greets = NPCS[id].greet;
    questEvent(p, 'talk', { npc: id });
    const dlg = dialogFor(p, id, greets[Math.floor(Math.random() * greets.length)]);
    socket.emit('npcDialog', dlg);
    sendPeople(p);
  });
  socket.on('npcChoose', (req) => {
    if (!req || typeof req.npc !== 'string' || typeof req.topic !== 'string' || !Object.hasOwn(NPCS, req.npc)) return;
    if (p.trip || !p.room) return;
    const npc = NPCS[req.npc];
    if (npc.room !== p.room || !present(req.npc, minuteOfDay())) return notice(p, 'They are not here right now.');
    const t = npc.topics.find((x) => x.id === req.topic);
    if (!t || !topicVisible(p.net, req.npc, t)) return;
    if (t.minRep !== undefined && p.rep < t.minRep) return notice(p, 'They do not trust you enough yet. Mend your reputation first.');
    if (t.quest && p.rep < REP.questStartMin) return notice(p, 'Nobody gives quests to someone with a name like yours.');
    const key = `${req.npc}:${t.id}`;
    if ((p.npcCd[key] || 0) > Date.now()) return notice(p, 'Come back a little later.');
    if (t.cost && p.cash < t.cost) return notice(p, `That costs ₦${t.cost.toLocaleString('en-US')}.`);
    let line = t.say;
    if (t.cost) p.cash -= t.cost;
    if (t.rep) addRep(p, t.rep, 'a kind gesture');
    if (t.swipe) {
      // Petty theft: cartoonish and risky. Caught means a fine and a worse reputation.
      if (Math.random() < REP.swipeChance) {
        const fine = Math.min(p.cash, REP.swipeFine);
        p.cash -= fine;
        addRel(p, req.npc, -15);
        addRep(p, REP.swipeCaught, 'you were caught stealing');
        line = `"THIEF!" She catches your wrist. You pay a ₦${fine.toLocaleString('en-US')} fine and she does not trust you now.`;
      } else {
        p.food = Math.min(100, p.food + 20);
        addRep(p, REP.swipeClean, 'a sticky-fingered mango');
        line = 'You slip a mango into your bag. Nobody noticed this time. (Food +20)';
      }
    }
    if (t.rel) addRel(p, req.npc, t.rel);
    if (t.stress) p.stress = clampStress(p.stress + t.stress);
    if (t.xp && !(t.xp.skill === 'coding' && !p.laptop)) {
      addXp(p, t.xp.skill, t.xp.n);
      line += ` (+${t.xp.n} ${SKILLS[t.xp.skill].label} XP)`;
      sendSkills(p);
    }
    if (t.flag && !p.net.flags.includes(t.flag)) {
      p.net.flags.push(t.flag);
      notice(p, 'Referral earned! Check the Jobs board at the Jobs Center.');
      sendJobs(p);
    }
    if (t.quest) {
      p.net.quests[t.quest] = { step: 0, prog: 0, ready: false, done: false };
      notice(p, `New quest: ${QUESTS[t.quest].title}.`);
    }
    if (t.claim) {
      const q = p.net.quests[t.claim];
      const rw = QUESTS[t.claim].reward;
      q.done = true;
      addRep(p, REP.quest, 'you finished a quest');
      p.cash += rw.cash;
      for (const [npcId, n] of Object.entries(rw.rel)) addRel(p, npcId, n);
      line += ` (+₦${rw.cash.toLocaleString('en-US')})`;
      notice(p, `Quest complete: ${QUESTS[t.claim].title}. +₦${rw.cash.toLocaleString('en-US')}.`);
    }
    if (t.once) p.net.seen[key] = true;
    if (t.cooldown) p.npcCd[key] = Date.now() + NPC_COOLDOWN_MS;
    socket.emit('npcDialog', dialogFor(p, req.npc, line));
    sendPeople(p);
  });

  // Request: pay a bill. The server checks the timing, the cash, and the price. The price is never sent by the browser.
  socket.on('payBill', (id) => {
    if (!has(BILLS, id)) return;
    if (!allow(p.payTimes, 6, 5000)) return notice(p, 'Slow down a little.');
    const qt = quote(p.bills, id);
    const wasOnTime = qt.status !== 'overdue';
    if (!qt.canPay) return notice(p, `${BILLS[id].label} is not due yet. You can pay it when it is 3 days away.`);
    if (p.cash < qt.total) return notice(p, `Not enough cash. ${BILLS[id].label} costs ₦${qt.total.toLocaleString('en-US')}.`);
    p.cash -= qt.total;
    applyPayment(p.bills, id);
    p.billState[id] = billStatus(p.bills[id]);
    notice(p, `${BILLS[id].ok} (−₦${qt.total.toLocaleString('en-US')})`);
    // Paying on time also builds your credit score (at most once every 5 minutes).
    if (wasOnTime && Date.now() - (p.crCd.bill || 0) > 5 * 60 * 1000) {
      p.crCd.bill = Date.now();
      addScore(p.bank, CREDIT.billOnTime);
    }
    if (wasOnTime && Date.now() - (p.repCd.bill || 0) > REP.billCooldownMs) {
      p.repCd.bill = Date.now();
      addRep(p, REP.onTimeBill, 'you paid on time');
    }
    sendBills(p);
  });

  // Requests from the story screens: pick a choice, or press Continue.
  // The story engine checks that the request matches what is on the player's screen.
  socket.on('storyChoose', (req) => {
    if (!req || typeof req.id !== 'string') return;
    if (story.choose(p, req.id, req.idx)) sendStory(p);
  });
  socket.on('storyAck', (id) => {
    if (typeof id !== 'string') return;
    if (story.ack(p, id)) sendStory(p);
  });

  // Request: travel to another room. The server checks everything.
  // Hire or let go of help. Hiring costs a fee; wages come out of your cash every real hour you are online.
  socket.on('staffHire', (id) => {
    if (typeof id !== 'string') return;
    const r = hireStaff(p.staff, p.cash, id, hasCar(p));
    if (!r.ok) return notice(p, r.why);
    p.cash -= r.cost;
    notice(p, `You hired a ${STAFF[id].label.toLowerCase()}.`);
    sendStaff(p);
  });
  socket.on('staffRefresh', () => sendStaff(p));
  socket.on('staffLook', (look) => {
    if (typeof look !== 'string' || !p.staff.driver || !lookOk(look)) return;
    p.staff.driver.look = look; notice(p, 'Your driver has a new look.'); sendStaff(p);
  });
  socket.on('staffFire', (id) => {
    if (typeof id !== 'string' || !fireStaff(p.staff, id)) return;
    notice(p, `You let your ${STAFF[id].label.toLowerCase()} go.`);
    sendStaff(p);
  });

  socket.on('travel', (req) => {
    if (!req || !has(ROOMS, req.to) || ROOMS[req.to].hidden || !has(travelOf(p), req.method)) return;
    if (p.trip) return notice(p, 'You are already on the way.');
    if (p.drive) return notice(p, 'Park first.');
    if (jailLeft(p)) return notice(p, `You are being held for ${jailLeft(p)} more seconds.`);
    if (req.to === p.room) return notice(p, 'You are already here.');
    const dest = ROOMS[req.to];
    const mode = travelOf(p)[req.method];
    const withDriver = req.method === 'car' && Boolean(p.staff.driver);   // your own driver: free, and you rest in the back
    const fare = withDriver ? 0 : mode.cost;
    const chargeFare = () => { p.cash -= fare; if (withDriver) { p.energy = Math.min(100, p.energy + DRIVER_ENERGY); notice(p, 'Your driver takes you. You rest on the way.'); } };
    if (req.to === HOME && consequences(p.bills).locked) return notice(p, 'Your landlord changed the lock. Pay your rent in Bills to get back in.');
    if (req.to === HOME && p.city !== p.homeCity) return notice(p, `Your home is in ${CITIES[p.homeCity].name}. Take a coach or a flight from the Central Terminal.`);
    if (!venueOpen(req.to)) return notice(p, closedText(req.to));
    if (!dest.solo && occupancy(req.to, p.city) >= dest.cap) return notice(p, `${dest.name} is full right now.`);
    if (p.cash < fare) return notice(p, 'Not enough cash for that trip.');
    if (req.method === 'walk' && isVenueDoor(req.to) && doorFor(p, req.to) && (p.room === 'street' || inBuilding(p))) {
      chargeFare();
      startAuto(p, req.to);
      return notice(p, `Walking to ${dest.name}. You can Skip the walk.`);
    }
    if (p.room === 'street' && req.method !== 'walk' && has(RIDE_SPEED, req.method) && isVenueDoor(req.to) && doorFor(p, req.to)) {
      chargeFare();
      startRide(p, req.method, mode, req.to);
      return notice(p, req.method === 'bus' ? `Waiting for the bus to ${dest.name}.` : req.method === 'taxi' ? 'Your taxi is coming.' : `Heading to ${dest.name}.`);
    }
    chargeFare();
    socket.leave(spaceOf(p));
    p.room = null;
    const start = Date.now();
    p.trip = { to: req.to, kind: req.method, start, end: start + mode.seconds * 1000 };
    notice(p, `On the way to ${dest.name}.`);
    progGain(p, 'trip');
  });

  // Walk through a door. Out of a building you step onto the street in front of its door. From the street you go in.
  // The server checks where you are standing, so the browser cannot teleport you.
  socket.on('enter', (id) => {
    if (p.trip || p.drive || p.room !== 'street' || typeof id !== 'string' || !isVenueDoor(id)) return;
    if (jailLeft(p)) return;
    if (id === HOME && p.city !== p.homeCity) return notice(p, `Your home is in ${CITIES[p.homeCity].name}.`);
    const vv = visitVenues(p);
    if (vv && !vv.has(id)) return notice(p, visitText(p));
    const d = doorFor(p, id);
    if (!d || Math.hypot(p.x - d.x, p.z - d.z) > DOOR_REACH) return notice(p, 'Walk up to the door first.');
    const dest = ROOMS[id];
    if (id === HOME && consequences(p.bills).locked) return notice(p, 'Your landlord changed the lock. Pay your rent in Bills to get back in.');
    if (!venueOpen(id)) return notice(p, closedText(id));
    if (!dest.solo && occupancy(id, p.city) >= dest.cap) return notice(p, `${dest.name} is full right now.`);
    moveNow(p, id, 0, 8);
  });
  // The Real map: a big open walkable area for cities that have a map file. Reached from the phone app, left the same way.
  socket.on('districtGo', () => {
    if (p.room !== 'street' || p.trip || p.drive || p.shift || p.riding || p.auto) return notice(p, 'Get out on the street on foot first.');
    if (jailLeft(p)) return notice(p, `You are being held for ${jailLeft(p)} more seconds.`);
    const m = MAPS.get(p.city);
    if (!m) return notice(p, 'This city has no real map yet.');
    if (occupancy('district', p.city) >= ROOMS.district.cap) return notice(p, 'The real map is full right now.');
    p.districtBack = { x: p.x, z: p.z, city: p.city };
    moveNow(p, 'district', m.spawn.x, m.spawn.z);
  });
  // Walk into a real place: it becomes one of the game's own buildings (a bank, a hotel, a hospital...). Leaving puts you back at its door.
  // Tests only (TEST_TP=1): put yourself anywhere in the city, to look at far places
  socket.on('testTp', (t) => { if (process.env.TEST_TP !== '1' || p.room !== 'street' || !t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) return; p.x = p.tx = t.x; p.z = p.tz = t.z; p.path = null; });
  socket.on('districtEnter', (i) => {
    if (p.room !== 'district' || p.trip || !Number.isInteger(i)) return;
    if (p.drive) return notice(p, 'Park your car first.');
    if (jailLeft(p)) return;
    const m = MAPS.get(p.city);
    const q = m && m.pois[i];
    if (!q || !q.room || !ROOMS[q.room] || ROOMS[q.room].hidden) return;
    if (Math.hypot(p.x - q.x, p.z - q.z) > MAPS.ENTER_REACH) return notice(p, 'Walk up to the door first.');
    if (!venueOpen(q.room)) return notice(p, closedText(q.room));
    if (!ROOMS[q.room].solo && occupancy(q.room, p.city) >= ROOMS[q.room].cap) return notice(p, `${q.n} is full right now.`);
    p.fromDistrict = { x: q.x, z: q.z, city: p.city };
    moveNow(p, q.room, 0, 8);
  });
  socket.on('districtLeave', () => {
    if (p.room !== 'district' || p.trip) return;
    if (p.drive) return notice(p, 'Park your car first.');
    const b = p.districtBack && p.districtBack.city === p.city ? p.districtBack : null;
    moveNow(p, 'street', b ? b.x : spawnOf(p.city).x, b ? b.z : spawnOf(p.city).z);
  });
  socket.on('districtTp', (i) => {
    if (p.room !== 'district' || p.trip || p.drive || !Number.isInteger(i)) return;
    const m = MAPS.get(p.city);
    const q = m && m.pois[i];
    if (!q) return;
    p.x = p.tx = q.x; p.z = p.tz = q.z; p.path = null; p.auto = null;
    notice(p, `You are at ${q.n}.`);
  });
  socket.on('goOutside', () => {
    if (p.room === 'biz' && !p.trip) {
      if (Math.hypot(p.x - INSIDE_EXIT.x, p.z - 8.5) > DOOR_REACH) return notice(p, 'Walk up to the door first.');
      const l = ctxOf(p).layout.lots[p.bizLot];
      return moveNow(p, 'street', l ? l.door.x : spawnOf(p.city).x, l ? l.door.z : spawnOf(p.city).z);
    }
    if (p.room === 'friendhome' && !p.trip) {
      if (Math.hypot(p.x - INSIDE_EXIT.x, p.z - 8.5) > DOOR_REACH) return notice(p, 'Walk up to the door first.');
      return showOut(p);
    }
    if (p.trip || !p.room || !isVenueDoor(p.room)) return;
    if (jailLeft(p)) return notice(p, `You are being held for ${jailLeft(p)} more seconds.`);
    if (Math.hypot(p.x - INSIDE_EXIT.x, p.z - 8.5) > DOOR_REACH) return notice(p, 'Walk up to the door first.');
    if (backToDistrict(p)) return;
    const d = doorFor(p, p.room);
    if (!d) return;
    moveNow(p, 'street', d.x, d.z);
  });

  // Get into your car (or bike) and drive it yourself, or park it.
  socket.on('drive', (req) => {
    if (!req || typeof req !== 'object' || typeof req.on !== 'boolean') return;
    if (p.trip || (p.room !== 'street' && p.room !== 'district') || jailLeft(p)) return;
    if (!req.on) {
      if (!p.drive) return;
      if (Math.abs(p.drive.v) > 3) return notice(p, 'Slow down before you park.');
      stopDriving(p);
      return notice(p, 'You got out.');
    }
    if (p.drive) return;
    const wantCar = activeVehicle(p, 'car'), wantBike = activeVehicle(p, 'bike');
    const kind = wantCar && req.kind !== 'bike' ? 'car' : wantBike ? 'bike' : null;
    if (!kind) return notice(p, 'You need a car or a bicycle. Buy one at Kanis Motors.');
    const ry = Math.hypot(p.tx - p.x, p.tz - p.z) > 1 ? Math.atan2(p.tx - p.x, p.tz - p.z) : (p.face || 0);
    beginDrive(p, kind, ry);
    notice(p, kind === 'car' ? `You are in your ${VEHICLES[wantCar].label}. Arrow keys or the stick to drive.` : 'You are on your bicycle.');
  });
  socket.on('driveInput', (inp) => {
    if (!p.drive || !inp || typeof inp !== 'object') return;
    const now = Date.now();
    if (now - p.driveAt < 30) return;
    p.driveAt = now;
    if (!Number.isFinite(inp.steer) || !Number.isFinite(inp.thr)) return;
    p.driveIn = { steer: Math.max(-1, Math.min(1, inp.steer)), thr: Math.max(-1, Math.min(1, inp.thr)) };
  });

  // Knock on a friend's door. They must be your friend, online and at home, and they choose whether to let you in.
  socket.on('visit', (name) => {
    if (typeof name !== 'string' || !NAME_RE.test(name)) return;
    if (p.trip || p.drive || p.room !== 'street' || jailLeft(p)) return;
    const now = Date.now();
    if (now - p.lastKnock < 8000) return notice(p, 'Give them a moment before knocking again.');
    const row = q.friendRows.all(p.userId).find((r) => r.name === name && r.status === 'friend');
    if (!row || !Number.isInteger(row.plot)) return notice(p, 'You can only visit friends.');
    if (parseCity(row.homeCity) !== p.city) return notice(p, `${name} lives in ${CITIES[parseCity(row.homeCity)].name}.`);
    const plot = ctxOf(p).layout.plots[row.plot % ctxOf(p).layout.plots.length];
    if (Math.hypot(p.x - plot.door.x, p.z - plot.door.z) > DOOR_REACH) return notice(p, 'Walk up to their door first.');
    p.lastKnock = now;
    progGain(p, 'knock');
    const host = byUser.get(row.id);
    if (!host || host.room !== HOME || host.trip) return notice(p, `${name} is not home.`);
    if (host.muted.has(p.userId) || !isFriend(host.userId, p.userId)) return notice(p, `No answer from ${name}.`);
    if (consequences(host.bills).locked) return notice(p, `No answer from ${name}.`);
    if (visitorsOf(host).length >= MAX_VISITORS) return notice(p, `${name}'s place is full.`);
    if (visitorsOf(host).some((v) => v === p)) return;
    host.knocks.set(p.userId, now + KNOCK_WAIT_MS);
    host.socket.emit('knock', { name: p.name });
    notice(p, `You knocked on ${name}'s door.`);
  });
  socket.on('knockReply', (req) => {
    if (!req || typeof req !== 'object' || typeof req.name !== 'string' || typeof req.ok !== 'boolean') return;
    if (p.room !== HOME || p.trip) return;
    const v = [...players.values()].find((o) => o.name === req.name);
    if (!v || !p.knocks.has(v.userId)) return;
    const until = p.knocks.get(v.userId);
    p.knocks.delete(v.userId);
    if (Date.now() > until) return notice(p, `${req.name} gave up waiting.`);
    if (!req.ok) return notice(v, `${p.name} is not letting anyone in right now.`);
    const plot = plotOf(p);
    if (v.trip || v.room !== 'street' || v.city !== p.homeCity || jailLeft(v) || Math.hypot(v.x - plot.door.x, v.z - plot.door.z) > DOOR_REACH + 1) return notice(p, `${req.name} walked away.`);
    if (visitorsOf(p).length >= MAX_VISITORS) return notice(p, 'Your place is full.');
    enterFriendHome(v, p);
    notice(p, `${v.name} came in.`);
  });

  // The Express train: fast travel between the Central Terminal and the platforms around the city.
  socket.on('train', (to) => {
    if (typeof to !== 'string' || p.trip || p.drive || jailLeft(p)) return;
    const dst = ctxOf(p).layout.stations.find((s) => s.id === to);
    if (!dst) return;
    let from = null;
    if (p.room === 'terminal') from = ctxOf(p).layout.stations.find((s) => s.id === 'terminal');
    else if (p.room === 'street') from = ctxOf(p).layout.stations.find((s) => Math.hypot(p.x - s.x, p.z - s.z) <= DOOR_REACH + 1);
    if (!from) return notice(p, 'Go to a train platform or the Central Terminal first.');
    if (from.id === dst.id && p.room === 'street') return notice(p, 'You are already at that station.');
    if (p.cash < TRAIN_FARE) return notice(p, 'Not enough cash for a ticket.');
    p.cash -= TRAIN_FARE;
    socket.leave(spaceOf(p));
    p.room = null;
    const start = Date.now();
    const secs = Math.max(12, Math.hypot(from.x - dst.x, from.z - dst.z) / 40 + 8); // includes a few seconds at the platform and braking in
    p.trip = { to: 'street', label: dst.name, at: { x: dst.x, z: dst.z }, train: true, kind: 'train', start, end: start + secs * 1000 };
    notice(p, `Express to ${dst.name}. Ticket ₦${TRAIN_FARE}.`);
  });

  // Coach and flights between cities, bought at the Central Terminal.
  socket.on('ticketsOpen', () => sendTickets(p));
  // Move your home to the city you are standing in. Your furniture and outfits come with you.
  socket.on('relocate', () => {
    if (p.trip || p.drive || jailLeft(p)) return;
    if (p.room !== 'terminal' && p.room !== 'airport') return notice(p, 'Arrange a move at the Central Terminal or the Airport of the city you want to live in.');
    if (p.homeCity === p.city) return notice(p, `You already live in ${CITIES[p.city].name}.`);
    if (consequences(p.bills).locked) return notice(p, 'Pay your overdue rent before you move.');
    if (p.cash < MOVE_FEE) return notice(p, `Moving your home costs ₦${MOVE_FEE.toLocaleString('en-US')}.`);
    p.cash -= MOVE_FEE;
    for (const sl of ['main', 'part', 'extra']) if (slotJob(p, sl) && !p.jobCity[sl]) p.jobCity[sl] = p.homeCity; // jobs stay where they were
    p.homeCity = p.city;
    q.setHomeCity.run(p.homeCity, p.userId);
    p.friendsSig = '';
    p.friendsDirty = true;
    sendFriends(p, true);
    for (const f of players.values()) if (f !== p && isFriend(f.userId, p.userId)) { f.friendsSig = ''; f.friendsDirty = true; sendFriends(f, true); }
    sendTickets(p);
    notice(p, `You now live in ${CITIES[p.city].name}. Your things were moved for ₦${MOVE_FEE.toLocaleString('en-US')}.`);
  });
  socket.on('intercity', (req) => {
    if (!req || typeof req !== 'object' || !has(TICKETS, req.method) || !isCity(req.to)) return;
    if (p.trip || p.drive || jailLeft(p)) return;
    if (p.room !== TICKETS[req.method].venue) return notice(p, req.method === 'flight' ? 'Flights are sold at the Airport.' : 'Coach tickets are sold at the Central Terminal.');
    const t = ticketQuote(req.method, p.city, req.to);
    if (!t) return notice(p, 'You are already in that city.');
    if (p.cash < t.cost) return notice(p, `A ${TICKETS[req.method].label.toLowerCase()} to ${CITIES[req.to].name} costs ₦${t.cost.toLocaleString('en-US')}.`);
    const lay = CITY_CTX[req.to].layout;
    const station = req.method === 'flight' ? { x: lay.doors.airport.x, z: lay.doors.airport.z } : lay.stations.find((st) => st.id === 'terminal');
    p.cash -= t.cost;
    socket.leave(spaceOf(p));
    p.room = null;
    const start = Date.now();
    const label = `${CITIES[req.to].name} (${TICKETS[req.method].label.toLowerCase()})`;
    // A flight lands inside the arrival Airport terminal; a coach drops you at the station on the street.
    if (req.method === 'flight') p.trip = { to: 'airport', city: req.to, kind: req.method, label, at: { x: 0, z: 8 }, start, end: start + t.secs * 1000 };
    else p.trip = { to: 'street', city: req.to, kind: req.method, label, at: { x: station.x, z: station.y !== undefined ? station.y : station.z }, start, end: start + t.secs * 1000 };
    notice(p, `${TICKETS[req.method].label} to ${CITIES[req.to].name}. Ticket ₦${t.cost.toLocaleString('en-US')}.`);
  });

  // Steal from a Market stall. Risky: if you are caught you get a fine, a worse name, and a spell in the cells.
  socket.on('steal', () => {
    if (p.trip) return notice(p, 'Wait until you arrive.');
    if (p.room !== 'market') return notice(p, 'There is nothing to steal here.');
    const now = Date.now();
    if (now - p.lastSteal < STEAL.cooldownMs) return notice(p, 'Not so fast. People are watching you.');
    p.lastSteal = now;
    const r = stealOutcome(stealRand, p.rep);
    if (!r.caught) {
      p.cash += r.loot;
      q.addLedger.run(p.userId, 'theft', 0, r.loot, p.bank.bal, p.cash, 'Stolen cash', Math.floor(world.gameMin), now);
      p.ledgerSig = null;
      crimeDo(p, 'theft', false);
      return notice(p, `You grabbed ₦${r.loot.toLocaleString('en-NG')} and slipped away.`);
    }
    crimeDo(p, 'theft', true);
    const f = newFine(p.fines, 'theft', world.gameMin);
    addRep(p, OFFENCES.theft.rep, 'you were caught stealing');
    const fineText = f ? ` Fine: ₦${f.base.toLocaleString('en-NG')}.` : ' (Your record is already full.)';
    lockUp(p, OFFENCES.theft.jailSec, `Caught stealing! Police took you to the station.${fineText}`);
  });

  // ----- Player-to-player robbery (rules in pvp.js) -----
  socket.on('pvpRob', (req) => {
    if (!req || typeof req.id !== 'string' || !allow(p.socialTimes, 6, 10000)) return;
    const v = players.get(req.id);
    const view = (o) => ({ id: o.id, userId: o.userId, city: o.city, room: o.room, x: o.x, z: o.z, cash: o.cash, level: levelNow(o.bank.prog), joinedAt: o.joinedAt, online: Boolean(o.socket && o.socket.connected),
      jailed: Date.now() < (o.jailUntil || 0), busy: Boolean(o.trip || o.shift || o.drive || o.rob || o.trial || raceOf(o)), pv: o.crime.pv });
    if (!v) return notice(p, 'That player is not around.');
    const now = Date.now(), day = dayKey();
    const c = PVP.check(view(p), view(v), { now, day, friends: isFriend(p.userId, v.userId) });
    if (!c.ok) return notice(p, c.why);
    const hood = hoodAt(p.city, p.x, p.z), zone = hood ? hood.score : 0;
    const atk = PVP.attackRating(p.attrs, levelNow(p.bank.prog)), def = defenceRating(v.attrs, levelNow(v.bank.prog));
    const r = PVP.resolve(v.cash, atk, def, zone, gameHourNow(), robRand);
    PVP.record(p.crime.pv, v.crime.pv, v.userId, now, day);
    if (r.win) {
      v.cash = Math.max(0, v.cash - r.amount); p.cash += r.amount;
      q.addLedger.run(p.userId, 'robbery', 0, r.amount, p.bank.bal, p.cash, 'Robbed a player', Math.floor(world.gameMin), now);
      q.addLedger.run(v.userId, 'robbed', 0, -r.amount, v.bank.bal, v.cash, 'Robbed by a player', Math.floor(world.gameMin), now);
      p.ledgerSig = null; v.ledgerSig = null;
      v.health = Math.max(1, v.health - r.hurtVictim);
      notice(p, `You robbed ${v.name} and took ₦${r.amount.toLocaleString('en-NG')}.`);
      notice(v, `${p.name} robbed you of ₦${r.amount.toLocaleString('en-NG')}.`);
      crimeDo(p, 'robbery', false, true);
    } else {
      p.health = Math.max(1, p.health - r.hurtRobber);
      notice(p, `${v.name} fought you off. You got hurt and took nothing.`);
      notice(v, `${p.name} tried to rob you but you fought them off.`);
      crimeDo(p, 'assault', false, true);
    }
    crimeSave(v);
    p.socket.emit('pvpResult', { win: r.win, amount: r.amount, name: v.name });
    v.socket.emit('pvpResult', { win: !r.win, amount: r.win ? -r.amount : 0, name: p.name, victim: true });
  });
  socket.on('pursuitChoice', (req) => {
    if (!req || typeof req.id !== 'string' || !['surrender', 'run', 'bribe'].includes(req.choice)) return;
    pursuitAnswer(p, req.choice, req.id);
  });
  if (process.env.TEST_CRIME) socket.on('testPursuit', () => pursuitStart(p));
  if (process.env.TEST_CRIME) socket.on('testCrime', (id) => { if (typeof id === 'string') crimeDo(p, id, true); });
  // At the station counter: pay one fine or all you can.
  socket.on('payFine', (id) => {
    if (p.trip || p.room !== 'police') return notice(p, 'Fines are paid at the Police Station.');
    const gm = world.gameMin;
    let paid = 0;
    if (id === 'all') {
      if (!p.fines.length) return notice(p, 'You have no fines.');
      paid = payOldestFirst(p.fines, p.cash, gm);
      if (!paid) return notice(p, 'Not enough cash for even one fine.');
      notice(p, `Paid ₦${paid.toLocaleString('en-NG')} in fines.`);
    } else if (Number.isInteger(id)) {
      const r = payFine(p.fines, id, p.cash, gm);
      notice(p, r.msg);
      if (!r.ok) return;
      paid = r.paid;
    } else return;
    p.cash -= paid;
    q.addLedger.run(p.userId, 'fine', 0, -paid, p.bank.bal, p.cash, 'Police fine', Math.floor(gm), Date.now());
    p.ledgerSig = null;
    sendFines(p, true);
    save(p);
  });

  socket.on('skipRide', () => {
    if (p.auto) {
      const a = p.auto;
      if (p.shift || p.trip || p.drive || jailLeft(p)) return;
      if (a.stage === 'exit' && inBuilding(p)) exitBuilding(p);
      const door = p.room === 'street' ? doorFor(p, a.to) : null;
      if (!door) return stopAuto(p);
      moveNow(p, 'street', door.x, door.z);
      enterAuto(p, a.to);
      return;
    }
    if (!p.trip || !p.trip.ride) return;
    finishRide(p, 'Arrived at ' + p.trip.label + '.');
  });

  // ----- Minigames -----
  socket.on('gameInvite', (req) => {
    if (!req || typeof req.name !== 'string' || !has(GAME_KINDS, req.kind) || req.name.length > 30) return;
    if (p.trip || p.drive || !p.room) return;
    if (gameOf(p)) return notice(p, 'You are already in a game.');
    const now = Date.now();
    if (now - (p.lastInvite || 0) < 3000) return notice(p, 'Slow down a little.');
    const t = [...players.values()].find((o) => o.name.toLowerCase() === req.name.toLowerCase());
    if (!t || t === p) return notice(p, 'That player is not here.');
    if (spaceOf(t) !== spaceOf(p) || t.trip) return notice(p, 'You can only play with someone in the same place.');
    if (q.isMuted.get(t.userId, p.userId) || q.isMuted.get(p.userId, t.userId)) return notice(p, 'You cannot play with that player.');
    if (gameOf(t)) return notice(p, `${t.name} is already in a game.`);
    p.lastInvite = now;
    if (!t.gameInvites) t.gameInvites = new Map();
    t.gameInvites.set(p.userId, { kind: req.kind, at: now, from: p });
    t.socket.emit('gameInvite', { from: p.name, kind: req.kind });
    notice(p, `Invite sent to ${t.name}: ${GAME_KINDS[req.kind].label}.`);
  });
  socket.on('gameReply', (req) => {
    if (!req || typeof req.name !== 'string' || typeof req.ok !== 'boolean') return;
    const inv = p.gameInvites && [...p.gameInvites.values()].find((x) => x.from.name.toLowerCase() === req.name.toLowerCase());
    if (!inv) return;
    p.gameInvites.delete(inv.from.userId);
    if (Date.now() - inv.at > GAME_INVITE_MS) return notice(p, 'That invite has expired.');
    if (!req.ok) return notice(inv.from, `${p.name} said not now.`);
    const a = inv.from;
    if (!players.has(a.id) || gameOf(a) || gameOf(p)) return notice(p, 'That game is no longer possible.');
    if (spaceOf(a) !== spaceOf(p)) return notice(p, 'You are not in the same place any more.');
    newGameSession(inv.kind, a, p);
  });
  socket.on('gameMove', (req) => {
    const g = gameOf(p);
    if (!g || g.over || !req || typeof req !== 'object') return;
    const who = g.ps.indexOf(p);
    if (g.kind === 'chess') {
      if ((g.st.turn === 'w' ? 0 : 1) !== who) return notice(p, 'Not your turn.');
      const r = chessMove(g.st, { from: req.from, to: req.to, promo: req.promo });
      if (r.error) return notice(p, r.error);
      g.st = r.st; g.last = [r.move.from, r.move.to]; g.status = chessStatus(g.st);
      if (g.status === 'checkmate') return endGame(g, who, 'checkmate');
      if (g.status === 'stalemate' || g.status === 'draw') return endGame(g, -1, g.status);
      return pushGame(g);
    }
    if (g.kind === 'twentyone') {
      const r = twentyOneAct(g.st, who, req.action);
      if (r.error) return notice(p, r.error);
      if (g.st.over) return endGame(g, g.st.winner, g.st.winner === -1 ? 'tie' : 'total');
      return pushGame(g);
    }
    const r = wordGuess(g.st, who, req.guess);
    if (r.error) return notice(p, r.error);
    g.lastGuess = r.ok ? { by: who, word: req.guess.trim().toLowerCase() } : null;
    if (!r.ok) return notice(p, 'Not that one.');
    if (g.st.over) return endGame(g, g.st.winner, 'words');
    pushGame(g);
  });
  socket.on('gameLeave', () => {
    const g = gameOf(p);
    if (!g || g.over) return;
    endGame(g, 1 - g.ps.indexOf(p), 'left');
  });

  socket.on('disconnect', () => {
    if (players.get(socket.id) !== p) return;
    { const g = gameOf(p); if (g && !g.over) endGame(g, 1 - g.ps.indexOf(p), 'left'); } // this player was already replaced by a newer login
    save(p);
    players.delete(socket.id);
    if (byUser.get(user.id) === p) byUser.delete(user.id);
  });
});

// Game loop: finish trips, move players, then broadcast the state.
setInterval(() => {
  const now = Date.now();
  const dt = TICK_MS / 1000;
  // Traffic: cars watch for people, brake, and sometimes (when someone steps out) hit them.
  const ph = phaseAt(now);
  for (const p of players.values()) {
    if (!p.drive) continue;
    if ((p.room !== 'street' && p.room !== 'district') || p.trip) { stopDriving(p); continue; }
    const inD = p.room === 'district';          // the real map: buildings and water are solid, no traffic lights or police
    const cx = inD ? null : ctxOf(p);
    const dm = inD ? MAPS.get(p.city) : null;
    if (inD && !dm) { stopDriving(p); continue; }
    const carBlocked = inD ? dm.blocked : (x, z) => cx.walls.blocked(x, z) || cx.traffic.blocked(x, z, 0.1) || (!cx.real && (Math.abs(x) > CITY.bx - 1 || Math.abs(z) > CITY.bz - 1));
    const d = p.drive;
    stepSpeed(d, p.driveIn, dt);
    const hit = moveDrive(d, dt, carBlocked);
    p.x = p.tx = d.x; p.z = p.tz = d.z; p.riding = d.kind; p.ry = d.ry;
    if (hit > 0) {
      const out = crashOutcome(hit, d, p.health, robRand);
      if (out === 'serious') {
        // a serious crash: ambulance, and the police hear about what you did
        stopDriving(p);
        if (p.wanted) settleOffences(p);
        hurtByCar(p, hit);
        continue;
      }
      if (now - (p.crashNote || 0) > 3000) {
        p.crashNote = now;
        if (out === 'hard') { p.health = Math.max(5, p.health - 8); p.stress = clampStress(p.stress + 12); notice(p, 'Hard hit! You are shaken and hurt, but you drive on.'); }
        else if (out === 'bump') { p.stress = clampStress(p.stress + 4); notice(p, 'You crashed into something!'); }
      }
    }
    // running people over
    for (const o of players.values()) {
      if (o === p || o.room !== p.room || o.city !== p.city || o.trip || o.drive) continue;
      if (Math.abs(d.v) > 2.5 && Math.hypot(o.x - d.x, o.z - d.z) < VEH[d.kind].len + 0.6) {
        hurtByCar(o, Math.abs(d.v));
        startChase(p, 'hitrun', 'You hit someone and drove off! The police are after you!');
      }
    }
    if (inD) continue;
    if (cx.real) continue;   // the real cities have no signals or highway gates yet
    // red lights
    const cell = junctionAt(cx.layout, d.x, d.z);
    const key = cell ? `${cell.i},${cell.j}` : null;
    if (key && key !== p.inJunction && Math.abs(d.v) > 2 && stateOf(axisOfHeading(d.ry), ph) === 'red') startChase(p, 'redlight', 'You ran a red light! The police are after you!');
    p.inJunction = key;
    // The highway: drive out of the gate at the end of the boulevard to reach the next city.
    const gate = gateAt(d.x, d.z, CITY.bx);
    if (gate && (gate === 'east' ? Math.sin(d.ry) > 0.3 : Math.sin(d.ry) < -0.3) && !p.wanted) takeHighway(p, gate, now);
  }
  // Shifts: pay out when the time is up, drop them if the player was pulled away (hospital, police, sickness).
  for (const p of players.values()) {
    if (!p.shift) continue;
    if (p.trip || p.room !== p.shift.room || p.sick || p.burnout || jailLeft(p)) cancelShift(p, 'Your shift was interrupted. No pay.');
    else if (now >= p.shift.end) finishShift(p);
    else stepWork(p, now);
  }
  const walkers = {}, drivers = {}, copsOut = {};
  for (const id of CITY_IDS) { walkers[id] = []; drivers[id] = []; copsOut[id] = []; }
  for (const p of players.values()) {
    if (p.room === 'street' && p.trip && p.trip.ride && now >= p.trip.ride.waitEnd) { const fx = Math.sin(p.ry || 0), fz = Math.cos(p.ry || 0); for (const k of (p.trip.ride.k === 'bus' ? [-4, -2, 0, 2, 4] : [-1, 0, 1])) drivers[p.city].push({ x: p.x + fx * k, z: p.z + fz * k }); continue; } // a vehicle on its ride: cars brake for all of its length
    if (p.room !== 'street' || p.trip) continue;
    if (p.drive) drivers[p.city].push({ x: p.x, z: p.z });
    else walkers[p.city].push({ id: p.id, x: p.x, z: p.z, p });
  }
  // The police.
  for (const p of players.values()) {
    const w = p.wanted;
    if (!w) continue;
    if (p.room !== 'street' || p.trip) { p.wanted = null; continue; } // you slipped into a building
    const me = { x: p.x, z: p.z, speed: p.drive ? Math.abs(p.drive.v) : 0, onFoot: !p.drive };
    const cx = ctxOf(p);
    const res = chaseTick(cx.layout, w, me, TICK_MS, now, (c) => lineOfSight(c, me, cx.walls.blocked), Math.random);
    if (res === 'arrest') { arrestPlayer(p); continue; }
    if (res === 'lost') { p.wanted = null; notice(p, 'You lost the police. Stay out of trouble!'); continue; }
    for (const c of w.cops) copsOut[p.city].push([Math.round(c.x * 10) / 10, Math.round(c.z * 10) / 10, Math.round(c.ry * 100) / 100]);
  }
  // Street policing: a patrol car sees speeders close to it, and checkpoints check passing drivers.
  for (const p of players.values()) {
    if (p.room !== 'street' || p.trip || !p.drive || p.wanted || jailLeft(p)) continue;
    const v = Math.abs(p.drive.v), ctx = ctxOf(p);
    if (v > SPEED_LIMIT && now - (p.lastSeen || 0) > 20000) {
      for (const c of ctx.traffic.copCars()) if (Math.hypot(c.x - p.x, c.z - p.z) < PATROL_SEE) {
        p.lastSeen = now;
        startChase(p, 'speeding', 'A police patrol saw you speeding! Slow down and pull over, or lose them.');
        break;
      }
      if (p.wanted) continue;
    }
    p.cpAt = p.cpAt || {};
    for (const cp of ctx.checkpoints) {
      const dcp = Math.hypot(cp.x - p.x, cp.z - p.z);
      if (dcp > CHECK_REACH || now - (p.cpAt[cp.i] || 0) < CHECK_COOLDOWN_MS) continue;
      if (v <= SPEED_LIMIT && dcp > 2.5) continue; // slow drivers are checked as they pull level with the checkpoint
      p.cpAt[cp.i] = now;
      const chance = process.env.CHECK_CHANCE !== undefined ? Number(process.env.CHECK_CHANCE) : CHECK_CHANCE;
      if (Math.random() >= chance) continue;
      if (wantedByPolice(p.fines, world.gameMin)) {
        const paid = payOldestFirst(p.fines, p.cash, world.gameMin);
        if (paid) { p.cash -= paid; q.addLedger.run(p.userId, 'fine', 0, -paid, p.bank.bal, p.cash, 'Police fine (checkpoint)', Math.floor(world.gameMin), now); p.ledgerSig = null; }
        p.drive = null; p.riding = null;
        lockUp(p, ARREST_JAIL_SEC, `The checkpoint officer checked your record: unpaid fines. You are arrested.${paid ? ` They took ₦${paid.toLocaleString('en-NG')}.` : ''}`);
      } else if (v > SPEED_LIMIT) {
        crimeDo(p, 'speeding', true);
        const f = newFine(p.fines, 'speeding', world.gameMin);
        if (f) { addRep(p, OFFENCES.speeding.rep, 'speeding past a checkpoint'); sendFines(p, true); notice(p, `Checkpoint: you were speeding. A fine of ₦${f.base.toLocaleString('en-NG')} is on your record.`); }
      } else notice(p, 'Checkpoint: the officer checked you and waved you through.');
      break;
    }
  }
  // Each city has its own traffic, and it only runs while someone is on that city's street.
  for (const id of CITY_IDS) {
    if (!walkers[id].length && !drivers[id].length) continue;
    for (const h of CITY_CTX[id].traffic.step(dt, walkers[id], ph, drivers[id])) {
      const w = walkers[id].find((x) => x.id === h.id);
      if (w) hurtByCar(w.p, h.speed);
    }
  }
  for (const p of players.values()) {
    if (p.lying && p.trip) { p.lying = false; p.bedAt = null; p.anim = null; }
    if (p.trip) {
      if (p.trip.ride) stepRide(p, now, dt);
      else if (now >= p.trip.end) arrive(p);
      continue;
    }
    // Where to head: the next point on the path from a tap, or the target itself (a held joystick or key).
    let gx = p.tx, gz = p.tz;
    if (p.path && p.pathKey === `${p.tx},${p.tz}` && p.path.length) {
      while (p.path.length > 1 && Math.hypot(p.path[0].x - p.x, p.path[0].z - p.z) < 0.35) p.path.shift();
      gx = p.path[0].x; gz = p.path[0].z;
    } else p.path = null;
    if (p.fxEnd && now >= p.fxEnd.at) {   // the short bed, tub or toilet animation is over: stand up where you came from
      p.sit = false; p.anim = null; p.sitF = null; p.frozenUntil = 0;
      p.x = p.tx = p.fxEnd.out.x; p.z = p.tz = p.fxEnd.out.z; p.fxEnd = null; p.path = null; gx = p.x; gz = p.z;
    }
    if (p.sitTo) {   // walking to a chair: sit when close (the chair itself is solid), give up if it takes too long
      if (Math.hypot(p.sitTo.x - p.x, p.sitTo.z - p.z) < p.sitTo.reach) {
        const st = p.sitTo, from = { x: p.x, z: p.z };
        p.x = p.tx = st.x; p.z = p.tz = st.z; p.sitTo = null; p.path = null; gx = p.x; gz = p.z; p.sitF = st.f;
        if (st.fx) fixtureOn(p, st, from, now);
        else {
          p.sit = true;
          if (p.wfh) {   // seated at the desk: now the shift can start
            const w = p.wfh; p.wfh = null;
            const job = slotJob(p, w.slot);
            if (job && !p.sick && !p.burnout && !p.shift) beginShift(p, w.slot, job); else notice(p, 'You could not start the shift.');
          }
        }
      } else if (now > p.sitTo.until) { p.sitTo = null; p.wfh = null; p.tx = p.x; p.tz = p.z; notice(p, 'You could not get to that chair.'); }
    }
    const dx = gx - p.x;
    const dz = gz - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01) {
      if (d > 0.3) p.face = Math.atan2(dx, dz); // remembered so a car starts pointing the way you were walking
      const street = p.room === 'street';
      const speed = speedFor(street || p.room === 'district', p.run) * (p.energy < 20 ? 0.6 : 1); // very tired players walk slower
      const step = Math.min(d, speed * dt);
      if (street) {
        const cx = ctxOf(p);
        // Buildings, trees, lamp posts and bus stops are solid: slide along them instead of walking through.
        const m = slide((x, z) => cx.walls.blocked(x, z), p.x, p.z, (dx / d) * step, (dz / d) * step);
        // Cars are solid too: you cannot walk into one (unless you are already inside it, so you can get out).
        if (!cx.traffic.blocked(m.x, m.z) || cx.traffic.blocked(p.x, p.z)) { p.x = m.x; p.z = m.z; }
      } else if (p.room === 'district') {
        const dm = MAPS.get(p.city);
        const m = slide(dm ? dm.blocked : () => false, p.x, p.z, (dx / d) * step, (dz / d) * step);
        p.x = m.x; p.z = m.z;
      } else if (roomSolids(p.room).length || p.room === HOME || p.room === 'friendhome') {
        const m = slide(roomBlockedFn(p.room, extraSolids(p)), p.x, p.z, (dx / d) * step, (dz / d) * step);
        p.x = m.x; p.z = m.z;
      } else {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
      }
    }
  }
  // Stairs in a player-built house: climbing past the top of the stairs puts you on the upper floor, going down puts you back.
  for (const p of players.values()) { if (p.room !== 'biz') continue; const hc = houseCfgOf(p); if (hc && (hc.st || hc.sd)) { const rec = LOTS[p.city].get(p.bizLot); if (hc.sd && !bunkerAllowed(p, rec) && ((p.lv || 0) === -1 || bunkerStairsAt(hc, p))) { bunkerEject(p, rec); notice(p, 'The bunker is private.'); } else p.lv = HS.levelAfter(hc, p.lv || 0, p.x, p.z); } else p.lv = 0; }
  for (const cityId of CITY_IDS) {
    for (const id of Object.keys(ROOMS)) {
      if (ROOMS[id].solo || id === 'biz') continue;
      const key = spaceKey(id, 0, cityId);
      if (!io.sockets.adapter.rooms.has(key)) continue; // nobody there
      io.to(key).emit('state', id === 'street' ? { room: id, players: snapshot(key), cars: CITY_CTX[cityId].traffic.view(), cops: copsOut[cityId], ph: Math.round(ph * 10) / 10, lvl: Math.round(trafficLevel(minuteOfDay()) * 100) / 100 } : { room: id, players: snapshot(key) });
    }
  }
  { // inside player businesses: one space per business
    const seen = new Set();
    for (const p of players.values()) if (p.room === 'biz' && !seen.has(spaceOf(p))) { seen.add(spaceOf(p)); io.to(spaceOf(p)).emit('state', { room: 'biz', players: snapshot(spaceOf(p)) }); }
  }
  const mod = minuteOfDay();
  const publicRoomsBy = {};
  for (const cityId of CITY_IDS) {
    publicRoomsBy[cityId] = Object.keys(ROOMS).filter((id) => !ROOMS[id].solo && id !== 'biz').map((id) => {
      const open = venueOpen(id);
      return {
        id, name: placeName(cityId, id, ROOMS[id].name), count: occupancy(id, cityId), cap: ROOMS[id].cap,
        open, hours: hoursText(ROOMS[id].hours),
        closesIn: open && ROOMS[id].hours ? Math.round(minutesUntilClose(ROOMS[id].hours, mod)) : null,
      };
    });
  }
  // Private data goes only to its owner.
  for (const p of players.values()) {
    if (p.room && ROOMS[p.room].solo) p.socket.emit('state', { room: p.room, players: snapshot(spaceOf(p)) });
    const locked = consequences(p.bills).locked;
    const vv = visitVenues(p);
    const rooms = vv ? publicRoomsBy[p.city].filter((r) => vv.has(r.id)) : [...publicRoomsBy[p.city], { id: HOME, name: ROOMS[HOME].name, solo: true, open: !locked, locked, hours: locked ? 'Rent overdue' : 'Your place' }];
    p.socket.emit('me', {
      needs: needsOf(p),
      city: { id: p.city, name: CITIES[p.city].name },
      homeCity: { id: p.homeCity, name: CITIES[p.homeCity].name },
      handset: { id: p.handsets.active, label: PHONES[p.handsets.active].label, camera: hasCamera(p.handsets) },
      job: jobSummary(p, 'main', now),
      job2: jobSummary(p, 'part', now),
      job3: jobSummary(p, 'extra', now),
      laptop: p.laptop ? LAPTOPS[p.laptop].label : null,
      shift: p.shift ? { slot: p.shift.slot, left: Math.max(0, Math.ceil((p.shift.end - now) / 1000)), total: Math.max(1, Math.round((p.shift.end - p.shift.start) / 1000)) } : null,
      mood: mood(p),
      wellness: wellnessOf(p),
      rep: { score: Math.round(p.rep), tier: repTier(p.rep).label },
      cash: p.cash,
      online: players.size,
      room: p.room,
      jail: jailLeft(p),
      owns: p.vehicles,
      drive: p.drive ? { kind: p.drive.kind, model: (VEHICLES[activeVehicle(p, p.drive.kind)] || {}).model || null, cockpit: (VEHICLES[activeVehicle(p, p.drive.kind)] || {}).cockpit || null, kmh: Math.round(Math.abs(p.drive.v) * 3.6), rev: p.drive.v < -0.3 } : null,
      wanted: p.wanted ? { cops: p.wanted.cops.length, secs: Math.round((now - p.wanted.since) / 1000) } : null,
      rooms,
      walk: p.auto ? { to: ROOMS[p.auto.to].name, toId: p.auto.to, stage: p.auto.stage, progress: p.auto.d0 ? Math.max(0, Math.min(1, 1 - Math.hypot(p.x - (doorFor(p, p.auto.to) || p).x, p.z - (doorFor(p, p.auto.to) || p).z) / p.auto.d0)) : 0 } : null,
      trip: p.trip
        ? {
            to: p.trip.label || ROOMS[p.trip.to].name,
            ambulance: !!p.trip.ambulance, train: !!p.trip.train, kind: p.trip.kind || null,
            progress: p.trip.ride && now >= p.trip.ride.waitEnd ? Math.min(1, p.trip.ride.s / Math.max(1, p.trip.ride.route.total)) : Math.min(1, (now - p.trip.start) / (p.trip.end - p.trip.start)),
            secs: Math.round((p.trip.end - p.trip.start) / 1000),
            ride: p.trip.ride ? { k: p.trip.ride.k, phase: now < p.trip.ride.waitEnd ? 'wait' : 'ride', waitLeft: Math.max(0, Math.ceil((p.trip.ride.waitEnd - now) / 1000)) } : null,
          }
        : null,
    });
  }
}, TICK_MS);

// Story: check what should happen next for each player.
setInterval(() => {
  for (const p of players.values()) {
    if (p.trip) continue;
    if (story.tick(p)) sendStory(p);
  }
}, STORY_TICK_MS);

// Needs slowly drop over time while a player is online.
setInterval(() => {
  for (const p of players.values()) {
    for (const n of NEEDS) {
      // A cleaner and a cook look after you while you are at home.
      const help = p.room === HOME && ((n === 'clean' && p.staff.cleaner) || (n === 'food' && p.staff.cook)) ? HOME_SLOWDOWN : 1;
      p[n] = Math.max(0, p[n] - (DECAY_PER_MIN[n] * NEEDS_SPEED * NEEDS_TICK_MS * help) / 60000);
    }
    if (Object.keys(p.staff).length) {
      const w = payWages(p.staff, p.cash, NEEDS_TICK_MS, hasCar(p));
      if (w.paid) p.cash -= w.paid;
      for (const id of w.quit) notice(p, `Your ${STAFF[id].label.toLowerCase()} quit: ${id === 'driver' && !hasCar(p) ? 'you no longer have a car.' : 'you could not pay the wage.'}`);
      if (w.paid || w.quit.length) sendStaff(p);
    }
  }
  healthTick();
}, NEEDS_TICK_MS);

// Stress, burnout, and illness. Runs with the needs tick, so it follows the same pace (NEEDS_SPEED).
function healthTick() {
  const dtMin = (NEEDS_TICK_MS * NEEDS_SPEED) / 60000; // "minutes" of wellness time in one tick
  for (const p of players.values()) {
    if (p.sick) {
      p.energy = Math.max(0, p.energy - DECAY_PER_MIN.energy * dtMin); // a cold doubles how fast you tire
      p.sickMin += dtMin * (p.lying ? 2 : 1);
      if (p.lying) p.energy = Math.min(100, p.energy + DECAY_PER_MIN.energy * dtMin * 2.5);
      if (p.sickMin >= SICK.autoRecoverMin) {
        p.sick = false;
        p.sickMin = 0;
        notice(p, 'Your cold has passed.');
      }
    } else if (Math.random() < sickChance(p.clean, p.food, dtMin, SICK_RISK)) {
      p.sick = true;
      p.sickMin = 0;
      notice(p, 'You caught a cold! Rest, or buy medicine at the Pharmacy. You cannot work or study while sick.');
    }
    // Health: slowly drains when sick, starving or exhausted; recovers when fed and rested. It never kills for now (floor 1).
    {
      const before = p.health;
      let dh = 0;
      if (p.sick) dh -= 0.4;
      if (p.food <= 0) dh -= 0.5;
      if (p.energy <= 0) dh -= 0.3;
      if (dh === 0 && p.food >= 30 && p.energy >= 20) dh = p.lying ? 1.2 : 0.6;
      p.health = Math.max(1, Math.min(100, p.health + dh * dtMin));
      if (before >= 25 && p.health < 25) notice(p, 'You are very weak. Eat, rest, and see the Pharmacy if you are sick.');
    }
    const overdue = BILL_IDS.filter((id) => p.billState[id] === 'overdue').length;
    const label = mood(p).label;
    const delta = overdue * STRESS.overduePerMin * dtMin
      + (label === 'Down' ? STRESS.lowMoodPerMin * dtMin : 0)
      + (label === 'Happy' ? STRESS.calmPerMin * dtMin : 0)
      + (label === 'Okay' ? STRESS.okayPerMin * dtMin : 0);
    // Plants make a home calmer (only with the power on, and only while you are there).
    const homeCalm = p.room === HOME && !consequences(p.bills).noPower ? effectsOf(p.home).calm * dtMin : 0;
    p.stress = clampStress(p.stress + delta - homeCalm);
    if (p.rep < 0) p.rep = Math.min(0, p.rep + REP.recoverPerMin * dtMin);
    if (!p.burnout && burnoutNext(p.stress, false)) {
      p.burnout = true;
      notice(p, 'You are burned out! Rest, relax, and sleep. You cannot work or study until you recover.');
    } else if (p.burnout && !burnoutNext(p.stress, true)) {
      p.burnout = false;
      notice(p, 'You feel recovered from burnout.');
    }
  }
}

// The world: advance the clock, count down bills, close venues, and run city events. Once a second.
setInterval(() => {
  const now = Date.now();
  const realMs = Math.min(now - world.lastTick, 5000); // a long pause (laptop asleep) never jumps the world ahead
  world.lastTick = now;
  const adv = advanceClock(world.gameMin, realMs, CLOCK_SPEED);
  const dtMin = adv.dtMin;
  world.gameMin = adv.gameMin;

  // City events.
  if (world.event && now >= world.event.endsAt) endEvent();
  else if (!world.event && now >= world.nextEventAt && players.size > 0) startEvent(pickEvent(Math.random, world.lastEventId));

  const mod = minuteOfDay();
  for (const id of CITY_IDS) CITY_CTX[id].traffic.setLevel(process.env.TRAFFIC_EMPTY === '1' ? 0 : trafficLevel(mod));
  for (const p of players.values()) {
    // Bills only count down while you are online.
    tickBills(p.bills, dtMin);
    // Living in a house you built means no rent to Mr. Sule. If you lost the house, you are back to paying rent.
    if (p.livein) {
      const [lc, li] = p.livein.split(':'); const rec = LOTS[lc] && LOTS[lc].get(Number(li));
      if (rec && rec.owner === p.userId && rec.house && rec.house.cfg) p.bills.rent = Math.max(p.bills.rent, 7 * DAY_MIN);
      else { p.livein = null; q.setLiveIn.run(null, p.userId); notice(p, 'You no longer own that house, so your old rent is due again.'); }
    }
    for (const id of BILL_IDS) {
      const st = billStatus(p.bills[id]);
      if (st !== p.billState[id]) {
        p.billState[id] = st;
        if (st === 'due') notice(p, BILLS[id].due);
        if (st === 'overdue') {
          notice(p, BILLS[id].bad);
          addScore(p.bank, CREDIT.billOverdue); // an unpaid bill dents your credit score
        }
      }
    }
    // The bank: interest, loan due dates, direct debit, late fees, default.
    if (p.bank.open) {
      const bt = tickBank(p.bank, dtMin, p.cash);
      const lines = [];
      p.cash += bt.cash;
      for (const ev of bt.events) {
        if (ev.msg) notice(p, ev.msg);
        lines.push(...ev.entries);
        if (ev.defaulted) addRep(p, -5, 'you defaulted on a loan');
      }
      bankCommit(p, lines);
    }
    sendBank(p);
    sendHome(p);
    sendAraShop(p, false);
    sendFriends(p);
    sendFines(p);
    // A visitor is shown out when their host leaves home (or logs off).
    if (p.room === 'friendhome') {
      const host = byUser.get(p.visiting);
      if (!host || host.room !== HOME || host.trip) showOut(p, 'Your host left, so you were shown out.');
    }
    for (const [id, until] of p.knocks) if (now > until) p.knocks.delete(id);
    // Police patrols pick up people with big overdue fines who walk the streets.
    if (!p.trip && p.room === 'street' && wantedByPolice(p.fines, world.gameMin) && now - p.lastPatrol >= PATROL_MS) {
      p.lastPatrol = now;
      const chance = process.env.ARREST_CHANCE !== undefined ? Number(process.env.ARREST_CHANCE) : PATROL_CHANCE;
      if (Math.random() < chance) {
        const paid = payOldestFirst(p.fines, p.cash, world.gameMin);
        if (paid) {
          p.cash -= paid;
          q.addLedger.run(p.userId, 'fine', 0, -paid, p.bank.bal, p.cash, 'Police fine (arrest)', Math.floor(world.gameMin), now);
          p.ledgerSig = null;
        }
        lockUp(p, ARREST_JAIL_SEC, `The police stopped you about your unpaid fines.${paid ? ` They took ₦${paid.toLocaleString('en-NG')} from you.` : ''} You are being held.`);
      }
    }
    const cons = consequences(p.bills);
    if (!p.trip && p.room === HOME && cons.locked) {
      moveNow(p, START_ROOM);
      notice(p, BILLS.rent.bad);
    }
    // A game ends if you walk off, travel, or the other player is gone.
    { const g = gameOf(p); if (g && !g.over && (p.trip || p.drive || spaceOf(p) !== g.space)) endGame(g, 1 - g.ps.indexOf(p), 'left'); }
    // Venues close. Warn first, then walk everyone out to the Plaza.
    if (!p.trip && p.room && ROOMS[p.room].hours && !IGNORE_HOURS) {
      if (!venueOpen(p.room)) {
        const name = ROOMS[p.room].name;
        const d = isVenueDoor(p.room) ? doorFor(p, p.room) : null;
        if (!d) {
          moveNow(p, START_ROOM);
          notice(p, `${name} just closed. You are back at the Plaza.`);
        } else {
          // closing time: you are walked to the door, and out onto the street
          if (p.closeRoom !== p.room) { p.closeRoom = p.room; p.closeAt = Date.now(); notice(p, `${name} is closed. Please head out.`); p.socket && p.socket.emit('closing'); }
          p.sit = false;
          p.tx = INSIDE_EXIT.x; p.tz = 8.5; p.path = null; p.run = false;
          if (Math.hypot(p.x - INSIDE_EXIT.x, p.z - 8.5) <= DOOR_REACH - 0.6 || Date.now() - p.closeAt > CLOSE_GRACE_MS) {
            p.closeRoom = null;
            moveNow(p, 'street', d.x, d.z);
          }
        }
      } else if (!p.warnedClose && minutesUntilClose(ROOMS[p.room].hours, mod) * msPerGameMin() <= WARN_BEFORE_CLOSE_MS) {
        p.warnedClose = true;
        notice(p, `${ROOMS[p.room].name} closes soon.`);
      }
    }
    sendBills(p);
    sendSkills(p);
    sendPeople(p);
    if (p.room === 'jobs') sendJobs(p);
    if (p.room === 'garage') sendVehicles(p);
  }
  io.emit('clock', clockInfo());
}, CLOCK_TICK_MS);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Game server running on port ${PORT}`);
});
