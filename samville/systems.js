import { flyStep, flySound } from './fly.js';
// Player, blasters, trouble & cops, traffic, coins, random events.
import { G, THREE, CFG, PAL, GRAD, tone, noise, rand, randi, pick, clamp, lerp, angDiff, mat, ink, sph, cyl, tor, rbox, cap, mesh, heightAt, collideWorld, insideBuilding, SFX, say, burst, particle, toast, addCoins, engine, hex } from './core.js';
import { makeCharacter, setHat, setFace, animChar, knock, bubbleUp, bubbleVehicle, makeVehicle, placeVehicle, driveVehicle, poseVehicle, addProp, spawnPed, spawnAnimal, resumeCritter, line, VT } from './actors.js';
import { ROADS, LANE, PITCH } from './world.js';
import { nearDoor, roomSpot } from './interiors.js';
import { WEAPONS, handleWeapons, popText, thawCritter, releaseHeld, explode } from './weapons.js';
export { WEAPONS };

const KID = hex(CFG.color);

// ======================= player =======================
export function createPlayer() {
  const ch = makeCharacter({ shirt: KID, skin: PAL.skin[1], hairStyle: 'short', hair: 0x4a3428, shoe: 0xffffff, acc: false });
  setHat(ch, G.save.hat);
  const p = { kind: 'player', ...ch, x: 6, y: 0, z: -29, vx: 0, vy: 0, vz: 0, yaw: Math.PI, mode: 'foot', vehicle: null, onGround: true, r: .45, top: 2.6, weapon: 0, state: 'ok', st: 0, av1: 0, av2: 0, fireCd: 0, carry: null };
  G.scene.add(p.g); G.player = p;
  // pizza box held overhead during deliveries
  p.box = mesh(rbox(.9, .2, .9, .06), mat(0xffffff), 0, 2.6, 0, p.P); p.box.visible = false;
  mesh(rbox(.5, .05, .1, .02), mat(0xff8a7a), 0, .11, 0, p.box);
  // toy blaster in hand
  const gun = new THREE.Group(); gun.position.set(.42, 1.02, .5); p.P.add(gun); p.gun = gun;
  p.gunMat = mat(0x3fb8ff).clone(); p.gunMat2 = mat(0xffffff).clone();
  ink(mesh(rbox(.36, .42, .95, .14), p.gunMat, 0, 0, 0, gun), .04); ink(mesh(cyl(.13, .17, .45, 12), p.gunMat2, 0, .02, .66, gun), .04).rotation.x = Math.PI / 2;
  ink(mesh(sph(.24, 12), p.gunMat2, 0, .32, -.18, gun), .04); mesh(rbox(.16, .34, .18, .06), mat(0x2b2140), 0, -.3, -.12, gun);
  // pet
  const pet = spawnAnimal(CFG.pet.type === 'cat' ? 'cat' : 'dog', p.x - 1.5, p.z + 1, { color: hex(CFG.pet.color), name: CFG.pet.name, state: 'follow' });
  pet.pet = true; G.pet = pet;
  return p;
}

const _near = (list, x, z, maxD, f = () => true) => { let best = null, bd = maxD; for (const o of list) { if (!f(o)) continue; const d = Math.hypot(o.x - x, o.z - z) - (o.r || 0); if (d < bd) { bd = d; best = o; } } return best; };

G.interactionTarget = () => interactionTarget();
export function interactionTarget() {
  const p = G.player;
  if (p.mode === 'drive') return { label: 'Get out', icon: '🚪', act: exitVehicle };
  if (G.room) { const s = roomSpot(p.x, p.z); if (s) return { label: s.label, icon: s.icon, obj: s, act: s.act }; }
  const ts = G.spots.tennis; if (Math.abs(p.x - ts.x) < ts.w && Math.abs(p.z - ts.z) < ts.d) return { label: 'Play tennis', icon: '🎾', obj: p, act: () => G.startTennis?.() };
  const van = _near(G.vehicles, p.x, p.z, 3, v => v.type === 'van');
  if (van) return { label: 'Get ice cream', icon: '🍦', obj: van, act: () => iceCream(van) };
  const v = _near(G.vehicles, p.x, p.z, 2.2, v => !v.bubble && v.mode !== 'cop' && !v.remoteBy);
  if (v) return { label: v.fly ? 'Fly' : v.mode === 'traffic' ? 'Borrow ride' : 'Hop in', icon: v.type === 'heli' ? '🚁' : v.type === 'plane' ? '✈️' : v.type === 'drone' ? '🛸' : v.type === 'bike' ? '🚲' : v.type === 'moto' ? '🏍️' : v.type === 'truck' ? '🚚' : '🚗', obj: v, act: () => enterVehicle(v) };
  { const ex = G.extraInteract?.(p); if (ex) return ex; }
  if (G.fishSpot && Math.abs(p.x - G.fishSpot.x) < 2.6 && Math.abs(p.z - G.fishSpot.z) < 4.5 && p.y > .3 && !G.fishing) return { label: 'Fish', icon: '🎣', obj: { x: G.fishSpot.x, y: 1, z: G.fishSpot.z + 2 }, act: () => G.startFishing?.() };
  for (const r of G.remotes || []) if (r.g.visible && Math.hypot(r.x - p.x, r.z - p.z) < 3) return { label: 'Wave', icon: '👋', obj: r, act: () => G.netWave?.() };
  if (!G.room) { const d = nearDoor(p.x, p.z); if (d) return { label: 'Go inside', icon: '🚪', obj: { x: d.x - (d.fx ?? 0) * 2, y: 1.2, z: d.z - (d.fz ?? 0) * 2 }, act: () => G.enterRoom(d) }; }
  const c = _near(G.critters, p.x, p.z, 2.6, c => c.kind === 'ped' && (c.state === 'walk' || c.state === 'goto' || c.state === 'keeper'));
  if (c) return { label: 'Say hi', icon: '👋', obj: c, act: () => { c.state = 'idle'; c.st = 2.5; c.yaw = Math.atan2(p.x - c.x, p.z - c.z); c.waving = true; if (!(c.hiCd > G.t)) { c.hiCd = G.t + 20; G.addHonor?.(1); } say(c, c.friend ? line('friend') : pick(['Hi ' + CFG.kid + '!', 'Hello!', 'Nice ' + (G.save.hat ? 'hat' : 'shirt') + '!', 'Woof? I mean, hi!', 'Have a pizza day!']), 2); SFX.hey(); } };
  const pet = G.pet; if (pet && Math.hypot(pet.x - p.x, pet.z - p.z) < 2.6 && !G.parties?.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 14)) return { label: 'Pet ' + CFG.pet.name, icon: '🐾', obj: pet, act: () => { if (G.petTrick?.()) return; say(pet, pick(['♥', 'Happy ' + CFG.pet.type + '!', CFG.pet.type === 'cat' ? 'Purrr' : 'Woof woof!']), 1.6); burst(pet.x, 1.2, pet.z, 6, [0xff8fb8, 0xff6b8a], 2, .15, .8, -1); CFG.pet.type === 'cat' ? SFX.meow() : SFX.woof(); if (!(pet.hiCd > G.t)) { pet.hiCd = G.t + 15; G.addHonor?.(1); } } };
  return { label: 'Dance', icon: '💃', act: () => G.startDance?.(p) };
}
let iceCd = 0;
function iceCream(van) {
  if (G.t < iceCd) { say(van, 'Come back soon!', 1.5); return; }
  iceCd = G.t + 60; say(van, 'Free ice cream for ' + CFG.kid + '!', 2.5); SFX.yay(); addCoins(5); toast('🍦 +5 🪙');
  burst(G.player.x, 2.6, G.player.z, 14, [0xffb6cf, 0xfff1a8, 0xa9ecd2], 3, .18, 1);
}

export function enterVehicle(v) {
  const p = G.player;
  if (v.mode === 'traffic') {
    const d = spawnPed({ type: 'norm' }); d.x = v.x + Math.cos(v.yaw) * 2.6; d.z = v.z - Math.sin(v.yaw) * 2.6; collideWorld(d, d.r);
    d.state = 'idle'; d.st = 2.5; say(d, pick(['Sure, borrow it! Bring it back clean!', 'Take it for a spin, ' + CFG.kid + '!', 'Okay! Mind the ducks!']), 2.6);
    G.traffic = G.traffic.filter(t => t !== v); setTimeout(() => spawnTraffic(1), 15000);
  }
  if (v.type === 'drone') v.pilotAt = { x: p.x, z: p.z, yaw: p.yaw };
  v.mode = 'player'; p.mode = 'drive'; p.vehicle = v; p.vx = p.vz = 0; G.onFly?.(!!v.fly, v);
  if (v.seat) { v.tilt.add(p.g); p.g.position.set(0, v.seat.y, v.seat.z); p.g.rotation.set(0, 0, 0); p.feet.forEach(f => f.position.z = .35); }
  else p.g.visible = false;
  SFX.horn('honk'); G.onEnter?.(v);
}
G.exitVehicle = () => exitVehicle();
// ---- little animations that make the kid feel alive ----
const FIDGETS = ['look', 'stretch', 'tap', 'yawn', 'wave'];
function animExtras(p, dt, hs) {
  const a = p.arms, h = p.head, t = G.t;
  // in the air: knees tucked, free arm up while rising, both out like wings when falling
  if (!p.onGround && !p.swimming && !(p.flipT > 0) && !p.pound) {
    const up = clamp(p.vy / 10, -1, 1); p.feet[0].position.y = .3 + Math.max(0, up) * .12; p.feet[1].position.y = .26 + Math.max(0, up) * .1;
    a[0].rotation.x = up > 0 ? -2.4 : -1.2; a[0].rotation.z = up > 0 ? -.2 : -1.1;
  }
  // throwing: a big overarm whip
  if (p.throwT > 0) { p.throwT -= dt; const k = 1 - p.throwT / .35; a[1].rotation.x = k < .35 ? -2.9 : lerp(-2.9, -.2, (k - .35) / .65); a[0].rotation.x = -.6; p.pivot.rotation.x = Math.sin(k * Math.PI) * .25; }
  // cheering after something good
  if (p.cheerT > 0) { p.cheerT -= dt; a[0].rotation.x = -2.9 + Math.sin(t * 20) * .3; a[0].rotation.z = -.3; if (h) h.rotation.x = -.2; if (p.onGround && p.cheerT > .3 && Math.sin(t * 10) > .95) p.vy = Math.max(p.vy, 4); }
  // standing still for a while: little fidgets
  if (p.onGround && hs < .3 && !p.held && !(G.aimT > 0) && !(p.cheerT > 0)) p.idleT = (p.idleT || 0) + dt; else { p.idleT = 0; p.fidget = null; }
  if (p.idleT > 3.5 && !p.fidget) { p.fidget = pick(FIDGETS); p.fidT = 0; }
  if (p.fidget) {
    p.fidT += dt; const f = p.fidT, e = Math.sin(Math.min(1, f / 2.2) * Math.PI);
    if (p.fidget === 'look' && h) h.rotation.y = Math.sin(f * 2.4) * .8 * e;
    else if (p.fidget === 'stretch') { a[0].rotation.x = lerp(a[0].rotation.x, -3, e); a[0].rotation.z = -.4 * e; p.P.scale.y *= 1 + .06 * e; if (h) h.rotation.x = -.3 * e; }
    else if (p.fidget === 'tap') p.feet[0].position.y = .12 + Math.max(0, Math.sin(f * 14)) * .07;
    else if (p.fidget === 'yawn' && h) { h.rotation.x = -.45 * e; a[0].rotation.x = -2.2 * e; a[0].rotation.z = -1 * e; }
    else if (p.fidget === 'wave') { a[0].rotation.z = -2.5 - Math.sin(f * 12) * .4 * e; a[0].rotation.x = 0; }
    if (f > 2.2) { p.fidget = null; p.idleT = 1.5 + Math.random() * 2; }
  } else if (h && !(p.cheerT > 0)) { h.rotation.y = lerp(h.rotation.y, 0, Math.min(1, dt * 6)); h.rotation.x = lerp(h.rotation.x, 0, Math.min(1, dt * 6)); }
}
G.cheerKid = (t = 1.2) => { G.player.cheerT = t; };
export function exitVehicle() {
  const p = G.player, v = p.vehicle; if (!v) return;
  if (v.seat) G.scene.add(p.g);
  p.g.visible = true; v.mode = 'parked'; p.mode = 'foot'; p.vehicle = null; G.onFly?.(false, v);
  v.tilt.visible = true;
  const side = v.r + 1.1;
  p.x = v.x - Math.cos(v.yaw) * side; p.z = v.z + Math.sin(v.yaw) * side;
  if (insideBuilding(p.x, p.z, 0, .5)) { p.x = v.x + Math.cos(v.yaw) * side; p.z = v.z - Math.sin(v.yaw) * side; }
  collideWorld(p, p.r); p.y = heightAt(p.x, p.z); p.yaw = v.yaw; p.vy = 5.5; p.onGround = false; p.sqV = 5; burst(p.x, p.y + .2, p.z, 6, 0xf4eef6, 2, .2, .4, 2);
  if (v.type === 'drone' && v.pilotAt) { p.x = v.pilotAt.x; p.z = v.pilotAt.z; p.yaw = v.pilotAt.yaw; p.y = heightAt(p.x, p.z); G.camSnap = true; }
  else if (v.fly && v.y > heightAt(v.x, v.z) + 2) { p.y = v.y; p.vy = 4; p.onGround = false; G.flingT = 1.5; }
  engine(0, false);
}

export function setWeapon(i) { const p = G.player; if (p.weapon === i) return; releaseHeld(); p.weapon = i; if (WEAPONS[i].paint) G.nextInk?.(); G.onWeapon?.(WEAPONS[i]); SFX.ding(); tintGun(); }
export function tintGun() { const p = G.player, w = WEAPONS[p.weapon]; p.gunMat.color.setHex(w.paint && G.inkNow ? G.inkNow() : w.color); p.gunMat2.color.setHex(0xffffff); p.gun.scale.setScalar(1.25); }
G.popText = popText; G.thaw = thawCritter; G.explode = explode; G.addCoins = addCoins;
const TOP = { car: 1.85, cop: 2.1, truck: 3.35, van: 3.5, moto: 1.3, bike: 1.2 };
G.groundUnderY = (x, z, y) => groundUnder(x, z, y).h;
function groundUnder(x, z, y) {
  let h = heightAt(x, z), v = null;
  for (const c of G.colliders) { const top = c.top ?? c.h; if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y >= top - .6 && top > h) h = top; }
  for (const o of G.vehicles) { if (o.mode === 'player' || o.bubble || o.held) continue; const t = o.y + (TOP[o.type] || 2) * o.g.scale.x; if (Math.hypot(x - o.x, z - o.z) < o.r * .85 && y >= t - .7 && t > h) { h = t; v = o; } }
  for (const o of G.props) { if (o.gone || o.held || o.kind === 'peel') continue; const t = o.y + (o.upright ? o.r * 1.6 : o.r); if (Math.hypot(x - o.x, z - o.z) < o.r && y >= t - .5 && t > h) { h = t; v = null; } }
  return { h, v };
}
export function updatePlayer(inp, dt, t) {
  const p = G.player;
  p.fireCd -= dt;
  if (inp.hornP) { SFX.horn(G.save.horn); for (const c of G.critters) if (c.kind === 'ped' && c.state === 'walk' && Math.hypot(c.x - p.x, c.z - p.z) < 12 && Math.random() < .5) { say(c, pick(['Beep beep!', 'Hi ' + CFG.kid + '!', 'Nice horn!', 'Ahh!']), 1.4); } }
  if (inp.swapP) setWeapon((p.weapon + 1) % WEAPONS.length);
  if (p.mode === 'drive') {
    const v = p.vehicle, hop = VT[v.type].hop;
    if (v.fly) {
      flyStep(v, { throttle: inp.y, steer: inp.x, up: inp.jump, down: inp.fire }, dt); flySound(v, dt);
      if (inp.hornP && v.type === 'drone') { G.fpv = !G.fpv; G.camSnap = true; }
      p.x = v.x; p.y = v.y; p.z = v.z; p.yaw = v.yaw;
    } else {
    const hopNow = inp.jumpP && v.onGround && hop;
    if (inp.jumpP && !v.onGround && !(v.rollT > 0) && (v.airT || 0) > .12) { v.rollT = .55; v.rollDir = inp.x < 0 ? -1 : 1; tone(600, .3, 'sine', .1, 1200); }
    driveVehicle(v, { throttle: inp.y, steer: inp.x, drift: inp.jump && !hopNow && v.onGround, hop: hopNow }, dt);
    p.x = v.x; p.y = v.y; p.z = v.z; p.yaw = v.yaw;
    engine(Math.abs(v.fwd || 0), v.type !== 'bike');
    if (v.seat) animChar(p, 0, t, dt);
    // car wash
    const w = G.spots.wash; if (Math.abs(v.x - w.x) < w.w && Math.abs(v.z - w.z) < w.d && G.t > (G.washCd || 0)) carWash(v);
    }
  } else if (p.swimming) { G.swimStep(p, inp, dt, t); } else {
    if (p.state === 'knock') {
      p.st += dt; p.vy -= 24 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; collideWorld(p, p.r, p.y);
      const gh = heightAt(p.x, p.z); if (p.y < gh) { p.y = gh; p.vy = p.vy < -4 ? -p.vy * .4 : 0; p.vx *= .9; p.vz *= .9; }
      p.pivot.rotation.x += p.av1 * dt; p.av1 *= Math.exp(-2 * dt);
      if (p.st > 1.4) { p.pivot.rotation.x = Math.atan2(Math.sin(p.pivot.rotation.x), Math.cos(p.pivot.rotation.x)) * .85; if (p.st > 2) { p.pivot.rotation.x = 0; p.state = 'ok'; setFace(p, 'happy'); } }
    } else {
      const cy = G.camYaw, fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy);
      let wx = fx * inp.y + rx * inp.x, wz = fz * inp.y + rz * inp.x; const m = Math.min(1, Math.hypot(wx, wz));
      p.sprintT = m > .88 ? (p.sprintT || 0) + dt : 0; const sprint = p.sprintT > .3; G.sprint = sprint && p.onGround;
      const sp = (sprint ? 14.5 : 10.5) * (G.rushT > 0 ? 1.35 : 1);
      if (p.dance > 0 && (m > .3 || inp.fire || inp.jumpP)) { p.dance = 0; p.waving = false; p.P.position.y = -.55; }
      G.aimT = inp.fire ? .7 : Math.max(0, (G.aimT || 0) - dt);
      if (G.aimT > 0) p.yaw += angDiff(p.yaw, cy) * Math.min(1, dt * 18); // strafe: face where you aim
      else if (m > .05) { const dyaw = angDiff(p.yaw, Math.atan2(wx, wz)) * Math.min(1, dt * 22); p.yaw += dyaw; p.turnLean = lerp(p.turnLean || 0, clamp(-dyaw / Math.max(dt, .001) * .04, -.3, .3), Math.min(1, dt * 8)); }
      if (m > .05) { const l = Math.hypot(wx, wz); wx /= l; wz /= l; }
      if (G.flingT > 0 && !p.onGround) { G.flingT -= dt; p.vx += wx * m * 22 * dt; p.vz += wz * m * 22 * dt; }
      else {
        const hs0 = Math.hypot(p.vx, p.vz), stopping = m < .05;
        const k = Math.min(1, dt * (p.onGround ? (stopping ? 17 : hs0 < sp * m ? 24 : 16) : 5)); p.vx = lerp(p.vx, wx * sp * m, k); p.vz = lerp(p.vz, wz * sp * m, k);
        if (p.onGround && stopping && hs0 > 9 && Math.random() < dt * 40) particle(p.x, p.y + .1, p.z, -p.vx * .1 + rand(-.5, .5), rand(.4, 1), -p.vz * .1 + rand(-.5, .5), 0xf1e6d6, rand(.18, .3), .4, 1, 2);
      }
      // --- jumping: big jump, double jump with a flip, (no ground pound) ---
      if (inp.jumpP) {
        if (p.onGround) { p.vy = 12.5 * (G.jumpT > 0 ? 1.35 : 1); p.onGround = false; p.jumps = 1; p.stretch = .25; p.sqV = 7; SFX.jump(); burst(p.x, p.y + .2, p.z, 10, 0xf4eef6, 3, .3, .5, 2); }
        else if (p.jumps === 1) { p.vy = 11.5; p.jumps = 2; p.flipT = .5; p.stretch = .2; tone(500, .2, 'sine', .14, 1100); burst(p.x, p.y + .5, p.z, 12, [0xffd23f, 0xffffff, 0xff7eb6], 3, .2, .5, 0); G.popText?.(p.x, p.y + 3, p.z, 'FLIP!', '#ffd23f'); if (Math.random() < .35) say(p, pick(['Woo-hoo!', 'Flip!', 'Ta-da!']), 1); }
        // no ground pound: two jumps only
      }
      const g = p.vy > 0 ? (inp.jump ? 19 : 30) : 36;
      if (!p.onGround || p.vy > 0) p.vy -= g * dt; else p.vy = 0;
      const py0 = p.y; p.vy = Math.max(p.vy, -45); p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
      if (!(G.colliders.some(c => p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 && py0 >= (c.top ?? c.h) - .6))) collideWorld(p, p.r, p.y + .1);
      const gr = groundUnder(p.x, p.z, Math.max(p.y, py0));
      if (p.y <= gr.h) {
        const fall = -p.vy;
        p.y = gr.h;
        if (!p.onGround) {
          if (gr.v && fall > 4) { p.vy = 13; p.jumps = 1; gr.v.squash = .25; SFX.boing(); G.popText?.(p.x, p.y + 2.5, p.z, 'BOING!', '#ff7eb6'); burst(p.x, p.y, p.z, 8, 0xffffff, 3, .2, .4); }
          else {
            if (p.pound) { G.explode?.(p.x, p.y, p.z, 7, 15, { why: 'Ground-pounding near' }); burst(p.x, p.y + .2, p.z, 26, [0xf4eef6, 0xffd23f], 9, .4, .7, 6); G.popText?.(p.x, p.y + 2.5, p.z, 'POUND!', '#ff8f45', true); SFX.bonk(); noise(.3, .3, 200); say(p, pick(['Ground pound!', 'Ka-POW!', 'Boom!']), 1); G.chaos('POUND'); }
            else if (fall > 9) { p.squash = .18; burst(p.x, p.y + .1, p.z, 16, [0xf4eef6, 0xe8dcc6], 5, .32, .55, 3); G.feel?.(p.x, p.y, p.z, fall * .2, { noHalt: fall < 22 }); SFX.bonk(); }
            else if (fall > 4) burst(p.x, p.y + .1, p.z, 6, 0xf4eef6, 2.5, .22, .4, 3);
            if (fall > 3) { p.sqV = -Math.min(10, fall * .4); G.feelLand?.(fall); }
            p.vy = 0; p.onGround = true; p.jumps = 0; p.pound = false; G.flingT = 0;
          }
        } else p.vy = 0;
      } else if (p.y > gr.h + .08) p.onGround = false;
      if (p.flipT > 0) { p.flipT -= dt; p.pivot.rotation.x = -(1 - Math.max(0, p.flipT) / .5) * Math.PI * 2; if (p.flipT <= 0) p.pivot.rotation.x = 0; }
      if (p.pound) { p.pivot.rotation.x = 0; if (Math.random() < .8) particle(p.x, p.y + 1, p.z, 0, 4, 0, 0xffffff, .25, .3, 0); }
      for (const v of G.vehicles) { if (v.bubble || p.y > v.y + 1.2) continue; const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz), rr = v.r + p.r; if (d < rr && d > 0) { p.x = v.x + dx / d * rr; p.z = v.z + dz / d * rr; const vs = Math.hypot(v.vx, v.vz); if (vs > 6 && v.mode !== 'parked') { p.state = 'knock'; p.st = 0; p.vx = v.vx * .7 + dx / d * 3; p.vz = v.vz * .7 + dz / d * 3; p.vy = 6; p.av1 = 8; setFace(p, 'oh'); SFX.boing(); say(p, 'Whoa!', 1); } } }
      for (const pr of G.props) { if (pr.gone || pr.kind === 'peel' || pr.mine && G.t - pr.born < .5) continue; const dx = pr.x - p.x, dz = pr.z - p.z, d = Math.hypot(dx, dz), rr = pr.r + p.r; if (d < rr && Math.abs(pr.y - p.y) < 1.5) { const s = Math.hypot(p.vx, p.vz); pr.x = p.x + dx / (d || 1) * rr; pr.z = p.z + dz / (d || 1) * rr; if (s > 2) { pr.vx = dx / (d || 1) * s * (1.4 / pr.mass * .5 + .6); pr.vz = dz / (d || 1) * s * (1.4 / pr.mass * .5 + .6); pr.vy = pr.kind === 'ball' ? 6 : 2; pr.avx = rand(-6, 6); pr.sleep = false; if (pr.kind === 'ball') SFX.boing(); } } }
      for (const c of G.critters) { if (c.dead || !c.g.visible || c.state === 'ride') continue; const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), rr = c.r + p.r; if (d < rr && d > 0 && Math.abs(c.y - p.y) < 1.5) { c.x = p.x + dx / d * rr; c.z = p.z + dz / d * rr; } }
      for (const pe of G.peels) if (!pe.gone && Math.hypot(pe.x - p.x, pe.z - p.z) < .6 && Math.hypot(p.vx, p.vz) > 3) { pe.gone = true; pe.g.visible = false; p.state = 'knock'; p.st = 0; p.vy = 7; p.av1 = 9; SFX.slip(); say(p, 'Whoops!', 1); }
      p.squash = Math.max(0, (p.squash || 0) - dt);
    }
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.y = p.yaw;
    const hs = Math.hypot(p.vx, p.vz);
    animChar(p, p.onGround ? hs / 2.4 : 0, t, dt);
    if (!(p.flipT > 0) && p.state !== 'knock' && !p.pound) { p.pivot.rotation.x = lerp(p.pivot.rotation.x, p.onGround ? hs * .014 : -.1, Math.min(1, dt * 10)); p.pivot.rotation.z = lerp(p.pivot.rotation.z, (p.turnLean || 0) * Math.min(1, hs / 8), Math.min(1, dt * 10)); }
    if (G.sprint && Math.random() < dt * 14) particle(p.x - Math.sin(p.yaw) * .5, p.y + .15, p.z - Math.cos(p.yaw) * .5, rand(-1, 1), rand(.5, 1.5), rand(-1, 1), 0xf4eef6, rand(.15, .3), .45, 1, 2);
    if (p.onGround && hs > 3) { p.stepT = (p.stepT || 0) - dt; if (p.stepT <= 0) { p.stepT = G.sprint ? .2 : .28; tone(G.sprint ? 140 : 120, .04, 'triangle', .035, 80); } }
    p.stretch = Math.max(0, (p.stretch || 0) - dt);
    { // squash & stretch on a spring: stretches with upward speed, squashes on landing, wobbles back
      const air = !p.onGround && p.mode === 'foot' && !p.swimming, tgt = air ? 1 + clamp(p.vy * .011, -.08, .16) : 1;
      p.sqY ??= 1; p.sqV ??= 0; p.sqV += ((tgt - p.sqY) * 320 - p.sqV * 15) * Math.min(dt, .05); p.sqY += p.sqV * Math.min(dt, .05);
      const sy = clamp(p.sqY, .66, 1.32) * p.P.scale.y, sx = 1 / Math.sqrt(sy); if (p.mode === 'foot' && !p.swimming && !(p.dance > 0)) p.P.scale.set(sx, sy, sx);
    }
    p.recoil = Math.max(0, (p.recoil || 0) - dt); p.gun.position.z = .5 - p.recoil * 1.5; p.gun.rotation.x = -p.recoil * 2;
    const gs = p.gun.scale.x; if (gs > 1) p.gun.scale.setScalar(Math.max(1, gs - dt * 2));
    p.arms[1].rotation.x = -1.3; p.arms[1].rotation.z = .15;
    animExtras(p, dt, hs);
  }
  if (inp.actP) { const it = interactionTarget(); if (it) it.act(); }
  handleWeapons(inp, dt);
  if (p.box) p.box.visible = !!p.carry && p.mode === 'foot';
}

function carWash(v) {
  G.washCd = G.t + 6; SFX.yay();
  for (let i = 0; i < 40; i++) particle(v.x + rand(-2, 2), v.y + rand(1, 3), v.z + rand(-2, 2), rand(-2, 2), rand(1, 4), rand(-2, 2), pick([0xffffff, 0xe6f4ff, 0xffd6e6]), rand(.15, .4), 1.6, -1, 1);
  v.bodyMat.color.setHex(v.baseColor);
  if (G.trouble > 0) { G.trouble = 0; copsLeave(); toast('The police gave up'); } else toast('🫧✨');
}

// ======================= trouble & cops =======================
export function addTrouble(a, why) { const h = G.save.honor || 0; a *= h < -40 ? 1.5 : h > 40 ? .6 : 1; G.trouble = clamp(G.trouble + a, 0, 5); G.troubleWhy = why; G.lastTroubleT = G.t; }
G.cops = []; G.traffic = []; G.addTrouble = (a, w) => addTrouble(a, w); G.spawnTraffic = n => spawnTraffic(n);
const COPS = ['Officer Bubbles', 'Officer Sprinkles', 'Sergeant Fluff'];
export const node = (i, j) => ({ x: ROADS[i], z: ROADS[j], i, j });
function nearestNode(x, z) { let i = 0, j = 0, bi = 1e9, bj = 1e9; ROADS.forEach((r, k) => { if (Math.abs(r - x) < bi) { bi = Math.abs(r - x); i = k; } if (Math.abs(r - z) < bj) { bj = Math.abs(r - z); j = k; } }); return node(i, j); }
function neighbors(n) { const o = []; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = n.i + di, j = n.j + dj; if (i >= 0 && i < 6 && j >= 0 && j < 6) o.push(node(i, j)); } return o; }
let copCd = 3, sirenT = 0, farT = 0;
function spawnCop() {
  const p = G.player; let best = null;
  for (let k = 0; k < 16; k++) { const n = node(randi(0, 5), randi(0, 5)); const d = Math.hypot(n.x - p.x, n.z - p.z); if (d > 90 && d < 180 && (!best || Math.abs(d - 120) < Math.abs(best.d - 120))) best = { ...n, d }; }
  if (!best) best = { ...node(1, 2), d: 0 };
  const v = makeVehicle('cop', 0xffffff, 'cop'); placeVehicle(v, best.x, best.z, Math.atan2(p.x - best.x, p.z - best.z));
  v.name = COPS[G.cops.length % 3]; v.ai = { nav: best, stuck: 0, rev: 0, talk: 2, bust: 0 }; G.cops.push(v);
  toast('Police are coming!');
}
G.copsLeave = () => copsLeave();
export function copsLeave() { for (const c of G.cops) c.ai.leave = true; }
const COP_LINES = ['Pull over, ' + CFG.kid + '!', 'Stop right there!', 'We just want to talk about that fruit stand!', 'In the name of the law... please stop!', 'Nee-naw nee-naw!', 'You can\'t outrun the donut patrol!'];
export function updateCops(dt) {
  const p = G.player, ps = p.mode === 'drive' ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : Math.hypot(p.vx, p.vz);
  const want = G.trouble < 1 ? 0 : G.trouble < 2.5 ? 1 : G.trouble < 4 ? 2 : 3;
  const chasing = G.cops.filter(c => !c.ai.leave);
  copCd -= dt; if (chasing.length < want && copCd <= 0 && !G.tennisOn) { spawnCop(); copCd = 5; }
  let nearest = 1e9;
  for (let i = G.cops.length - 1; i >= 0; i--) {
    const v = G.cops[i], a = v.ai, dP = Math.hypot(p.x - v.x, p.z - v.z);
    if (!a.leave) nearest = Math.min(nearest, dP);
    if (v.phys || v.held || v.twist) continue;
    let tx, tz;
    if (a.leave) { tx = v.x + (v.x - p.x) * 2; tz = v.z + (v.z - p.z) * 2; if (dP > 170) { G.scene.remove(v.g); G.vehicles.splice(G.vehicles.indexOf(v), 1); G.cops.splice(i, 1); continue; } }
    else if (dP < 60) { const pv = p.mode === 'drive' ? p.vehicle : p; tx = p.x + (pv.vx || 0) * .4; tz = p.z + (pv.vz || 0) * .4; }
    else {
      if (Math.hypot(a.nav.x - v.x, a.nav.z - v.z) < 11) { let bn = null, bd = 1e9; for (const n of neighbors(a.nav)) { const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < bd) { bd = d; bn = n; } } a.nav = bn; }
      tx = a.nav.x; tz = a.nav.z;
    }
    const d = angDiff(v.yaw, Math.atan2(tx - v.x, tz - v.z));
    let steer = clamp(-d * 2.4, -1, 1), thr = Math.abs(d) > 1.7 ? .4 : 1;
    if (!a.leave && dP < 8) thr = ps < 3 ? .1 : .6;
    if (a.rev > 0) { a.rev -= dt; thr = -1; steer = -steer; }
    else if (Math.abs(v.fwd || 0) < 1.5 && thr > .3 && !v.bubble) { a.stuck += dt; if (a.stuck > 1.1) { a.rev = 1; a.stuck = 0; } } else a.stuck = 0;
    driveVehicle(v, { throttle: thr, steer, drift: Math.abs(d) > .9 && Math.abs(v.fwd || 0) > 14 }, dt);
    a.talk -= dt; if (!a.leave && dP < 40 && a.talk <= 0) { a.talk = rand(5, 8); say(v, pick(COP_LINES), 2); }
    // busted?
    if (!a.leave && !v.bubble && dP < v.r + 3 && ps < 3.5 && !G.tennisOn) { a.bust += dt; if (a.bust > 2) { busted(v); break; } } else a.bust = Math.max(0, a.bust - dt);
  }
  // siren
  sirenT -= dt; if (nearest < 80 && sirenT <= 0) { sirenT = .5; SFX.siren((G.t * 2 | 0) % 2); }
  // cool down when far from cops
  if (G.trouble > 0) {
    if (nearest > 85) { farT += dt; if (farT > 5) { G.trouble = Math.max(0, G.trouble - .35 * dt); if (G.trouble <= 0) { copsLeave(); if (G.cops.length) toast('😎 🚓💨'); } } }
    else farT = 0;
    if (!G.cops.length && G.trouble < 1) G.trouble = Math.max(0, G.trouble - .08 * dt);
  }
}
function busted(v) {
  const why = G.troubleWhy || 'Being too awesome';
  G.trouble = 0; copsLeave(); addCoins(-10); G.addHonor?.(-3);
  G.onBusted?.(v.name, why);
}

// ======================= traffic =======================
const TRAFFIC_COLORS = [0xffb6cf, 0xa9ecd2, 0xffe49a, 0xd0c0ff, 0xffcca8, 0xaad6ff, 0xffffff];
export function spawnTraffic(n) {
  for (let k = 0; k < n; k++) {
    const p = G.player; let a; for (let tries = 0; tries < 10; tries++) { a = node(randi(0, 5), randi(0, 5)); if (!p || Math.hypot(a.x - p.x, a.z - p.z) > 70) break; }
    const b = pick(neighbors(a));
    const type = G.traffic.some(t => t.type === 'van') ? (Math.random() < .2 ? 'truck' : 'car') : 'van';
    const v = makeVehicle(type, type === 'van' ? 0xfff6fb : pick(TRAFFIC_COLORS), 'traffic');
    v.ai = { a, b, s: rand(0, .8), spd: 8, block: 0 }; G.traffic.push(v);
    const [x, z, yaw] = trafficPos(v); placeVehicle(v, x, z, yaw);
  }
}
function trafficPos(v) {
  const { a, b, s } = v.ai, dx = Math.sign(b.x - a.x), dz = Math.sign(b.z - a.z);
  return [lerp(a.x, b.x, s) - dz * LANE, lerp(a.z, b.z, s) + dx * LANE, Math.atan2(dx, dz)];
}
let jingleCd = 0;
export function updateTraffic(dt) {
  const p = G.player;
  for (const v of G.traffic) {
    if (v.mode !== 'traffic' || v.puppet) continue;
    if (v.bubble) { driveVehicle(v, {}, dt); continue; }
    const a = v.ai, dx = Math.sign(a.b.x - a.a.x), dz = Math.sign(a.b.z - a.a.z);
    // anything ahead?
    let blocked = false;
    const chk = (o, r) => { const ox = o.x - v.x, oz = o.z - v.z, al = ox * dx + oz * dz, lat = Math.abs(-ox * dz + oz * dx); return al > 0 && al < 10 + v.r && lat < r; };
    if (chk(p, 2.4)) { blocked = true; a.block += dt; } else a.block = 0;
    if (!blocked) for (const o of G.vehicles) if (o !== v && !o.bubble && o.g.visible && chk(o, 2.2)) { blocked = true; break; }
    if (!blocked) for (const c of G.critters) if (c.kind === 'ped' && c.state !== 'ride' && chk(c, 2)) { blocked = true; break; }
    a.spd = lerp(a.spd, blocked ? 0 : v.type === 'van' ? 8 : 13, Math.min(1, dt * (blocked ? 6 : 1.5)));
    if (a.block > 1.6 && G.t > (v.honkCd || 0)) { v.honkCd = G.t + 3; SFX.horn('honk'); say(v, pick(['Beep beep!', 'Excuse me, ' + CFG.kid + '!', 'Coming through!']), 1.4); }
    a.s += a.spd * dt / PITCH;
    if (a.s >= 1) { const opts = neighbors(a.b).filter(n => n.i !== a.a.i || n.j !== a.a.j); a.a = a.b; a.b = pick(opts.length ? opts : neighbors(a.b)); a.s = 0; }
    const [tx, tz, yaw] = trafficPos(v), k = Math.min(1, dt * 5);
    const nx = lerp(v.x, tx, k), nz = lerp(v.z, tz, k); v.vx = (nx - v.x) / dt; v.vz = (nz - v.z) / dt; v.x = nx; v.z = nz;
    v.yaw += angDiff(v.yaw, yaw) * Math.min(1, dt * 5); v.y = heightAt(v.x, v.z); v.fwd = a.spd; v.onGround = true;
    if (v.type === 'van' && Math.hypot(v.x - p.x, v.z - p.z) < 25 && G.t > jingleCd) { jingleCd = G.t + 5; [659, 784, 880, 784, 659, 523].forEach((f, i) => tone(f, .15, 'triangle', .05, null, i * .16)); }
  }
}
G.onCrash = (a, b, rv) => {
  const pv = a.mode === 'player' ? a : b.mode === 'player' ? b : null, o = pv === a ? b : a; if (!pv) return;
  if (o.puppet) { if (o.mode === 'traffic' && rv > 11) G.netCrash?.(o); return; }
  if (o.mode === 'cop') addTrouble(.5, 'Bumper cars with ' + (o.name || 'the police'));
  if (o.mode === 'traffic' && rv > 11) {
    G.crashTraffic(o);
    addTrouble(.4, 'Bumper cars with traffic');
  }
};
// a traffic car that got bumped: it stops and the angry driver hops out (also used when a friend crashes into it)
G.crashTraffic = (o) => {
  {
    o.mode = 'parked'; G.traffic = G.traffic.filter(t => t !== o);
    const d = spawnPed({ type: 'norm' }); d.x = o.x + Math.cos(o.yaw) * 2.8; d.z = o.z - Math.sin(o.yaw) * 2.8; collideWorld(d, d.r);
    d.state = 'idle'; d.st = 3; setFace(d, 'angry'); say(d, pick(['My car!', 'Hey! Bumper cars is at the fair!', 'Whoa there, ' + CFG.kid + '!']), 2.2);
    setTimeout(() => spawnTraffic(1), 15000);
  }
};
G.onBump = (v, c) => {
  if (v.mode !== 'player') return;
  if (c.bumpCd > G.t) return; c.bumpCd = G.t + 3;
  if (c.kind === 'ped') { addTrouble(.55, 'Bowling over ' + c.name); G.addHonor?.(-2); }
  else if (c.kind !== 'bird') addTrouble(.3, 'Bonking a ' + (c.kind === 'duck' ? 'duck' : c.kind));
};
G.onPropHit = (p, v) => {
  if (v.mode !== 'player') return;
  if (p.kind === 'hydrant' && !p.broken) { p.broken = true; p.spray = 9; SFX.splash(); addTrouble(.3, 'Turning a fire hydrant into a fountain'); }
  if (p.kind === 'mailbox' && !p.hitT) { p.hitT = 1; addTrouble(.15, 'Sending a mailbox to the moon'); }
};
G.onSmash = (p) => { addTrouble(.15, 'Smashing the fruit stand'); };
G.onRoll = (v) => { if (!v.onGround) { addCoins(3); toast('🌀 +3 🪙'); G.popText?.(v.x, v.y + 3, v.z, 'BARREL ROLL!', '#ffd23f', true); SFX.yay(); G.chaos('ROLL'); say(G.player, pick(['Wheeee!', 'Barrel roll!', 'Woo-hoo!']), 1.3); G.cheer(v.x, v.z); } };
// ---- chaos combo + cheering crowds ----
const CH = { n: 0, t: 0 }; G.chaosState = CH;
G.chaos = (label) => { CH.n++; CH.t = 3.5; G.onChaos?.(CH.n, label); };
export function updateChaos(dt) {
  if (CH.t <= 0) return; CH.t -= dt;
  if (CH.t <= 0) {
    if (CH.n >= 3) { const c = Math.floor(CH.n * 1.5); addCoins(c); toast('💥 x' + CH.n + '  +' + c + ' 🪙', 3); SFX.yay(); if (CH.n >= 8) say(G.player, pick(['That was AWESOME!', 'Total chaos!', 'Best day ever!']), 1.8); if (CH.n >= 6) G.cheer(G.player.x, G.player.z); }
    CH.n = 0; G.onChaos?.(0);
  }
}
const CHEERS = ['Woo-hoo!', 'Awesome!', 'Do it again!', 'Go ' + CFG.kid + '!', 'Amazing!', 'Wow!', 'So cool!', 'Yeah!'];
G.cheer = (x, z) => {
  let n = 0;
  for (const c of G.critters) if (c.kind === 'ped' && ['walk', 'roam', 'idle', 'goto'].includes(c.state) && Math.hypot(c.x - x, c.z - z) < 50 && Math.random() < .6) {
    c.state = 'idle'; c.st = 1.6; c.waving = true; setTimeout(() => c.waving = false, 1600); c.yaw = Math.atan2(G.player.x - c.x, G.player.z - c.z);
    if (n++ < 3) setTimeout(() => say(c, pick(CHEERS), 1.5), n * 250);
  }
  G.fame?.(x, z, 1);
};
G.onLand = (air) => { if (air > 1) { const n = air > 1.8 ? 5 : 2; addCoins(n); toast((air > 1.8 ? '🚀' : '✈️') + ' +' + n + ' 🪙'); SFX.yay(); G.chaos('AIR'); if (air > 1.8) { say(G.player, pick(['Yahoo!', 'I can fly!', 'MEGA AIR!']), 1.4); G.cheer(G.player.x, G.player.z); } } };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
// ======================= coins & prop resets =======================
let resetT = 0; const _q2 = new THREE.Quaternion();
export function updateCoins(dt, t) {
  const p = G.player, M = G.coinMesh, rr = p.mode === 'drive' ? 2.8 : 1.6;
  G.coins.forEach((c, i) => {
    if (!c.alive) { c.t -= dt; if (c.t <= 0) c.alive = true; }
    if (c.alive && Math.abs(c.x - p.x) < rr && Math.abs(c.z - p.z) < rr && Math.abs(c.y - (p.y + 1)) < 2.4) {
      c.alive = false; c.t = 45; G.netCoin?.(i); addCoins(1); SFX.coin(); burst(c.x, c.y, c.z, 6, [PAL.gold, 0xffffff], 3, .14, .5, 6);
    }
    const s = c.alive ? 1 : 0;
    _q.setFromAxisAngle(_p.set(1, 0, 0), Math.PI / 2); const q2 = _q2.setFromAxisAngle(_s.set(0, 1, 0), t * 3 + i);
    _m.compose(_p.set(c.x, c.y + Math.sin(t * 3 + i) * .15, c.z), q2.multiply(_q), _s.set(s, s, s)); M.setMatrixAt(i, _m); G.coinInk.setMatrixAt(i, _m);
  });
  M.instanceMatrix.needsUpdate = true; G.coinInk.instanceMatrix.needsUpdate = true;
  resetT -= dt;
  if (resetT <= 0) {
    resetT = 3;
    for (const pr of G.props) {
      if (pr.kind === 'peel') { if (pr.gone) continue; pr.age = (pr.age || 0) + 3; if (pr.age > 40) { pr.gone = true; pr.g.visible = false; } continue; }
      if (pr.attachedTo) continue;
      const moved = pr.gone || Math.hypot(pr.x - pr.hx, pr.z - pr.hz) > 1 || pr.broken;
      if (!moved) continue; pr.away = (pr.away || 0) + 3;
      if (pr.away > 40 && Math.hypot(pr.hx - p.x, pr.hz - p.z) > 70) { Object.assign(pr, { x: pr.hx, y: pr.hy, z: pr.hz, vx: 0, vy: 0, vz: 0, gone: false, sleep: true, away: 0, broken: false, spray: 0, hitT: 0 }); pr.g.visible = true; pr.g.rotation.set(0, 0, 0); pr.g.position.set(pr.x, pr.y, pr.z); }
    }
    for (let i = G.peels.length - 1; i >= 0; i--) if (G.peels[i].gone) { const pe = G.peels[i]; G.scene.remove(pe.g); G.props.splice(G.props.indexOf(pe), 1); G.peels.splice(i, 1); }
  }
}

// ======================= random events =======================
let evCd = 75, lastEv = ''; // calmer: the first job offer comes after a minute of free play
G.event = null;
export function updateEvents(dt) {
  if (G.gpsTo && !G.event) { const g = G.gpsTo, p = G.player; if (G.t > g.until || Math.hypot(g.x - p.x, g.z - p.z) < 8) { G.gpsTo = null; if (G.objective?.icon === g.icon) G.objective = null; } else G.objective = { icon: g.icon, text: g.icon, x: g.x, z: g.z, pic: [g.icon] }; }
  if (G.event) { G.event.update(dt); return; }
  if (G.tennisOn) return;
  // jobs are offered on the phone; nothing starts until the player says yes
  G.jobs = G.jobs.filter(j => j.until > G.t);
  evCd -= dt; if (evCd > 0) return;
  if (G.jobs.length >= 1) { evCd = 30; return; } // one offer waiting at a time
  const t = pick(['dog', 'taxi', 'pizza', 'fire', 'race'].filter(t => t !== lastEv && !G.jobs.some(j => j.type === t)));
  lastEv = t; offerJob(t); evCd = rand(150, 240);
}
const OFFERS = {
  dog: { icon: '🐶', from: 'Pet Rescue', title: 'Lost dog!', text: 'A dog ran away from its owner. Can you catch it and bring it home?' },
  taxi: { icon: '🚕', from: 'Taxi Company', title: 'Taxi ride', text: 'Someone is in a big hurry! Can you drive them across town?' },
  pizza: { icon: '🍕', from: 'Pizza Shop', title: 'Pizza delivery', text: 'Hot pizzas need delivering. Want the job?' },
  fire: { icon: '🔥', from: 'Fire Chief Flo', title: 'Little fire!', text: 'A bin is smoking on the other side of town. Can you blast it out?' },
  race: { icon: '🏁', from: 'Race Club', title: 'Ring race', text: 'Race a friend through the rings! Are you in?' },
};
G.jobs = []; let jobN = 0;
export function offerJob(type) {
  const o = OFFERS[type]; if (!o) return;
  const job = { id: ++jobN, type, ...o, until: G.t + 150 }; G.jobs.push(job);
  G.notify?.({ icon: o.icon, from: o.from, title: o.title, text: o.text, job, actions: [{ label: 'Accept', go: true, fn: () => acceptJob(job) }, { label: 'Not now', fn: () => { } }] });
  return job;
}
export function acceptJob(job) {
  if (G.event) { toast('Finish your job first'); G.speak?.('narrator', 'Finish your job first, or skip it in the phone.', 2); return false; }
  G.jobs = G.jobs.filter(j => j !== job);
  const ev = (EVENTS[job.type] || G.extraEvents?.[job.type])(); if (!ev) { toast('No job here right now'); G.speak?.('narrator', 'Oh no, someone else already took that job!', 2); return false; }
  G.event = ev; SFX.whistle?.(); return true;
}
G.offerJob = offerJob; G.acceptJob = acceptJob;
G.endEvent = (m, c) => endEvent(m, c);
export function endEvent(msg, coins) {
  G.event = null; G.objective = null; evCd = Math.max(evCd, rand(70, 110));
  G.onJobDone?.(coins);
  if (coins) { G.cheerKid?.(1.6); G.save.missions = (G.save.missions || 0) + 1; G.onScore?.(); G.addHonor?.(12); addCoins(coins); toast('🏆 +' + coins + ' 🪙', 3.2); SFX.yay(); G.cheer(G.player.x, G.player.z); say(G.player, pick(['Mission complete!', 'Easy peasy!', 'Done and done!']), 1.6); }
}
export function skipEvent() { if (G.event?.cleanup) G.event.cleanup(); endEvent('', 0); toast('⏭️'); }
const msg = (from, text, icon) => G.onMessage?.(from, text, icon);

const EVENTS = {
  dog() {
    const p = G.player;
    const dogs = G.critters.filter(c => c.kind === 'dog' && c.owner && !c.owner.dogLoose && Math.hypot(c.x - p.x, c.z - p.z) > 35 && Math.hypot(c.x - p.x, c.z - p.z) < 170);
    if (!dogs.length) return null;
    const dog = pick(dogs), owner = dog.owner; owner.dogLoose = true; dog.owner = null; dog.runaway = true; dog.state = 'run'; dog.st = 0;
    owner.state = 'idle'; owner.st = 999; owner.waving = true; say(owner, 'Help! ' + dog.name + '!', 3);
    msg(owner.name, 'Help!! My dog ' + dog.name + ' ran away! Can you catch ' + dog.name + ' for me?', '🐶');
    let stage = 0;
    const ev = {
      update(dt) {
        if (stage === 0) {
          G.objective = { icon: '🐶', text: 'Catch ' + dog.name, x: dog.x, z: dog.z };
          const d = Math.hypot(dog.x - p.x, dog.z - p.z), sp = p.mode === 'drive' ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : 0;
          if (dog.state === 'run' && d < (p.mode === 'drive' ? 4 : 2.6) && sp < 12) { stage = 1; dog.runaway = false; dog.state = 'follow'; dog.follow = null; say(dog, 'Woof! (You got me!)', 1.6); SFX.woof(); toast('🐶✅ → 🏠'); }
        } else {
          G.objective = { icon: '🏠', text: dog.name + ' → ' + owner.name.split(' ').pop(), x: owner.x, z: owner.z };
          if (Math.hypot(owner.x - p.x, owner.z - p.z) < 6 && p.mode === 'foot' || Math.hypot(owner.x - p.x, owner.z - p.z) < 7 && p.mode === 'drive' && Math.hypot(p.vehicle.vx, p.vehicle.vz) < 6) {
            dog.state = 'leash'; dog.owner = owner; owner.dogLoose = false; dog.riding = false; dog.g.visible = true; dog.x = owner.x + 1; dog.z = owner.z + 1;
            owner.waving = false; owner.st = 2.5; say(owner, 'Thank you, ' + CFG.kid + '! You\'re a hero!', 2.6);
            burst(owner.x, 2.4, owner.z, 14, [0xff8fb8, 0xff6b8a, 0xffffff], 3, .2, 1, -1);
            endEvent(dog.name + ' is home', 25);
          }
        }
      },
      cleanup() { dog.state = 'leash'; dog.owner = owner; owner.dogLoose = false; owner.waving = false; owner.st = 1; dog.runaway = false; dog.g.visible = true; dog.x = owner.x + 1; dog.z = owner.z; }
    };
    return ev;
  },
  taxi() {
    const p = G.player;
    const peds = G.critters.filter(c => c.kind === 'ped' && c.state === 'walk' && !c.friend && !c.dog && Math.hypot(c.x - p.x, c.z - p.z) > 30 && Math.hypot(c.x - p.x, c.z - p.z) < 120);
    if (!peds.length) return null;
    const c = pick(peds); c.taxi = true; c.state = 'wave'; say(c, 'Taxi! TAXI!', 3);
    const ch = G.spots.chapel;
    msg(c.name, 'I\'m late for my own wedding!! Can you drive me to the Wedding Chapel? Please hurry!', '🚕');
    let stage = 0, timer = 110;
    return {
      update(dt) {
        if (stage === 0) {
          G.objective = { icon: '🚕', text: 'Pick up', x: c.x, z: c.z };
          if (c.state !== 'wave' && c.state !== 'tumble' && c.state !== 'getup' && c.state !== 'dizzy' && c.state !== 'bubble' && c.state !== 'grump') c.state = 'wave';
          if (p.mode === 'drive' && Math.hypot(c.x - p.x, c.z - p.z) < 6.5 && Math.hypot(p.vehicle.vx, p.vehicle.vz) < 6 && c.state === 'wave') { stage = 1; c.state = 'ride'; c.g.visible = false; c.waving = false; toast('🚕✅'); SFX.ding(); }
        } else {
          timer = Math.max(0, timer - dt);
          G.objective = { icon: '💒', text: Math.ceil(timer) + 's', x: ch.x, z: ch.z };
          if (Math.hypot(ch.x - p.x, ch.z - p.z) < 11) {
            c.g.visible = true; c.x = ch.x + 2; c.z = ch.z - 1; c.y = 0; c.taxi = false; c.state = 'idle'; c.st = 3;
            say(c, timer > 0 ? 'Just in time! Thank you, ' + CFG.kid + '!' : 'A little late, but they waited! Thanks!', 3);
            for (let i = 0; i < 50; i++) particle(ch.x + rand(-3, 3), rand(3, 6), ch.z + rand(-3, 3), rand(-3, 3), rand(2, 6), rand(-3, 3), pick([0xff8fb8, 0xffe066, 0x8fd6ff, 0xb79cff, 0xffffff]), .18, 2.2, 4, .5);
            if (G.heart) G.heart.userData.pulse = 2;
            endEvent('Wedding saved!', 20 + Math.round(timer / 3));
          }
        }
      },
      cleanup() { c.taxi = false; c.g.visible = true; if (c.state === 'ride') { c.x = p.x + 2; c.z = p.z; } resumeCritter(c); }
    };
  },
  pizza() {
    const p = G.player, shop = G.spots.pizza;
    msg(CFG.kid + "'s Pizza", 'Order up! Three hot pizzas need delivering. Come grab them from the shop!', '🍕');
    let stage = 0, n = 0, timer = 0, door = null;
    const pickDoor = () => { const far = G.doors.filter(d => !d.noTaxi && Math.hypot(d.x - p.x, d.z - p.z) > 70 && Math.hypot(d.x - p.x, d.z - p.z) < 220); return pick(far.length ? far : G.doors.filter(d => !d.noTaxi)); };
    return {
      update(dt) {
        if (stage === 0) {
          G.objective = { icon: '🍕', text: 'Pick up', x: shop.x, z: shop.z };
          if (Math.hypot(shop.x - p.x, shop.z - p.z) < 8) { stage = 1; p.carry = 'pizza'; door = pickDoor(); timer = 70; SFX.ding(); toast('🍕🍕🍕'); }
        } else {
          timer = Math.max(0, timer - dt);
          G.objective = { icon: '🏠', text: (n + 1) + '/3' + (timer > 0 ? '  ' + Math.ceil(timer) + 's' : ''), x: door.x, z: door.z };
          if (Math.hypot(door.x - p.x, door.z - p.z) < 6) {
            const c = spawnPed({ type: Math.random() < .3 ? 'kid' : 'norm' }); c.x = door.x; c.z = door.z; c.state = 'idle'; c.st = 2.5; c.yaw = Math.atan2(p.x - c.x, p.z - c.z);
            say(c, pick(['Yum! Thanks!', 'Pizza party!', 'Smells amazing!', 'Extra cheese, yes!']), 2.4);
            const bonus = timer > 0 ? 5 : 0; addCoins(12 + bonus); toast('🍕✅ +' + (12 + bonus) + ' 🪙'); SFX.coin();
            burst(door.x, 2, door.z, 10, [0xffd34d, 0xff8a7a], 3, .18, .8);
            n++; if (n >= 3) { p.carry = null; endEvent('All pizzas delivered!', 10); }
            else { door = pickDoor(); timer = 70; }
          }
        }
      },
      cleanup() { p.carry = null; }
    };
  },
  fire() {
    const p = G.player;
    const bins = G.props.filter(b => b.kind === 'bin' && !b.gone && Math.hypot(b.x - p.x, b.z - p.z) > 40 && Math.hypot(b.x - p.x, b.z - p.z) < 150);
    if (!bins.length) return null;
    const b = pick(bins); G.fire = { x: b.x, z: b.z, hp: 26, t: 0 };
    msg('Fire Chief Flo', 'A rubbish bin is on fire! Blast it out with your AIR CANNON!', '🔥');
    return {
      update(dt) {
        const f = G.fire; f.t += dt; f.x = b.x; f.z = b.z;
        G.objective = { icon: '🔥', text: '💨', x: f.x, z: f.z };
        const k = Math.max(.25, f.hp / 26);
        for (let i = 0; i < 2; i++) particle(f.x + rand(-.3, .3), b.y + 1, f.z + rand(-.3, .3), rand(-.4, .4), rand(2, 4) * k, rand(-.4, .4), pick([0xff9f43, 0xffd34d, 0xff6b6b]), rand(.2, .45) * k, .6, -2, 0);
        if (Math.random() < .3) particle(f.x, b.y + 2, f.z, rand(-.3, .3), 2, rand(-.3, .3), 0xcfc8dc, .5, 1.4, -1, .5);
        if (Math.hypot(f.x - p.x, f.z - p.z) < 30 && WEAPONS[p.weapon].id !== 'air' && !f.hinted) { f.hinted = true; toast('🔥 → 💨'); }
        if (f.hp <= 0) { burst(f.x, b.y + 1, f.z, 20, 0xffffff, 3, .35, 1.2, -2); G.fire = null; for (const c of G.critters) if (c.kind === 'ped' && Math.hypot(c.x - p.x, c.z - p.z) < 20 && Math.random() < .6) say(c, pick(['Hooray!', 'Hero!', 'Go ' + CFG.kid + '!']), 1.8); endEvent('Fire out!', 20); }
        else if (f.t > 120) { G.fire = null; endEvent('', 0); toast('🔥💨'); }
      },
      cleanup() { G.fire = null; }
    };
  },
  race() {
    const p = G.player, friend = pick(CFG.friends);
    let n = nearestNode(p.x, p.z), prev = null; const path = [];
    for (let k = 0; k < 6; k++) { const opts = neighbors(n).filter(o => !prev || o.i !== prev.i || o.j !== prev.j); prev = n; n = pick(opts); path.push(n); }
    const rings = path.map((q, k) => { const r = ink(mesh(tor(5.5, .55), mat(k === 5 ? 0xff4f8b : 0xffc93c, { emissive: k === 5 ? 0x552030 : 0x554400 }), q.x, 6, q.z, G.scene), .12); const nx = path[k + 1] || q; const prv = k ? path[k - 1] : { x: p.x, z: p.z }; r.rotation.y = Math.atan2(q.x - prv.x, q.z - prv.z); r.visible = k === 0; return r; });
    msg(friend, 'Race you through the rings! 3... 2... 1... GO!!', '🏁');
    let k = 0, t = 0;
    const ev = {
      update(dt) {
        t += dt; rings.forEach((r, i) => { r.visible = i >= k && i <= k + 1; r.scale.setScalar(i === k ? 1 + Math.sin(G.t * 6) * .05 : .8); });
        const q = path[k]; G.objective = { icon: '🏁', text: (k + 1) + '/6  ' + t.toFixed(0) + 's', x: q.x, z: q.z };
        if (Math.hypot(q.x - p.x, q.z - p.z) < 8) {
          burst(q.x, 6, q.z, 16, [0xffe066, 0xff8fb8, 0xffffff], 4, .2, .8, 4); SFX.ding(); G.scene.remove(rings[k]); k++;
          if (k >= 6) { const prize = Math.max(10, Math.round(80 - t)); msg(friend, t < 65 ? 'NO WAY! You beat me! ' + t.toFixed(1) + ' seconds!' : 'Whew, ' + t.toFixed(1) + ' seconds! Rematch later?'); endEvent('Race done in ' + t.toFixed(1) + 's!', prize); }
        }
      },
      cleanup() { rings.forEach(r => G.scene.remove(r)); }
    };
    return ev;
  }
};
G.debugEvent = (t) => { if (G.event?.cleanup) G.event.cleanup(); G.event = null; const ev = (EVENTS[t] || G.extraEvents?.[t])(); if (ev) G.event = ev; return !!ev; };
