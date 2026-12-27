// Step inside: every house, shop, apartment and landmark door leads to a themed room with things to do.
// Rooms are built on demand in a quiet spot far off the map, then torn down when you leave.
import { G, THREE, CFG, PAL, GRAD, celPatch, mat, rbox, sph, cyl, cone, mesh, canvasTex, rand, pick, clamp, say, toast, addCoins, burst, particle, SFX, tone } from './core.js';
import { spawnPed, spawnAnimal, addProp, makeVehicle, placeVehicle, setHat } from './actors.js';

const RX = 3000, RZ = -3000, H = 6;
const SIZE = { myhome: [22, 16], home: [16, 13], apartment: [16, 13], shop: [16, 12], pizza: [20, 14], garage: [24, 16], police: [18, 14], chapel: [16, 20] };
const SHOP = {
  'Toy Shop': { icon: '🧸', price: 5, goods: [0xff7eb6, 0xffd23f, 0x3fb8ff, 0x7bdc5c], buy: r => { for (let i = 0; i < 6; i++) roomProp('bouncy', rand(-3, 3), rand(-1, 2), 2); say(r.keeper, 'Bouncy balls! Go wild!', 2); } },
  'Bakery': { icon: '🧁', price: 4, goods: [0xf5c98a, 0xffb6cf, 0xfff1d6], buy: r => { rush(25); say(r.keeper, 'Fresh cupcake! Zoom zoom!', 2); } },
  'Ice Cream': { icon: '🍦', price: 4, goods: [0xffb6cf, 0xfff1a8, 0xa9ecd2, 0x8fd6ff], buy: r => { rush(25); say(r.keeper, 'Brain freeze power!', 2); } },
  'Comics': { icon: '🦸', price: 5, goods: [0xff4f6b, 0x4f8bff, 0xffd23f, 0x9b8cff], buy: r => { superJump(30); say(r.keeper, 'Hero jump unlocked!', 2); } },
  'Pet Shop': { icon: '🦴', price: 3, goods: [0xc98d5e, 0x7bdc5c, 0xffd23f], animals: true, buy: r => { treat(); say(r.keeper, 'A treat for ' + CFG.pet.name + '!', 2); } },
  'Sweets': { icon: '🍭', price: 4, goods: [0xff4f8b, 0xffd23f, 0x7be0ff, 0xb9a7ff], buy: r => { rush(20); superJump(20); say(r.keeper, 'Sugar rush!', 2); } },
  'Bikes': { icon: '🚲', price: 8, goods: [0x4dabf7, 0xff6b5b, 0x2ed1a8], buy: r => { r.gift = { type: 'bike', color: pick([0xff4f8b, 0x3fb8ff, 0x7bdc5c, 0xffd23f]) }; say(r.keeper, 'Your new bike is waiting outside!', 2.4); } },
  'Books': { icon: '📚', price: 2, goods: [0xff6b5b, 0x4dabf7, 0xffd23f, 0x2ed1a8, 0x9b8cff], buy: r => { say(r.keeper, pick(JOKES), 4); } },
};
const JOKES = ['Why did the cookie go to the doctor? It felt crummy!', 'What do you call a sleeping dinosaur? A dino-snore!', 'Why can\'t a bike stand up? It\'s two tired!', 'What do cows read? Cattle-logs!', 'Why did the banana go to the doctor? It wasn\'t peeling well!'];

let room = null, fadeEl = null, busy = false;
const tmats = new Map();
function texMat(key, draw, rep = 1) {
  if (tmats.has(key)) return tmats.get(key);
  const t = canvasTex(256, 256, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  const m = new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD }); m.onBeforeCompile = sh => celPatch(sh); m.customProgramCacheKey = () => 'cel';
  tmats.set(key, m); return m;
}
const planks = () => texMat('planks', (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#d9a877' : '#cf9c6b'; x.fillRect(0, i * 32, w, 32); x.fillStyle = '#b98656'; x.fillRect(0, i * 32 + 30, w, 2); x.fillRect(((i * 97) % 200) + 20, i * 32, 2, 32); } }, 3);
const tiles = () => texMat('tiles', (x, w, h) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#fff6ea' : '#ff8f7a'; x.fillRect(i * 64, j * 64, 64, 64); } }, 3);
const concrete = () => texMat('conc', (x, w, h) => { x.fillStyle = '#b9b4c8'; x.fillRect(0, 0, w, h); x.fillStyle = '#a7a2b8'; for (let i = 0; i < 40; i++) x.fillRect(rand(0, w), rand(0, h), rand(4, 14), 3); x.fillStyle = '#ffd23f'; x.fillRect(0, 120, w, 12); }, 2);

// ---------- building helpers (local coords; x right, z toward the door) ----------
function box(w, h, d, color, x, y, z, o = {}) {
  const m = mesh(rbox(w, h, d, o.r ?? Math.min(.15, w / 3, h / 3, d / 3)), o.mat ?? mat(color, o.emissive ? { emissive: o.emissive } : {}), x, y, z, room.g);
  if (o.ry) m.rotation.y = o.ry; if (o.flat) m.userData.noCast = 1; return m;
}
function solid(w, d, h, x, z) { const c = { x0: RX + x - w / 2, x1: RX + x + w / 2, z0: RZ + z - d / 2, z1: RZ + z + d / 2, h, top: h }; G.colliders.push(c); room.cols.push(c); return c; }
function spot(x, z, icon, label, act, r = 2) { room.spots.push({ x: RX + x, z: RZ + z, y: 0, icon, label, act, r }); }
function coinAt(x, y, z) { const m = mesh(cyl(.45, .45, .12, 18), mat(PAL.gold, { emissive: 0x9a6a00 }), x, y, z, room.g); m.rotation.x = Math.PI / 2; room.coins.push(m); }
function roomProp(kind, x, z, y) { const p = addProp(kind, RX + x, RZ + z, y); if (p) room.props.push(p); return p; }
function keeperAt(x, z, line, o = {}) {
  const c = spawnPed({ type: o.type ?? 'norm', shirt: o.shirt }); c.x = RX + x; c.z = RZ + z; c.y = 0; c.yaw = 0; c.state = 'keeper'; c.keeper = { x: RX + x, z: RZ + z };
  c.g.position.set(c.x, 0, c.z); if (o.hat) setHat(c, o.hat); room.peds.push(c); room.keeper = c; if (line) setTimeout(() => room && say(c, line, 2.4), 700); return c;
}

function shell(W, D, wallC, floorMat) {
  const g = room.g, wc = new THREE.Color(wallC).lerp(new THREE.Color(0xffffff), .5).getHex();
  box(W, .4, D, 0, 0, -.2, 0, { mat: floorMat, flat: 1, r: .05 });
  box(W, H, .4, wc, 0, H / 2, -D / 2 - .2, { flat: 1, r: .05 }); box(W, H, .4, wc, 0, H / 2, D / 2 + .2, { flat: 1, r: .05 });
  box(.4, H, D, wc, -W / 2 - .2, H / 2, 0, { flat: 1, r: .05 }); box(.4, H, D, wc, W / 2 + .2, H / 2, 0, { flat: 1, r: .05 });
  box(W + .8, .3, D + .8, 0, 0, H + .15, 0, { flat: 1, r: .05, mat: new THREE.MeshBasicMaterial({ color: 0xf4eee6 }) });
  const trim = new THREE.Color(wallC).getHex();
  for (const [w, d, x, z] of [[W, .2, 0, -D / 2 + .1], [W, .2, 0, D / 2 - .1], [.2, D, -W / 2 + .1, 0], [.2, D, W / 2 - .1, 0]]) box(w, .5, d, trim, x, .25, z, { flat: 1, r: .05 });
  // windows of daylight on the side walls
  for (const s of [-1, 1]) for (const z of [-D / 4, D / 4]) { box(.15, 2.4, 2.8, 0xffffff, s * (W / 2 - .02), 3.2, z, { flat: 1 }); box(.1, 2, 2.4, 0xcdeeff, s * (W / 2 - .1), 3.2, z, { emissive: 0x9fd8ff, flat: 1 }); }
  // the door you came in through
  box(2.4, 3.6, .3, 0x9a5b3c, 0, 1.8, D / 2 - .1, { flat: 1 }); box(.3, .3, .2, PAL.gold, .8, 1.8, D / 2 - .3, { flat: 1 });
  box(2.6, .05, 1.6, 0xff6b5b, 0, .02, D / 2 - 1.2, { flat: 1, r: .02 });
  for (const x of [-W / 4, W / 4]) { box(1.2, .2, 1.2, 0xfff1c8, x, H - .1, 0, { emissive: 0xffe9a8, flat: 1 }); }
  // walls also stop blasters and the camera
  solid(W + 2, 1, H, 0, -D / 2 - .5); solid(W + 2, 1, H, 0, D / 2 + .5); solid(1, D, H, -W / 2 - .5, 0); solid(1, D, H, W / 2 + .5, 0);
  spot(0, D / 2 - 1.3, '🚪', 'Go outside', exitRoom, 1.6);
}

// ---------- room themes ----------
function buildHome(W, D, door) {
  box(6, .06, 4.5, pick([0x9b8cff, 0x7be0ff, 0xffb6cf]), -2.5, .03, -.5, { flat: 1, r: .02 });
  // TV corner
  box(4, .9, 1, 0x5b4f7a, -2.5, .45, -D / 2 + .8); solid(4, 1, .9, -2.5, -D / 2 + .8);
  const scr = box(3.4, 1.9, .15, 0x2b2140, -2.5, 2, -D / 2 + .5); room.tv = scr; scr.material = scr.material.clone();
  spot(-2.5, -D / 2 + 2.2, '📺', 'Watch TV', () => { room.tvOn = !room.tvOn; if (room.tvOn) { G.startDance?.(G.player); SFX.yay(); } else scr.material.emissive.setHex(0); });
  // sofa
  const sc = pick([0xff6b5b, 0x4dabf7, 0x2ed1a8, 0xffc93c]);
  box(4.4, .8, 1.6, sc, -3, .4, 1.2); box(4.4, 1.4, .5, sc, -3, 1.1, 1.85); box(.5, 1.1, 1.6, sc, -5.3, .7, 1.2); box(.5, 1.1, 1.6, sc, -.7, .7, 1.2); solid(5, 1.8, .9, -3, 1.3);
  // bed
  const bx = W / 2 - 2, bz = -D / 2 + 2.6;
  box(3, .7, 4.2, 0xc98d5e, bx, .35, bz); box(2.8, .4, 4, 0xffffff, bx, .9, bz); box(2.8, .25, 2.6, pick([0xff7eb6, 0x7bdc5c, 0x9b8cff]), bx, 1.15, bz + .7); box(1.8, .35, .9, 0xfff6ea, bx, 1.25, bz - 1.4); box(3, 1.8, .3, 0xc98d5e, bx, .9, bz - 2.1);
  solid(3, 4.2, 1.1, bx, bz);
  spot(bx - 2.2, bz, '💤', 'Nap', () => sleep());
  // fridge + kitchen
  const fx = -W / 2 + 1, fz = -D / 2 + 1;
  box(1.6, 3.4, 1.4, 0xf4f1ff, fx + .2, 1.7, fz + .2); box(.1, 1, .12, 0xb9b4c8, fx + .9, 2.4, fz + .95); solid(1.6, 1.4, 3.4, fx + .2, fz + .2);
  box(3, 1.6, 1.3, 0xffe0a8, fx + 2.6, .8, fz + .1); box(3.1, .12, 1.4, 0xffffff, fx + 2.6, 1.66, fz + .1); solid(3, 1.3, 1.7, fx + 2.6, fz + .1);
  spot(fx + 1.4, fz + 2.2, '🧃', 'Juice', () => { if (room.juiced) { say(G.player, 'All gone!', 1.2); return; } room.juiced = true; rush(25); toast('🧃⚡'); });
  // toy box
  const tx = -W / 2 + 1.6, tz = 4.4;
  box(2, 1.1, 1.3, 0x4dabf7, tx, .55, tz); box(2.1, .2, 1.4, 0xffd23f, tx, 1.15, tz); solid(2, 1.3, 1.2, tx, tz);
  spot(tx + 1.8, tz, '🧸', 'Toys', () => { if (room.toys) { say(G.player, 'Already out!', 1); return; } room.toys = true; for (let i = 0; i < 4; i++) roomProp('bouncy', tx + rand(1, 3), tz + rand(-1, 1), 2); roomProp('ball', tx + 2, tz - 1.5, 1); SFX.boing(); });
  // shelf, plant, lamp
  box(3, 2.4, .6, 0x9a5b3c, W / 2 - 1.8, 1.2, 3); for (let i = 0; i < 6; i++) box(.3, .9, .4, pick([0xff6b5b, 0x4dabf7, 0xffd23f, 0x2ed1a8]), W / 2 - 3 + i * .45, 1.95, 2.9); solid(3, .6, 2.4, W / 2 - 1.8, 3);
  box(.8, .8, .8, 0xc96f5a, -W / 2 + 1, .4, -1.5); mesh(sph(.8, 10), mat(0x3fc46a), RX - W / 2 + 1, 1.4, RZ - 1.5, G.scene).userData.room = 1;
  // hidden coins, once per building
  if (!door.looted) { coinAt(bx, 1.8, bz + .5); coinAt(-3, 1.6, 1.2); coinAt(fx + 2.6, 2.2, fz + .1); }
  if (Math.random() < .55) keeperAt(1.5, -1.5, pick(['Oh hi ' + CFG.kid + '! Make yourself at home!', 'Hello! Want some juice?', 'Shoes off please! Just kidding!']), { type: pick(['norm', 'grandpa', 'kid']) });
}
function buildShop(W, D, door) {
  const s = SHOP[door.name] || SHOP['Toy Shop'], col = new THREE.Color(door.col || '#ff7eb6').getHex();
  box(W - 4, 1.4, 1.2, col, 0, .7, -D / 2 + 2.6); box(W - 3.8, .15, 1.4, 0xffffff, 0, 1.47, -D / 2 + 2.6); solid(W - 4, 1.2, 1.5, 0, -D / 2 + 2.6);
  box(1, .7, .6, 0x5b4f7a, W / 2 - 3.2, 1.9, -D / 2 + 2.6); // till
  // shelves full of goods along both side walls
  for (const sx of [-1, 1]) {
    box(1, 3.4, D - 5, 0xfff4e0, sx * (W / 2 - .7), 1.7, 1); solid(1.2, D - 5, 3.4, sx * (W / 2 - .7), 1);
    for (let y = 0; y < 3; y++) for (let i = 0; i < 6; i++) box(.6, .7, .6, pick(s.goods), sx * (W / 2 - 1.15), .6 + y * 1.1, 1 - (D - 6) / 2 + i * (D - 6) / 5.5, { r: .2 });
  }
  // goodies on the counter
  for (let i = 0; i < 5; i++) box(.5, .5, .5, pick(s.goods), -3 + i * 1.2, 1.8, -D / 2 + 2.5, { r: .22 });
  if (s.animals) for (const t of ['dog', 'cat', 'dog', 'duck']) { const a = spawnAnimal(t, RX + rand(-3, 3), RZ + rand(0, 3)); a.hx = RX; a.hz = RZ + 1; room.peds.push(a); }
  keeperAt(0, -D / 2 + 1.2, pick(['Welcome to the ' + door.name + '!', 'Hi ' + CFG.kid + '! Have a look around!']), { shirt: col });
  spot(0, -D / 2 + 4.2, s.icon, s.icon + ' ' + s.price + '🪙', () => buy(s.price, () => s.buy(room)));
  if (!door.looted) { coinAt(-W / 2 + 2.5, 1, D / 2 - 2); coinAt(W / 2 - 2.5, 1, D / 2 - 2); }
}
function buildPizza(W, D, door) {
  for (const x of [-5, 0, 5]) { box(3.4, 3, 1.6, 0xc96f5a, x, 1.5, -D / 2 + 1); box(2, 1, .2, 0xff8f45, x, 1.6, -D / 2 + 1.85, { emissive: 0xff5a1f }); }
  solid(W, 2, 3, 0, -D / 2 + 1);
  box(W - 6, 1.3, 1.2, 0xff9f5a, 0, .65, -D / 2 + 3.6); solid(W - 6, 1.2, 1.4, 0, -D / 2 + 3.6);
  for (const [x, z] of [[-6, 2], [0, 1], [6, 2]]) { box(2.6, .15, 2.6, 0xff6b5b, x, 1.4, z); box(.3, 1.4, .3, 0xffffff, x, .7, z); solid(2.6, 2.6, 1.5, x, z); for (const a of [0, 1, 2, 3]) roomProp('crate', x + Math.cos(a * 1.57) * 2, z + Math.sin(a * 1.57) * 2); }
  keeperAt(0, -D / 2 + 2.4, 'Mamma mia! Hungry, ' + CFG.kid + '?', { shirt: 0xffffff, hat: 'party' });
  spot(-3, -D / 2 + 5.2, '🍕', '🍕 3🪙', () => buy(3, () => { rush(25); say(room.keeper, 'Hot slice! Run fast!', 2); }));
  spot(3, -D / 2 + 5.2, '🛵', 'Deliver pizzas', () => { room.after = 'pizza'; say(room.keeper, 'Customers are waiting! Go go go!', 2.2); setTimeout(exitRoom, 900); });
  if (!door.looted) { coinAt(-6, 2, 2); coinAt(6, 2, 2); }
}
function buildGarage(W, D, door) {
  box(5, .3, 8, 0x5b4f7a, -5, .15, -1); box(.4, 3, .4, 0xffd23f, -7.6, 1.5, -4.6); box(.4, 3, .4, 0xffd23f, -2.4, 1.5, -4.6); box(5.6, .4, .5, 0xffd23f, -5, 3, -4.6);
  box(W - 2, 3, .3, 0xff6b5b, 0, 2.5, -D / 2 + .2, { flat: 1 }); for (let i = 0; i < 8; i++) box(.2, rand(.6, 1.2), .2, 0xd9d4e6, -W / 2 + 3 + i * 2.4, 2.6, -D / 2 + .45);
  box(4, 1.2, 1.2, 0x2ed1a8, W / 2 - 3, .6, -D / 2 + 1.2); solid(4, 1.2, 1.3, W / 2 - 3, -D / 2 + 1.2);
  for (let i = 0; i < 6; i++) roomProp('tire', W / 2 - 3 + rand(-1, 1), 1 + i * .3, .3 + i * .45);
  for (let i = 0; i < 4; i++) roomProp('cone', -W / 2 + 2, -2 + i * 1.5);
  const car = makeVehicle('car', pick([0xff4f8b, 0x3fb8ff, 0xffd23f, 0x7bdc5c]), 'parked'); placeVehicle(car, RX - 5, RZ - 1, 0); room.show = car;
  keeperAt(4, -D / 2 + 2.4, 'Need wheels, ' + CFG.kid + '? Pick a ride!', { shirt: 0x2ed1a8 });
  spot(2, -1, '🚗', 'New car', () => { room.gift = { type: 'car', color: pick([0xff4f8b, 0x3fb8ff, 0xffd23f, 0x7bdc5c, 0x9b6bff]) }; say(room.keeper, 'Parked right outside!', 2); SFX.horn('tune'); });
  spot(4, 1.5, '🏍️', 'Motorbike', () => { room.gift = { type: 'moto', color: pick([0xff4f6b, 0x4f8bff, 0x2b2140]) }; say(room.keeper, 'Vroom! It\'s outside!', 2); SFX.horn(); });
  spot(6, 3.5, '🚚', 'Big truck', () => { room.gift = { type: 'truck', color: pick([0xffd23f, 0xff8f45]) }; say(room.keeper, 'Honk honk! Outside!', 2); SFX.horn(); });
  if (!door.looted) { coinAt(-5, 3.6, -1); coinAt(W / 2 - 3, 1.8, -D / 2 + 1.2); }
}
function buildPolice(W, D, door) {
  box(5, 1.3, 2, 0x4f8bff, 0, .65, -2); solid(5, 2, 1.4, 0, -2); box(1, .7, .6, 0x2b2140, 1.5, 1.7, -2);
  for (let i = 0; i < 9; i++) box(.15, H - 1, .15, 0x8a84a0, -W / 2 + 1 + i * .55, (H - 1) / 2, -D / 2 + 3.6, { flat: 1 });
  solid(5, .3, H, -W / 2 + 3.2, -D / 2 + 3.6);
  keeperAt(0, -3.5, 'Officer ' + CFG.kid + '? You look like a helper!', { shirt: 0x2b5bd6, hat: 'cowboy' });
  spot(0, .3, '⭐', 'Get a badge', () => { if (room.badge) return say(room.keeper, 'Keep up the good work!', 1.8); room.badge = true; G.addHonor?.(5); SFX.yay(); say(room.keeper, 'Junior Officer ' + CFG.kid + '!', 2.4); burst(G.player.x, 2.5, G.player.z, 18, [0xffd23f, 0x4f8bff, 0xffffff], 4, .2, 1); });
  if (!door.looted) coinAt(-W / 2 + 2, 1, -D / 2 + 1.5);
}
function buildChapel(W, D, door) {
  box(2.4, .05, D - 4, 0xff4f8b, 0, .03, 0, { flat: 1, r: .02 });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { box(4.4, .9, 1, 0xc98d5e, s * 3.6, .45, -3 + i * 3); box(4.4, 1, .25, 0xc98d5e, s * 3.6, 1.2, -2.5 + i * 3); solid(4.4, 1.2, 1, s * 3.6, -2.8 + i * 3); }
  box(4, 4.5, .4, 0xff7eb6, 0, 2.25, -D / 2 + 1, { flat: 1 }); box(3, 3.5, .2, 0xffd6e6, 0, 2.25, -D / 2 + 1.2, { emissive: 0xffb6cf, flat: 1 });
  for (const s of [-1, 1]) { box(.8, 1.2, .8, 0xffffff, s * 2.5, .6, -D / 2 + 2); mesh(sph(.7, 10), mat(0xff8fb8), RX + s * 2.5, 1.6, RZ - D / 2 + 2, G.scene).userData.room = 1; }
  spot(0, -D / 2 + 3, '🔔', 'Ring the bell', () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, .5, 'sine', .14, null, i * .25)); for (let i = 0; i < 30; i++) particle(RX + rand(-5, 5), 5.5, RZ + rand(-6, 6), rand(-1, 1), rand(-1, 0), rand(-1, 1), pick([0xff8fb8, 0xffffff, 0xffd23f]), .2, 2.5, 2); G.addHonor?.(1); });
  if (!door.looted) coinAt(0, 1, -D / 2 + 4);
}

// ---------- shop effects ----------
function buy(price, fn) {
  if ((G.save.coins || 0) < price) { say(room.keeper || G.player, 'That\'s ' + price + ' 🪙. Find some coins!', 2); SFX.buzz(); return; }
  addCoins(-price); SFX.ding(); fn(); burst(G.player.x, 2.4, G.player.z, 12, [0xffd23f, 0xffffff, 0xff7eb6], 3, .18, .8);
}
function rush(t) { G.rushT = Math.max(G.rushT || 0, t); toast('Super speed!'); }
function superJump(t) { G.jumpT = Math.max(G.jumpT || 0, t); toast('Super jump!'); }
function treat() { const pet = G.pet; if (!pet) return; G.addHonor?.(3); CFG.pet.type === 'cat' ? SFX.meow() : SFX.woof(); burst(pet.x, 1.4, pet.z, 14, [0xff8fb8, 0xff6b8a], 3, .2, 1, -1); say(pet, '♥', 2); }
function sleep() {
  fadeTo(1, 400); setTimeout(() => { G.t += 210; toast(G.light > .4 ? 'Good night!' : 'Good morning!'); fadeTo(0, 600); }, 700); say(G.player, 'Zzz...', 1.2);
}

// ---------- entering and leaving ----------
function fadeTo(v, ms = 250) {
  if (!fadeEl) { fadeEl = document.createElement('div'); fadeEl.style.cssText = 'position:fixed;inset:0;background:#1a1230;opacity:0;pointer-events:none;z-index:40;transition:opacity .25s'; document.body.appendChild(fadeEl); }
  fadeEl.style.transition = `opacity ${ms}ms`; fadeEl.style.opacity = v;
}
function place(ent, x, z, yaw) { ent.x = x; ent.z = z; ent.y = 0; ent.vx = ent.vz = ent.vy = 0; if (yaw != null) ent.yaw = yaw; ent.g?.position.set(x, 0, z); }
export function enterRoom(door) {
  if (busy || room || G.player.mode === 'drive') return;
  busy = true; fadeTo(1); SFX.ding();
  setTimeout(() => {
    const theme = door.theme || 'home', [W, D] = SIZE[theme] || SIZE.home;
    room = { door, theme, W, D, g: new THREE.Group(), cols: [], spots: [], coins: [], props: [], peds: [] };
    room.g.position.set(RX, 0, RZ); G.scene.add(room.g);
    shell(W, D, door.c ?? 0xff7eb6, theme === 'pizza' || theme === 'chapel' ? tiles() : theme === 'garage' || theme === 'police' ? concrete() : planks());
    ({ myhome: (W, D) => G.buildMyHome?.(room, { box, solid, spot, RX, RZ }, W, D), home: buildHome, apartment: buildHome, shop: buildShop, pizza: buildPizza, garage: buildGarage, police: buildPolice, chapel: buildChapel }[theme] || buildHome)(W, D, door);
    room.g.traverse(o => { if (o.isMesh && o.userData.noCast) o.castShadow = false; });
    room.b = { x0: RX - W / 2 + .5, x1: RX + W / 2 - .5, z0: RZ - D / 2 + .5, z1: RZ + D / 2 - .5 };
    G.room = room;
    place(G.player, RX, RZ + D / 2 - 3, Math.PI); G.camYaw = Math.PI; G.camSnap = true;
    if (G.pet) place(G.pet, RX + 1.5, RZ + D / 2 - 2.5);
    if (G.trouble > 0) { G.trouble = 0; G.copsLeave?.(); setTimeout(() => toast('The police gave up'), 400); }
    document.body.classList.add('indoor');
    fadeTo(0, 350); busy = false;
  }, 260);
}
export function exitRoom() {
  if (busy || !room) return; busy = true; fadeTo(1); SFX.ding();
  setTimeout(() => {
    const r = room, d = r.door;
    if (r.coins.length === 0 || r.gotCoins) d.looted = true;
    G.scene.remove(r.g); r.g.traverse(o => { if (o.isMesh && o.material?.userData?.roomOwned) o.material.dispose(); });
    G.scene.children.filter(o => o.userData.room).forEach(o => G.scene.remove(o));
    G.colliders = G.colliders.filter(c => !r.cols.includes(c));
    for (const p of r.props) { G.scene.remove(p.g); p.gone = true; } G.props = G.props.filter(p => !r.props.includes(p));
    for (const c of r.peds) G.scene.remove(c.g); G.critters = G.critters.filter(c => !r.peds.includes(c));
    if (r.show) { G.scene.remove(r.show.g); G.vehicles = G.vehicles.filter(v => v !== r.show); }
    G.room = room = null; document.body.classList.remove('indoor');
    const out = Math.atan2(d.fx ?? 0, d.fz ?? 1);
    const ox = d.x + (d.fx ?? 0) * 3.5, oz = d.z + (d.fz ?? 1) * 3.5;
    place(G.player, ox, oz, out); G.camYaw = out; G.camSnap = true;
    if (G.pet) place(G.pet, ox + (d.fz ?? 1) * 1.5, oz - (d.fx ?? 0) * 1.5);
    if (r.gift) { const v = makeVehicle(r.gift.type, r.gift.color); placeVehicle(v, ox + (d.fx ?? 0) * 2 - (d.fz ?? 1) * 3, oz + (d.fz ?? 1) * 2 + (d.fx ?? 0) * 3, Math.atan2(d.fz ?? 1, -(d.fx ?? 0))); }
    if (r.after) setTimeout(() => G.debugEvent?.(r.after), 500);
    fadeTo(0, 350); busy = false;
  }, 260);
}
G.enterRoom = enterRoom; G.exitRoom = exitRoom;

// nearest door to walk into (outside)
export function nearDoor(x, z, r = 2.4) { let best = null, bd = r; for (const d of G.doors) { const k = Math.hypot(d.x - x, d.z - z); if (k < bd) { bd = k; best = d; } } return best; }
export function roomSpot(x, z) { if (!room) return null; let best = null, bd = 99; for (const s of room.spots) { const k = Math.hypot(s.x - x, s.z - z); if (k < s.r && k < bd) { bd = k; best = s; } } return best; }

export function updateInteriors(dt) {
  if (G.rushT > 0) { G.rushT -= dt; if (Math.random() < dt * 20) particle(G.player.x, G.player.y + .3, G.player.z, rand(-1, 1), rand(.5, 2), rand(-1, 1), pick([0xffd23f, 0xffffff, 0x8fd6ff]), .15, .4, 0); }
  if (G.jumpT > 0) G.jumpT -= dt;
  if (!room) return;
  const p = G.player;
  for (let i = room.coins.length - 1; i >= 0; i--) {
    const m = room.coins[i]; m.rotation.z += dt * 3; m.position.y += Math.sin(G.t * 3 + i) * .004;
    if (Math.hypot(RX + m.position.x - p.x, RZ + m.position.z - p.z) < 1.3 && Math.abs(m.position.y - p.y - 1) < 1.6) { room.g.remove(m); room.coins.splice(i, 1); addCoins(1, RX + m.position.x, m.position.y, RZ + m.position.z); SFX.coin(); if (!room.coins.length) { room.gotCoins = true; toast('🏠✨'); } }
  }
  if (room.tvOn && room.tv) { const h = (G.t * .5) % 1; room.tv.material.emissive.setHSL(h, .8, .45); }
  for (const c of room.peds) {
    if (!c.keeper) continue;
    if (c.state === 'walk' || c.state === 'goto' || c.state === 'idle') c.state = 'keeper';
    if (c.state === 'keeper') { const dx = c.keeper.x - c.x, dz = c.keeper.z - c.z; c.x += dx * Math.min(1, dt * 2); c.z += dz * Math.min(1, dt * 2); c.g.position.set(c.x, 0, c.z); const want = Math.atan2(p.x - c.x, p.z - c.z); c.yaw += Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)) * Math.min(1, dt * 3); c.g.rotation.y = c.yaw; }
  }
}
