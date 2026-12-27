// Things that fly: an FPV racing drone, a helicopter and a little stunt plane.
// Controls (same buttons as driving, so kids don't have to learn a new layout):
//   stick = move / turn,   Jump = go UP,   Grab = go DOWN   (plane: Jump = boost, the stick climbs and banks)
// Feel: they have momentum and tilt into the way they move; you can land on roofs, bump into
// buildings without blowing up, and the drone has a real first-person (FPV) camera with a wide lens.
import { G, THREE, mat, mesh, rbox, sph, cyl, clamp, lerp, angDiff, heightAt, collideWorld, SFX, tone, noise, burst, particle, shadow } from './core.js';

const C = { glass: 0x2a3a58, dark: 0x2b2833, chrome: 0xeef0f5, rotor: 0x3a3646, white: 0xfafafa, red: 0xff3b4d, green: 0x2ed15a, yellow: 0xffd23f };
const M = {}; const m = c => M[c] ??= mat(c);
export const FT = {
  drone: { max: 34, acc: 3.2, climb: 11, yaw: 2.6, r: .9, mass: .3, clear: .25, fpv: true },
  heli: { max: 30, acc: 1.4, climb: 8, yaw: 1.4, r: 3.4, mass: 2.5, clear: .05 },
  plane: { max: 46, acc: .8, climb: 0, yaw: 1.1, r: 3.6, mass: 1.8, clear: .1 },
};

// ---------------- models ----------------
function rotor(parent, x, y, z, r, blades, col = C.rotor) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  for (let i = 0; i < blades; i++) { const b = mesh(rbox(r * 2, .05, r * .16, .02), m(col), 0, 0, 0, g); b.rotation.y = i / blades * Math.PI; }
  mesh(cyl(r * .1, r * .1, .14, 10), m(C.chrome), 0, 0, 0, g);
  // a faint disc so the spinning blur reads from far away
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .08, depthWrite: false })); disc.rotation.x = -Math.PI / 2; g.add(disc); g.userData.disc = disc;
  return g;
}
function drone(tilt, bodyMat) {
  const rotors = [];
  mesh(rbox(.75, .22, 1.0, .1), bodyMat, 0, .45, 0, tilt);
  mesh(rbox(.5, .14, .7, .06), m(C.dark), 0, .6, -.05, tilt);
  mesh(sph(.13, 12), m(C.glass), 0, .45, .52, tilt);                       // FPV camera
  mesh(rbox(.3, .2, .1, .04), m(C.dark), 0, .45, .44, tilt);
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const arm = mesh(rbox(.9, .07, .12, .03), m(C.dark), sx * .45, .45, sz * .42, tilt); arm.rotation.y = sx * sz * -.75;
    mesh(cyl(.1, .1, .16, 10), m(C.dark), sx * .75, .5, sz * .7, tilt);
    rotors.push(rotor(tilt, sx * .75, .6, sz * .7, .45, 2, sz > 0 ? C.red : C.white));
    mesh(sph(.05, 6), m(sz > 0 ? C.red : C.green), sx * .75, .4, sz * .7, tilt);
  }
  for (const s of [-1, 1]) mesh(rbox(.06, .3, .06, .02), m(C.dark), s * .3, .2, 0, tilt);
  mesh(rbox(.8, .05, .08, .02), m(C.dark), 0, .06, .3, tilt); mesh(rbox(.8, .05, .08, .02), m(C.dark), 0, .06, -.3, tilt);
  return { rotors, tail: null };
}
function heli(tilt, bodyMat) {
  // body: a lathe teardrop, glass bubble in front, boom to the tail
  const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * (1.35 - t * .25) + .02, -Math.cos(a) * 2.3)); }
  const body = new THREE.LatheGeometry(pts, 20); body.rotateX(Math.PI / 2);
  const b = mesh(body, bodyMat, 0, 1.75, 0, tilt); b.scale.set(1, .95, 1);
  const bub = mesh(sph(1.12, 20), m(C.glass), 0, 1.95, 1.15, tilt); bub.scale.set(1.05, .9, 1.05);
  mesh(sph(.35, 10), m(0x9fc4e8), -.45, 2.4, 1.9, tilt).scale.set(1, .5, .3);
  const boom = mesh(cyl(.32, .18, 4.6, 12), bodyMat, 0, 2.05, -4.0, tilt); boom.rotation.x = Math.PI / 2 - .04;
  mesh(rbox(.14, 1.4, 1.0, .06), bodyMat, 0, 2.6, -6.1, tilt);
  mesh(rbox(1.6, .1, .6, .04), bodyMat, 0, 2.1, -5.6, tilt);
  const tail = rotor(tilt, .2, 2.7, -6.2, .7, 2, C.white); tail.rotation.z = Math.PI / 2;
  mesh(cyl(.25, .3, .5, 10), m(C.dark), 0, 3.25, 0, tilt);
  const main = rotor(tilt, 0, 3.55, 0, 4.6, 3);
  for (const s of [-1, 1]) {
    mesh(rbox(.14, .14, 3.8, .06), m(C.dark), s * 1.15, .12, 0, tilt);
    for (const z of [-.9, .9]) { const st = mesh(cyl(.06, .06, .9, 6), m(C.dark), s * 1.0, .55, z, tilt); st.rotation.z = s * .3; }
  }
  mesh(new THREE.BoxGeometry(.04, .5, 1.4), m(C.yellow), 1.3, 1.6, -.3, tilt); mesh(new THREE.BoxGeometry(.04, .5, 1.4), m(C.yellow), -1.3, 1.6, -.3, tilt);
  return { rotors: [main], tail, seat: null };
}
function plane(tilt, bodyMat) {
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(Math.max(.05, Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * .95 * (1 - Math.max(0, t - .45) * 1.5)), (t - .4) * 7.6)); }
  const body = new THREE.LatheGeometry(pts, 18); body.rotateX(-Math.PI / 2);
  mesh(body, bodyMat, 0, 1.75, .3, tilt);
  const cab = mesh(sph(.75, 16), m(C.glass), 0, 2.45, .6, tilt); cab.scale.set(.9, .7, 1.5);
  mesh(rbox(9.5, .16, 1.7, .08), m(C.white), 0, 1.95, .4, tilt);                    // wing
  for (const s of [-1, 1]) mesh(rbox(1.2, .18, 1.72, .08), bodyMat, s * 4.2, 1.96, .4, tilt);
  mesh(rbox(3.4, .12, 1.0, .05), m(C.white), 0, 2.1, -4.1, tilt);                    // tailplane
  mesh(rbox(.14, 1.5, 1.2, .05), bodyMat, 0, 2.8, -4.2, tilt);                       // fin
  mesh(cyl(.42, .5, .5, 14), m(C.dark), 0, 1.75, 3.45, tilt).rotation.x = Math.PI / 2;
  const prop = new THREE.Group(); prop.position.set(0, 1.75, 3.78); tilt.add(prop);
  for (let i = 0; i < 2; i++) { const b = mesh(rbox(.18, 2.6, .06, .03), m(C.dark), 0, 0, 0, prop); b.rotation.z = i * Math.PI / 2; }
  mesh(new THREE.ConeGeometry(.24, .4, 12), m(C.red), 0, 0, .2, prop).rotation.x = Math.PI / 2;
  const pd = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .1, depthWrite: false })); prop.add(pd); prop.userData.disc = pd;
  for (const s of [-1, 1]) { const l = mesh(cyl(.06, .06, 1.1, 6), m(C.dark), s * .9, .9, 1.2, tilt); l.rotation.z = s * .25; const w = mesh(cyl(.34, .34, .22, 14), m(C.dark), s * 1.1, .36, 1.2, tilt); w.rotation.z = Math.PI / 2; }
  mesh(cyl(.18, .18, .14, 10), m(C.dark), 0, .55, -3.6, tilt).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(1.2, .02, .6), m(C.yellow), s * 3, 2.04, .4, tilt);
  return { rotors: [], prop };
}
export function buildAircraft(type, tilt, bodyMat) {
  const r = type === 'drone' ? drone(tilt, bodyMat) : type === 'heli' ? heli(tilt, bodyMat) : plane(tilt, bodyMat);
  return { wheels: [], lights: [], seat: null, ...r };
}

// ---------------- flying ----------------
function groundAt(x, z, y) { return G.groundUnderY ? G.groundUnderY(x, z, y) : heightAt(x, z); }
export function flyStep(v, inp, dt) {
  const ft = FT[v.type], fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
  v.spinUp = clamp((v.spinUp || 0) + dt * (v.mode === 'player' ? 1.2 : -.6), 0, 1);
  const g = groundAt(v.x, v.z, v.y + .5);
  if (v.type === 'plane') return planeStep(v, inp, dt, g);
  const up = inp.up ? 1 : 0, down = inp.down ? 1 : 0, ready = v.spinUp > .6;
  // vertical: up / down / hover with a little float
  const wantVy = ready ? (up - down) * ft.climb : -3;
  v.vy = lerp(v.vy || 0, wantVy, Math.min(1, dt * (v.type === 'drone' ? 5 : 2.2)));
  // horizontal: push where the stick points (relative to the nose), with momentum
  const air = v.y > g + .6;
  const turn = (inp.steer || 0) * ft.yaw * (air || v.type === 'drone' ? 1 : 0);
  v.yawV = lerp(v.yawV || 0, turn, Math.min(1, dt * (v.type === 'drone' ? 8 : 3))); v.yaw -= v.yawV * dt;
  const push = air ? (inp.throttle || 0) : 0, boost = v.type === 'drone' && inp.boost ? 1.5 : 1;
  const tvx = Math.sin(v.yaw) * push * ft.max * boost, tvz = Math.cos(v.yaw) * push * ft.max * boost;
  const k = Math.min(1, dt * ft.acc); v.vx = lerp(v.vx || 0, tvx, k); v.vz = lerp(v.vz || 0, tvz, k);
  v.x += v.vx * dt; v.z += v.vz * dt; v.y += v.vy * dt;
  // tilt into the motion (springy)
  const fwdV = v.vx * fx + v.vz * fz, latV = v.vx * Math.cos(v.yaw) - v.vz * Math.sin(v.yaw);
  v.tP = lerp(v.tP || 0, clamp(fwdV / ft.max, -1, 1) * (v.type === 'drone' ? .55 : .22) + (tvx * fx + tvz * fz - fwdV) * .006, Math.min(1, dt * 6));
  v.tR = lerp(v.tR || 0, clamp(-v.yawV * fwdV * .02 + latV * .02, -.5, .5), Math.min(1, dt * 6));
  ground(v, g, dt); walls(v);
  v.fwd = fwdV; v.onGround = v.y <= g + .02;
}
function planeStep(v, inp, dt, g) {
  const ft = FT.plane, onGround = v.y <= g + .05;
  let sp = v.sp || 0;
  if (onGround) {
    // taxi like a car; push the stick forward to speed up, pull back (or Jump) when fast to lift off
    sp = lerp(sp, Math.max(0, inp.throttle || 0) * ft.max + (inp.up ? ft.max : 0), Math.min(1, dt * .5));
    if ((inp.throttle || 0) < -.3) sp = Math.max(0, sp - dt * 25);
    v.yaw -= (inp.steer || 0) * 1.2 * dt * clamp(sp / 8, 0, 1);
    v.pitch = lerp(v.pitch || 0, sp > 26 && (inp.up || (inp.throttle || 0) > .8) ? .22 : 0, Math.min(1, dt * 3));
    v.bank = lerp(v.bank || 0, 0, Math.min(1, dt * 5));
  } else {
    // in the air it always flies: stick up climbs, stick sideways banks and turns, Jump = boost
    const want = ft.max * (inp.up ? 1.35 : 1);
    sp = lerp(sp, want, Math.min(1, dt * .6));
    v.pitch = lerp(v.pitch || 0, clamp((inp.throttle || 0) * .55 - (inp.down ? .4 : 0), -.6, .6), Math.min(1, dt * 2.2));
    v.bank = lerp(v.bank || 0, clamp(-(inp.steer || 0) * .85, -.85, .85), Math.min(1, dt * 2.5));
    v.yaw += v.bank * dt * 1.25;
  }
  v.sp = sp;
  const cp = Math.cos(v.pitch || 0);
  v.vx = Math.sin(v.yaw) * sp * cp; v.vz = Math.cos(v.yaw) * sp * cp;
  v.vy = onGround ? (v.pitch > .15 ? sp * Math.sin(v.pitch) : 0) : sp * Math.sin(v.pitch) - (sp < 18 ? (18 - sp) * .6 : 0);
  v.x += v.vx * dt; v.z += v.vz * dt; v.y += v.vy * dt;
  v.tP = -(v.pitch || 0); v.tR = v.bank || 0;
  ground(v, g, dt); walls(v);
  v.fwd = sp; v.onGround = v.y <= g + .02;
}
function ground(v, g, dt) {
  if (v.y < g) {
    const hard = (v.vy || 0) < -9;
    v.y = g;
    if (hard) { v.vy = -v.vy * .3; SFX.bonk(); noise(.2, .3, 300); burst(v.x, g + .3, v.z, 14, [0xf4eef6, 0xd9cfe6], 5, .3, .6, 3); if (v.mode === 'player') G.shake = Math.max(G.shake || 0, .4); if (v.type === 'plane') v.sp *= .4; }
    else v.vy = Math.max(0, v.vy || 0);
  }
  if (v.y > 260) { v.y = 260; v.vy = Math.min(0, v.vy); }
}
function walls(v) {
  const hit = collideWorld(v, v.r * .8, v.y + .5);
  if (hit) { const vn = v.vx * hit.x + v.vz * hit.z; if (vn < 0) { v.vx -= 1.6 * vn * hit.x; v.vz -= 1.6 * vn * hit.z; if (vn < -6) { SFX.bonk(); if (v.mode === 'player') G.shake = Math.max(G.shake || 0, .3); if (v.type === 'plane') { v.yaw += Math.PI * .8; v.sp *= .5; } } } }
}
export function poseFly(v, dt) {
  v.g.position.set(v.x, v.y, v.z); v.g.rotation.y = v.yaw;
  v.tilt.rotation.x = v.tP || 0; v.tilt.rotation.z = v.tR || 0;
  const s = v.spinUp || 0;
  for (const r of v.rotors || []) { r.rotation.y += dt * 40 * s; if (r.userData.disc) r.userData.disc.material.opacity = .05 + s * .12; }
  if (v.tail) v.tail.rotation.y += dt * 55 * s;
  if (v.prop) { v.prop.rotation.z += dt * (5 + (v.sp || 0) * 2.2); v.prop.userData.disc.material.opacity = Math.min(.18, (v.sp || 0) * .01); }
  if (v.g.visible) shadow(v.x, v.z, v.r * .7, heightAt(v.x, v.z), 1 + Math.min(2, (v.y - heightAt(v.x, v.z)) * .03));
  // rotor wash kicks up dust near the ground
  if (s > .5 && v.type !== 'plane') { const hgt = v.y - heightAt(v.x, v.z); if (hgt < 8 && Math.random() < dt * (v.type === 'heli' ? 30 : 10)) { const a = Math.random() * 6.3, r = v.r * 1.2; particle(v.x + Math.cos(a) * r, heightAt(v.x, v.z) + .2, v.z + Math.sin(a) * r, Math.cos(a) * 6, .6, Math.sin(a) * 6, 0xf4eef6, .35, .6, 0); } }
}
// engine sound: a buzz for the drone, a thwop for the heli, a hum for the plane
let sndT = 0;
export function flySound(v, dt) {
  sndT -= dt; if (sndT > 0 || !(v.spinUp > .2)) return;
  if (v.type === 'heli') { sndT = .11; tone(70, .08, 'sawtooth', .06 * v.spinUp, 50); }
  else if (v.type === 'drone') { sndT = .06; tone(420 + Math.hypot(v.vx || 0, v.vz || 0) * 12, .07, 'sawtooth', .025, 400); }
  else { sndT = .09; tone(90 + (v.sp || 0) * 3, .1, 'square', .03); }
}
