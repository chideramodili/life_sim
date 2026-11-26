// How a road looks: asphalt colour for its class, a pavement or sandy shoulder under it, white edge lines, a dashed centre line
// and a double yellow line on the big roads. Everything is flat coloured triangles pushed into one list per chunk, so it adds
// no textures and no extra draw calls (the chunk is still one mesh).
import * as THREE from 'three';

const ASPHALT = {
  motorway: '#3c3c42', motorway_link: '#3f3f45', trunk: '#404046', trunk_link: '#434349', primary: '#45454b', primary_link: '#48484e',
  secondary: '#4c4c52', secondary_link: '#4f4f55', tertiary: '#55555b', tertiary_link: '#58585e',
  residential: '#5e5e63', living_street: '#68646a', unclassified: '#6b655f', service: '#66635f',
};
const SANDY = { track: '#b39b72', path: '#b8a27c', footway: '#b8b0a0', pedestrian: '#b8b0a0', cycleway: '#6f8f72', steps: '#a8a090' };
const RANK = { motorway: 5, motorway_link: 4, trunk: 5, trunk_link: 4, primary: 4, primary_link: 3, secondary: 3, secondary_link: 2, tertiary: 2, tertiary_link: 1 };
const PAVED_BIG = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);
const WHITE = new THREE.Color('#e9e9e4'), YELLOW = new THREE.Color('#e3b93a');
const cache = new Map();
const colorOf = (hex) => { let c = cache.get(hex); if (!c) { c = new THREE.Color(hex); cache.set(hex, c); } return c; };

export const rankOf = (c) => RANK[c] || 0;
// The asphalt colour, a little different on every road so a district is not one flat grey.
export function asphaltColour(c, seed) {
  const hex = ASPHALT[c] || SANDY[c] || '#62626a';
  const k = 0.93 + (Math.abs(Math.sin(seed * 12.9898)) % 1) * 0.14;
  return colorOf(hex).clone().multiplyScalar(k);
}
export const isUnpaved = (c) => Boolean(SANDY[c]);

export function newAcc() { return { pos: [], col: [] }; }

function quad(acc, ax, az, bx, bz, cx, cz, dx, dz, y, c) {
  acc.pos.push(ax, y, az, bx, y, bz, cx, y, cz, ax, y, az, cx, y, cz, dx, y, dz);
  for (let i = 0; i < 6; i++) acc.col.push(c.r, c.g, c.b);
}
// A strip along the road, `off` metres to the side of the centre line and `hw` half-width.
function strip(acc, pts, off, hw, y, c) {
  let prev = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const nx = -dz, nz = dx;
    const l = [pts[i][0] + nx * (off - hw), pts[i][1] + nz * (off - hw)], r = [pts[i][0] + nx * (off + hw), pts[i][1] + nz * (off + hw)];
    if (prev) quad(acc, prev[0][0], prev[0][1], prev[1][0], prev[1][1], r[0], r[1], l[0], l[1], y, c);
    prev = [l, r];
  }
}
// A dashed line: `dash` metres painted, `gap` metres bare.
function dashed(acc, pts, off, hw, y, c, dash, gap) {
  let phase = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.01) continue;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz, nz = dx;
    let s = 0;
    while (s < len) {
      const inDash = phase < dash, end = Math.min(len, s + (inDash ? dash - phase : dash + gap - phase));
      if (inDash && end - s > 0.2) {
        const x0 = a[0] + dx * s + nx * off, z0 = a[1] + dz * s + nz * off, x1 = a[0] + dx * end + nx * off, z1 = a[1] + dz * end + nz * off;
        quad(acc, x0 - nx * hw, z0 - nz * hw, x0 + nx * hw, z0 + nz * hw, x1 + nx * hw, z1 + nz * hw, x1 - nx * hw, z1 - nz * hw, y, c);
      }
      phase = (phase + (end - s)) % (dash + gap); s = end;
    }
  }
}

// Everything that goes on or beside one road. `y` is the road surface height, `groundY` the height of the pavement.
export function addRoadDetail(acc, pts, w, c, y, groundY) {
  if (SANDY[c]) return;                                   // tracks and footpaths stay plain
  const big = c === 'motorway' || c === 'trunk' || c === 'primary' || c === 'secondary' || c === 'tertiary';
  // pavement (big roads) or a sandy shoulder (small roads), wider than the road and lying under it
  if (big) strip(acc, pts, 0, w / 2 + 1.6, groundY, colorOf('#b7b4ab'));
  else if (PAVED_BIG.has(c)) strip(acc, pts, 0, w / 2 + 0.9, groundY, colorOf('#b29f80'));
  if (!big) addPotholes(acc, pts, w, c, y);
  for (const b of bumpSpots(pts, w, c)) addBump(acc, b, w, y);
  if (!big || w < 7) return;
  const m = y + 0.006, e = w / 2 - 0.45;
  strip(acc, pts, e, 0.1, m, WHITE); strip(acc, pts, -e, 0.1, m, WHITE);                    // edge lines
  if (w >= 12) {
    strip(acc, pts, 0.17, 0.07, m, YELLOW); strip(acc, pts, -0.17, 0.07, m, YELLOW);          // double yellow centre
    if (w >= 14) { dashed(acc, pts, w / 4, 0.08, m, WHITE, 3, 6); dashed(acc, pts, -w / 4, 0.08, m, WHITE, 3, 6); }
  } else dashed(acc, pts, 0, 0.1, m, WHITE, 3, 6);                                           // dashed centre
}

export function accGeometry(acc) {
  if (!acc.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3));
  const n = acc.pos.length / 3, nn = new Float32Array(n * 3); for (let i = 0; i < n; i++) nn[i * 3 + 1] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  return g;
}

// ---------- Street lights ----------
// Dark pole, arm and lamp head (one list) and a small bulb panel under the head (another list, so it can glow at night).
const LIT_CLASSES = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const LAMP_GAP = 38, LAMP_MAX = 60;
const POLE = new THREE.Color('#2f3036');
// Points beside the road where a lamp stands, with the direction its arm reaches (toward the road).
export function lampSpots(pts, w, c) {
  if (!LIT_CLASSES.has(c)) return [];
  const out = []; let carry = LAMP_GAP * 0.5, side = 1;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.5) continue;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz, nz = dx;
    let s = carry;
    while (s < len) { const x = a[0] + dx * s + nx * side * (w / 2 + 1.6), z = a[1] + dz * s + nz * side * (w / 2 + 1.6); out.push({ x, z, ax: -nx * side, az: -nz * side }); side = -side; s += LAMP_GAP; }
    carry = s - len;
  }
  return out.slice(0, LAMP_MAX);
}
function box(acc, cx, cy, cz, hx, hy, hz, ang, col) {
  const co = Math.cos(ang), si = Math.sin(ang), P = (sx, sy, sz) => [cx + sx * hx * co + sz * hz * si, cy + sy * hy, cz - sx * hx * si + sz * hz * co];
  const c = [P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)];
  for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7]]) {
    for (const k of [f[0], f[2], f[1], f[0], f[3], f[2]]) { acc.pos.push(c[k][0], c[k][1], c[k][2]); acc.col.push(col.r, col.g, col.b); }
  }
}
export function addLamp(dark, bulb, x, z, ax, az) {
  const ang = Math.atan2(ax, az);                                    // the arm's long axis points along (ax, az)
  box(dark, x, 3.0, z, 0.09, 3.0, 0.09, 0, POLE);                    // pole
  box(dark, x + ax * 0.8, 6.0, z + az * 0.8, 0.07, 0.07, 0.85, ang, POLE);   // arm
  box(dark, x + ax * 1.55, 5.93, z + az * 1.55, 0.2, 0.07, 0.45, ang, POLE); // head
  const bx = x + ax * 1.55, bz = z + az * 1.55, co = Math.cos(ang), si = Math.sin(ang), W = 0.15, Ld = 0.4, y = 5.85;
  const q = [[-W, -Ld], [W, -Ld], [W, Ld], [-W, Ld]].map(([u, v]) => [bx + u * co + v * si, bz - u * si + v * co]);
  for (const y2 of [y, 6.03]) for (const k of [0, 1, 2, 0, 2, 3]) { bulb.pos.push(q[k][0], y2, q[k][1]); bulb.col.push(1, 1, 1); }   // under the head and, for the high camera, on top
}

// ---------- Speed bumps and road signs ----------
// A bump is a low yellow and black striped ridge across the road (flat coloured boxes in the same list as the road paint, so no extra draw calls).
// Small and mid roads get one now and then, always at the same places for the same road. A yellow warning sign stands a little before each bump,
// and the big roads get a green direction board every so often. Signs are plain coloured boards (no text) added to the street-light mesh.
const BUMP_CLASSES = new Set(['residential', 'unclassified', 'living_street', 'tertiary', 'service']);
const SIGN_CLASSES = new Set(['primary', 'secondary', 'tertiary', 'trunk']);
const YELLOW_B = new THREE.Color('#e8c32e'), BLACK_B = new THREE.Color('#26262a'), GREY = new THREE.Color('#8a8d93');
const GREEN_B = new THREE.Color('#1f6b45'), WHITE_B = new THREE.Color('#ececea');
// Walk along a road and call fn(x, z, dx, dz) every `gap` metres (the first one after `first`).
function along(pts, first, gap, fn) {
  let carry = first;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.5) continue;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    let s = carry;
    while (s < len) { fn(a[0] + dx * s, a[1] + dz * s, dx, dz); s += typeof gap === 'function' ? gap(a[0] + dx * s, a[1] + dz * s) : gap; }
    carry = s - len;
  }
}
export function bumpSpots(pts, w, c) {
  if (!BUMP_CLASSES.has(c) || w < 4 || w > 12) return [];
  const out = [];
  along(pts, 30 + rnd(pts[0][0] * 1.3 + pts[0][1]) * 50, (x, z) => 90 + rnd(x * 0.7 + z * 0.3) * 120, (x, z, dx, dz) => { if (rnd(x * 0.11 + z * 0.17) < 0.6) out.push({ x, z, dx, dz }); });
  return out.slice(0, 6);
}
function addBump(acc, b, w, y) {
  const nx = -b.dz, nz = b.dx, ang = Math.atan2(-nz, nx), seg = 0.9, n = Math.max(2, Math.floor(w / seg)), real = w / n;
  for (let k = 0; k < n; k++) {
    const o = (k + 0.5) * real - w / 2;
    box(acc, b.x + nx * o, y + 0.05, b.z + nz * o, real / 2, 0.05, 0.3, ang, k % 2 ? BLACK_B : YELLOW_B);
  }
}
// Spots for signs: [{ x, z, dx, dz, kind }], standing beside the road on the pavement. dx,dz is the direction of the road there.
export function signSpots(pts, w, c) {
  const out = [];
  for (const b of bumpSpots(pts, w, c)) out.push({ x: b.x - b.dx * 14 + -b.dz * (w / 2 + 1.0), z: b.z - b.dz * 14 + b.dx * (w / 2 + 1.0), dx: b.dx, dz: b.dz, kind: 'bump' });
  if (SIGN_CLASSES.has(c) && w >= 6) along(pts, 60 + rnd(pts[0][0] + pts[0][1] * 1.7) * 80, 170, (x, z, dx, dz) => { out.push({ x: x + -dz * (w / 2 + 2.2), z: z + dx * (w / 2 + 2.2), dx, dz, kind: 'name' }); });
  return out.slice(0, 10);
}
export function addSign(acc, sp) {
  const nx = -sp.dz, nz = sp.dx, ang = Math.atan2(-nz, nx);   // the board's wide side runs across the road, its face looks along it
  if (sp.kind === 'bump') {
    box(acc, sp.x, 1.1, sp.z, 0.04, 1.1, 0.04, 0, GREY);
    box(acc, sp.x, 2.55, sp.z, 0.4, 0.4, 0.02, ang, BLACK_B);
    box(acc, sp.x, 2.55, sp.z, 0.34, 0.34, 0.035, ang, YELLOW_B);
  } else {
    box(acc, sp.x, 1.55, sp.z, 0.05, 1.55, 0.05, 0, GREY);
    box(acc, sp.x, 3.45, sp.z, 0.95, 0.34, 0.02, ang, WHITE_B);
    box(acc, sp.x, 3.45, sp.z, 0.89, 0.28, 0.035, ang, GREEN_B);
  }
}

// ---------- Benches ----------
// A bench on the pavement beside the bigger roads, facing the road, every so often. The same spots are used to draw it and to find a seat.
const BENCH_CLASSES = new Set(['primary', 'secondary', 'tertiary', 'residential', 'living_street']);
const WOOD = new THREE.Color('#8a5a35');
export function benchSpots(pts, w, c) {
  if (!BENCH_CLASSES.has(c) || w < 5) return [];
  const out = [];
  along(pts, 35 + rnd(pts[0][0] * 0.9 + pts[0][1] * 1.1) * 60, (x, z) => 110 + rnd(x * 0.13 + z * 0.29) * 130, (x, z, dx, dz) => {
    if (rnd(x * 0.21 + z * 0.07) < 0.55) { const nx = -dz, nz = dx; out.push({ x: x + nx * (w / 2 + 1.0), z: z + nz * (w / 2 + 1.0), dx, dz, ax: -nx, az: -nz }); }   // ax, az: toward the road
  });
  return out.slice(0, 8);
}
export function addBench(acc, b) {
  const ang = Math.atan2(-b.dz, b.dx);   // the bench's long side runs along the road
  box(acc, b.x, 0.46, b.z, 0.9, 0.04, 0.22, ang, WOOD);                                              // seat
  box(acc, b.x - b.ax * 0.2, 0.78, b.z - b.az * 0.2, 0.9, 0.2, 0.025, ang, WOOD);                    // back, on the side away from the road
  for (const k of [-0.75, 0.75]) box(acc, b.x + b.dx * k, 0.22, b.z + b.dz * k, 0.04, 0.22, 0.2, ang, BLACK_B);   // legs
}
// The two seats of a bench, facing the road: { x, z, f }.
export function benchSeats(b) { const f = Math.atan2(b.ax, b.az); return [{ x: b.x - b.dx * 0.5, z: b.z - b.dz * 0.5, f }, { x: b.x + b.dx * 0.5, z: b.z + b.dz * 0.5, f }]; }

// ---------- Potholes: dark, uneven patches on the small roads, the same every time for the same road ----------
const POTHOLE_CLASSES = new Set(['residential', 'unclassified', 'service', 'living_street']);
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const DARK = new THREE.Color('#2a2a2d');
function addPotholes(acc, pts, w, c, y) {
  if (!POTHOLE_CLASSES.has(c) || w < 4) return;
  let carry = 25 + rnd(pts[0][0] + pts[0][1]) * 40;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.5) continue;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz, nz = dx;
    let s = carry;
    while (s < len) {
      const x = a[0] + dx * s, z = a[1] + dz * s, h = rnd(x * 0.37 + z * 0.91);
      if (h < 0.45) {   // about every other candidate becomes a pothole
        const off = (rnd(h * 91 + 3) - 0.5) * (w * 0.6), cx = x + nx * off, cz = z + nz * off, r0 = 0.45 + rnd(h * 57 + 1) * 0.65;
        for (let k = 0; k < 8; k++) {
          const a1 = (k / 8) * Math.PI * 2, a2 = ((k + 1) / 8) * Math.PI * 2, r1 = r0 * (0.75 + rnd(h * 13 + k) * 0.5), r2 = r0 * (0.75 + rnd(h * 13 + ((k + 1) % 8)) * 0.5);
          acc.pos.push(cx, y + 0.004, cz, cx + Math.cos(a1) * r1, y + 0.004, cz + Math.sin(a1) * r1 * 0.8, cx + Math.cos(a2) * r2, y + 0.004, cz + Math.sin(a2) * r2 * 0.8);
          for (let q = 0; q < 3; q++) acc.col.push(DARK.r, DARK.g, DARK.b);
        }
      }
      s += 45 + rnd(x + z) * 60;
    }
    carry = s - len;
  }
}
