// Adulthood: in-game 3D character (Ara 3D Gen). A player who chose one has it drawn instead of the classic character.
// The library is loaded only when the first such player is seen, so everyone else pays nothing. The classic character stays underneath (hidden),
// so going back to it is instant and nothing else in the game changes (names, crowns, vehicles, sitting spots all keep working).
import * as THREE from 'three';

const ASSETS = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('ara')) || null;   // ?ara=/ara-data/ for self-hosted data (tests)
const ANIMS = ['idle', 'walk', 'run', 'sit_idle', 'sleep', 'drive_car', 'sweep'];
const RUN_MIN = 3.2, WALK_MIN = 0.25;
let libP = null;
const lib = () => libP || (libP = import('ara3d'));
const known = new Map();         // player id -> { v, p }  (settings others sent us)
const asked = new Set();
let ask = null;                  // (id) => void, set by main.js
export function initAra(askFn) { ask = askFn; }
export function araData(id, v, p) { known.set(id, { v, p }); }

// Called for every player each snapshot: v is the version number the server sent (undefined when they use the classic character).
export function syncAra(group, id, v) {
  const U = group.userData;
  if (!v) { if (U.ara || U.araWant) dropAra(group); return; }
  if (U.araWant === v) return;
  const k = known.get(id);
  if (!k || k.v !== v) { const key = id + ':' + v; if (!asked.has(key) && ask) { asked.add(key); ask(id); } return; }
  U.araWant = v;
  build(group, k.p, v);
}

async function build(group, params, v) {
  const U = group.userData;
  try {
    const { createCharacter } = await lib();
    const ch = await createCharacter({ preset: 'The Adventurer', params: { ...params } }, { animations: ANIMS, detail: 'low', assetsUrl: ASSETS || undefined });
    if (U.araWant !== v) { ch.dispose(); return; }          // changed again meanwhile
    if (U.ara) { group.remove(U.ara.ch.scene); U.ara.ch.dispose(); }
    ch.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    group.add(ch.scene);
    U.ara = { ch, v, mixer: new THREE.AnimationMixer(ch.scene), cur: null, action: null, rot: ch.scene.rotation.y };
  } catch (e) { console.warn('3D character could not load', e && e.message); U.araWant = null; }
}

export function dropAra(group) {
  const U = group.userData;
  U.araWant = null;
  if (U.ara) { group.remove(U.ara.ch.scene); U.ara.ch.dispose(); U.ara = null; }
  const M = U.model; if (M) { M.root.visible = true; if (M.p2) M.p2.P.visible = true; }
  for (const m of U.dress || []) m.visible = true;
}

function pick(speed, sitting, lying, working) {
  if (lying) return 'sleep';
  if (sitting === 'car') return 'drive_car';
  if (sitting) return 'sit_idle';
  if (working) return 'sweep';
  return speed > RUN_MIN ? 'run' : speed > WALK_MIN ? 'walk' : 'idle';
}

// Every frame, after the classic animation: hides the classic body and plays the right clip. Returns true when the 3D character is on screen.
export function animateAra(group, dt, speed, heading, working, sitting, lying) {
  const U = group.userData, A = U.ara;
  if (!A) return false;
  const M = U.model; if (M) { M.root.visible = false; if (M.p2) M.p2.P.visible = false; }
  for (const m of U.dress || []) m.visible = false;
  for (const o of U.legacy || []) o.visible = false;
  const want = pick(speed, sitting, lying, working);
  if (want !== A.cur) {
    const clip = A.ch.clip(want) || A.ch.clip('idle');
    if (clip) { const next = A.mixer.clipAction(clip); next.reset().play(); if (A.action) A.action.crossFadeTo(next, 0.25, false); A.action = next; }
    A.cur = want;
  }
  if (A.action) A.action.timeScale = want === 'run' ? Math.max(0.7, Math.min(1.4, speed / 4.5)) : want === 'walk' ? Math.max(0.6, Math.min(1.4, speed / 1.4)) : 1;
  A.mixer.update(dt); A.ch.update(dt);
  let to = typeof heading === 'number' ? heading : 0;
  if (sitting === true && U.sitFace != null) to = U.sitFace;
  A.rot += ((((to - A.rot + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * Math.min(1, dt * 10);
  A.ch.scene.rotation.y = A.rot;
  return true;
}
