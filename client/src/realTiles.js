// Adulthood: the real cities. Draws the OpenStreetMap tiles (public/maps/real/<city>/<i>_<j>.json) around the camera.
// Kept light on purpose: one shared material, a tile is only downloaded when you get close, each tile is cut into 150 m chunks that
// are built when they come into range and freed when you leave, buildings under 3 m high are flat blocks, and water and parks are
// triangulated a few per frame so walking never hitches.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CH = 150;          // chunk size, metres
const SHOW = 340;        // chunks closer than this are drawn
const DROP = 480;        // chunks further than this are freed
const PER_FRAME = 2;     // most chunks built in one frame
const AREA_PER_FRAME = 2;
const ROAD = { motorway: '#4a4a50', motorway_link: '#4a4a50', trunk: '#4a4a50', trunk_link: '#4a4a50', primary: '#55555c', primary_link: '#55555c', secondary: '#66666c', secondary_link: '#66666c', tertiary: '#77777c', tertiary_link: '#77777c' };
const PAL = ['#e8d9c0', '#d9b99b', '#c98a6a', '#bfc9d6', '#e6e1d4', '#d6c4a8'];
const hash = (a, b) => (Math.imul((a * 73856093) ^ (b * 19349663), 2654435761) >>> 0) / 4294967296;
const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

function paint(g, c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const upNormals = (ng) => { const n = ng.attributes.position.count, nn = new Float32Array(n * 3); for (let i = 0; i < n; i++) nn[i * 3 + 1] = 1; ng.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); return ng; };
function flat(pts, y, c) {
  if (pts.length < 3) return null;
  const v = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  let tri; try { tri = THREE.ShapeUtils.triangulateShape(v, []); } catch { return null; }
  if (!tri.length) return null;
  const pos = new Float32Array(v.length * 3); v.forEach((p, i) => pos.set([p.x, y, p.y], i * 3));
  const up = tri.map(([a, b, c2]) => { const u = [v[b].x - v[a].x, v[b].y - v[a].y], w = [v[c2].x - v[a].x, v[c2].y - v[a].y]; return u[1] * w[0] - u[0] * w[1] >= 0 ? [a, b, c2] : [a, c2, b]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(up.flat());
  return paint(upNormals(g.toNonIndexed()), c);
}
function ribbon(pts, w, y, c) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    pos.push(pts[i][0] - dz * w / 2, y, pts[i][1] + dx * w / 2, pts[i][0] + dz * w / 2, y, pts[i][1] - dx * w / 2);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return paint(upNormals(g.toNonIndexed()), c);
}
// A window texture: one bay (a window on a plain wall). The top-left corner stays plain, so roofs, roads and ground (which have no uv) show only their own colour.
function windowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#c9c9c9'; g.fillRect(0, 56, 64, 8);                    // a floor band
  g.fillStyle = '#9aa0a6'; g.fillRect(17, 15, 30, 34);                    // window frame
  g.fillStyle = '#3d4d5e'; g.fillRect(20, 18, 24, 28);                    // glass
  g.fillStyle = '#9fb4c8'; g.fillRect(20, 18, 24, 6);                     // sky reflection
  g.fillStyle = '#9aa0a6'; g.fillRect(31, 18, 2, 28);                     // bar
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}
const BAY = 3.4, FLOOR = 3.2;
const ROOFS = ['#9c4a35', '#7d4636', '#a0522d', '#6b6f76', '#8a3f30', '#5d5f66'];
function building(pts, h, c, roofC, r, roofPal) {
  const ring = pts.slice();
  if (ring.length > 2 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
  let mx = 0, mz = 0; for (const p of ring) { mx += p[0]; mz += p[1]; } mx /= ring.length; mz /= ring.length;
  { const a = ring[0], b = ring[1], dx = b[0] - a[0], dz = b[1] - a[1]; if ((-dz) * ((a[0] + b[0]) / 2 - mx) + dx * ((a[1] + b[1]) / 2 - mz) < 0) ring.reverse(); }
  const n = ring.length, wp = [], wn = [], wu = [];
  const floors = Math.max(1, Math.round(h / FLOOR));
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n]; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    const bays = Math.max(1, Math.round(L / BAY));
    wp.push(a[0], 0, a[1], b[0], 0, b[1], b[0], h, b[1], a[0], 0, a[1], b[0], h, b[1], a[0], h, a[1]); for (let k = 0; k < 6; k++) wn.push(nx, 0, nz);
    wu.push(0, 0, bays, 0, bays, floors, 0, 0, bays, floors, 0, floors);
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2)); paint(wg, c);
  const parts = [wg];
  // area and how "box-like" the footprint is: small, simple buildings get a pitched roof; bigger ones a flat roof
  let area = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]); }
  area = Math.abs(area) / 2;
  const boxy = area / Math.max(1, (x1 - x0) * (z1 - z0));
  if (n <= 8 && n >= 3 && area < 320 && h <= 10 && boxy > 0.5) {
    const rise = Math.min(2.8, 1.2 + Math.sqrt(area) * 0.08), rc = col(roofPal[Math.floor(r * 53) % roofPal.length]);
    const pp = [], nn = [];
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const ux = b[0] - a[0], uy = 0, uz = b[1] - a[1], vx = mx - a[0], vy = rise, vz = mz - a[1];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      pp.push(a[0], h, a[1], b[0], h, b[1], mx, h + rise, mz); for (let k = 0; k < 3; k++) nn.push(nx, ny, nz);
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); paint(rg, rc);
    parts.push(rg);
  } else {
    const rg = flat(ring, h, roofC); if (rg) parts.push(rg);
    // a low rim around a flat roof
    const rim = []; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([a[0], h, a[1], b[0], h, b[1], b[0], h + 0.7, b[1], a[0], h, a[1], b[0], h + 0.7, b[1], a[0], h + 0.7, a[1]], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], 3)); rim.push(paint(q, roofC)); }
    parts.push(...rim);
  }
  return parts;
}
function inPoly(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
function merge(parts, groups = false) {
  const ok = parts.filter((g) => g && g.attributes.position.count > 0);
  if (!ok.length) return null;
  for (const g of ok) {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));   // (0,0) is the plain corner of the window texture
  }
  const m = mergeGeometries(ok, groups); for (const g of ok) g.dispose(); return m;
}

// info: { id: 'enugu', half, tile, n }  (the server's index.json). Returns { group, update(x, z), stats(), dispose() }
// The folder is public/maps/real; if it was put in public/map/real by mistake, that one is used instead.
let realBase = '/maps/real';
async function getTile(cityId, k) {
  for (let n = 0; n < 2; n++) {
    try { const r = await fetch(`${realBase}/${cityId}/${k}.json`); if (r.ok && /json/i.test(r.headers.get('content-type') || '')) return await r.json(); } catch { /* next */ }
    if (n === 0 && realBase === '/maps/real') { const alt = '/map/real'; try { const r2 = await fetch(`${alt}/${cityId}/index.json`); if (r2.ok && /json/i.test(r2.headers.get('content-type') || '')) { realBase = alt; continue; } } catch { /* none */ } }
    break;
  }
  return null;
}
import { makeGrid, addRoad, nameAt } from './streetIndex.js';
import { newAcc, accGeometry, addRoadDetail, asphaltColour, rankOf, lampSpots, addLamp, signSpots, addSign, benchSpots, addBench, benchSeats } from './roadLook.js';
export function createRealTiles(cityId, half, T, N, theme = {}) {
  const group = new THREE.Group();
  const wtex = windowTex();
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#8a8470', side: THREE.DoubleSide });   // street-light bulbs: dull by day, glowing at night
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: wtex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });   // roads and grass lie almost flat on the ground: the offset stops them flickering
  const tiles = new Map();      // "i_j" -> { state: 'loading'|'ready'|'none', chunks: Map, areas: [] }
  const live = new Map();       // "i_j|cx,cz" -> Mesh
  const areaMeshes = new Map(); // "i_j" -> Mesh[]
  const areaQueue = [];         // polygons waiting to be triangulated
  let dead = false;
  const wl = theme.look && theme.look.walls ? Object.values(theme.look.walls).filter((v) => typeof v === 'string' && v[0] === '#') : [];
  const pal = wl.length ? wl.concat(PAL.slice(0, 3)) : PAL;   // each city's own wall colours
  const roofPal = theme.look && theme.look.roof ? [theme.look.roof, ...ROOFS.slice(0, 3), '#6b6f76'] : ROOFS;
  const GREEN = (theme.look && theme.look.parks && theme.look.parks[0]) || '#8fc47a';

  const tileKey = (i, j) => `${i}_${j}`;
  function loadTile(i, j) {
    const k = tileKey(i, j);
    if (tiles.has(k) || i < 0 || j < 0 || i >= N || j >= N) return;
    const t = { state: 'loading', chunks: new Map(), areas: [], i, j, names: makeGrid() };
    tiles.set(k, t);
    getTile(cityId, k).then((d) => {
      if (dead) return;
      if (!d) { t.state = 'none'; return; }
      const slot = (x, z) => { const ck = `${Math.floor(x / CH)},${Math.floor(z / CH)}`; let s = t.chunks.get(ck); if (!s) { s = { x: (Math.floor(x / CH) + 0.5) * CH, z: (Math.floor(z / CH) + 0.5) * CH, roads: [], blds: [] }; t.chunks.set(ck, s); } return s; };
      for (const r of d.roads || []) {
        addRoad(t.names, r);
        let piece = [r.p[0]], cur = null;
        for (let q = 1; q < r.p.length; q++) {
          const a = r.p[q - 1], b = r.p[q], s = slot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          if (cur && s !== cur) { if (piece.length > 1) cur.roads.push({ p: piece, w: r.w, c: r.c, b: r.b }); piece = [a]; }
          cur = s; piece.push(b);
        }
        if (cur && piece.length > 1) cur.roads.push({ p: piece, w: r.w, c: r.c, b: r.b });
      }
      for (const b of d.buildings || []) { let cx = 0, cz = 0; for (const p of b.p) { cx += p[0]; cz += p[1]; } cx /= b.p.length; cz /= b.p.length; slot(cx, cz).blds.push({ p: b.p, h: b.h, cx, cz }); }
      for (const g of d.green || []) t.areas.push({ p: g.p, y: 0.03, c: col(GREEN) });
      for (const w of d.water || []) t.areas.push({ p: w.p, y: 0.045, c: col('#6fb3e0') });
      t.state = 'ready';
      for (const a of t.areas) areaQueue.push({ t, a });
    }).catch(() => { t.state = 'none'; });
  }
  // Benches beside one road of a chunk (not inside a building, never on a bridge).
  const benchesOf = (s, r) => (r.b ? [] : benchSpots(r.p, r.w, r.c).filter((b) => !s.blds.some((q) => q.p && inPoly(b.x, b.z, q.p))));
  function buildChunk(s) {
    const parts = [];
    const acc = newAcc();
    s.roads.sort((a, b) => a.w - b.w).forEach((r, i) => {
      const y = (r.b ? 0.12 : 0.06) + rankOf(r.c) * 0.012 + Math.min(i, 60) * 0.00003;   // bigger roads lie on top of smaller ones where they cross
      parts.push(ribbon(r.p, r.w, y, asphaltColour(r.c, r.p[0][0] * 0.01 + r.p[0][1] * 0.013)));
      addRoadDetail(acc, r.p, r.w, r.c, y, r.b ? y - 0.03 : 0.05);
    });
    parts.push(accGeometry(acc));
    const lampDark = newAcc(), lampBulb = newAcc();
    for (const r of s.roads) {
      if (r.b) continue;
      for (const l of lampSpots(r.p, r.w, r.c)) { if (s.blds.some((b) => b.p && inPoly(l.x, l.z, b.p))) continue; addLamp(lampDark, lampBulb, l.x, l.z, l.ax, l.az); }
      for (const g of signSpots(r.p, r.w, r.c)) { if (s.blds.some((b) => b.p && inPoly(g.x, g.z, b.p))) continue; addSign(lampDark, g); }
      for (const b of benchesOf(s, r)) addBench(lampDark, b);
    }
    parts.push(accGeometry(lampDark));
    for (const b of s.blds) {
      const r = hash(Math.round(b.cx), Math.round(b.cz)); const h = b.h || 3.2 + Math.floor(r * 3) * 3.2;
      const wall = col(pal[Math.floor(r * 97) % pal.length], 0.9 + r * 0.15), roof = col(pal[(Math.floor(r * 97) + 2) % pal.length], 0.6);
      for (const g of building(b.p, h, wall, roof, r, roofPal)) parts.push(g);
    }
    const geo = merge(parts); if (!geo) return null;
    const bg = accGeometry(lampBulb);
    let m;
    if (bg) { const both = merge([geo, bg], true); m = new THREE.Mesh(both, [mat, bulbMat]); } else m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; return m;
  }
  function dropTile(k) {
    for (const [lk, m] of [...live]) if (lk.startsWith(k + '|')) { if (m) { group.remove(m); m.geometry.dispose(); } live.delete(lk); }
    const am = areaMeshes.get(k); if (am) { for (const m of am) { group.remove(m); m.geometry.dispose(); } areaMeshes.delete(k); }
    tiles.delete(k);
  }
  let frame = 0;
  return {
    group,
    streetAt(x, z) { const t = tiles.get(tileKey(Math.floor((x + half) / T), Math.floor((z + half) / T))); const ts = [t]; for (const [dx, dz] of [[-20, 0], [20, 0], [0, -20], [0, 20]]) { const u = tiles.get(tileKey(Math.floor((x + dx + half) / T), Math.floor((z + dz + half) / T))); if (u && u !== t) ts.push(u); } return nameAt(ts.filter((u) => u && u.state === 'ready').map((u) => u.names), x, z); },
    // Every bench seat within 12 m of (x, z): { x, z, f }.
    seats(x, z) {
      const out = [], t = tiles.get(tileKey(Math.floor((x + half) / T), Math.floor((z + half) / T)));
      if (!t || t.state !== 'ready') return out;
      for (const s of t.chunks.values()) {
        if (Math.abs(s.x - x) > CH + 20 || Math.abs(s.z - z) > CH + 20) continue;
        for (const r of s.roads) for (const b of benchesOf(s, r)) if (Math.hypot(b.x - x, b.z - z) < 12) out.push(...benchSeats(b));
      }
      return out;
    },
    get tilesLoaded() { return [...tiles.values()].filter((t) => t.state === 'ready').length; },
    // d is how bright the world is (1 = day). The street-light bulbs glow when it is dark.
    setLight(d) { const k = Math.max(0, Math.min(1, (0.75 - d) / 0.5)); bulbMat.color.setRGB(0.54 + 0.46 * k, 0.52 + 0.4 * k, 0.44 + 0.1 * k); },
    update(x, z) {
      if (dead) return;
      frame++;
      const ci = Math.floor((x + half) / T), cj = Math.floor((z + half) / T);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        // only the tiles that are near enough to matter
        const i = ci + di, j = cj + dj; const cx = -half + (i + 0.5) * T, cz = -half + (j + 0.5) * T;
        if (Math.abs(cx - x) < T / 2 + SHOW && Math.abs(cz - z) < T / 2 + SHOW) loadTile(i, j);
      }
      // triangulate water and parks a few at a time
      for (let n = 0; n < AREA_PER_FRAME && areaQueue.length; n++) {
        const { t, a } = areaQueue.shift();
        if (!tiles.has(tileKey(t.i, t.j)) || tiles.get(tileKey(t.i, t.j)) !== t) continue;
        const g = a.p.length > 1500 ? null : flat(a.p, a.y, a.c);
        if (!g) continue;
        const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m);
        const k = tileKey(t.i, t.j); if (!areaMeshes.has(k)) areaMeshes.set(k, []); areaMeshes.get(k).push(m);
      }
      let built = 0;
      for (const [k, t] of tiles) {
        if (t.state !== 'ready') continue;
        const far = Math.hypot(-half + (t.i + 0.5) * T - x, -half + (t.j + 0.5) * T - z) > T * 1.2 + DROP;
        if (far) { dropTile(k); continue; }
        for (const [ck, s] of t.chunks) {
          const lk = k + '|' + ck, d = Math.hypot(s.x - x, s.z - z), m = live.get(lk);
          if (d < SHOW && m === undefined && built < PER_FRAME) { const mesh = buildChunk(s); live.set(lk, mesh || null); if (mesh) group.add(mesh); built++; }
          else if (d > DROP && m !== undefined) { if (m) { group.remove(m); m.geometry.dispose(); } live.delete(lk); }
        }
      }
    },
    stats() { let n = 0; for (const m of live.values()) if (m) n += m.geometry.attributes.position.count / 3; return { tiles: tiles.size, chunks: live.size, triangles: Math.round(n) }; },
    dispose() {
      dead = true;
      for (const m of live.values()) if (m) m.geometry.dispose();
      for (const arr of areaMeshes.values()) for (const m of arr) m.geometry.dispose();
      live.clear(); tiles.clear(); areaMeshes.clear(); areaQueue.length = 0;
      mat.dispose(); wtex.dispose();
    },
  };
}
