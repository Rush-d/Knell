// The toy arsenal, built on real physics (phys.js): grab & throw anything, bouncy ball cannon,
// balloons that float things away, a swinging plunger rope, boing pads, firework rockets,
// a chargeable air cannon and a tornado maker. Nothing hurts: people tumble, get dizzy, get up.
import { G, THREE, CFG, PAL, GRAD, rand, pick, clamp, lerp, angDiff, mat, sph, cyl, cone, rbox, mesh, heightAt, collideWorld, insideBuilding, SFX, tone, noise, say, burst, particle, toast, hex } from './core.js';
import { knock, addProp, setFace, spawnPed } from './actors.js';
import { addTrouble } from './systems.js';
import { hitFx, shock, flash, sparks } from './fx.js';
import { initPaint, paintWorld, paintGround, paintBody, splatFx, ink, nextInk, updTurf, decal, paintTick } from './paint.js';
import { launch, addBalloon, popBalloon, twist, stepTwist, releaseTwist, updatePhys, isCrit, isVeh, isProp, massOf, flyingCars } from './phys.js';

export const WEAPONS = [
  { id: 'grab', name: 'Grabber', short: 'Grab', icon: '🧲', desc: 'Hold to grab people, cars, anything. Let go to THROW it!', color: 0x9b6bff },
  { id: 'splat', name: 'Splat Blaster', short: 'Splat', icon: '🔫', desc: 'Spray gooey paint on EVERYTHING: roads, walls, cars, people!', color: 0xff2fb4, rate: .075, paint: true },
  { id: 'roller', name: 'Paint Roller', short: 'Roller', icon: '🖌️', desc: 'Hold to roll a giant paint stripe. Bump people and they get painted!', color: 0x24e0ff, paint: true },
  { id: 'bomb', name: 'Splat Bomb', short: 'Bomb', icon: '💣', desc: 'Throw it, it wobbles, then SPLAT! Paints everything around it', color: 0x7dff2b, rate: .6, paint: true },
  { id: 'charger', name: 'Ink Charger', short: 'Charger', icon: '🎯', desc: 'Hold to charge, let go for a long paint beam that splats far away', color: 0xa64dff, paint: true },
  { id: 'balloon', name: 'Balloon Gun', short: 'Balloons', icon: '🎈', desc: 'Tie balloons to anything and watch it float away', color: 0xffd23f, rate: .26 },
  { id: 'rope', name: 'Grapple Hook', short: 'Hook', icon: '🪢', desc: 'Hook a wall or roof and HOLD to swing. Let go at the bottom to fly! Hook people and cars to yank them to you', color: 0xff6b5b },
  { id: 'rocket', name: 'Firework Rocket', short: 'Rocket', icon: '🎆', desc: 'Fireworks that blast everything sky high', color: 0xff8f45, rate: .8 },
  { id: 'air', name: 'Air Cannon', short: 'Air', icon: '💨', desc: 'Hold to charge, let go for a MEGA blast. Blast the ground to fly!', color: 0x7be0ff },
  { id: 'tornado', name: 'Tornado Maker', short: 'Tornado', icon: '🌪️', desc: 'A mini tornado that sucks everything up and spins it', color: 0x9fe8c8, rate: 2.2 },
  { id: 'bow', name: 'Suction Bow', short: 'Bow', icon: '🏹', desc: 'Hold to pull the string, let go to fire. Suction arrows stick to everything and knock people flying!', color: 0xffb347 },
  { id: 'magnet', name: 'Mega Magnet', short: 'Magnet', icon: '🧲', desc: 'Hold to pull cars, people and stuff to you. Let go to FLING them!', color: 0xff3b5c },
  { id: 'bubble', name: 'Bubble Wand', short: 'Bubbles', icon: '🫧', desc: 'Blow giant wobbly bubbles. Anything they touch floats away inside one!', color: 0x8fd6ff, rate: .32 },
];

export function popText(x, y, z, text, color, big = false) { hitFx(x, y, z, text, color, big); }
const cd = (o, k, t) => { o._cd ??= {}; if ((o._cd[k] || 0) > G.t) return false; o._cd[k] = G.t + t; return true; };
const centerY = o => isVeh(o) ? o.y + 1 : isProp(o) ? o.y + (o.upright ? o.r : 0) : o.y + (o.kind === 'ped' || o.kind === 'remote' ? 1.1 * o.g.scale.x : .4);
export const centerOf = centerY;
const bodies = () => [
  ...G.critters.filter(c => !c.dead && c.g.visible && c.pivot.visible && c.state !== 'ride' && c !== G.pet && c !== held),
  ...G.vehicles.filter(v => v.mode !== 'player' && v.g.visible && v !== held),
  ...G.props.filter(p => !p.gone && p !== held && p.kind !== 'peel' && !p.mine),
  ...(G.remotes || []).filter(r => r.g.visible)];
function blame(o, amt = .2) { if (isCrit(o) && o.kind === 'ped' && cd(o, 'tr', 3)) { addTrouble(amt, 'Launching ' + o.name); G.chaos?.('LAUNCH'); } else if (isVeh(o) && o.mode === 'cop' && cd(o, 'tr', 3)) addTrouble(.8, 'Throwing police cars'); }

// ---------- aiming: ray from the head along camera yaw + pitch; lock-on for the grab tools ----------
// The crosshair ray: where the over-the-shoulder aiming camera looks (screen centre once aiming).
// It stops at walls, ground, people, cars and props, so every shot goes exactly to what is under the crosshair.
const _C = new THREE.Vector3(), _D = new THREE.Vector3(), _H = new THREE.Vector3();
function bodyRadius(t) { return isVeh(t) ? t.r * .9 : isProp(t) ? t.r + .1 : t.kind === 'ped' || t.kind === 'remote' ? .6 * t.g.scale.x + .15 : .5; }
export function computeAim() {
  const p = G.player, drive = p.mode === 'drive', v = p.vehicle;
  const yaw = drive && !(G.lookT > 0) && !(G.aimT > 0) ? v.yaw : G.camYaw, pitch = G.aimPitch || 0, cp = Math.cos(pitch);
  const fx = Math.sin(yaw), fz = Math.cos(yaw), hx = drive ? v.x : p.x, hy = drive ? v.y + 2.2 : p.y + 1.4, hz = drive ? v.z : p.z;
  if (drive) { _C.set(hx - fx * 3, hy + 1.2, hz - fz * 3); _D.set(fx * cp, Math.sin(pitch), fz * cp); }
  else { // same maths as the aiming camera in main.js (shoulder offset, distance 5.4)
    const sx = -Math.cos(yaw) * 1.3, sz = Math.sin(yaw) * 1.3, tx = hx + sx, tz = hz + sz;
    _C.set(tx - fx * 5.4, hy + 2.1 - Math.sin(pitch) * 2.4, tz - fz * 5.4);
    _D.set(tx + fx * cp * 30, hy + .35 + Math.sin(pitch) * 30, tz + fz * cp * 30).sub(_C).normalize();
  }
  const s0 = Math.hypot(hx - _C.x, hz - _C.z) + .6; let hit = 90;
  for (let s = s0; s <= 90; s += .5) { const x = _C.x + _D.x * s, y = _C.y + _D.y * s, z = _C.z + _D.z * s; if (y < heightAt(x, z) || insideBuilding(x, z, y)) { hit = s - .25; break; } }
  let ent = null;
  for (const t of bodies()) {
    const vx = t.x - _C.x, vy = centerY(t) - _C.y, vz = t.z - _C.z, tt = vx * _D.x + vy * _D.y + vz * _D.z; if (tt < s0 || tt > hit) continue;
    const r = bodyRadius(t), d2 = vx * vx + vy * vy + vz * vz - tt * tt, hr = isVeh(t) ? 1.3 : isCrit(t) && t.kind === 'ped' ? 1.1 : r;
    // people/cars are taller than wide: test a short capsule
    const lift = Math.abs(_C.y + _D.y * tt - centerY(t)); if (lift > hr) continue;
    const px = _C.x + _D.x * tt - t.x, pz = _C.z + _D.z * tt - t.z; if (px * px + pz * pz < r * r && d2 < (r + hr) * (r + hr)) { hit = tt; ent = t; }
  }
  G.aimRay = { C: _C, D: _D, s0 };
  _H.set(_C.x + _D.x * hit, _C.y + _D.y * hit, _C.z + _D.z * hit);
  const ax = _H.x - hx, ay = _H.y - hy, az = _H.z - hz, ad = Math.max(.01, Math.hypot(ax, ay, az));
  const A = G.aim ??= {}; Object.assign(A, { ox: hx, oy: hy, oz: hz, yaw: Math.atan2(ax, az), pitch, dx: ax / ad, dy: ay / ad, dz: az / ad, dist: ad, px: _H.x, py: _H.y, pz: _H.z, ent });
  // lock-on for the grab tools: whatever sits closest to the crosshair ray
  const w = WEAPONS[p.weapon]; let best = ent && ['grab', 'balloon', 'rope'].includes(w.id) && !held ? ent : null;
  if (!best && ['grab', 'balloon', 'rope'].includes(w.id) && !held) {
    let bs = 1e9;
    for (const t of bodies()) {
      const vx = t.x - _C.x, vy = centerY(t) - _C.y, vz = t.z - _C.z, d = Math.hypot(vx, vy, vz); if (d < s0 || d > Math.min(45, hit + 3)) continue;
      const ang = Math.acos(clamp((vx * _D.x + vy * _D.y + vz * _D.z) / d, -1, 1)) - Math.min(.06, bodyRadius(t) / d * .6);
      if (ang < .09 && ang + d * .0015 < bs) { bs = ang + d * .0015; best = t; }
    }
  }
  G.lock = best;
  if (best) { A.tx = best.x; A.ty = centerY(best); A.tz = best.z; } else { A.tx = A.px; A.ty = A.py; A.tz = A.pz; }
  return A;
}
export function muzzle() {
  const p = G.player, A = G.aim || computeAim(), drive = p.mode === 'drive';
  const bx = drive ? p.vehicle.x : p.x, bz = drive ? p.vehicle.z : p.z;
  const yaw = Math.hypot(A.tx - bx, A.tz - bz) > 1 ? Math.atan2(A.tx - bx, A.tz - bz) : A.yaw;
  if (drive) { const v = p.vehicle; return { x: v.x + Math.sin(yaw) * (v.r + .6), y: v.y + 1.8, z: v.z + Math.cos(yaw) * (v.r + .6), yaw, pitch: A.pitch, vx: v.vx, vz: v.vz, tx: A.tx, ty: A.ty, tz: A.tz }; }
  return { x: p.x + Math.sin(yaw) * .9, y: p.y + 1.25, z: p.z + Math.cos(yaw) * .9, yaw, pitch: A.pitch, vx: p.vx * .4, vz: p.vz * .4, tx: A.tx, ty: A.ty, tz: A.tz };
}
export function lockTarget() { return G.lock; }
const dirTo = (o, sp, g = 0, cap = 99) => { const dx = o.tx - o.x, dy = o.ty - o.y, dz = o.tz - o.z, d = Math.max(.5, Math.hypot(dx, dy, dz)), t = Math.min(d, cap) / sp; return { vx: dx / d * sp, vy: dy / d * sp + g * t * .5, vz: dz / d * sp }; };

// ---------- shared physics helpers (used by ground pound etc.) ----------
export function push(o, vx, vy, vz) { launch(o, vx, vy, vz); }
export function wakeNear(p) { for (const q of G.props) if (q !== p && q.sleep && !q.gone && Math.abs(q.x - p.x) < 2.6 && Math.abs(q.z - p.z) < 2.6) q.sleep = false; }
export function toParked(v) {
  if (v.mode !== 'traffic') return; v.mode = 'parked'; G.traffic = G.traffic.filter(t => t !== v);
  const d = spawnPed({ type: 'norm' }); d.x = v.x + Math.cos(v.yaw) * (v.r + 1.2); d.z = v.z - Math.sin(v.yaw) * (v.r + 1.2); collideWorld(d, d.r);
  d.state = 'idle'; d.st = 2.5; say(d, pick(['My car!!', 'Hey, where\'s my car going?', 'Whoa, whoa!']), 2); setTimeout(() => G.spawnTraffic?.(1), 15000);
}
G.toParked = toParked;
export function explode(x, y, z, R, P, opts = {}) {
  for (const o of bodies()) {
    const dx = o.x - x, dz = o.z - z, dy = centerY(o) - y, d = Math.hypot(dx, dy, dz); if (d > R) continue;
    const f = (1 - d / R * .6) * P / Math.sqrt(Math.max(1, massOf(o) * .6)), n = Math.max(Math.hypot(dx, dz), .5);
    if (o.balloons?.length) { o.vx += dx / n * f * .5; o.vz += dz / n * f * .5; continue; }
    launch(o, dx / n * f, f * .8 + 6, dz / n * f, 1.4); if (opts.why) blame(o, .15);
  }
  G.shake = Math.max(G.shake, Math.min(.8, P * .025)); G.fovKick = 7;
  for (const c of G.critters) if (c.kind === 'ped' && ['walk', 'goto', 'roam'].includes(c.state) && Math.hypot(c.x - x, c.z - z) < R * 2.5) { c.state = 'flee'; c.fx = x; c.fz = z; c.st = 1.6; if (Math.random() < .3) say(c, pick(['Aaaah!', 'Run!', 'Whoa!']), 1); }
}
G.explode = explode;
export function thawCritter(c) { if (c.ice) { c.g.remove(c.ice); c.ice = null; } burst(c.x, c.y + 1, c.z, 14, [0xffffff, 0x9fe8ff], 4, .2, .6); SFX.pop(); }
export function glue(t, dur = 5) { if (isCrit(t) && !['tumble', 'ride', 'held', 'float', 'twister'].includes(t.state)) { t.state = 'idle'; t.st = dur; } }
G.glue = glue;

// ---------- meshes ----------
const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();
let ropeM, beamM, chargeM;
function stretch(m, ax, ay, az, bx, by, bz) { tmp.set(bx - ax, by - ay, bz - az); const L = tmp.length(); m.position.set(ax, ay, az); m.quaternion.setFromUnitVectors(up, tmp.divideScalar(L || 1)); m.scale.set(1, L, 1); m.visible = true; }
function makeRocket() { const g = new THREE.Group(); const b = mesh(cyl(.16, .16, .9, 10), mat(0xff4f6b), 0, 0, 0, g); b.rotation.x = Math.PI / 2; const t = mesh(cone(.18, .4, 10), mat(0xffd23f), 0, 0, .65, g); t.rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) { const f = mesh(rbox(.04, .35, .3, .02), mat(0x3fb8ff), Math.cos(i * 2.1) * .16, Math.sin(i * 2.1) * .16, -.4, g); f.rotation.z = i * 2.1; } return g; }
function makePlunger() { const g = new THREE.Group(); const c = mesh(sph(.28, 12), mat(0xff4f6b), 0, 0, .1, g); c.scale.set(1, 1, .5); const h = mesh(cyl(.06, .06, .6, 6), mat(0xc98d5e), 0, 0, -.25, g); h.rotation.x = Math.PI / 2; return g; }
function makeBalloonShot() { const m = mesh(sph(.3, 10), mat(pick([0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff]))); m.scale.set(1, 1.2, 1); return m; }
function makePadShot() { const g = new THREE.Group(); mesh(cyl(.7, .7, .2, 16), mat(0x3fb8ff), 0, 0, 0, g); return g; }

// ---------- projectiles ----------
const PR = [];
function spawnPR(kind, m, o, v, extra = {}) { const pr = { kind, m, x: o.x, y: o.y, z: o.z, vx: v.vx, vy: v.vy, vz: v.vz, life: 3, g: 0, ...extra }; m.position.set(pr.x, pr.y, pr.z); G.scene.add(m); PR.push(pr); return pr; }
function killPR(i) { const pr = PR[i]; G.scene.remove(pr.m); PR.splice(i, 1); }
function bodyHit(x, y, z, extra = .3, skip) {
  for (const t of bodies()) {
    if (t === skip) continue;
    const r = (isVeh(t) ? t.r : isProp(t) ? t.r : t.kind === 'ped' ? .8 * t.g.scale.x : .55) + extra, dx = x - t.x, dz = z - t.z, dy = y - centerY(t);
    if (Math.abs(dx) < r && Math.abs(dz) < r && Math.abs(dy) < (isVeh(t) ? 1.7 : r + .5) && dx * dx + dz * dz < r * r) return t;
  }
  return null;
}
const solidAt = (x, y, z) => y < heightAt(x, z) || !!insideBuilding(x, z, y);
function topAt(x, z) { let h = heightAt(x, z); for (const c of G.colliders) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) h = Math.max(h, c.top ?? c.h); return h; }

// ---------- 1. Grabber ----------
let held = null, holdT = 0;
function tryGrab() {
  const A = G.aim, t = G.lock;
  if (!t) { puff(.25); return; }
  if (t.kind === 'remote') { const p = G.player, dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz) || 1; G.netHit(t, dx / d * 14, 9, dz / d * 14); return; }
  held = t; holdT = 0; SFX.blow(); tone(220, .4, 'sine', .1, 440);
  if (isCrit(t)) { if (t.balloons?.length) while (t.balloons.length) popBalloon(t); t.state = 'held'; t.vx = t.vz = t.vy = 0; if (t.kind === 'ped') { setFace(t, 'oh'); say(t, pick(['Put me down!', 'Whoa!', 'I\'m flying!', 'Wheee!']), 1.4); } }
  else if (isVeh(t)) { if (t.mode === 'traffic') toParked(t); launch(t, 0, 0, 0, 0); t.held = true; t.w.set(0, 0, 0); }
  else { t.held = true; t.sleep = false; }
  G.hitMarker?.();
}
function holdStep(dt) {
  const o = held, A = G.aim, p = G.player, m = massOf(o); holdT += dt;
  if (o.dead || o.gone || !G.vehicles.includes(o) && isVeh(o)) { held = null; return; }
  const reach = isVeh(o) ? 7 : 4.5, tx = A.ox + A.dx * reach, ty = Math.max(topAt(tx, A.oz + A.dz * reach) + (isVeh(o) ? .4 : .2), A.oy + A.dy * reach + (isVeh(o) ? .3 : .6)), tz = A.oz + A.dz * reach;
  const k = Math.min(1, dt * (isVeh(o) ? 6 : 10)), nx = lerp(o.x, tx, k), ny = lerp(o.y, ty, k), nz = lerp(o.z, tz, k);
  o.vx = (nx - o.x) / dt; o.vy = (ny - o.y) / dt; o.vz = (nz - o.z) / dt; o.x = nx; o.y = ny; o.z = nz;
  if (isCrit(o)) { o.pivot.rotation.z = Math.sin(G.t * 6) * .3; o.yaw += dt * 2; for (const a of o.arms || []) a.rotation.x = -2.4 + Math.sin(G.t * 14 + a.id) * .4; }
  else if (isVeh(o)) { _q.setFromAxisAngle(up, dt * 1.2); o.pq.premultiply(_q); }
  else { o.g.position.set(o.x, o.y, o.z); o.g.rotation.y += dt * 2; }
  const mz = muzzle(); stretch(beamM, mz.x, mz.y, mz.z, o.x, centerY(o), o.z); beamM.material.opacity = .45 + Math.sin(G.t * 30) * .2;
  if (Math.random() < dt * 30) { const f = Math.random(); particle(lerp(mz.x, o.x, f), lerp(mz.y, centerY(o), f), lerp(mz.z, o.z, f), rand(-1, 1), rand(-1, 1), rand(-1, 1), pick([0x9b6bff, 0xd9ceff, 0xffffff]), .12, .3, 0); }
  if (holdT % .3 < dt) tone(160 + m * 10, .25, 'sine', .04, 200);
}
function throwHeld(drop = false) {
  const o = held; held = null; beamM.visible = false; if (!o) return;
  if (!drop) G.player.throwT = .35;
  if (isVeh(o)) o.held = false; else if (isProp(o)) o.held = false; else if (o.state === 'held') o.state = 'idle';
  if (drop) { launch(o, o.vx * .3, 2, o.vz * .3, .5); return; }
  const A = G.aim, s = 44 / Math.sqrt(Math.max(1, massOf(o) * .5)), gr = isVeh(o) ? 26 : isProp(o) ? 22 : 24;
  const v = dirTo({ x: o.x, y: centerY(o), z: o.z, tx: A.px, ty: A.py, tz: A.pz }, s, gr);
  if (isCrit(o)) { o.state = 'idle'; knock(o, v.vx, v.vy, v.vz, 1.5, true); o.flyT = .9; o._throwT = G.t; } else launch(o, v.vx, v.vy, v.vz, 1.5);
  blame(o, .25);
  SFX.boing(); noise(.15, .2, 1400); G.fovKick = 5; G.shake = Math.max(G.shake, .12);
  shock(o.x, centerY(o), o.z, 0xb9a7ff, 2.4, .3, false);
}
export function releaseHeld() { if (held) throwHeld(true); ropeOff(); charge = 0; if (chargeM) chargeM.visible = false; }

// ---------- 2. Ball Blaster ----------
const balls = [];
function fireBall() {
  const o = muzzle(), v = dirTo(o, 48, 22), k = 1.1 / 48;
  const b = addProp('bouncy', o.x + v.vx * k, o.z + v.vz * k, o.y + v.vy * k); if (!b) return;
  b.mine = true; b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.sleep = false; b.avx = rand(-12, 12); b.avz = rand(-12, 12); b.mass = .9; b.bounce = .82; b.born = G.t;
  balls.push(b); if (balls.length > 30) { const old = balls.shift(); old.dead = true; old.gone = true; burst(old.x, old.y, old.z, 6, 0xffffff, 2, .15, .3); }
  tone(rand(380, 460), .08, 'square', .07, 160); G.fovKick = Math.max(G.fovKick || 0, 1.5); G.feelRecoil?.(.9);
  burst(o.x, o.y, o.z, 4, [0xffffff, 0xff4f8b], 3, .15, .2, 0);
}
function updateBalls(dt) {
  for (const b of balls) {
    if (b.gone) continue; const sp = Math.hypot(b.vx, b.vy, b.vz); if (sp > 12) G.trail?.(b.x, b.y, b.z, 0xff8fb8);
    if (sp > 8 && G.hitTargets?.(b.x, b.y, b.z, b)) { b.vx *= -.4; b.vz *= -.4; b.vy = 6; G.hitMarker?.(); }
    if (sp > 10) for (const v of G.vehicles) { if (v.mode === 'player' || v.phys) continue; if (Math.abs(v.x - b.x) < v.r && Math.abs(v.z - b.z) < v.r && b.y < v.y + 2.2) { v.squash = .15; b.vx *= -.5; b.vz *= -.5; b.vy = 7; SFX.bonk(); if (v.mode === 'traffic' && cd(v, 'bh', 1)) G.emote?.(v, '😠', 1); } }
  }
  for (let i = balls.length - 1; i >= 0; i--) if (balls[i].gone) balls.splice(i, 1);
}

// ---------- 3. Balloon Gun ----------
// ---------- Bubble Wand: big slow wobbly bubbles; whatever they touch floats off inside one ----------
let bubbleGeo = null;
function fireBubble() {
  const o = muzzle(); bubbleGeo ??= sph(.7, 18);
  const m = new THREE.Mesh(bubbleGeo, new THREE.MeshToonMaterial({ color: 0xcfeeff, transparent: true, opacity: .45, emissive: 0x335577, depthWrite: false }));
  const v = dirTo(o, 18, 0); spawnPR('bubble', m, o, v, { g: -.35, life: 2.6, wob: Math.random() * 9 });
  tone(rand(420, 520), .18, 'sine', .06, 760); noise(.12, .05, 2200); G.feelRecoil?.(.4);
}
function trapInBubble(t) {
  if (isCrit(t)) { if (t.state === 'bubble') return false; G.bubbleUp?.(t); return true; }
  if (isVeh(t) && !t.bubble && t.mode !== 'player') { const b = mesh(sph(t.r * 1.25, 20), new THREE.MeshToonMaterial({ color: 0xe6f4ff, transparent: true, opacity: .32, depthWrite: false }), 0, 1, 0, t.g); t.bubble = b; t.st2 = 0; t.by = t.y; t.vx *= .3; t.vz *= .3; SFX.blow(); return true; }
  if (isProp(t)) { launch(t, 0, 9, 0, 1); return true; }
  return false;
}
function fireBalloon() { const o = muzzle(); spawnPR('balloon', makeBalloonShot(), o, dirTo(o, 48, 3), { g: 3, life: 1.4 }); SFX.blow(); G.feelRecoil?.(.7); }

// ---------- 4. Plunger Rope ----------
let rope = null, inp2 = {}; G._rope = () => rope;
// hook assist: if you're not pointing at anything close, the hook finds the nearest rooftop edge ahead
function hookSpot(o) {
  if (G.aim.ent || G.aim.dist < 48) return null;
  const p = G.player, fx = Math.sin(G.camYaw), fz = Math.cos(G.camYaw); let best = null, bs = 1e9;
  for (const c of G.colliders) {
    if (c.h < 4 || c.h > 40) continue;
    const nx = clamp(p.x, c.x0, c.x1), nz = clamp(p.z, c.z0, c.z1), dx = nx - p.x, dz = nz - p.z, d = Math.hypot(dx, dz);
    if (d < 5 || d > 42) continue; const cos = (dx * fx + dz * fz) / d; if (cos < .72) continue;
    const sc = d * (2 - cos); if (sc < bs) { bs = sc; best = { x: nx - dx / d * .2, y: c.h - .3, z: nz - dz / d * .2 }; }
  }
  return best;
}
function fireRope() {
  if (rope) ropeOff();
  const o = muzzle(), spot = hookSpot(o); if (spot) { o.tx = spot.x; o.ty = spot.y; o.tz = spot.z; }
  const v = dirTo(o, 90, 0);
  rope = { state: 'fly', pr: spawnPR('plunger', makePlunger(), o, v, { life: .85 }), spot, tl: spot ? Math.hypot(spot.x - o.x, spot.y - o.y, spot.z - o.z) / 90 : 0 };
  tone(900, .12, 'square', .06, 300);
}
function ropeOff() { if (!rope) return; if (rope.pr) { const i = PR.indexOf(rope.pr); if (i >= 0) killPR(i); } if (rope.m) G.scene.remove(rope.m); rope = null; ropeM.visible = false; }
function ropeStep(dt, down) {
  const p = G.player, mz = muzzle();
  if (rope.state === 'fly') {
    const pr = rope.pr; if (!pr) return;
    if (rope.spot && (rope.tl -= dt) <= 0) { // assisted hook: it bites the roof edge
      const A = rope.spot, i = PR.indexOf(pr); if (i >= 0) PR.splice(i, 1); pr.m.position.set(A.x, A.y, A.z);
      rope.state = 'anchor'; rope.a = A; rope.m = pr.m; rope.pr = null; G.onImpact?.('rope', A.x, A.y, A.z); tone(200, .1, 'square', .1); SFX.bonk(); p.vy = Math.max(p.vy, 5); p.onGround = false; return;
    }
    stretch(ropeM, mz.x, mz.y, mz.z, pr.x, pr.y, pr.z); return;
  }
  if (rope.state === 'yank') { ropeM.visible = false; rope = null; return; }
  // anchored: a real pendulum. The rope has a length; you swing under the hook, the rope slowly
  // reels in so you rise, the stick pumps the swing, and letting go keeps every bit of speed.
  const a = rope.a; stretch(ropeM, mz.x, mz.y, mz.z, a.x, a.y, a.z);
  const rx = p.x - a.x, ry = p.y + 1.2 - a.y, rz = p.z - a.z, r = Math.hypot(rx, ry, rz) || 1;
  if (rope.L == null) { rope.L = clamp(Math.min(r * .72, a.y - p.y - 2.5), 4, 24); rope.t = 0; p.vy = Math.max(p.vy, 7); p.onGround = false; } // start taut: it yanks you off your feet into the swing
  if (!down || p.mode === 'drive') { // let go: fling!
    const sp = Math.hypot(p.vx, p.vy, p.vz);
    if (sp > 9 && rope.t > .25) { p.vy = Math.max(p.vy, 0) + 7; p.flipT = .5; G.fovKick = Math.max(G.fovKick || 0, 6); SFX.whoosh?.() ?? tone(500, .25, 'sawtooth', .05, 1400); say(p, pick(['Wheee!', 'Yeah!', 'Woohoo!']), 1); }
    G.flingT = 2; ropeOff(); return;
  }
  rope.t += dt;
  if (r < 2.4) { p.vy = Math.max(p.vy, 10); G.flingT = 1.5; ropeOff(); SFX.jump(); return; }
  rope.L = Math.max(3.5, rope.L - dt * (p.onGround ? 9 : 2.2)); // on the ground it reels you up off your feet
  const nx = rx / r, ny = ry / r, nz = rz / r;
  if (r > rope.L) {
    const vr = p.vx * nx + p.vy * ny + p.vz * nz; if (vr > 0) { p.vx -= vr * nx; p.vy -= vr * ny; p.vz -= vr * nz; } // the rope goes tight
    const pull = Math.min(r - rope.L, 1.5) * 10; p.vx -= nx * pull * dt * 10; p.vy -= ny * pull * dt * 10; p.vz -= nz * pull * dt * 10;
    if (rope.t < .12 && !rope.jerk) { rope.jerk = true; G.feel?.(p.x, p.y, p.z, 2.5, { quiet: true, noHalt: true }); tone(140, .12, 'triangle', .1, 70); }
  }
  // pump with the stick along where the camera looks, and a little extra swing at the bottom so it feels weighty
  const fx = Math.sin(G.camYaw), fz = Math.cos(G.camYaw), push = (inp2.y || 0) * 16 + 4;
  p.vx += fx * push * dt; p.vz += fz * push * dt; p.vx += -(inp2.x || 0) * Math.cos(G.camYaw) * 10 * dt; p.vz += (inp2.x || 0) * Math.sin(G.camYaw) * 10 * dt;
  const sp = Math.hypot(p.vx, p.vy, p.vz); if (sp > 38) { p.vx *= 38 / sp; p.vy *= 38 / sp; p.vz *= 38 / sp; }
  p.onGround = false; G.flingT = 2;
  // pose: both hands up on the rope, legs swinging with the motion
  p.arms[0].rotation.x = p.arms[1].rotation.x = -2.9; p.arms[0].rotation.z = -.15; p.arms[1].rotation.z = .15;
  p.pivot.rotation.x = clamp((p.vx * fx + p.vz * fz) * -.025, -.6, .6);
  if (sp > 14 && Math.random() < dt * 30) particle(p.x, p.y + .6, p.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0xffffff, .14, .25, 0);
  rope.whT = (rope.whT || 0) - dt; if (sp > 16 && rope.whT <= 0) { rope.whT = .45; tone(300 + sp * 10, .2, 'sine', .035, 900); }
}

// ---------- lobs: land where the crosshair meets the ground (max range), with a preview arc ----------
const LOB = { pad: { max: 30, g: 20 }, bomb: { max: 28, g: 20 }, tornado: { max: 32, g: 0 } };
function lobTarget(maxR) {
  const A = G.aim, hx = A.px - A.ox, hz = A.pz - A.oz, hd = Math.hypot(hx, hz);
  if (A.ent && hd <= maxR) return { x: A.ent.x, y: topAt(A.ent.x, A.ent.z), z: A.ent.z };
  const gy = topAt(A.px, A.pz), onGround = A.py <= gy + .6 && A.dist < 89;
  if (onGround && hd <= maxR) return { x: A.px, y: gy, z: A.pz };
  const d = Math.max(4, Math.min(hd, maxR)), x = A.ox + Math.sin(A.yaw) * d, z = A.oz + Math.cos(A.yaw) * d;
  return { x, y: topAt(x, z), z };
}
function lobVel(o, t, g) { const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz), T = .45 + d / 32, dy = t.y + .2 - o.y; return { vx: dx / T, vy: (dy + .5 * g * T * T) / T, vz: dz / T, T }; }
let arcM = null, ringM = null; const ARCN = 22;
function lobPreview() {
  const p = G.player, w = WEAPONS[p.weapon], L = LOB[w.id];
  if (!L || p.mode === 'drive' || G.wheelOpen || !G.started) { arcM.visible = ringM.visible = false; return; }
  const t = lobTarget(L.max); ringM.visible = true; ringM.position.set(t.x, t.y + .08, t.z); ringM.rotation.z += .03; ringM.scale.setScalar(w.id === 'tornado' ? 3 : 1.6);
  ringM.material.color.setHex(w.color);
  if (!L.g) { arcM.visible = false; return; }
  const o = muzzle(), v = lobVel(o, t, L.g); arcM.visible = true; arcM.material.color.setHex(w.color);
  for (let i = 0; i < ARCN; i++) { const k = (i + 1) / (ARCN + 1) * v.T; _m4.makeTranslation(o.x + v.vx * k, o.y + v.vy * k - .5 * L.g * k * k, o.z + v.vz * k); arcM.setMatrixAt(i, _m4); }
  arcM.instanceMatrix.needsUpdate = true;
}
const _m4 = new THREE.Matrix4();

// ---------- 5. Boing Pads ----------
const pads = [];
function firePad() { const o = muzzle(), t = lobTarget(LOB.pad.max), v = lobVel(o, t, 20); spawnPR('pad', makePadShot(), o, v, { g: 20, life: v.T + 1.5, land: t }); tone(300, .15, 'sine', .08, 600); }
G.placePad = (x, z) => placePad(x, z);
function placePad(x, z) {
  G.onImpact?.('pad', x, 0, z);
  const y = topAt(x, z), g = new THREE.Group(); g.position.set(x, y, z);
  mesh(cyl(1.8, 1.9, .35, 24), mat(0x2b2140), 0, .18, 0, g); const top = mesh(cyl(1.55, 1.55, .12, 24), mat(0x3fb8ff), 0, .4, 0, g);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; mesh(cyl(.08, .08, .4, 6), mat(0xffd23f), Math.cos(a) * 1.7, .3, Math.sin(a) * 1.7, g); }
  mesh(sph(.35, 10), mat(0xff4f8b), 0, .5, 0, g).scale.set(1, .3, 1);
  G.scene.add(g); pads.push({ x, y, z, g, top, sq: 0 }); if (pads.length > 4) { const o = pads.shift(); G.scene.remove(o.g); burst(o.x, o.y + .5, o.z, 8, 0x3fb8ff, 3, .2, .4); }
  shock(x, y, z, 0x3fb8ff, 3, .35); SFX.bonk();
}
function updatePads(dt) {
  const p = G.player;
  for (const pd of pads) {
    pd.sq = Math.max(0, pd.sq - dt * 3); pd.top.position.y = .4 - Math.sin(pd.sq * Math.PI) * .3; pd.top.scale.set(1 + pd.sq * .15, 1, 1 + pd.sq * .15);
    const boing = () => { pd.sq = 1; tone(rand(180, 240), .35, 'sine', .25, 900); burst(pd.x, pd.y + .5, pd.z, 10, [0x3fb8ff, 0xffffff, 0xffd23f], 5, .2, .5, 4); };
    const near = (o, r = 1.9) => Math.abs(o.x - pd.x) < r && Math.abs(o.z - pd.z) < r && Math.hypot(o.x - pd.x, o.z - pd.z) < r;
    if (p.mode === 'drive') { const v = p.vehicle; if (near(v, 2.6) && v.y < pd.y + 1 && cd(pd, 'pv', .6)) { v.vy = 24; v.onGround = false; boing(); G.fovKick = 6; } }
    else if (near(p) && p.y < pd.y + .9 && p.vy <= .5 && cd(pd, 'pp', .3)) { p.vy = 31; p.onGround = false; p.jumps = 1; p.flipT = .5; G.flingT = 1.2; boing(); G.fovKick = 7; G.shake = Math.max(G.shake, .15); }
    for (const c of G.critters) if (!c.dead && c !== G.pet && c.state !== 'ride' && c.state !== 'held' && !c.twist && near(c) && c.y < pd.y + .9 && cd(c, 'pad', .8)) { launch(c, rand(-3, 3) + c.vx * .3, 24, rand(-3, 3) + c.vz * .3, 1.2); boing(); if (c.kind === 'ped' && Math.random() < .5) say(c, pick(['Boiiing!', 'Wheee!', 'Whoaaa!']), 1); }
    for (const v of G.vehicles) if (v.mode !== 'player' && !v.held && !v.twist && near(v, 2.4) && v.y < pd.y + 1 && cd(v, 'pad', .8)) { launch(v, v.vx * .6, 22, v.vz * .6, 1); boing(); }
    for (const q of G.props) if (!q.gone && !q.held && q.kind !== 'peel' && near(q, 1.8) && q.y < pd.y + 1.2 && cd(q, 'pad', .5)) { launch(q, q.vx, 20, q.vz); boing(); }
  }
}

// ---------- 6. Firework Rocket ----------
const shells = [];
function fireRocket() { const o = muzzle(); spawnPR('rocket', makeRocket(), o, dirTo(o, 40, 4), { g: 4, life: 2.6 }); noise(.35, .2, 1800); tone(300, .4, 'sawtooth', .05, 900); G.fovKick = 3; G.feelRecoil?.(2.2); }
function boom(x, y, z) {
  G.onImpact?.('rocket', x, y, z);
  explode(x, y, z, 10, 30, { why: 'Fireworks near' });
  flash(x, y + .5, z, 0xffe9a8, 6, .3); shock(x, Math.max(heightAt(x, z), y - 1), z, 0xffd23f, 10, .55); shock(x, y, z, 0xff4f8b, 6, .4, false);
  if (G.vfx) { // a proper firework: fireball, glittering stars that fall and fade, smoke
    const V = G.vfx; V.impact(x, y + .5, z, 0xffb347, 3);
    for (let i = 0; i < 60; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u), s = 9 + Math.random() * 9; V.spark(x, y + 1, z, Math.cos(a) * r * s, u * s + 4, Math.sin(a) * r * s, pick([0xff4f8b, 0xffd23f, 0x5ff6ff, 0x7dff2b, 0xffffff]), .07, .9 + Math.random() * .7, 6, 1.2, 3.5); }
    for (let i = 0; i < 8; i++) V.smoke(x + rand(-1.5, 1.5), y + rand(0, 1.5), z + rand(-1.5, 1.5), rand(-2, 2), rand(1, 3), rand(-2, 2), 0x8a8295, 1.4, 2.2, -.4, 1.2, .55);
  }
  burst(x, y, z, 40, [0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0xffffff, 0x9b6bff], 14, .32, 1.1, 8);
  noise(.6, .55, 260); tone(70, .5, 'sine', .4, 40);
  for (let i = 0; i < 3; i++) shells.push({ x: x + rand(-2, 2), y: y + 1, z: z + rand(-2, 2), vy: rand(16, 22), t: rand(.55, .9), c: pick([[0xff4f8b, 0xffd23f], [0x3fb8ff, 0xffffff], [0x7bdc5c, 0xffd23f], [0x9b6bff, 0xff8fb8]]) });
  G.hitTargets?.(x, y, z); G.chaos?.('BOOM');
}
function updateShells(dt) {
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i]; s.t -= dt; s.y += s.vy * dt; s.vy -= 10 * dt; particle(s.x, s.y, s.z, 0, -1, 0, 0xffe9a8, .12, .4, 0);
    if (s.t <= 0) { shells.splice(i, 1); for (let k = 0; k < 46; k++) { const a = rand(0, 6.28), e = rand(-1.2, 1.2), sp = rand(7, 11); particle(s.x, s.y, s.z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.sin(a) * Math.cos(e) * sp, pick(s.c), .22, rand(1, 1.6), 4, 1.5); } flash(s.x, s.y, s.z, s.c[0], 5, .25); setTimeout(() => { noise(.2, .25, 2400); for (let k = 0; k < 5; k++) setTimeout(() => noise(.04, .1, 5000), k * 60 + rand(0, 40)); }, 120); }
  }
}

// ---------- 7. Air Cannon ----------
let charge = 0;
function chargeStep(dt) {
  const was = charge; charge = Math.min(1, charge + dt / 1); const o = muzzle(); chargeM.material.color.setHex(0xbff0ff);
  chargeM.visible = true; chargeM.position.set(o.x, o.y, o.z); chargeM.quaternion.copy(G.camera.quaternion); chargeM.scale.setScalar(.3 + charge * 1.2); chargeM.rotation.z += dt * 8;
  if (Math.random() < dt * 40) { const a = rand(0, 6.28), r = 2.5; particle(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r * .6, o.z + rand(-1, 1), -Math.cos(a) * 6, -Math.sin(a) * 4, 0, pick([0xffffff, 0x7be0ff]), .12, .35, 0); }
  if (Math.floor(was * 8) !== Math.floor(charge * 8)) tone(200 + charge * 500, .12, 'sine', .07);
  if (charge >= 1 && was < 1) { tone(900, .2, 'square', .05); flash(o.x, o.y, o.z, 0x7be0ff, 1.5, .15); }
}
function puff(c) {
  c = clamp(c, .2, 1); const A = G.aim, o = muzzle(), p = G.player;
  const R = 7 + 20 * c, S = 10 + 32 * c, fx = A.dx, fy = A.dy, fz = A.dz;
  for (const t of bodies()) {
    const dx = t.x - A.ox, dy = centerY(t) - A.oy, dz = t.z - A.oz, d = Math.hypot(dx, dy, dz); if (d > R || d < .3) continue;
    const cos = (dx * fx + dy * fy + dz * fz) / d; if (cos < .78) continue;
    const f = S * (1 - d / R * .55) / Math.sqrt(Math.max(1, massOf(t) * (isVeh(t) ? .35 : .6)));
    if (t.balloons?.length) { t.vx += dx / d * f * .6; t.vz += dz / d * f * .6; continue; }
    launch(t, dx / d * f, 4 + 10 * c + Math.max(0, fy) * f, dz / d * f, .8 + c); blame(t, .15);
  }
  if (G.fire && Math.hypot(G.fire.x - A.ox, G.fire.z - A.oz) < R) { const dx = G.fire.x - A.ox, dz = G.fire.z - A.oz, d = Math.hypot(dx, dz) || 1; if ((dx * fx + dz * fz) / d > .7) { G.fire.hp -= 9 + 16 * c; burst(G.fire.x, 1.5, G.fire.z, 12, 0xffffff, 5, .3, .6, -2); G.hitMarker?.(); } }
  // recoil: blast the ground while jumping to fly
  const rk = (p.onGround ? 4 : 22) * c; if (p.mode !== 'drive') { p.vx -= fx * rk; p.vz -= fz * rk; p.vy -= fy * rk * 1.3; if (!p.onGround || fy < -.5) { p.onGround = false; G.flingT = 1; } }
  for (let i = 0; i < 3; i++) setTimeout(() => shock(o.x + fx * (3 + i * 4) * c, o.y + fy * (3 + i * 4) * c, o.z + fz * (3 + i * 4) * c, 0xdff6ff, (1.5 + i * 1.6) * (.5 + c), .35, false), i * 50);
  for (let i = 0; i < 20 + 30 * c; i++) particle(o.x, o.y, o.z, fx * rand(15, 40) * c + rand(-3, 3), fy * 25 * c + rand(-2, 3), fz * rand(15, 40) * c + rand(-3, 3), pick([0xffffff, 0xdff6ff, 0x7be0ff]), rand(.15, .35), rand(.3, .6), 0, 2);
  noise(.25 + c * .3, .3 + c * .3, 500 + c * 600); tone(90, .3, 'sine', .25 * c + .05, 50);
  G.fovKick = 3 + 6 * c; G.feelRecoil?.(1.5 + 3 * c); G.shake = Math.max(G.shake, (.1 + .3 * c) * (G.calm ? .3 : 1)); if (c > .8) G.hitStop = Math.max(G.hitStop || 0, .05);
  chargeM.visible = false; charge = 0;
}

// ---------- 8. Tornado Maker ----------
const tors = [];
function fireTornado() {
  const A = G.aim, T0 = lobTarget(LOB.tornado.max), x = T0.x, z = T0.z;
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); G.scene.add(g);
  const tm = new THREE.MeshToonMaterial({ color: 0xdfe6f2, gradientMap: GRAD, transparent: true, opacity: .72, depthWrite: false });
  const rings = []; for (let i = 0; i < 10; i++) { const r = .6 + i * .55; const m = new THREE.Mesh(new THREE.TorusGeometry(r, .2 + i * .08, 6, 22), tm); m.rotation.x = Math.PI / 2; m.position.y = .4 + i * 1.35; g.add(m); rings.push(m); }
  if (tors.length >= 2) endTornado(tors[0]);
  tors.push({ g, rings, x, z, dir: A.yaw, t: 9, hMax: 11, caught: [], snd: 0 });
  g.scale.setScalar(.1); noise(.6, .2, 400);
}
function endTornado(tor) {
  for (const o of tor.caught) releaseTwist(o, 1.2);
  tor.caught = []; G.scene.remove(tor.g); tors.splice(tors.indexOf(tor), 1);
  burst(tor.x, 3, tor.z, 30, [0xffffff, 0xdff6ff, 0xc9c3dc], 10, .35, 1, 2); noise(.4, .3, 600);
}
function updateTornados(dt) {
  const p = G.player;
  for (const tor of [...tors]) {
    tor.t -= dt; tor.dir += Math.sin(G.t * .9 + tor.x) * dt * .8;
    const o = { x: tor.x + Math.sin(tor.dir) * 3.5 * dt, z: tor.z + Math.cos(tor.dir) * 3.5 * dt };
    const hit = collideWorld(o, 2.5); if (hit) tor.dir = Math.atan2(hit.x, hit.z) + rand(-.5, .5);
    tor.x = o.x; tor.z = o.z; const gy = heightAt(tor.x, tor.z);
    const grow = Math.min(1, (9 - tor.t) * 2) * Math.min(1, tor.t * 1.5);
    tor.g.position.set(tor.x, gy, tor.z); tor.g.scale.setScalar(Math.max(.05, grow));
    tor.rings.forEach((r, i) => { r.rotation.z += dt * (6 - i * .3); r.position.x = Math.sin(G.t * 2.4 + i * .7) * i * .12; r.position.z = Math.cos(G.t * 2.1 + i * .6) * i * .12; });
    for (let i = 0; i < 3; i++) { const a = rand(0, 6.28), r = rand(1, 3.5); particle(tor.x + Math.cos(a) * r, gy + .2, tor.z + Math.sin(a) * r, -Math.sin(a) * 6, rand(2, 6), Math.cos(a) * 6, pick([0xd9cfc0, 0xc9c3dc, 0xffffff]), rand(.2, .4), .7, -1); }
    tor.snd -= dt; if (tor.snd <= 0) { tor.snd = .25; const d = Math.hypot(p.x - tor.x, p.z - tor.z); if (d < 60) noise(.3, .12 * (1 - d / 60), 300 + rand(0, 200)); }
    if (grow > .6 && tor.caught.length < 14) for (const b of bodies()) { if (b.twist || b.balloons?.length || b === G.pet) continue; const d = Math.hypot(b.x - tor.x, b.z - tor.z); if (d < 7 && b.y < gy + 5) { twist(b, tor); blame(b, .1); } }
    for (const b of tor.caught) stepTwist(b, dt);
    // the player can ride it too
    if (p.mode !== 'drive') { const dx = p.x - tor.x, dz = p.z - tor.z, d = Math.hypot(dx, dz); if (d < 4.5 && grow > .6) { p.vx += (-dz / (d || 1) * 18 - dx * 1.5) * dt * 3; p.vz += (dx / (d || 1) * 18 - dz * 1.5) * dt * 3; p.vy = Math.max(p.vy, 7); p.onGround = false; G.flingT = 1.2; } }
    if (tor.t <= 0) endTornado(tor);
  }
}

// ---------- Bow: draw, aim, loose ----------
let bowC = 0, arrowGeo = null;
function bowDraw(dt) {
  const was = bowC; bowC = Math.min(1, bowC + dt / .7); const o = muzzle();
  chargeM.visible = true; chargeM.position.set(o.x, o.y, o.z); chargeM.quaternion.copy(G.camera.quaternion); chargeM.scale.setScalar(.15 + bowC * .45); chargeM.material.color.setHex(bowC >= 1 ? 0xffd23f : 0xffb347);
  if (Math.floor(was * 4) !== Math.floor(bowC * 4)) tone(300 + bowC * 400, .05, 'triangle', .05);   // the string creaks tighter
  if (bowC >= 1 && was < 1) { tone(1200, .1, 'sine', .05); G.vfx?.glow(o.x, o.y, o.z, 0, 0, 0, 0xffd23f, .6, .2, 0, 0, 3); }
  G.fovKick = Math.max(G.fovKick || 0, -bowC * 4); // a slight zoom while aiming
}
function fireArrow() {
  chargeM.visible = false; const c = bowC; bowC = 0; if (c < .08) return;
  const o = muzzle(), v = dirTo(o, 22 + c * 38, 0);
  if (!arrowGeo) { arrowGeo = new THREE.Group(); }
  const g = new THREE.Group(); mesh(cyl(.03, .03, 1.1, 5), mat(0xffe1a1), 0, 0, -.2, g).rotation.x = Math.PI / 2; mesh(cyl(.13, .09, .08, 12), mat(0xff3b5c), 0, 0, .38, g).rotation.x = Math.PI / 2;
  for (const a of [0, 2.09, 4.19]) { const f = mesh(new THREE.BoxGeometry(.02, .14, .22), mat(c >= 1 ? 0xffd23f : 0x4dabf7), Math.cos(a) * .06, Math.sin(a) * .06, -.68, g); f.rotation.z = a; }
  spawnPR('arrow', g, o, v, { g: 9, life: 3, pow: c });
  noise(.08, .18, 1800); tone(220, .12, 'triangle', .08, 90); G.feelRecoil?.(.6 + c); G.fovKick = 0;
  if (c >= 1) G.vfx?.ring(o.x, o.y, o.z, 0xffd23f, 1.2, .25, 2);
}
// ---------- Mega Magnet: pull everything in front of you, let go to fling ----------
let magT = 0, magHold = [], magFx = 0;
function magnetStep(dt, down, released) {
  const p = G.player, o = muzzle(), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), hx = p.x + fx * 4, hz = p.z + fz * 4, hy = p.y + 2.2;
  if (down) {
    magT += dt; if (magT < dt * 1.5) { tone(90, .6, 'sawtooth', .05, 140); }
    if ((magFx -= dt) <= 0) { magFx = .25; noise(.25, .04, 200); }
    // field lines: sparks curling in toward the magnet
    for (let i = 0; i < 3; i++) { const a = rand(0, 6.28), r = rand(4, 10), x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r, y = hy + rand(-1.5, 2); G.vfx?.spark(x, y, z, (hx - x) * 2.2, (hy - y) * 2.2, (hz - z) * 2.2, pick([0xff3b5c, 0x4dabf7]), .07, .35, 0, 0, 3); }
    G.vfx?.glow(o.x, o.y, o.z, 0, 0, 0, 0xff3b5c, .5 + Math.sin(G.t * 30) * .1, .05, 0, 0, 2.5);
    const pull = Math.min(1, magT * 1.5);
    magHold = [];
    for (const t of bodies()) {
      const dx = hx - t.x, dz = hz - t.z, d = Math.hypot(dx, dz); if (d > 16) continue;
      const ahead = ((t.x - p.x) * fx + (t.z - p.z) * fz) / (Math.hypot(t.x - p.x, t.z - p.z) || 1); if (ahead < .2 && d > 3) continue;
      const k = (1 - d / 16) * pull, cy = centerY(t), heavy = isVeh(t) ? .6 : 1;
      if (d < 1.4 && Math.abs(cy - hy) < 1.5) { launch(t, dx * 3, (hy - cy) * 3 + 1.2, dz * 3, .05); magHold.push(t); continue; }   // hovering at the magnet
      if (cd(t, 'mag', .12)) launch(t, dx / (d || 1) * 14 * k * heavy, Math.max(2, (hy - cy) * 2.5) * k, dz / (d || 1) * 14 * k * heavy, .15);
      magHold.push(t);
    }
  } else if (released && magT > 0) {
    let n = 0; for (const t of magHold) { if (Math.hypot(t.x - hx, t.z - hz) > 6) continue; launch(t, fx * 28 + rand(-3, 3), 9 + rand(0, 4), fz * 28 + rand(-3, 3), 1.2); blame(t, .05); n++; }
    if (n) { G.vfx?.impact(hx, hy, hz, 0xff3b5c, 1.5 + n * .2, false); popText(hx, hy + 1, hz, n > 2 ? 'MEGA FLING!' : 'FLING!', '#ff3b5c', n > 2); G.shake = Math.max(G.shake || 0, .2); tone(140, .25, 'sawtooth', .1, 600); }
    magT = 0; magHold = [];
  } else magT = 0;
}

// ---------- Paint toys ----------
let blobGeo = null;
function inkBlob(col, r = .2) { blobGeo ??= new THREE.SphereGeometry(1, 10, 8); const m = new THREE.Mesh(blobGeo, mat(col)); m.scale.setScalar(r); const g = new THREE.Group(); g.add(m); return g; }
function fireSplat() {
  const o = muzzle(), col = ink(), v = dirTo(o, 58, 6);
  v.vx += rand(-1.3, 1.3); v.vy += rand(-.8, 1); v.vz += rand(-1.3, 1.3);
  spawnPR('paint', inkBlob(col, rand(.16, .24)), o, v, { g: 6, life: 1.2, col, r: rand(.7, 1.1) });
  if (Math.random() < .5) particle(o.x, o.y, o.z, v.vx * .2 + rand(-1, 1), rand(0, 2), v.vz * .2 + rand(-1, 1), col, .1, .3, 9);
  noise(.04, .05, 1400 + rand(-200, 200)); tone(rand(240, 300), .04, 'sine', .04, 160); G.feelRecoil?.(.35); G.fovKick = Math.max(G.fovKick || 0, .5);
}
function fireBomb() {
  const o = muzzle(), t = lobTarget(LOB.bomb.max), v = lobVel(o, t, 20), col = ink(), g = inkBlob(col, .42);
  mesh(cyl(.08, .08, .3, 6), mat(0x2b2140), 0, .45, 0, g); mesh(sph(.1, 8), mat(0xffffff, { emissive: 0xffffff }), 0, .62, 0, g);
  spawnPR('pbomb', g, o, v, { g: 20, life: v.T + 3, col }); tone(300, .15, 'sine', .08, 620);
}
function splatBomb(x, y, z, col) {
  const R = 4.6;
  paintGround(x, z, 2.2, col, 0);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + rand(-.2, .2), d = rand(1.6, R); paintWorld(x + Math.cos(a) * d, heightAt(x, z) + rand(.2, 1.5), z + Math.sin(a) * d, rand(.6, 1.2), col); }
  for (const t of bodies()) { const d = Math.hypot(t.x - x, t.z - z); if (d > R + 1) continue; const k = 1 - d / (R + 1); paintBody(t, col, 3, isVeh(t)); launch(t, (t.x - x) / (d || 1) * 9 * k, 7 + 8 * k, (t.z - z) / (d || 1) * 9 * k, 1); blame(t, .06); }
  splatFx(x, y + .3, z, col, 3); shock(x, heightAt(x, z) + .1, z, col, R, .5); flash(x, y + .5, z, col, 3, .2);
  for (let i = 0; i < 24; i++) particle(x, y + .4, z, rand(-9, 9), rand(5, 13), rand(-9, 9), pick([col, col, 0xffffff]), rand(.15, .3), rand(.6, 1.1), 20);
  G.shake = Math.max(G.shake || 0, .3); popText(x, y + 2, z, 'SPLAT!', col, true); G.chaos?.('SPLAT'); G.hitMarker?.();
}
// roller: a big paint roller out in front; hold to paint a wide stripe and bump people
let rollerM = null, lastRoll = null, rollSnd = 0;
function rollerStep(dt, down) {
  const p = G.player;
  if (!rollerM) { rollerM = new THREE.Group(); const drum = mesh(cyl(.42, .42, 2.3, 16), mat(0xffffff), 0, 0, 0, rollerM); drum.rotation.z = Math.PI / 2; rollerM.userData.drum = drum; mesh(cyl(.05, .05, 1.5, 6), mat(0x2b2140), 0, .55, -.6, rollerM).rotation.x = .9; mesh(cyl(.09, .09, .5, 8), mat(0xffd23f), 0, 1.05, -1.15, rollerM).rotation.x = .9; G.scene.add(rollerM); }
  const on = p.mode === 'foot' && !p.swimming; rollerM.visible = on; if (!on) return;
  const col = ink(), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = p.x + fx * 1.3, rz = p.z + fz * 1.3, gy = heightAt(rx, rz);
  rollerM.position.set(rx, (down ? gy + .42 : p.y + 1.0), rz); rollerM.rotation.y = p.yaw; rollerM.userData.drum.material.color.setHex(col);
  if (!down) { lastRoll = null; return; }
  const sp = Math.hypot(p.vx, p.vz); rollerM.userData.drum.rotation.x += sp * dt / .42;
  if (!lastRoll || Math.hypot(rx - lastRoll.x, rz - lastRoll.z) > .55) {
    lastRoll = { x: rx, z: rz };
    const sx = Math.cos(p.yaw), sz = -Math.sin(p.yaw);
    for (const o of [-.7, 0, .7]) decal(rx + sx * o, heightAt(rx + sx * o, rz + sz * o), rz + sz * o, 0, 1, 0, .62, col);
    if (sp > 2 && Math.random() < .5) particle(rx + rand(-1, 1), gy + .2, rz, rand(-1, 1), rand(1, 3), rand(-1, 1), col, .12, .4, 12);
  }
  if (sp > 1.5 && (rollSnd -= dt) <= 0) { rollSnd = .16; noise(.12, .05, 300 + rand(0, 80)); }
  for (const t of bodies()) { if (Math.hypot(t.x - rx, t.z - rz) < 1.6 && Math.abs(centerY(t) - gy - 1) < 1.6 && cd(t, 'roll', .7)) { paintBody(t, col, 2, isVeh(t)); launch(t, fx * (6 + sp), 5, fz * (6 + sp), 1); splatFx(t.x, gy + 1, t.z, col, 1.2); popText(t.x, gy + 2.2, t.z, 'ROLLED!', col); blame(t, .05); G.hitMarker?.(); } }
}
// charger: hold to charge, let go for a long beam of ink
let ich = 0;
function inkChargeStep(dt) {
  const was = ich; ich = Math.min(1, ich + dt / .8); const o = muzzle(), col = ink();
  chargeM.visible = true; chargeM.position.set(o.x, o.y, o.z); chargeM.quaternion.copy(G.camera.quaternion); chargeM.scale.setScalar(.25 + ich * .9); chargeM.rotation.z += dt * 10; chargeM.material.color.setHex(col);
  if (Math.random() < dt * 30) particle(o.x + rand(-.6, .6), o.y + rand(-.6, .6), o.z + rand(-.6, .6), 0, 0, 0, col, .1, .25, 0);
  if (Math.floor(was * 6) !== Math.floor(ich * 6)) tone(260 + ich * 520, .1, 'triangle', .06);
  if (ich >= 1 && was < 1) { tone(1000, .15, 'square', .05); flash(o.x, o.y, o.z, col, 1.2, .12); }
}
let beam = null;
function fireCharger() {
  chargeM.visible = false; const c = ich; ich = 0; if (c < .12) return;
  const o = muzzle(), col = ink(), full = c >= 1, A = G.aim;
  let tx = o.tx, ty = o.ty, tz = o.tz; const d0 = Math.hypot(tx - o.x, ty - o.y, tz - o.z), maxD = 12 + c * 48;
  if (d0 > maxD) { const k = maxD / d0; tx = o.x + (tx - o.x) * k; ty = o.y + (ty - o.y) * k; tz = o.z + (tz - o.z) * k; }
  const L = Math.hypot(tx - o.x, ty - o.y, tz - o.z), n = Math.max(1, Math.floor(L / 1.3));
  // paint a trail on the ground under the beam, and splat whatever it hits
  for (let i = 1; i <= n; i++) { const k = i / n, x = o.x + (tx - o.x) * k, y = o.y + (ty - o.y) * k, z = o.z + (tz - o.z) * k; if (y - heightAt(x, z) < 2.5 + c) decal(x, heightAt(x, z), z, 0, 1, 0, .35 + c * .3, col); }
  const t = A?.ent && Math.hypot(A.ent.x - tx, A.ent.z - tz) < 2.5 ? A.ent : bodyHit(tx, ty, tz, .8);
  if (t) { paintBody(t, col, 4, isVeh(t)); const dx = tx - o.x, dz = tz - o.z, dl = Math.hypot(dx, dz) || 1; launch(t, dx / dl * (6 + 14 * c), 4 + 8 * c, dz / dl * (6 + 14 * c), 1); popText(tx, ty + 1, tz, full ? 'MEGA SPLAT!' : 'SPLAT!', col, full); blame(t, .08); G.hitMarker?.(); }
  paintWorld(tx, ty, tz, .9 + c * 1.4, col); splatFx(tx, ty, tz, col, 1 + c * 2);
  if (!beam) { beam = mesh(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, .5, 0), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); beam.raycast = () => { }; G.scene.add(beam); }
  beam.material.color.setHex(col); beam.material.opacity = .9; beam.visible = true; stretch(beam, o.x, o.y, o.z, tx, ty, tz); beam.scale.x = beam.scale.z = .12 + c * .18; beam.userData.t = .3;
  noise(.15, .25 + c * .2, 900); tone(140, .2, 'sawtooth', .07 + c * .05, 60); G.shake = Math.max(G.shake || 0, .1 + c * .15); G.feelRecoil?.(1 + c * 2); G.fovKick = Math.max(G.fovKick || 0, 2 + c * 3);
}
G.nextInk = nextInk; G.inkNow = ink;

// ---------- firing ----------
let prevFire = false, fcd = 0;
export function handleWeapons(inp, dt) {
  inp2 = inp; computeAim();
  const p = G.player, w = WEAPONS[p.weapon]; fcd -= dt;
  const down = inp.fire && !G.wheelOpen && !G.player.vehicle?.fly, pressed = down && !prevFire, released = !down && prevFire; prevFire = down;
  if (held && w.id !== 'grab') throwHeld(true);
  if (w.id !== 'rope' && rope) ropeOff();
  if (w.id !== 'air' && charge) { charge = 0; chargeM.visible = false; }
  if (w.id === 'grab') { if (pressed && !held) tryGrab(); else if (held && down) holdStep(dt); else if (held && released) throwHeld(); return; }
  if (w.id === 'rope') { if (pressed) fireRope(); if (rope) ropeStep(dt, down); return; }
  if (w.id === 'air') { if (down) chargeStep(dt); else if (released) puff(charge); return; }
  document.body.classList.toggle('painting', !!w.paint);
  if (w.id !== 'roller' && rollerM) rollerM.visible = false;
  if (w.id === 'roller') { rollerStep(dt, down); return; }
  if (w.id === 'charger') { if (down) inkChargeStep(dt); else if (released) fireCharger(); return; }
  if (w.id === 'bow') { if (down) bowDraw(dt); else if (released) fireArrow(); return; }
  if (w.id === 'magnet') { magnetStep(dt, down, released); return; }
  if (down && fcd <= 0) {
    fcd = w.rate;
    if (w.id === 'splat') fireSplat(); else if (w.id === 'bomb') fireBomb(); else if (w.id === 'balloon') fireBalloon(); else if (w.id === 'bubble') fireBubble(); else if (w.id === 'pad') firePad(); else if (w.id === 'rocket') fireRocket(); else if (w.id === 'tornado') fireTornado();
    G.recoil = .12;
  }
}

export function initWeapons() {
  initPaint();
  G.peels ??= []; G.puddleAt = () => null;
  ropeM = mesh(new THREE.CylinderGeometry(.04, .04, 1, 6).translate(0, .5, 0), mat(0xffffff)); ropeM.visible = false; ropeM.raycast = () => { }; G.scene.add(ropeM);
  beamM = mesh(new THREE.CylinderGeometry(.12, .2, 1, 8).translate(0, .5, 0), new THREE.MeshBasicMaterial({ color: 0xb9a7ff, transparent: true, opacity: .5, depthWrite: false })); beamM.visible = false; G.scene.add(beamM);
  arcM = new THREE.InstancedMesh(new THREE.SphereGeometry(.09, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, depthWrite: false }), ARCN); arcM.frustumCulled = false; arcM.visible = false; G.scene.add(arcM);
  ringM = new THREE.Mesh(new THREE.TorusGeometry(1, .09, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false })); ringM.rotation.x = -Math.PI / 2; ringM.visible = false; G.scene.add(ringM);
  chargeM = new THREE.Mesh(new THREE.TorusGeometry(.6, .07, 6, 24), new THREE.MeshBasicMaterial({ color: 0xbff0ff, transparent: true, opacity: .8, depthWrite: false })); chargeM.visible = false; G.scene.add(chargeM);
}

export function updateWeapons(dt) {
  updatePhys(dt);
  for (let i = PR.length - 1; i >= 0; i--) {
    const pr = PR[i]; pr.life -= dt; if (pr.stuck) pr.vx = pr.vy = pr.vz = 0; else pr.vy -= pr.g * dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
    pr.m.position.set(pr.x, pr.y, pr.z); tmp.set(pr.vx, pr.vy, pr.vz).normalize(); if (!pr.stuck) pr.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tmp);
    if (pr.kind === 'rocket' && Math.random() < .9) { particle(pr.x - tmp.x * .5, pr.y - tmp.y * .5, pr.z - tmp.z * .5, rand(-1, 1), rand(-1, 1), rand(-1, 1), pick([0xffd23f, 0xff8f45, 0xffffff]), .18, .3, 0); particle(pr.x, pr.y, pr.z, 0, .5, 0, 0xd9d4e6, .3, .9, -.5); }
    if (pr.kind === 'pad') pr.m.rotation.y += dt * 10;
    if (pr.kind !== 'rocket' && !pr.stuck) G.trail?.(pr.x - tmp.x * .3, pr.y - tmp.y * .3, pr.z - tmp.z * .3, pr.kind === 'balloon' ? pr.m.material.color.getHex() : pr.kind === 'pad' ? 0x7fd0ff : pr.kind === 'bubble' ? 0xdff4ff : 0xffb0a0);
    const t = pr.kind === 'pad' ? null : bodyHit(pr.x, pr.y, pr.z, pr.kind === 'balloon' ? .45 : .3);
    const wall = solidAt(pr.x, pr.y, pr.z);
    if (pr.kind !== 'pad' && G.hitTargets?.(pr.x, pr.y, pr.z, pr)) { G.hitMarker?.(); if (pr.kind === 'rocket') boom(pr.x, pr.y, pr.z); if (pr.kind !== 'plunger') { killPR(i); continue; } }
    if (pr.kind === 'arrow') {
      if (pr.stuck) { pr.vx = pr.vy = pr.vz = 0; pr.m.quaternion.copy(pr.q); pr.m.position.set(pr.x, pr.y, pr.z); if (pr.on) { pr.x = pr.on.x + pr.ox; pr.y = (pr.on.y ?? 0) + pr.oy; pr.z = pr.on.z + pr.oz; } if (pr.life <= 0) { killPR(i); } continue; }
      const gy = heightAt(pr.x, pr.z);
      if (t) { const sp = Math.hypot(pr.vx, pr.vz) || 1, k = .25 + pr.pow * .75; launch(t, pr.vx / sp * 12 * k, 5 + 6 * k, pr.vz / sp * 12 * k, .8); blame(t, .05); G.hitMarker?.(); popText(pr.x, pr.y + .5, pr.z, pr.pow > .95 ? 'BULLSEYE!' : 'THWACK!', '#ffb347', pr.pow > .95);
        G.vfx?.impact(pr.x, pr.y, pr.z, 0xffb347, .8 + pr.pow, false); tone(900, .06, 'square', .07, 300); killPR(i); continue; }
      if (wall || pr.y <= gy + .05) { pr.stuck = true; pr.q = pr.m.quaternion.clone(); pr.g = 0; pr.life = 8; if (pr.y <= gy + .05) pr.y = gy + .05; noise(.06, .2, 2200); tone(700, .05, 'square', .06, 1200); G.vfx?.impact(pr.x, pr.y, pr.z, 0xfff1cf, .4, true); continue; }
      continue;
    }
    if (pr.kind === 'paint' || pr.kind === 'pbomb') {
      const k = 1 + Math.min(.6, Math.hypot(pr.vx, pr.vy, pr.vz) * .02); pr.m.scale.set(1 / Math.sqrt(k), 1 / Math.sqrt(k), k);
      if (pr.kind === 'pbomb') { pr.m.scale.setScalar(1 + Math.sin(G.t * 30) * .08); pr.m.rotation.x += dt * 9; }
      const gy = heightAt(pr.x, pr.z);
      if (pr.kind === 'paint' && t) { paintBody(t, pr.col, 1, isVeh(t)); splatFx(pr.x, pr.y, pr.z, pr.col, .8); launch(t, pr.vx * .06, 1.5, pr.vz * .06, .3); G.hitMarker?.(); blame(t, .03); if (cd(t, 'splatw', 1.2)) popText(pr.x, pr.y + .6, pr.z, pick(['SPLAT!', 'SPLOTCH!', 'GOOP!']), pr.col); G.onImpact?.('paint', pr.x, pr.y, pr.z, t); killPR(i); continue; }
      if (wall || pr.y <= gy + .1 || pr.life <= 0) {
        if (pr.kind === 'paint') { paintWorld(pr.x, pr.y, pr.z, pr.r, pr.col); splatFx(pr.x, Math.max(pr.y, gy + .1), pr.z, pr.col, .6); killPR(i); continue; }
        // the bomb lands, wobbles a moment, then bursts
        if (!pr.fuse) { pr.fuse = G.t + .55; pr.vx = pr.vz = 0; pr.vy = 0; pr.g = 0; pr.y = Math.max(pr.y, gy + .35); tone(500, .08, 'square', .06); tone(700, .08, 'square', .06, null, .15); tone(900, .08, 'square', .06, null, .3); }
      }
      if (pr.fuse && G.t > pr.fuse) { splatBomb(pr.x, pr.y, pr.z, pr.col); killPR(i); continue; }
      continue;
    }
    if (pr.kind === 'bubble') {
      pr.wob += dt * 9; const k = 1 + Math.sin(pr.wob) * .09; pr.m.scale.set(k, 2 - k, k); pr.vx *= Math.exp(-dt * .5); pr.vz *= Math.exp(-dt * .5);
      if (t && trapInBubble(t)) { G.onImpact?.('bubble', pr.x, pr.y, pr.z, t); G.hitMarker?.(); blame(t, .05); G.chaos?.('BUBBLE'); killPR(i); continue; }
      if (wall || pr.life <= 0 || t) { burst(pr.x, pr.y, pr.z, 10, [0xe6f4ff, 0xbfe9ff], 3, .14, .4, 2); SFX.pop(); killPR(i); continue; }
      continue;
    }
    if (pr.kind === 'balloon') {
      if (t) { G.onImpact?.('balloon', pr.x, pr.y, pr.z, t); if (addBalloon(t)) { G.hitMarker?.(); blame(t, .08); G.chaos?.('FLOAT'); } killPR(i); continue; }
      if (wall || pr.life <= 0) { G.onImpact?.('balloon', pr.x, pr.y, pr.z); burst(pr.x, pr.y, pr.z, 6, pr.m.material.color.getHex(), 2, .15, .3); SFX.pop(); killPR(i); continue; }
    } else if (pr.kind === 'rocket') {
      if (t || wall || pr.life <= 0) { boom(pr.x, Math.max(pr.y, heightAt(pr.x, pr.z) + .3), pr.z); killPR(i); continue; }
    } else if (pr.kind === 'pad') {
      if (wall || pr.life <= 0 || pr.vy < 0 && pr.land && pr.y <= pr.land.y + .3) { const L = pr.land && Math.hypot(pr.x - pr.land.x, pr.z - pr.land.z) < 3 ? pr.land : { x: pr.x - pr.vx * dt, z: pr.z - pr.vz * dt }; placePad(L.x, L.z); killPR(i); continue; }
    } else if (pr.kind === 'plunger') {
      if (!rope || rope.pr !== pr) { killPR(i); continue; }
      if (t) { // yank it to you
        G.onImpact?.('rope', pr.x, pr.y, pr.z, t);
        const p = G.player, dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz) || 1, s = clamp(d * 1.3, 10, 30) / Math.sqrt(Math.max(1, massOf(t) * .5));
        if (t.balloons?.length) popBalloon(t);
        launch(t, dx / d * s, 6 + d * .12, dz / d * s, 1); blame(t, .15); SFX.boing(); G.hitMarker?.(); rope.state = 'yank'; killPR(i); rope.pr = null; continue;
      }
      if (wall) { G.onImpact?.('rope', pr.x, pr.y, pr.z); rope.state = 'anchor'; rope.a = { x: pr.x - pr.vx * dt, y: pr.y - pr.vy * dt, z: pr.z - pr.vz * dt }; rope.m = pr.m; PR.splice(i, 1); rope.pr = null; tone(200, .1, 'square', .1); SFX.bonk(); G.player.vy = Math.max(G.player.vy, 5); G.player.onGround = false; continue; }
      if (pr.life <= 0) { ropeOff(); continue; }
    }
  }
  if (rope && rope.state === 'anchor' && rope.m) rope.m.position.set(rope.a.x, rope.a.y, rope.a.z);
  if (beam?.visible) { beam.userData.t -= dt; beam.material.opacity = Math.max(0, beam.userData.t / .3) * .9; beam.scale.x = beam.scale.z = beam.scale.x * (1 - dt * 3); if (beam.userData.t <= 0) beam.visible = false; }
  paintTick(dt); updateBalls(dt); updatePads(dt); updateShells(dt); updateTornados(dt); lobPreview();
  if (!held) beamM.visible = false;
}
