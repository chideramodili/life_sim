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
export function araParams(id) { const k = known.get(id); return k ? k.p : null; }

// Called for every player each snapshot: v is the version number the server sent (undefined when they use the classic character).
export function syncAra(group, id, v) {
  const U = group.userData;
  if (!v) { if (U.ara || U.araWant || U.araPending) dropAra(group); return; }
  lib();   // start downloading the 3D library now, not when the first build asks for it
  U.araPending = true;                                  // has a 3D character: never show the old body while it loads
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
    tidyCharacter(ch.scene, params);
    ch.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    group.add(ch.scene);
    U.araFail = false;
    U.ara = { ch, v, base: ch.scene.scale.x || 1, mixer: new THREE.AnimationMixer(ch.scene), cur: null, action: null, rot: ch.scene.rotation.y };
  } catch (e) { console.warn('3D character could not load', e && e.message); U.araWant = null; U.araFail = true; }
}

// ----- lighter and truer to the settings. Used by the game and by the creator page, so both show the same thing.
// Parts nobody can see from the game camera are removed (teeth, tongue, shoe laces, the phone prop): about a third of the triangles and a third of the draw calls.
const UNSEEN = /^(Teeth|Tongue|Sneaker laces|Phone)/;
const OWN_COLOUR = new Set(['none', 'buzz', 'mohawk', 'cornrows', 'box_braids']);   // styles the library colours itself with hairColor
export function tidyCharacter(scene, params) {
  const drop = [];
  scene.traverse((o) => { if (o.isMesh && o.material && UNSEEN.test(o.material.name || '')) drop.push(o); });
  for (const o of drop) { if (o.parent) o.parent.remove(o); if (o.geometry) o.geometry.dispose(); }
  // The hair textures are nearly black, and the library only multiplies them by the tint, so a new colour hardly showed.
  // Here the chosen colour is applied as the hair's own colour, keeping the strand shading of the texture.
  if (!params || OWN_COLOUR.has(params.hair)) return;
  const col = new THREE.Color(params.hairColor || params.hairTint || '#3a2a1e');
  if (col.getHex() === 0xffffff) return;
  scene.traverse((o) => {
    if (!o.isMesh || !o.material || o.material.name !== 'Hair' || !o.material.map) return;
    const m = o.material; m.color.set(0xffffff);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.hairCol = { value: new THREE.Vector3(col.r, col.g, col.b) };
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec3 hairCol;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\n  { float l = dot(diffuseColor.rgb, vec3(0.3333)); diffuseColor.rgb = hairCol * (0.55 + 2.2 * l); }');
    };
    m.customProgramCacheKey = () => 'hair' + col.getHexString();
    m.needsUpdate = true;
  });
}

export function dropAra(group) {
  const U = group.userData;
  U.araWant = null; U.araPending = false; U.araFail = false;
  if (U.ara) { group.remove(U.ara.ch.scene); U.ara.ch.dispose(); U.ara = null; }
  const M = U.model; if (M) { M.root.visible = true; if (M.p2) M.p2.P.visible = true; }
  for (const m of U.dress || []) m.visible = true;
}

// The 3D character is about as tall as the real thing, so beside our furniture it looked huge. While sitting or lying it is drawn a little smaller and
// raised or lowered so it rests on the seat or the bed. Its sit pose has the hips 0.5 m up and its lie pose is flat at floor level.
const SIT_HIP = 0.5, SMALL = 0.9;
const LIE_SHIFT = 0.4, SIT_SHIFT = 0.42;   // the sit clip puts the hips behind the character's origin: move him forward so he sits ON the seat, not behind it
const CAR_SMALL = 0.72, CAR_SEAT_Y = 0.42;   // behind the wheel the character is smaller and sits lower so he fits inside the car
function pick(speed, sitting, lying, working) {
  if (lying) return 'sleep';
  if (sitting === 'car') return 'drive_car';
  if (sitting) return 'sit_idle';
  if (working) return 'sweep';
  return speed > RUN_MIN ? 'run' : speed > WALK_MIN ? 'walk' : 'idle';
}

// Every frame, after the classic animation: hides the classic body and plays the right clip. Returns true when the 3D character is on screen.
let CAM = null; export function araCamera(c) { CAM = c; }
const _v = new THREE.Vector3(), _d = new THREE.Vector3();
// Players far away or behind the camera are not drawn or animated: with a crowd, this is most of the cost.
function offscreen(group) {
  if (!CAM) return false;
  group.getWorldPosition(_v); _v.sub(CAM.position);
  if (_v.length() > 50) return true;
  CAM.getWorldDirection(_d); return _v.dot(_d) < -3;
}
function hideClassic(U) {
  const M = U.model; if (M) { M.root.visible = false; if (M.p2) M.p2.P.visible = false; }
  for (const m of U.dress || []) m.visible = false;
  for (const o of U.legacy || []) o.visible = false;
}
export function animateAra(group, dt, speed, heading, working, sitting, lying, surf, atHome) {
  const U = group.userData, A = U.ara;
  if (!A) { if ((U.araWant || U.araPending) && !U.araFail) hideClassic(U); return false; }   // the 3D character is still loading: show nothing rather than the old body
  hideClassic(U);
  if (offscreen(group)) { A.ch.scene.visible = false; return true; }
  A.ch.scene.visible = true;
  const want = pick(speed, sitting, lying, working);
  const rest = lying ? 'lie' : sitting === true ? 'sit' : null;
  if (want !== A.cur) {
    const clip = A.ch.clip(want) || A.ch.clip('idle');
    if (clip) { const next = A.mixer.clipAction(clip); next.reset().play(); if (A.action) A.action.crossFadeTo(next, 0.25, false); A.action = next; }
    A.cur = want;
  }
  if (A.action) A.action.timeScale = want === 'run' ? Math.max(0.7, Math.min(1.4, speed / 4.5)) : want === 'walk' ? Math.max(0.6, Math.min(1.4, speed / 1.4)) : 1;
  A.mixer.update(dt); A.ch.update(dt);
  const k = Math.min(1, dt * 8), sc = (sitting === 'car' ? CAR_SMALL : rest ? SMALL : 1) * A.base;
  const y = rest === 'lie' ? (surf && surf.lie ? surf.lie : 0.7) : rest === 'sit' ? (surf && surf.sit ? surf.sit : SIT_HIP * SMALL) - SIT_HIP * SMALL : sitting === 'car' ? CAR_SEAT_Y + ((U.seat && U.seat.y) || 0) - SIT_HIP * CAR_SMALL : 0;
  const S = A.ch.scene;
  S.position.y += (y - S.position.y) * k;
  // On your own bed the body lies along the bed and a little towards the feet, so the head rests on the pillow and not past the headboard or the wall.
  const sh = rest === 'lie' ? (atHome ? LIE_SHIFT : 0) : rest === 'sit' ? SIT_SHIFT : (sitting === 'car' && U.seat && U.seat.rear) ? U.seat.z : 0;   // a passenger in the back sits behind the driver
  const lx = Math.sin(A.rot) * sh, lz = Math.cos(A.rot) * sh;
  S.position.x += (lx - S.position.x) * k; S.position.z += (lz - S.position.z) * k;
  S.scale.setScalar(S.scale.x + (sc - S.scale.x) * k);
  let to = typeof heading === 'number' ? heading : 0;
  if ((sitting === true || lying) && U.sitFace != null) to = U.sitFace;
  A.rot += ((((to - A.rot + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * Math.min(1, dt * 10);
  A.ch.scene.rotation.y = A.rot;
  return true;
}
