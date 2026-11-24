import { cleanSec, emptySec, isEmpty as secEmpty } from './security.js';
// Adulthood: player-built houses. Rules only (no network, no database), like race.js and rent.js.
// A house is a small grid: every cell is 2 m x 2 m. Between cells (and around the outside) there are "edges", and each edge is
// nothing, a wall, a door or a window. A house is saved as a short piece of data (see validate), never as a 3D model, and the browser
// builds it again from that data whenever it is needed. The same code can later build apartments, shops and offices.
//
// Layout of the data:
//  { v:1, w, d, found, roof:{t,c}, mats:{wall,trim,floor}, h:[[..]], v:[[..]], furn:[{k,x,z,r}], up?:{h,v,furn}, st?:{x,z,r} }
//  Optional second floor: `up` has the same size as the ground floor (so the same h / v / furn layout) and `st` is the staircase. The
//  stairs start in cell (st.x, st.z), climb over two cells in direction st.r (0 north, 1 east, 2 south, 3 west) and come out on the
//  upper floor in the cell just past them (the landing). The upper floor has a hole over the two stair cells.
//  Optional bunker (basement): `down` = { x, z, w, d, h, v, furn } is a rectangle of the house footprint dug out underground (its walls and
//  furniture use coordinates local to that rectangle) and `sd` = { x, z, r } the stairs DOWN, in ground-floor coordinates: they start in
//  cell (sd.x, sd.z), descend over two cells in direction sd.r and come out in the basement cell just past them. You step onto them from
//  the ground-floor cell behind (the head). The basement is sealed: its outer walls are solid, no doors or windows.
//  h[j][i]  the edge running along the x direction at the top of row j (j = 0..d), column i (0..w-1)   -> h[0] is the BACK, h[d] the FRONT
//  v[j][i]  the edge running along the z direction at the left of column i (i = 0..w), row j (0..d-1)
//  The front (south, h[d]) is the side with the street door.

export const CELL = 2;
export const EDGE = { NONE: 0, WALL: 1, DOOR: 2, WINDOW: 3 };
export const LIMITS = { minW: 3, maxW: 6, minD: 3, maxD: 4, maxFurn: 24 };
export const FRONT_Z = 9.5;      // inside the building room, the front door line is here (the room's exit door is at the same place)
export const WALL_T = 0.3;       // wall thickness for collisions
export const FOUNDATIONS = { slab: { label: 'Concrete slab', cell: 4000 }, raised: { label: 'Raised foundation', cell: 6500 } };
export const ROOFS = { flat: { label: 'Flat roof', cell: 2500 }, gable: { label: 'Pitched roof', cell: 3500 }, hip: { label: 'Hip roof', cell: 4200 } };
export const FLOORS = {
  concrete: { label: 'Polished concrete', cell: 800 },
  wood: { label: 'Wooden floor', cell: 1800 },
  tile: { label: 'Tiles', cell: 2200 },
  carpet: { label: 'Carpet', cell: 1500 },
};
export const PRICES = { wallOuter: 3500, wallInner: 2200, door: 8000, window: 5000, stairs: 60000, slab: 3000, dig: 8000, stairsDown: 70000 };
export const LEVEL_H = 3.2;       // height of the upper floor above the ground floor (a 3 m wall plus a 0.2 m slab)
export const STAIR_UP = 0.7, STAIR_DOWN = 0.3;   // how far along the stairs (0..1) you change floor
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// The garden: a house may have one BACK door. It opens the fenced yard around the house (fence at 9 m from the room's centre), and pool
// tiles can go there. A garden tile (a, b) is a 2 x 2 m square on a fixed lattice: x from 2a-1 to 2a+1, z from 2b-0.5 to 2b+1.5 (a, b = -4..4).
export const GARDEN = { fence: 9, max: 24, tile: 25000, range: 4 };
export const hasBackDoor = (cfg) => cfg.h[0].includes(EDGE.DOOR);
export const tileRect = (a, b) => ({ x0: 2 * a - 1, x1: 2 * a + 1, z0: 2 * b - 0.5, z1: 2 * b + 1.5 });
export const FURN = {
  bed:      { label: 'Bed', price: 18000, solid: true, icon: '🛏️' },
  sofa:     { label: 'Sofa', price: 22000, solid: true, icon: '🛋️' },
  table:    { label: 'Dining table', price: 12000, solid: true, icon: '🍽️' },
  chair:    { label: 'Chair', price: 4000, solid: false, icon: '🪑' },
  tv:       { label: 'TV stand', price: 25000, solid: true, icon: '📺' },
  fridge:   { label: 'Fridge', price: 20000, solid: true, icon: '🧊' },
  stove:    { label: 'Cooker', price: 16000, solid: true, icon: '🍳' },
  wardrobe: { label: 'Wardrobe', price: 14000, solid: true, icon: '🚪' },
  desk:     { label: 'Desk', price: 9000, solid: true, icon: '🖥️' },
  toilet:   { label: 'Toilet', price: 10000, solid: true, icon: '🚽' },
  bath:     { label: 'Bath', price: 15000, solid: true, icon: '🛁' },
  rug:      { label: 'Rug', price: 3000, solid: false, icon: '🟫' },
  plant:    { label: 'Plant', price: 2500, solid: false, icon: '🪴' },
  lamp:     { label: 'Floor lamp', price: 3500, solid: false, icon: '💡' },
  bunk:     { label: 'Bunk bed', price: 18000, solid: true, icon: '🛏️' },
  supplies: { label: 'Supply shelf (food and water)', price: 12000, solid: true, icon: '🥫' },
  armchair: { label: 'Armchair', price: 12000, solid: true, icon: '💺' },
  coffee:   { label: 'Coffee table', price: 6000, solid: false, icon: '☕' },
  shelf:    { label: 'Bookshelf', price: 11000, solid: true, icon: '📚' },
  dresser:  { label: 'Chest of drawers', price: 10000, solid: true, icon: '🗄️' },
  counter:  { label: 'Kitchen counter', price: 15000, solid: true, icon: '🍴' },
  sink:     { label: 'Wash basin', price: 8000, solid: true, icon: '🚰' },
  shower:   { label: 'Shower cubicle', price: 14000, solid: true, icon: '🚿' },
  generator:{ label: 'Generator', price: 35000, solid: true, icon: '🔌' },
  piano:    { label: 'Piano', price: 60000, solid: true, icon: '🎹' },
  treadmill:{ label: 'Treadmill', price: 30000, solid: true, icon: '🏃' },
  aquarium: { label: 'Aquarium', price: 28000, solid: true, icon: '🐠' },
  pool:     { label: 'Pool (one 2 x 2 m tile; place tiles side by side)', price: 25000, solid: false, icon: '🏊', groundOnly: true },
};
export const FURN_IDS = Object.keys(FURN);
export const REFUND_SHARE = 0.5;                  // selling or removing parts pays back this share of what they cost

const HEX = /^#[0-9a-fA-F]{6}$/;
const clampInt = (n, a, b) => Math.max(a, Math.min(b, Math.floor(Number(n) || 0)));
const col = (c, dflt) => (typeof c === 'string' && HEX.test(c) ? c.toLowerCase() : dflt);

// The biggest house a lot can take: leaves about 1.5 m of yard on every side.
export const maxCells = (lot) => ({ w: Math.max(0, Math.min(LIMITS.maxW, Math.floor((lot.w - 3) / CELL))), d: Math.max(0, Math.min(LIMITS.maxD, Math.floor((lot.d - 3) / CELL))) });

const grid = (rows, cols, fill) => Array.from({ length: rows }, () => Array(cols).fill(fill));

// A fresh, empty house with only outer walls, one door and two windows.
export function blank(w = 4, d = 3) {
  const h = grid(d + 1, w, EDGE.NONE), v = grid(d, w + 1, EDGE.NONE);
  for (let i = 0; i < w; i++) { h[0][i] = EDGE.WALL; h[d][i] = EDGE.WALL; }
  for (let j = 0; j < d; j++) { v[j][0] = EDGE.WALL; v[j][w] = EDGE.WALL; }
  const door = Math.floor(w / 2);
  h[d][door] = EDGE.DOOR;
  if (w >= 3) { h[d][0] = EDGE.WINDOW; h[d][w - 1] = EDGE.WINDOW; }
  h[0][Math.floor(w / 2)] = EDGE.WINDOW;
  return { v: 1, w, d, found: 'slab', roof: { t: 'gable', c: '#b5523b' }, mats: { wall: '#efe6d2', trim: '#8a6f4d', floor: 'wood' }, h, v, furn: [] };
}

// Which column is the front door in (or -1)?
export const doorColumn = (cfg) => cfg.h[cfg.d].findIndex((e) => e === EDGE.DOOR);

// Read any saved data safely and return a clean house, or null. Everything unknown is dropped or repaired.
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const w = clampInt(raw.w, LIMITS.minW, LIMITS.maxW), d = clampInt(raw.d, LIMITS.minD, LIMITS.maxD);
  const edge = (x) => { const n = Math.floor(Number(x)); return n >= 0 && n <= 3 ? n : 0; };
  const h = grid(d + 1, w, 0), v = grid(d, w + 1, 0);
  for (let j = 0; j <= d; j++) for (let i = 0; i < w; i++) h[j][i] = edge(raw.h && raw.h[j] && raw.h[j][i]);
  for (let j = 0; j < d; j++) for (let i = 0; i <= w; i++) v[j][i] = edge(raw.v && raw.v[j] && raw.v[j][i]);
  const cleanFurn = (list, skip, upper, W = w, D = d) => {
    const out = [], used = new Set(skip);
    for (const f of Array.isArray(list) ? list.slice(0, LIMITS.maxFurn) : []) {
      if (!f || typeof f.k !== 'string' || !Object.hasOwn(FURN, f.k)) continue;
      if (upper && FURN[f.k].groundOnly) continue;      // pools only on the ground floor
      const x = Math.floor(Number(f.x)), z = Math.floor(Number(f.z));
      if (!(x >= 0 && x < W && z >= 0 && z < D) || used.has(`${x},${z}`)) continue;
      used.add(`${x},${z}`);
      out.push({ k: f.k, x, z, r: f.k === 'pool' ? 0 : clampInt(f.r, 0, 3) });
    }
    return out;
  };
  // The second floor and its stairs (both or neither).
  let up = null, st = null;
  if (raw.up && typeof raw.up === 'object' && raw.st && typeof raw.st === 'object') {
    const sx = Math.floor(Number(raw.st.x)), sz = Math.floor(Number(raw.st.z)), sr = clampInt(raw.st.r, 0, 3);
    const [dx, dz] = DIRS[sr], inG = (x, z) => x >= 0 && x < w && z >= 0 && z < d;
    if (inG(sx, sz) && inG(sx + dx, sz + dz) && inG(sx + 2 * dx, sz + 2 * dz)) {
      st = { x: sx, z: sz, r: sr };
      const uh = grid(d + 1, w, 0), uv = grid(d, w + 1, 0);
      for (let j = 0; j <= d; j++) for (let i = 0; i < w; i++) uh[j][i] = edge(raw.up.h && raw.up.h[j] && raw.up.h[j][i]);
      for (let j = 0; j < d; j++) for (let i = 0; i <= w; i++) uv[j][i] = edge(raw.up.v && raw.up.v[j] && raw.up.v[j][i]);
      // no street door upstairs
      for (let i = 0; i < w; i++) for (const j of [0, d]) if (uh[j][i] === EDGE.DOOR) uh[j][i] = EDGE.WALL;
      for (let j = 0; j < d; j++) for (const i of [0, w]) if (uv[j][i] === EDGE.DOOR) uv[j][i] = EDGE.WALL;
      up = { h: uh, v: uv, furn: [] };
    }
  }
  const cellsOf = (r) => (r ? [`${r.x},${r.z}`, `${r.x + DIRS[r.r][0]},${r.z + DIRS[r.r][1]}`] : []);
  // The bunker: a rectangle inside the house footprint, and stairs down whose two cells and landing are all inside it.
  let down = null, sd = null;
  if (raw.down && typeof raw.down === 'object' && raw.sd && typeof raw.sd === 'object') {
    const bx = Math.floor(Number(raw.down.x)), bz = Math.floor(Number(raw.down.z)), bw = Math.floor(Number(raw.down.w)), bd = Math.floor(Number(raw.down.d));
    const sx = Math.floor(Number(raw.sd.x)), sz = Math.floor(Number(raw.sd.z)), sr = clampInt(raw.sd.r, 0, 3), [dx, dz] = DIRS[sr];
    const inR = (x, z) => x >= bx && x < bx + bw && z >= bz && z < bz + bd, inG = (x, z) => x >= 0 && x < w && z >= 0 && z < d;
    if (bx >= 0 && bz >= 0 && bw >= 1 && bd >= 1 && bx + bw <= w && bz + bd <= d && inR(sx, sz) && inR(sx + dx, sz + dz) && inR(sx + 2 * dx, sz + 2 * dz) && inG(sx - dx, sz - dz)) {
      sd = { x: sx, z: sz, r: sr };
      const dh = grid(bd + 1, bw, 0), dv = grid(bd, bw + 1, 0);
      for (let j = 0; j <= bd; j++) for (let i = 0; i < bw; i++) dh[j][i] = edge(raw.down.h && raw.down.h[j] && raw.down.h[j][i]);
      for (let j = 0; j < bd; j++) for (let i = 0; i <= bw; i++) dv[j][i] = edge(raw.down.v && raw.down.v[j] && raw.down.v[j][i]);
      // underground: the outside is solid wall, no doors, no windows
      for (let i = 0; i < bw; i++) { dh[0][i] = EDGE.WALL; dh[bd][i] = EDGE.WALL; }
      for (let j = 0; j < bd; j++) { dv[j][0] = EDGE.WALL; dv[j][bw] = EDGE.WALL; }
      down = { x: bx, z: bz, w: bw, d: bd, h: dh, v: dv, furn: [] };
    }
  }
  const furn = cleanFurn(raw.furn, [...cellsOf(st), ...cellsOf(sd)]);
  if (up) { up.furn = cleanFurn(raw.up.furn, cellsOf(st), true); }
  if (st) { clearBetween(h, v, st); clearBetween(up.h, up.v, st); }
  if (sd) {
    const loc = { x: sd.x - down.x, z: sd.z - down.z, r: sd.r };
    clearBetween(h, v, sd); clearBetween(down.h, down.v, loc);
    down.furn = cleanFurn(raw.down.furn, cellsOf(loc), true, down.w, down.d);
  }
  const m = raw.mats && typeof raw.mats === 'object' ? raw.mats : {};
  const roof = raw.roof && typeof raw.roof === 'object' ? raw.roof : {};
  const out = {
    v: 1, w, d,
    found: Object.hasOwn(FOUNDATIONS, raw.found) ? raw.found : 'slab',
    roof: { t: Object.hasOwn(ROOFS, roof.t) ? roof.t : 'gable', c: col(roof.c, '#b5523b') },
    mats: { wall: col(m.wall, '#efe6d2'), trim: col(m.trim, '#8a6f4d'), floor: Object.hasOwn(FLOORS, m.floor) ? m.floor : 'wood' },
    h, v, furn,
  };
  if (up) { out.up = up; out.st = st; }
  if (down) { out.down = down; out.sd = sd; }
  // garden pool tiles (dropped if they would sit on the house itself)
  const yard = [], seenT = new Set();
  const door0 = h[d].findIndex((e) => e === EDGE.DOOR), fx0 = -(2 * door0 + 1), fz0 = FRONT_Z - d * CELL;
  for (const t of Array.isArray(raw.yard) ? raw.yard : []) {
    if (!t || yard.length >= GARDEN.max) continue;
    const a = Math.floor(Number(t.a)), b = Math.floor(Number(t.b));
    if (!(a >= -GARDEN.range && a <= GARDEN.range && b >= -GARDEN.range && b <= GARDEN.range) || seenT.has(`${a},${b}`)) continue;
    const r = tileRect(a, b);
    if (door0 >= 0 && r.x1 > fx0 + 0.01 && r.x0 < fx0 + w * CELL - 0.01 && r.z1 > fz0 + 0.01 && r.z0 < FRONT_Z - 0.01) continue;
    seenT.add(`${a},${b}`); yard.push({ a, b });
  }
  if (yard.length) out.yard = yard;
  return out;
}

// The two stair cells are one open run: no wall between them (on any floor).
function clearBetween(h, v, st) {
  const [dx, dz] = DIRS[st.r];
  if (dx !== 0) v[st.z][Math.max(st.x, st.x + dx)] = EDGE.NONE;
  else h[Math.max(st.z, st.z + dz)][st.x] = EDGE.NONE;
}

// Where a staircase is in the room, and how far along it (0 at the end you step on .. 1 at the far end) a point is; -1 when you are not on it.
// `rec` is cfg.st (stairs up) or cfg.sd (stairs down); t runs in the stairs' own direction r.
export function stairRect(cfg, rec = cfg.st) {
  const g = geom(cfg), { x, z, r } = rec, [dx, dz] = DIRS[r];
  const ax = g.x0 + x * CELL, az = g.z0 + z * CELL, bx = ax + dx * CELL, bz = az + dz * CELL;
  return { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx) + CELL, z1: Math.max(az, bz) + CELL, dx, dz };
}
export function stairT(cfg, px, pz, rec = cfg.st) {
  if (!rec) return -1;
  const q = stairRect(cfg, rec);
  if (px < q.x0 || px > q.x1 || pz < q.z0 || pz > q.z1) return -1;
  if (q.dx > 0) return (px - q.x0) / (q.x1 - q.x0);
  if (q.dx < 0) return (q.x1 - px) / (q.x1 - q.x0);
  if (q.dz > 0) return (pz - q.z0) / (q.z1 - q.z0);
  return (q.z1 - pz) / (q.z1 - q.z0);
}
// Which floor you are on after a step (1 upper, 0 ground, -1 bunker): going far enough along a staircase changes floor, coming back changes it back.
export function levelAfter(cfg, lv, px, pz) {
  if (cfg.st && lv >= 0) {
    const t = stairT(cfg, px, pz, cfg.st);
    if (t >= 0) { if (lv === 0 && t >= STAIR_UP) return 1; if (lv === 1 && t <= STAIR_DOWN) return 0; return lv; }
  }
  if (cfg.sd && lv <= 0) {
    const t = stairT(cfg, px, pz, cfg.sd);
    if (t >= 0) { if (lv === 0 && t >= STAIR_UP) return -1; if (lv === -1 && t <= STAIR_DOWN) return 0; return lv; }
  }
  return lv;
}
// How high above the ground floor you stand: on the stairs it follows the steps (down is negative), elsewhere it is the floor you are on.
export function heightAt(cfg, lv, px, pz) {
  if (cfg.st && lv >= 0) { const t = stairT(cfg, px, pz, cfg.st); if (t >= 0) return t * LEVEL_H; }
  if (cfg.sd && lv <= 0) { const t = stairT(cfg, px, pz, cfg.sd); if (t >= 0) return -t * LEVEL_H; }
  return lv * LEVEL_H;
}
// The bunker: how many squares, and how many people it holds (the owner counts).
export const bunkerCells = (cfg) => (cfg.down ? cfg.down.w * cfg.down.d : 0);
export const bunkerCapacity = (cfg) => { const n = bunkerCells(cfg); return n <= 0 ? 0 : n <= 4 ? 2 : n <= 8 ? 4 : n <= 14 ? 6 : 8; };

const isPerimH = (j, d) => j === 0 || j === d;
const isPerimV = (i, w) => i === 0 || i === w;

// Can you walk from one cell to the next? Only through an open edge or a door.
const open = (e) => e === EDGE.NONE || e === EDGE.DOOR;

// Check a house against the rules. Returns { ok, why, cfg, cost } (cfg is the clean version; cost is itemised).
export function validate(raw, maxW = LIMITS.maxW, maxD = LIMITS.maxD) {
  const cfg = sanitize(raw);
  if (!cfg) return { ok: false, why: 'That house plan is not valid.' };
  if (cfg.w > maxW || cfg.d > maxD) return { ok: false, why: `That lot only fits a house up to ${maxW} x ${maxD} cells (${maxW * CELL} x ${maxD * CELL} m).`, cfg };
  const { w, d, h, v } = cfg;
  for (let i = 0; i < w; i++) for (const j of [0, d]) if (h[j][i] === EDGE.NONE) return { ok: false, why: 'The outside of the house needs a wall, window or door all the way round. There is a gap.', cfg };
  for (let j = 0; j < d; j++) for (const i of [0, w]) if (v[j][i] === EDGE.NONE) return { ok: false, why: 'The outside of the house needs a wall, window or door all the way round. There is a gap.', cfg };
  // One street door, on the front side. A second door is allowed only at the back (to the garden); no doors on the sides.
  let outerDoors = 0, front = -1, back = 0;
  for (let i = 0; i < w; i++) { if (h[0][i] === EDGE.DOOR) back++; if (h[d][i] === EDGE.DOOR) { outerDoors++; front = i; } }
  for (let j = 0; j < d; j++) { if (v[j][0] === EDGE.DOOR) outerDoors++; if (v[j][w] === EDGE.DOOR) outerDoors++; }
  if (outerDoors !== 1 || front < 0) return { ok: false, why: 'A house needs exactly one outside door on the front (the side facing the street). You may add one more door at the back, into the garden.', cfg };
  if (back > 1) return { ok: false, why: 'Only one back door is allowed.', cfg };
  if (cfg.yard && !back) return { ok: false, why: 'Garden pool tiles need a back door to the garden. Add a door in the back wall, or remove the garden tiles.', cfg };
  // The door must be near enough to the middle that the whole house fits in the room.
  if (2 * front + 1 > 9.5 || 2 * (w - front) - 1 > 9.5) return { ok: false, why: 'Move the front door closer to the middle of the front wall.', cfg };
  // The stairs: both cells and the foot of the stairs must be free, and the foot must open onto the room.
  const stSet = new Set(), sdSet = new Set(), isStair = (i, j) => stSet.has(`${i},${j}`) || sdSet.has(`${i},${j}`);
  let foot = null, landing = null, head = null;
  if (cfg.st) {
    const [dx, dz] = DIRS[cfg.st.r];
    stSet.add(`${cfg.st.x},${cfg.st.z}`); stSet.add(`${cfg.st.x + dx},${cfg.st.z + dz}`);
    foot = { x: cfg.st.x - dx, z: cfg.st.z - dz }; landing = { x: cfg.st.x + 2 * dx, z: cfg.st.z + 2 * dz };
    if (foot.x < 0 || foot.z < 0 || foot.x >= w || foot.z >= d) return { ok: false, why: 'The stairs need a free square at the bottom to step onto. Move them or turn them round.', cfg };
    const fe = dx !== 0 ? v[cfg.st.z][Math.max(cfg.st.x, foot.x)] : h[Math.max(cfg.st.z, foot.z)][cfg.st.x];
    if (!open(fe)) return { ok: false, why: 'There is a wall at the bottom of the stairs. Open it up (or use a door) so you can walk onto them.', cfg };
  }
  if (cfg.sd) {
    const [dx, dz] = DIRS[cfg.sd.r];
    sdSet.add(`${cfg.sd.x},${cfg.sd.z}`); sdSet.add(`${cfg.sd.x + dx},${cfg.sd.z + dz}`);
    head = { x: cfg.sd.x - dx, z: cfg.sd.z - dz };
    if ([...sdSet].some((k) => stSet.has(k)) || (foot && sdSet.has(`${foot.x},${foot.z}`)) || stSet.has(`${head.x},${head.z}`)) return { ok: false, why: 'The stairs up and the stairs down are in each other\'s way. Move one of them.', cfg };
    const he = dx !== 0 ? v[cfg.sd.z][Math.max(cfg.sd.x, head.x)] : h[Math.max(cfg.sd.z, head.z)][cfg.sd.x];
    if (!open(he)) return { ok: false, why: 'There is a wall at the top of the stairs down. Open it up (or use a door) so you can walk onto them.', cfg };
  }
  if (isStair(front, d - 1)) return { ok: false, why: 'The stairs cannot start right behind the front door. Move them.', cfg };
  // Every cell must be reachable from the door (no sealed rooms). The stair cells are only entered from their foot.
  const seen = grid(d, w, false), q = [[front, d - 1]];
  seen[d - 1][front] = true;
  while (q.length) {
    const [i, j] = q.pop();
    const tryGo = (ni, nj, e) => { if (ni < 0 || nj < 0 || ni >= w || nj >= d || seen[nj][ni] || !open(e) || isStair(ni, nj)) return; seen[nj][ni] = true; q.push([ni, nj]); };
    tryGo(i, j - 1, h[j][i]); tryGo(i, j + 1, h[j + 1][i]); tryGo(i - 1, j, v[j][i]); tryGo(i + 1, j, v[j][i + 1]);
  }
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (!seen[j][i] && !isStair(i, j)) return { ok: false, why: `One of the rooms cannot be reached (row ${j + 1}, column ${i + 1}). Put a door or an opening in the wall so you can walk in.`, cfg };
  if (cfg.st && !seen[foot.z][foot.x]) return { ok: false, why: 'The foot of the stairs cannot be reached from the front door.', cfg };
  if (cfg.sd && !seen[head.z][head.x]) return { ok: false, why: 'The top of the stairs down cannot be reached from the front door.', cfg };
  if (cfg.sd) for (const f of cfg.furn) if (FURN[f.k].solid && f.x === head.x && f.z === head.z) return { ok: false, why: 'Keep the square at the top of the stairs down free of big furniture.', cfg };
  // Furniture must not block the front door cell or the only path into a room: keep it simple, the door cell stays free of solid items.
  for (const f of cfg.furn) if (FURN[f.k].solid && f.x === front && f.z === d - 1) return { ok: false, why: 'Keep the cell just inside the front door free of big furniture.', cfg };
  if (cfg.st) {
    for (const f of cfg.furn) if (FURN[f.k].solid && f.x === foot.x && f.z === foot.z) return { ok: false, why: 'Keep the square at the foot of the stairs free of big furniture.', cfg };
    // Upstairs: nothing missing outside, and every room reachable from the landing.
    const { h: uh, v: uv } = cfg.up;
    for (let i = 0; i < w; i++) for (const j of [0, d]) if (uh[j][i] === EDGE.NONE) return { ok: false, why: 'The outside of the upper floor needs a wall or window all the way round. There is a gap.', cfg };
    for (let j = 0; j < d; j++) for (const i of [0, w]) if (uv[j][i] === EDGE.NONE) return { ok: false, why: 'The outside of the upper floor needs a wall or window all the way round. There is a gap.', cfg };
    const us = grid(d, w, false), uq = [[landing.x, landing.z]];
    us[landing.z][landing.x] = true;
    while (uq.length) {
      const [i, j] = uq.pop();
      const go = (ni, nj, e) => { if (ni < 0 || nj < 0 || ni >= w || nj >= d || us[nj][ni] || !open(e) || stSet.has(`${ni},${nj}`)) return; us[nj][ni] = true; uq.push([ni, nj]); };
      go(i, j - 1, uh[j][i]); go(i, j + 1, uh[j + 1][i]); go(i - 1, j, uv[j][i]); go(i + 1, j, uv[j][i + 1]);
    }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (!us[j][i] && !stSet.has(`${i},${j}`)) return { ok: false, why: `Upstairs, one of the rooms cannot be reached (row ${j + 1}, column ${i + 1}). Put a door or an opening in the wall.`, cfg };
    for (const f of cfg.up.furn) if (FURN[f.k].solid && f.x === landing.x && f.z === landing.z) return { ok: false, why: 'Keep the square at the top of the stairs free of big furniture.', cfg };
  }
  if (cfg.sd) {
    // The bunker: every room reachable from the foot of the stairs, and the landing kept free.
    const D = cfg.down, [dx, dz] = DIRS[cfg.sd.r], lx = cfg.sd.x - D.x, lz = cfg.sd.z - D.z;
    const land = { x: lx + 2 * dx, z: lz + 2 * dz }, local = (i, j) => (i === lx && j === lz) || (i === lx + dx && j === lz + dz);
    const bs = grid(D.d, D.w, false), bq = [[land.x, land.z]];
    bs[land.z][land.x] = true;
    while (bq.length) {
      const [i, j] = bq.pop();
      const go = (ni, nj, e) => { if (ni < 0 || nj < 0 || ni >= D.w || nj >= D.d || bs[nj][ni] || !open(e) || local(ni, nj)) return; bs[nj][ni] = true; bq.push([ni, nj]); };
      go(i, j - 1, D.h[j][i]); go(i, j + 1, D.h[j + 1][i]); go(i - 1, j, D.v[j][i]); go(i + 1, j, D.v[j][i + 1]);
    }
    for (let j = 0; j < D.d; j++) for (let i = 0; i < D.w; i++) if (!bs[j][i] && !local(i, j)) return { ok: false, why: `In the bunker, one of the rooms cannot be reached (row ${j + 1}, column ${i + 1}). Put a door or an opening in the wall.`, cfg };
    for (const f of D.furn) if (FURN[f.k].solid && f.x === land.x && f.z === land.z) return { ok: false, why: 'Keep the square at the foot of the bunker stairs free of big furniture.', cfg };
  }
  return { ok: true, why: '', cfg, cost: costOf(cfg) };
}

// What the house costs, itemised.
export function costOf(cfg) {
  const { w, d, h, v } = cfg, cells = w * d;
  const parts = { foundation: cells * FOUNDATIONS[cfg.found].cell, roof: cells * ROOFS[cfg.roof.t].cell, floor: cells * FLOORS[cfg.mats.floor].cell, walls: 0, doors: 0, windows: 0, furnitureValue: 0, upper: 0, stairs: 0, basement: 0, bunkerStairs: 0, garden: (cfg.yard ? cfg.yard.length : 0) * GARDEN.tile };
  const edge = (e, outer) => { if (e === EDGE.WALL) parts.walls += outer ? PRICES.wallOuter : PRICES.wallInner; else if (e === EDGE.DOOR) { parts.doors += PRICES.door; } else if (e === EDGE.WINDOW) { parts.windows += PRICES.window; } };
  const level = (hh, vv, list) => {
    for (let j = 0; j <= d; j++) for (let i = 0; i < w; i++) edge(hh[j][i], isPerimH(j, d));
    for (let j = 0; j < d; j++) for (let i = 0; i <= w; i++) edge(vv[j][i], isPerimV(i, w));
    for (const f of list) parts.furnitureValue += FURN[f.k].price;
  };
  level(h, v, cfg.furn);
  if (cfg.up && cfg.st) {
    level(cfg.up.h, cfg.up.v, cfg.up.furn);
    parts.upper = (cells - 2) * (PRICES.slab + FLOORS[cfg.mats.floor].cell);
    parts.stairs = PRICES.stairs;
  }
  if (cfg.down && cfg.sd) {
    // The dig is priced per square and its outside walls come with it; inside walls, doors and furniture are charged as usual.
    const D = cfg.down;
    parts.basement = D.w * D.d * PRICES.dig; parts.bunkerStairs = PRICES.stairsDown;
    for (let j = 0; j <= D.d; j++) for (let i = 0; i < D.w; i++) if (!isPerimH(j, D.d)) edge(D.h[j][i], false);
    for (let j = 0; j < D.d; j++) for (let i = 0; i <= D.w; i++) if (!isPerimV(i, D.w)) edge(D.v[j][i], false);
    for (const f of D.furn) parts.furnitureValue += FURN[f.k].price;
  }
  // Furniture is bought at the Home Store and kept in your stock, so the builder only charges for the structure: furnitureValue is shown for information and is not in the total.
  const { furnitureValue, ...built } = parts;
  const total = Object.values(built).reduce((n, x) => n + x, 0);
  return { ...built, furnitureValue, total };
}

// How many of each furniture kind a design uses, over all its floors.
export function furnCount(cfg) {
  const out = {};
  for (const list of [cfg.furn, cfg.up && cfg.up.furn, cfg.down && cfg.down.furn]) for (const f of list || []) out[f.k] = (out[f.k] || 0) + 1;
  return out;
}
// Take out every piece of furniture (all floors).
export function clearFurn(cfg) { if (cfg) { cfg.furn = []; if (cfg.up) cfg.up.furn = []; if (cfg.down) cfg.down.furn = []; } return cfg; }

// Changing a built house: pay the extra, get a share back for what you take away.
export const renovationCharge = (oldTotal, newTotal) => (newTotal >= oldTotal ? newTotal - oldTotal : -Math.floor((oldTotal - newTotal) * REFUND_SHARE));
export const houseValue = (cfg) => costOf(cfg).total;

// ----- Where things are inside the room. The front door is at x = 0, z = FRONT_Z, so a house is shifted sideways to put its door there.
export const geom = (cfg) => {
  const door = doorColumn(cfg);
  const x0 = -(2 * door + 1);                         // left edge of the house
  const z0 = FRONT_Z - cfg.d * CELL;                  // back edge of the house
  return { x0, z0, x1: x0 + cfg.w * CELL, z1: FRONT_Z, door };
};
export const cellCenter = (cfg, i, j) => { const g = geom(cfg); return { x: g.x0 + i * CELL + 1, z: g.z0 + j * CELL + 1 }; };

// Boxes people cannot walk through: [x0, z0, x1, z1]. Walls, windows, the ground outside the house, and big furniture.
export function solids(cfg, lv = 0) {
  const g = geom(cfg), out = [], t = WALL_T / 2;
  // The floor you are on: 1 upper, -1 bunker (its own rectangle of the footprint), else ground.
  let L = cfg, W = cfg.w, D = cfg.d, ox = 0, oz = 0;
  if (lv === 1 && cfg.up && cfg.st) L = cfg.up;
  else if (lv === -1 && cfg.down && cfg.sd) { L = cfg.down; W = L.w; D = L.d; ox = L.x; oz = L.z; }
  const { h, v } = L;
  for (let j = 0; j <= D; j++) for (let i = 0; i < W; i++) {
    const e = h[j][i];
    if (e !== EDGE.WALL && e !== EDGE.WINDOW) continue;
    const z = g.z0 + (oz + j) * CELL, x = g.x0 + (ox + i) * CELL;
    out.push([x - t, z - t, x + CELL + t, z + t]);
  }
  for (let j = 0; j < D; j++) for (let i = 0; i <= W; i++) {
    const e = v[j][i];
    if (e !== EDGE.WALL && e !== EDGE.WINDOW) continue;
    const x = g.x0 + (ox + i) * CELL, z = g.z0 + (oz + j) * CELL;
    out.push([x - t, z - t, x + t, z + CELL + t]);
  }
  // The yard outside the house: north, west and east of it (the room's own edge stops people at the south).
  if (hasBackDoor(cfg)) out.push([-10, -10, 10, -GARDEN.fence], [-10, -10, -GARDEN.fence, 10], [GARDEN.fence, -10, 10, 10]);   // the garden is open, up to its fence
  else out.push([-10, -10, 10, g.z0 - 0.05], [-10, g.z0 - 0.05, g.x0 - 0.05, 10], [g.x1 + 0.05, g.z0 - 0.05, 10, 10]);
  for (const f of L.furn) {
    if (!FURN[f.k].solid) continue;
    const c = cellCenter(cfg, ox + f.x, oz + f.z);
    out.push([c.x - 0.7, c.z - 0.7, c.x + 0.7, c.z + 0.7]);
  }
  // A staircase: rails along both sides and a stop across one end. `far` = the end that is closed on this floor (+1 the far end, -1 the end you step on).
  const stairBoxes = (rec, far) => {
    const q = stairRect(cfg, rec), e = 0.1, th = 0.2;
    if (q.dx === 0) out.push([q.x0 - e, q.z0, q.x0 + e, q.z1], [q.x1 - e, q.z0, q.x1 + e, q.z1]);
    else out.push([q.x0, q.z0 - e, q.x1, q.z0 + e], [q.x0, q.z1 - e, q.x1, q.z1 + e]);
    const sx = q.dx * far, sz = q.dz * far;   // which end, in world direction
    if (sx > 0) out.push([q.x1 - th, q.z0, q.x1, q.z1]);
    else if (sx < 0) out.push([q.x0, q.z0, q.x0 + th, q.z1]);
    else if (sz > 0) out.push([q.x0, q.z1 - th, q.x1, q.z1]);
    else out.push([q.x0, q.z0, q.x1, q.z0 + th]);
  };
  // Stairs up: closed at the top on the ground floor (you arrive there from upstairs), at the bottom on the upper floor.
  if (cfg.st && lv >= 0) stairBoxes(cfg.st, lv === 0 ? 1 : -1);
  // Stairs down: closed at the bottom on the ground floor, at the top in the bunker.
  if (cfg.sd && lv <= 0) stairBoxes(cfg.sd, lv === 0 ? 1 : -1);
  return out;
}

// A few ready-made designs for "Quick Construction". The player can change colours, roof and floor, then confirm.
const put = (cfg, list) => { for (const [k, x, z, r] of list) cfg.furn.push({ k, x, z, r: r || 0 }); return cfg; };
const wallH = (cfg, j, from, to, e = EDGE.WALL) => { for (let i = from; i < to; i++) cfg.h[j][i] = e; };
const wallV = (cfg, i, from, to, e = EDGE.WALL) => { for (let j = from; j < to; j++) cfg.v[j][i] = e; };
export const PRESETS = {
  studio: { label: 'Studio', text: 'One open room with a bed, sofa and kitchen corner.', build: () => put(blank(3, 3), [['bed', 0, 0], ['wardrobe', 2, 0], ['sofa', 0, 1, 1], ['tv', 2, 1, 3], ['fridge', 0, 2], ['stove', 2, 2], ['rug', 1, 1]]) },
  cottage: { label: 'Cottage', text: 'A living room and a separate bedroom.', build: () => { const c = blank(4, 3); wallV(c, 2, 0, 3); c.v[2][2] = EDGE.DOOR; c.h[0][3] = EDGE.WINDOW; c.h[3][3] = EDGE.WINDOW; return put(c, [['bed', 0, 0], ['wardrobe', 1, 0], ['desk', 0, 1], ['sofa', 2, 0], ['tv', 3, 0], ['table', 3, 1], ['chair', 2, 1], ['fridge', 3, 2], ['stove', 1, 2]]); } },
  bungalow: { label: 'Bungalow', text: 'Two bedrooms, a bathroom and an open living and kitchen area.', build: () => { const c = blank(5, 4); wallV(c, 2, 0, 2); c.v[1][2] = EDGE.DOOR; wallH(c, 2, 0, 2); c.h[2][0] = EDGE.DOOR; wallV(c, 2, 2, 4, EDGE.NONE); c.h[4][1] = EDGE.WINDOW; c.h[4][3] = EDGE.WINDOW; return put(c, [['bed', 0, 0], ['wardrobe', 1, 0], ['bed', 3, 0], ['wardrobe', 4, 0], ['toilet', 0, 1], ['bath', 1, 1], ['sofa', 2, 2, 1], ['tv', 4, 2, 3], ['table', 3, 3], ['fridge', 0, 3], ['stove', 1, 3], ['plant', 4, 3]]); } },
  family: { label: 'Family house', text: 'Three bedrooms, two bathrooms, living room and kitchen.', build: () => { const c = blank(6, 4); wallH(c, 2, 0, 6); c.h[2][1] = EDGE.DOOR; c.h[2][3] = EDGE.DOOR; c.h[2][5] = EDGE.DOOR; wallV(c, 2, 0, 2); wallV(c, 4, 0, 2); c.v[0][2] = EDGE.NONE; c.v[0][4] = EDGE.NONE; wallV(c, 3, 2, 4); c.v[3][3] = EDGE.DOOR; c.h[4][1] = EDGE.WINDOW; c.h[4][5] = EDGE.WINDOW; return put(c, [['bed', 0, 0], ['wardrobe', 1, 0], ['bed', 2, 0], ['wardrobe', 3, 0], ['bed', 4, 0], ['wardrobe', 5, 0], ['sofa', 3, 2, 1], ['tv', 5, 2, 3], ['rug', 4, 2], ['table', 4, 3], ['chair', 5, 3], ['fridge', 0, 3], ['stove', 1, 3], ['toilet', 2, 3], ['bath', 2, 2]]); } },
};
// two-storey and garden designs
const twoFloor = (c) => { const up = { h: c.h.map((r) => r.slice()), v: c.v.map((r) => r.slice()), furn: [] }; up.h[c.d][Math.floor(c.w / 2)] = EDGE.WALL; for (let i = 1; i < c.w; i += 2) { up.h[0][i] = EDGE.WINDOW; up.h[c.d][i] = EDGE.WINDOW; } for (let j = 1; j < c.d; j += 2) { up.v[j][0] = EDGE.WINDOW; up.v[j][c.w] = EDGE.WINDOW; } c.up = up; return c; };
PRESETS.duplex = { label: 'Duplex', text: 'Two floors: living room, kitchen and a toilet downstairs; two bedrooms, a bathroom and a study upstairs.', build: () => {
  const c = twoFloor(blank(5, 4)); c.st = { x: 1, z: 0, r: 1 };
  c.h[3][1] = EDGE.WINDOW; c.h[3][3] = EDGE.WINDOW;
  put(c, [['counter', 4, 0], ['fridge', 4, 1], ['stove', 3, 1], ['sofa', 0, 2, 1], ['coffee', 1, 2], ['tv', 4, 2, 3], ['table', 3, 3], ['chair', 2, 3], ['plant', 0, 3], ['generator', 0, 1]]);
  wallH(c.up, 2, 0, 5, EDGE.WALL); c.up.h[2][1] = EDGE.DOOR; c.up.h[2][3] = EDGE.DOOR; wallV(c.up, 2, 2, 4); c.up.v[3][2] = EDGE.DOOR;
  c.up.furn.push(...[['bed', 0, 3], ['wardrobe', 1, 3], ['bed', 3, 3], ['dresser', 4, 3], ['toilet', 0, 0], ['sink', 0, 1], ['shower', 0, 2], ['desk', 4, 0], ['shelf', 4, 1]].map(([k, x, z, r]) => ({ k, x, z, r: r || 0 })));
  return c; } };
PRESETS.villa = { label: 'Villa with pool', text: 'A big living room, two bedrooms, and a garden with a swimming pool at the back.', build: () => {
  const c = blank(6, 4); c.h[0][4] = EDGE.DOOR; c.h[0][1] = EDGE.WINDOW; c.h[4][1] = EDGE.WINDOW; c.h[4][5] = EDGE.WINDOW;
  wallH(c, 2, 0, 2); c.h[2][0] = EDGE.DOOR; wallV(c, 2, 0, 2); c.v[1][2] = EDGE.DOOR; wallV(c, 4, 0, 2); c.v[0][4] = EDGE.DOOR;
  put(c, [['bed', 0, 0], ['wardrobe', 1, 0], ['bed', 3, 0], ['dresser', 2, 0], ['toilet', 5, 0], ['shower', 5, 1], ['sofa', 1, 2, 1], ['armchair', 2, 3], ['coffee', 1, 3], ['tv', 0, 3, 1], ['piano', 4, 3], ['aquarium', 4, 2], ['counter', 5, 3], ['plant', 3, 1]]);
  c.yard = [-2, -1, 0, 1, 2].flatMap((a) => [{ a, b: -3 }, { a, b: -2 }]);
  return c; } };
export const PRESET_IDS = Object.keys(PRESETS);
export const presetCfg = (id) => (PRESETS[id] ? PRESETS[id].build() : null);

// ----- Saving: { s:'built', cfg, draft, open } as JSON in lots.house. Bad data becomes "no house".
export function parse(text) {
  try {
    const o = JSON.parse(text || '{}');
    const cfg = o.cfg ? sanitize(o.cfg) : null, draft = o.draft ? sanitize(o.draft) : null;
    if (!cfg && !draft) return null;
    const bunker = Array.isArray(o.bunker) ? o.bunker.filter((x) => Number.isInteger(x)).slice(0, 8) : [];
    return { s: cfg ? 'built' : 'draft', cfg, draft, open: Boolean(o.open), bunker: cfg && cfg.sd ? bunker : [], sec: cfg ? cleanSec(o.sec) : emptySec() };
  } catch { return null; }
}
export const stringify = (h) => (h && (h.cfg || h.draft) ? JSON.stringify({ cfg: h.cfg || null, draft: h.draft || null, open: Boolean(h.open), bunker: h.bunker || [], sec: h.sec && !secEmpty(h.sec) ? h.sec : undefined }) : '');
