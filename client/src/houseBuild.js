// Adulthood: turns a saved house plan (see server/house.js) into 3D. Used for the inside view, the outside on the street and the builder preview.
// Local coordinates match the server: cell (i,j) sits at x = x0 + 2i, z = z0 + 2j, and the front door is at x = 0, z = 9.5.
import * as THREE from 'three';

const CELL = 2, FRONT_Z = 9.5, H = 3, T = 0.2;
const E = { NONE: 0, WALL: 1, DOOR: 2, WINDOW: 3 };
const FLOOR_COL = { concrete: '#9a9a96', wood: '#a9794a', tile: '#d9d6cc', carpet: '#7a5a8a' };
const mats = new Map();
const M = (c, extra) => { const k = c + (extra ? JSON.stringify(extra) : ''); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...extra })); return mats.get(k); };
const boxes = new Map();
const G = (w, h, d) => { const k = `${w}|${h}|${d}`; if (!boxes.has(k)) boxes.set(k, new THREE.BoxGeometry(w, h, d)); return boxes.get(k); };
const box = (g, w, h, d, c, x, y, z, extra) => { const m = new THREE.Mesh(G(w, h, d), typeof c === 'string' ? M(c, extra) : c); m.position.set(x, y, z); g.add(m); return m; };

export const doorColumn = (cfg) => cfg.h[cfg.d].findIndex((e) => e === E.DOOR);
export const origin = (cfg) => { const door = doorColumn(cfg); return { x0: -(2 * door + 1), z0: FRONT_Z - cfg.d * CELL }; };

// A raised pool tile: tiled floor, water, and a low rim on every side that has no pool tile next to it.
function poolTile(p, has) {
  box(p, 2, 0.12, 2, '#6fc3dc', 0, 0.06, 0);
  box(p, 1.96, 0.03, 1.96, '#3aa6d9', 0, 0.3, 0, { transparent: true, opacity: 0.62, emissive: '#2a86b9', emissiveIntensity: 0.35 });
  for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (!has(dx, dz)) box(p, dx ? 0.14 : 2, 0.36, dx ? 2 : 0.14, '#e6e9ec', dx * 0.93, 0.18, dz * 0.93);
}

function furniture(g, f, cx, cz, all) {
  const p = new THREE.Group();
  p.position.set(cx, 0, cz); p.rotation.y = -f.r * Math.PI / 2; g.add(p);
  switch (f.k) {
    case 'bed': box(p, 1.5, 0.45, 1.8, '#6b4a2f', 0, 0.25, 0); box(p, 1.4, 0.2, 1.7, '#e8e2f0', 0, 0.55, 0.05); box(p, 1.4, 0.15, 0.4, '#ffffff', 0, 0.72, -0.7); break;
    case 'sofa': box(p, 1.8, 0.45, 0.8, '#5b4a8a', 0, 0.25, 0); box(p, 1.8, 0.6, 0.2, '#4a3b75', 0, 0.65, -0.35); break;
    case 'table': box(p, 1.5, 0.08, 1.0, '#7a5a3a', 0, 0.78, 0); for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(p, 0.08, 0.76, 0.08, '#4a3622', dx * 0.65, 0.38, dz * 0.4); break;
    case 'chair': box(p, 0.5, 0.08, 0.5, '#4a3b2a', 0, 0.5, 0); box(p, 0.5, 0.6, 0.08, '#4a3b2a', 0, 0.8, -0.25); for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(p, 0.06, 0.5, 0.06, '#222', dx * 0.2, 0.25, dz * 0.2); break;
    case 'tv': box(p, 1.5, 0.5, 0.5, '#3a2f26', 0, 0.25, 0); box(p, 1.2, 0.7, 0.06, '#101015', 0, 0.95, 0, { emissive: '#223355', emissiveIntensity: 0.5 }); break;
    case 'fridge': box(p, 0.9, 1.9, 0.8, '#d8dde2', 0, 0.95, 0); box(p, 0.05, 0.5, 0.05, '#888', 0.35, 1.2, 0.42); break;
    case 'stove': box(p, 0.9, 0.9, 0.8, '#c8ccd0', 0, 0.45, 0); for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(p, 0.25, 0.03, 0.25, '#222', dx * 0.2, 0.92, dz * 0.18); break;
    case 'wardrobe': box(p, 1.4, 2.1, 0.6, '#6b4a2f', 0, 1.05, 0); box(p, 0.03, 1.8, 0.02, '#3a2616', 0, 1.05, 0.31); break;
    case 'desk': box(p, 1.4, 0.08, 0.7, '#8a6a4a', 0, 0.76, 0); box(p, 0.08, 0.76, 0.6, '#4a3622', -0.6, 0.38, 0); box(p, 0.08, 0.76, 0.6, '#4a3622', 0.6, 0.38, 0); box(p, 0.5, 0.35, 0.05, '#101015', 0, 1.0, -0.2, { emissive: '#224466', emissiveIntensity: 0.4 }); break;
    case 'toilet': box(p, 0.45, 0.4, 0.6, '#f2f2f2', 0, 0.2, 0.05); box(p, 0.45, 0.6, 0.2, '#f2f2f2', 0, 0.7, -0.3); break;
    case 'bath': box(p, 0.9, 0.55, 1.8, '#f2f2f2', 0, 0.28, 0); box(p, 0.7, 0.04, 1.6, '#8fd0f0', 0, 0.5, 0); break;
    case 'rug': box(p, 1.6, 0.03, 1.6, '#b5523b', 0, 0.03, 0); break;
    case 'plant': box(p, 0.4, 0.4, 0.4, '#8a5a3a', 0, 0.2, 0); { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), M('#2f7a3a')); l.position.y = 0.8; p.add(l); } break;
    case 'pool': poolTile(p, (dx, dz) => all.some((q) => q.k === 'pool' && q.x === f.x + dx && q.z === f.z + dz)); break;
    case 'armchair': box(p, 0.9, 0.45, 0.85, '#8a4b3a', 0, 0.25, 0); box(p, 0.9, 0.6, 0.2, '#74392a', 0, 0.65, -0.33); for (const dx of [-1, 1]) box(p, 0.15, 0.3, 0.7, '#74392a', dx * 0.4, 0.55, 0.05); break;
    case 'coffee': box(p, 1.0, 0.06, 0.6, '#6b4a2f', 0, 0.42, 0); for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(p, 0.06, 0.4, 0.06, '#3a2616', dx * 0.42, 0.2, dz * 0.22); box(p, 0.2, 0.1, 0.2, '#e8e2f0', 0.15, 0.5, 0); break;
    case 'shelf': box(p, 1.4, 2.0, 0.35, '#7a5a3a', 0, 1.0, 0); for (const y of [0.45, 0.95, 1.45]) box(p, 1.3, 0.04, 0.3, '#5a3f26', 0, y, 0.02); for (const [x, y, c] of [[-0.4, 0.62, '#b5523b'], [-0.1, 0.62, '#3b6fb5'], [0.3, 1.12, '#3bb56f'], [-0.3, 1.62, '#c9a227'], [0.2, 1.62, '#8a3bb5']]) box(p, 0.18, 0.35, 0.22, c, x, y, 0.02); break;
    case 'dresser': box(p, 1.2, 0.9, 0.55, '#8a6a4a', 0, 0.45, 0); for (const y of [0.25, 0.5, 0.75]) box(p, 1.1, 0.02, 0.02, '#4a3622', 0, y, 0.28); for (const y of [0.37, 0.62]) box(p, 0.12, 0.04, 0.03, '#ccc', 0, y, 0.29); break;
    case 'counter': box(p, 1.7, 0.9, 0.7, '#d8d2c4', 0, 0.45, 0); box(p, 1.75, 0.05, 0.75, '#4a4a52', 0, 0.92, 0); box(p, 0.4, 0.03, 0.3, '#b9c0c8', -0.45, 0.96, 0); box(p, 0.04, 0.25, 0.04, '#999', -0.45, 1.08, -0.2); break;
    case 'sink': box(p, 0.7, 0.8, 0.45, '#f2f2f2', 0, 0.4, 0); box(p, 0.5, 0.04, 0.3, '#b9d6e6', 0, 0.82, 0.02); box(p, 0.04, 0.2, 0.04, '#999', 0, 0.95, -0.15); break;
    case 'shower': box(p, 0.95, 0.08, 0.95, '#e6e9ec', 0, 0.04, 0); for (const [x, z] of [[-0.46, 0], [0.46, 0], [0, 0.46]]) box(p, x ? 0.03 : 0.95, 2.0, x ? 0.95 : 0.03, '#bfe3f5', x, 1.0, z, { transparent: true, opacity: 0.35 }); box(p, 0.04, 0.04, 0.3, '#999', 0, 2.0, -0.3); break;
    case 'generator': box(p, 1.0, 0.7, 0.6, '#c0392b', 0, 0.4, 0); box(p, 0.9, 0.05, 0.5, '#222', 0, 0.78, 0); box(p, 0.25, 0.25, 0.05, '#ffd43b', -0.25, 0.45, 0.31); for (const dx of [-1, 1]) box(p, 0.06, 0.1, 0.5, '#222', dx * 0.45, 0.05, 0); break;
    case 'piano': box(p, 1.5, 0.9, 0.7, '#14141a', 0, 0.55, -0.05); box(p, 1.4, 0.04, 0.25, '#f5f5f0', 0, 0.9, 0.38); for (let k = -3; k <= 3; k++) box(p, 0.05, 0.03, 0.14, '#111', k * 0.19, 0.94, 0.34); box(p, 1.5, 0.35, 0.05, '#14141a', 0, 1.2, -0.3); for (const dx of [-1, 1]) box(p, 0.06, 0.2, 0.06, '#111', dx * 0.6, 0.1, 0.3); break;
    case 'treadmill': box(p, 0.8, 0.15, 1.6, '#2a2a30', 0, 0.2, 0); box(p, 0.6, 0.03, 1.4, '#44444c', 0, 0.3, 0); box(p, 0.7, 0.35, 0.1, '#101015', 0, 1.1, -0.7, { emissive: '#224466', emissiveIntensity: 0.4 }); for (const dx of [-1, 1]) box(p, 0.05, 0.9, 0.05, '#777', dx * 0.35, 0.65, -0.7); break;
    case 'aquarium': box(p, 1.2, 0.6, 0.45, '#3a2f26', 0, 0.3, 0); box(p, 1.1, 0.6, 0.4, '#7fd0ee', 0, 0.9, 0, { transparent: true, opacity: 0.5, emissive: '#2a86b9', emissiveIntensity: 0.4 }); for (const [x, y, c] of [[-0.3, 0.9, '#ff8a3b'], [0.2, 1.0, '#ffd43b'], [0.4, 0.8, '#ff5a8a']]) box(p, 0.12, 0.07, 0.04, c, x, y, 0); break;
    case 'lamp': box(p, 0.06, 1.5, 0.06, '#444', 0, 0.75, 0); box(p, 0.4, 0.3, 0.4, '#f5e6b0', 0, 1.6, 0, { emissive: '#f5e6b0', emissiveIntensity: 0.6 }); break;
    default: box(p, 0.8, 0.8, 0.8, '#888', 0, 0.4, 0);
  }
}

export const LEVEL_H = 3.2;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const stairRect = (cfg, rec = cfg.st) => {
  const { x0, z0 } = origin(cfg), { x, z, r } = rec, [dx, dz] = DIRS[r];
  const ax = x0 + x * CELL, az = z0 + z * CELL, bx = ax + dx * CELL, bz = az + dz * CELL;
  return { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx) + CELL, z1: Math.max(az, bz) + CELL, dx, dz };
};
const tAlong = (q, px, pz) => (px < q.x0 || px > q.x1 || pz < q.z0 || pz > q.z1 ? -1 : q.dx > 0 ? (px - q.x0) / (q.x1 - q.x0) : q.dx < 0 ? (q.x1 - px) / (q.x1 - q.x0) : q.dz > 0 ? (pz - q.z0) / (q.z1 - q.z0) : (q.z1 - pz) / (q.z1 - q.z0));
// How high a person stands: on a staircase it follows the steps (same rule as the server; down is negative), elsewhere it is the floor they are on.
export function heightAt(cfg, lv, px, pz) {
  if (!cfg) return 0;
  if (cfg.st && lv >= 0) { const t = tAlong(stairRect(cfg, cfg.st), px, pz); if (t >= 0) return t * LEVEL_H; }
  if (cfg.sd && lv <= 0) { const t = tAlong(stairRect(cfg, cfg.sd), px, pz); if (t >= 0) return -t * LEVEL_H; }
  return lv * LEVEL_H;
}

// 16 steps and two hand rails, climbing over two cells. Built facing +z, then turned to the stair direction.
function stairs(cfg, col, rec = cfg.st, down = false) {
  const q = stairRect(cfg, rec), grp = new THREE.Group(), n = 16, len = 2 * CELL, wd = CELL - 0.3, rise = LEVEL_H / n, run = len / n;
  for (let i = 0; i < n; i++) box(grp, wd, rise * (i + 1), run, col, 0, rise * (i + 1) / 2, -len / 2 + run * (i + 0.5));
  const slope = Math.hypot(len, LEVEL_H), ang = Math.atan2(LEVEL_H, len);
  for (const sx of [-1, 1]) {
    const rail = box(grp, 0.06, 0.06, slope, '#5a4630', sx * (wd / 2 + 0.05), LEVEL_H / 2 + 0.95, 0);
    rail.rotation.x = -ang;
    for (const f of [0.1, 0.5, 0.9]) box(grp, 0.05, 0.95, 0.05, '#5a4630', sx * (wd / 2 + 0.05), LEVEL_H * f + 0.475, -len / 2 + len * f);
  }
  // Stairs down are the same staircase turned round and sunk: it climbs towards the cell you step on from.
  if (down) box(grp, wd + 0.5, 0.04, len, '#4a4a50', 0, 0.02, 0);
  grp.position.set((q.x0 + q.x1) / 2, down ? -LEVEL_H : 0, (q.z0 + q.z1) / 2);
  grp.rotation.y = down ? Math.atan2(-q.dx, -q.dz) : Math.atan2(q.dx, q.dz);
  return grp;
}

// opts.inside: draw walls cut away low on the sides facing the camera, hide the roof. opts.roof: draw the roof.
// The result has userData.lv0 / lv1: the ground-floor and upper-floor walls and furniture, so the inside view can hide the floor you are not on.
export function buildHouse(cfg, opts = {}) {
  const g = new THREE.Group();
  const { x0, z0 } = origin(cfg), { w, d } = cfg;
  const wallC = cfg.mats.wall, trimC = cfg.mats.trim, two = Boolean(cfg.up && cfg.st);
  const floorCol = FLOOR_COL[cfg.mats.floor] || '#a9794a';
  // foundation + floor
  // (kept in its own group so the bunker view can hide it; with a bunker the floor has a hole over the stairs down)
  const slab0 = new THREE.Group(); g.add(slab0); g.userData.slab0 = slab0;
  const holes = new Set();
  if (cfg.down && cfg.sd) { const [dx, dz] = DIRS[cfg.sd.r]; holes.add(`${cfg.sd.x},${cfg.sd.z}`); holes.add(`${cfg.sd.x + dx},${cfg.sd.z + dz}`); }
  if (!holes.size) {
    box(slab0, w * CELL + 0.6, cfg.found === 'raised' ? 0.5 : 0.2, d * CELL + 0.6, '#8d8a84', x0 + w, cfg.found === 'raised' ? -0.2 : -0.08, z0 + d);
    box(slab0, w * CELL, 0.06, d * CELL, floorCol, x0 + w, 0.03, z0 + d).receiveShadow = true;
  } else {
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      if (holes.has(`${i},${j}`)) continue;
      box(slab0, CELL, cfg.found === 'raised' ? 0.5 : 0.2, CELL, '#8d8a84', x0 + i * CELL + 1, cfg.found === 'raised' ? -0.2 : -0.08, z0 + j * CELL + 1);
      box(slab0, CELL, 0.06, CELL, floorCol, x0 + i * CELL + 1, 0.03, z0 + j * CELL + 1).receiveShadow = true;
    }
  }
  // One floor's walls and furniture. oy lifts it to the upper floor.
  const level = (hh_, vv_, furn, oy, W = w, D = d, ox = 0, oz = 0, wc = wallC) => {
    const lg = new THREE.Group(); lg.position.y = oy; g.add(lg);
    // Inside, every wall is built twice: full height and cut low. houseCut() shows the low one for walls between the camera and you.
    lg.userData.walls = [];
    const wall = (x, z, alongX, e) => {
      if (e === E.NONE) return;
      const build = (hh, into) => {
        const mk = (l, h, y, off, c, extra) => box(into, alongX ? l : T, h, alongX ? T : l, c || wc, alongX ? x + off : x, y, alongX ? z : z + off, extra);
        if (e === E.WALL) { mk(CELL, hh, hh / 2, CELL / 2); mk(CELL + 0.05, 0.08, hh, CELL / 2, trimC); }
        else if (e === E.WINDOW) {
          mk(CELL, 0.9, 0.45, CELL / 2); if (hh > 1.1) { mk(CELL, hh - 2.1, (hh + 2.1) / 2, CELL / 2); mk(CELL * 0.8, 1.2, 1.5, CELL / 2, '#bfe3f5', { transparent: true, opacity: 0.45, emissive: '#bfe3f5', emissiveIntensity: 0.2 }); }
        } else if (e === E.DOOR) {
          mk(0.25, 2.2, 1.1, 0.12, trimC); mk(0.25, 2.2, 1.1, CELL - 0.12, trimC); mk(CELL, hh - 2.2 > 0 ? hh - 2.2 : 0.01, hh > 2.2 ? (hh + 2.2) / 2 : 2.2, CELL / 2, wc);
        }
      };
      if (!opts.inside) { build(H, lg); return; }
      const tall = new THREE.Group(), low = new THREE.Group(); low.visible = false; lg.add(tall, low);
      build(H, tall); build(1.1, low);
      lg.userData.walls.push({ x: alongX ? x + CELL / 2 : x, z: alongX ? z : z + CELL / 2, tall, low, cut: false });
    };
    for (let j = 0; j <= D; j++) for (let i = 0; i < W; i++) wall(x0 + (ox + i) * CELL, z0 + (oz + j) * CELL, true, hh_[j][i]);
    for (let j = 0; j < D; j++) for (let i = 0; i <= W; i++) wall(x0 + (ox + i) * CELL, z0 + (oz + j) * CELL, false, vv_[j][i]);
    for (const f of furn) furniture(lg, f, x0 + (ox + f.x) * CELL + 1, z0 + (oz + f.z) * CELL + 1, furn);
    return lg;
  };
  g.userData.lv0 = level(cfg.h, cfg.v, cfg.furn, 0);
  // The bunker: concrete floor and walls, a rectangle of the footprint dug three metres down.
  if (cfg.down && cfg.sd) {
    const D = cfg.down;
    g.userData.lvm = level(D.h, D.v, D.furn, -LEVEL_H, D.w, D.d, D.x, D.z, '#8a8d92');
    for (let j = 0; j < D.d; j++) for (let i = 0; i < D.w; i++) box(g.userData.lvm, CELL, 0.2, CELL, '#5d6066', x0 + (D.x + i) * CELL + 1, -0.1, z0 + (D.z + j) * CELL + 1);
    box(g.userData.lvm, 60, 0.1, 60, '#26262a', 0, -0.25, 0);   // earth all round, so nothing shows through under the floor
    g.userData.stairsDown = stairs(cfg, '#7a7d82', cfg.sd, true);
    g.add(g.userData.stairsDown);
  }
  // front door leaf seen from outside
  if (!opts.inside) { const dc = doorColumn(cfg); box(g, 1.5, 2.1, 0.08, '#4a2f1f', x0 + dc * CELL + 1, 1.05, z0 + d * CELL + 0.02); }
  // The garden (inside view only): a fence round the yard and the pool tiles. Tile (a, b) is centred at x = 2a, z = 2b + 0.5.
  if (opts.inside && cfg.h[0].includes(E.DOOR)) {
    const gd = new THREE.Group(); g.add(gd);
    box(gd, 18.2, 0.9, 0.1, '#7a5a3a', 0, 0.45, -9); box(gd, 0.1, 0.9, 18.2, '#7a5a3a', -9, 0.45, 0); box(gd, 0.1, 0.9, 18.2, '#7a5a3a', 9, 0.45, 0);
    const tiles = cfg.yard || [];
    for (const t of tiles) {
      const tg = new THREE.Group(); tg.position.set(2 * t.a, 0, 2 * t.b + 0.5); gd.add(tg);
      poolTile(tg, (dx, dz) => tiles.some((q) => q.a === t.a + dx && q.b === t.b + dz));
    }
  }
  let top = 0;
  if (two) {
    top = LEVEL_H;
    g.userData.lv1 = level(cfg.up.h, cfg.up.v, cfg.up.furn, LEVEL_H);
    // upper floor slab with a hole over the stairs (inside the walls of lv1 so it hides with it)
    const slab = new THREE.Group(); g.userData.lv1.add(slab); slab.position.y = -LEVEL_H;
    const hole = new Set(); { const [dx, dz] = DIRS[cfg.st.r]; hole.add(`${cfg.st.x},${cfg.st.z}`); hole.add(`${cfg.st.x + dx},${cfg.st.z + dz}`); }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      if (hole.has(`${i},${j}`)) continue;
      box(slab, CELL, 0.2, CELL, '#8d8a84', x0 + i * CELL + 1, LEVEL_H - 0.1, z0 + j * CELL + 1);
      box(slab, CELL, 0.06, CELL, floorCol, x0 + i * CELL + 1, LEVEL_H + 0.03, z0 + j * CELL + 1);
    }
    g.userData.stairs = stairs(cfg, floorCol === '#d9d6cc' ? '#b9b5a8' : '#8a6a4a');
    g.add(g.userData.stairs);
  }
  if (opts.roof) {
    const rc = cfg.roof.c, W = w * CELL + 1, D = d * CELL + 1, cx = x0 + w, cz = z0 + d;
    if (cfg.roof.t === 'flat') { box(g, W, 0.25, D, rc, cx, top + H + 0.12, cz); box(g, W, 0.35, 0.15, '#cfcfcf', cx, top + H + 0.3, cz - D / 2); }
    else {
      const rise = cfg.roof.t === 'hip' ? 1.3 : 1.8;
      const sh = new THREE.Shape(); sh.moveTo(-D / 2, 0); sh.lineTo(D / 2, 0); sh.lineTo(0, rise); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false });
      const m = new THREE.Mesh(geo, M(rc)); m.rotation.y = Math.PI / 2; m.position.set(cx - W / 2, top + H, cz); g.add(m);
    }
  }
  return g;
}

// Walls on the camera's side of you are cut down to 1.1 m so you can always see in; the others stay tall.
export function houseCut(g, camX, camZ, px, pz) {
  let cx = camX - px, cz = camZ - pz; const n = Math.hypot(cx, cz) || 1; cx /= n; cz /= n;
  for (const lv of [g.userData.lv0, g.userData.lv1, g.userData.lvm]) {
    if (!lv || !lv.visible || !lv.userData.walls) continue;
    for (const w of lv.userData.walls) {
      const cut = (w.x - px) * cx + (w.z - pz) * cz > 0.4;
      if (cut !== w.cut) { w.cut = cut; w.tall.visible = !cut; w.low.visible = cut; }
    }
  }
}

// Show only the floor you are standing on (inside view). The stairs and the ground slab stay visible.
export function showLevel(g, lv) {
  const u = g.userData;
  if (u.lv0) u.lv0.visible = lv === 0;
  if (u.lv1) u.lv1.visible = lv === 1;
  if (u.lvm) u.lvm.visible = lv === -1;
  if (u.slab0) u.slab0.visible = lv >= 0;
  if (u.stairs) u.stairs.visible = lv >= 0;
  if (u.stairsDown) u.stairsDown.visible = lv <= 0;
}

export function disposeHouse(g) { g.traverse((n) => { if (n.geometry && !boxes.has(n.geometry.__k) && n.geometry.type !== 'BoxGeometry') n.geometry.dispose(); }); }
