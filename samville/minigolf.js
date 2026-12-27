// Mini golf: six crazy holes on their own little island course.
// Drag back from anywhere on the screen like a slingshot: the arrow shows where the ball goes and how hard.
// Let go to putt. Walls bounce, bumpers boing, the windmill blocks the gap, the volcano pushes you off.
import { G, THREE, GRAD, CFG, clamp, lerp, rand, pick, mat, mesh, sph, cyl, toast, SFX, tone, noise, addCoins, persist } from './core.js';

const OX = -3000, OZ = 3000; // the course lives far from town, like the tennis stadium
const BR = .3;
// each hole: outline (walls) as a closed polygon, tee, cup, par, and extras
const HOLES = [
  { name: 'Warm-up', par: 2, poly: [[-2, -8], [2, -8], [2, 8], [-2, 8]], tee: [0, -6], cup: [0, 6] },
  { name: 'Round the bend', par: 3, poly: [[-2, -8], [2, -8], [2, 2], [10, 2], [10, 6], [-2, 6]], tee: [0, -6], cup: [8, 4] },
  { name: 'Bumper alley', par: 3, poly: [[-3.5, -9], [3.5, -9], [3.5, 9], [-3.5, 9]], tee: [0, -7.5], cup: [0, 7.5], bumpers: [[-1.6, -2, .8], [1.6, -2, .8], [0, 1.8, .9], [-1.8, 5, .6], [1.8, 5, .6]] },
  { name: 'Windmill', par: 3, poly: [[-2, -9], [2, -9], [2, 9], [-2, 9]], tee: [0, -7.5], cup: [0, 7.5], mill: [0, 0] },
  { name: 'Zig-zag', par: 3, poly: [[-4, -9], [4, -9], [4, 9], [-4, 9]], tee: [-2.5, -7.5], cup: [2.5, 7.5], inner: [[[-4, -3], [1.5, -3]], [[-1.5, 3], [4, 3]]] },
  { name: 'Volcano', par: 4, poly: [[-6, -9], [6, -9], [6, 9], [-6, 9]], tee: [0, -7.5], cup: [0, 3], hill: [0, 3, 4.5] },
];
let M = null, root = null, hud = null, ball = null, ui = null;
const segs = h => { const P = h.poly, S = []; for (let i = 0; i < P.length; i++) S.push([P[i], P[(i + 1) % P.length]]); for (const s of h.inner || []) S.push(s); return S; };
const hx = (h, i) => i * 26; // holes sit side by side
function build() {
  root = new THREE.Group(); root.position.set(OX, 0, OZ); G.scene.add(root);
  const ground = mesh(new THREE.BoxGeometry(200, .4, 60), mat(0x58c96a), 60, -.2, 0, root);
  HOLES.forEach((h, i) => {
    const x0 = hx(h, i), g = new THREE.Group(); g.position.x = x0; root.add(g); h.g = g;
    // felt: a shape from the outline, with mown stripes
    const sh = new THREE.Shape(); h.poly.forEach(([x, z], k) => k ? sh.lineTo(x, -z) : sh.moveTo(x, -z));
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#3fbf6a' : '#4fd47b'; x.fillRect(0, k * 8, 64, 8); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.25, .25); t.colorSpace = THREE.SRGBColorSpace;
    const felt = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD })); felt.rotation.x = -Math.PI / 2; felt.position.y = .02; felt.receiveShadow = true; g.add(felt);
    // walls
    for (const [[ax, az], [bx, bz]] of segs(h)) { const L = Math.hypot(bx - ax, bz - az), w = mesh(new THREE.BoxGeometry(L + .3, .45, .3), mat(pick([0xff8a3d, 0xff4f8b, 0x7a5cff])), (ax + bx) / 2, .22, (az + bz) / 2, g); w.rotation.y = -Math.atan2(bz - az, bx - ax); w.castShadow = true; }
    // cup and flag
    mesh(cyl(.55, .55, .05, 20), mat(0x1a1a2a), h.cup[0], .03, h.cup[1], g);
    mesh(cyl(.04, .04, 2.4, 6), mat(0xffffff), h.cup[0], 1.2, h.cup[1], g);
    const flag = mesh(new THREE.BoxGeometry(.9, .55, .03), mat(0xff3b5c), h.cup[0] + .45, 2.1, h.cup[1], g); h.flag = flag;
    mesh(cyl(.35, .35, .03, 16), mat(0xffffff), h.tee[0], .03, h.tee[1], g);
    for (const [bx, bz, r] of h.bumpers || []) { mesh(cyl(r, r, .6, 20), mat(0xffd23f, { emissive: 0x7a5a00 }), bx, .3, bz, g); mesh(cyl(r * .6, r * .6, .62, 16), mat(0xff4f8b), bx, .31, bz, g); }
    if (h.mill) { const [mx, mz] = h.mill; mesh(new THREE.BoxGeometry(3, 3.4, 1.6), mat(0xfff1c4), mx - 2.7, 1.7, mz, g); mesh(new THREE.BoxGeometry(3, 3.4, 1.6), mat(0xfff1c4), mx + 2.7, 1.7, mz, g);
      mesh(new THREE.ConeGeometry(4.2, 2, 4), mat(0xff4f8b), mx, 4.4, mz, g).rotation.y = Math.PI / 4; const hub = new THREE.Group(); hub.position.set(mx, 2.6, mz + .9); g.add(hub);
      for (let k = 0; k < 4; k++) { const b = mesh(new THREE.BoxGeometry(.5, 3.6, .1), mat(0xffffff), 0, 1.8, 0); const a = new THREE.Group(); a.rotation.z = k * Math.PI / 2; a.add(b); hub.add(a); } h.hub = hub; }
    if (h.hill) { const [cx, cz, r] = h.hill; const m = mesh(new THREE.ConeGeometry(r, 1.6, 28, 1, true), mat(0x8a5a3a), cx, .8, cz, g); const lava = mesh(cyl(.9, .9, .1, 16), mat(0xff6a1f, { emissive: 0xff3a00 }), cx, 1.62, cz, g); h.lava = lava; }
    // little scenery
    for (let k = 0; k < 4; k++) { const tx = rand(-9, 9), tz = rand(-11, 11); if (Math.abs(tx) < 7) continue; mesh(sph(rand(.8, 1.4), 10, 8), mat(pick([0x3fbf6a, 0x58d47e, 0xff8fb8])), tx, .8, tz, g); }
  });
  ball = mesh(sph(BR, 16, 12), mat(0xffffff), 0, BR, 0); ball.castShadow = true; G.scene.add(ball);
  const arr = new THREE.Group(); for (let k = 0; k < 8; k++) mesh(sph(.12, 8, 6), mat(0xffffff, { emissive: 0xffffff }), 0, 0, k * .6, arr); arr.add(mesh(new THREE.ConeGeometry(.3, .6, 10).rotateX(Math.PI / 2), mat(0xffd23f, { emissive: 0xffb000 }), 0, 0, 5)); G.scene.add(arr); ui = arr;
}
function worldOf(h, i, x, z) { return [OX + hx(h, i) + x, OZ + z]; }
// height of the volcano slope (only on the last hole)
function hillH(h, x, z) { if (!h.hill) return 0; const [cx, cz, r] = h.hill, d = Math.hypot(x - cx, z - cz); return d < r ? 1.6 * (1 - d / r) : 0; }
function setHole(i) {
  const h = HOLES[i]; M.i = i; M.strokes = 0; M.bx = h.tee[0]; M.bz = h.tee[1]; M.vx = M.vz = 0; M.moving = false; M.sunk = false;
  M.aim = Math.atan2(h.cup[0] - h.tee[0], h.cup[1] - h.tee[1]); M.camYaw = M.aim; M.drag = null; renderHud(); tone(520, .1, 'triangle', .08); tone(780, .12, 'triangle', .08, null, .1);
}
export function startGolf() {
  if (G.mini || G.tennisOn) return;
  if (!root) build(); root.visible = true; ball.visible = true;
  M = { i: 0, total: 0, scores: [] }; G.mini = { tick, kind: 'golf' }; G.player.g.visible = false;
  document.body.classList.add('tn', 'mini'); makeHud(); setHole(0);
  toast('Drag back anywhere and let go to putt!', 3);
}
function endGolf() {
  G.mini = null; document.body.classList.remove('tn', 'mini'); root.visible = false; ball.visible = false; ui.visible = false; hud.remove(); hud = null; G.player.g.visible = true; G.camSnap = true;
}
function makeHud() {
  hud = document.createElement('div'); hud.id = 'golfH';
  hud.innerHTML = `<style>#golfH{position:fixed;inset:0;z-index:18;font-family:"Baloo 2",system-ui;color:#2b2140;touch-action:none}
  #golfH .top{position:absolute;left:10px;right:10px;top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;align-items:center}
  #golfH .pill{background:#fffaf5;border-radius:18px;padding:5px 14px;font-weight:900;font-size:17px;box-shadow:0 4px 0 rgba(43,33,64,.2)}
  #golfH .x{border:0;background:#ff4f6d;color:#fff}#golfH .pow{position:absolute;left:50%;bottom:calc(max(20px,env(safe-area-inset-bottom)) + 20px);transform:translateX(-50%);width:200px;height:16px;border-radius:9px;background:rgba(255,255,255,.6);overflow:hidden;display:none}
  #golfH .pow i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7bdc5c,#ffd23f,#ff4f6d)}#golfH .big{position:absolute;left:0;right:0;top:38%;text-align:center;font-size:54px;font-weight:900;color:#fff;-webkit-text-stroke:3px #2b2140;opacity:0;transition:.3s}</style>
  <div class="top"><button class="pill x">✕</button><div class="pill" id="gH"></div><div class="pill" id="gS"></div></div><div class="pow"><i></i></div><div class="big" id="gBig"></div>`;
  document.body.appendChild(hud); hud.querySelector('.x').onclick = endGolf;
  hud.addEventListener('pointerdown', e => { if (e.target.closest('button') || M.moving || M.sunk) return; M.drag = { x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, base: M.camYaw }; hud.querySelector('.pow').style.display = 'block'; });
  hud.addEventListener('pointermove', e => { if (M.drag) { M.drag.cx = e.clientX; M.drag.cy = e.clientY; } });
  const up = () => { if (!M.drag) return; const p = power(); M.drag = null; hud.querySelector('.pow').style.display = 'none'; if (p > .06) putt(p); };
  hud.addEventListener('pointerup', up); hud.addEventListener('pointercancel', up);
}
function power() { const d = M.drag; if (!d) return 0; const dx = d.cx - d.x, dy = d.cy - d.y; const L = Math.hypot(dx, dy); if (L > 8) M.aim = d.base + aimFromDrag(dx, dy); return clamp(L / (Math.min(innerWidth, innerHeight) * .45), 0, 1); }
// pulling down = shoot forward (away from the camera), pulling left = shoot right, like a slingshot
function aimFromDrag(dx, dy) { return Math.atan2(-dx, Math.max(1, dy)) * .9; }
function putt(p) { const a = M.aim, sp = 3 + p * 15; M.vx = Math.sin(a) * sp; M.vz = Math.cos(a) * sp; M.moving = true; M.strokes++; renderHud(); tone(260 + p * 300, .08, 'square', .08); noise(.05, .15, 1500); G.vfx?.ring(...ballW(), .2, 0xffffff, .8, .2, 2); }
function ballW() { const h = HOLES[M.i], [x, z] = worldOf(h, M.i, M.bx, M.bz); return [x, hillH(h, M.bx, M.bz) + BR, z]; }
function renderHud() { if (!hud) return; const h = HOLES[M.i]; hud.querySelector('#gH').textContent = `Hole ${M.i + 1}: ${h.name} · Par ${h.par}`; hud.querySelector('#gS').textContent = `Shots ${M.strokes} · Total ${M.total + M.strokes}`; }
function big(t, col = '#ffd23f') { const b = hud.querySelector('#gBig'); b.textContent = t; b.style.color = col; b.style.opacity = 1; b.style.transform = 'scale(1.1)'; setTimeout(() => { b.style.opacity = 0; b.style.transform = 'scale(1)'; }, 1400); }
function tick(dt) {
  const h = HOLES[M.i], t = G.t;
  if (h.hub) h.hub.rotation.z = t * 1.3;
  for (const H of HOLES) if (H.flag) H.flag.rotation.y = Math.sin(t * 3 + H.par) * .3;
  if (h.lava && Math.random() < dt * 6) { const [x, y, z] = [OX + hx(h, M.i) + h.hill[0], 1.7, OZ + h.hill[1]]; G.vfx?.glow(x + rand(-.4, .4), y, z + rand(-.4, .4), 0, rand(1, 2), 0, 0xff6a1f, .3, 1, -1, 0, 2.5); }
  if (M.moving) {
    const steps = 4, d = dt / steps;
    for (let s = 0; s < steps; s++) {
      // slope push on the volcano
      if (h.hill) { const [cx, cz, r] = h.hill, dx = M.bx - cx, dz = M.bz - cz, L = Math.hypot(dx, dz); if (L < r && L > 1) { M.vx += dx / L * 6 * d; M.vz += dz / L * 6 * d; } }
      M.bx += M.vx * d; M.bz += M.vz * d;
      for (const [[ax, az], [bx, bz]] of segs(h)) {   // walls
        const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez, u = clamp(((M.bx - ax) * ex + (M.bz - az) * ez) / L2, 0, 1), px = ax + ex * u, pz = az + ez * u, dx = M.bx - px, dz = M.bz - pz, dl = Math.hypot(dx, dz);
        if (dl < BR + .15 && dl > 0) { const nx = dx / dl, nz = dz / dl, vn = M.vx * nx + M.vz * nz; if (vn < 0) { M.vx -= 1.75 * vn * nx; M.vz -= 1.75 * vn * nz; if (-vn > 1.5) { tone(180 + -vn * 20, .05, 'square', .05); G.vfx?.impact(...ballW(), 0xffffff, .3, false); } } M.bx = px + nx * (BR + .15); M.bz = pz + nz * (BR + .15); }
      }
      for (const [bx, bz, r] of h.bumpers || []) { const dx = M.bx - bx, dz = M.bz - bz, dl = Math.hypot(dx, dz); if (dl < r + BR) { const nx = dx / dl, nz = dz / dl, vn = M.vx * nx + M.vz * nz; if (vn < 0) { M.vx -= 2.6 * vn * nx; M.vz -= 2.6 * vn * nz; tone(700, .08, 'sine', .08, 1000); G.vfx?.impact(...ballW(), 0xffd23f, .6, false); } M.bx = bx + nx * (r + BR); M.bz = bz + nz * (r + BR); } }
      if (h.mill && Math.abs(M.bz - h.mill[1]) < .85) {
        // the windmill: solid house either side, a gap in the middle that a blade sweeps past every so often
        const ang = (t * 1.3) % (Math.PI / 2), blocked = Math.abs(M.bx - h.mill[0]) > 1.1 || ang < .45 || ang > 1.12;
        if (blocked) { const from = Math.sign(M.bz - h.mill[1] || -M.vz); M.vz = Math.abs(M.vz) * .55 * from; M.bz = h.mill[1] + from * .86; if (Math.abs(M.vz) > .5) tone(160, .06, 'square', .06); }
      }
    }
    const k = Math.exp(-dt * 1.1); M.vx *= k; M.vz *= k;
    const sp = Math.hypot(M.vx, M.vz), cd = Math.hypot(M.bx - h.cup[0], M.bz - h.cup[1]);
    if (cd < .55 && sp < 8) sink(); else if (cd < .55) { M.vx *= .8; M.vz *= .8; }
    else if (sp < .25) { M.vx = M.vz = 0; M.moving = false; M.aim = Math.atan2(h.cup[0] - M.bx, h.cup[1] - M.bz); }
  }
  const [x, y, z] = ballW(); ball.position.set(x, y, z); ball.rotation.x += M.vz * dt * 3; ball.rotation.z -= M.vx * dt * 3;
  // aim arrow while dragging
  const p = M.drag ? power() : 0; ui.visible = !!M.drag && !M.moving; if (ui.visible) { ui.position.set(x, y, z); ui.rotation.y = M.aim; ui.scale.setScalar(.3 + p * 1.1); hud.querySelector('.pow i').style.width = p * 100 + '%'; }
  // camera: behind the ball, looking along the aim (eases round while rolling)
  const want = M.moving ? Math.atan2(M.vx || .01, M.vz || .01) : M.drag ? M.drag.base : M.aim; M.camYaw += (((want - M.camYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * (M.moving ? 1.2 : 4));
  const cam = G.camera, port = innerWidth < innerHeight, back = port ? 9 : 7.5, up = port ? 7.5 : 5.5;
  cam.position.lerp(new THREE.Vector3(x - Math.sin(M.camYaw) * back, y + up, z - Math.cos(M.camYaw) * back), Math.min(1, dt * 5)); cam.lookAt(x + Math.sin(M.camYaw) * 4, 0, z + Math.cos(M.camYaw) * 4);
  cam.fov = port ? 62 : 50; cam.updateProjectionMatrix();
}
function sink() {
  const h = HOLES[M.i], s = M.strokes, d = s - h.par; M.sunk = true; M.moving = false; M.vx = M.vz = 0; M.total += s; M.scores.push(s);
  const word = s === 1 ? 'HOLE IN ONE!' : d <= -2 ? 'EAGLE!' : d === -1 ? 'BIRDIE!' : d === 0 ? 'PAR!' : d === 1 ? 'BOGEY' : 'IN!';
  big(word, s === 1 ? '#ff4f8b' : d < 0 ? '#ffd23f' : '#ffffff'); const [x, y, z] = ballW(); G.vfx?.impact(x, y, z, 0xffd23f, s === 1 ? 3 : 1.5, false);
  for (let k = 0; k < (s === 1 ? 60 : 24); k++) G.vfx?.blob(x, y, z, rand(-4, 4), rand(6, 12), rand(-4, 4), pick([0xff4f8b, 0xffd23f, 0x5ff6ff, 0x7dff2b]), .12, 2, 8, 1);
  SFX.yay?.(); addCoins(Math.max(5, 25 - d * 8) + (s === 1 ? 50 : 0), x, y, z);
  setTimeout(() => { if (!M) return; if (M.i + 1 < HOLES.length) setHole(M.i + 1); else finish(); }, 2000);
}
function finish() {
  const par = HOLES.reduce((a, h) => a + h.par, 0), best = G.save.golfBest; if (!best || M.total < best) { G.save.golfBest = M.total; persist(); }
  big(`${M.total} shots! (par ${par})`, '#ffd23f'); toast(`Course done in ${M.total}! Best: ${G.save.golfBest}`, 4); setTimeout(endGolf, 3000);
}
// a golf flag sign in the park: walk up to it to play
let sign = null;
export function golfTick() {
  if (!sign && G.spots?.park) { const s = G.spots.park; sign = new THREE.Group(); sign.position.set(s.x + 14, 0, s.z + 14); mesh(cyl(.08, .08, 3.4, 6), mat(0xffffff), 0, 1.7, 0, sign); mesh(new THREE.BoxGeometry(1.6, 1, .05), mat(0x3fbf6a, { emissive: 0x1a6a30 }), .8, 3, 0, sign); mesh(cyl(1.4, 1.4, .05, 20), mat(0x4fd47b), 0, .03, 0, sign); G.scene.add(sign); G.golfSpot = sign.position; }
  if (sign && !G.mini && !G.room) { sign.rotation.y += .01; const p = G.player; if (Math.hypot(p.x - sign.position.x, p.z - sign.position.z) < 2 && p.mode === 'foot' && !G.golfAsked) { G.golfAsked = true; startGolf(); } else if (Math.hypot(p.x - sign.position.x, p.z - sign.position.z) > 5) G.golfAsked = false; }
}
G.startGolf = startGolf;
{ const st = document.createElement('style'); st.textContent = 'body.mini #hud>*:not(#toast):not(#note),body.mini #bFire,body.mini #bJump,body.mini #bAct,body.mini #bSwap,body.mini #bHorn,body.mini #friends,body.mini #reticle,body.mini #lock,body.mini #joyHint,body.mini #miniTag,body.mini #turf,body.mini #spearB,body.mini #diveB{display:none!important}'; document.head.appendChild(st); }
