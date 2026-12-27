// Characters, animals, vehicles, props and their physics.
import { makeSkeleton } from './crowd.js';
import { buildVehicle } from './models.js';
import { buildAircraft, poseFly, FT } from './fly.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, THREE, CFG, PAL, GRAD, tone, noise, rand, randi, pick, clamp, lerp, angDiff, mat, umat, ink, rim, rbox, sph, cyl, cap, cone, tor, mesh, canvasTex, heightAt, collideWorld, inWater, SFX, say, burst, particle, shadow, hex } from './core.js';
import { ROADS, BLOCKS, PITCH, WALK_S } from './world.js';
import { paintMat, partsMat, partKind, addKind } from './look.js';
import { buildKenney } from './kenney.js';

// ======================= faces =======================
const FACES = new Map();
function faceTex(skin, expr) {
  const k = skin + expr; if (FACES.has(k)) return FACES.get(k);
  const s = '#' + new THREE.Color(skin).getHexString();
  const t = canvasTex(256, 128, (x) => {
    x.fillStyle = s; x.fillRect(0, 0, 256, 128);
    const cx = 64, ey = 58;
    x.fillStyle = 'rgba(255,120,150,.45)'; for (const d of [-25, 25]) { x.beginPath(); x.ellipse(cx + d, 76, 9, 5.5, 0, 0, 7); x.fill(); }
    x.fillStyle = '#3a2f4a'; x.strokeStyle = '#3a2f4a'; x.lineWidth = 4; x.lineCap = 'round';
    if (expr === 'blink') { x.lineWidth = 4; for (const d of [-13, 13]) { x.beginPath(); x.arc(cx + d, ey + 1, 5, Math.PI * .15, Math.PI * .85); x.stroke(); } }
    else if (expr === 'dizzy') { for (const d of [-13, 13]) { x.beginPath(); x.moveTo(cx + d - 5, ey - 5); x.lineTo(cx + d + 5, ey + 5); x.moveTo(cx + d + 5, ey - 5); x.lineTo(cx + d - 5, ey + 5); x.stroke(); } }
    else if (expr === 'angry') { for (const d of [-13, 13]) { x.beginPath(); x.ellipse(cx + d, ey + 2, 4.5, 6, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(cx + d - 7, ey - 11 + (d < 0 ? -3 : 3)); x.lineTo(cx + d + 7, ey - 11 + (d < 0 ? 3 : -3)); x.stroke(); } }
    else { for (const d of [-13, 13]) { x.beginPath(); x.ellipse(cx + d, ey, 5, expr === 'oh' ? 8 : 7, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + d + 1.6, ey - 2.6, 1.8, 0, 7); x.fill(); x.fillStyle = '#3a2f4a'; } }
    x.lineWidth = 3.5;
    if (expr === 'oh') { x.beginPath(); x.ellipse(cx, 82, 5, 6, 0, 0, 7); x.fill(); }
    else if (expr === 'angry') { x.beginPath(); x.arc(cx, 88, 7, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); }
    else if (expr === 'dizzy') { x.beginPath(); x.moveTo(cx - 7, 82); x.quadraticCurveTo(cx - 3, 78, cx, 82); x.quadraticCurveTo(cx + 3, 86, cx + 7, 82); x.stroke(); }
    else { x.beginPath(); x.arc(cx, 75, 8, Math.PI * .15, Math.PI * .85); x.stroke(); }
  });
  FACES.set(k, t); return t;
}

// ======================= characters =======================
export function makeCharacter(o = {}) { return makeSkeleton(o, rand, pick); }
export function setFace(c, expr) { if (c.expr !== expr) { c.expr = expr; } }
export function setHat(c, kind) {
  c.hatSlot.clear(); const H = c.hatSlot; c.prop = null;
  if (kind === 'party') { const h = mesh(cone(.3, .7, 16), mat(0xff8fb8), 0, .2, 0, H); mesh(sph(.1, 8), mat(PAL.gold), 0, .58, 0, H); h.rotation.z = .15; }
  if (kind === 'crown') { mesh(cyl(.34, .3, .3, 10, 1), mat(PAL.gold, { shine: 120, spec: 0xffffff }), 0, .05, 0, H); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; mesh(cone(.08, .22, 6), mat(PAL.gold, { shine: 120 }), Math.cos(a) * .3, .28, Math.sin(a) * .3, H); } }
  if (kind === 'cowboy') { mesh(cyl(.65, .65, .06, 20), mat(0xc98d5e), 0, -.05, 0, H); mesh(cyl(.3, .36, .4, 16), mat(0xc98d5e), 0, .15, 0, H); }
  if (kind === 'propeller') { mesh(new THREE.SphereGeometry(.48, 16, 8, 0, Math.PI * 2, 0, 1.2), mat(0x8fd6ff), 0, -.35, 0, H); const p = new THREE.Group(); p.position.y = .18; H.add(p); mesh(cyl(.03, .03, .2, 6), mat(PAL.dark), 0, -.05, 0, H); mesh(rbox(.9, .04, .14, .02), mat(0xff8fb8), 0, 0, 0, p); mesh(rbox(.14, .04, .9, .02), mat(PAL.butter), 0, .01, 0, p); c.prop = p; }
  if (kind === 'bunny') for (const s of [-1, 1]) { const e = mesh(cap(.09, .5), mat(0xffffff), s * .17, .25, 0, H); e.rotation.z = -s * .18; mesh(cap(.05, .34), mat(0xffb6cf), s * .17, .26, .05, H).rotation.z = -s * .18; }
  if (kind === 'chef') { mesh(cyl(.3, .3, .3, 14), mat(0xffffff), 0, .02, 0, H); mesh(sph(.38, 14), mat(0xffffff), 0, .3, 0, H).scale.set(1, .7, 1); }
  if (kind === 'viking') { mesh(new THREE.SphereGeometry(.47, 16, 8, 0, Math.PI * 2, 0, 1.3), mat(0xb9b4c8, { shine: 80 }), 0, -.32, 0, H); for (const s of [-1, 1]) { const h = mesh(cone(.09, .45, 10), mat(0xfff4e0), s * .45, .0, 0, H); h.rotation.z = -s * 1.1; } }
  if (kind === 'wizard') { const h = mesh(cone(.36, .95, 16), mat(0x6b4fd8), 0, .33, 0, H); h.rotation.z = -.12; mesh(cyl(.55, .55, .05, 20), mat(0x6b4fd8), 0, -.12, 0, H); mesh(sph(.08, 8), mat(0xffd23f, { emissive: 0x806000 }), .1, .45, .25, H); }
  if (kind === 'headband') mesh(tor(.5, .06), mat(0xff6b8a), 0, -.4, 0, H).rotation.x = Math.PI / 2;
}
export function animChar(c, spd, t, dt) {
  const ph = t * (4 + spd * 1.6), a = Math.min(1, spd / 2.5);
  c.feet[0].position.z = .05 + Math.sin(ph) * .22 * a; c.feet[1].position.z = .05 - Math.sin(ph) * .22 * a;
  c.feet[0].position.y = .12 + Math.max(0, Math.cos(ph)) * .1 * a; c.feet[1].position.y = .12 + Math.max(0, -Math.cos(ph)) * .1 * a;
  if (c.state === 'film' || c.state === 'stuck' || (c.state === 'chat' && c.chatWith && Math.hypot(c.chatWith.x - c.x, c.chatWith.z - c.z) <= 1.7)) { }
  else if (!c.waving) { c.arms[0].rotation.x = -Math.sin(ph) * .7 * a; c.arms[1].rotation.x = Math.sin(ph) * .7 * a; c.arms[0].rotation.z = -.25; c.arms[1].rotation.z = .25; }
  else { c.arms[1].rotation.z = 2.6 + Math.sin(t * 12) * .4; c.arms[1].rotation.x = 0; c.arms[0].rotation.z = -2.4 - Math.sin(t * 12) * .3; }
  const sq = 1 + Math.abs(Math.sin(ph)) * .06 * a; c.P.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  if (c.prop) c.prop.rotation.y += dt * 18;
}

// ======================= animals =======================
function animalFace(base) {
  return canvasTex(256, 128, (x) => {
    x.fillStyle = '#' + new THREE.Color(base).getHexString(); x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#3a2f4a'; for (const d of [-14, 14]) { x.beginPath(); x.ellipse(64 + d, 56, 5, 6.5, 0, 0, 7); x.fill(); }
    x.fillStyle = '#fff'; for (const d of [-14, 14]) { x.beginPath(); x.arc(65.5 + d, 53.5, 1.8, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(255,120,150,.5)'; for (const d of [-24, 24]) { x.beginPath(); x.ellipse(64 + d, 70, 7, 4, 0, 0, 7); x.fill(); }
  });
}
export function makeAnimal(type, color) {
  const g = new THREE.Group(), pivot = new THREE.Group(); pivot.position.y = .35; g.add(pivot);
  const P = new THREE.Group(); P.position.y = -.35; pivot.add(P);
  const c = color ?? (type === 'duck' ? 0xfff6e0 : type === 'bird' ? 0xc9c3dc : pick([0xf3c892, 0xffffff, 0xb48a74, 0x5b5470, 0xffc98a]));
  const M = mat(c), parts = { legs: [] };
  if (type === 'dog' || type === 'cat') {
    const b = ink(mesh(cap(.24, .42), M, 0, .42, -.05, P), .04); b.rotation.x = Math.PI / 2;
    const head = ink(mesh(sph(.3, 16), new THREE.MeshToonMaterial({ map: animalFace(c), gradientMap: GRAD }), 0, .7, .38, P), .04);
    if (type === 'dog') { mesh(sph(.08, 8), mat(0x3a2f4a), 0, .66, .68, P); for (const s of [-1, 1]) { const e = mesh(sph(.13, 10), mat(new THREE.Color(c).multiplyScalar(.75).getHex()), s * .26, .78, .32, P); e.scale.set(.6, 1.3, 1); } }
    else { mesh(sph(.05, 8), mat(0xff8fa8), 0, .66, .67, P); for (const s of [-1, 1]) mesh(cone(.1, .2, 4), M, s * .17, .98, .36, P); }
    const tail = mesh(cap(.06, .3), M, 0, .6, -.45, P); tail.rotation.x = type === 'cat' ? -.3 : -.8; parts.tail = tail;
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) parts.legs.push(mesh(sph(.1, 8), M, sx * .14, .1, sz * .22 - .05, P));
    parts.head = head;
  } else if (type === 'duck') {
    const b = ink(mesh(sph(.32, 14), M, 0, .3, 0, P), .04); b.scale.set(1, .85, 1.3);
    parts.head = ink(mesh(sph(.2, 12), M, 0, .62, .25, P), .04); mesh(cone(.08, .22, 8), mat(0xffb347), 0, .6, .48, P).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) mesh(sph(.035, 6), mat(0x3a2f4a), s * .1, .67, .38, P);
  } else { // bird (pigeon)
    const b = mesh(sph(.18, 10), M, 0, .2, 0, P); b.scale.set(1, .9, 1.3);
    parts.head = mesh(sph(.11, 10), mat(0xa9b7d9), 0, .38, .14, P); mesh(cone(.04, .1, 6), mat(0xffb347), 0, .37, .27, P).rotation.x = Math.PI / 2;
  }
  // bake the fixed parts into one vertex-coloured mesh: an animal is 1-3 draw calls instead of ~9
  for (const m of [...P.children]) for (const k of [...m.children]) if (k.isMesh && k.material?.visible === false) m.remove(k);
  const keepA = new Set([parts.tail, parts.head].filter(o => o && (o.material?.map || type === 'dog' || type === 'cat')));
  const list = P.children.filter(m => m.isMesh && !keepA.has(m) && !m.children.length && !m.material.map && m.material.color);
  if (list.length > 1) { const bg = bake(list); if (bg) { list.forEach(m => P.remove(m)); const bm = new THREE.Mesh(bg, vcMat()); P.add(bm); if (type === 'bird' || type === 'duck') { bm.castShadow = false; bm.userData.sh = 1; } } }
  parts.legs = parts.legs.filter(l => l.parent === P);
  return { g, pivot, P, parts };
}

// ======================= critters (people + animals) =======================
const LINES = {
  hit: ['Whoa!', 'Wheee!', 'Boing!', 'Oof!', 'Aaah!', 'Woah-oh!'],
  getup: ['Watch it, {kid}!', 'That tickled!', 'Again! Again!', 'I\'m okay!', 'Slow down, {kid}!', 'My hat!', 'Ow, my dignity!'],
  soak: ['Brrr!', 'I\'m soaked!', 'Splish splash!', 'I just dried off!', 'Hey! Not my hair!'],
  paint: ['My clothes!', 'Ooh, I love it!', 'I look fabulous!', 'Hey, that\'s fresh paint!'],
  bubble: ['Help, I\'m floating!', 'Wheee!', 'Put me down!', 'I can see my house!'],
  slip: ['Whoa-whoa-WHOA!', 'Banana!!', 'Who left that there?!'],
  chat: ['Nice day in {town}!', 'Hi there!', 'Have you tried the pizza?', 'Watch out for Officer Bubbles!', 'Cool ride!', 'Love your style, {kid}!'],
  grandpa: ['Kids these days!', 'Back in my day wheels were square!', 'Hmph!'],
  jogger: ['Can\'t stop, training!', 'Left, right, left, right!'],
  friend: ['Hi {kid}!', 'Race you!', 'Can I have a ride?', '{kid}! Over here!'],
};
export const line = (k) => pick(LINES[k]).replaceAll('{kid}', CFG.kid).replaceAll('{town}', CFG.kid + 'ville');
const NAMES = ['Grandpa Joe', 'Granny Rose', 'Mr. Pickles', 'Ms. Muffin', 'Coach Pat', 'Dottie', 'Mr. Waffles', 'Penny', 'Captain Bob', 'Tilly', 'Mrs. Biscotti', 'Dr. Doodle', 'Bonnie', 'Gus'];
const DOGS = ['Waffles', 'Noodle', 'Pickle', 'Muffin', 'Bean', 'Sprinkles'];

const S = WALK_S;
function cornerPos(cx, cz, t) {
  const k = ((Math.floor(t) % 4) + 4) % 4, f = t - Math.floor(t);
  const C = [[-S, -S], [S, -S], [S, S], [-S, S]]; const a = C[k], b = C[(k + 1) % 4];
  return [cx + a[0] + (b[0] - a[0]) * f, cz + a[1] + (b[1] - a[1]) * f];
}

export function spawnPed(o = {}) {
  const blockI = o.bi ?? randi(-2, 2), blockJ = o.bj ?? randi(-2, 2);
  const cx = blockI * PITCH, cz = blockJ * PITCH, t = o.t ?? rand(0, 4);
  const type = o.type ?? pick(['norm', 'norm', 'norm', 'grandpa', 'jogger', 'kid', 'norm']);
  const ch = makeCharacter({
    bw: type === 'kid' ? rand(.9, 1.1) : rand(.85, 1.35), bh: type === 'kid' ? 1 : rand(.9, 1.15), kid: type === 'kid',
    scale: type === 'kid' ? .72 : 1, hairStyle: type === 'grandpa' ? 'none' : o.hairStyle, grandpa: type === 'grandpa',
    hair: type === 'grandpa' ? 0xe9e6f2 : undefined, shirt: o.shirt
  });
  if (type === 'jogger') setHat(ch, 'headband');
  const [x, z] = cornerPos(cx, cz, t);
  const c = {
    kind: 'ped', type, ...ch, x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: 0, r: .45, top: 2.5 * ch.scale,
    state: 'walk', st: 0, cx, cz, t, dir: Math.random() < .5 ? 1 : -1, speed: type === 'jogger' ? 3.6 : type === 'grandpa' ? 1 : type === 'kid' ? 2 : rand(1.4, 1.9),
    texting: type === 'norm' && Math.random() < .15, name: o.name ?? pick(NAMES), cool: 0, chatCd: rand(3, 10), soak: 0, av1: 0, av2: 0,
  };
  G.scene.add(c.g); G.critters.push(c); return c;
}
export function spawnAnimal(type, x, z, o = {}) {
  const a = makeAnimal(type, o.color);
  const c = { kind: type, ...a, x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: rand(0, 6), r: type === 'bird' ? .2 : .35, top: type === 'bird' ? .8 : 1.4, state: o.state ?? 'wander', st: rand(0, 3), tx: x, tz: z, hx: x, hz: z, owner: o.owner ?? null, name: o.name ?? pick(DOGS), speed: type === 'dog' ? 2.6 : type === 'cat' ? 2.2 : 1.2, av1: 0, av2: 0, soak: 0 };
  G.scene.add(c.g); G.critters.push(c); return c;
}

export function populate() {
  for (let i = 0; i < 64; i++) spawnPed();
  // crowds that hang around fun places
  const crowd = (n, x0, x1, z0, z1) => { for (let i = 0; i < n; i++) { const c = spawnPed({ type: pick(['norm', 'norm', 'kid', 'jogger', 'grandpa']) }); c.x = c.tx = rand(x0, x1); c.z = c.tz = rand(z0, z1); c.roam = { x0, x1, z0, z1 }; c.state = 'roam'; c.st = rand(0, 3); } };
  crowd(16, -200, 200, 214, 236); crowd(10, -140, 140, -276, -262); crowd(6, -140, -100, -226, -218); crowd(8, -24, 24, -24, 24);
  CFG.friends.forEach((n, i) => { const p = spawnPed({ name: n, type: 'kid', bi: [0, -1, 1][i % 3], bj: [-1, 0, 1][i % 3] }); p.friend = true; p.speed = 1.8; });
  // dog walkers
  for (let i = 0; i < 6; i++) { const p = spawnPed({ type: 'norm' }); const d = spawnAnimal('dog', p.x + 1, p.z + 1, { owner: p, state: 'leash' }); p.dog = d; }
  for (let i = 0; i < 6; i++) { const x = pick(BLOCKS) + pick([-28, 28]), z = pick(BLOCKS) + rand(-20, 20); spawnAnimal('cat', x, z); }
  const pd = G.spots.pond; for (let i = 0; i < 7; i++) { const a = i * .9; spawnAnimal('duck', pd.x + Math.cos(a) * 6, pd.z + Math.sin(a) * 6, { state: 'swim' }); }
  for (const [bx, bz] of [[-14, -24], [-18, 14], [80, -50], [-80, 52], [0, 222]]) for (let i = 0; i < 4; i++) spawnAnimal('bird', bx + rand(-2, 2), bz + rand(-2, 2), { state: 'peck' });
}

// ---- shared tumble physics (critters + player) ----
export function knock(c, vx, vy, vz, spin = 1, quiet = false) {
  if (c.state === 'ride' || c.dead) return;
  if (c.puppet && !G.netApplying) G.netKnock?.(c, vx, vy, vz, spin);
  if (c.state === 'frozen') { c.vx = vx; c.vz = vz; return; }
  if (c.state === 'bubble') popBubble(c);
  const wasDown = ['tumble', 'getup', 'dizzy'].includes(c.state);
  if (c.gooM) c.gooM.visible = false;
  if (c.phone) c.phone.visible = false; if (c.kind === 'ped') c.P.position.y = -.55;
  c.state = 'tumble'; c.st = 0; c.vx = vx; c.vy = vy; c.vz = vz;
  c.av1 = rand(4, 9) * spin * (Math.random() < .5 ? -1 : 1); c.av2 = rand(-6, 6) * spin;
  if (c.kind === 'ped') { setFace(c, 'oh'); if (!quiet) say(c, line('hit'), 1.4); }
  else if (c.kind === 'dog') { SFX.woof(); } else if (c.kind === 'cat') SFX.meow(); else if (c.kind === 'duck') SFX.quack();
  if (!quiet) SFX.boing();
  if (c.owner && c.state !== 'run') c.owner.dogLoose = true;
  if (!wasDown && !(c.chCd > G.t) && G.player && Math.hypot(c.x - G.player.x, c.z - G.player.z) < 45) { c.chCd = G.t + 1.5; G.chaos?.(c.kind === 'ped' ? 'BONK' : 'BOING'); }
}
function tumbleStep(c, dt) {
  c.vy -= 24 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
  const hit = collideWorld(c, c.r, c.y);
  if (hit) { const vn = c.vx * hit.x + c.vz * hit.z; if (vn < -2) { c.vx -= 1.6 * vn * hit.x; c.vz -= 1.6 * vn * hit.z; SFX.bonk(); c.av1 *= -1; } }
  const gh = heightAt(c.x, c.z);
  if (c.y <= gh) {
    c.y = gh;
    if (c.vy < -4) { c.vy *= -.42; burst(c.x, gh + .1, c.z, 4, 0xf4eee6, 2, .18, .5); }
    else c.vy = 0;
    const k = Math.exp(-4 * dt); c.vx *= k; c.vz *= k; c.av1 *= Math.exp(-3.5 * dt); c.av2 *= Math.exp(-3.5 * dt);
  }
  c.pivot.rotation.x += c.av1 * dt; c.pivot.rotation.z += c.av2 * dt;
  // lying flat-ish: snap closer to lying orientation as it slows
  return c.y <= gh + .01 && Math.hypot(c.vx, c.vz) < .7;
}
function getupStep(c, dt) {
  const k = Math.min(1, dt * 6);
  c.pivot.rotation.x = Math.atan2(Math.sin(c.pivot.rotation.x), Math.cos(c.pivot.rotation.x)) * (1 - k);
  c.pivot.rotation.z = Math.atan2(Math.sin(c.pivot.rotation.z), Math.cos(c.pivot.rotation.z)) * (1 - k);
  return Math.abs(c.pivot.rotation.x) < .05 && Math.abs(c.pivot.rotation.z) < .05;
}
G.bubbleUp = c => bubbleUp(c);
export function bubbleUp(c) {
  if (c.state === 'ride' || c.dead) return;
  if (c.state === 'bubble') return;
  c.state = 'bubble'; c.st = 0; c.by = c.y;
  const b = mesh(sph(c.kind === 'ped' ? 1.25 : .8, 20), mat(0xe6f4ff, { transparent: true, opacity: .35, shine: 150, spec: 0xffffff }), 0, (c.kind === 'ped' ? 1.1 : .5), 0, c.g);
  b.scale.setScalar(1 / (c.scale || 1)); c.bubble = b;
  if (c.kind === 'ped') { setFace(c, 'oh'); say(c, line('bubble'), 2.2); } SFX.blow();
}
export function popBubble(c) {
  if (c.bubble) { c.g.remove(c.bubble); burst(c.x, c.y + 1, c.z, 10, 0xe6f4ff, 3, .15, .5, 4); SFX.pop(); c.bubble = null; }
}
function moveTo(c, tx, tz, spd, dt, turn = 8) {
  const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
  if (d < .05) return d;
  const want = Math.atan2(dx, dz); c.yaw += angDiff(c.yaw, want) * Math.min(1, dt * turn);
  const s = Math.min(spd * dt, d); c.x += dx / d * s; c.z += dz / d * s;
  collideWorld(c, c.r, c.y); return d;
}
function nearestPerimeter(c) {
  const bi = clamp(Math.round(c.x / PITCH), -2, 2), bj = clamp(Math.round(c.z / PITCH), -2, 2); c.cx = bi * PITCH; c.cz = bj * PITCH;
  const lx = clamp(c.x - c.cx, -S, S), lz = clamp(c.z - c.cz, -S, S);
  const dists = [Math.abs(lz + S), Math.abs(lx - S), Math.abs(lz - S), Math.abs(lx + S)]; const k = dists.indexOf(Math.min(...dists));
  const f = k === 0 ? (lx + S) / (2 * S) : k === 1 ? (lz + S) / (2 * S) : k === 2 ? (S - lx) / (2 * S) : (S - lz) / (2 * S);
  c.t = k + clamp(f, 0, .999);
}

export function updateCritters(dt, t) {
  const pl = G.player;
  const threat = pl.mode === 'drive' ? pl.vehicle : null;
  for (const c of G.critters) {
    if (c.dead) continue;
    c.cool = Math.max(0, (c.cool || 0) - dt);
    const dxp = pl.x - c.x, dzp = pl.z - c.z, dP = Math.hypot(dxp, dzp);
    let spd = 0;
    switch (c.state) {
      case 'tumble':
        c.st += dt;
        if (tumbleStep(c, dt) && c.st > .8) { c.state = 'getup'; c.st = 0; }
        break;
      case 'getup':
        if (getupStep(c, dt)) { c.state = 'dizzy'; c.st = 0; if (c.kind === 'ped') setFace(c, 'dizzy'); }
        break;
      case 'dizzy':
        c.st += dt;
        if (c.st % .25 < dt) particle(c.x + Math.cos(c.st * 9) * .5, c.y + (c.top || 2) * .9, c.z + Math.sin(c.st * 9) * .5, 0, 0, 0, PAL.gold, .12, .35, 0);
        if (c.st > 1.3) {
          if (c.kind === 'ped') { setFace(c, 'angry'); say(c, c.type === 'grandpa' ? line('grandpa') : line('getup'), 2); c.state = 'grump'; c.st = 0; }
          else resumeCritter(c);
        }
        break;
      case 'grump':
        c.st += dt; c.yaw += angDiff(c.yaw, Math.atan2(dxp, dzp)) * dt * 6;
        c.arms[1].rotation.z = .4 + Math.sin(t * 16) * .5; c.arms[1].rotation.x = -2.6;
        if (c.st > 1.4) { setFace(c, 'happy'); resumeCritter(c); }
        break;
      case 'bubble': {
        c.st += dt; c.y = lerp(c.y, c.by + 4.2 + Math.sin(c.st * 3) * .4, dt * 2); c.pivot.rotation.z = Math.sin(c.st * 2) * .3;
        if (c.st > 3.6) { popBubble(c); knock(c, rand(-1, 1), 1, rand(-1, 1), .6, true); if (c.kind === 'ped') say(c, 'Whoaaa!', 1.2); }
        break;
      }
      case 'walk': {
        if (c.kind !== 'ped') break;
        const sp = c.speed * (c.soak > 0 ? .6 : 1) * (c.texting ? .7 : 1);
        const prevK = Math.floor(c.t);
        c.t += c.dir * sp * dt / (2 * S);
        if (Math.floor(c.t) !== prevK && Math.random() < .25) { // at a corner: cross the road
          const k = ((Math.floor(c.dir > 0 ? c.t : prevK) % 4) + 4) % 4;
          const [x0, z0] = cornerPos(c.cx, c.cz, k);
          const ax = Math.random() < .5; const sx = Math.sign(x0 - c.cx), sz = Math.sign(z0 - c.cz);
          const nbi = c.cx / PITCH + (ax ? sx : 0), nbj = c.cz / PITCH + (ax ? 0 : sz);
          if (Math.abs(nbi) <= 2 && Math.abs(nbj) <= 2) {
            const flip = ax ? { 0: 1, 1: 0, 2: 3, 3: 2 } : { 0: 3, 3: 0, 1: 2, 2: 1 };
            c.cx = nbi * PITCH; c.cz = nbj * PITCH; c.t = flip[k] + (c.dir > 0 ? .001 : -.001); c.state = 'goto'; const [tx, tz] = cornerPos(c.cx, c.cz, flip[k]); c.tx = tx; c.tz = tz; break;
          }
        }
        const [tx, tz] = cornerPos(c.cx, c.cz, c.t);
        moveTo(c, tx, tz, sp * 1.5, dt); spd = sp;
        break;
      }
      case 'goto': {
        const sp = c.speed * (c.type === 'jogger' ? 1 : 1.2);
        if (moveTo(c, c.tx, c.tz, sp, dt) < .3) c.state = c.kind === 'ped' ? 'walk' : 'wander';
        spd = sp; break;
      }
      case 'flee': {
        c.st -= dt; const away = Math.atan2(c.x - c.fx, c.z - c.fz);
        moveTo(c, c.x + Math.sin(away) * 3, c.z + Math.cos(away) * 3, c.kind === 'ped' ? 4.5 : 5, dt, 12); spd = 4.5;
        if (c.st <= 0) resumeCritter(c);
        break;
      }
      case 'wave': { // taxi customer
        c.waving = true; c.yaw += angDiff(c.yaw, Math.atan2(dxp, dzp)) * dt * 4; break;
      }
      case 'idle': c.st -= dt; if (c.st <= 0) resumeCritter(c); break;
      case 'roam': {
        c.st -= dt; const R = c.roam;
        if (c.st <= 0) { c.tx = rand(R.x0, R.x1); c.tz = rand(R.z0, R.z1); c.st = rand(3, 8); c.pause = Math.random() < .4; }
        if (!c.pause) { const d = moveTo(c, c.tx, c.tz, c.speed, dt); spd = d > .2 ? c.speed : 0; }
        break;
      }
      case 'leash': {
        const o = c.owner; if (!o || o.dogLoose) { c.state = 'wander'; c.owner = null; break; }
        const tx = o.x + Math.sin(o.yaw + 2) * 1.6, tz = o.z + Math.cos(o.yaw + 2) * 1.6;
        const d = Math.hypot(tx - c.x, tz - c.z); if (d > .6) { moveTo(c, tx, tz, Math.min(5, d * 2.2), dt); spd = d * 2; }
        if (threat && dP < 10 && Math.random() < dt * .6) { SFX.woof(); say(c, 'Woof!', .8); }
        break;
      }
      case 'follow': { // pet or rescued dog following player/owner
        const o = c.follow || pl;
        if (o === pl && pl.mode === 'drive') { c.g.visible = false; c.x = pl.x; c.z = pl.z; c.riding = true; break; }
        if (c.riding) { c.riding = false; c.g.visible = true; c.x = pl.x - Math.sin(pl.yaw) * 1.5 + 1; c.z = pl.z - Math.cos(pl.yaw) * 1.5; collideWorld(c, c.r); }
        const d = Math.hypot(o.x - c.x, o.z - c.z);
        if (d > 45) { c.x = o.x - 2; c.z = o.z - 2; }
        if (d > 2.2) { spd = Math.min(o === pl && pl.mode === 'drive' ? 9 : 7.5, d * 1.6); moveTo(c, o.x, o.z, spd, dt); }
        else if (c.followDone) { c.followDone(); c.followDone = null; }
        break;
      }
      case 'run': { // runaway dog
        c.st -= dt; if (c.st <= 0 || Math.hypot(c.tx - c.x, c.tz - c.z) < 1) { c.tx = clamp(c.x + rand(-35, 35), -195, 195); c.tz = clamp(c.z + rand(-35, 35), -195, 195); c.st = rand(2, 4); }
        moveTo(c, c.tx, c.tz, 5.2, dt); spd = 5.2; if (Math.random() < dt * .5) { SFX.woof(); say(c, pick(['Woof!', 'Yip yip!', 'Catch me!']), 1); }
        break;
      }
      case 'wander': {
        c.st -= dt;
        if (c.st <= 0) { c.tx = c.hx + rand(-10, 10); c.tz = c.hz + rand(-10, 10); c.st = rand(2, 6); c.sit = Math.random() < .4; }
        if (!c.sit) { const d = moveTo(c, c.tx, c.tz, c.speed, dt); spd = d > .2 ? c.speed : 0; }
        if (dP < 5 && c.kind === 'cat') { c.state = 'flee'; c.fx = pl.x; c.fz = pl.z; c.st = 1.2; if (Math.random() < .5) { SFX.meow(); say(c, 'Hiss!', .8); } }
        break;
      }
      case 'swim': {
        const p = G.spots.pond; c.st += dt * .18; const a = c.st + c.hx; const r = 5.5 + Math.sin(a * 1.3) * 2;
        moveTo(c, p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 1.4, dt); c.y = .05 + Math.sin(t * 3 + c.hx) * .04;
        if (dP < 4 && Math.random() < dt) { SFX.quack(); say(c, 'Quack!', .8); }
        break;
      }
      case 'peck': {
        c.st -= dt; c.P.rotation.x = Math.max(0, Math.sin(t * 6 + c.hx * 3)) * .5;
        if (c.st <= 0) { c.tx = c.hx + rand(-2, 2); c.tz = c.hz + rand(-2, 2); c.st = rand(1, 3); }
        moveTo(c, c.tx, c.tz, .8, dt);
        const near = dP < (threat ? 9 : 4);
        if (near) { c.state = 'fly'; c.vx = (c.x - pl.x) / Math.max(dP, .1) * 5 + rand(-2, 2); c.vz = (c.z - pl.z) / Math.max(dP, .1) * 5 + rand(-2, 2); c.vy = rand(4, 6); c.st = 0; noiseFlap(); }
        break;
      }
      case 'fly': {
        c.st += dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.vy = Math.max(1.5, c.vy - dt * 2); c.yaw = Math.atan2(c.vx, c.vz);
        c.P.rotation.z = Math.sin(t * 30) * .4;
        if (c.st > 4) { c.g.visible = false; } if (c.st > 14) { c.state = 'peck'; c.x = c.hx; c.z = c.hz; c.y = 0; c.g.visible = true; c.P.rotation.z = 0; }
        break;
      }
      case 'ride': c.g.visible = false; continue;
      case 'held': break;
      case 'chat': {
        const o = c.chatWith; c.st -= dt;
        if (!o || o.chatWith !== c || o.state !== 'chat' || c.st <= 0) { c.chatWith = null; c.waving = false; resumeCritter(c); break; }
        const d = Math.hypot(o.x - c.x, o.z - c.z);
        if (d > 1.7) { moveTo(c, o.x, o.z, c.speed * 1.3, dt); spd = c.speed; }
        else { c.yaw += angDiff(c.yaw, Math.atan2(o.x - c.x, o.z - c.z)) * Math.min(1, dt * 6); c.arms[1].rotation.x = -.8 + Math.sin(t * 6 + c.seed) * .5; c.talkT = (c.talkT || 0) - dt; if (c.talkT <= 0) { c.talkT = rand(1.2, 2.4); if (c.pivot.visible && dP < 35) G.emote?.(c, pick(['💬', '😂', '🤔', '😮', '👍', '❤️', '🙄']), 1.2); } }
        break;
      }
      case 'stuck': {
        c.st -= dt; const f = Math.sin(G.t * 14 + c.x);
        if (c.arms) { c.arms[0].rotation.z = -1.6 + f * .6; c.arms[1].rotation.z = 1.6 - f * .6; c.arms[0].rotation.x = c.arms[1].rotation.x = 0; }
        c.pivot.rotation.z = f * .12; if (Math.random() < dt * 3) particle(c.x + rand(-.4, .4), .3, c.z + rand(-.4, .4), 0, 1.5, 0, 0x6fdc3a, .14, .5, 6);
        if (c.st <= 0) { if (c.gooM) c.gooM.visible = false; c.pivot.rotation.z = 0; if (c.kind === 'ped') { setFace(c, 'happy'); G.emote?.(c, '😅', 1.4); } resumeCritter(c); }
        break;
      }
      case 'net': spd = G.netStep?.(c, dt) || 0; break;
      case 'film': G.filmStep?.(c, dt); break;
      case 'party': spd = G.partyStep?.(c, dt) || 0; break;
      case 'frozen': {
        c.st -= dt; c.x += c.vx * dt; c.z += c.vz * dt; const k = Math.exp(-.35 * dt); c.vx *= k; c.vz *= k;
        const hit = collideWorld(c, c.r + .3, c.y); if (hit) { const vn = c.vx * hit.x + c.vz * hit.z; if (vn < 0) { c.vx -= 1.7 * vn * hit.x; c.vz -= 1.7 * vn * hit.z; if (vn < -4) SFX.bonk(); } }
        if (Math.hypot(c.vx, c.vz) > 2 && Math.random() < dt * 20) particle(c.x, .2, c.z, rand(-1, 1), 1, rand(-1, 1), 0xffffff, .12, .4, 4);
        if (c.st <= 0) { G.thaw?.(c); c.state = 'idle'; c.st = 1.5; if (c.kind === 'ped') { setFace(c, 'happy'); say(c, pick(['Brrr! That was chilly!', 'I can feel my toes again!', 'Achoo!']), 2); } }
        break;
      }
      case 'dance': {
        c.st -= dt; c.yaw += dt * 5; c.waving = true; c.P.position.y = -.55 + Math.abs(Math.sin(G.t * 8 + c.x)) * .2; if (c.st <= 0) { c.waving = false; c.P.position.y = -.55; resumeCritter(c); }
        break;
      }
    }
    // reactions to the player's vehicle
    if (threat && c.kind === 'ped' && (c.state === 'walk' || c.state === 'goto' || c.state === 'roam')) {
      const vs = Math.hypot(threat.vx, threat.vz);
      if (vs > 6 && dP < 9) {
        const ahead = (dxp * threat.vx + dzp * threat.vz) < 0;
        if (ahead) { c.state = 'flee'; c.fx = pl.x; c.fz = pl.z; c.st = 1; if (Math.random() < .5) say(c, pick(['Eek!', 'Look out!', 'Yikes!']), 1); }
      }
    }
    if (c.kind === 'ped' && (c.state === 'walk' || c.state === 'roam')) {
      c.chatCd -= dt;
      if (dP < 6 && c.chatCd <= 0) { c.chatCd = rand(8, 16); say(c, c.friend ? line('friend') : c.type === 'jogger' ? line('jogger') : line('chat'), 2.2, 'chat'); if (c.friend) { c.waving = true; setTimeout(() => c.waving = false, 1500); } }
    }
    if (c.soak > 0) { c.soak -= dt; if (Math.random() < dt * 8) particle(c.x + rand(-.3, .3), c.y + 1.2, c.z + rand(-.3, .3), 0, 0, 0, PAL.water, .08, .5, 8); c.pivot.rotation.z = c.state === 'walk' ? Math.sin(t * 30) * .06 * Math.min(1, c.soak) : c.pivot.rotation.z; }
    // banana peels
    if ((c.state === 'walk' || c.state === 'goto' || c.state === 'flee' || c.state === 'run' || c.state === 'wander') && G.peels.length) {
      for (const p of G.peels) if (!p.gone && Math.abs(p.x - c.x) < .7 && Math.abs(p.z - c.z) < .7) { slipOn(c, p); break; }
    }
    // ground follow
    if (c.state !== 'net' && c.state !== 'tumble' && c.state !== 'bubble' && c.state !== 'fly' && c.state !== 'swim' && c.state !== 'held' && c.state !== 'float' && c.state !== 'twister' && c.state !== 'perch') c.y = heightAt(c.x, c.z);
    c.g.position.set(c.x, c.y, c.z); c.g.rotation.y = c.yaw;
    if (c.kind === 'ped') {
      animChar(c, spd, t, dt);
      if (c.pivot.visible && dP < 45) {
        c.blinkT -= dt; if (c.blinkT <= 0) { if (c.expr === 'happy') { setFace(c, 'blink'); c.blinkT = .13; c.blinking = true; } else { if (c.blinking && c.expr === 'blink') setFace(c, 'happy'); c.blinking = false; c.blinkT = rand(2, 5); } }
        const still = spd < .2, pl = G.player, pdx = pl.x - c.x, pdz = pl.z - c.z, pd = Math.abs(pdx) + Math.abs(pdz);
        if (pd < 9 && pl.mode === 'foot') { // people glance at the kid walking past
          let la = Math.atan2(pdx, pdz) - c.yaw; la = Math.atan2(Math.sin(la), Math.cos(la));
          c.head.rotation.y = lerp(c.head.rotation.y, clamp(la, -1.1, 1.1), Math.min(1, dt * 5)); c.head.rotation.x = lerp(c.head.rotation.x, -.08, Math.min(1, dt * 5));
        } else { c.head.rotation.y = lerp(c.head.rotation.y, Math.sin(t * .7 + c.seed) * (still ? .55 : .15), Math.min(1, dt * 4)); c.head.rotation.x = still ? Math.sin(t * .5 + c.seed) * .08 : 0; }
        if (still) c.body.position.y = .86 * c.body.scale.y + Math.sin(t * 2 + c.seed) * .015;
        if (c.type === 'kid' && c.state === 'walk') c.P.position.y = -.55 + Math.abs(Math.sin(t * 7 + c.seed)) * .22;
        if (c.texting && (c.state === 'walk' || c.state === 'roam')) { if (!c.tphone) { c.tphone = mesh(rbox(.24, .42, .06, .04), mat(0x2b2140), .3, 1.45, .45, c.P); mesh(rbox(.18, .32, .02, .02), mat(0x8fd6ff, { emissive: 0x3a7ab8 }), 0, 0, .04, c.tphone); } c.tphone.visible = true; c.arms[1].rotation.x = -1.7; c.arms[1].rotation.z = -.2; c.head.rotation.x = .35; if (Math.random() < dt * .05) G.emote?.(c, pick(['📱', '😂', '🤳']), 1.4); }
        else if (c.tphone) c.tphone.visible = false;
      }
    }
    else if (c.parts.legs.length) { const ph = t * 14; c.parts.legs.forEach((l, i) => l.position.y = .1 + (spd > .2 ? Math.max(0, Math.sin(ph + i * 1.6)) * .1 : 0)); if (c.parts.tail) c.parts.tail.rotation.z = Math.sin(t * (c.kind === 'dog' ? 14 : 3)) * .5; c.P.position.y = -.35 + (c.sit ? -.08 : 0); }
    if (c.g.visible && c.state !== 'fly') shadow(c.x, c.z, c.kind === 'ped' ? .55 * (c.scale || 1) : c.r * 1.3, c.state === 'bubble' ? heightAt(c.x, c.z) : null);
  }
}
let flapCd = 0; function noiseFlap() { if (G.t > flapCd) { flapCd = G.t + .5; SFX.blow(); } }
export function slipOn(c, p) {
  p.gone = true; p.g.visible = false; SFX.slip();
  knock(c, Math.sin(c.yaw) * 4, 7, Math.cos(c.yaw) * 4, 1.3, true); if (c.kind === 'ped') say(c, line('slip'), 1.6);
}
export function resumeCritter(c) {
  if (c.puppet) { c.waving = false; if (c.kind === 'ped' && c.P) c.P.position.y = -.55; if (c.phone) c.phone.visible = false; c.state = 'net'; return; }
  c.waving = false; if (c.kind === 'ped' && c.P) c.P.position.y = -.55; if (c.phone) c.phone.visible = false;
  if (c.kind === 'ped') { if (c.taxi) { c.state = 'wave'; return; } if (c.roam) { c.state = 'roam'; c.st = 0; setFace(c, 'happy'); return; } nearestPerimeter(c); const [tx, tz] = cornerPos(c.cx, c.cz, c.t); c.tx = tx; c.tz = tz; c.state = 'goto'; setFace(c, 'happy'); }
  else if (c.kind === 'duck') c.state = 'swim';
  else if (c.kind === 'bird') { c.state = 'peck'; c.y = 0; }
  else if (c.pet || c.follow) c.state = 'follow';
  else if (c.runaway) { c.state = 'run'; }
  else if (c.owner && !c.owner.dogLoose) c.state = 'leash';
  else { c.state = 'wander'; c.hx = c.x; c.hz = c.z; }
}

// ======================= vehicles =======================
export const VT = {
  car: { max: 42, acc: 28, turn: 2.05, grip: 9.5, mass: 1.5, r: 2.5, hop: 11 },
  truck: { max: 30, acc: 15, turn: 1.6, grip: 9.5, mass: 4, r: 3.4, hop: 9 },
  moto: { max: 39, acc: 26, turn: 2.6, grip: 6, mass: .9, r: 1.4, hop: 11.5 },
  bike: { max: 18, acc: 12, turn: 3, grip: 8, mass: .5, r: 1.1, hop: 11.5 },
  cop: { max: 36, acc: 24, turn: 2.3, grip: 6, mass: 1.6, r: 2.5, hop: 0 },
  dirt: { max: 36, acc: 32, turn: 2.8, grip: 4.2, mass: .8, r: 1.4, hop: 14 },
  drone: { max: 34, acc: 10, turn: 2, grip: 6, mass: .3, r: .9, hop: 0 },
  heli: { max: 30, acc: 10, turn: 2, grip: 6, mass: 2.5, r: 3.4, hop: 0 },
  plane: { max: 46, acc: 10, turn: 2, grip: 6, mass: 1.8, r: 3.6, hop: 0 },
  van: { max: 20, acc: 12, turn: 1.8, grip: 7, mass: 3, r: 3.2, hop: 0 },
};
function wheel(parent, x, y, z, r, w, tire = 0x5b5470) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const t = ink(mesh(cyl(r, r, w, 18), mat(tire), 0, 0, 0, g), .05); t.rotation.z = Math.PI / 2;
  const h = mesh(cyl(r * .5, r * .5, w + .02, 12), mat(0xffffff), 0, 0, 0, g); h.rotation.z = Math.PI / 2;
  return g;
}
export function makeVehicle(type, color, mode = 'parked') {
  const g = new THREE.Group(), tilt = new THREE.Group(); g.add(tilt);
  const bodyMat = paintMat(umat(color, { shine: 90, spec: 0x555555 }));
  const wheels = []; const glass = mat(0xbfe6ff); const lights = [];
  let seat = null;
  let air = null;
  if (FT[type]) { air = buildAircraft(type, tilt, bodyMat); }
  else { const kr = buildKenney(type, tilt, bodyMat, vcMat(), (G.vehicles.length * .6180339887) % 1); if (kr) buildVehicle(type, new THREE.Group(), bodyMat); /* same random draws as before, so the seeded town stays the same */ const r = kr || buildVehicle(type, tilt, bodyMat); wheels.push(...r.wheels); lights.push(...r.lights); seat = r.seat || null; var dims = r.dims, model = r.model; }
  const st = VT[type];
  const v = { type, st, g, tilt, bodyMat, wheels, lights, seat, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, onGround: true, mode, r: st.r, mass: st.mass, baseColor: color, spin: 0, honkCd: 0, lastGh: 0, squash: 0 };
  if (dims) { v.dims = dims; v.model = model; }
  if (air) Object.assign(v, { fly: true, rotors: air.rotors || [], tail: air.tail || null, prop: air.prop || null, spinUp: 0 });
  mergeStatic(tilt, new Set([...wheels, ...lights, ...(air?.rotors || []), ...(air?.tail ? [air.tail] : []), ...(air?.prop ? [air.prop] : [])]), bodyMat);
  for (const w of wheels) w.traverse(o => { if (o.isMesh) { o.castShadow = false; o.userData.sh = 1; } });
  buildFar(v);
  G.scene.add(g); G.vehicles.push(v); return v;
}
// fewer draw calls: a vehicle's fixed parts are baked into one vertex-coloured mesh (the painted body
// stays separate so paint jobs still work), and each wheel becomes a single piece
let VC = null;
// far away a vehicle is one merged, vertex-coloured mesh: one draw call instead of six or seven
const _inv = new THREE.Matrix4(), _mm = new THREE.Matrix4();
function buildFar(v) {
  if (v.farM) { v.tilt.remove(v.farM); v.farM.geometry.dispose(); }
  v.tilt.updateMatrixWorld(true); _inv.copy(v.tilt.matrixWorld).invert();
  const geos = [], parts = v.lodParts || [...v.tilt.children];
  v.tilt.traverse(o => {
    if (!o.isMesh || o === v.farM || !o.material || o.material.transparent || o.material.isMeshBasicMaterial || Array.isArray(o.material)) return;
    if (G.player && o === G.player.g) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aK'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.aK) addKind(g, partKind(o.material));
    if (g.attributes.color && o.material === v.bodyMat) { const C = g.attributes.color, c = v.bodyMat.color; for (let i = 0; i < C.count; i++) C.setXYZ(i, C.getX(i) * c.r, C.getY(i) * c.g, C.getZ(i) * c.b); }
    if (!g.attributes.color || !o.material.vertexColors) { const c = o.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    geos.push(g.applyMatrix4(_mm.multiplyMatrices(_inv, o.matrixWorld)));
  });
  if (!geos.length) return;
  v.lodParts = parts; v.farM = new THREE.Mesh(mergeGeometries(geos), vcMat()); v.farM.visible = false; v.farM.castShadow = false; v.farM.userData.sh = 1; v.tilt.add(v.farM);
  v.farCol = v.bodyMat.color.getHex();
}
export function vehicleLod(v, far) {
  if (!v.farM || v.lod === far) return;
  if (far && v.farCol !== v.bodyMat.color.getHex()) buildFar(v);
  v.lod = far; for (const o of v.lodParts) o.visible = !far; v.farM.visible = far;
}
function vcMat() { if (!VC) { VC = partsMat(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD })); } return VC; }
function bake(list, parentInv) {
  const geos = [];
  for (const m of list) {
    const g2 = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const k of Object.keys(g2.attributes)) if (!['position', 'normal'].includes(k)) g2.deleteAttribute(k);
    const c = m.material.color.clone(); if (m.material.emissive) c.add(m.material.emissive.clone().multiplyScalar(m.material.emissiveIntensity ?? 1));
    const n = g2.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g2.setAttribute('color', new THREE.BufferAttribute(col, 3)); addKind(g2, partKind(m.material)); m.updateMatrix(); geos.push(g2.applyMatrix4(m.matrix));
  }
  return mergeGeometries(geos);
}
function mergeStatic(root, keep, bodyMat) {
  const rest = [], body = [];
  for (const m of [...root.children]) { if (!m.isMesh || keep.has(m) || m.children.length || Array.isArray(m.material) || !m.material.color) continue; (m.material === bodyMat ? body : rest).push(m); }
  if (rest.length > 1) { const g = bake(rest); if (g) { rest.forEach(m => root.remove(m)); root.add(new THREE.Mesh(g, vcMat())); } }
  if (body.length > 1) { const geos = body.map(m => { m.updateMatrix(); const g2 = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g2.attributes)) if (!['position', 'normal'].includes(k)) g2.deleteAttribute(k); return g2.applyMatrix4(m.matrix); }); const g = mergeGeometries(geos); if (g) { body.forEach(m => root.remove(m)); root.add(new THREE.Mesh(g, bodyMat)); } }
  for (const w of keep) { if (w.isMesh || !w.children) continue; const parts = w.children.filter(m => m.isMesh && !m.children.length && m.material.color); if (parts.length > 1) { const g = bake(parts); if (g) { parts.forEach(m => w.remove(m)); w.add(new THREE.Mesh(g, vcMat())); } } }
}
export function placeVehicle(v, x, z, yaw) { v.x = x; v.z = z; v.yaw = yaw; v.y = heightAt(x, z); v.g.position.set(x, v.y, z); v.g.rotation.y = yaw; }

// arcade physics. inp: {throttle, steer, drift, hop}
export function driveVehicle(v, inp, dt) {
  if (v.held) return;
  let icy = false;
  if (v.frozen > 0) { v.frozen -= dt; inp = {}; icy = true; if (v.frozen <= 0 && v.ice) { v.g.remove(v.ice); v.ice = null; burst(v.x, v.y + 1, v.z, 16, [0xffffff, 0x9fe8ff], 4, .22, .6); SFX.pop(); } }
  const wet = G.puddleAt?.(v.x, v.z);
  if (v.gooT > 0) { v.gooT -= dt; if (!v.gooM) { v.gooM = ink(mesh(sph(1, 12), mat(0x6fdc3a, { emissive: 0x1d4a0a }), 0, .2, 0, v.g), .05); v.gooM.scale.set(v.r * 1.1, .3, v.r * 1.6); } v.gooM.visible = true; if (Math.random() < dt * 6) particle(v.x + rand(-1, 1), .4, v.z + rand(-1, 1), 0, 2, 0, 0x6fdc3a, .2, .6, 6); }
  else if (v.gooM?.visible) v.gooM.visible = false;
  if (v.bubble) { // floating in a bubble
    v.st2 = (v.st2 || 0) + dt; v.y = lerp(v.y, v.by + 4.5 + Math.sin(v.st2 * 2.5) * .4, dt * 2); v.yaw += dt * .8; v.vx *= .95; v.vz *= .95;
    v.x += v.vx * dt; v.z += v.vz * dt;
    if (v.st2 > 4.2) { v.g.remove(v.bubble); v.bubble = null; burst(v.x, v.y + 1, v.z, 14, 0xe6f4ff, 4, .2, .6, 4); SFX.pop(); v.onGround = false; v.vy = 0; }
    return;
  }
  const st = v.st, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
  let fwd = v.vx * fx + v.vz * fz, lx = v.vx - fx * fwd, lz = v.vz - fz * fwd;
  const inPond = inWater(v.x, v.z);
  if (v.onGround) {
    const t = inp.throttle || 0;
    const pf = fwd;
    if (t > 0) fwd += t * st.acc * dt * (fwd < 0 ? 3 : 1.3) * (fwd < 7 ? 1.5 : 1) * Math.pow(Math.max(0, 1 - Math.max(0, fwd) / st.max), .55);
    else if (t < 0) fwd += t * st.acc * dt * (fwd > 1 ? 3.4 : .8);
    else fwd *= Math.exp((icy ? -.1 : -1.9) * dt); // let go of the pedal and the car slows like it has an engine
    v.accL = lerp(v.accL || 0, (fwd - pf) / Math.max(dt, 1e-3), Math.min(1, dt * 10));
    if (t < 0 && pf > 9 && v.mode === 'player' && (v.type === 'car' || v.type === 'cop' || v.type === 'truck') && Math.random() < dt * 30) skidAt(v);
    fwd = clamp(fwd, -st.max * .4, st.max * (inPond ? .35 : 1)); if (v.gooT > 0) fwd = clamp(fwd * Math.exp(-4 * dt), -3, 3);
    if (inPond) { fwd *= Math.exp(-1.5 * dt); if (Math.abs(fwd) > 2 && Math.random() < dt * 20) particle(v.x + rand(-1, 1), .3, v.z + rand(-1, 1), rand(-2, 2), rand(3, 6), rand(-2, 2), PAL.water, .25, .7); }
    const grip = icy ? .05 : (inp.drift ? st.grip * .3 : st.grip) * (wet ? .3 : 1), k = Math.exp(-grip * dt); lx *= k; lz *= k;
    if (wet && Math.abs(fwd) > 5 && Math.random() < dt * 30) particle(v.x + rand(-1, 1), .3, v.z + rand(-1, 1), rand(-3, 3), rand(2, 5), rand(-3, 3), 0xbfe9ff, .2, .5);
    if (icy) fwd *= Math.exp(-.1 * dt);
    if (inp.drift && Math.hypot(lx, lz) > 4 && Math.random() < dt * 25) particle(v.x - fx * v.r, .2, v.z - fz * v.r, rand(-1, 1), rand(.5, 1.5), rand(-1, 1), 0xf4eef9, .35, .6, -1, 1);
    v.steerIn = lerp(v.steerIn || 0, inp.steer || 0, Math.min(1, dt * 16));
    const sens = 1 - .55 * clamp(Math.abs(fwd) / st.max, 0, 1); // calmer steering at speed
    const steer = v.steerIn * st.turn * sens * clamp(fwd / 4, -1, 1) * (inp.drift ? 1.45 : 1);
    v.yawV = lerp(v.yawV || 0, steer, Math.min(1, dt * 12)); v.yaw -= v.yawV * dt; v.steerVis = v.steerIn * clamp(Math.abs(fwd) / 6, 0, 1);
    if (Math.hypot(lx, lz) > 5.5 && Math.random() < dt * 40) skidAt(v);
    if (v.spin > 0) { v.spin -= dt; v.yaw += dt * 9; }
    if (inp.hop && st.hop) { v.vy = st.hop; v.onGround = false; v.squash = .2; SFX.jump(); burst(v.x, .3, v.z, 8, 0xf4eef6, 3, .3, .5, 2); }
  } else { v.yaw -= (inp.steer || 0) * dt * 1.2; }
  const nfx = Math.sin(v.yaw), nfz = Math.cos(v.yaw);
  v.vx = nfx * fwd + lx; v.vz = nfz * fwd + lz;
  v.x += v.vx * dt; v.z += v.vz * dt;
  if (v.z > 241 && !v.fly) { v.z = 241; v.vz = Math.min(0, v.vz) - 2; if (v.mode === 'player' && G.t > (v.splT || 0)) { v.splT = G.t + 1; burst(v.x, .2, v.z + 1, 12, [0xffffff, 0xbfe9ff], 4, .3, .6, 9); G.speak?.('narrator', 'Cars can\'t swim! Hop out to go in the water.', 1); } }
  const gh = heightAt(v.x, v.z);
  if (v.onGround) {
    if (gh < v.y - .25 && v.lastVy > 3.5) { v.onGround = false; v.vy = v.lastVy * 1.05; } // only real ramps throw you in the air
    else { v.lastVy = (gh - v.y) / Math.max(dt, .001); v.y = gh; }
  }
  if (!v.onGround) {
    v.vy -= 26 * dt; v.y += v.vy * dt; v.airT = (v.airT || 0) + dt;
    if (v.y <= gh) { v.y = gh; v.bV = (v.bV || 0) + Math.min(0, v.vy) * .09; if (v.vy < -7) { v.vy *= -.25; v.squash = .25; SFX.bonk(); burst(v.x, gh + .2, v.z, 8, 0xf4eef6, 3, .3, .6); } else { v.vy = 0; v.onGround = true; v.lastVy = 0; } if (v.airT > .5 && v.mode === 'player') G.onLand?.(v.airT); v.airT = 0; }
  }
  const hit = collideWorld(v, v.r, v.y);
  if (hit) {
    const vn = v.vx * hit.x + v.vz * hit.z;
    if (vn < 0) { v.vx -= 1.4 * vn * hit.x; v.vz -= 1.4 * vn * hit.z; if (vn < -8) { SFX.bonk(); noise(.25, .35, 500); v.squash = .2; v.bV = (v.bV || 0) - vn * .06; v.rV = (v.rV || 0) + (Math.random() - .5) * -vn * .08; if (v.mode === 'player') { G.shake = Math.min(.7, -vn * .035); if (vn < -14) G.hitStop = Math.max(G.hitStop || 0, .06); } burst(v.x + hit.x * -v.r, v.y + 1, v.z + hit.z * -v.r, 6, PAL.gold, 3, .15, .5); } }
  }
  v.fwd = fwd;
}
let skidM = null, skidI = 0; const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sv = new THREE.Vector3(), _ss = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
G.skidInfo = () => skidM ? skidM.count : -1; G.skidAtT = v => skidAt(v);
function skidAt(v) {
  if (v.type === 'bike') return;
  if (!skidM) { skidM = new THREE.InstancedMesh(new THREE.PlaneGeometry(.34, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2b2533, transparent: true, opacity: .32, depthWrite: false }), 600); skidM.count = 0; skidM.frustumCulled = false; skidM.renderOrder = 1; G.scene.add(skidM); }
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = fz, rz = -fx, back = v.type === 'moto' ? 1.2 : 1.7, w = v.type === 'moto' ? 0 : (v.type === 'truck' ? 1.1 : .95);
  _sq.setFromAxisAngle(_up, Math.atan2(v.vx, v.vz));
  for (const s of w ? [-1, 1] : [0]) { _sm.compose(_sv.set(v.x - fx * back + rx * w * s, heightAt(v.x, v.z) + .035, v.z - fz * back + rz * w * s), _sq, _ss); skidM.setMatrixAt(skidI, _sm); skidI = (skidI + 1) % 600; skidM.count = Math.max(skidM.count, skidI); }
  skidM.instanceMatrix.needsUpdate = true;
  if (v.mode === 'player') for (let k = 0; k < 2; k++) particle(v.x - fx * back + rx * w * (k ? 1 : -1), heightAt(v.x, v.z) + .3, v.z - fz * back + rz * w * (k ? 1 : -1), -v.vx * .08 + rand(-.6, .6), rand(.6, 1.6), -v.vz * .08 + rand(-.6, .6), 0xeeeaf2, rand(.35, .6), .9, -1.2, 1.5);
  if (v.mode === 'player' && G.t > (v.squealT || 0)) { v.squealT = G.t + .35; noise(.3, .05, 2400); }
}
export function poseVehicle(v, dt) {
  if (v.fly) { poseFly(v, dt); return; }
  if (v.phys && v.pq) { G.poseFlying(v); if (v.g.visible) shadow(v.x, v.z, v.r * .75, null, 1.7, v.yaw); return; }
  v.g.position.set(v.x, v.y, v.z); v.g.rotation.y = v.yaw;
  const two = v.type === 'moto' || v.type === 'bike', sp = v.fwd || 0;
  const roll = two ? clamp(-(v.yawV || 0) * sp * .035, -.55, .55) : clamp((v.yawV || 0) * sp * .007, -.08, .08);
  const pitch = v.onGround ? clamp(-(v.accL || 0) * .006, -.07, .06) * (two ? .4 : 1) : clamp(-v.vy * .03, -.4, .4);
  // springs: the body lags behind the wheels, so it feels heavy
  const dk = Math.min(dt, .04);
  v.pV = (v.pV || 0) + ((pitch - (v.pS || 0)) * 190 - (v.pV || 0) * 19) * dk; v.pS = (v.pS || 0) + v.pV * dk;
  v.rV = (v.rV || 0) + ((roll - (v.rS || 0)) * 180 - (v.rV || 0) * 18) * dk; v.rS = (v.rS || 0) + v.rV * dk;
  v.bV = (v.bV || 0) + ((0 - (v.bS || 0)) * 220 - (v.bV || 0) * 20) * dk; v.bS = (v.bS || 0) + v.bV * dk;
  v.tilt.position.y = clamp(v.bS, -.35, .35) + (v.lift || 0);
  if (v.rollT > 0) { v.rollT -= dt; v.rollA = (v.rollA || 0) + dt / .55 * Math.PI * 2 * (v.rollDir || 1); v.tilt.rotation.z = v.rollA; if (v.rollT <= 0) { v.rollA = 0; v.tilt.rotation.z = 0; if (v.mode === 'player') G.onRoll?.(v); } }
  else v.tilt.rotation.z = v.rS; v.tilt.rotation.x = v.onGround ? v.pS : lerp(v.tilt.rotation.x, pitch, Math.min(1, dt * 5));
  // follow the hills: tip the body to the slope under it
  if (v.onGround) { const L = Math.max(1.2, v.r * .7), fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); const hf = heightAt(v.x + fx * L, v.z + fz * L), hb = heightAt(v.x - fx * L, v.z - fz * L), hr = heightAt(v.x + fz * .9, v.z - fx * .9), hl = heightAt(v.x - fz * .9, v.z + fx * .9);
    v.gP = lerp(v.gP || 0, -Math.atan2(hf - hb, 2 * L), Math.min(1, dt * 10)); v.gR = lerp(v.gR || 0, two ? 0 : Math.atan2(hr - hl, 1.8) * .8, Math.min(1, dt * 10)); }
  else { v.gP = lerp(v.gP || 0, 0, Math.min(1, dt * 2)); v.gR = lerp(v.gR || 0, 0, Math.min(1, dt * 2)); }
  if (!(v.rollT > 0)) { v.tilt.rotation.x += v.gP || 0; v.tilt.rotation.z += v.gR || 0; }
  v.squash = Math.max(0, (v.squash || 0) - dt); const sq = 1 - Math.sin(v.squash / .25 * Math.PI) * .15; v.tilt.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  for (const w of v.wheels) w.rotation.x += (v.fwd || 0) * dt / .45;
  if (v.lights.length) { const on = (G.t * 4 | 0) % 2; v.lights[0].material.emissive.setHex(on ? 0xff2050 : 0); v.lights[1].material.emissive.setHex(on ? 0 : 0x2050ff); }
  if (v.g.visible) shadow(v.x, v.z, v.r * .62, null, 1.9, v.yaw);
}
export function bubbleVehicle(v) {
  if (v.bubble || v.mode === 'player') return;
  v.by = v.y; v.st2 = 0; v.bubble = mesh(sph(v.r * 1.4, 22), mat(0xe6f4ff, { transparent: true, opacity: .3, shine: 150, spec: 0xffffff }), 0, 1, 0, v.g); SFX.blow();
}

// ---- vehicle vs vehicle / critter / prop ----
export function vehicleContacts(dt) {
  const V = G.vehicles;
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
    const a = V[i], b = V[j]; if (a.bubble || b.bubble || a.held || b.held || a.phys || b.phys || !a.g.visible || !b.g.visible) continue;
    if (Math.abs(a.y - b.y) > 2.5) continue;
    const dx = b.x - a.x, dz = b.z - a.z, rr = a.r + b.r; if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const d = Math.hypot(dx, dz); if (d >= rr || d === 0) continue;
    const nx = dx / d, nz = dz / d, pen = rr - d;
    const ma = a.mode === 'traffic' ? 50 : a.mass, mb = b.mode === 'traffic' ? 50 : b.mass, ta = mb / (ma + mb), tb = ma / (ma + mb);
    a.x -= nx * pen * ta; a.z -= nz * pen * ta; b.x += nx * pen * tb; b.z += nz * pen * tb;
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rv < 0) {
      const imp = -1.5 * rv / (1 / ma + 1 / mb);
      a.vx -= imp / ma * nx; a.vz -= imp / ma * nz; b.vx += imp / mb * nx; b.vz += imp / mb * nz;
      if (-rv > 6) { SFX.bonk(); burst((a.x + b.x) / 2, 1.2, (a.z + b.z) / 2, 6, PAL.gold, 3, .15, .5); G.onCrash?.(a, b, -rv); }
    }
  }
  for (const v of V) {
    if (v.bubble || v.held || !v.g.visible) continue;
    const sp = Math.hypot(v.vx, v.vz);
    for (const c of G.critters) {
      if (c.dead || c.state === 'ride' || c.state === 'tumble' || c.state === 'bubble' || c.state === 'fly' || c.state === 'held' || !c.g.visible) continue;
      if (c.y > v.y + 2.2 || v.y > c.y + 1.6) continue;
      const dx = c.x - v.x, dz = c.z - v.z, rr = v.r + c.r; if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      const d = Math.hypot(dx, dz); if (d >= rr) continue;
      const nx = dx / (d || 1), nz = dz / (d || 1);
      if (sp > 3.5) {
        knock(c, v.vx * .7 + nx * 3, 4 + sp * .22, v.vz * .7 + nz * 3, 1);
        v.vx *= .93; v.vz *= .93; G.onBump?.(v, c);
      } else { c.x = v.x + nx * rr; c.z = v.z + nz * rr; if (c.kind === 'ped' && v.mode === 'player' && sp > .5 && !(c.excT > G.t)) { c.excT = G.t + 8; say(c, pick(['Excuse me!', 'Beep beep yourself!', 'Watch my toes!']), 1.2); } }
    }
    for (const p of G.props) {
      if (p.gone || p.held || p.attachedTo || p.y > v.y + 2.5) continue;
      const dx = p.x - v.x, dz = p.z - v.z, rr = v.r + p.r; if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      const d = Math.hypot(dx, dz); if (d >= rr) continue;
      const nx = dx / (d || 1), nz = dz / (d || 1);
      if (p.goo > 0 && !p.attachedTo && (v.stuckN || 0) < 6) { p.attachedTo = v; v.stuckN = (v.stuckN || 0) + 1; v.tilt.updateWorldMatrix(true, false); const lp = v.tilt.worldToLocal(new THREE.Vector3(p.x, p.y, p.z)); v.tilt.add(p.g); p.g.position.copy(lp); SFX.splat(); G.popText?.(p.x, p.y + 1, p.z, 'GOTCHA', '#6fdc3a'); continue; }
      if (p.kind === 'peel') { if (sp > 3) { p.gone = true; p.g.visible = false; v.spin = .8; SFX.slip(); if (v.mode === 'cop') say(v, 'Whoooa!', 1.2); } continue; }
      p.x = v.x + nx * rr; p.z = v.z + nz * rr;
      const k = 1 / p.mass;
      p.vx = v.vx * (1 + .3 * k) + nx * (2 + sp * .3) ; p.vz = v.vz * (1 + .3 * k) + nz * (2 + sp * .3); p.vy = Math.min(14, 2 + sp * .35 * k);
      p.avx = rand(-10, 10); p.avz = rand(-10, 10); p.sleep = false;
      v.vx *= 1 - .04 * p.mass; v.vz *= 1 - .04 * p.mass;
      if (p.kind === 'crate' && sp > 15) breakProp(p); else if (p.kind === 'melon' && sp > 8) breakProp(p);
      wakeAround(p); if (sp > 4) { SFX.bonk(); G.onPropHit?.(p, v); }
    }
  }
}

// ======================= props =======================
function wakeAround(p) { for (const o of G.props) if (o.sleep && !o.gone && Math.abs(o.x - p.x) < 2.6 && Math.abs(o.z - p.z) < 2.6) o.sleep = false; }
export function addProp(kind, x, z, y0 = null) {
  const g = new THREE.Group(); let r = .4, h = .4, mass = 1, bounce = .35;
  if (kind === 'cone') { mesh(cone(.32, .8, 14), mat(0xff9f7a), 0, .4, 0, g); mesh(cyl(.2, .26, .14, 14), mat(0xffffff), 0, .35, 0, g); mesh(rbox(.7, .08, .7, .03), mat(0xff9f7a), 0, .04, 0, g); r = .35; h = 0; mass = .4; }
  else if (kind === 'crate') { mesh(rbox(1, 1, 1, .12), mat(0xe8c39a, { shine: 20 }), 0, 0, 0, g); r = .55; h = .5; mass = 1.2; }
  else if (kind === 'bin') { mesh(cyl(.42, .36, 1, 14), mat(0x9fd8c8), 0, .5, 0, g); mesh(cyl(.46, .46, .14, 14), mat(0x7fc4b0), 0, 1.03, 0, g); r = .45; h = 0; mass = 1; }
  else if (kind === 'hydrant') { mesh(cyl(.22, .26, .7, 12), mat(0xff7a8a), 0, .35, 0, g); mesh(sph(.24, 12), mat(0xff7a8a), 0, .72, 0, g); mesh(cyl(.08, .08, .6, 8), mat(0xff7a8a), 0, .45, 0, g).rotation.z = Math.PI / 2; r = .3; h = 0; mass = 2.5; }
  else if (kind === 'mailbox') { mesh(cyl(.06, .06, 1, 8), mat(PAL.dark), 0, .5, 0, g); mesh(rbox(.45, .4, .7, .18), mat(0x7aa7ff), 0, 1.1, 0, g); r = .35; h = 0; mass = .8; }
  else if (kind === 'ball') { const b = mesh(sph(.55, 18), new THREE.MeshToonMaterial({ map: ballTex(), gradientMap: GRAD }), 0, 0, 0, g); r = .55; h = .55; mass = .25; bounce = .8; }
  else if (kind === 'melon') { mesh(sph(.38, 14), mat(0x7fd88f), 0, 0, 0, g).scale.set(1, .9, 1.25); r = .4; h = .35; mass = .6; }
  else if (kind === 'orange') { mesh(sph(.18, 10), mat(0xffb347), 0, 0, 0, g); r = .2; h = .18; mass = .2; bounce = .5; }
  else if (kind === 'tire') { mesh(tor(.36, .16), mat(PAL.dark, { shine: 20 }), 0, 0, 0, g).rotation.x = Math.PI / 2; r = .5; h = .16; mass = .6; bounce = .6; }
  else if (kind === 'bouncy') { const c = pick([0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff, 0xff8f45]); mesh(sph(.6, 14), mat(c), 0, 0, 0, g); mesh(tor(.6, .09), mat(0xffffff), 0, 0, 0, g); r = .6; h = .6; mass = .5; bounce = .9; }
  else if (kind === 'pin') { mesh(cap(.42, 1.4), mat(0xffffff), 0, 1.13, 0, g); mesh(tor(.36, .1), mat(0xff4f6b), 0, 1.7, 0, g).rotation.x = Math.PI / 2; mesh(sph(.34, 12), mat(0xffffff), 0, 2.2, 0, g); r = .6; h = 0; mass = .5; bounce = .3; }
  else if (kind === 'bball') { mesh(sph(1.6, 22), mat(0x8e5bff), 0, 0, 0, g); for (const [a, b] of [[.4, .5], [-.1, .7], [.2, .1]]) mesh(sph(.22, 8), mat(0x2b2140), Math.sin(a) * 1.5, b * 1.4, Math.cos(a) * 1.5, g); r = 1.6; h = 1.6; mass = 3; bounce = .2; }
  else if (kind === 'peel') { for (let i = 0; i < 4; i++) { const p = mesh(cap(.07, .35), mat(0xffe066), Math.cos(i * 1.57) * .18, .06, Math.sin(i * 1.57) * .18, g); p.rotation.set(Math.PI / 2, 0, i * 1.57); } r = .45; h = 0; mass = .1; }
  if (kind === 'bench') { mesh(rbox(3.4, .3, 1.1, .12), mat(0x9a5b3c), 0, .65, 0, g); mesh(rbox(3.4, 1, .22, .1), mat(0x9a5b3c), 0, 1.2, -.48, g); for (const s of [-1, 1]) mesh(rbox(.22, .65, 1, .08), mat(0x5b4f7a), s * 1.4, .32, 0, g); r = .9; h = 0; mass = 3; }
  g.children.forEach(m => { if (m.isMesh && kind !== 'peel') ink(m, .05); });
  const y = y0 ?? heightAt(x, z) + h;
  g.position.set(x, y, z); G.scene.add(g);
  const p = { kind, g, x, y, z, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, r, h, mass, bounce, sleep: true, hx: x, hz: z, hy: y, gone: false, isProp: true, upright: !!UPRIGHT[kind] };
  if (kind === 'peel') G.peels.push(p);
  G.props.push(p); return p;
}
let BT = null; function ballTex() { return BT ??= canvasTex(256, 128, (x) => { const c = ['#ff8fb8', '#fff', '#8fd6ff', '#fff', '#ffe066', '#fff']; c.forEach((k, i) => { x.fillStyle = k; x.fillRect(i * 256 / 6, 0, 256 / 6 + 1, 128); }); }); }
const UPRIGHT = { cone: 1, bin: 1, hydrant: 1, mailbox: 1, bench: 1, pin: 1 };
let boingCd = 0;
export function breakProp(p) {
  if (p.gone) return; p.gone = true; p.g.visible = false; G.chaos?.('CRASH');
  if (p.kind === 'crate') { for (let i = 0; i < 14; i++) particle(p.x, p.y + .4, p.z, rand(-6, 6), rand(3, 9), rand(-6, 6), pick([0xe8b98a, 0xc98d5e, 0xf5d3a8]), rand(.15, .32), 1.4, 20); SFX.bonk(); noise(.2, .2, 900); G.popText?.(p.x, p.y + 1.5, p.z, 'CRASH!', '#ff8f45'); }
  else if (p.kind === 'melon') { burst(p.x, p.y + .3, p.z, 18, [0xff6b7a, 0x4fd66a, 0xff9fb0, 0x2b2140], 5, .22, 1); SFX.splat(); G.popText?.(p.x, p.y + 1.5, p.z, 'SPLAT!', '#ff4f6b'); G.onSmash?.(p); }
}
export function updateProps(dt) {
  const P = G.props;
  for (const p of P) {
    if (p.gone || p.attachedTo) { if (p.attachedTo && !p.gone) { p.attachedTo.tilt.updateWorldMatrix(true, false); const w = new THREE.Vector3(); p.g.getWorldPosition(w); p.x = w.x; p.y = w.y; p.z = w.z; } continue; }
    if (p.goo > 0) p.goo -= dt;
    if (p.spray > 0) {
      p.spray -= dt; for (let i = 0; i < 3; i++) particle(p.hx + rand(-.1, .1), .8, p.hz + rand(-.1, .1), rand(-1.5, 1.5), rand(11, 16), rand(-1.5, 1.5), PAL.water, .24, 1.3, 14);
      for (const c of G.critters) { const d = Math.hypot(c.x - p.hx, c.z - p.hz); if (d < 1.4 && c.state !== 'tumble' && c.state !== 'ride') { knock(c, rand(-2, 2), 17, rand(-2, 2), 1.3, true); G.popText?.(c.x, c.y + 3, c.z, 'GEYSER!', '#3fb8ff'); } else if (c.kind === 'ped' && d < 3 && c.soak <= 0) { c.soak = 3; say(c, line('soak'), 1.6); } }
      for (const q of P) if (q !== p && !q.gone && Math.hypot(q.x - p.hx, q.z - p.hz) < 1.3) { q.vy = 15 / Math.max(.5, q.mass); q.sleep = false; }
    }
    if (p.held) continue;
    if (p.floatT > 0) {
      p.floatT -= dt; p.y = lerp(p.y, p.floatY + 4.5 + Math.sin(G.t * 3) * .4, dt * 2); p.g.rotation.y += dt; p.g.position.set(p.x, p.y, p.z);
      if (p.floatT <= 0) { if (p.bubbleMesh) { p.g.remove(p.bubbleMesh); p.bubbleMesh = null; } burst(p.x, p.y, p.z, 10, 0xdff3ff, 3, .15, .5, 3); SFX.pop(); p.vy = 0; p.sleep = false; }
      continue;
    }
    if (p.life !== undefined) { p.life -= dt; if (p.life <= 0) { p.gone = true; p.g.visible = false; p.dead = true; continue; } }
    if (p.sleep) continue;
    p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const sp = Math.hypot(p.vx, p.vz);
    const hit = collideWorld(p, p.r, p.y);
    if (hit) { const vn = p.vx * hit.x + p.vz * hit.z; if (vn < 0) { p.vx -= (1 + p.bounce) * vn * hit.x; p.vz -= (1 + p.bounce) * vn * hit.z; if (vn < -14 && (p.kind === 'crate' || p.kind === 'melon')) { breakProp(p); continue; } if (vn < -6 && p.kind === 'bouncy' && G.t > boingCd) { boingCd = G.t + .12; SFX.boing(); } } }
    const up = UPRIGHT[p.kind];
    const gh = heightAt(p.x, p.z) + (up ? 0 : p.h);
    if (p.y <= gh) {
      if (p.vy < -10 && (p.kind === 'melon' || (p.kind === 'crate' && p.vy < -16))) { breakProp(p); continue; }
      if (p.vy < -5 && p.kind === 'bouncy' && G.t > boingCd) { boingCd = G.t + .12; tone(rand(250, 450), .15, 'sine', .08, rand(600, 900)); }
      if (p.kind === 'bin' && !p.spilled && sp > 3) { p.spilled = true; burst(p.x, p.y + .6, p.z, 12, [0x9a5b3c, 0xffffff, 0x7bdc5c, 0xffd23f, 0x8e7dff], 4, .2, 1.4, 14); }
      p.y = gh; p.vy = Math.abs(p.vy) > 2 ? -p.vy * p.bounce : 0;
      const fr = p.icy > 0 ? .15 : p.kind === 'ball' || p.kind === 'bouncy' || p.kind === 'bball' ? .6 : 3;
      const k = Math.exp(-fr * dt); p.vx *= k; p.vz *= k; p.avx *= Math.exp(-3 * dt); p.avz *= Math.exp(-3 * dt);
    }
    if (p.icy > 0) { p.icy -= dt; if (Math.random() < dt * 6) particle(p.x, p.y + .3, p.z, 0, 1, 0, 0xffffff, .1, .5, 0); }
    // bump into other props (3D spheres; lets stacks topple and chains happen)
    const pcy = p.y + (up ? p.r : 0);
    for (const q of P) {
      if (q === p || q.gone || q.held || q.floatT > 0 || p.mine && q.mine && (G.t - p.born < 1.2 || G.t - q.born < 1.2)) continue;
      const dx = q.x - p.x, dz = q.z - p.z, rr = p.r + q.r; if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      const dy = q.y + (UPRIGHT[q.kind] ? q.r : 0) - pcy, d = Math.hypot(dx, dy, dz); if (d >= rr || d === 0) continue;
      const nx = dx / d, ny = dy / d, nz = dz / d, pen = rr - d;
      const rv = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny + (q.vz - p.vz) * nz;
      if (q.sleep && rv > -1.5) { p.x -= nx * pen; p.y -= ny * pen; p.z -= nz * pen; if (ny < -.5 && p.vy < 0) p.vy = 0; continue; }
      q.sleep = false;
      const ma = p.mass, mb = q.mass, ta = mb / (ma + mb), tb = ma / (ma + mb);
      p.x -= nx * pen * ta; p.y -= ny * pen * ta; p.z -= nz * pen * ta; q.x += nx * pen * tb; q.y += ny * pen * tb; q.z += nz * pen * tb;
      if (rv < 0) {
        const j = -1.35 * rv / (1 / ma + 1 / mb);
        p.vx -= j / ma * nx; p.vy -= j / ma * ny; p.vz -= j / ma * nz; q.vx += j / mb * nx; q.vy += j / mb * ny; q.vz += j / mb * nz;
        q.avx += rand(-6, 6); q.avz += rand(-6, 6);
        if (-rv > 4) for (const o of P) if (o.sleep && !o.gone && Math.abs(o.x - q.x) < 2.6 && Math.abs(o.z - q.z) < 2.6) o.sleep = false;
        if (-rv > 7) SFX.bonk();
        if (-rv > 13) { if (q.kind === 'crate' || q.kind === 'melon') breakProp(q); if (p.kind === 'crate' || p.kind === 'melon') { breakProp(p); break; } }
      }
    }
    if (p.gone) continue;
    // knock people over with flying stuff
    if (sp > 6 && p.mass > .15) for (const c of G.critters) {
      if (c.state === 'tumble' || c.state === 'ride' || c.state === 'held' || c.dead || !c.g.visible) continue;
      const dx = c.x - p.x, dz = c.z - p.z, rr = p.r + c.r; if (Math.abs(dx) > rr || Math.abs(dz) > rr || Math.abs(c.y + .9 - p.y) > 1.8) continue;
      if (p.goo > 0) { G.glue?.(c, 4); p.vx *= .2; p.vz *= .2; continue; }
      (G.launch || knock)(c, p.vx * .7, 5 + sp * .15, p.vz * .7, 1); p.vx *= -.3; p.vz *= -.3;
      G.popText?.(c.x, c.y + 2.2, c.z, pick(['POW!', 'BONK!', 'BOINK!']), '#ff4f8b'); if (c.kind === 'ped') say(c, line('hit'), 1.2);
    }
    p.g.rotation.x += p.avx * dt; p.g.rotation.z += p.avz * dt;
    // settle to sleep
    if (sp < .25 && Math.abs(p.vy) < .6) { p.still = (p.still || 0) + dt; if (p.still > .6) {
      if (up) { const rx = Math.round(p.g.rotation.x / (Math.PI / 2)) * Math.PI / 2, rz = Math.round(p.g.rotation.z / (Math.PI / 2)) * Math.PI / 2; p.g.rotation.x = rx; p.g.rotation.z = rz; if ((Math.abs(Math.sin(rx)) > .5 || Math.abs(Math.sin(rz)) > .5) && p.y <= gh + .05) p.y = gh + p.r * .8; }
      p.sleep = true; p.still = 0; p.vx = p.vz = p.vy = 0; } } else p.still = 0;
    p.g.position.set(p.x, p.y, p.z);
  }
  for (const p of P) if (!p.gone && p.g.visible && p.kind !== 'peel' && !p.far) shadow(p.x, p.z, p.r * .9);
  for (let i = P.length - 1; i >= 0; i--) if (P[i].dead) { G.scene.remove(P[i].g); P.splice(i, 1); }
}

G.resumeCritter = resumeCritter;
