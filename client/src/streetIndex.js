// Finds the name of the street you are standing on. Roads that have a name in the map data are put in a grid of 40 m cells,
// so asking "which street is this?" costs a handful of distance checks. Roads without a name are left out on purpose.
const CELL = 40;
const ck = (i, j) => i * 100003 + j;

export function makeGrid() { return new Map(); }

export function addRoad(grid, r) {
  if (!r || !r.n || !r.p || r.p.length < 2) return;
  const road = { n: String(r.n), w: r.w || 6, p: r.p };
  const seen = new Set();
  for (let q = 1; q < r.p.length; q++) {
    const a = r.p[q - 1], b = r.p[q], len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(len / (CELL / 2)));
    for (let s = 0; s <= steps; s++) {
      const x = a[0] + (b[0] - a[0]) * s / steps, z = a[1] + (b[1] - a[1]) * s / steps;
      const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {   // a road also counts in the cells next to it, so its edge is found
        const k = ck(ci + di, cj + dj);
        if (seen.has(k)) continue;
        seen.add(k);
        let list = grid.get(k); if (!list) { list = []; grid.set(k, list); }
        list.push(road);
      }
    }
  }
}

// The name of the nearest named road within its own width (plus a pavement), or ''.
export function nameAt(grids, x, z) {
  const k = ck(Math.floor(x / CELL), Math.floor(z / CELL));
  let best = '', bd = 1e9;
  for (const grid of grids) {
    const list = grid.get(k); if (!list) continue;
    for (const r of list) {
      const reach = r.w / 2 + 4;
      for (let q = 1; q < r.p.length; q++) {
        const a = r.p[q - 1], b = r.p[q], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
        let t = l2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
        if (d <= reach && d < bd) { bd = d; best = r.n; }
      }
    }
  }
  return best;
}
