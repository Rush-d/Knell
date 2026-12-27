// Emergent town life: the Hero/Rascal honor meter, fans who film you, party cars and street parties,
// a dance move everyone joins in on, and prankster kids you can stop.
import { G, THREE, CFG, rand, pick, clamp, lerp, mat, ink, rbox, sph, cyl, mesh, SFX, tone, say, burst, particle, toast, addCoins, persist, heightAt, collideWorld } from './core.js';
import { spawnPed, setFace, setHat, knock } from './actors.js';
import { shock, flash } from './fx.js';
import { setPartyVolume } from './music.js';
import { addPinata } from './targets.js';

// ---------------- honor ----------------
export const honor = () => G.save.honor || 0;
export function addHonor(d, x, z) {
  G.save.honor = clamp((G.save.honor || 0) + d, -100, 100); persist();
  G.onHonor?.(d);
}
const nearP = (o, r) => Math.hypot(o.x - G.player.x, o.z - G.player.z) < r;

// ---------------- phones & filming ----------------
function phoneOf(c) {
  if (!c.phone) { const p = mesh(rbox(.26, .46, .07, .04), mat(0x2b2140), .42, 1.55, .42, c.P); mesh(rbox(.2, .36, .02, .02), mat(0x8fd6ff, { emissive: 0x3a7ab8 }), 0, 0, .04, p); c.phone = p; }
  c.phone.visible = true; return c.phone;
}
export function startFilm(c, dur = rand(3, 5)) {
  if (c.kind !== 'ped' || !['walk', 'roam', 'idle', 'goto', 'party', 'dance'].includes(c.state)) return false;
  c.filmPrev = c.state === 'party' ? 'party' : null; c.state = 'film'; c.st = dur; c.flashT = rand(.2, .8); phoneOf(c);
  G.emote?.(c, '📱', 1.5); return true;
}
// called by actors.updateCritters for state 'film'
export function filmStep(c, dt) {
  const p = G.player; c.st -= dt; c.yaw += Math.atan2(Math.sin(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw), Math.cos(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw)) * Math.min(1, dt * 6);
  c.arms[1].rotation.x = -2.3; c.arms[1].rotation.z = .1; c.arms[0].rotation.x = -2; c.arms[0].rotation.z = -.3;
  c.flashT -= dt; if (c.flashT <= 0) { c.flashT = rand(.7, 1.4); const s = Math.sin(c.yaw), k = Math.cos(c.yaw); if (Math.hypot(c.x - G.player.x, c.z - G.player.z) < 35) flash(c.x + s * .5 + k * .4, c.y + 1.7, c.z + k * .5 - s * .4, 0x8a8a8a, .45, .1); tone(2200, .03, 'square', .02); }
  if (c.st <= 0) { if (c.phone) c.phone.visible = false; if (c.filmPrev === 'party' && c.party && !c.party.done) c.state = 'party'; else G.resumeCritter(c); }
}
let viralCd = 0, followers = 0;
// something cool happened at x,z: people nearby pull out their phones
export function fame(x, z, strength = 1) {
  const h = honor(), chance = clamp(.25 + h / 200, .08, .6) * strength;
  for (const c of G.critters) if (c.kind === 'ped' && Math.hypot(c.x - x, c.z - z) < 38 && c.state !== 'film' && Math.random() < chance) startFilm(c);
}
function checkViral() {
  if (G.t < viralCd) return;
  const n = G.critters.filter(c => c.state === 'film' && nearP(c, 45)).length;
  if (n < 4) return;
  viralCd = G.t + 25; followers += n * 37;
  const coins = n * 3; addCoins(coins); toast('📱🔥 ' + followers + ' 👥  +' + coins + ' 🪙', 3.2); SFX.yay();
  if (honor() < -30) { G.addTrouble?.(.8, 'Going viral for being a rascal'); say(G.player, 'Uh oh, the cops saw that video!', 1.6); }
  else { addHonor(2); say(G.player, pick(['I\'m going viral!', 'Hi internet!', 'Like and subscribe!']), 1.6); }
}

// ---------------- dancing ----------------
export function startDance(p) {
  p.dance = 3.2; SFX.yay(); say(p, pick(['Dance party!', 'Watch my moves!', 'Groovy!']), 1.4);
  let n = 0;
  for (const c of G.critters) if (c.kind === 'ped' && nearP(c, 14) && ['walk', 'roam', 'idle', 'goto'].includes(c.state)) { c.state = 'dance'; c.st = rand(3, 4.5); n++; if (Math.random() < .5) G.emote?.(c, '🎵', 2); }
  if (G.t > (p.danceHonorCd || 0)) { p.danceHonorCd = G.t + 12; addHonor(1); }
  if (n >= 3) fame(p.x, p.z, 1.2);
  const party = G.parties.find(q => !q.done && Math.hypot(q.x - p.x, q.z - p.z) < 14);
  if (party && !party.joined) { party.joined = true; addHonor(3); addCoins(5); toast('💃 +5 🪙'); for (const c of party.peds) if (Math.random() < .5) setTimeout(() => say(c, pick(['Yeah ' + CFG.kid + '!', 'Nice moves!', 'Woo-hoo!']), 1.4), rand(100, 900)); fame(p.x, p.z, 1.6); }
}

// ---------------- street parties ----------------
G.parties = [];
const DISCO = [0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff];
export function startParty(x, z, car = null) {
  if (G.parties.some(q => !q.done)) return null;
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); G.scene.add(g);
  const box = ink(mesh(rbox(1.6, 1, .8, .2), mat(0x3b3150), 0, .5, 0, g), .05);
  for (const s of [-1, 1]) { mesh(cyl(.28, .28, .1, 16), mat(0xffd23f), s * .45, .5, .41, g).rotation.x = Math.PI / 2; }
  const floor = mesh(new THREE.CircleGeometry(6, 32), new THREE.MeshBasicMaterial({ color: 0xff4f8b, transparent: true, opacity: .35, depthWrite: false }), 0, .08, 0, g); floor.rotation.x = -Math.PI / 2;
  const ball = ink(mesh(sph(.6, 12), mat(0xe6e1ff, { emissive: 0x555577 }), 0, 4.5, 0, g), .04);
  const q = { x, z, g, box, floor, ball, t: rand(55, 75), peds: [], car, done: false };
  for (let i = 0; i < 6; i++) { const c = spawnPed({ type: pick(['norm', 'kid', 'jogger']) }); const a = rand(0, 6.3); c.x = x + Math.cos(a) * 3.5; c.z = z + Math.sin(a) * 3.5; c.y = heightAt(c.x, c.z); collideWorld(c, c.r); q.peds.push(c); }
  if (car) { for (let i = 0; i < 3; i++) { const c = spawnPed({ type: pick(['norm', 'kid', 'norm']) }); c.x = car.x + rand(-2, 2); c.z = car.z + rand(-2, 2); collideWorld(c, c.r); q.peds.push(c); } }
  for (const c of G.critters) if (q.peds.length < 10 && c.kind === 'ped' && ['walk', 'roam', 'goto'].includes(c.state) && Math.hypot(c.x - x, c.z - z) < 32 && !c.friend) q.peds.push(c);
  q.peds.forEach((c, i) => { c.state = 'party'; c.party = q; const a = i / q.peds.length * Math.PI * 2; c.slotX = x + Math.cos(a) * rand(2.5, 4.5); c.slotZ = z + Math.sin(a) * rand(2.5, 4.5); });
  addPinata(q);
  G.parties.push(q);
  if (nearP(q, 60)) G.notify?.({ optional: true, icon: '🎉', from: pick(CFG.friends), title: 'Street party!', text: 'There\'s a street party! Come dance!', actions: [{ label: 'Show me', go: true, fn: () => { G.gpsTo = { x: q.x, z: q.z, icon: '🎉', until: G.t + 60 }; } }, { label: 'Not now', fn: () => { } }] });
  return q;
}
export function partyStep(c, dt) { // ped state 'party'
  const q = c.party; if (!q || q.done) { c.party = null; G.resumeCritter(c); return 0; }
  const d = Math.hypot(c.slotX - c.x, c.slotZ - c.z);
  if (d > .4) { const sp = 5; c.yaw = Math.atan2(c.slotX - c.x, c.slotZ - c.z); c.x += (c.slotX - c.x) / d * Math.min(d, sp * dt); c.z += (c.slotZ - c.z) / d * Math.min(d, sp * dt); collideWorld(c, c.r); return sp; }
  c.yaw += dt * (1.5 + (c.hx || 0) % 2); c.waving = Math.sin(G.t * 2 + c.x) > 0; c.P.position.y = -.55 + Math.abs(Math.sin(G.t * 8 + c.z)) * .2;
  if (Math.random() < dt * .08) G.emote?.(c, pick(['🎵', '🎶', '💃', '🕺', '🥳']), 1.6);
  return 0;
}
function endParty(q) {
  q.done = true; G.scene.remove(q.g);
  for (const c of q.peds) if (c.state === 'party') { c.party = null; c.waving = false; c.P.position.y = -.55; G.resumeCritter(c); }
}

// ---------------- party cars ----------------
export function makePartyCar(v) {
  v.party = true; v.nextParty = G.t + rand(25, 50);
  const spk = ink(mesh(rbox(1.4, .5, .9, .15), mat(0x3b3150), 0, 2.05, -.6, v.tilt), .05);
  v.disco = ink(mesh(sph(.35, 10), mat(0xe6e1ff, { emissive: 0x555577 }), 0, 2.55, -.6, v.tilt), .04);
  v.bodyMat.color.setHex(pick([0xff4f8b, 0x9b6bff, 0x2ed1a8])); v.baseColor = v.bodyMat.color.getHex();
}
function partyCarStep(v, dt) {
  const beat = Math.abs(Math.sin(G.t * Math.PI * 1.87));
  v.tilt.position.y = beat * .14; if (v.disco) v.disco.material.emissive.setHex(DISCO[(G.t * 4 | 0) % DISCO.length]);
  if (Math.random() < dt * .6 && nearP(v, 50)) particle(v.x, v.y + 3, v.z, rand(-1, 1), 2, rand(-1, 1), pick(DISCO), .22, 1.2, -1);
  if (Math.random() < dt * .25 && nearP(v, 40)) G.emote?.(v, pick(['🎵', '🎶', '🔊']), 1.4);
  // pedestrians dance as it drives by
  if (Math.hypot(v.vx, v.vz) > 3) for (const c of G.critters) if (c.kind === 'ped' && c.state === 'walk' && Math.abs(c.x - v.x) < 9 && Math.abs(c.z - v.z) < 9 && Math.random() < dt * 2) { c.state = 'dance'; c.st = 2; if (Math.random() < .3) G.emote?.(c, '🎵', 1.5); }
  // sometimes pull over and throw a street party
  if (v.mode === 'traffic' && G.t > v.nextParty && !G.parties.some(q => !q.done)) {
    const d = Math.hypot(v.x - G.player.x, v.z - G.player.z);
    if (d > 25 && d < 90) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx; // car's right side = sidewalk
      v.mode = 'parked'; G.traffic = G.traffic.filter(t => t !== v); v.vx = v.vz = 0;
      startParty(v.x + rx * 6.5, v.z + rz * 6.5, v); v.nextParty = G.t + 120; setTimeout(() => G.spawnTraffic?.(1), 20000);
    }
  }
}

// ---------------- prankster kids ----------------
let prank = null, prankCd = 240;
function spawnPrankster() {
  const p = G.player; let best = null;
  for (const c of G.critters) if (c.kind === 'ped' && c.state === 'walk' && !c.friend) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d > 35 && d < 80) { best = c; break; } }
  if (!best) return;
  const k = spawnPed({ type: 'kid', shirt: 0x7bdc5c, hairStyle: 'cap' }); k.x = best.x; k.z = best.z; k.name = 'Sneaky Sid';
  k.prank = true; k.roam = { x0: k.x - 25, x1: k.x + 25, z0: k.z - 25, z1: k.z + 25 }; k.state = 'roam'; k.speed = 3; k.squirtT = 2;
  const gun = new THREE.Group(); gun.position.set(.42, 1.02, .5); k.P.add(gun); ink(mesh(rbox(.3, .34, .8, .12), mat(0x7bdc5c), 0, 0, 0, gun), .04); mesh(cyl(.1, .14, .35, 10), mat(0xffffff), 0, 0, .55, gun).rotation.x = Math.PI / 2;
  prank = { k, t: 75, warned: false };
  G.notify?.({ optional: true, icon: '😈', from: pick(['Granny Rose', 'Mr. Pickles', 'Dottie']), title: 'Prank alert!', text: 'Sneaky Sid is squirting everyone with a water gun! Can you stop him?', actions: [{ label: 'I’m on it!', go: true, fn: () => { if (prank) prank.accepted = true; } }, { label: 'Not now', fn: () => { } }] });
}
function prankStep(dt) {
  const k = prank.k; prank.t -= dt;
  if (k.dead || prank.t <= 0) { endPrank(false); return; }
  if (prank.accepted && !G.event) G.objective = { icon: '😈', text: 'Stop Sid', x: k.x, z: k.z };
  if (k.state === 'roam' || k.state === 'idle') {
    k.squirtT -= dt;
    if (k.squirtT <= 0) {
      k.squirtT = rand(2, 3.5);
      const v = G.critters.find(c => c !== k && c.kind === 'ped' && (c.state === 'walk' || c.state === 'roam') && Math.hypot(c.x - k.x, c.z - k.z) < 9);
      if (v) { k.yaw = Math.atan2(v.x - k.x, v.z - k.z); for (let i = 0; i < 14; i++) { const f = i / 14; particle(lerp(k.x, v.x, f), k.y + 1.3 + Math.sin(f * Math.PI) * .8, lerp(k.z, v.z, f), rand(-.5, .5), 0, rand(-.5, .5), 0x8fd6ff, .14, .4, 4); } v.soak = 3; say(v, pick(['Hey! Stop that!', 'Sid! Not again!']), 1.4); G.emote?.(k, '😈', 1.5); SFX.squirt(); }
    }
  }
  // stopped: knocked, frozen, bubbled, held or soaked by the player
  if (['tumble', 'frozen', 'bubble', 'held'].includes(k.state) || k.soakP > .8) endPrank(true);
}
function endPrank(caught) {
  const k = prank.k; prank = null; prankCd = rand(240, 360); if (G.objective?.icon === '😈') G.objective = null;
  if (caught) { k.prank = false; addHonor(10); addCoins(10); toast('😇 +10 🪙', 3); setTimeout(() => { say(k, 'Okay okay, sorry everyone!', 2); G.emote?.(k, '😅', 2); }, 1200); G.cheer?.(k.x, k.z); fame(k.x, k.z, 1); }
  else { k.dead = true; G.scene.remove(k.g); }
}

// ---------------- reactions to the player, by honor ----------------
let reactT = 0;
function reactions(dt) {
  reactT -= dt; if (reactT > 0) return; reactT = .35;
  const p = G.player, h = honor(); if (p.mode !== 'foot') return;
  for (const c of G.critters) {
    if (c.kind !== 'ped' || !['walk', 'roam'].includes(c.state) || c.prank) continue;
    const d = Math.hypot(c.x - p.x, c.z - p.z); if (d > 8 || (c.reactCd || 0) > G.t) continue;
    c.reactCd = G.t + rand(10, 20);
    if (h < -40) { c.state = 'flee'; c.fx = p.x; c.fz = p.z; c.st = 1.6; G.emote?.(c, pick(['😱', '😨']), 1.4); if (Math.random() < .3) say(c, pick(['It\'s that rascal!', 'Run!', 'Not again!']), 1.2); }
    else if (h > 40 && Math.random() < .7) {
      c.state = 'idle'; c.st = 2; c.yaw = Math.atan2(p.x - c.x, p.z - c.z); c.waving = true; setTimeout(() => c.waving = false, 1800);
      const r = Math.random();
      if (r < .3) startFilm(c, 3); else if (r < .45) { G.emote?.(c, '🪙', 1.6); addCoins(1); say(c, 'Here, a coin for our hero!', 1.6); } else { G.emote?.(c, pick(['❤️', '🤩', '👋']), 1.6); if (Math.random() < .4) say(c, pick(['It\'s ' + CFG.kid + '!', 'My hero!', 'Can I have your autograph?']), 1.4); }
    } else if (h < -15 && Math.random() < .4) { G.emote?.(c, pick(['😠', '👎']), 1.4); }
  }
}

// ---------------- main update ----------------
let partyCd = 120, chatT = 2;
function startChats(dt) {
  chatT -= dt; if (chatT > 0) return; chatT = 1.2;
  const P = G.player, cand = G.critters.filter(c => c.kind === 'ped' && c.state === 'walk' && !c.friend && Math.hypot(c.x - P.x, c.z - P.z) < 70);
  if (!cand.length) return; const a = pick(cand);
  const b = cand.find(c => c !== a && Math.hypot(c.x - a.x, c.z - a.z) < 5); if (!b) return;
  const st = rand(5, 9); for (const [x, y] of [[a, b], [b, a]]) { x.state = 'chat'; x.st = st; x.chatWith = y; x.talkT = rand(0, 1); }
}
export function updateLife(dt) {
  reactions(dt); checkViral(); startChats(dt);
  for (const v of G.vehicles) if (v.party) partyCarStep(v, dt);
  // parties
  let src = 1e9;
  for (const q of G.parties) {
    if (q.done) continue; q.t -= dt;
    const k = (G.t * 4 | 0) % DISCO.length; q.floor.material.color.setHex(DISCO[k]); q.ball.rotation.y += dt * 2; q.ball.material.emissive?.setHex(DISCO[(k + 2) % 5]);
    q.box.scale.setScalar(1 + Math.abs(Math.sin(G.t * Math.PI * 1.87)) * .08);
    if (Math.random() < dt * 3) particle(q.x + rand(-5, 5), 4.5, q.z + rand(-5, 5), 0, -.5, 0, DISCO[k], .14, 1.4, 0);
    src = Math.min(src, Math.hypot(q.x - G.player.x, q.z - G.player.z));
    if (q.t <= 0) endParty(q);
  }
  G.parties = G.parties.filter(q => !q.done);
  for (const v of G.vehicles) if (v.party && v.mode !== 'parked') src = Math.min(src, Math.hypot(v.x - G.player.x, v.z - G.player.z) * 1.6);
  if (G.player.vehicle?.party) src = 0;
  setPartyVolume(clamp(1 - src / 50, 0, 1));
  // random parties at fun places
  partyCd -= dt;
  if (partyCd <= 0 && !G.parties.length) { partyCd = rand(180, 280); const s = pick([G.spots.park, G.spots.beach, G.spots.stunt]); if (s && Math.hypot(s.x - G.player.x, s.z - G.player.z) < 140) startParty(s.x + rand(-6, 6), s.z + rand(-4, 4)); }
  // pranksters
  if (prank) prankStep(dt); else if (!G.event && !(G.jobs || []).length && (prankCd -= dt) <= 0) { prankCd = 60; spawnPrankster(); }
  // dancing player
  const p = G.player;
  if (p.dance > 0) { p.dance -= dt; p.yaw += dt * 5; p.waving = true; p.P.position.y = -.55 + Math.abs(Math.sin(G.t * 8)) * .25; if (Math.random() < dt * 4) particle(p.x, p.y + 2.6, p.z, rand(-1, 1), 2, rand(-1, 1), pick(DISCO), .2, 1, -1); if (p.dance <= 0) { p.waving = false; p.P.position.y = -.55; } }
}
export const prankster = () => prank?.k;
G.debugPrank = spawnPrankster; G.startParty = startParty;
