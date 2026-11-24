// Adulthood: House Builder (phone app). Quick Construction (ready-made houses) or Custom Construction (a grid you edit).
// The server checks every plan, charges the cost and saves it; this file only draws the editor and sends the plan.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const naira = (n) => '₦' + Math.round(n).toLocaleString('en-NG');
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k of Object.keys(attrs || {})) e.setAttribute(k, attrs[k]); return e; };
const EDGE_NAMES = ['Open', 'Wall', 'Door', 'Window'];
const clone = (o) => JSON.parse(JSON.stringify(o));

export function initHouse(socket) {
  const btn = el('button'); btn.id = 'houseBtn'; btn.hidden = true; btn.textContent = 'Builder';
  const panel = el('div', 'panel'); panel.id = 'housePanel'; panel.hidden = true;
  const head = el('div', 'sheetHead'); head.append(el('span', '', '🏗️ House builder'));
  const close = el('button', 'closeX', '×'); close.setAttribute('aria-label', 'Close'); head.append(close);
  const body = el('div'); body.id = 'houseBody';
  panel.append(head, body);
  document.body.append(btn, panel);
  const st = document.createElement('style');
  st.textContent = '#housePanel { bottom: 70px; right: 12px; width: min(400px, calc(100vw - 24px)); box-sizing: border-box; z-index: 8; max-height: 80vh; overflow-y: auto; }'
    + '@media (max-width: 600px) { #housePanel { left: 12px; right: 12px; width: auto; background: var(--bg); } }'
    + '.hbRow { padding: 10px; margin: 8px 0; border-radius: 12px; background: var(--bg2); border: 0.5px solid var(--line); } .hbTop { display: flex; justify-content: space-between; gap: 8px; font-weight: 700; } .hbSub { font-size: 12px; opacity: .8; margin-top: 3px; }'
    + '.hbBtns { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; } .hbGo { flex: 1; min-width: 90px; height: 36px; border: 0; border-radius: 10px; font-weight: 700; background: var(--hi); color: var(--on-hi); } .hbGo.alt { background: var(--bg); color: inherit; border: 0.5px solid var(--line); } .hbGo.on { outline: 2px solid var(--hi); } .hbGo:disabled { opacity: .5; }'
    + '.hbErr { color: #ff6b6b; font-size: 13px; margin-top: 6px; } .hbOk { color: #3ddc97; font-size: 13px; margin-top: 6px; }'
    + '.hbPal { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; } .hbPal button { width: 44px; height: 40px; font-size: 20px; border-radius: 8px; border: 0.5px solid var(--line); background: var(--bg); color: inherit; } .hbPal button.on { outline: 2px solid var(--hi); }'
    + '.hbSel { width: 100%; height: 34px; margin-top: 6px; border-radius: 8px; border: 0.5px solid var(--line); background: var(--bg); color: inherit; padding: 0 6px; } .hbLab { font-size: 12px; opacity: .8; margin-top: 8px; display: block; }'
    + '.hbCol { display: flex; gap: 8px; align-items: center; margin-top: 6px; } .hbCol input[type=color] { width: 44px; height: 32px; border: 0; padding: 0; background: none; }'
    + '#housePanel svg { width: 100%; height: auto; touch-action: manipulation; display: block; margin: 6px auto; background: var(--bg); border-radius: 8px; }';
  document.head.append(st);

  let d = null, sel = null /* {city,id} */, mode = 'home' /* home | custom */, cfg = null, tool = 'walls', furn = 'bed', hint = '', chk = null, dirty = false, timer = 0, floorNo = 0 /* 0 ground, 1 upper, -1 bunker, 2 garden */, friendNames = [];
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]], DIR_ARROW = ['↑', '→', '↓', '←'];
  const cur = () => (floorNo === -1 && cfg.down ? cfg.down : floorNo === 1 && cfg.up ? cfg.up : cfg);   // the floor being edited: { h, v, furn }
  const dim = () => (floorNo === -1 && cfg.down ? { w: cfg.down.w, d: cfg.down.d } : { w: cfg.w, d: cfg.d });
  const sdCells = () => { if (!cfg.sd) return []; const [dx, dz] = DIRS[cfg.sd.r]; return [[cfg.sd.x, cfg.sd.z], [cfg.sd.x + dx, cfg.sd.z + dz]]; };
  const bunkerCap = (n) => (n <= 4 ? 2 : n <= 8 ? 4 : n <= 14 ? 6 : 8);
  const stairCells = () => { if (!cfg.st) return []; const [dx, dz] = DIRS[cfg.st.r]; return [[cfg.st.x, cfg.st.z], [cfg.st.x + dx, cfg.st.z + dz]]; };
  // Which staircase (if any) covers a square of the floor being edited: 'up', 'down' or null. Ground floor shows both; the bunker uses local squares.
  const stairKind = (i, j) => {
    if (floorNo === -1) { if (!cfg.down) return null; return sdCells().some((c) => c[0] - cfg.down.x === i && c[1] - cfg.down.z === j) ? 'down' : null; }
    if (stairCells().some((c) => c[0] === i && c[1] === j) && floorNo !== 2) return 'up';
    if (floorNo === 0 && sdCells().some((c) => c[0] === i && c[1] === j)) return 'down';
    return null;
  };
  const onStair = (i, j) => stairKind(i, j) !== null;
  // Stairs down: the two squares and the landing must be inside the bunker, and the square behind them (the head) inside the house.
  const sdOk = (x, z, r) => { const D = cfg.down, [dx, dz] = DIRS[r]; const inR = (a, b) => a >= D.x && a < D.x + D.w && b >= D.z && b < D.z + D.d; if (!(inR(x, z) && inR(x + dx, z + dz) && inR(x + 2 * dx, z + 2 * dz) && x - dx >= 0 && z - dz >= 0 && x - dx < cfg.w && z - dz < cfg.d)) return false; if (cfg.st) { const sc = stairCells(), mine = [[x, z], [x + dx, z + dz]]; if (mine.some((c) => sc.some((q) => q[0] === c[0] && q[1] === c[1])) || mine.some((c) => c[0] === cfg.st.x - DIRS[cfg.st.r][0] && c[1] === cfg.st.z - DIRS[cfg.st.r][1]) || sc.some((q) => q[0] === x - dx && q[1] === z - dz)) return false; } return true; };
  const bunkerBlank = (x, z, w, dd) => { const h = Array.from({ length: dd + 1 }, () => Array(w).fill(0)), v = Array.from({ length: dd }, () => Array(w + 1).fill(0)); for (let i = 0; i < w; i++) { h[0][i] = 1; h[dd][i] = 1; } for (let j = 0; j < dd; j++) { v[j][0] = 1; v[j][w] = 1; } return { x, z, w, d: dd, h, v, furn: [] }; };
  // Dig (or re-dig) the bunker as a rectangle; the old layout is cleared. Keeps the stairs when they still fit, otherwise finds a place for them.
  function setBunker(x, z, w, dd) {
    if (x < 0 || z < 0 || w < 1 || dd < 1 || x + w > cfg.w || z + dd > cfg.d) return false;
    const old = cfg.sd; cfg.down = bunkerBlank(x, z, w, dd);
    let spot = old && sdOk(old.x, old.z, old.r) ? old : null;
    if (!spot) for (const r of [1, 3, 2, 0]) { for (let j = z; j < z + dd && !spot; j++) for (let i = x; i < x + w && !spot; i++) if (sdOk(i, j, r) && !(stairCells().some((c) => c[0] === i && c[1] === j))) spot = { x: i, z: j, r }; if (spot) break; }
    if (!spot) { cfg.down = null; cfg.sd = null; return false; }
    cfg.sd = spot; cfg.furn = cfg.furn.filter((f) => !sdCells().some((c) => c[0] === f.x && c[1] === f.z));
    return true;
  }
  const stairOk = (x, z, r) => { const [dx, dz] = DIRS[r]; const g = (a, b) => a >= 0 && b >= 0 && a < cfg.w && b < cfg.d; if (!(g(x, z) && g(x + dx, z + dz) && g(x + 2 * dx, z + 2 * dz) && g(x - dx, z - dz))) return false; if (cfg.sd) { const sc = sdCells(), [hx, hz] = [cfg.sd.x - DIRS[cfg.sd.r][0], cfg.sd.z - DIRS[cfg.sd.r][1]], mine = [[x, z], [x + dx, z + dz]]; if (mine.some((c) => sc.some((q) => q[0] === c[0] && q[1] === c[1])) || sc.some((q) => q[0] === x - dx && q[1] === z - dz) || mine.some((c) => c[0] === hx && c[1] === hz)) return false; } return true; };
  const key = (l) => `${l.city}:${l.id}`;
  const curLot = () => d && d.lots.find((l) => sel && l.city === sel.city && l.id === sel.id);
  const E = { NONE: 0, WALL: 1, DOOR: 2, WINDOW: 3 };
  const wide = () => document.activeElement && ['INPUT', 'SELECT'].includes(document.activeElement.tagName);

  // ----- editing helpers -----
  function resize(c, w, dd) {
    const h = Array.from({ length: dd + 1 }, (_, j) => Array.from({ length: w }, (_, i) => (c.h[j] && c.h[j][i]) || 0));
    const v = Array.from({ length: dd }, (_, j) => Array.from({ length: w + 1 }, (_, i) => (c.v[j] && c.v[j][i]) || 0));
    // the old front row moves to the new front row so the door keeps its place
    for (let i = 0; i < w; i++) h[dd][i] = (c.h[c.d] && c.h[c.d][i]) || 0;
    for (let i = 0; i < w; i++) { if (h[0][i] === 0) h[0][i] = 1; if (h[dd][i] === 0) h[dd][i] = 1; }
    for (let j = 0; j < dd; j++) for (const i of [0, w]) if (v[j][i] === 0) v[j][i] = 1;
    // outside doors other than the front one become walls; make sure there is one front door
    for (let i = 0; i < w; i++) if (h[0][i] === 2) h[0][i] = 1;
    for (let j = 0; j < dd; j++) for (const i of [0, w]) if (v[j][i] === 2) v[j][i] = 1;
    if (!h[dd].includes(2)) h[dd][Math.floor(w / 2)] = 2;
    const f = c.furn.filter((x) => x.x < w && x.z < dd);
    return { ...c, w, d: dd, h, v, furn: f };
  }
  const outerH = (j, c) => j === 0 || j === c.d, outerV = (i, c) => i === 0 || i === c.w;
  function cycleEdge(kind, j, i) {
    const L = cur(), arr = kind === 'h' ? L.h : L.v, dm = dim();
    if (floorNo === -1 && (kind === 'h' ? (j === 0 || j === dm.d) : (i === 0 || i === dm.w))) return;   // the bunker's outside is solid
    const outer = floorNo === -1 ? false : kind === 'h' ? outerH(j, cfg) : outerV(i, cfg);
    const front = kind === 'h' && j === cfg.d && floorNo === 0, back = kind === 'h' && j === 0 && floorNo === 0;
    let e = arr[j][i];
    do { e = (e + 1) % 4; } while (e === E.DOOR && outer && !front && !back);   // outside doors: the front, and one at the back (garden), on the ground floor
    arr[j][i] = e;
    if (e === E.DOOR && front) for (let k = 0; k < cfg.w; k++) if (k !== i && cfg.h[cfg.d][k] === E.DOOR) cfg.h[cfg.d][k] = E.WALL;   // only one street door
    if (e === E.DOOR && back) for (let k = 0; k < cfg.w; k++) if (k !== i && cfg.h[0][k] === E.DOOR) cfg.h[0][k] = E.WALL;   // only one back door
    if (!cfg.h[0].includes(E.DOOR)) cfg.yard = [];   // no back door, no garden
    touch();
  }
  // Furniture comes from your stock (bought at the Home Store): what is free = owned - placed in your other built houses - placed in this plan.
  const count = (c, k) => [c.furn, c.up && c.up.furn, c.down && c.down.furn].reduce((n, l) => n + (l || []).filter((f) => f.k === k).length, 0);
  const elsewhere = (k) => (d.lots || []).filter((o) => o.built && !(sel && o.city === sel.city && o.id === sel.id)).reduce((n, o) => n + count(o.built, k), 0);
  const freeOf = (k, c = cfg) => ((d.stock || {})[k] || 0) - elsewhere(k) - count(c, k);
  // Presets come furnished: keep only what you already own.
  function trimToStock(c) {
    c = clone(c); const left = {};
    for (const k of Object.keys(d.catalog.furn)) left[k] = Math.max(0, ((d.stock || {})[k] || 0) - elsewhere(k));
    for (const list of [c.furn, c.up && c.up.furn, c.down && c.down.furn]) if (list) for (let i = list.length - 1; i >= 0; i--) { const k = list[i].k; if (left[k] > 0) left[k]--; else list.splice(i, 1); }
    return c;
  }
  function cellTap(i, j) {
    hint = '';
    if (onStair(i, j)) return;   // the stairs are in the way
    if (furn === 'pool' && floorNo !== 0) return;   // pools only on the ground floor
    const list = cur().furn;
    const at = list.findIndex((f) => f.x === i && f.z === j);
    if (furn === 'erase') { if (at >= 0) list.splice(at, 1); }
    else if (at >= 0 && list[at].k === furn) { if (furn === 'pool') list.splice(at, 1); else list[at].r = (list[at].r + 1) % 4; }
    else { if (freeOf(furn) <= 0) { hint = `You have no ${d.catalog.furn[furn].label} left. Buy one at the Home Store (For built houses).`; paint(); return; } if (at >= 0) list.splice(at, 1); if (list.length >= d.catalog.limits.maxFurn) return; list.push({ k: furn, x: i, z: j, r: 0 }); }
    touch();
  }
  // Stairs: tap a square to start them there; tap the same square again to turn them. They need room: the foot, two squares, and the top landing.
  function stairTap(i, j) {
    if (floorNo === -1) {
      if (!cfg.down) return;
      const gx = cfg.down.x + i, gz = cfg.down.z + j;
      const r0 = cfg.sd && cfg.sd.x === gx && cfg.sd.z === gz ? (cfg.sd.r + 1) % 4 : cfg.sd && onStair(i, j) ? cfg.sd.r : 0;
      for (let k = 0; k < 4; k++) { const r = (r0 + k) % 4; if (sdOk(gx, gz, r) && !stairCells().some((c) => c[0] === gx && c[1] === gz) && !stairCells().some((c) => c[0] === gx + DIRS[r][0] && c[1] === gz + DIRS[r][1])) { cfg.sd = { x: gx, z: gz, r }; cfg.furn = cfg.furn.filter((f) => !sdCells().some((c) => c[0] === f.x && c[1] === f.z)); cfg.down.furn = cfg.down.furn.filter((f) => !onStairLocal(f)); touch(); return; } }
      return;
    }
    if (!cfg.up) return;
    let r = cfg.st && cfg.st.x === i && cfg.st.z === j ? (cfg.st.r + 1) % 4 : cfg.st && onStair(i, j) ? cfg.st.r : 0;
    for (let k = 0; k < 4; k++) { if (stairOk(i, j, (r + k) % 4)) { r = (r + k) % 4; cfg.st = { x: i, z: j, r }; touch(); return; } }
  }
  // Garden: a 9 x 9 lattice of 2 m tiles around the house. Tap to put a pool tile there.
  const geomC = () => { const dc = cfg.h[cfg.d].findIndex((e) => e === E.DOOR); const x0 = -(2 * dc + 1); return { x0, x1: x0 + cfg.w * 2, z0: 9.5 - cfg.d * 2, z1: 9.5 }; };
  const onHouse = (a, b) => { const g = geomC(); return 2 * a + 1 > g.x0 + 0.01 && 2 * a - 1 < g.x1 - 0.01 && 2 * b + 1.5 > g.z0 + 0.01 && 2 * b - 0.5 < g.z1 - 0.01; };
  function yardTap(a, b) {
    if (onHouse(a, b)) return;
    cfg.yard = cfg.yard || [];
    const at = cfg.yard.findIndex((t) => t.a === a && t.b === b);
    if (at >= 0) cfg.yard.splice(at, 1); else { if (cfg.yard.length >= 24) return; cfg.yard.push({ a, b }); }
    touch();
  }
  function drawYard(parent) {
    const S = 34, P = 6, n = 9, W = n * S + P * 2, svg = svgEl('svg', { viewBox: `0 0 ${W} ${W + 12}` });
    for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) {
      const x = P + (a + 4) * S, y = P + (b + 4) * S, house = onHouse(a, b), pool = (cfg.yard || []).some((t) => t.a === a && t.b === b);
      const r = svgEl('rect', { x: x + 1, y: y + 1, width: S - 2, height: S - 2, rx: 3, fill: house ? '#5a5f6b' : pool ? '#3aa6d9' : '#2f4a35' });
      if (!house) r.addEventListener('click', () => yardTap(a, b));
      svg.append(r);
      if (house) { const t = svgEl('text', { x: x + S / 2, y: y + S / 2 + 4, 'text-anchor': 'middle', 'font-size': 10, fill: '#cfd3dc', 'pointer-events': 'none' }); t.textContent = 'house'; svg.append(t); }
    }
    const lab = svgEl('text', { x: W / 2, y: W + 9, 'text-anchor': 'middle', 'font-size': 10, fill: '#9aa3b5' }); lab.textContent = '▲ back of the house / street is at the bottom ▼'; svg.append(lab);
    parent.append(svg);
  }
  const onStairLocal = (f) => sdCells().some((c) => c[0] - cfg.down.x === f.x && c[1] - cfg.down.z === f.z);
  function addSecondFloor() {
    const w = cfg.w, dd = cfg.d, h = Array.from({ length: dd + 1 }, () => Array(w).fill(0)), v = Array.from({ length: dd }, () => Array(w + 1).fill(0));
    for (let i = 0; i < w; i++) { h[0][i] = i % 2 ? 1 : 3; h[dd][i] = i % 2 ? 1 : 3; }
    for (let j = 0; j < dd; j++) { v[j][0] = j % 2 ? 1 : 3; v[j][w] = j % 2 ? 1 : 3; }
    cfg.up = { h, v, furn: [] };
    // first free place for the stairs: along the back, facing the front
    cfg.st = null;
    outer: for (const r of [2, 1, 3, 0]) for (let z = 0; z < dd; z++) for (let x = 0; x < w; x++) if (stairOk(x, z, r) && !(x === Math.floor(w / 2) && z === dd - 1)) { cfg.st = { x, z, r }; break outer; }
    if (!cfg.st) { cfg.up = null; return false; }
    // the two stair squares hold no furniture
    cfg.furn = cfg.furn.filter((f) => !onStair(f.x, f.z));
    return true;
  }
  function touch() { dirty = true; chk = null; paint(); clearTimeout(timer); timer = setTimeout(() => { if (sel && cfg) socket.emit('houseCheck', { ...sel, cfg }); }, 250); }

  // ----- drawing -----
  function drawGrid(parent) {
    const dm = dim(), S = 56, P = 18, W = dm.w * S + P * 2, Hh = dm.d * S + P * 2 + 14;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${Hh}` });
    for (let j = 0; j < dm.d; j++) for (let i = 0; i < dm.w; i++) {
      const r = svgEl('rect', { x: P + i * S + 1, y: P + j * S + 1, width: S - 2, height: S - 2, fill: '#2b2f3a', rx: 3 });
      if (tool === 'furn') r.addEventListener('click', () => cellTap(i, j));
      svg.append(r);
      if (tool === 'stairs') r.addEventListener('click', () => stairTap(i, j));
      const f = cur().furn.find((q) => q.x === i && q.z === j);
      if (onStair(i, j)) { r.setAttribute('fill', '#3a4a66'); const ar = svgEl('text', { x: P + i * S + S / 2, y: P + j * S + S / 2 + 9, 'text-anchor': 'middle', 'font-size': 28, fill: '#ffd43b', 'pointer-events': 'none' }); ar.textContent = (stairKind(i, j) === 'down' ? '🪜⬇' : '🪜⬆') + DIR_ARROW[(stairKind(i, j) === 'down' ? cfg.sd : cfg.st).r]; ar.setAttribute('font-size', 22); svg.append(ar); }
      else if (floorNo === 1 && cfg.st) { const [sx, sz] = [cfg.st.x + 2 * DIRS[cfg.st.r][0], cfg.st.z + 2 * DIRS[cfg.st.r][1]]; if (sx === i && sz === j) r.setAttribute('fill', '#2f4a3a'); }
      if (f) {
        const t = svgEl('text', { x: P + i * S + S / 2, y: P + j * S + S / 2 + 8, 'text-anchor': 'middle', 'font-size': 26, 'pointer-events': 'none' }); t.textContent = d.catalog.furn[f.k].icon; svg.append(t);
        const a = svgEl('text', { x: P + i * S + S - 6, y: P + j * S + 12, 'text-anchor': 'end', 'font-size': 11, fill: '#ffd43b', 'pointer-events': 'none' }); a.textContent = ['↑', '→', '↓', '←'][f.r]; svg.append(a);
      }
    }
    const colr = ['#555b6a', '#e8e2d0', '#c9833a', '#6ec6ff'];
    const edge = (x1, y1, x2, y2, e, kind, j, i) => {
      const ln = svgEl('line', { x1, y1, x2, y2, stroke: colr[e], 'stroke-width': e === 0 ? 2 : e === 1 ? 7 : 6, 'stroke-linecap': 'round', 'stroke-dasharray': e === 0 ? '3 5' : e === 2 ? '10 6' : e === 3 ? '2 4' : '' });
      svg.append(ln);
      const fixedWall = floorNo === -1 && (kind === 'h' ? (j === 0 || j === dm.d) : (i === 0 || i === dm.w));
      if (tool === 'walls' && !fixedWall) { const hit = svgEl('line', { x1, y1, x2, y2, stroke: 'transparent', 'stroke-width': 24, 'stroke-linecap': 'round' }); hit.addEventListener('click', () => cycleEdge(kind, j, i)); svg.append(hit); }
    };
    for (let j = 0; j <= dm.d; j++) for (let i = 0; i < dm.w; i++) edge(P + i * S + 6, P + j * S, P + (i + 1) * S - 6, P + j * S, cur().h[j][i], 'h', j, i);
    for (let j = 0; j < dm.d; j++) for (let i = 0; i <= dm.w; i++) edge(P + i * S, P + j * S + 6, P + i * S, P + (j + 1) * S - 6, cur().v[j][i], 'v', j, i);
    const lab = svgEl('text', { x: W / 2, y: Hh - 3, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa3b5' }); lab.textContent = '▼ street / front door side ▼'; svg.append(lab);
    parent.append(svg);
  }


  // The Security card: rating, equipment bought level by level, guards and their running costs.
  function securityCard(l) {
    const sc = d.secCatalog, s = l.sec; if (!sc || !s) return null;
    const box = el('div', 'hbRow');
    const top = el('div', 'hbTop'); top.append(el('span', '', '🔒 Security'), el('span', '', `${s.score}/100 · ${s.cat}`)); top.style.display = 'flex'; top.style.justifyContent = 'space-between';
    box.append(top, el('div', 'hbSub', s.perDay ? `Running costs ${naira(s.perDay)} a day${s.daysLeft !== null ? ` · equipment powered for ${s.daysLeft} more day${s.daysLeft === 1 ? '' : 's'}` : ''}. Unpaid equipment and guards stop protecting you.` : 'Equipment is rated by what is installed and working, not by how rich you are.'));
    for (const it of sc.items) {
      const st = s.items.find((x) => x.id === it.id), max = it.price.length;
      const r = el('div', 'hbTop'); r.style.display = 'flex'; r.style.gap = '8px'; r.style.alignItems = 'center';
      const lab = el('span', '', `${it.icon} ${it.label} ${st.lv}/${max}${st.lv && !st.on ? ' (off, unpaid)' : ''}`); lab.style.flex = '1'; lab.title = it.text;
      r.append(lab);
      if (st.lv < max) { const b = el('button', 'hbGo', `Buy ${naira(it.price[st.lv])}`); b.style.flex = '0 0 auto'; b.addEventListener('click', () => socket.emit('secBuy', { city: l.city, id: l.id, item: it.id })); r.append(b); }
      box.append(r);
    }
    box.append(el('div', 'hbTop', `💂 Guards ${s.guards.length}/${sc.max}`));
    s.guards.forEach((g, i) => {
      const r = el('div', 'hbSub');
      const t = el('div', '', `${sc.guards[g.t].label} · ${sc.shifts[g.sh].label} · ${naira(g.pay)}/day · ${g.daysLeft > 0 ? `paid ${g.daysLeft} d${g.onDuty ? ' · on duty' : ' · off shift'}` : 'UNPAID, not working'}`); const x = el('button', 'hbGo alt', 'Let go'); x.style.width = 'auto'; x.style.minWidth = '80px'; x.style.marginTop = '4px'; x.addEventListener('click', () => socket.emit('secFire', { city: l.city, id: l.id, index: i }));
      r.append(t, x); box.append(r);
    });
    if (s.guards.length < sc.max) {
      const tier = el('select', 'hbSel'); for (const g of sc.guards) { const o = el('option', '', `${g.label} · ${naira(g.pay)}/day`); o.value = g.id; tier.append(o); }
      const sh = el('select', 'hbSel'); for (const h of sc.shifts) { const o = el('option', '', h.label); o.value = h.id; if (h.id === 2) o.selected = true; sh.append(o); }
      const hire = el('button', 'hbGo', `Hire (${sc.hireDays} days pay up front)`); hire.addEventListener('click', () => socket.emit('secGuard', { city: l.city, id: l.id, tier: Number(tier.value), shift: Number(sh.value) }));
      box.append(tier, sh, hire);
    }
    const au = el('button', s.auto ? 'hbGo' : 'hbGo alt', s.auto ? '✅ Automatic payment: ON' : '⏸ Automatic payment: OFF (tap to turn on)');
    au.title = 'Pays each guard and the equipment running costs one day at a time from your cash, just before they run out.';
    au.addEventListener('click', () => socket.emit('secAuto', { city: l.city, id: l.id, on: !s.auto }));
    box.append(au);
    if (s.perDay) {
      const r = el('div', 'hbBtns');
      for (const dd of sc.payDays) { const b = el('button', 'hbGo alt', `Pay ${dd} day${dd > 1 ? 's' : ''} · ${naira(s.perDay * dd)}`); b.addEventListener('click', () => socket.emit('secPay', { city: l.city, id: l.id, days: dd })); r.append(b); }
      box.append(r);
    }
    return box;
  }

  function paintHome() {
    if (!d.lots.length) return body.append(el('div', 'fine', 'You need a plot of land first. Buy one from Properties, then come back and build your house on it.'));
    const l = curLot();
    if (d.lots.length > 1) {
      const s = el('select', 'hbSel');
      for (const x of d.lots) { const o = el('option', '', `${x.cityName} · plot ${x.id + 1}${x.built ? ' (house built)' : x.hasBiz ? ' (business)' : ''}`); o.value = key(x); if (key(x) === key(l)) o.selected = true; s.append(o); }
      s.addEventListener('change', () => { const x = d.lots.find((q) => key(q) === s.value); sel = { city: x.city, id: x.id }; cfg = null; paint(); });
      body.append(s);
    }
    if (l.hasBiz) return body.append(el('div', 'fine', 'There is a business on this plot. Pick another plot or sell the business first.'));
    if (l.leased) return body.append(el('div', 'fine', 'This plot is leased out.'));
    const card = el('div', 'hbRow');
    card.append(el('div', 'hbTop', l.built ? '🏠 Your house' : '🏗️ Empty plot'), el('div', 'hbSub', `Biggest house here: ${l.max.w} × ${l.max.d} cells (${l.max.w * 2} × ${l.max.d * 2} m).`));
    if (l.built) {
      card.append(el('div', 'hbSub', `Worth ${naira(l.cost.total)}. ${l.open ? 'Anyone can visit.' : 'Friends only.'}`));
      { const sk = securityCard(l); if (sk) card.append(sk); }
      if (l.bunker) {
        const bk = el('div', 'hbRow'); bk.append(el('div', 'hbTop', '🛡️ Bunker'), el('div', 'hbSub', `Holds ${l.bunker.capacity} people (you included). Only you and the friends you invite can go down the stairs.`));
        for (const nm of l.bunker.invited) { const r = el('div', 'hbTop'); r.append(el('span', '', `✅ ${nm}`)); const x = el('button', 'hbGo alt', 'Remove'); x.style.flex = '0 0 auto'; x.style.minWidth = '80px'; x.addEventListener('click', () => socket.emit('bunkerAccess', { city: l.city, id: l.id, name: nm, remove: true })); r.append(x); bk.append(r); }
        const free = friendNames.filter((n) => !l.bunker.invited.includes(n));
        if (l.bunker.invited.length + 1 < l.bunker.capacity && free.length) {
          const sel2 = el('select', 'hbSel'); for (const n of free) { const o = el('option', '', n); o.value = n; sel2.append(o); }
          const inv = el('button', 'hbGo', 'Invite to bunker'); inv.addEventListener('click', () => socket.emit('bunkerAccess', { city: l.city, id: l.id, name: sel2.value }));
          bk.append(sel2, inv);
        } else if (l.bunker.invited.length + 1 >= l.bunker.capacity) bk.append(el('div', 'hbSub', 'The bunker is full of invitations. Make it bigger to invite more.'));
        else bk.append(el('div', 'hbSub', 'Add friends in the Friends panel to invite them here.'));
        card.append(bk);
      }
      const b = el('div', 'hbBtns');
      const op = el('button', 'hbGo alt', l.open ? 'Make friends-only' : 'Open to everyone'); op.addEventListener('click', () => socket.emit('houseAccess', { city: l.city, id: l.id, open: !l.open }));
      const rn = el('button', 'hbGo', 'Renovate'); rn.addEventListener('click', () => { cfg = clone(l.built); mode = 'custom'; dirty = false; chk = null; paint(); socket.emit('houseCheck', { ...sel, cfg }); });
      const dm = el('button', 'hbGo alt', 'Demolish'); dm.addEventListener('click', () => { if (dm.dataset.sure) socket.emit('houseDemolish', { city: l.city, id: l.id }); else { dm.dataset.sure = 1; dm.textContent = `Tap again: get ${naira(l.cost.total / 2)} back`; } });
      const li = el('button', 'hbGo', l.livein ? '🏠 You live here (move out)' : '🛏️ Move in (stops your old rent)');
      li.addEventListener('click', () => (l.livein ? socket.emit('houseMoveOut') : socket.emit('houseMoveIn', { city: l.city, id: l.id })));
      b.append(li, op, rn, dm); card.append(b);
      body.append(card);
      return;
    }
    body.append(card);
    body.append(el('div', 'hbTop', '⚡ Quick construction'));
    for (const pr of d.presets) {
      const r = el('div', 'hbRow'); const fits = pr.cfg.w <= l.max.w && pr.cfg.d <= l.max.d;
      r.append(el('div', 'hbTop', `${pr.label} · ${naira(pr.cost)}`), el('div', 'hbSub', `${pr.text} (${pr.cfg.w} × ${pr.cfg.d} cells${fits ? '' : ', too big for this plot'})`));
      const b = el('div', 'hbBtns');
      const build = el('button', 'hbGo', 'Build now'); build.disabled = !fits; build.addEventListener('click', () => socket.emit('houseBuild', { ...sel, cfg: trimToStock(pr.cfg) }));
      const ed = el('button', 'hbGo alt', 'Edit first'); ed.disabled = !fits; ed.addEventListener('click', () => { cfg = trimToStock(pr.cfg); mode = 'custom'; dirty = true; chk = null; paint(); socket.emit('houseCheck', { ...sel, cfg }); });
      b.append(build, ed); r.append(b); body.append(r);
    }
    const c = el('button', 'hbGo', '🛠️ Custom construction (start from scratch)');
    c.addEventListener('click', () => { cfg = l.draft ? clone(l.draft) : resize(blankCfg(), Math.min(4, l.max.w), Math.min(3, l.max.d)); mode = 'custom'; dirty = false; chk = null; paint(); socket.emit('houseCheck', { ...sel, cfg }); });
    body.append(c);
  }
  const blankCfg = () => ({ v: 1, w: 4, d: 3, found: 'slab', roof: { t: 'gable', c: '#b5523b' }, mats: { wall: '#efe6d2', trim: '#8a6f4d', floor: 'wood' }, h: Array.from({ length: 4 }, () => Array(4).fill(0)), v: Array.from({ length: 3 }, () => Array(5).fill(0)), furn: [] });

  function paintCustom() {
    const l = curLot(), cat = d.catalog;
    const top = el('div', 'hbBtns'); const back = el('button', 'hbGo alt', '← Back'); back.addEventListener('click', () => { mode = 'home'; paint(); }); top.append(back);
    const save = el('button', 'hbGo alt', 'Save draft'); save.addEventListener('click', () => socket.emit('houseSave', { ...sel, cfg })); top.append(save);
    body.append(top);
    const sz = el('div', 'hbBtns');
    for (const [lab, dw, dd] of [['Wider', 1, 0], ['Narrower', -1, 0], ['Deeper', 0, 1], ['Shallower', 0, -1]]) {
      const b = el('button', 'hbGo alt', lab); const nw = cfg.w + dw, nd = cfg.d + dd;
      b.disabled = Boolean(cfg.up || cfg.down) || nw < cat.limits.minW || nd < cat.limits.minD || nw > l.max.w || nd > l.max.d;
      b.addEventListener('click', () => { cfg = resize(cfg, nw, nd); touch(); }); sz.append(b);
    }
    body.append(el('div', 'hbSub', `Size: ${cfg.w} × ${cfg.d} cells (max ${l.max.w} × ${l.max.d}). Each cell is 2 m.${cfg.up || cfg.down ? ' Take the second floor and the bunker away to change the size.' : ''}`), sz);
    if (floorNo === 1 && !cfg.up) floorNo = 0;
    if (floorNo === 2 && !cfg.h[0].includes(E.DOOR)) floorNo = 0;
    if (floorNo === -1 && !cfg.down) floorNo = 0;
    const fl = el('div', 'hbBtns');
    const g0 = el('button', 'hbGo alt' + (floorNo === 0 ? ' on' : ''), 'Ground floor'); g0.addEventListener('click', () => { floorNo = 0; paint(); }); fl.append(g0);
    if (cfg.h[0].includes(E.DOOR)) { const gy = el('button', 'hbGo alt' + (floorNo === 2 ? ' on' : ''), '🌳 Garden'); gy.addEventListener('click', () => { floorNo = 2; paint(); }); fl.append(gy); }
    if (cfg.up) {
      const g1 = el('button', 'hbGo alt' + (floorNo === 1 ? ' on' : ''), 'Upper floor'); g1.addEventListener('click', () => { floorNo = 1; paint(); }); fl.append(g1);
      const rm = el('button', 'hbGo alt', 'Remove 2nd floor'); rm.addEventListener('click', () => { cfg.up = null; cfg.st = null; floorNo = 0; if (tool === 'stairs') tool = 'walls'; touch(); }); fl.append(rm);
    } else {
      const add = el('button', 'hbGo alt', '➕ Add a second floor (with stairs)'); add.addEventListener('click', () => { if (addSecondFloor()) { floorNo = 1; touch(); } else chk = { ok: false, why: 'This house is too small for stairs. Make it bigger first (the stairs need 4 squares in a line).' }; paint(); }); fl.append(add);
    }
    if (cfg.down) {
      const gb = el('button', 'hbGo alt' + (floorNo === -1 ? ' on' : ''), '⛏️ Bunker'); gb.addEventListener('click', () => { floorNo = -1; paint(); }); fl.append(gb);
      const rb = el('button', 'hbGo alt', 'Remove bunker'); rb.addEventListener('click', () => { cfg.down = null; cfg.sd = null; floorNo = 0; if (tool === 'stairs' && !cfg.up) tool = 'walls'; touch(); }); fl.append(rb);
    } else {
      const ab = el('button', 'hbGo alt', '⛏️ Add a bunker (underground)'); ab.addEventListener('click', () => { if (setBunker(0, 0, cfg.w, cfg.d)) { floorNo = -1; touch(); } else chk = { ok: false, why: 'There is no room for a bunker here. It needs a free line of 4 squares for the stairs (2) and the landing, plus the square before them. Make the house bigger, or move the stairs up.' }; paint(); }); fl.append(ab);
    }
    body.append(fl);
    if (floorNo === -1 && cfg.down) {
      const D = cfg.down, n = D.w * D.d, br = el('div', 'hbBtns');
      body.append(el('div', 'hbSub', `Bunker: ${D.w} × ${D.d} squares (${n}), holds up to ${bunkerCap(n)} people with you. Digging costs ₦8,000 a square plus ₦70,000 for the stairs. Changing its size or place clears what you built in it.`));
      for (const [lab, x, z, w, dd] of [['Wider', D.x, D.z, D.w + 1, D.d], ['Narrower', D.x, D.z, D.w - 1, D.d], ['Deeper', D.x, D.z, D.w, D.d + 1], ['Shallower', D.x, D.z, D.w, D.d - 1], ['◀', D.x - 1, D.z, D.w, D.d], ['▶', D.x + 1, D.z, D.w, D.d], ['▲', D.x, D.z - 1, D.w, D.d], ['▼', D.x, D.z + 1, D.w, D.d]]) {
        const b = el('button', 'hbGo alt', lab); b.style.minWidth = '44px';
        const keepDown = cfg.down, keepSd = cfg.sd, furnBefore = cfg.furn;
        const test = () => { const ok = setBunker(x, z, w, dd); const res = ok; cfg.down = keepDown; cfg.sd = keepSd; cfg.furn = furnBefore; return res; };
        b.disabled = !test();
        b.addEventListener('click', () => { setBunker(x, z, w, dd); touch(); }); br.append(b);
      }
      body.append(br);
    }
    const tools = el('div', 'hbBtns');
    for (const [k, lab] of [['walls', '🧱 Walls, doors, windows'], ['furn', '🛋️ Furniture'], ...((floorNo === -1 ? cfg.down : cfg.up) ? [['stairs', floorNo === -1 ? '🪜 Stairs down' : '🪜 Stairs']] : [])]) { const b = el('button', 'hbGo alt' + (tool === k ? ' on' : ''), lab); b.addEventListener('click', () => { tool = k; paint(); }); tools.append(b); }
    if (floorNo !== 2) body.append(tools);
    body.append(el('div', 'hbSub', floorNo === 2 ? 'Garden: tap a square to put a pool tile there (₦25,000 each); tap again to remove it. Tiles side by side join into one pool. The grey squares are the house.' : (floorNo === 1 ? '2nd floor. ' : floorNo === -1 ? 'Bunker. ' : (cfg.up || cfg.down) ? 'Ground floor. ' : '') + (tool === 'walls' ? 'Tap a line to change it: Open → Wall → Door → Window. Only one door on the front' + (floorNo === 1 ? ' (none upstairs).' : ', plus one optional back door that opens the garden.') : tool === 'stairs' ? (floorNo === -1 ? 'Tap a square to put the stairs down there; tap again to turn them. They go down over two squares (the arrow shows the way down). You step onto them from the ground floor, from the square behind them, and arrive in the bunker on the square after them.' : 'Tap a square to put the stairs there; tap again to turn them. They climb over two squares (the 🪜 arrow shows which way up) and need a free square at the bottom and one at the top.') : 'Pick a thing, then tap a square. Tap the same thing again to turn it.')));
    if (floorNo === 2) drawYard(body); else drawGrid(body);
    if (tool === 'furn' && floorNo !== 2) {
      const pal = el('div', 'hbPal');
      for (const k of Object.keys(cat.furn)) {
        if (floorNo !== 0 && cat.furn[k].groundOnly) continue; const b = el('button', furn === k ? 'on' : '', cat.furn[k].icon); b.title = `${cat.furn[k].label}: you have ${Math.max(0, freeOf(k))} free`; if (freeOf(k) > 0) b.append(el('sub', '', ` ${freeOf(k)}`)); else b.style.opacity = '0.45'; b.addEventListener('click', () => { furn = k; paint(); }); pal.append(b); }
      const e = el('button', furn === 'erase' ? 'on' : '', '🗑️'); e.addEventListener('click', () => { furn = 'erase'; paint(); }); pal.append(e);
      body.append(pal, el('div', 'hbSub', furn === 'erase' ? 'Tap a square to remove what is on it.' : hint || `${cat.furn[furn].label}: ${Math.max(0, freeOf(furn))} free in your stock. Furniture is bought at the Home Store (For built houses).`));
    }
    const look = el('div', 'hbRow'); look.append(el('div', 'hbTop', 'Look'));
    const pick = (label, opts, get, set) => { look.append(el('span', 'hbLab', label)); const s = el('select', 'hbSel'); for (const [v, t] of opts) { const o = el('option', '', t); o.value = v; if (get() === v) o.selected = true; s.append(o); } s.addEventListener('change', () => { set(s.value); touch(); }); look.append(s); };
    pick('Foundation', Object.entries(cat.foundations).map(([k, v]) => [k, `${v.label} · ${naira(v.cell)}/cell`]), () => cfg.found, (v) => { cfg.found = v; });
    pick('Roof', Object.entries(cat.roofs).map(([k, v]) => [k, `${v.label} · ${naira(v.cell)}/cell`]), () => cfg.roof.t, (v) => { cfg.roof.t = v; });
    pick('Floor', Object.entries(cat.floors).map(([k, v]) => [k, `${v.label} · ${naira(v.cell)}/cell`]), () => cfg.mats.floor, (v) => { cfg.mats.floor = v; });
    const colors = el('div', 'hbCol');
    for (const [lab, get, set] of [['Walls', () => cfg.mats.wall, (v) => { cfg.mats.wall = v; }], ['Trim', () => cfg.mats.trim, (v) => { cfg.mats.trim = v; }], ['Roof', () => cfg.roof.c, (v) => { cfg.roof.c = v; }]]) {
      const i = el('input'); i.type = 'color'; i.value = get(); i.addEventListener('change', () => { set(i.value); touch(); }); colors.append(el('span', 'hbSub', lab), i);
    }
    look.append(colors); body.append(look);
    // price and checks
    const pr = el('div', 'hbRow');
    if (chk && chk.cost) {
      const c = chk.cost;
      pr.append(el('div', 'hbTop', `Total ${naira(c.total)}`), el('div', 'hbSub', `Foundation ${naira(c.foundation)} · roof ${naira(c.roof)} · floor ${naira(c.floor)} · walls ${naira(c.walls)} · doors ${naira(c.doors)} · windows ${naira(c.windows)}${c.garden ? ` · garden ${naira(c.garden)}` : ''}${c.basement ? ` · bunker ${naira(c.basement)} · bunker stairs ${naira(c.bunkerStairs)}` : ''}${c.upper ? ` · upper floor ${naira(c.upper)} · stairs ${naira(c.stairs)}` : ''}`));
      if (chk.old) pr.append(el('div', 'hbSub', chk.charge >= 0 ? `Renovation costs you ${naira(chk.charge)} more.` : `Renovation pays you back ${naira(-chk.charge)}.`));
      pr.append(chk.ok ? el('div', 'hbOk', '✓ This plan is allowed.') : el('div', 'hbErr', chk.why));
    } else pr.append(el('div', 'hbSub', 'Checking…'));
    const go = el('button', 'hbGo', l.built ? 'Renovate' : 'Build this house'); go.style.width = '100%'; go.style.marginTop = '8px'; go.disabled = !(chk && chk.ok);
    go.addEventListener('click', () => { socket.emit('houseBuild', { ...sel, cfg }); mode = 'home'; });
    pr.append(go); body.append(pr);
  }

  let sig = '';
  function paint() {
    const k = panel.scrollTop;
    body.replaceChildren();
    if (!d) body.append(el('div', 'fine', 'Loading…'));
    else if (mode === 'custom' && cfg && curLot()) paintCustom();
    else { mode = 'home'; if (!curLot() && d.lots.length) sel = { city: d.lots[0].city, id: d.lots[0].id }; paintHome(); }
    sig = JSON.stringify(d && d.lots.map((l) => [l.city, l.id, l.built && l.cost.total, l.open, l.hasBiz, l.leased]));
    panel.scrollTop = k;
  }
  socket.on('houses', (x) => {
    const was = sig; d = x;
    if (!panel.hidden && !(mode === 'custom' && !wide() && false)) { if (mode === 'custom') { sig = ''; if (!curLot()) { mode = 'home'; paint(); } return; } if (JSON.stringify(d.lots.map((l) => [l.city, l.id, l.built && l.cost.total, l.open, l.hasBiz, l.leased])) !== was) paint(); }
  });
  socket.on('houseChecked', (r) => { if (!sel || r.city !== sel.city || r.id !== sel.id) return; chk = r; if (!panel.hidden && mode === 'custom' && !wide()) paint(); });
  btn.addEventListener('click', () => { panel.hidden = false; mode = 'home'; sel = null; paint(); socket.emit('houseOpen'); });
  close.addEventListener('click', () => { panel.hidden = true; });
  socket.on('houses', () => { if (!panel.hidden && mode === 'home') paint(); });
  socket.on('friends', (f) => { friendNames = ((f && f.friends) || []).map((x) => x.name); if (!panel.hidden && mode === 'home') paint(); });
  return {};
}
