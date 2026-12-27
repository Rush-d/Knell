// The sea: swim out from the beach, dive to a coral reef full of fish and treasure, fish off the pier.
//  Swimming:  stick swims, Jump dives (underwater: Jump = up, Grab = down). Watch the air bubbles!
//  Fishing:   stand at the end of the pier and press the action button. Cast (tap when the meter is
//             high), wait for the bobber to dip, STRIKE, then hold REEL and keep the line tension in the
//             green until the fish is landed. Every catch pays coins and fills your fish book.
import { G, THREE, CFG, GRAD, bakeGroup, mat, mesh, rbox, sph, cyl, clamp, lerp, rand, pick, SFX, tone, noise, burst, particle, toast, addCoins, persist, say } from './core.js';
import { iconSvg } from './icons.js';
import { celPatch } from './core.js';
import { causticPatch } from './look.js';

export const SEA = 238, SURF = -.25, PIER = { x: 60, z0: 228, z1: 302, w: 4.2 };
export const TRENCH = { x0: -150, x1: -20, z0: 335, z1: 420, depth: 34 };
const reefCenters = [[0, 300], [-90, 290], [110, 320], [-200, 315], [210, 300]];
// depth of the sea floor (negative heights), with a reef shelf here and there
export function seabed(x, z) {
  let d = clamp((z - SEA - 1) * .16, 0, 15);
  for (const [cx, cz] of reefCenters) { const r = Math.hypot(x - cx, z - cz); if (r < 30) d -= (1 - r / 30) * 4.5; }
  d += Math.sin(x * .13) * Math.cos(z * .11) * .6;
  // the Glow Trench: a deep crack with steep, wobbly walls
  { const T = TRENCH, e = Math.min(x - T.x0, T.x1 - x, z - T.z0, T.z1 - z); if (e > 0) d += T.depth * Math.min(1, e / 16) ** 1.5 * (1 + Math.sin(x * .3 + z * .2) * .05) - 0; }
  return -Math.max(0, d);
}
export function seaHeight(x, z) {
  if (Math.abs(x - PIER.x) < PIER.w / 2 && z > PIER.z0 && z < PIER.z1) return .75;   // the pier deck
  if (z > SEA + 1) return seabed(x, z);
  return null;
}

// ---------------- the reef ----------------
let fish = [], fishM = null, chests = [], shells = [], shellM = null; const UNDER = []; // only drawn when the camera is below the surface (the sea is opaque from above)
export function buildSea() {
  G.seaHeight = seaHeight; G.bounds.z1 = 420;
  // sea floor
  const X0 = -480, X1 = 480, Z0 = SEA - 2, Z1 = 430;
  const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, 240, 96); geo.rotateX(-Math.PI / 2); geo.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const P = geo.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = seabed(x, z); P.setY(i, y - .05); const k = clamp(-y / 15, 0, 1), dk = clamp((-y - 14) / 16, 0, 1), n = .92 + Math.random() * .1; col.set([lerp((.98 - k * .25) * n, .30, dk), lerp((.88 - k * .2) * n, .20, dk), lerp((.66 - k * .05) * n, .42, dk)], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  { const bm = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD }); bm.onBeforeCompile = sh => { celPatch(sh); causticPatch(sh, SURF); }; bm.customProgramCacheKey = () => 'caustic'; const sb = new THREE.Mesh(geo, bm); UNDER.push(sb); G.scene.add(sb); }
  // corals, sea weed, rocks
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const CORAL = [0xff6b8a, 0xff9f5a, 0xffd23f, 0xb98cff, 0xff4fa3, 0x4dd6c8];
  const kinds = [new THREE.ConeGeometry(.5, 2.2, 6), new THREE.SphereGeometry(.8, 8, 6), new THREE.CylinderGeometry(.25, .35, 1.8, 6), new THREE.DodecahedronGeometry(1, 0)];
  const lists = kinds.map(() => []);
  for (const [cx, cz] of reefCenters) for (let i = 0; i < 70; i++) {
    const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * 28, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (z < SEA + 12) continue;
    const k = Math.floor(Math.random() * 4), y = seabed(x, z); lists[k].push([x, y, z, .6 + Math.random() * 1.3, k === 3 ? 0x9a8f86 : pick(CORAL)]);
  }
  kinds.forEach((g, k) => {
    const L = lists[k], im = new THREE.InstancedMesh(g, new THREE.MeshToonMaterial({ gradientMap: GRAD }), L.length);
    L.forEach(([x, y, z, sc, cl], i) => { m4.compose(p.set(x, y + sc * (k === 1 ? .5 : k === 3 ? .3 : 1), z), q.setFromAxisAngle(up, Math.random() * 6), s.set(sc, sc * (k === 1 ? .7 : 1), sc)); im.setMatrixAt(i, m4); im.setColorAt(i, c.set(cl)); });
    G.scene.add(im); UNDER.push(im);
  });
  const weeds = []; for (let i = 0; i < 320; i++) { const x = rand(-300, 300), z = rand(SEA + 14, 400); weeds.push([x, seabed(x, z), z]); }
  const wm = new THREE.InstancedMesh(new THREE.BoxGeometry(.18, 3, .05).translate(0, 1.5, 0), mat(0x3fae5a), weeds.length);
  weeds.forEach(([x, y, z], i) => { const h = .6 + Math.random(); m4.compose(p.set(x, y, z), q.setFromAxisAngle(up, Math.random() * 6), s.set(1, h, 1)); wm.setMatrixAt(i, m4); }); G.scene.add(wm); UNDER.push(wm);
  // fish schools: little bodies with tails, swimming loops around the reefs
  const body = new THREE.ConeGeometry(.22, .9, 6).rotateX(Math.PI / 2); const tail = new THREE.ConeGeometry(.2, .35, 4).rotateX(-Math.PI / 2).translate(0, 0, -.55);
  const fg = mergeTwo(body, tail);
  const FC = [0xffd23f, 0x3fb8ff, 0xff6b5b, 0xff9f5a, 0x7be0ff, 0xb98cff];
  for (let sI = 0; sI < reefCenters.length * 2; sI++) { const [cx, cz] = reefCenters[sI % reefCenters.length], col = pick(FC), R = rand(8, 20), y = rand(2, 6); for (let i = 0; i < 14; i++) fish.push({ cx, cz, R: R + rand(-2, 2), a: rand(0, 6.3), sp: rand(.25, .45) * (sI % 2 ? 1 : -1), y: y + rand(-1, 1), col, off: rand(0, 6) }); }
  fishM = new THREE.InstancedMesh(fg, new THREE.MeshToonMaterial({ gradientMap: GRAD }), fish.length); fish.forEach((f, i) => fishM.setColorAt(i, c.set(f.col))); fishM.frustumCulled = false; G.scene.add(fishM);
  // treasure chests and shells to collect
  for (const [cx, cz] of reefCenters.slice(0, 4)) { const x = cx + rand(-8, 8), z = cz + rand(-8, 8), y = seabed(x, z); const g = new THREE.Group(); g.position.set(x, y, z); mesh(rbox(1.6, .9, 1.1, .1), mat(0x8a5a3c), 0, .45, 0, g); mesh(rbox(1.66, .4, 1.16, .1), mat(0xa86b42), 0, 1.05, 0, g); mesh(new THREE.BoxGeometry(1.7, .14, .14), mat(0xffd23f), 0, .9, .55, g); mesh(sph(.12, 8), mat(0xffd23f), 0, .75, .6, g); G.scene.add(g); chests.push({ x, y, z, g, open: false }); }
  for (let i = 0; i < 40; i++) { const x = rand(-260, 260), z = rand(SEA + 10, 380); shells.push({ x, y: seabed(x, z) + .2, z, got: false }); }
  shellM = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xfff0e0), shells.length);
  shells.forEach((sh, i) => { m4.compose(p.set(sh.x, sh.y, sh.z), q.identity(), s.set(1, .5, 1.2)); shellM.setMatrixAt(i, m4); }); G.scene.add(shellM); UNDER.push(shellM, fishM);
  // the pier
  const PG = new THREE.Group(); G.scene.add(PG);
  const wood = mat(0xb8875a), dark = mat(0x8a5a3c), L = PIER.z1 - PIER.z0;
  for (let i = 0; i < L / .9; i++) mesh(new THREE.BoxGeometry(PIER.w, .14, .8), i % 2 ? wood : mat(0xc49466), PIER.x, .68, PIER.z0 + .45 + i * .9, PG);
  for (let z = PIER.z0 + 4; z < PIER.z1; z += 6) for (const sx of [-1, 1]) { const y = seabed(PIER.x, z); mesh(cyl(.22, .22, .9 - y, 8), dark, PIER.x + sx * (PIER.w / 2 - .2), (.9 + y) / 2, z, PG); mesh(cyl(.08, .08, 1.1, 6), dark, PIER.x + sx * (PIER.w / 2 - .1), 1.3, z, PG); }
  for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(.1, .1, L), dark, PIER.x + sx * (PIER.w / 2 - .1), 1.8, (PIER.z0 + PIER.z1) / 2, PG);
  const kiosk = new THREE.Group(); kiosk.position.set(PIER.x - 6, 0, PIER.z0 - 4); PG.add(kiosk);
  mesh(rbox(4, 2.6, 2.6, .15), mat(0x3d7fc0), 0, 1.3, 0, kiosk); mesh(rbox(4.6, .3, 3.2, .1), mat(0xffffff), 0, 2.75, 0, kiosk);
  for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(.7, .06, 1.2), mat(i % 2 ? 0xffffff : 0x3d7fc0), -1.75 + i * .7, 2.5, 1.7, kiosk).rotation.x = .3;
  G.fishSpot = { x: PIER.x, z: PIER.z1 - 2 };
  G.lifeguard = { x: PIER.x - 30, z: SEA - 6 };
  { const t = new THREE.Group(); t.position.set(G.lifeguard.x, 0, G.lifeguard.z); PG.add(t); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(cyl(.1, .1, 3.2, 6), mat(0xffffff), a * .9, 1.6, b * .9, t); mesh(rbox(2.4, .2, 2.4, .05), mat(0xffffff), 0, 3.2, 0, t); mesh(rbox(2.4, 1.6, .1, .05), mat(0xff3b4d), 0, 4, -1.15, t); const r = mesh(new THREE.ConeGeometry(1.8, 1, 4), mat(0xff3b4d), 0, 5.3, 0, t); r.rotation.y = Math.PI / 4; }
  bakeGroup(PG);
}
function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry(), A = a.toNonIndexed(), B = b.toNonIndexed();
  for (const k of ['position', 'normal']) { const x = A.attributes[k].array, y = B.attributes[k].array, z = new Float32Array(x.length + y.length); z.set(x); z.set(y, x.length); g.setAttribute(k, new THREE.BufferAttribute(z, 3)); }
  return g;
}

// ---------------- swimming ----------------
const AIR = 30; const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v3 = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _tip = new THREE.Vector3();
let hud = null;
function airHud() {
  if (hud) return hud;
  hud = document.createElement('div'); hud.id = 'airH';
  hud.innerHTML = '<div class="air"><i></i></div><div class="uw"></div>';
  const st = document.createElement('style'); st.textContent = `#airH .air{position:fixed;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 54px);transform:translateX(-50%);width:160px;height:16px;border-radius:9px;background:rgba(255,255,255,.7);box-shadow:0 3px 0 rgba(40,80,140,.25);z-index:7;display:none;overflow:hidden}#airH .air i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#3fb8ff,#7be0ff);border-radius:9px;transition:width .15s}#airH .air.low i{background:#ff5b7a}
#airH .uw{position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at 50% 10%,rgba(80,200,255,.18),rgba(10,70,140,.55) 80%);mix-blend-mode:multiply}body.uw #airH .uw{opacity:1}body.uw #airH .air,body.swim #airH .air{display:block}`;
  document.head.appendChild(st); document.body.appendChild(hud); return hud;
}
export function waterTick(dt) {
  const p = G.player; airHud();
  // in or out of the water?
  if (p.mode === 'foot') {
    if (!p.swimming && p.z > SEA + 2 && p.y < -.45 && !(Math.abs(p.x - PIER.x) < PIER.w / 2 + .3 && p.z < PIER.z1 && p.y > .3)) { p.swimming = true; p.under = false; p.air = AIR; splash(p.x, p.z, 14); G.speak?.('narrator', 'Splash! Jump to dive. Watch your air!', 1); }
    else if (p.swimming && p.z < SEA + 1.2) { p.swimming = false; p.under = false; p.pivot.rotation.x = 0; }
  } else if (p.swimming) { p.swimming = false; p.under = false; }
  document.body.classList.toggle('swim', !!p.swimming);
  document.body.classList.toggle('uw', G.camera.position.y < SURF - .1 && G.camera.position.z > SEA);
  if (G.sea) G.sea.material.side = G.camera.position.y < SURF ? THREE.DoubleSide : THREE.FrontSide;
  { const uw = G.camera.position.y < SURF + .4; if (uw !== G._uwVis) { G._uwVis = uw; for (const o of UNDER) o.visible = uw; for (const c of chests) c.g.visible = uw; } }
  // fish swim their loops
  if (fishM) { const m4 = _m4, q = _q, e = _e, v = _v3, s = _one;
    fish.forEach((f, i) => { f.a += f.sp * dt; const x = f.cx + Math.cos(f.a) * f.R, z = f.cz + Math.sin(f.a) * f.R * .6, y = seabed(f.cx, f.cz) + f.y + Math.sin(G.t * 2 + f.off) * .3;
      // scatter when the player swims close
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz, y - p.y); let ox = 0, oz = 0; if (p.swimming && d < 5) { ox = dx / d * (5 - d); oz = dz / d * (5 - d); }
      e.set(0, Math.atan2(-Math.sin(f.a) * f.sp, Math.cos(f.a) * f.sp * .6 * -1) + Math.sin(G.t * 9 + f.off) * .15, 0); m4.compose(v.set(x + ox, y, z + oz), q.setFromEuler(e), s); fishM.setMatrixAt(i, m4); });
    fishM.instanceMatrix.needsUpdate = true; }
  // shells & chests
  if (p.swimming) {
    shells.forEach((sh, i) => { if (!sh.got && Math.hypot(sh.x - p.x, sh.z - p.z, sh.y - p.y) < 1.6) { sh.got = true; addCoins(2); SFX.coin(); burst(sh.x, sh.y + .3, sh.z, 6, [0xfff0e0, 0x7be0ff], 2, .12, .5, -1); const m4 = new THREE.Matrix4(); m4.makeScale(0, 0, 0); shellM.setMatrixAt(i, m4); shellM.instanceMatrix.needsUpdate = true; } });
    for (const c of chests) if (!c.open && Math.hypot(c.x - p.x, c.z - p.z, c.y - p.y) < 2.4) { c.open = true; c.g.children[1].rotation.x = -1.1; c.g.children[1].position.z -= .4; c.g.children[1].position.y += .3; addCoins(30); toast('+30'); SFX.yay(); burst(c.x, c.y + 1.2, c.z, 24, [0xffd23f, 0xffffff], 4, .2, 1.2, -2); G.speak?.('narrator', 'Treasure! Thirty coins!', 2); }
  }
}
function splash(x, z, n) { burst(x, SURF + .1, z, n, [0xffffff, 0xbfe9ff], 5, .3, .7, 9); noise(.35, .25, 900); }
// called instead of walking while in the sea
G.swimStep = (p, inp, dt, t) => {
  const yaw = G.camYaw, fx = Math.sin(yaw), fz = Math.cos(yaw), mag = Math.hypot(inp.x, inp.y);
  const wx = (fx * inp.y - fz * inp.x * -1 * -1) , wz = (fz * inp.y + fx * inp.x);
  const sp = (p.under ? 6.5 : 5.2) * (G.seaScoot ? 1.9 : 1);
  // stick moves relative to the camera (same as walking)
  const dx = fx * inp.y - Math.cos(yaw) * inp.x * -1, dz = fz * inp.y + Math.sin(yaw) * inp.x * -1;
  const tx = (Math.sin(yaw) * inp.y + Math.sin(yaw - Math.PI / 2) * inp.x) * sp, tz = (Math.cos(yaw) * inp.y + Math.cos(yaw - Math.PI / 2) * inp.x) * sp;
  p.vx = lerp(p.vx || 0, tx, Math.min(1, dt * 3)); p.vz = lerp(p.vz || 0, tz, Math.min(1, dt * 3));
  p.x += p.vx * dt; p.z += p.vz * dt;
  if (mag > .1) p.yaw += Math.atan2(Math.sin(Math.atan2(tx, tz) - p.yaw), Math.cos(Math.atan2(tx, tz) - p.yaw)) * Math.min(1, dt * 6);
  const float = SURF - .55, floor = seabed(p.x, p.z) + .35;
  if (!p.under) {
    p.y = lerp(p.y, float + Math.sin(t * 2.4) * .08, Math.min(1, dt * 6)); p.vy = 0; p.air = Math.min(AIR, (p.air ?? AIR) + dt * 6);
    if ((inp.jumpP || G.diveHold) && floor < float - 1.2) { p.under = true; p.vy = -5; splash(p.x, p.z, 8); tone(300, .2, 'sine', .1, 120); }
  } else {
    const want = inp.jump ? 4.5 : (inp.fire || G.diveHold) ? -4.5 : .8;
    p.vy = lerp(p.vy || 0, want, Math.min(1, dt * 3)); p.y += p.vy * dt;
    p.air = G.inDome ? AIR : (p.air ?? AIR) - dt;
    if (p.air <= 0) { p.vy = 6; p.y += 6 * dt; }
    if (p.y < floor) { p.y = floor; p.vy = Math.max(0, p.vy); }
    if (p.y >= float) { p.under = false; p.y = float; splash(p.x, p.z, 6); if ((p.air ?? AIR) < 4) G.speak?.('narrator', 'Phew! Air!', 2); }
    if (Math.random() < dt * 4) particle(p.x + rand(-.3, .3), p.y + 1.7, p.z + rand(-.3, .3), 0, 1.5, 0, 0xdff6ff, .12, 1.2, -2);
  }
  // pose: lying in the water, arms stroking, legs kicking
  const st = t * (mag > .1 ? 6 : 2.5);
  p.pivot.rotation.x = lerp(p.pivot.rotation.x, p.under ? 1.35 + clamp(-p.vy * .08, -.4, .4) : 1.25, Math.min(1, dt * 5));
  p.arms[0].rotation.x = -1.6 + Math.sin(st) * 1.6; p.arms[1].rotation.x = -1.6 - Math.sin(st) * 1.6; p.arms[0].rotation.z = -.4; p.arms[1].rotation.z = .4;
  p.feet[0].position.z = .05 + Math.sin(st * 1.6) * .18; p.feet[1].position.z = .05 - Math.sin(st * 1.6) * .18;
  p.g.position.set(p.x, p.y, p.z); p.g.rotation.y = p.yaw;
  if (mag > .3 && !p.under && Math.random() < dt * 8) particle(p.x - Math.sin(p.yaw) * 1, SURF + .1, p.z - Math.cos(p.yaw) * 1, rand(-1, 1), 1.5, rand(-1, 1), 0xffffff, .2, .4, 6);
  // air meter
  const a = clamp((p.air ?? AIR) / AIR, 0, 1), bar = hud.querySelector('.air'); bar.firstChild.style.width = (a * 100) + '%'; bar.classList.toggle('low', a < .3);
  p.onGround = false; p.state = 'ok';
};

// ---------------- fishing ----------------
const SPECIES = [
  { n: 'Sardine', c: 0x9fc4e8, w: 30, cm: [12, 20], pay: 4, pull: .6 },
  { n: 'Sea bream', c: 0xd9dbe3, w: 22, cm: [20, 35], pay: 8, pull: .9 },
  { n: 'Red mullet', c: 0xff6b5b, w: 18, cm: [15, 28], pay: 9, pull: .8 },
  { n: 'Parrotfish', c: 0x4dd6c8, w: 12, cm: [25, 45], pay: 14, pull: 1.1 },
  { n: 'Octopus', c: 0xb98cff, w: 8, cm: [30, 70], pay: 18, pull: 1.3 },
  { n: 'Grouper', c: 0x8a5a3c, w: 6, cm: [50, 100], pay: 28, pull: 1.6 },
  { n: 'Golden fish', c: 0xffd23f, w: 2, cm: [40, 60], pay: 60, pull: 1.9 },
];
let F = null, fui = null, rod = null, line = null, bob = null;
function fishUi() {
  if (fui) return fui;
  fui = document.createElement('div'); fui.id = 'fishH';
  fui.innerHTML = `<div class="fmsg"></div><div class="meter"><i></i></div><div class="tension"><b></b><i></i><em></em></div><div class="prog"><i></i></div><div class="card"></div><button class="fbtn"></button><button class="fx">✕</button>`;
  const st = document.createElement('style'); st.textContent = `#fishH{position:fixed;inset:0;z-index:16;pointer-events:none;font-family:"Baloo 2",system-ui;color:#2b2140;display:none}#fishH.on{display:block}
#fishH .fmsg{position:absolute;top:22%;left:0;right:0;text-align:center;font:900 34px/1 "Baloo 2",system-ui;color:#fff;-webkit-text-stroke:2px #2b2140;paint-order:stroke}
#fishH .meter,#fishH .tension,#fishH .prog{position:absolute;left:50%;transform:translateX(-50%);width:min(70vw,300px);height:22px;border-radius:12px;background:rgba(255,255,255,.85);overflow:hidden;display:none;box-shadow:0 3px 0 rgba(0,0,0,.2)}
#fishH .meter{bottom:180px}#fishH .meter i{display:block;height:100%;background:linear-gradient(90deg,#7bdc5c,#ffd23f,#ff5b7a)}
#fishH .tension{bottom:210px}#fishH .tension b{position:absolute;top:0;bottom:0;background:rgba(123,220,92,.6)}#fishH .tension i{position:absolute;top:-2px;bottom:-2px;width:8px;margin-left:-4px;background:#2b2140;border-radius:4px}#fishH .tension em{position:absolute;right:6px;top:0;font:800 14px/22px system-ui;font-style:normal}
#fishH .prog{bottom:176px;height:14px}#fishH .prog i{display:block;height:100%;width:0;background:#3fb8ff}
#fishH .fbtn{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(24px,env(safe-area-inset-bottom));width:110px;height:110px;border-radius:50%;border:0;background:#3fb8ff;color:#fff;font:900 22px "Baloo 2",system-ui;box-shadow:0 7px 0 #2a7fb8;pointer-events:auto;touch-action:none}#fishH .fbtn:active,#fishH .fbtn.on{transform:translateY(5px);box-shadow:0 2px 0 #2a7fb8}
#fishH .fx{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));border:0;border-radius:16px;background:#fff;font:800 16px system-ui;padding:8px 14px;pointer-events:auto}
#fishH .card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.6);opacity:0;transition:.3s cubic-bezier(.2,1.5,.4,1);background:#fffaf5;border-radius:24px;padding:18px 26px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.25);min-width:220px}#fishH .card.on{opacity:1;transform:translate(-50%,-50%) scale(1)}#fishH .card svg{width:120px;height:80px}#fishH .card b{display:block;font:900 26px "Baloo 2",system-ui}#fishH .card small{display:block;font-weight:700;color:#8a7fb0}
body.fishing #hud>*:not(#toast):not(#note):not(#coins),body.fishing #bFire,body.fishing #bJump,body.fishing #bAct,body.fishing #bSwap,body.fishing #bHorn,body.fishing #joyBase,body.fishing #joyKnob,body.fishing #reticle{display:none!important}`;
  document.head.appendChild(st); document.body.appendChild(fui);
  const b = fui.querySelector('.fbtn');
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); press(true); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { b.classList.remove('on'); press(false); });
  fui.querySelector('.fx').onclick = () => stopFishing();
  addEventListener('keydown', e => { if (F && (e.code === 'Space' || e.code === 'KeyF') && !e.repeat) press(true); if (F && e.code === 'Escape') stopFishing(); });
  addEventListener('keyup', e => { if (F && (e.code === 'Space' || e.code === 'KeyF')) press(false); });
  return fui;
}
const fishSvg = col => `<svg viewBox="0 0 120 80"><path d="M10 40c20-26 60-30 82-8l20-16v48L92 48C70 70 30 66 10 40z" fill="#${col.toString(16).padStart(6, '0')}"/><circle cx="30" cy="36" r="5" fill="#2b2140"/><path d="M50 24c4 10 4 22 0 32" stroke="#2b2140" stroke-opacity=".3" stroke-width="4" fill="none"/></svg>`;
export function startFishing() {
  if (F) return; fishUi(); const p = G.player;
  F = { st: 'cast', t: 0, power: 0, dir: 1, tension: .3, prog: 0, fish: null, held: false, wait: 0 };
  document.body.classList.add('fishing'); fui.classList.add('on'); G.fishing = true;
  p.yaw = 0; G.camYaw = 0;
  if (!rod) { rod = new THREE.Group(); mesh(cyl(.035, .05, 3.4, 6), mat(0x8a5a3c), 0, -1.7, 0, rod); mesh(cyl(.12, .12, .2, 10), mat(0x4a4658), 0, -.3, .1, rod); rod.position.set(0, -.6, .1); rod.rotation.x = -.6; }
  p.arms[1].add(rod); rod.visible = true;
  if (!bob) { bob = new THREE.Group(); mesh(sph(.16, 10), mat(0xff3b4d), 0, .08, 0, bob); mesh(sph(.16, 10), mat(0xffffff), 0, -.08, 0, bob); G.scene.add(bob); line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff })); line.frustumCulled = false; G.scene.add(line); }
  bob.visible = false; line.visible = false;
  setMsg('Tap CAST when the bar is full!'); setBtn('CAST');
}
export function stopFishing() {
  if (!F) return; F = null; G.fishing = false; document.body.classList.remove('fishing'); fui.classList.remove('on');
  if (rod) rod.parent?.remove(rod); if (bob) bob.visible = false; if (line) line.visible = false; fui.querySelector('.card').classList.remove('on');
}
function setMsg(t) { fui.querySelector('.fmsg').textContent = t; }
function setBtn(t) { fui.querySelector('.fbtn').textContent = t; }
function press(down) {
  if (!F) return; F.held = down; if (!down) return;
  if (F.st === 'cast') { F.st = 'fly'; F.t = 0; const d = 6 + F.power * 20; F.bx = G.player.x + rand(-2, 2); F.bz = G.player.z + d; tone(500, .2, 'sine', .1, 200); setMsg(''); setBtn('…'); fui.querySelector('.meter').style.display = 'none'; }
  else if (F.st === 'bite') { F.st = 'reel'; F.t = 0; F.tension = .45; F.prog = .1; SFX.ding?.(); setMsg('Hold REEL! Keep it green!'); setBtn('REEL'); fui.querySelector('.tension').style.display = fui.querySelector('.prog').style.display = 'block'; }
  else if (F.st === 'wait') { setMsg('Not yet… wait for the dip!'); F.wait += 1.5; }
  else if (F.st === 'done') { fui.querySelector('.card').classList.remove('on'); F.st = 'cast'; F.power = 0; setMsg('Tap CAST when the bar is full!'); setBtn('CAST'); bob.visible = false; line.visible = false; }
}
function pickSpecies() { const tot = SPECIES.reduce((a, s) => a + s.w, 0); let r = Math.random() * tot; for (const s of SPECIES) { r -= s.w; if (r <= 0) return s; } return SPECIES[0]; }
export function fishTick(dt) {
  if (!F) return; const p = G.player; F.t += dt;
  const tip = _tip.set(0, -3.4, 0); if (rod) { rod.updateWorldMatrix(true, false); tip.applyMatrix4(rod.matrixWorld); }
  if (F.st === 'cast') { F.power += F.dir * dt * 1.4; if (F.power > 1) { F.power = 1; F.dir = -1; } if (F.power < 0) { F.power = 0; F.dir = 1; } const m = fui.querySelector('.meter'); m.style.display = 'block'; m.firstChild.style.width = (F.power * 100) + '%'; }
  if (F.st === 'fly') { const k = Math.min(1, F.t / .7); bob.visible = line.visible = true; bob.position.set(lerp(tip.x, F.bx, k), lerp(tip.y, SURF + .1, k) + Math.sin(k * Math.PI) * 4, lerp(tip.z, F.bz, k)); if (k >= 1) { F.st = 'wait'; F.wait = rand(2, 6); F.t = 0; splash(F.bx, F.bz, 6); setMsg('Wait for a bite…'); } }
  if (F.st === 'wait') { bob.position.set(F.bx, SURF + .1 + Math.sin(G.t * 2) * .05, F.bz); if (F.t > F.wait) { F.st = 'bite'; F.t = 0; F.fish = pickSpecies(); setMsg('BITE! STRIKE NOW!'); setBtn('STRIKE'); tone(880, .1, 'square', .1); noise(.1, .2, 1800); } }
  if (F.st === 'bite') { bob.position.set(F.bx, SURF - .25 + Math.sin(G.t * 30) * .12, F.bz); if (Math.random() < dt * 20) particle(F.bx, SURF + .1, F.bz, rand(-1, 1), 2, rand(-1, 1), 0xffffff, .14, .3, 8); if (F.t > .95) { F.st = 'wait'; F.wait = rand(2, 5); F.t = 0; setMsg('Too slow! It got away… wait again'); setBtn('…'); } }
  if (F.st === 'reel') {
    // the fish pulls in bursts; holding REEL raises tension and drags it in
    const f = F.fish, pull = (Math.sin(F.t * 2.3 * f.pull) * .5 + .5) * f.pull;
    F.tension = clamp(F.tension + (F.held ? .55 : -.6) * dt + pull * .25 * dt * (F.held ? 1 : .3), 0, 1);
    const green = F.tension > .3 && F.tension < .78;
    F.prog = clamp(F.prog + (F.held && green ? .22 / f.pull : -.05) * dt, 0, 1);
    const T = fui.querySelector('.tension'); T.querySelector('b').style.left = '30%'; T.querySelector('b').style.width = '48%'; T.querySelector('i').style.left = (F.tension * 100) + '%'; T.querySelector('em').textContent = F.tension > .78 ? 'Too tight!' : F.tension < .3 ? 'Too slack!' : '';
    fui.querySelector('.prog i').style.width = (F.prog * 100) + '%';
    const k = F.prog; bob.position.set(lerp(F.bx, p.x, k * .9), SURF + Math.sin(G.t * 12) * .1, lerp(F.bz, p.z + 3, k * .9));
    if (F.tension >= 1) { lost('SNAP! The line broke!'); }
    else if (F.prog <= 0 && F.t > 2) lost('It got away!');
    else if (F.prog >= 1) caught();
    if (Math.random() < dt * 8) tone(200 + F.tension * 400, .03, 'square', .02);
  }
  if (line.visible) { const P = line.geometry.attributes.position; P.setXYZ(0, tip.x, tip.y, tip.z); P.setXYZ(1, bob.position.x, bob.position.y, bob.position.z); P.needsUpdate = true; }
  p.arms[1].rotation.x = F.st === 'reel' ? -1.2 + Math.sin(G.t * 20) * .1 : F.st === 'cast' ? -2.4 + F.power * .6 : -1.1; p.arms[1].rotation.z = .3;
}
function lost(t) { F.st = 'done'; setMsg(t); setBtn('AGAIN'); SFX.bonk?.(); fui.querySelector('.tension').style.display = fui.querySelector('.prog').style.display = 'none'; }
function caught() {
  const f = F.fish, cm = Math.round(rand(f.cm[0], f.cm[1])), pay = Math.round(f.pay * (cm / f.cm[1] + .5));
  G.save.fish ??= {}; const first = !G.save.fish[f.n]; G.save.fish[f.n] = (G.save.fish[f.n] || 0) + 1; persist();
  addCoins(pay); SFX.yay?.(); burst(G.player.x, 2, G.player.z + 2, 20, [f.c, 0xffffff], 4, .2, 1, -2);
  const c = fui.querySelector('.card'); c.innerHTML = fishSvg(f.c) + `<b>${f.n}</b><small>${cm} cm · +${pay} coins${first ? ' · NEW!' : ''}</small>`; c.classList.add('on');
  F.st = 'done'; setMsg(''); setBtn('AGAIN'); fui.querySelector('.tension').style.display = fui.querySelector('.prog').style.display = 'none';
  G.speak?.('narrator', (first ? 'A new fish! ' : '') + 'You caught a ' + f.n + '!', 2); G.onCatch?.(f);
}

// ---------------- jobs at the beach: Fisher and Lifeguard ----------------
G.extraEvents = { ...(G.extraEvents || {}),
  fisher() {
    let n = 0; G.onMessage?.('Fish Market', 'We need 3 fresh fish! Go fishing at the end of the pier.', '🎣');
    G.onCatch = () => { n++; toast(n + '/3'); };
    return {
      update() { G.objective = n < 3 ? { icon: '🎣', text: 'Catch fish ' + n + '/3', x: G.fishSpot.x, z: G.fishSpot.z } : null; if (n >= 3) { G.onCatch = null; stopFishing(); G.endEvent('Fresh fish delivered!', 18); } },
      cleanup() { G.onCatch = null; },
    };
  },
  rescue() {
    const p = G.player, x = rand(-150, 200), z = rand(SEA + 22, SEA + 55);
    const c = G.spawnPedT({ type: Math.random() < .5 ? 'kid' : 'norm' }); c.x = x; c.z = z; c.state = 'rescue'; c.y = SURF - 1.2; c.waving = true; c.drown = true; say(c, 'Help! Help!', 3);
    G.onMessage?.('Lifeguard Tower', 'Someone is in trouble in the water! Swim out and bring them back to the beach!', '🛟');
    let carried = false;
    return {
      update(dt) {
        c.y = SURF - 1.2 + Math.sin(G.t * 3) * .15; c.g.position.set(c.x, c.y, c.z);
        if (!carried) { G.objective = { icon: '🛟', text: 'Rescue!', x: c.x, z: c.z }; if (p.swimming && Math.hypot(c.x - p.x, c.z - p.z) < 2.6) { carried = true; SFX.ding?.(); say(c, 'Thank you!!', 2); } if (Math.random() < dt * .4) say(c, pick(['Help!', 'Over here!', 'Hurry!']), 1.5); }
        else { c.x = lerp(c.x, p.x - Math.sin(p.yaw) * 1.4, Math.min(1, dt * 6)); c.z = lerp(c.z, p.z - Math.cos(p.yaw) * 1.4, Math.min(1, dt * 6)); G.objective = { icon: '🏖️', text: 'To the beach', x: c.x, z: SEA - 8 };
          if (c.z < SEA + 1) { c.drown = false; c.waving = false; c.state = 'idle'; c.st = 3; c.y = 0; say(c, 'You saved me! You\'re a hero!', 2.5); G.addHonor?.(15); G.endEvent('Swimmer rescued!', 25); } }
      },
      cleanup() { if (c.drown) { c.dead = true; G.scene.remove(c.g); } },
    };
  },
};
