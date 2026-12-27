// Toy physics: anything can be launched. People ragdoll, cars cartwheel, stuff bounces, and fast
// flying things knock into other things for chain reactions. Also balloon floating and tornado capture.
import { G, THREE, rand, pick, clamp, lerp, heightAt, collideWorld, SFX, tone, noise, burst, particle, say, sph, cyl, mesh, mat } from './core.js';
import { knock, line, setFace, resumeCritter } from './actors.js';

export const isCrit = o => !!o.pivot && o.kind !== undefined && !o.isProp;
export const isVeh = o => !!o.tilt;
export const isProp = o => !!o.isProp;
const MASS = { car: 4, truck: 7, van: 6, cop: 4.5, moto: 2, bike: 1.2 };
export const massOf = o => isVeh(o) ? MASS[o.type] || 4 : isProp(o) ? o.mass : o.kind === 'ped' ? 1 : .5;
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _a = new THREE.Vector3();
const cars = new Set();
let chainN = 0, chainT = 0;

// throw anything with a velocity; spin is how wild the tumble is
export function launch(o, vx, vy, vz, spin = 1, src) {
  if (!o || o === G.player) return;
  if (o.kind === 'remote') { G.netHit?.(o, vx, vy, vz); return; }
  if (isProp(o)) { o.held = false; o.vx = vx; o.vy = Math.max(o.vy, vy); o.vz = vz; o.sleep = false; o.avx = rand(-10, 10) * spin; o.avz = rand(-10, 10) * spin; return; }
  if (isVeh(o)) {
    if (o.mode === 'player' || o.remoteBy) return;
    if (o.puppet && G.netRole === 'guest') { G.netLaunchV?.(o, vx, vy, vz); return; }
    if (o.mode === 'traffic') G.toParked?.(o);
    o.phys = true; o.held = false; o.settle = 0; o.upT = 0; o.onGround = false;
    o.vx = vx; o.vy = vy; o.vz = vz; o.pq ??= new THREE.Quaternion(); if (!cars.has(o)) { o.pq.setFromEuler(_e.set(0, o.yaw, 0)); cars.add(o); }
    o.w = new THREE.Vector3(rand(-1, 1), rand(-.6, .6), rand(-1, 1)).normalize().multiplyScalar((3 + Math.hypot(vx, vz) * .12) * spin);
    return;
  }
  if (!isCrit(o) || o.dead || o.state === 'ride') return;
  if (['float', 'twister', 'held'].includes(o.state)) o.state = 'idle';
  // a real hit: a blink of freeze-frame, a thump and a little camera punch (not for every tornado tick)
  const pw = Math.hypot(vx, vy, vz);
  if (pw > 12 && !G.netApplying && G.t - (G.lastHitFx || 0) > .22) { G.lastHitFx = G.t; G.feel?.(o.x, (o.y || 0) + 1, o.z, pw * .22); noise(.08, .18, 700); G.hitMarker?.(); burst(o.x, (o.y || 0) + 1.2, o.z, 10, [0xffffff, 0xffd23f], 6, .16, .25, 0); }
  knock(o, vx, Math.max(vy, 3), vz, 1.6 * spin, Math.random() < .6);
  o.flyT = .9; // still dangerous to others for a moment
}
G.launch = launch;

// ---------- vehicles flying through the air ----------
function stepCar(v, dt) {
  if (v.held || v.twist) return;
  v.vy -= 26 * dt; v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt;
  const hit = collideWorld(v, v.r * .8, v.y);
  if (hit) { const vn = v.vx * hit.x + v.vz * hit.z; if (vn < 0) { v.vx -= 1.5 * vn * hit.x; v.vz -= 1.5 * vn * hit.z; if (vn < -6) { SFX.bonk(); G.shake = Math.max(G.shake, .15); v.w.multiplyScalar(-1); } } }
  const gh = heightAt(v.x, v.z), sp = Math.hypot(v.vx, v.vz);
  if (v.y <= gh) {
    v.y = gh;
    if (v.vy < -5) { G.feel?.(v.x, gh, v.z, -v.vy * .3, { noHalt: -v.vy < 14 }); v.vy *= -.38; SFX.bonk(); noise(.15, .2, 300); burst(v.x, gh + .2, v.z, 14, [0xf4eef6, 0xe6dccb], 5, .4, .7, 3); v.w.x += rand(-3, 3); v.w.z += rand(-3, 3); }
    else v.vy = 0;
    const k = Math.exp(-2.2 * dt); v.vx *= k; v.vz *= k; v.w.multiplyScalar(Math.exp(-4 * dt));
  }
  // tumble
  const wl = v.w.length(); if (wl > .01) { _q.setFromAxisAngle(_a.copy(v.w).divideScalar(wl), wl * dt); v.pq.premultiply(_q); }
  // settle: when slow on the ground, flip back onto its wheels
  if (v.y <= gh + .01 && sp < 1.2 && Math.abs(v.vy) < 1) v.settle += dt; else v.settle = 0;
  if (v.settle > .5) {
    _e.setFromQuaternion(v.pq, 'YXZ'); const up = _v.set(0, 1, 0).applyQuaternion(v.pq).y;
    if (!v.upT && up < .9) { v.upT = .45; v.vy = 6; SFX.jump(); }
    const target = _q.setFromEuler(_e.set(0, _e.y, 0, 'YXZ'));
    v.pq.slerp(target, Math.min(1, dt * 8)); v.w.set(0, 0, 0);
    if (v.upT > 0) v.upT -= dt;
    if (v.pq.angleTo(target) < .03 && v.upT <= 0) { v.yaw = _e.y; v.phys = false; v.onGround = true; v.vx = v.vz = v.vy = 0; v.fwd = 0; cars.delete(v); v.g.rotation.set(0, v.yaw, 0); }
  }
}
// called from poseVehicle so flying cars draw tumbling
export function poseFlying(v) { v.g.position.set(v.x, v.y, v.z); v.g.quaternion.copy(v.pq); v.tilt.rotation.set(0, 0, 0); }
G.poseFlying = poseFlying;

// ---------- chain reactions: fast movers bowl over whatever they touch ----------
function movers() {
  const out = [];
  for (const c of G.critters) if (c.state === 'tumble' && (c.flyT > 0) && Math.hypot(c.vx, c.vz) + Math.abs(c.vy) * .3 > 6) out.push(c);
  for (const v of cars) if (!v.held && Math.hypot(v.vx, v.vz) + Math.abs(v.vy) * .3 > 5) out.push(v);
  return out;
}
function contact(m, t, dt) {
  if (t === m || t._hitBy === m && t._hitT > G.t) return;
  const rr = (m.r || .5) * (isVeh(m) ? .9 : 1) + (t.r || .5) * (isVeh(t) ? .9 : 1);
  const dx = t.x - m.x, dz = t.z - m.z; if (Math.abs(dx) > rr || Math.abs(dz) > rr) return;
  const ty = isVeh(t) ? t.y + .8 : t.y + .8, my = isVeh(m) ? m.y + .8 : m.y + .6; if (Math.abs(ty - my) > (isVeh(t) || isVeh(m) ? 2 : 1.6)) return;
  const d = Math.hypot(dx, dz); if (d > rr) return;
  const mm = massOf(m), mt = massOf(t), sp = Math.hypot(m.vx, m.vz), nx = dx / (d || 1), nz = dz / (d || 1);
  const share = clamp(mm / (mm + mt) * 1.6, .25, 1.3);
  t._hitBy = m; t._hitT = G.t + .5;
  launch(t, m.vx * share + nx * 4, 4 + sp * .25 * share, m.vz * share + nz * 4, 1, m);
  const keep = clamp(1 - mt / (mm + mt) * 1.2, .15, .85); m.vx *= keep; m.vz *= keep;
  if (isCrit(m)) m.flyT = Math.max(m.flyT || 0, .4);
  SFX.bonk(); burst((t.x + m.x) / 2, my, (t.z + m.z) / 2, 8, [0xffffff, 0xffd23f], 4, .2, .4);
  if (isCrit(t) && t.kind === 'ped' && Math.random() < .5) say(t, pick(['Whoa!', 'Look out!', 'Bowling!', 'Wheee!', 'Not again!']), 1.2);
  chainN++; chainT = 1.2; G.chaos?.('CHAIN'); if (chainN >= 3) G.hitStop = Math.max(G.hitStop || 0, .05);
}

// ---------- floating on balloons ----------
const floaters = new Set();
const BGEO = new THREE.SphereGeometry(.55, 14, 10); BGEO.scale(1, 1.2, 1);
const SGEO = new THREE.CylinderGeometry(.012, .012, 1.6, 4); SGEO.translate(0, -.8, 0);
const BCOL = [0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff, 0xff8f45];
const strMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
export function addBalloon(o) {
  if (o?.kind === 'remote') { G.netHit?.(o, 0, 20, 0); return true; }
  if (!o || o === G.player || o.dead || isVeh(o) && o.mode === 'player') return false;
  o.balloons ??= []; if (o.balloons.length >= 6) return false;
  const g = new THREE.Group(), b = new THREE.Mesh(BGEO, mat(pick(BCOL))); b.position.y = .6; g.add(b, new THREE.Mesh(SGEO, strMat)); g.children[1].position.y = 0;
  const top = isVeh(o) ? 2.2 : isProp(o) ? o.r * 2 + .4 : (o.top || 1.6) + .3, a = o.balloons.length * 1.1;
  g.position.set(Math.cos(a) * .35 * Math.min(1, o.balloons.length), top + 1.6, Math.sin(a) * .35 * Math.min(1, o.balloons.length)); g.rotation.z = Math.cos(a) * .25; g.rotation.x = Math.sin(a) * .25;
  (isVeh(o) ? o.g : o.g).add(g); o.balloons.push(g); o.floatT = 14;
  if (isCrit(o)) { if (o.state !== 'float') { o.state = 'float'; o.vx = o.vz = 0; o.vy = 0; if (o.kind === 'ped') { setFace(o, 'oh'); say(o, pick(['Whoa, I\'m flying!', 'Put me down!', 'Wheee!', 'I can see my house!']), 1.8); } } }
  else if (isVeh(o)) { if (o.mode === 'traffic') G.toParked?.(o); o.phys = true; o.onGround = false; o.pq ??= new THREE.Quaternion(); if (!cars.has(o)) { o.pq.setFromEuler(_e.set(0, o.yaw, 0)); cars.add(o); o.w = new THREE.Vector3(); } o.vy = Math.max(o.vy || 0, 0); }
  else { o.sleep = false; }
  floaters.add(o); SFX.blow(); return true;
}
export function popBalloon(o) {
  const b = o.balloons?.pop(); if (!b) return;
  const wp = b.getWorldPosition(_v); (b.parent).remove(b); SFX.pop(); burst(wp.x, wp.y + .6, wp.z, 10, [b.children[0].material.color.getHex(), 0xffffff], 4, .2, .5);
}
function stepFloat(o, dt) {
  const n = o.balloons?.length || 0;
  o.floatT -= dt;
  if (n && (o.floatT <= 0 || o.y > 48)) { popBalloon(o); o.floatT = .35; if (o.balloons.length && o.kind === 'ped' && Math.random() < .5) say(o, 'Uh oh!', 1); }
  if (!o.balloons?.length) {
    floaters.delete(o);
    if (isCrit(o)) { o.state = 'idle'; launch(o, o.vx || 0, 0, o.vz || 0, .8); if (o.kind === 'ped') say(o, pick(['Aaaaah!', 'Catch meee!', 'Nooo!']), 1.4); }
    else if (isVeh(o)) { o.w = new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)); }
    return;
  }
  const lift = [0, 1.6, 3.2, 4.6, 5.6, 6.4, 7][n], wind = Math.sin(G.t * .3 + (o.seed || 1)) * 1.2;
  if (isCrit(o)) {
    o.vy = lerp(o.vy, lift, Math.min(1, dt * 1.5)); o.vx = lerp(o.vx || 0, wind, dt * .5); o.vz = lerp(o.vz || 0, .8, dt * .5);
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; collideWorld(o, o.r, o.y);
    o.y = Math.max(o.y, heightAt(o.x, o.z));
    o.pivot.rotation.z = Math.sin(G.t * 2 + o.x) * .15; o.pivot.rotation.x = Math.sin(G.t * 1.6) * .1;
    for (const a of o.arms || []) a.rotation.x = -2.6 + Math.sin(G.t * 9 + a.id) * .3;
    for (const f of o.feet || []) f.rotation.x = Math.sin(G.t * 12 + f.id) * .6;
  } else if (isVeh(o)) {
    o.vy = lerp(o.vy, lift * .7, Math.min(1, dt * 1.2)); o.vx = lerp(o.vx, wind, dt * .4); o.vz = lerp(o.vz, .6, dt * .4);
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; collideWorld(o, o.r * .8, o.y); o.y = Math.max(o.y, heightAt(o.x, o.z));
    _q.setFromAxisAngle(_a.set(0, 0, 1), Math.sin(G.t * 1.3) * .2 * dt); o.pq.premultiply(_q);
  } else { o.vy = lift * .9 + 24 * dt; o.vx = lerp(o.vx, wind, dt); o.sleep = false; }
  for (const b of o.balloons) { b.rotation.z = Math.sin(G.t * 2 + b.id) * .2; }
}

// ---------- tornado capture ----------
export function twist(o, tor) {
  if (o.kind === 'remote') { G.netHit?.(o, (o.x - tor.x) * 3, 22, (o.z - tor.z) * 3); return; }
  if (o === G.player || o.dead || o.twist || o.state === 'ride' || isVeh(o) && o.mode === 'player') return;
  o.twist = { tor, a: Math.atan2(o.z - tor.z, o.x - tor.x), r: Math.max(2, Math.hypot(o.x - tor.x, o.z - tor.z)), h: o.y, sp: rand(2.5, 4) };
  if (isCrit(o)) { if (o.balloons?.length) floaters.delete(o); o.state = 'twister'; if (o.kind === 'ped' && Math.random() < .6) say(o, pick(['Aaaah!', 'Spinny!', 'Wheeee!', 'Help!']), 1.2); }
  else if (isVeh(o)) { if (o.mode === 'traffic') G.toParked?.(o); o.phys = true; o.pq ??= new THREE.Quaternion(); if (!cars.has(o)) { o.pq.setFromEuler(_e.set(0, o.yaw, 0)); cars.add(o); } o.w = new THREE.Vector3(); }
  else { o.held = true; }
  tor.caught.push(o);
}
export function stepTwist(o, dt) {
  const T = o.twist, tor = T.tor, mass = massOf(o);
  T.a += T.sp * dt * (1 + 4 / T.r); T.r = lerp(T.r, 1.6 + Math.min(3, mass * .5), dt * .8); T.h = lerp(T.h, tor.hMax / (1 + mass * .15), dt * .6);
  const x = tor.x + Math.cos(T.a) * T.r, z = tor.z + Math.sin(T.a) * T.r, y = T.h + Math.sin(G.t * 3 + T.a) * .4;
  o.vx = (x - o.x) / dt; o.vz = (z - o.z) / dt; o.vy = (y - o.y) / dt; o.x = x; o.z = z; o.y = y;
  if (isCrit(o)) { o.pivot.rotation.x += dt * 7; o.pivot.rotation.z += dt * 3; o.yaw += dt * 9; }
  else if (isVeh(o)) { _q.setFromEuler(_e.set(dt * 2.5, dt * 4, dt * 1.5)); o.pq.multiply(_q); }
  else { o.g.position.set(o.x, o.y, o.z); o.g.rotation.x += dt * 5; o.g.rotation.z += dt * 4; }
}
export function releaseTwist(o, fling = 1) {
  const T = o.twist; if (!T) return; o.twist = null; const tor = T.tor;
  const tx = -Math.sin(T.a), tz = Math.cos(T.a), ox = Math.cos(T.a), oz = Math.sin(T.a), s = 18 * fling / Math.sqrt(massOf(o) * .5 + .5);
  if (isProp(o)) o.held = false;
  if (isCrit(o)) o.state = 'idle';
  launch(o, tx * s + ox * s * .6, 6 + 6 * fling, tz * s + oz * s * .6, 1.3);
}

export function updatePhys(dt) {
  for (const c of G.critters) if (c.flyT > 0) c.flyT -= dt;
  for (const v of cars) { if (!G.vehicles.includes(v)) { cars.delete(v); continue; } if (!floaters.has(v)) stepCar(v, dt); }
  for (const o of floaters) if (!o.twist) stepFloat(o, dt);
  if (chainT > 0) { chainT -= dt; if (chainT <= 0) chainN = 0; }
  const M = movers(); if (!M.length) return;
  for (const m of M) {
    for (const c of G.critters) { if (c === m || c.dead || !c.g.visible || c.state === 'tumble' || c.state === 'ride' || c.state === 'held' || c.twist || c === G.pet) continue; contact(m, c, dt); }
    for (const v of G.vehicles) { if (v === m || v.mode === 'player' || v.held || v.twist || v.phys && cars.has(v) && Math.hypot(v.vx, v.vz) > 4) continue; if (massOf(m) < 1.5 && Math.hypot(m.vx, m.vz) < 18) continue; contact(m, v, dt); }
    for (const p of G.props) { if (p.gone || p.held || p.kind === 'peel') continue; const dx = p.x - m.x, dz = p.z - m.z, rr = p.r + (m.r || .5); if (Math.abs(dx) < rr && Math.abs(dz) < rr && Math.abs(p.y - m.y - .5) < 1.6) { launch(p, m.vx * .9 + dx * 2, 5 + Math.hypot(m.vx, m.vz) * .2, m.vz * .9 + dz * 2); } }
  }
}
export const flyingCars = cars;
