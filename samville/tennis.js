// 3D tennis on the town court, in the spirit of Mario Tennis without the power-ups.
// • Four shots: Topspin (fast, dips and kicks), Slice (low, floaty, skids), Lob (high and deep) and
//   Drop (slice while pulling the stick back). Press a shot button EARLY and it charges: faster, sharper.
// • Aim with the stick as you hit. Timing matters: meet the ball beside you for a PERFECT hit.
// • The ball is heavy: real gravity, spin that bends its flight and changes its bounce, a net, lines.
// • Serve: tap to toss, tap again at the top for a big serve.
// • Real scoring (15-30-40, deuce, advantage), best of 3 games, slow motion on close calls, a crowd,
//   and a commentator.
// • Against the coach (AI) or a friend in multiplayer: each player owns their own hits and sends them;
//   both phones fly the ball with the same physics, so it stays smooth.
import { G, THREE, GRAD, CFG, lerp, clamp, rand, pick, say, toast, SFX, burst, mat, mesh, sph, cyl, shadow, addCoins, tone, noise, bakeGroup, particle } from './core.js';
import { makeCharacter, animChar, setFace, setHat } from './actors.js';
import { inp } from './ui.js';
import { myName } from './net.js';
import { iconSvg } from './icons.js';
import { loadMinis, makeMini, play as skPlay, attachRacket, update as skUpdate } from './tchar.js';

// ---------------- court ----------------
const HL = 19, HW = 8.8, SL = 10, NET = 1.62, GY = .24, BR = .22, GRAV = 19, SW = .4; // lower gravity + longer flight times = big readable arcs like Mario Tennis
let CX = 0, CZ = 0;
const W = (x, z) => [CX + x, CZ + z];

// ---------------- state ----------------
let M = null;                      // the match
const ball = { x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, live: false, bounces: 0, by: 0, serve: false, type: 'top', trail: [], held: null };
let tgtM, tgtC, glowM, aimM, ballM, ringM, markM, trailM, racketGeo, hud = null, scale = 1, slowT = 0, hitStop = 0, acc = 0;
const SHOTS = {
  top: { T: 1.25, spin: 1, depth: 15.5, col: 0xff8a3d, name: 'Topspin' },
  slice: { T: 1.4, spin: -.55, depth: 13.5, col: 0x3fb8ff, name: 'Slice' },
  lob: { T: 2.3, spin: .15, depth: 16.5, col: 0x7bdc5c, name: 'Lob' },
  drop: { T: 1.25, spin: -.7, depth: 4.5, col: 0xb98cff, name: 'Drop shot' },
  smash: { T: .62, spin: .3, depth: 13, col: 0xff3d6b, name: 'Smash' },
  serve: { T: 1.05, spin: .4, depth: 7.5, col: 0xffd23f, name: 'Serve' },
};

// ---------------- the stadium: its own room, far from town ----------------
const ARENA = { x: -3000, z: -3000 };
let arena = null, arenaBits = [];
function boardTex(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 512, 64); x.fillStyle = fg; x.font = '900 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function buildArena() {
  if (arena) { for (const o of arenaBits) o.visible = true; return; }
  const g = new THREE.Group(), AX = ARENA.x, AZ = ARENA.z;
  const B = (w, h, d, col, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col)); m.position.set(AX + x, y, AZ + z); g.add(m); return m; };
  B(140, .4, 150, 0x2f8f6a, 0, -.2, 0);                 // grounds
  B(34, .2, 56, 0x3a5fc4, 0, .03, 0);                    // run-off
  B(18, .2, 38, 0x2e9be0, 0, .07, 0);                    // court
  const L = 0xffffff, ln = (x, z, w, d) => B(w, .05, d, L, x, .19, z);
  ln(-8.8, 0, .22, 38); ln(8.8, 0, .22, 38); ln(0, -19, 17.8, .22); ln(0, 19, 17.8, .22); ln(0, 0, .16, 20); ln(0, -10, 17.6, .16); ln(0, 10, 17.6, .16);
  for (const s of [-1, 1]) { B(.24, 1.9, .24, 0x2b2140, s * 9.5, .95, 0); }
  B(19, .16, .16, 0xffffff, 0, 1.62, 0);                 // net tape
  // tiered stands down both sides and behind both ends
  const seatCols = [0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0xb98cff];
  for (const s of [-1, 1]) for (let r = 0; r < 8; r++) {
    B(2.3, .7 + r * .8, 58 + r * 4.6, r % 2 ? 0x5a5070 : 0x6b6182, s * (19.5 + r * 2.3), (.7 + r * .8) / 2, 0);
    B(2.1, .12, 58 + r * 4.6, seatCols[r % 5], s * (19.5 + r * 2.3), .76 + r * .8, 0);
  }
  for (const e of [-1, 1]) for (let r = 0; r < 8; r++) {
    B(40 + r * 4.6, .7 + r * .8, 2.3, r % 2 ? 0x5a5070 : 0x6b6182, 0, (.7 + r * .8) / 2, e * (31 + r * 2.3));
    B(40 + r * 4.6, .12, 2.1, seatCols[(r + 2) % 5], 0, .76 + r * .8, e * (31 + r * 2.3));
  }
  B(1, 1.1, 58, 0x2b2140, -17.8, .55, 0); B(1, 1.1, 58, 0x2b2140, 17.8, .55, 0); // low walls round the court
  B(36, 1.1, 1, 0x2b2140, 0, .55, -29.4); B(36, 1.1, 1, 0x2b2140, 0, .55, 29.4);
  // the bowl: tall walls behind the stands so the stadium fills the view
  for (const s of [-1, 1]) { B(2, 13, 120, 0x4a4262, s * 39, 6.5, 0); B(2, 1.4, 120, 0xff4f8b, s * 38.2, 12.4, 0); }
  for (const e of [-1, 1]) { B(80, 26, 2, 0x4a4262, 0, 13, e * 50); B(80, 1.4, 2, 0xffd23f, 0, 12.4, e * 49.2); B(80, 1.4, 2, 0xff4f8b, 0, 25.3, e * 49.2); }
  // floodlight towers
  for (const [x, z] of [[-27, -36], [27, -36], [-27, 36], [27, 36]]) { B(.7, 22, .7, 0x8a85a0, x, 11, z); B(4.5, 2.2, .8, 0xfff4c8, x, 22.5, z); }
  // umpire chair
  B(1.2, 3, 1.2, 0xffffff, -10.6, 1.5, 0); B(1.6, .3, 1.6, 0x2b2140, -10.6, 3.1, 0);
  const m = bakeGroup(g); m.receiveShadow = true; m.castShadow = true; arenaBits.push(m);
  dressArena(AX, AZ);
  // see-through net
  const net = new THREE.Mesh(new THREE.PlaneGeometry(19, 1.45, 1, 1), new THREE.MeshBasicMaterial({ color: 0x1d1830, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false }));
  net.position.set(AX, .85, AZ); G.scene.add(net); arenaBits.push(net);
  // sponsor boards on the low walls
  const bt = boardTex('SAMVILLE OPEN  ✦  SAMVILLE OPEN', '#ff4f8b', '#ffffff'), bt2 = boardTex('TENNIS CLUB  ✦  ' + (CFG.kid || 'SAM').toUpperCase() + 'VILLE', '#2b2140', '#ffd23f');
  for (const [w, x, z, ry, t] of [[36, 0, -28.85, 0, bt], [36, 0, 28.85, Math.PI, bt], [58, -17.25, 0, Math.PI / 2, bt2], [58, 17.25, 0, -Math.PI / 2, bt2]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 1), new THREE.MeshBasicMaterial({ map: t })); p.position.set(AX + x, .55, AZ + z); p.rotation.y = ry; G.scene.add(p); arenaBits.push(p);
  }
  arena = true;
}
// ---------- look and atmosphere ----------
// painted court and apron textures, floodlights with glow and beams, dust in the light, camera flashes in the
// crowd, confetti cannons when you win a point, and a soft vignette over the screen
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function grain(x, w, h, a, n = 9000) { for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < .5 ? `rgba(255,255,255,${a})` : `rgba(0,0,30,${a})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
let lights = [], beams = [], ambT = 0;
function dressArena(AX, AZ) {
  const courtTex = canvasTex(256, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a8fd6'); g.addColorStop(.5, '#36a6ea'); g.addColorStop(1, '#2a8fd6'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (const y of [0, h]) { const r = x.createRadialGradient(w / 2, y, 10, w / 2, y, 150); r.addColorStop(0, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, w, h); } // scuffed baselines
    grain(x, w, h, .05);
  });
  const apronTex = canvasTex(512, 840, (x, w, h) => {
    x.fillStyle = '#26338a'; x.fillRect(0, 0, w, h); grain(x, w, h, .04, 14000);
    const v = x.createRadialGradient(w / 2, h / 2, 100, w / 2, h / 2, 520); v.addColorStop(0, 'rgba(70,90,210,.0)'); v.addColorStop(1, 'rgba(10,10,50,.5)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
    x.font = '900 24px "Baloo 2",system-ui'; x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.7)';
    x.fillText('SAMVILLE OPEN', w / 2, 52); x.save(); x.translate(w / 2, h - 44); x.rotate(Math.PI); x.fillText('SAMVILLE OPEN', 0, 8); x.restore();
    x.fillStyle = '#ffd23f'; for (const [px, py] of [[60, 50], [w - 60, 50], [60, h - 50], [w - 60, h - 50]]) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 - 1.57, r = i % 2 ? 9 : 22; x.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r); } x.fill(); }
  });
  const plane = (w, d, tex, y, opt = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map: tex, gradientMap: GRAD, ...opt })); m.rotation.x = -Math.PI / 2; m.position.set(AX, y, AZ); m.receiveShadow = true; G.scene.add(m); arenaBits.push(m); return m; };
  plane(33.9, 55.9, apronTex, .136); plane(17.98, 37.98, courtTex, .176);
  // floodlights: a hot glow at each lamp bank and a soft beam down onto the court
  const glowT = canvasTex(64, 64, (x) => { const r = x.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,250,230,.6)'); r.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); });
  const beamT = canvasTex(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,248,220,.55)'); g.addColorStop(1, 'rgba(255,248,220,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; const s = x.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(.5, 'rgba(0,0,0,1)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(0, 0, w, h); });
  for (const [x, z] of [[-27, -36], [27, -36], [-27, 36], [27, 36]]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: new THREE.Color(2.2, 2.1, 1.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.set(11, 7, 1); sp.position.set(AX + x, 22.5, AZ + z + Math.sign(z) * -.6); G.scene.add(sp); arenaBits.push(sp); lights.push(sp);
    const L = Math.hypot(x, z, 22) * .95, b = new THREE.Mesh(new THREE.PlaneGeometry(9, L).translate(0, -L / 2, 0), new THREE.MeshBasicMaterial({ map: beamT, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    b.position.set(AX + x, 22, AZ + z); b.lookAt(AX, 22 - L * 0, AZ); b.rotateX(-Math.atan2(22, Math.hypot(x, z))); b.renderOrder = 7; G.scene.add(b); arenaBits.push(b); beams.push(b);
  }
  if (!document.getElementById('tnVig')) { const v = document.createElement('div'); v.id = 'tnVig'; v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:16;display:none;background:radial-gradient(ellipse at 50% 55%,rgba(0,0,0,0) 55%,rgba(20,10,50,.38) 100%),linear-gradient(180deg,rgba(255,190,120,.10),rgba(0,0,0,0) 40%)'; document.body.appendChild(v); }
}
function ambience(dt) {
  const V = G.vfx; if (!V || !arena) return;
  document.getElementById('tnVig')?.style.setProperty('display', 'block');
  ambT += dt; const t = G.t;
  for (const [i, s] of lights.entries()) s.material.opacity = .85 + Math.sin(t * 7 + i * 2) * .04;
  for (const b of beams) b.material.opacity = .26 + Math.sin(t * .7 + b.id) * .05;
  // dust drifting through the floodlights
  if (Math.random() < dt * 14) V.glow(CX + rand(-16, 16), rand(1.5, 9), CZ + rand(-26, 26), rand(-.2, .2), rand(-.05, .1), rand(-.2, .2), 0xfff1cf, rand(.05, .1), rand(3, 5), 0, .3, 1.2);
  // camera flashes popping in the stands
  if (Math.random() < dt * (M?.rally > 6 ? 9 : 3)) { const s = pick([-1, 1]), side = Math.random() < .7; const x = side ? s * rand(20, 36) : rand(-24, 24), z = side ? rand(-28, 28) : s * rand(32, 46), y = side ? 1 + (Math.abs(x) - 19.5) / 2.3 * .8 : 1 + (Math.abs(z) - 31) / 2.3 * .8; V.glow(CX + x, y + 1.4, CZ + z, 0, 0, 0, 0xffffff, rand(.5, .9), .12, 0, 0, 4); }
}
function confetti(big) {
  const V = G.vfx; if (!V) return; const cols = [0xff4f8b, 0xffd23f, 0x5ff6ff, 0x7dff2b, 0xb98cff, 0xffffff];
  for (const [x, z] of [[-17, -28], [17, -28], [-17, 28], [17, 28]]) {
    V.glow(CX + x, 2, CZ + z, 0, 0, 0, 0xffffff, 1.6, .15, 0, 0, 3);
    for (let i = 0; i < (big ? 50 : 26); i++) V.blob(CX + x, 1.6, CZ + z, -x * rand(.15, .5) + rand(-3, 3), rand(10, 18), -z * rand(.08, .25) + rand(-3, 3), pick(cols), rand(.09, .16), rand(2.2, 3.4), 6, 1.4);
    for (let i = 0; i < 10; i++) V.spark(CX + x, 1.8, CZ + z, rand(-4, 4), rand(8, 14), rand(-4, 4), pick(cols), .1, .6, 6, 1);
  }
  tone(180, .25, 'sawtooth', .07, 60); noise(.25, .25, 900);
}
function hideArena() { document.getElementById('tnVig')?.style.setProperty('display', 'none'); for (const o of arenaBits) o.visible = false; }
let fadeEl = null;
function fade(on, ms = 260) {
  if (!fadeEl) { fadeEl = document.createElement('div'); fadeEl.style.cssText = 'position:fixed;inset:0;background:#1d1830;opacity:0;pointer-events:none;z-index:60;transition:opacity .26s'; document.body.appendChild(fadeEl); }
  fadeEl.style.transitionDuration = ms + 'ms'; fadeEl.style.opacity = on ? 1 : 0;
}

// ---------------- hit effects: impact rings, bounce marks, racket swoosh ----------------
const FX = { rings: [], marks: [], swish: [] };
function initFx() {
  if (FX.rings.length) return;
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(.35, .5, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.t = 0; G.scene.add(m); FX.rings.push(m); }
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(.28, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.scale.set(1, 1.7, 1); m.visible = false; m.t = 0; G.scene.add(m); FX.marks.push(m); }
  for (let i = 0; i < 2; i++) {
    const N = 12, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 4), 4));
    const idx = []; for (let k = 0; k < N - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; m.pts = []; G.scene.add(m); FX.swish.push(m);
  }
}
function ringAt(x, y, z, col, size, flat) { const m = FX.rings.find(r => r.t <= 0) || FX.rings[0]; m.position.set(x, y, z); m.material.color.setHex(col); m.t = .32; m.size = size; m.flat = flat; m.visible = true; if (flat) m.rotation.set(-Math.PI / 2, 0, 0); }
function markAt(x, z) { const m = FX.marks.find(r => r.t <= 0) || FX.marks[0]; m.position.set(x, GY + .02, z); m.t = 2.2; m.visible = true; }
const _hp = new THREE.Vector3(), _sc = new THREE.Color();
function fxStep(dt) {
  for (const m of FX.rings) if (m.t > 0) { m.t -= dt; const k = 1 - m.t / .32; m.scale.setScalar(m.size * (.4 + k * 2.2)); m.material.opacity = (1 - k) * .9; if (!m.flat) m.quaternion.copy(G.camera.quaternion); if (m.t <= 0) m.visible = false; }
  for (const m of FX.marks) if (m.t > 0) { m.t -= dt; m.material.opacity = Math.min(1, m.t) * .35; if (m.t <= 0) m.visible = false; }
  M.p.forEach((P, i) => {
    const sw = FX.swish[i]; if (!sw) return;
    if (P.swing > 0 && P.racket) { P.racket.children[1].getWorldPosition(_hp); sw.pts.push(_hp.x, _hp.y, _hp.z); if (sw.pts.length > 36) sw.pts.splice(0, 3); }
    else if (sw.pts.length) sw.pts.splice(0, 6);
    const n = sw.pts.length / 3; sw.visible = n > 2; if (!sw.visible) return;
    const pos = sw.geometry.attributes.position, col = sw.geometry.attributes.color; _sc.setHex(SHOTS[P.swingType]?.col || 0xffffff);
    for (let k = 0; k < 12; k++) { const j = Math.min(n - 1, Math.floor(k / 11 * (n - 1))), x = sw.pts[j * 3], y = sw.pts[j * 3 + 1], z = sw.pts[j * 3 + 2], w = .05 + .22 * (k / 11);
      pos.setXYZ(k * 2, x, y + w, z); pos.setXYZ(k * 2 + 1, x, y - w, z); col.setXYZW(k * 2, 1, 1, 1, (k / 11) * .8); col.setXYZW(k * 2 + 1, _sc.r, _sc.g, _sc.b, (k / 11) * .6); }
    pos.needsUpdate = col.needsUpdate = true;
  });
}

// ---------------- models ----------------
function makeRacket(col) {
  const g = new THREE.Group();
  mesh(cyl(.045, .05, .5, 8), mat(0x2b2140), 0, -.25, 0, g);
  const head = new THREE.Mesh(new THREE.TorusGeometry(.27, .045, 8, 20), mat(col)); head.position.y = -.78; g.add(head);
  const net = new THREE.Mesh(new THREE.CircleGeometry(.25, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, side: THREE.DoubleSide })); net.position.y = -.78; g.add(net);
  g.position.set(0, -.6, .05); g.rotation.x = -.15;
  return g;
}
function initModels() {
  if (ballM) return;
  ballM = new THREE.Mesh(new THREE.SphereGeometry(BR * 1.75, 16, 12), new THREE.MeshToonMaterial({ color: 0xe4ff3a, emissive: 0x7aa000, emissiveIntensity: .45 }));
  { // a bright halo so the ball pops out of the court and the crowd; it takes the colour of the shot
    const t = document.createElement('canvas'); t.width = t.height = 64; const x = t.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    glowM = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(t), color: 0xfff27a, transparent: true, opacity: .45, depthWrite: false })); glowM.scale.setScalar(1.15); ballM.add(glowM);
  }
  const seam = new THREE.Mesh(new THREE.TorusGeometry(BR * 1.01, .018, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffffff })); seam.rotation.x = 1.1; seam.scale.setScalar(1.25); ballM.add(seam);
  ringM = new THREE.Mesh(new THREE.RingGeometry(.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .8, depthWrite: false })); ringM.rotation.x = -Math.PI / 2;
  markM = new THREE.Mesh(new THREE.CircleGeometry(.3, 16), new THREE.MeshBasicMaterial({ color: 0x2b2140, transparent: true, opacity: .45, depthWrite: false })); markM.rotation.x = -Math.PI / 2; markM.scale.set(1, 1.6, 1);
  const N = 18, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 4), 4));
  const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
  trailM = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); trailM.frustumCulled = false;
  // landing spot: a bright target, plus a ring that closes in on it as the ball comes down (when it shrinks to the target, the ball bounces)
  tgtM = new THREE.Group(); tgtM.rotation.x = -Math.PI / 2;
  tgtM.add(new THREE.Mesh(new THREE.CircleGeometry(.75, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, depthWrite: false })));
  tgtM.add(new THREE.Mesh(new THREE.RingGeometry(.75, 1.0, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .95, depthWrite: false })));
  tgtC = new THREE.Mesh(new THREE.RingGeometry(.92, 1.08, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false })); tgtM.add(tgtC);
  // where my swipe is aiming, on the other side of the net
  aimM = new THREE.Mesh(new THREE.RingGeometry(.6, .9, 3), new THREE.MeshBasicMaterial({ color: 0xff4f8b, transparent: true, opacity: .9, depthWrite: false })); aimM.rotation.x = -Math.PI / 2;
  for (const m of [ballM, ringM, markM, trailM, tgtM, aimM]) { m.visible = false; G.scene.add(m); }
}
// stands with a cheering crowd on both long sides
let fans = [], benches = null;
function initCrowd() {
  if (benches) { benches.visible = true; fans.forEach(f => f.g.visible = true); G.extraCrowd = fans; return; }
  benches = new THREE.Group(); G.scene.add(benches);
  const wood = mat(0xffb38a), seat = mat(0xffe27a);
  for (const s of [-1, 1]) for (let row = 0; row < 2; row++) {
    // the stadium has its own stands
  }
  const shirts = [0xff8fb8, 0x8fd6ff, 0xffe27a, 0x8fe3a8, 0xb9a7ff, 0xffb38a, 0xff6b5b, 0x4dabf7];
  for (let i = 0; i < 44; i++) {
    const s = i % 2 ? 1 : -1, row = (i >> 1) % 4, f = makeCharacter({ shirt: shirts[i % shirts.length], kid: Math.random() < .4, scale: Math.random() < .4 ? .75 : 1 });
    const end = i >= 30, x = end ? rand(-16, 16) : s * (19.5 + row * 2.3), z = end ? -(31 + (row % 3) * 2.3) : -24 + (((i >> 3) % 4) * 14) + rand(-3, 3);
    f.x = CX + x; f.z = CZ + z; f.y = .82 + (end ? row % 3 : row) * .8; f.yaw = end ? 0 : s > 0 ? -Math.PI / 2 : Math.PI / 2; f.side = s; f.jump = 0; f.seed = Math.random() * 9;
    G.scene.add(f.g); f.g.position.set(f.x, f.y, f.z); f.g.rotation.y = f.yaw; fans.push(f);
    if (Math.random() < .3) setHat(f, pick(['cap', 'crown', 'headband']));
  }
  G.extraCrowd = fans;
}
function crowdStep(dt) {
  for (const f of fans) {
    f.jump = Math.max(0, f.jump - dt);
    const hx = ball.x + CX - f.x, hz = ball.z + CZ - f.z; let ang = Math.atan2(hx, hz) - f.yaw; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    f.head.rotation.y = lerp(f.head.rotation.y, clamp(ang, -1.2, 1.2), Math.min(1, dt * 6));
    const j = f.jump > 0 ? Math.abs(Math.sin(f.jump * 14 + f.seed)) * .5 : 0; f.P.position.y = -.55 + j; f.waving = f.jump > 0;
    animChar(f, 0, G.t, dt); f.g.position.set(f.x, f.y, f.z);
  }
}
const cheer = (big) => { for (const f of fans) if (big || Math.random() < .6) f.jump = rand(1, 2.2); SFX.yay(); };

// ---------------- players ----------------
function mkPlayer(c, side, kind, name) {
  const racket = makeRacket(kind === 'me' ? 0xff4f8b : 0x4dabf7);
  // a proper animated character for the match (falls back to the town body if the model didn't load)
  const sk = makeMini(kind === 'me' ? 'mini_male_a' : kind === 'ai' ? 'mini_male_d' : 'mini_female_b');
  if (sk) { c.P.visible = false; if (c.hum) c.hum.holder.visible = false; sk.holder.position.y = -.55; c.pivot.add(sk.holder); attachRacket(sk, racket); }
  else c.arms[1].add(racket);
  return { c, side, kind, name, x: 0, z: side * 20, vx: 0, vz: 0, q: null, qT: 0, swing: 0, swingType: 'top', fore: true, dive: 0, racket, wins: 0, sk };
}
const angD = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const set3 = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; };
const _want = [0, 0, 0], _wantL = [0, 0, 0];
function animSk(P, dt) {
  const k = P.sk;
  let spd = Math.hypot(P.vx, P.vz);
  if (P.kind === 'remote') { const d = Math.hypot(P.x - (P.lx ?? P.x), P.z - (P.lz ?? P.z)); P.lx = P.x; P.lz = P.z; P.rs = lerp(P.rs || 0, dt > 0 ? d / dt : 0, Math.min(1, dt * 10)); spd = P.rs; }
  // body: clips
  if (P.emoT > 0 && P.emo === 'win') skPlay(k, 'emote-yes', .1, 1.3);
  else if (P.emoT > 0 && P.emo === 'lose') skPlay(k, 'emote-no', .15, .9);
  else if (spd > 5 || P.dashT > 0) skPlay(k, 'sprint', .14, clamp(spd / 9, .85, 1.9));
  else if (spd > 1) skPlay(k, 'walk', .14, clamp(spd / 3, .8, 1.8));
  else skPlay(k, 'idle', .18, ball.live && !M.pointDone ? 1.8 : 1);
  // racket arm on top
  let wR = 0, wL = 0, fast = false;
  const f = P.fore;
  if (P.swing > 0) {
    const kk = 1 - P.swing / SW, e = kk < .08 ? 0 : 1 - Math.pow(1 - Math.min(1, (kk - .08) / .5), 3), t = P.swingType;
    if (t === 'smash' || t === 'serve') { set3(_want, lerp(-1.1, 2.2, e), 0, lerp(-1.45, -.9, e)); set3(_wantL, 0, -.8, lerp(1.1, -.4, e)); }
    else {
      const z0 = t === 'lob' ? 1.2 : t === 'slice' || t === 'drop' ? -.2 : .85, z1 = t === 'lob' ? -1.0 : t === 'slice' || t === 'drop' ? .75 : -.35;
      set3(_want, 0, f ? lerp(-1.4, 2.5, e) : lerp(3.95, .85, e), lerp(z0, z1, e));
      set3(_wantL, 0, f ? -1.3 : -.4, f ? -.15 : -.7);
    }
    wR = 1; wL = .85; fast = true;
  } else if (P.tossing) { set3(_want, -.9, 0, -1.25); set3(_wantL, 0, -.5, 1.35); wR = 1; wL = 1; }
  else if (ball.live && ball.by !== P.side && M && !M.pointDone && (P.q || Math.hypot(ball.x - P.x, ball.z - P.z) < 9)) {
    // wind-up: racket back on the side the ball is coming, free arm out toward the ball
    const fb = (ball.x - P.x) * -P.side >= 0; P.fore = fb;
    set3(_want, 0, fb ? -1.25 : 3.8, .5); set3(_wantL, 0, -1.35, -.1); wR = 1; wL = .7;
  } else if (P.emoT > 0 && P.emo === 'win') { set3(_want, 0, .2, -1.35 + Math.sin(P.emoT * 16) * .3); wR = 1; }
  else if (ball.live && !M.pointDone) { set3(_want, 0, 1.0, .85); wR = .7; }
  const r = fast ? 1 : Math.min(1, dt * 16);
  for (let i = 0; i < 3; i++) { k.tR[i] = lerp(k.tR[i], _want[i], r); k.tL[i] = lerp(k.tL[i], _wantL[i], r); }
  k.wR = lerp(k.wR, wR, Math.min(1, dt * (wR > k.wR ? 20 : 7))); k.wL = lerp(k.wL, wL, Math.min(1, dt * (wL > k.wL ? 16 : 6)));
  skUpdate(k, dt);
}
function placePlayer(P, dt) {
  const c = P.c, [wx, wz] = W(P.x, P.z);
  c.x = wx; c.z = wz; c.y = GY; if (P.kind !== 'remote') { c.g.position.set(wx, GY, wz); }
  const face = P.side > 0 ? Math.PI : 0;
  let twist = 0;
  if (P.swing > 0) { const k = 1 - P.swing / SW; twist = (P.fore ? 1 : -1) * (k < .2 ? lerp(.9, 1.2, k / .2) : lerp(1.2, -1.1, Math.min(1, (k - .2) * 1.8))); }
  else if (P.q) twist = (P.fore ? 1 : -1) * .7;
  if (P.kind !== 'remote') {
    const sp = Math.hypot(P.vx, P.vz), coming = ball.live && ball.by !== P.side && M && !M.pointDone && Math.hypot(ball.x - P.x, ball.z - P.z) < 7;
    let want = face + twist * .75;
    if (sp > 3 && P.swing <= 0 && !P.q && !coming && !P.tossing) { const run = Math.atan2(P.vx, P.vz); want = face + clamp(angD(face, run), -1.9, 1.9) * Math.min(1, (sp - 3) / 4); }
    P.yawS = P.yawS == null ? want : P.yawS + angD(P.yawS, want) * Math.min(1, dt * (P.swing > 0 ? 30 : 13));
    c.yaw = P.yawS; c.g.rotation.y = c.yaw;
  }
  if (P.dive > 0) c.pivot.rotation.z = (P.diveDir || 1) * Math.sin(Math.min(1, (1 - P.dive / .6)) * Math.PI) * 1.1; else c.pivot.rotation.z *= .8;
  const spd = Math.hypot(P.vx, P.vz);
  if (P.sk) { animSk(P, dt); return; }
  if (P.kind !== 'remote') animChar(c, spd * .45, G.t, dt);
  poseArms(P);
}
function poseArms(P) {
  const a = P.c.arms, f = P.fore ? 1 : -1;
  if (P.swing > 0) {
    const k = Math.min(1, 1 - P.swing / SW), e = k < .3 ? k / .3 : 1, t = P.swingType;
    if (t === 'smash' || t === 'serve') { a[1].rotation.x = lerp(-3.1, -.4, e); a[1].rotation.z = lerp(.3, -.3, e); }
    else {
      const x0 = t === 'slice' || t === 'drop' ? -2.2 : t === 'lob' ? -.1 : -.5, x1 = t === 'slice' || t === 'drop' ? -.5 : t === 'lob' ? -2.8 : -1.9;
      a[1].rotation.x = lerp(x0, x1, e); a[1].rotation.z = f > 0 ? lerp(1.7, -1.3, e) : lerp(-1.2, 1.5, e);
    }
    a[0].rotation.x = -.6; a[0].rotation.z = -.5 * f;
  } else if (!P.tossing && ball.live && ball.by !== P.side && M && !M.pointDone && Math.hypot(ball.x - P.x, ball.z - P.z) < 9) {
    // wind-up: racket taken back on the side the ball will come, knees bent, free arm pointing at the ball
    const fb = (ball.x - P.x) * -P.side >= 0 ? 1 : -1; P.fore = fb > 0;
    a[1].rotation.x = -.35; a[1].rotation.z = fb > 0 ? 2.0 : -1.6; a[0].rotation.x = -1.4; a[0].rotation.z = fb > 0 ? -.2 : .3;
  } else if (P.q || P.tossing) {
    a[1].rotation.x = P.tossing ? -2.6 : -.4; a[1].rotation.z = P.tossing ? .2 : f > 0 ? 1.7 : -1.2;
    a[0].rotation.x = P.tossing ? -2.9 : -.8; a[0].rotation.z = P.tossing ? -.1 : -.4;
  } else { a[1].rotation.x = -1.0; a[1].rotation.z = .55; a[0].rotation.x = -.8; a[0].rotation.z = -.45; }
}

// ---------------- ball physics (identical on every phone) ----------------
const STEP = 1 / 120;
function stepBall(h, events) {
  const b = ball; if (!b.live) return;
  b.vy -= (GRAV + b.spin * 9) * h; const k = 1 - .05 * h; b.vx *= k; b.vz *= k;
  const pz = b.z; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  // net
  if (Math.sign(pz) !== Math.sign(b.z) && Math.abs(b.x) < 9.4 && b.y < NET && !b.netted) { b.netted = true; b.z = pz; b.vz *= -.15; b.vx *= .3; events.push({ e: 'net' }); }
  if (b.y < GY + BR && b.vy < 0) {
    b.y = GY + BR;
    if (b.spin > .3) { b.vy = -b.vy * .6; b.vx *= 1.08; b.vz *= 1.08; } else if (b.spin < -.3) { b.vy = -b.vy * .45; b.vx *= .78; b.vz *= .78; } else { b.vy = -b.vy * .66; b.vx *= .92; b.vz *= .92; }
    b.spin *= .4; events.push({ e: 'bounce', x: b.x, z: b.z });
    if (Math.abs(b.vy) < 1.5) b.vy = 0;
  }
  if (Math.abs(b.z) > 36 || Math.abs(b.x) > 24) events.push({ e: 'gone' });
}
// launch so the ball lands at (tx,tz) after about T seconds, and always clears the net if possible
function launch(x, y, z, tx, tz, T, spin) {
  const g = GRAV + spin * 9;
  for (let i = 0; i < 14; i++) {
    const vx = (tx - x) / T, vz = (tz - z) / T, vy = ((GY + BR - y) + .5 * g * T * T) / T;
    const tn = Math.abs(vz) > .01 ? -z / vz : -1;
    if (tn <= 0 || tn > T || y + vy * tn - .5 * g * tn * tn > NET + .35) return { vx: vx * 1.04, vy, vz: vz * 1.04 };
    T += .07;
  }
  return { vx: (tx - x) / T, vy: 9, vz: (tz - z) / T };
}
// where will the ball be reachable on side s? (for the coach and the auto-step)
function predict(s, volley) {
  const save = { ...ball }; let first = null, best = null, t = 0, bounced = 0; const ev = [];
  for (let i = 0; i < 420 && ball.live; i++) {
    ev.length = 0; stepBall(STEP * 2, ev); t += STEP * 2;
    if (ev.some(e => e.e === 'gone' || e.e === 'net')) break;
    bounced += ev.filter(e => e.e === 'bounce').length; if (bounced >= 2) break;
    if (ball.z * s < 1 || ball.y < .5 || ball.y > 3.4 || Math.abs(ball.z) > 29) continue;
    if (bounced === 0) { if (volley && !save.serve && !first) first = { x: ball.x, z: ball.z, t }; continue; }
    if (!best) best = { x: ball.x, z: ball.z, t };
    if (ball.vy < 1.5) { best = { x: ball.x, z: ball.z, t }; break; }
  }
  const trail = save.trail; Object.assign(ball, save); ball.trail = trail; return first || best;
}
// ---------------- hitting ----------------
const sideOf = z => z > 0 ? 1 : -1;
function canHit(P) {
  const b = ball; if (!b.live || b.by === P.side || b.netted) return false;
  if (sideOf(b.z) !== P.side) return false;
  if (b.serve && b.bounces === 0) return false;
  return b.bounces <= 1;
}
function tryHit(P, auto) {
  const b = ball, dx = b.x - P.x, dz = b.z - P.z, d = Math.hypot(dx, dz);
  const reach = (P.kind === 'me' ? 3.15 : 2.8) + (P.dive > 0 ? 1.3 : 0) + (P.dashT > 0 ? 1.1 : 0);
  if (d > reach || b.y > 3.9 || b.y < .12 || Math.abs(dz) > 2) return false;
  let type = P.q || 'top';
  if (b.y > 2.7 && type !== 'lob') type = 'smash';
  const lat = Math.abs(dx), quality = clamp(1 - Math.abs(lat - 1.2) / 1.7, 0, 1) * (P.dive > 0 ? .5 : 1);
  P.fore = (dx * -P.side) >= 0; P.swing = SW; P.swingType = type;
  const charge = clamp((G.t - P.qT) / .8, 0, 1), sh = SHOTS[type];
  // aim: the stick for the player, a plan for the coach
  const aim = P.aim || { x: 0, y: 0 }; const err = (1 - quality) * 3.2 + (auto ? 1.5 : 0);
  let tx = clamp(aim.x * 7.6 + rand(-err, err), -HW + .5, HW - .5), depth = sh.depth + aim.y * 2.4 + rand(-err * .6, err * .6);
  if (type === 'drop') depth = clamp(depth, 3, 7);
  depth = clamp(depth, 3, HL - .6 + (quality < .25 ? rand(0, 3) : 0));
  const T = sh.T * (1 - .28 * charge) * (P.dive > 0 ? 1.25 : 1);
  const v = launch(b.x, b.y, b.z, tx, -P.side * depth, T, sh.spin);
  shoot(P, b.x, b.y, b.z, v.vx, v.vy, v.vz, sh.spin * (1 + charge * .5), type, false); ball.power = charge;
  const perfect = quality > .78 && !auto;
  if (P.kind === 'me') { sendShot(); feel(type, charge, perfect); P.gAim = null; }
  else if (P.kind === 'ai') feel(type, charge, false, true);
  P.q = null; P.dive = 0;
  return true;
}
function shoot(P, x, y, z, vx, vy, vz, spin, type, serve) {
  Object.assign(ball, { x, y, z, vx, vy, vz, spin, live: true, bounces: 0, by: P.side, serve, type, netted: false, held: null, power: 0 });
  M.rally++; M.lastShot = { x, y, z, vx, vy, vz, spin, type, serve, side: P.side };
  if (!serve) M.calledOut = false;
  impact(type, P);
  // close call coming? slow motion around the bounce
  const save = { ...ball }; const ev = []; let t = 0;
  for (let i = 0; i < 400; i++) { stepBall(STEP, ev); t += STEP; const bo = ev.find(e => e.e === 'bounce'); if (bo || ev.some(e => e.e === 'net' || e.e === 'gone')) { M.bounceAt = bo ? { x: bo.x, z: bo.z, side: sideOf(bo.z), t } : null; M.shotAt = G.t; if (bo) { const nearLine = Math.min(Math.abs(Math.abs(bo.x) - HW), Math.abs(Math.abs(bo.z) - (serve ? SL : HL))); if (nearLine < .45 && M.rally > 1) M.slowAt = G.t + t - .3; } break; } }
  const trail = ball.trail; Object.assign(ball, save); ball.trail = trail;
}
// every hit: a crack, a tiny freeze, the ball squashes, the camera kicks, the other player split-steps
function impact(type, P) {
  noise(.05, .32, 2600); tone(type === 'smash' ? 110 : 160, .09, 'sine', .3, 60); tone(900, .03, 'square', .05);
  hitStop = Math.max(hitStop, type === 'smash' ? .08 : .04); ball.sq = .14;
  burst(ball.x + CX, ball.y, ball.z + CZ, 10, [0xffffff, 0xd8ff3a, SHOTS[type]?.col || 0xffffff], 6, .12, .3, 0);
  ringAt(ball.x + CX, ball.y, ball.z + CZ, SHOTS[type]?.col || 0xffffff, type === 'smash' ? 2.2 : 1.3, false);
  if (P.racket) { P.racket.scale.setScalar(1.35); P.pop = .16; }
  P.lunge = .3; // the body follows through into the shot
  if (type === 'smash') P.hop = .22; // leap into a smash
  if (P.kind === 'me') { const s = Math.hypot(ball.vx, ball.vz) || 1; camKick.set(-ball.vx / s * .25, .12, -ball.vz / s * .25).multiplyScalar(type === 'smash' ? 2.2 : 1); try { navigator.vibrate?.(type === 'smash' ? 30 : 14); } catch (e) { } }
  if (P.kind === 'me' || M.p[M.meI] === P) G.shake = Math.max(G.shake || 0, type === 'smash' ? .3 : .12);
  for (const Q of M.p) if (Q !== P) Q.hop = .22;
}
function feel(type, charge, perfect, quiet) {
  if (charge > .6 || type === 'smash') { hitStop = .07; G.shake = Math.max(G.shake || 0, .25); burst(ball.x + CX, ball.y, ball.z + CZ, 18, [SHOTS[type].col, 0xffffff], 7, .2, .5); tone(90, .2, 'sawtooth', .07, 40); }
  else burst(ball.x + CX, ball.y, ball.z + CZ, 8, [0xffffff, SHOTS[type].col], 3, .14, .35);
  if (perfect) { bigText('PERFECT!', '#ffd23f', .8); }
  if (!quiet && M.rally >= 6 && M.rally % 3 === 0) { bigText(M.rally + ' hit rally!', '#8fd6ff', .9); tone(500 + M.rally * 20, .3, 'sine', .05); }
}

// ---------------- the match ----------------
const CALL = ['Love', '15', '30', '40'];
function callScore() {
  const [a, b] = M.pts, s = M.server;
  if (a >= 3 && b >= 3) return a === b ? 'Deuce!' : 'Advantage ' + M.p[a > b ? 0 : 1].name + '!';
  const sv = M.pts[s], rc = M.pts[1 - s];
  return sv === rc ? CALL[sv] + ' all' : CALL[sv] + '–' + CALL[rc];
}
function pointTo(idx, why) {
  if (!M || M.over || M.pointDone) return;
  M.pointDone = true; ball.live = true; M.rally = 0; M.pending = null;
  const P = M.p[idx], mine = P.kind === 'me';
  if (mine) confetti(M.p[idx].wins >= 5);
  P.emo = 'win'; P.emoT = 1.6; const Lz = M.p[1 - idx]; Lz.emo = 'lose'; Lz.emoT = 1.4;
  const word = why === 'out' ? 'OUT!' : why === 'net' ? 'NET!' : why === 'ace' ? 'ACE!' : why === 'double' ? 'DOUBLE FAULT' : mine ? 'POINT!' : 'Point ' + P.name;
  bigText(word, why === 'out' || why === 'net' ? '#ff6b5b' : mine ? '#7bdc5c' : '#8fd6ff', 1.1);
  if (why === 'out' && M.lastBounce) { markM.visible = true; markM.position.set(M.lastBounce.x + CX, GY + .02, M.lastBounce.z + CZ); }
  M.pts[idx]++; const [a, b] = M.pts;
  let game = -1; if ((a >= 4 || b >= 4) && Math.abs(a - b) >= 2) game = a > b ? 0 : 1;
  cheer(false); if (mine) SFX.coin(); else SFX.bonk();
  if (game >= 0) {
    M.games[game]++; M.pts = [0, 0]; M.server = 1 - M.server; M.serveTry = 1;
    const won = M.games[game] >= 2;
    setTimeout(() => { if (!M) return; bigText(won ? (M.p[game].kind === 'me' ? 'YOU WIN!' : M.p[game].name + ' wins!') : 'GAME ' + M.p[game].name + '!', '#ffd23f', won ? 3 : 1.5); speak(won ? 'Game, set and match, ' + M.p[game].name + '!' : 'Game, ' + M.p[game].name + '. ' + M.games[0] + ' games to ' + M.games[1] + '.'); if (won) { cheer(true); confettiRain(); } }, 900);
    if (won) { M.over = true; M.winner = game; setTimeout(() => endTennis(true), 4800); return; }
  } else {
    M.serveTry = 1;
    setTimeout(() => { if (!M) return; const s = callScore(); speak(s + (isMatchPoint() ? '. Match point!' : '')); if (isMatchPoint()) bigText('MATCH POINT', '#ff3d6b', 1.4); }, 700);
  }
  updateHud(); setTimeout(() => { if (M && !M.over) resetPoint(); }, 1400);
}
function isMatchPoint() { for (const i of [0, 1]) { const [me, op] = [M.pts[i], M.pts[1 - i]]; if (M.games[i] === 1 && me >= 3 && me > op) return true; } return false; }
function fault(idx) {
  // idx = the server
  if (M.serveTry === 1) { M.serveTry = 2; bigText('FAULT', '#ff6b5b', .9); speak('Fault. Second serve.'); M.pointDone = true; setTimeout(() => { if (M) { M.pointDone = false; resetPoint(true); } }, 1500); }
  else pointTo(1 - idx, 'double');
}
function resetPoint(second) {
  if (!M) return;
  M.pointDone = false; ball.live = false; ball.trail.length = 0; markM.visible = false; M.slowAt = 0; M.rally = 0;
  const s = M.server, total = M.pts[0] + M.pts[1];
  for (const [i, P] of M.p.entries()) {
    const right = total % 2 === 0 ? 1 : -1;
    P.x = (i === s ? 2.6 : 3.6) * right * -P.side; P.z = P.side * (i === s ? 20 : 19.5); P.vx = P.vz = 0; P.q = null; P.swing = 0; P.tossing = false;
  }
  M.serving = { by: s, t: 0, tossed: false };
  ball.held = M.p[s];
  const S = M.p[s]; if (S.kind === 'me') hint(second ? 'Second serve! Tap to toss…' : 'Tap to toss, tap again at the top! Swipe to aim.');
  else hint('');
}
function speak(t) { G.speak?.('narrator', t, 2); }

// ---------------- serving ----------------
function serveStep(dt) {
  const sv = M.serving; if (!sv) return; const P = M.p[sv.by];
  if (!sv.tossed) {
    ball.x = P.x + .5 * -P.side; ball.z = P.z - P.side * .4; ball.y = GY + 1.2; ball.live = false;
    sv.t += dt;
    if (P.kind === 'ai' && sv.t > .6) toss(P);
    if (P.kind === 'me' && sv.t > 6) toss(P);
    return;
  }
  sv.tt += dt; const t = sv.tt; ball.y = GY + 1.9 + 8.6 * t - .5 * GRAV * t * t; ball.live = false; P.tossing = true;
  const apex = 8.6 / GRAV;
  if (P.kind === 'ai' && t > apex + rand(-.04, .06)) serveHit(P, rand(.5, .95));
  else if (P.kind === 'me' && sv.hitPressed) serveHit(P, clamp(1 - Math.abs(t - apex) / .22, 0, 1));
  else if (t > apex + .35) serveHit(P, .3);
}
function toss(P) { const sv = M.serving; if (!sv || sv.tossed) return; sv.tossed = true; sv.tt = 0; SFX.pop(); if (P.kind === 'me') { hint('Now! Tap at the top!'); sendEv(['toss']); } }
function serveHit(P, q) {
  const sv = M.serving; M.serving = null; P.tossing = false; P.swing = SW; P.swingType = 'serve';
  const right = (M.pts[0] + M.pts[1]) % 2 === 0 ? 1 : -1, aim = P.aim || { x: 0, y: 0 };
  const boxSign = right * P.side; // diagonal box
  const tx = clamp(boxSign * (4.2 + aim.x * boxSign * 3.6) + rand(-1, 1) * (1 - q) * 3, -HW + .3, HW - .3);
  const tz = -P.side * clamp(7.6 + rand(-1, 1) * (1 - q) * 3.2, 2.5, 12);
  const T = SHOTS.serve.T * (1 - .3 * q);
  const v = launch(ball.x, ball.y, ball.z, tx, tz, T, SHOTS.serve.spin);
  shoot(P, ball.x, ball.y, ball.z, v.vx, v.vy, v.vz, SHOTS.serve.spin, 'serve', true);
  M.serveBox = { sx: Math.sign(tx) === boxSign ? boxSign : boxSign, side: -P.side };
  if (P.kind === 'me') { sendShot(); if (q > .8) { bigText('BIG SERVE!', '#ffd23f', .8); feel('serve', 1, false, true); } hint(''); }
  else if (P.kind === 'ai' && q > .85) feel('serve', .8, false, true);
}

// ---------------- rules: what the ball did ----------------
function judge(events) {
  for (const ev of events) {
    if (M.pointDone) return;
    const hitter = M.p.findIndex(P => P.side === ball.by), recv = 1 - hitter;
    if (ev.e === 'net') { decide(ball.serve ? 'fault' : hitter, recv, 'net'); continue; }
    if (ev.e === 'bounce') {
      M.lastBounce = ev; ball.bounces++;
      if (ball.bounces === 1) {
        const side = sideOf(ev.z);
        let inside = side !== ball.by && Math.abs(ev.x) <= HW + BR && Math.abs(ev.z) <= HL + BR;
        if (ball.serve) inside = inside && Math.abs(ev.z) <= SL + BR && Math.sign(ev.x || 1) === Math.sign(M.serveBox.sx) || (inside && Math.abs(ev.z) <= SL + BR && Math.abs(ev.x) < .3);
        if (!inside) { decide(ball.serve ? 'fault' : hitter, recv, 'out'); continue; }
        tone(240, .05, 'sine', .05);
      } else if (ball.bounces >= 2) { decide(recv, hitter, ball.serve && M.rally <= 1 ? 'ace' : 'win'); }
    }
    if (ev.e === 'gone') { if (ball.bounces === 0) decide(ball.serve ? 'fault' : hitter, recv, 'out'); else decide(recv, hitter, 'win'); }
  }
}
// loser decides: whoever loses the point on their phone calls it (vs the coach, we call everything)
function decide(loser, winner, why) {
  if (loser === 'fault') { const s = M.p.findIndex(P => P.side === ball.by); loser = s; if (M.p[s].kind === 'remote') { M.pending = { fault: true, at: G.t }; return; } sendEv(['fault']); fault(s); return; }
  if (M.p[loser].kind === 'remote') { M.pending = { winner, why, at: G.t }; return; }
  if (M.p[loser].kind === 'me') sendEv(['pt', winner === M.meI ? 'me' : 'them', why]);
  pointTo(winner, why);
}

// ---------------- the coach (AI) ----------------
function aiStep(P, dt) {
  const b = ball; let tx = 0, tz = P.side * 19;
  if (b.live && b.by !== P.side && !M.pointDone) {
    if (!P.plan || P.planFor !== M.rally) { P.plan = predict(P.side, Math.abs(P.z) < 9); P.planFor = M.rally; P.react = .05 + rand(0, .08); }
    P.react -= dt;
    if (P.plan && P.react <= 0) { tx = P.plan.x - (P.fore ? -1 : 1) * 1.05 * -P.side; tz = P.plan.z + P.side * .3; }
    else { tx = P.x; tz = P.z; }
    if (!P.q && canHit(P) && Math.hypot(b.x - P.x, b.z - P.z) < 6) {
      const r = Math.random(), opp = M.p[1 - M.p.indexOf(P)], oppNet = Math.abs(opp.z) < 9;
      P.q = oppNet && r < .5 ? 'lob' : r < .55 ? 'top' : r < .8 ? 'slice' : r < .9 ? 'lob' : 'drop'; P.qT = G.t - (Math.random() < .3 ? .7 : .1);
      P.aim = { x: clamp(-opp.x / 6 + rand(-.8, .8), -1, 1), y: rand(-.4, .6) };
      P.whiff = Math.random() < .05 + M.rally * .006;
    }
  } else if (!b.live || b.by === P.side) { tx = clamp(-ball.x * .3, -4, 4); tz = P.side * 19; }
  moveToward(P, tx, tz, 14, dt);
  if (P.q && canHit(P) && !P.whiff) tryHit(P, false);
}
function moveToward(P, tx, tz, spd, dt) {
  const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz), want = d > .25 ? Math.min(spd, d * 5) : 0;
  const acc = P.kind === 'me' ? 22 : 14; P.vx = lerp(P.vx, d ? dx / d * want : 0, Math.min(1, dt * acc)); P.vz = lerp(P.vz, d ? dz / d * want : 0, Math.min(1, dt * acc));
  P.x = clamp(P.x + P.vx * dt, -14, 14); P.z = P.side * clamp((P.z + P.vz * dt) * P.side, 1.5, 30);
}

// ---------------- me ----------------
function meStep(P, dt) {
  // stick: up = toward the net, always, whichever end I'm at
  const sx = inp.x, sy = inp.y, s = P.side, mag = Math.hypot(sx, sy);
  P.aim = { x: -sx * s * -1 * -1 * (s > 0 ? 1 : -1) * (s > 0 ? 1 : 1), y: sy };
  P.aim.x = s > 0 ? sx : -sx;
  if (P.gAim && G.t < P.gAim.until) P.aim = { x: P.gAim.x, y: P.gAim.y };
  if (M.serving && M.serving.by === M.p.indexOf(P)) { P.x = clamp(P.x + sx * (s > 0 ? 1 : -1) * 6 * dt, -6, 6); P.vx = P.vz = 0; return; }
  let tx = P.x + (s > 0 ? sx : -sx) * 4, tz = P.z - sy * s * 4, spd = 14.5;
  if (mag < .15) {
    // gentle assist: with the stick idle, drift toward where the ball can be hit
    if (ball.live && ball.by !== s && !M.pointDone) { if (!P.plan || P.planFor !== M.rally) { P.plan = predict(s, Math.abs(P.z) < 9); P.planFor = M.rally; } if (P.plan) { tx = P.plan.x + 1.2 * (P.plan.x > P.x ? -1 : 1); tz = P.plan.z + s * .3; spd = 13; } else { tx = P.x; tz = P.z; } }
    else { tx = P.x; tz = P.z; }
  } else {
    // steering yourself: a gentle pull toward where the ball can be hit, so you arrive in a good spot
    if (ball.live && ball.by !== s && !M.pointDone) { if (!P.plan || P.planFor !== M.rally) { P.plan = predict(s, Math.abs(P.z) < 9); P.planFor = M.rally; }
      if (P.plan) { const gx = P.plan.x + 1.2 * (P.plan.x > P.x ? -1 : 1), gz = P.plan.z + s * .3, k = .3; tx = lerp(tx, P.x + (gx - P.x), k) ; tz = lerp(tz, P.z + (gz - P.z), k * .6); } }
    else P.plan = null;
  }
  if (P.swing > 0) spd *= .55;
  moveToward(P, tx, tz, spd * Math.max(mag, mag < .15 ? 1 : .4), dt);
  if (!P.q && canHit(P) && Math.hypot(ball.x - P.x, ball.z - P.z) < 3.1) { P.q = 'top'; P.qT = G.t - .15; if (tryHit(P, false)) { P.auto = true; } else P.q = null; }
  if (P.dashT > 0) { P.dashT -= dt; P.x = clamp(P.x + P.dashV.x * 24 * dt, -14, 14); P.z = P.side * clamp((P.z + P.dashV.z * 24 * dt) * P.side, 1.5, 30); P.vx = P.dashV.x * 14; P.vz = P.dashV.z * 14; if (Math.random() < dt * 40) particle(P.c.x, GY + .15, P.c.z, rand(-1, 1), rand(.5, 1.5), rand(-1, 1), 0xf4eef6, .25, .35, 1, 2); }
  if (P.q && canHit(P)) { if (!tryHit(P, false)) { const d = Math.hypot(ball.x - P.x, ball.z - P.z); if (d < 3.6 && d > 2.1 && Math.abs(ball.z - P.z) < 1 && !P.dive && ball.y < 2) { P.dive = .6; P.diveDir = ball.x > P.x ? -1 : 1; SFX.whoosh?.(); tone(200, .2, 'triangle', .06, 400); } } }
  if (P.dive > 0) { P.dive -= dt; P.x += (ball.x > P.x ? 1 : -1) * 6 * dt; }
  // missed it: the ball went past
  if (P.q && ball.live && ball.by !== s && (ball.z - P.z) * s > 2) P.q = null;
}
function dash() {
  if (!M || M.over || M.serving) return; const P = M.p[M.meI]; if (P.dashT > 0 || (P.dashCd || 0) > G.t) return;
  let dx = (P.side > 0 ? inp.x : -inp.x), dz = -inp.y * P.side;
  if (Math.hypot(dx, dz) < .2) { const pl = P.plan || predict(P.side, Math.abs(P.z) < 9); if (pl) { dx = pl.x - P.x; dz = pl.z - P.z; } else { dx = ball.x - P.x; dz = 0; } }
  const d = Math.hypot(dx, dz) || 1; P.dashV = { x: dx / d, z: dz / d }; P.dashT = .24; P.dashCd = G.t + .55;
  burst(P.c.x, GY + .2, P.c.z, 10, [0xffffff, 0xffe2a8], 3, .2, .4, 3); tone(260, .12, 'triangle', .08, 520); noise(.1, .06, 900);
}
function press(type) {
  if (!M || M.over) return;
  if (type === 'top') type = inp.y < -.45 ? 'lob' : 'top'; // the stick picks the shot: pull back for a lob
  const P = M.p[M.meI];
  if (M.serving && M.serving.by === M.meI) { if (!M.serving.tossed) toss(P); else M.serving.hitPressed = true; return; }
  if (type === 'slice' && inp.y < -.45) type = 'drop';
  if (!P.q) { P.q = type; P.qT = G.t; tone(type === 'top' ? 520 : type === 'slice' ? 420 : 620, .07, 'triangle', .06); } else P.q = type;
}

// ---------------- multiplayer: my hits and calls go out, theirs come in ----------------
let evN = 0; const evLog = []; let seenEv = -1, invite = null, inviteN = 0, accept = null;
function sendEv(e) { if (!M || M.p[1 - M.meI].kind !== 'remote') return; evLog.push([++evN, ...e]); if (evLog.length > 8) evLog.shift(); G.netSendNow?.(); }
function sendShot() { const s = M.lastShot; sendEv(['shot', +s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3), +s.vx.toFixed(3), +s.vy.toFixed(3), +s.vz.toFixed(3), +s.spin.toFixed(3), s.type, s.serve ? 1 : 0]); }
G.tennisNet = {
  out() {
    const o = {};
    if (invite) o.tv = invite; if (accept) o.ta = accept;
    if (M && M.p[1 - M.meI].kind === 'remote') { o.tn = evLog; o.tq = M.p[M.meI].q || ''; o.tsw = M.p[M.meI].swing > 0 ? 1 : 0; o.tfore = M.p[M.meI].fore ? 1 : 0; }
    return o;
  },
  inp(peer, pr, r) {
    // an invitation to play, or an answer to ours
    if (pr.tv && pr.tv.to === G.netMe?.() && pr.tv.n !== r.lastInvite) {
      r.lastInvite = pr.tv.n;
      if (!M) G.notify?.({ icon: '🎾', from: r.name, title: 'Tennis challenge!', text: r.name + ' wants to play tennis with you!', actions: [{ label: 'Play!', go: true, fn: () => { accept = { to: peer, n: pr.tv.n }; G.netSendNow?.(); startMatch(r, -1); } }, { label: 'No thanks', fn: () => { } }] });
    }
    if (pr.ta && invite && pr.ta.to === G.netMe?.() && pr.ta.n === invite.n) { invite = null; startMatch(r, 1); }
    if (!M || M.p[1 - M.meI].c !== r) return;
    const O = M.p[1 - M.meI];
    O.swing = pr.tsw ? Math.max(O.swing, .3) : O.swing; O.fore = !!pr.tfore; O.q = pr.tq || null;
    if (pr.tq) O.qT = O.qT || G.t;
    for (const e of pr.tn || []) {
      if (e[0] <= seenEv) continue; seenEv = e[0];
      if (M.seenFirst === undefined) { M.seenFirst = true; if (e[1] !== 'shot' && e[1] !== 'toss') continue; }
      const k = e[1];
      if (k === 'shot') {
        const [, , x, y, z, vx, vy, vz, spin, type, sv] = e; M.serving = null; O.swing = SW; O.swingType = type; O.tossing = false;
        Object.assign(ball, { x, y, z, vx, vy, vz, spin, live: true, bounces: 0, by: O.side, serve: !!sv, type, netted: false, held: null }); M.rally++; M.pending = null;
        if (sv) { const right = (M.pts[0] + M.pts[1]) % 2 === 0 ? 1 : -1; M.serveBox = { sx: right * O.side, side: -O.side }; }
        // catch up with the time the message spent travelling
        const evs = []; for (let i = 0; i < 8; i++) stepBall(STEP, evs);
        burst(x + CX, y, z + CZ, 8, [0xffffff, SHOTS[type]?.col || 0xffffff], 3, .14, .35); SFX.boing?.();
      } else if (k === 'toss') { if (M.serving && !M.serving.tossed) { M.serving.tossed = true; M.serving.tt = 0; } }
      else if (k === 'pt') { pointTo(e[2] === 'me' ? 1 - M.meI : M.meI, e[3]); }
      else if (k === 'fault') { fault(1 - M.meI); }
      else if (k === 'quit') { bigText(O.name + ' left', '#ff6b5b', 1.5); setTimeout(() => endTennis(false), 1500); }
    }
  },
};
function challenge(r) { invite = { to: r.peer, n: ++inviteN }; G.netSendNow?.(); toast('🎾 → ' + r.name); G.speak?.('narrator', 'Waiting for ' + r.name + ' to say yes!', 2); setTimeout(() => { if (invite && invite.n === inviteN) invite = null; }, 30000); }

// ---------------- HUD ----------------
function bigText(t, col, dur) { if (!hud) return; const el = hud.big; el.textContent = t; el.style.color = col; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), dur * 1000); }
let g0 = null;
function gStart(e) {
  if (!M || M.over) return; g0 = { x: e.clientX, y: e.clientY, id: e.pointerId, type: null };
  // serving with the ball in the air: wait for the swipe (or the finger lifting) so the aim goes into the serve
  if (M.serving && M.serving.by === M.meI && M.serving.tossed) { g0.serveHit = true; return; }
  press('top');
}
function gMove(e) { if (g0 && e.pointerId === g0.id) swipe(e.clientX - g0.x, e.clientY - g0.y); }
function gEnd(e) { if (!g0 || e.pointerId !== g0.id) return; swipe(e.clientX - g0.x, e.clientY - g0.y); if (g0 && g0.serveHit) press('top'); g0 = null; }
function swipe(dx, dy) {
  if (!M || M.over) return;
  const u = Math.min(innerWidth, innerHeight) / 7, d = Math.hypot(dx, dy); if (d < u * .4) return;
  const P = M.p[M.meI], flip = P.side > 0 ? 1 : -1, ax = clamp(dx / (u * 1.4), -1, 1) * flip;
  if ((M.serving && M.serving.by === M.meI) || g0?.served) { if (M.serving) { P.gAim = { x: ax, y: 0, until: G.t + 3 }; P.aim = { x: ax, y: 0 }; } if (g0 && g0.serveHit) { g0.serveHit = false; g0.served = true; press('top'); } return; }
  let type = 'top';
  if (dy > Math.abs(dx) * .7) type = d > u * 1.5 ? 'lob' : 'drop';
  else if (Math.abs(dx) > -dy * 1.7) type = 'slice';
  P.gAim = { x: ax, y: type === 'top' ? clamp(-dy / (u * 2.2) - .4, -.6, 1) : 0, until: G.t + 1.6 };
  if (!P.q) P.qT = G.t; P.q = type;
  if (g0 && g0.type !== type) { g0.type = type; tone(type === 'top' ? 560 : type === 'slice' ? 440 : type === 'lob' ? 660 : 380, .06, 'triangle', .07); hint(SHOTS[type].name + '!'); setTimeout(() => hint(''), 700); }
}
function hint(t) { if (hud) hud.hint.textContent = t; }
function initHud() {
  if (hud) { hud.root.style.display = ''; return; }
  const st = document.createElement('style'); st.textContent = `
body.tn #hud>*:not(#toast):not(#note),body.tn #bFire,body.tn #bJump,body.tn #bAct,body.tn #bSwap,body.tn #bHorn,body.tn #friends,body.tn #reticle,body.tn #joyHint{display:none!important}
#tnH{position:fixed;inset:0;z-index:17;pointer-events:none;font-family:"Baloo 2",system-ui;color:#2b2140}
#tnH .sb{position:absolute;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;background:#fffaf5;border-radius:22px;padding:6px 16px;font-weight:900;font-size:20px;box-shadow:0 4px 0 rgba(90,70,120,.18);white-space:nowrap}
#tnH .sb i{font-style:normal;background:#2b2140;color:#fff;border-radius:10px;padding:0 9px;font-size:18px}#tnH .sb b.sv::before{content:"🎾 "}
#tnH .gm{font-size:13px;color:#8a7fb0}
#tnH .big{position:absolute;top:30%;left:0;right:0;text-align:center;font:900 clamp(40px,11vw,84px)/1 "Baloo 2",system-ui;-webkit-text-stroke:3px #2b2140;paint-order:stroke;opacity:0;transform:scale(.4);transition:.25s cubic-bezier(.2,1.6,.4,1)}
#tnH .big.on{opacity:1;transform:scale(1)}
#tnH .hint{position:absolute;top:calc(max(10px,env(safe-area-inset-top)) + 58px);left:0;right:0;text-align:center;font-weight:800;font-size:18px;color:#fff;text-shadow:0 2px 0 #2b2140}
#tnH .btns{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));display:grid;grid-template-columns:auto auto;gap:12px;pointer-events:auto}
#tnH .btns button{width:84px;height:84px;border:0;border-radius:50%;font:900 15px/1 "Baloo 2",system-ui;color:#fff;box-shadow:0 6px 0 rgba(0,0,0,.25);touch-action:none;display:grid;place-items:center;padding:0}
#tnH .btns button svg{display:block;width:34px;height:34px;margin:0 auto -4px}
#tnH .btns button:active,#tnH .btns button.on{transform:translateY(4px);box-shadow:0 2px 0 rgba(0,0,0,.25)}
#tnH .bt{background:#ff8a3d}#tnH .bs{background:#3fb8ff}#tnH .bl{background:#7bdc5c;grid-column:1/-1;justify-self:center;width:72px!important;height:72px!important}
#tnH .hit{width:118px!important;height:118px!important;font-size:26px!important}#tnH .tip{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:calc(max(18px,env(safe-area-inset-bottom)) + 128px);font:800 13px system-ui;color:#fff;text-shadow:0 1px 0 #2b2140;opacity:.85}
#tnH .dash{position:absolute;right:calc(max(14px,env(safe-area-inset-right)) + 132px);bottom:calc(max(18px,env(safe-area-inset-bottom)) + 8px);width:84px;height:84px;border:0;border-radius:50%;background:#ff4f8b;color:#fff;font:900 16px/1 "Baloo 2",system-ui;box-shadow:0 6px 0 rgba(0,0,0,.25);pointer-events:auto;touch-action:none}#tnH .dash:active{transform:translateY(4px);box-shadow:0 2px 0 rgba(0,0,0,.25)}
#tnH .sw{position:absolute;right:0;top:70px;bottom:0;width:52%;pointer-events:auto;touch-action:none}
#tnH .tip{text-align:right;line-height:1.35}
#tnH .x{position:absolute;top:max(10px,env(safe-area-inset-top));left:max(10px,env(safe-area-inset-left));pointer-events:auto;border:0;border-radius:18px;background:#fffaf5;font:800 16px system-ui;padding:8px 14px}
#tnH .ch{position:absolute;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 96px);transform:translateX(-50%);width:120px;height:10px;border-radius:5px;background:rgba(255,255,255,.6);overflow:hidden;opacity:0;transition:opacity .15s}#tnH .ch.on{opacity:1}#tnH .ch i{display:block;height:100%;width:0;background:#ffd23f}`;
  document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'tnH';
  root.innerHTML = `<div class="sb"><b class="n0"></b><i class="g0">0</i><span class="pt">Love all</span><i class="g1">0</i><b class="n1"></b></div><div class="big"></div><div class="hint"></div><div class="ch"><i></i></div>
  <div class="sw"></div><button class="x">✕ Exit</button><div class="btns"><button class="bt hit" data-s="top">HIT</button></div><button class="dash">DASH</button><div class="tip">Swipe to aim · down = lob</div>`;
  document.body.appendChild(root);
  hud = { root, big: root.querySelector('.big'), hint: root.querySelector('.hint'), pt: root.querySelector('.pt'), ch: root.querySelector('.ch'), chi: root.querySelector('.ch i') };
  // swipe to strike: tap anywhere on the right = hit; the swipe's direction aims it, and its shape picks the shot
  for (const el of [root.querySelector('.sw'), ...root.querySelectorAll('[data-s]')]) {
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) { } gStart(e); });
    el.addEventListener('pointermove', gMove); el.addEventListener('pointerup', gEnd); el.addEventListener('pointercancel', gEnd);
  }
  root.querySelectorAll('[data-s]').forEach(b => { for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => b.classList.remove('on')); });
  root.querySelector('.x').onclick = () => { sendEv(['quit']); endTennis(false); };
  root.querySelector('.dash').addEventListener('pointerdown', e => { e.preventDefault(); dash(); });
  addEventListener('keydown', e => { if (!M) return; const m = { KeyJ: 'top', KeyK: 'slice', KeyL: 'lob', Space: 'top' }[e.code]; if (m) { press(m); e.preventDefault(); } if (e.code === 'ShiftLeft' || e.code === 'KeyD') dash(); if (e.code === 'Escape') { sendEv(['quit']); endTennis(false); } });
}
function updateHud() {
  if (!hud || !M) return; const r = hud.root;
  r.querySelector('.n0').textContent = M.p[0].name; r.querySelector('.n1').textContent = M.p[1].name;
  r.querySelector('.n0').className = 'n0' + (M.server === 0 ? ' sv' : ''); r.querySelector('.n1').className = 'n1' + (M.server === 1 ? ' sv' : '');
  r.querySelector('.g0').textContent = M.games[0]; r.querySelector('.g1').textContent = M.games[1]; hud.pt.textContent = callScore();
}
function confettiRain() { for (let i = 0; i < 6; i++) setTimeout(() => burst(CX + rand(-8, 8), 8, CZ + rand(-10, 10), 30, [0xff8fb8, 0xffd23f, 0x8fd6ff, 0x7bdc5c], 6, .25, 2.4, -3), i * 250); }

// ---------------- start / stop ----------------
let savedFov = 0;
function startMatch(remote, side) {
  if (M) return;
  CX = ARENA.x; CZ = ARENA.z; buildArena(); fade(true, 1); setTimeout(() => fade(false, 500), 60);
  initModels(); initFx(); initCrowd(); initHud(); document.body.classList.add('tn');
  const p = G.player; if (p.mode === 'drive') G.exitVehicle?.();
  if (p.gun) p.gun.visible = false;
  let opp;
  if (remote) opp = mkPlayer(remote, -side, 'remote', remote.name);
  else { if (G.pet) G.pet.g.visible = false; const c = makeCharacter({ shirt: 0x4dabf7, hairStyle: 'cap' }); G.scene.add(c.g); setHat(c, 'headband'); opp = mkPlayer(c, -side, 'ai', 'Coach ' + pick(CFG.friends)); fans.push(c); }
  const me = mkPlayer(p, side, 'me', myName() || CFG.kid || 'You');
  const ps = side > 0 ? [me, opp] : [opp, me];
  M = { p: ps, meI: ps.indexOf(me), pts: [0, 0], games: [0, 0], server: 0, serveTry: 1, rally: 0, over: false, pointDone: false };
  seenEv = -1; evLog.length = 0; G.tennisOn = true; G.paused = false;
  savedFov = G.camera.fov; G.camera.fov = innerWidth < innerHeight ? 64 : 48; G.camera.updateProjectionMatrix();
  ballM.visible = true; trailM.visible = true; M.snap = true;
  updateHud(); resetPoint();
  bigText('Let’s play!', '#ffd23f', 1.4); speak(remote ? 'Tennis time! ' + me.name + ' versus ' + opp.name + '. Best of three games!' : 'Welcome to the Tennis Club! Best of three games. Play!');
  SFX.whistle?.();
}
function startTennis() {
  const near = (G.remotes || []).filter(r => r.g.visible || r.drive);
  if (!near.length) { startMatch(null, 1); return; }
  G.notify?.({ icon: '🎾', from: 'Tennis Club', title: 'Who do you want to play?', text: 'Play the coach, or challenge a friend!', actions: [{ label: 'Coach', fn: () => startMatch(null, 1) }, ...near.slice(0, 2).map(r => ({ label: r.name, go: true, fn: () => challenge(r) }))] });
}
export function endTennis(finished) {
  if (!M) return;
  const meP = M.p[M.meI], won = finished && M.winner === M.meI;
  for (const P of M.p) { P.racket.parent?.remove(P.racket); if (P.sk) { P.sk.holder.parent?.remove(P.sk.holder); P.sk.mix.stopAllAction(); P.c.P.visible = !P.c.hum; if (P.c.hum) P.c.hum.holder.visible = true; } if (P.kind === 'ai') { G.scene.remove(P.c.g); fans = fans.filter(f => f !== P.c); } if (P.c.pivot) P.c.pivot.rotation.z = 0; }
  if (finished) { if (won) { G.save.tennisWins = (G.save.tennisWins || 0) + 1; G.onScore?.(); addCoins(40); toast('🏆 +40 🪙', 3.5); } else { addCoins(10); toast('🎾 +10 🪙', 3); } }
  const ts = G.spots.tennis, p = G.player; p.x = ts.x + 12.5; p.z = ts.z + meP.side * 6; p.y = 0; p.vx = p.vz = 0; if (p.gun) p.gun.visible = true; hideArena(); fade(true, 1); setTimeout(() => fade(false, 500), 60);
  M = null; G.tennisOn = false; G.paused = false; document.body.classList.remove('tn'); if (hud) hud.root.style.display = 'none';
  for (const m of [ballM, ringM, markM, trailM, tgtM, aimM]) m.visible = false;
  if (G.pet) { G.pet.g.visible = true; G.pet.x = p.x + 1.5; G.pet.z = p.z; }
  if (benches) benches.visible = false; fans.forEach(f => f.g.visible = false); G.extraCrowd = [];
  G.camera.fov = savedFov || G.camera.fov; G.camera.updateProjectionMatrix(); G.camSnap = true;
}

// ---------------- per frame ----------------
const _look = new THREE.Vector3(), camKick = new THREE.Vector3();
export function updateTennis(rdt) {
  if (G.tennisOn) ambience(rdt);
  if (!M) return;
  if (hitStop > 0) { hitStop -= rdt; rdt *= .1; }
  const slow = M.slowAt && G.t > M.slowAt && G.t < M.slowAt + .7;
  scale = lerp(scale, slow ? .28 : 1, Math.min(1, rdt * 10));
  const dt = rdt * scale; G.t += dt;
  const me = M.p[M.meI], opp = M.p[1 - M.meI];
  meStep(me, dt);
  if (opp.kind === 'ai') aiStep(opp, dt);
  else { const r = opp.c; opp.x = r.x - CX; opp.z = r.z - CZ; }
  serveStep(dt);
  // the ball
  const events = [];
  if (ball.live && !M.serving) { acc += dt; while (acc >= STEP) { acc -= STEP; stepBall(STEP, events); } }
  if (!M.pointDone && events.length) judge(events);
  if (M.pending && G.t - M.pending.at > .8) { const p = M.pending; M.pending = null; if (p.fault) fault(1 - M.meI); else pointTo(p.winner, p.why); }
  for (const e of events) if (e.e === 'bounce') { burst(e.x + CX, GY + .05, e.z + CZ, 8, [0xffffff, 0xcfe8ff], 2.6, .12, .35); ringAt(e.x + CX, GY + .05, e.z + CZ, 0xffffff, .9, true); markAt(e.x + CX, e.z + CZ); tone(150, .05, 'sine', .07); }
  // ball after the point: let it roll and settle
  if (M.pointDone && ball.live) { acc += dt; while (acc >= STEP) { acc -= STEP; stepBall(STEP, []); } }
  for (const P of M.p) { P.swing = Math.max(0, P.swing - dt); placePlayer(P, dt); shadow(P.c.x, P.c.z, .6); }
  // ball, trail, shadow
  ballM.position.set(ball.x + CX, ball.y, ball.z + CZ); ballM.rotation.x += dt * (ball.spin * 20 + 4);
  if (glowM) { glowM.material.color.setHex(ball.live && !M.serving ? (SHOTS[ball.type]?.col || 0xfff27a) : 0xfff27a); glowM.scale.setScalar(1.15 + Math.sin(G.t * 20) * .05 + (ball.sq || 0) * 4); }
  if (ball.live && !M.serving && !M.pointDone && ball.bounces === 0 && (ball.type === 'smash' || ball.power > .5 || ball.type === 'lob') && Math.random() < rdt * 30)
    particle(ball.x + CX + rand(-.15, .15), ball.y + rand(-.15, .15), ball.z + CZ + rand(-.15, .15), rand(-.6, .6), rand(-.2, .8), rand(-.6, .6), pick([SHOTS[ball.type]?.col || 0xffffff, 0xffffff, 0xfff27a]), .18, .45, 1, 0);
  ball.sq = Math.max(0, (ball.sq || 0) - rdt); { const q = ball.sq * 3.2; ballM.scale.set(1 + q, 1 - q * .8, 1 + q); }
  fxStep(rdt);
  for (const P of M.p) { if (P.pop > 0) { P.pop -= rdt; P.racket.scale.setScalar(1 + Math.max(0, P.pop) * 2.2); } }
  for (const P of M.p) {
    P.hop = Math.max(0, (P.hop || 0) - dt); P.lunge = Math.max(0, (P.lunge || 0) - dt); P.emoT = Math.max(0, (P.emoT || 0) - dt);
    const ready = ball.live && ball.by !== P.side && !M.pointDone && P.swing <= 0, spd = Math.hypot(P.vx, P.vz);
    const crouch = ready ? .09 + (spd < 2 ? Math.abs(Math.sin(G.t * 9 + (P.side > 0 ? 0 : 1))) * .05 : 0) : 0;
    const celebrate = P.emoT > 0 && P.emo === 'win' ? Math.abs(Math.sin(P.emoT * 9)) * .35 : 0;
    if (P.sk) P.sk.holder.position.y = -.55 - crouch * .7 + celebrate * .5 + Math.sin((1 - P.hop / .22) * Math.PI) * (P.hop > 0 ? .3 : 0);
    else if (P.c.P) P.c.P.position.y = -.55 - crouch + celebrate + Math.sin((1 - P.hop / .22) * Math.PI) * (P.hop > 0 ? .3 : 0);
    if (P.c.pivot && !(P.dive > 0)) {
      const lean = clamp(-P.vx * P.side * .028, -.3, .3), fwd = P.lunge > 0 ? Math.sin(P.lunge / .3 * Math.PI) * .32 : P.emoT > 0 && P.emo === 'lose' ? .35 : ready ? .14 : clamp(spd * .015, 0, .2);
      P.c.pivot.rotation.z = lerp(P.c.pivot.rotation.z, lean, Math.min(1, dt * 12)); P.c.pivot.rotation.x = lerp(P.c.pivot.rotation.x, fwd, Math.min(1, dt * 14));
    }
    if (P.sk) { }
    else if (P.emoT > 0 && P.swing <= 0) { const a = P.c.arms;
      if (P.emo === 'win') { a[0].rotation.x = -2.9 + Math.sin(P.emoT * 18) * .35; a[0].rotation.z = -.2; }
      else { a[0].rotation.x = .25; a[1].rotation.x = .2; a[0].rotation.z = -.1; if (P.c.head) P.c.head.rotation.x = .45; }
    } else if (P.c.head) P.c.head.rotation.x = lerp(P.c.head.rotation.x, 0, Math.min(1, dt * 8));
  }
  shadow(ball.x + CX, ball.z + CZ, .55 + Math.max(0, 1 - ball.y / 10) * .2, GY);
  { // where the ball will land on my side: a pulsing target
    const B = M.bounceAt, show = B && ball.live && ball.bounces === 0 && !M.pointDone; tgtM.visible = !!show;
    if (show) {
      const mine = B.side === me.side, left = clamp(1 - (G.t - (M.shotAt || 0)) / Math.max(.2, B.t || 1), 0, 1);
      tgtM.position.set(B.x + CX, GY + .04, B.z + CZ); tgtM.scale.setScalar((mine ? 1.15 : .8) * (1 + Math.sin(G.t * 14) * .06));
      tgtM.children[1].material.color.setHex(mine ? 0xffd23f : SHOTS[ball.type]?.col || 0xffffff); tgtM.children[0].material.opacity = mine ? .45 : .25;
      tgtC.scale.setScalar(1 + left * 2.2); tgtC.material.opacity = .35 + (1 - left) * .6;
    }
  }
  { const ga = me.gAim && G.t < me.gAim.until && !M.pointDone; aimM.visible = !!ga;
    if (ga) { const sv = M.serving && M.serving.by === M.meI, sh = SHOTS[sv ? 'serve' : me.q || 'top'], [ax, az] = W(clamp(me.gAim.x * 7.6, -HW + .5, HW - .5), -me.side * (sh.depth + me.gAim.y * 2.4));
      aimM.position.set(ax, GY + .05, az); aimM.material.color.setHex(sh.col); aimM.rotation.z += rdt * 4; aimM.scale.setScalar(1.2 + Math.sin(G.t * 12) * .1); } }
  if (ball.live && !M.serving) { ball.trail.push([ball.x + CX, ball.y, ball.z + CZ]); if (ball.trail.length > 26) ball.trail.shift(); } else ball.trail.length = 0;
  drawTrail();
  // charge ring and bar for me
  const ch = me.q && !M.serving ? clamp((G.t - me.qT) / .8, 0, 1) : 0;
  ringM.visible = !!me.q; if (me.q) { ringM.position.set(me.c.x, GY + .03, me.c.z); ringM.scale.setScalar(.8 + ch * .7); ringM.material.color.setHex(SHOTS[me.q]?.col || 0xffd23f); ringM.material.opacity = .5 + ch * .4; }
  hud.ch.classList.toggle('on', !!me.q); hud.chi.style.width = (ch * 100) + '%';
  crowdStep(dt);
  // camera like Mario Tennis: just behind and above me, looking across the net; it follows me and leans toward the ball
  const s = me.side, cam = G.camera, port = innerWidth < innerHeight;
  const TC = G.tcam || {}, back = TC.back ?? (port ? 12 : 10), up = TC.up ?? (port ? 15 : 9.5);
  const bx = ball.live ? ball.x : me.x, [cx, cz] = W(me.x * .88 + bx * .06, me.z + s * back);
  const zoom = slow ? .85 : 1;
  if (M.snap) { M.snap = false; cam.position.set(cx, up, cz); }
  const fl = Math.min(1, rdt * 4.5);
  cam.position.x = lerp(cam.position.x, cx, fl); cam.position.y = lerp(cam.position.y, up * zoom, Math.min(1, rdt * 4)); cam.position.z = lerp(cam.position.z, cz - s * (1 - zoom) * 5, fl);
  camKick.multiplyScalar(Math.exp(-rdt * 9)); cam.position.add(camKick);
  const [lx, lz] = W(me.x * .5 + bx * .15, me.z - s * (TC.look ?? (port ? 10 : 10.5)));
  _look.set(lx, TC.ly ?? 0, lz); cam.lookAt(_look);
  const wantFov = TC.fov ?? (port ? 64 : 46); if (Math.abs(cam.fov - wantFov) > .5) { cam.fov = lerp(cam.fov, wantFov, Math.min(1, rdt * 5)); cam.updateProjectionMatrix(); }
  if (G.shake > 0) { cam.position.x += rand(-1, 1) * G.shake * (G.calm ? .12 : .4); cam.position.y += rand(-1, 1) * G.shake * (G.calm ? .12 : .4); G.shake = Math.max(0, G.shake - rdt); }
}
function drawTrail() {
  const tr = ball.trail, N = 18, pos = trailM.geometry.attributes.position, col = trailM.geometry.attributes.color, c = new THREE.Color(SHOTS[ball.type]?.col || 0xffffff);
  trailM.visible = tr.length > 2;
  for (let i = 0; i < N; i++) {
    const p = tr[Math.max(0, tr.length - N + i)] || tr[0] || [0, 0, 0], k = i / (N - 1), w = .32 * k;
    pos.setXYZ(i * 2, p[0], p[1] + w, p[2]); pos.setXYZ(i * 2 + 1, p[0], p[1] - w, p[2]);
    col.setXYZW(i * 2, c.r, c.g, c.b, k * .7); col.setXYZW(i * 2 + 1, c.r, c.g, c.b, k * .7);
  }
  pos.needsUpdate = true; col.needsUpdate = true;
}
export function initTennis3D() { loadMinis(); G.startTennis = startTennis; G.endTennis = endTennis; G.tennis = { press, startMatch, get M() { return M; }, ball }; }
