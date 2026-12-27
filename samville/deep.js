// Under the sea, made cinematic, plus spearfishing for very strange creatures.
// • Below the surface: teal depth fog that darkens as you go down, light shafts slanting from the surface,
//   drifting marine snow, a bright shimmering "window" of the sky overhead, bubbles.
// • The Glow Trench: a deep crack in the sea floor past the reefs, with glowing vents.
// • Alien creatures (glow jellies, lantern gulpers, eyeball rays, neon ribbon eels, star puffers, crystal
//   squid) wander the reefs and the trench. They flee when you get close.
// • Spear gun: the SPEAR button (or F) fires a spear on a line; it locks on to the creature you're facing.
//   Catch every kind to fill the Weird Fish Book.
import { G, THREE, GRAD, clamp, lerp, rand, pick, SFX, tone, noise, burst, particle, toast, addCoins, persist } from './core.js';
import { iconSvg } from './icons.js';
import { SEA, SURF, seabed, TRENCH } from './water.js';

// ---------------- shared bits ----------------
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const glow = (col, s, op = .8) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.scale.setScalar(s); return m; };
const toon = (col, emi = 0, ei = .8) => new THREE.MeshToonMaterial({ color: col, gradientMap: GRAD, emissive: emi, emissiveIntensity: ei });
const neon = (col, op = 1) => new THREE.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op, fog: false });
const M = (g, m, x = 0, y = 0, z = 0, p) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p && p.add(o); return o; };

// ---------------- the creatures ----------------
const KINDS = {
  jelly: { name: 'Glow Jelly', pay: 15, r: 1.1, speed: 1.2 },
  gulper: { name: 'Lantern Gulper', pay: 30, r: 1.3, speed: 2.6 },
  ray: { name: 'Eyeball Ray', pay: 25, r: 1.6, speed: 3.2 },
  eel: { name: 'Neon Ribbon Eel', pay: 35, r: 1.0, speed: 3.6 },
  puffer: { name: 'Star Puffer', pay: 20, r: 1.0, speed: 2.2 },
  squid: { name: 'Crystal Squid', pay: 40, r: 1.0, speed: 4.2 },
};
function build(kind) {
  const g = new THREE.Group(), parts = {};
  if (kind === 'jelly') {
    const col = pick([0xff5fd2, 0x5ff6ff, 0xb98cff]);
    parts.bell = M(new THREE.SphereGeometry(.9, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: col, emissive: col, emissiveIntensity: .7, transparent: true, opacity: .72, gradientMap: GRAD, side: THREE.DoubleSide }), 0, 0, 0, g);
    M(new THREE.SphereGeometry(.42, 10, 8), neon(0xffffff, .9), 0, .25, 0, g);
    parts.ten = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, t = new THREE.Group(); t.position.set(Math.cos(a) * .55, 0, Math.sin(a) * .55); g.add(t); M(new THREE.CylinderGeometry(.04, .02, 2.2, 4).translate(0, -1.1, 0), neon(col, .8), 0, 0, 0, t); parts.ten.push(t); }
    g.add(glow(col, 4.5, .55));
  } else if (kind === 'gulper') {
    const body = M(new THREE.SphereGeometry(1, 14, 10), toon(0x3a2156), 0, 0, 0, g); body.scale.set(1, .85, 1.15);
    parts.jaw = M(new THREE.SphereGeometry(.85, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(0x2a1640), 0, -.15, .45, g);
    for (let i = 0; i < 9; i++) { const a = -1.2 + i * .3; M(new THREE.ConeGeometry(.07, .35, 4), neon(0xfff6e0), Math.sin(a) * .75, -.05, .55 + Math.cos(a) * .55, g).rotation.x = Math.PI; }
    for (const s of [-1, 1]) { M(new THREE.SphereGeometry(.2, 8, 6), neon(0xfff4a0), s * .45, .45, .8, g); M(new THREE.SphereGeometry(.09, 6, 4), neon(0x111111), s * .48, .47, .97, g); }
    const st = new THREE.Group(); st.position.set(0, .8, .3); g.add(st); M(new THREE.CylinderGeometry(.04, .04, 1.4, 4).translate(0, .7, 0), toon(0x3a2156), 0, 0, 0, st).rotation.x = .9;
    const lure = M(new THREE.SphereGeometry(.2, 10, 8), neon(0xffe14a), 0, 1.25, 1.0, st); lure.add(glow(0xffd23f, 3.2, .9)); parts.lure = st;
    parts.tail = M(new THREE.ConeGeometry(.6, 1, 4), toon(0x5a2f86), 0, 0, -1.4, g); parts.tail.rotation.x = -Math.PI / 2;
  } else if (kind === 'ray') {
    const body = M(new THREE.SphereGeometry(1.2, 16, 8), toon(0x2bd1c0, 0x0b6f66, .6), 0, 0, 0, g); body.scale.set(1, .22, .8);
    parts.wings = []; for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.x = s * .9; g.add(w); const m = M(new THREE.ConeGeometry(.9, 2.2, 3), toon(0x37e6a8, 0x0d7a5c, .5), s * 1.1, 0, 0, w); m.rotation.z = s * Math.PI / 2; m.scale.set(1, 1, .15); parts.wings.push(w); }
    M(new THREE.SphereGeometry(.42, 14, 10), neon(0xffffff), 0, .2, .25, g); M(new THREE.SphereGeometry(.24, 12, 8), neon(0xff3dbb), 0, .3, .5, g); M(new THREE.SphereGeometry(.12, 8, 6), neon(0x111111), 0, .34, .66, g);
    M(new THREE.CylinderGeometry(.05, .01, 2.4, 4), toon(0x2bd1c0), 0, 0, -1.9, g).rotation.x = Math.PI / 2;
    g.add(glow(0x5affe0, 3, .35));
  } else if (kind === 'eel') {
    parts.seg = []; for (let i = 0; i < 14; i++) { const s = M(new THREE.SphereGeometry(.32 * (1 - i / 18), 8, 6), toon(i % 2 ? 0x39ff7a : 0x1fd1ff, i % 2 ? 0x0f9a3c : 0x0a7a9a, .9), 0, 0, -i * .45, g); parts.seg.push(s); if (i % 3 === 0) s.add(glow(0x39ff7a, 1.4, .6)); }
    for (const sx of [-1, 1]) M(new THREE.SphereGeometry(.09, 6, 4), neon(0xff2d6b), sx * .18, .15, .2, parts.seg[0]);
  } else if (kind === 'puffer') {
    parts.ball = M(new THREE.IcosahedronGeometry(.7, 1), toon(0xffb23f, 0x804000, .4), 0, 0, 0, g);
    const sp = new THREE.ConeGeometry(.09, .45, 4).translate(0, .45, 0), pos = new THREE.IcosahedronGeometry(1, 1).attributes.position; const seen = new Set();
    for (let i = 0; i < pos.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, i), k = v.toArray().map(a => a.toFixed(2)).join(); if (seen.has(k)) continue; seen.add(k); const c = M(sp, neon(0xff4f8b), 0, 0, 0, parts.ball); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); c.position.copy(v).multiplyScalar(.55); }
    for (const s of [-1, 1]) M(new THREE.SphereGeometry(.16, 8, 6), neon(0xffffff), s * .3, .2, .55, parts.ball);
  } else if (kind === 'squid') {
    const b = M(new THREE.ConeGeometry(.45, 2, 6), new THREE.MeshToonMaterial({ color: 0xbfe8ff, emissive: 0x4fa8ff, emissiveIntensity: .8, transparent: true, opacity: .8, gradientMap: GRAD }), 0, 0, -.6, g); b.rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) M(new THREE.OctahedronGeometry(.45, 0), neon(0x9ff0ff, .85), s * .4, 0, -1.3, g).scale.set(.3, 1, 1);
    parts.arms = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, t = new THREE.Group(); t.position.set(Math.cos(a) * .22, Math.sin(a) * .22, .4); g.add(t); M(new THREE.CylinderGeometry(.05, .01, 1.4, 4).translate(0, .7, 0), neon(0xfff36b), 0, 0, 0, t).rotation.x = Math.PI / 2; parts.arms.push(t); }
    g.add(glow(0x7fd8ff, 3.4, .5));
  }
  g.traverse(o => { if (o.isMesh) o.frustumCulled = true; });
  return { g, parts };
}

// homes: around the reefs and down in the trench
const HOMES = [
  // right off the beach, where you swim in: easy first catches
  [-20, 262, 'jelly'], [15, 268, 'puffer'], [40, 258, 'jelly'], [-45, 270, 'ray'], [70, 266, 'puffer'], [-75, 260, 'eel'], [100, 272, 'jelly'], [-110, 268, 'squid'], [5, 285, 'gulper'], [60, 288, 'ray'],
  [0, 300, 'jelly'], [-90, 290, 'puffer'], [110, 320, 'ray'], [-200, 315, 'jelly'], [210, 300, 'puffer'], [40, 330, 'ray'], [-150, 345, 'gulper'],
  [-85, 380, 'gulper'], [-60, 400, 'eel'], [-110, 370, 'eel'], [-40, 360, 'squid'], [-130, 405, 'squid'], [-90, 350, 'jelly'], [150, 350, 'eel'], [-30, 395, 'jelly'], [-75, 410, 'ray']];
let mobs = [], built = false;
function spawn(m) {
  const [hx, hz] = m.home, a = rand(0, 6.28), r = rand(2, 10); m.x = hx + Math.cos(a) * r; m.z = hz + Math.sin(a) * r;
  const fl = seabed(m.x, m.z); m.y = lerp(fl + 1.5, Math.min(SURF - 1.5, fl + 7), Math.random()); m.got = false; m.g.visible = !!lastVis; m.g.scale.setScalar(1.6); m.vx = m.vy = m.vz = 0; m.flee = 0; m.dir = rand(0, 6.28);
}

// ---------------- atmosphere ----------------
let snowB = null, shafts = [], snow = null, windowM = null, saved = null, under = false;
function buildAtmos() {
  // light shafts: long soft planes slanting down from the surface
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  const g1 = x.createLinearGradient(0, 0, 0, 256); g1.addColorStop(0, 'rgba(255,255,255,.9)'); g1.addColorStop(.5, 'rgba(255,255,255,.35)'); g1.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g1; x.fillRect(0, 0, 64, 256);
  x.globalCompositeOperation = 'destination-in'; const g2 = x.createLinearGradient(0, 0, 64, 0); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(.5, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(1, 1).translate(0, -.5, 0);
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0xbff8ff, transparent: true, opacity: .0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.visible = false; m.renderOrder = 5; G.scene.add(m); shafts.push({ m, ox: rand(-28, 28), oz: rand(-28, 28), w: rand(1.5, 5), ph: rand(0, 6.3), sp: rand(.15, .4) }); }
  // marine snow
  const N = 700, pos = new Float32Array(N * 3); snowB = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) snowB[i] = rand(0, 40);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snow = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xdff8ff, size: .09, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, map: glowTex })); snow.visible = false; snow.frustumCulled = false; G.scene.add(snow);
  // the bright window of sky you see looking up from below
  windowM = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x9ff4ff, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  windowM.visible = false; G.scene.add(windowM);
}
const C_SHALLOW = new THREE.Color(0x1d9fb4), C_DEEP = new THREE.Color(0x041a33), _c = new THREE.Color();
function atmos(dt) {
  const cam = G.camera, uw = cam.position.y < SURF - .05 && cam.position.z > SEA, sc = G.scene;
  if (uw !== under) {
    under = uw;
    if (uw) saved = { fog: sc.fog, bg: sc.background }; else if (saved) { sc.fog = saved.fog; sc.background = saved.bg; }
    if (uw) { sc.fog = new THREE.Fog(C_SHALLOW.clone(), 1, 40); sc.background = C_SHALLOW.clone(); }
    for (const s of shafts) s.m.visible = uw; snow.visible = uw; windowM.visible = uw;
    G.dome && (G.dome.visible = !uw); G.underCam = uw; if (G.golden?.sky) G.golden.sky.visible = !uw && G.golden.baked;
  }
  if (!uw) return;
  const depth = clamp((SURF - cam.position.y) / 30, 0, 1);
  _c.copy(C_SHALLOW).lerp(C_DEEP, Math.pow(depth, .8)); sc.fog.color.copy(_c); sc.background.copy(_c); sc.fog.far = lerp(42, 24, depth); sc.fog.near = 1;
  const t = G.t;
  for (const s of shafts) {
    const x = cam.position.x + s.ox + Math.sin(t * s.sp + s.ph) * 3, z = cam.position.z + s.oz + Math.cos(t * s.sp * .8 + s.ph) * 3;
    s.m.position.set(x, SURF, z); s.m.scale.set(s.w, 34, 1); s.m.rotation.set(0, Math.atan2(cam.position.x - x, cam.position.z - z), .28);
    s.m.material.opacity = (.10 + .08 * Math.sin(t * .9 + s.ph * 2)) * (1 - depth * .6);
  }
  { // each flake lives in a 40 m box that wraps around the camera, so it drifts past with real parallax
    const a = snow.geometry.attributes.position, B = snowB, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, w = (v, c) => c + ((((v - c + 20) % 40) + 40) % 40) - 20;
    for (let i = 0; i < a.count; i++) { B[i * 3 + 1] -= dt * .25; B[i * 3] += Math.sin(t * .5 + i) * dt * .1; a.setXYZ(i, w(B[i * 3], cx), w(B[i * 3 + 1], cy), w(B[i * 3 + 2], cz)); }
    a.needsUpdate = true; }
  const r = 7 + (SURF - cam.position.y) * .7; windowM.position.set(cam.position.x, SURF - .08, cam.position.z); windowM.scale.setScalar(r); windowM.material.opacity = .55 * (1 - depth * .8) * (.9 + .1 * Math.sin(t * 3));
}

// ---------------- trench details: glowing vents ----------------
let vents = [];
function buildTrench() {
  const cols = [0x39ffb0, 0xff4fd8, 0x4fc3ff];
  for (let i = 0; i < 9; i++) {
    const x = rand(TRENCH.x0 + 15, TRENCH.x1 - 15), z = rand(TRENCH.z0 + 15, TRENCH.z1 - 10), y = seabed(x, z), col = pick(cols), g = new THREE.Group(); g.position.set(x, y, z);
    M(new THREE.CylinderGeometry(.5, 1.3, 2.4, 7), toon(0x2a2438), 0, 1.2, 0, g); M(new THREE.CylinderGeometry(.42, .42, .1, 10), neon(col), 0, 2.42, 0, g);
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; M(new THREE.ConeGeometry(.25, rand(1, 2.4), 5), neon(col, .85), Math.cos(a) * rand(1.6, 3), .6, Math.sin(a) * rand(1.6, 3), g); }
    g.add(glow(col, 7, .5)).position.y = 2.5;
    g.visible = false; G.scene.add(g); vents.push({ g, x, y, z, col });
  }
}

// ---------------- spear gun ----------------
let spear = null, hud = null;
function spearHud() {
  if (hud) return;
  const st = document.createElement('style'); st.textContent = `
#spearB{position:fixed;right:calc(max(14px,env(safe-area-inset-right)) + 116px);bottom:calc(max(18px,env(safe-area-inset-bottom)) + 104px);width:92px;height:92px;border-radius:50%;border:0;background:#ff4f8b;color:#fff;font:900 15px/1 "Baloo 2",system-ui;box-shadow:0 6px 0 #c42d65;z-index:8;display:none;touch-action:none;place-items:center;padding:0}
#diveB{position:fixed;right:calc(max(14px,env(safe-area-inset-right)) + 116px);bottom:calc(max(18px,env(safe-area-inset-bottom)) + 206px);width:78px;height:78px;border-radius:50%;border:0;background:#24b8ff;color:#fff;font:900 14px/1 "Baloo 2",system-ui;box-shadow:0 6px 0 #1182bf;z-index:8;display:none;touch-action:none;place-items:center;padding:0}
#diveB svg{width:30px;height:30px;display:block;margin:0 auto -2px}#diveB.on{transform:translateY(4px);box-shadow:0 2px 0 #1182bf}
body.swim #diveB{display:grid}body.tn #diveB,body.fishing #diveB{display:none!important}
#spearB svg{width:40px;height:40px;display:block;margin:0 auto -2px}
#spearB:active{transform:translateY(4px);box-shadow:0 2px 0 #c42d65}
body.swim #spearB{display:grid}body.tn #spearB,body.fishing #spearB{display:none!important}
#bookT{position:fixed;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 80px);transform:translateX(-50%);background:#fffaf5;border-radius:16px;padding:4px 12px;font:800 14px "Baloo 2",system-ui;color:#2b2140;box-shadow:0 3px 0 rgba(43,33,64,.2);z-index:8;display:none}
body.uw #bookT{display:block}`;
  document.head.appendChild(st);
  hud = document.createElement('button'); hud.id = 'spearB'; hud.innerHTML = spearIcon() + 'SPEAR';
  hud.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fireSpear(); });
  document.body.appendChild(hud);
  // DIVE: hold to swim down (from the surface it dives in), let go to float back up
  const dv = document.createElement('button'); dv.id = 'diveB'; dv.innerHTML = '<svg viewBox="0 0 40 40"><path d="M20 6v24M10 21l10 10 10-10" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>DIVE';
  const on = e => { e.preventDefault(); e.stopPropagation(); G.diveHold = true; dv.classList.add('on'); }, off = () => { G.diveHold = false; dv.classList.remove('on'); };
  dv.addEventListener('pointerdown', on); dv.addEventListener('pointerup', off); dv.addEventListener('pointercancel', off); dv.addEventListener('pointerleave', off); document.body.appendChild(dv);
  addEventListener('keydown', e => { if (e.code === 'KeyC' && G.player.swimming) G.diveHold = true; }); addEventListener('keyup', e => { if (e.code === 'KeyC') G.diveHold = false; });
  const bt = document.createElement('div'); bt.id = 'bookT'; document.body.appendChild(bt); updBook();
  addEventListener('keydown', e => { if (e.code === 'KeyF' && G.player.swimming) fireSpear(); });
}
const spearIcon = () => `<svg viewBox="0 0 40 40"><path d="M4 36L30 10" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M27 5l9-1-1 9-4-1-3-3z" fill="#fff"/><path d="M5 30l5 5M9 27l4 4" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;
function book() { return (G.save.weirdBook ||= {}); }
function updBook() { const el = document.getElementById('bookT'); if (el) el.textContent = 'Weird Fish Book ' + Object.keys(book()).length + '/' + Object.keys(KINDS).length; }
let spearMesh = null, lineM = null;
let hinted = false;
export function spearHint() { if (hinted || !G.player.swimming) return; hinted = true; toast('Weird creatures live here! Hold DIVE to go under, tap SPEAR to catch them', 4.5); }
function fireSpear() {
  const p = G.player; if (!p.swimming || spear) return;
  // aim: where the camera looks, snapped to the best creature in front of you
  const cam = G.camera, f = new THREE.Vector3(); cam.getWorldDirection(f);
  const o = new THREE.Vector3(p.x, p.y + 1, p.z); if (!p.under) f.y = Math.min(f.y, -.25);
  let best = null, bs = 0;
  for (const m of mobs) { if (m.got) continue; const d = new THREE.Vector3(m.x - o.x, m.y - o.y, m.z - o.z), L = d.length(); if (L > 24) continue; const c = d.dot(f) / L; const sc = c - L / 80; if (c > (p.under ? .7 : .55) && sc > bs) { bs = sc; best = m; } }
  if (best) { f.set(best.x - o.x, best.y - o.y, best.z - o.z).normalize(); }
  else { const yd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)); f.lerp(yd, .5).normalize(); }
  if (!spearMesh) {
    spearMesh = new THREE.Group(); M(new THREE.CylinderGeometry(.04, .04, 1.6, 5).rotateX(Math.PI / 2), toon(0xd8d4e8), 0, 0, -.4, spearMesh); M(new THREE.ConeGeometry(.12, .4, 5).rotateX(Math.PI / 2), neon(0xffffff), 0, 0, .55, spearMesh);
    for (const s of [-1, 1]) M(new THREE.ConeGeometry(.05, .3, 3).rotateX(-Math.PI / 2), neon(0xff4f8b), s * .08, 0, .25, spearMesh);
    G.scene.add(spearMesh);
    lineM = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .7, fog: false })); lineM.frustumCulled = false; G.scene.add(lineM);
  }
  spear = { x: o.x, y: o.y, z: o.z, vx: f.x * 30, vy: f.y * 30, vz: f.z * 30, t: 0, back: false, carry: null, target: best };
  spearMesh.visible = lineM.visible = true; spearMesh.position.copy(o);
  tone(180, .12, 'sawtooth', .08, 90); noise(.12, .18, 700); G.shake = Math.max(G.shake || 0, .08);
  for (let i = 0; i < 6; i++) particle(o.x, o.y, o.z, f.x * 4 + rand(-1, 1), f.y * 4 + rand(-1, 1), f.z * 4 + rand(-1, 1), 0xdff6ff, .14, .6, -2);
  p.throwT = .3;
}
function spearStep(dt) {
  if (!spear) return;
  const p = G.player, s = spear; s.t += dt;
  if (!s.back) {
    // a little homing on the locked target so it feels great to aim
    if (s.target && !s.target.got) { const d = new THREE.Vector3(s.target.x - s.x, s.target.y - s.y, s.target.z - s.z), L = d.length(); if (L > .1) { d.multiplyScalar(30 / L); s.vx = lerp(s.vx, d.x, Math.min(1, dt * 6)); s.vy = lerp(s.vy, d.y, Math.min(1, dt * 6)); s.vz = lerp(s.vz, d.z, Math.min(1, dt * 6)); } }
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const k = Math.exp(-dt * .8); s.vx *= k; s.vy *= k; s.vz *= k;
    for (const m of mobs) if (!m.got && Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) < KINDS[m.kind].r * 1.6 + .6) { m.got = true; s.carry = m; s.back = true; hit(m); break; }
    if (s.t > .9 || s.y < seabed(s.x, s.z) + .1 || s.y > SURF + .5) { s.back = true; if (s.y < seabed(s.x, s.z) + .3) burst(s.x, s.y, s.z, 8, [0xe8d6b0, 0xc9b58a], 3, .15, .5, -1); }
  } else {
    const d = new THREE.Vector3(p.x - s.x, p.y + 1 - s.y, p.z - s.z), L = d.length();
    if (L < 1.2) { if (s.carry) caught(s.carry); spear = null; spearMesh.visible = lineM.visible = false; return; }
    d.multiplyScalar(Math.min(L, 22 * dt) / L); s.x += d.x; s.y += d.y; s.z += d.z;
    if (s.carry) { const m = s.carry; m.x = s.x; m.y = s.y; m.z = s.z; m.g.position.set(m.x, m.y, m.z); m.g.rotation.z += dt * 6; }
  }
  spearMesh.position.set(s.x, s.y, s.z); spearMesh.lookAt(s.back ? s.x * 2 - p.x : s.x + s.vx, s.back ? s.y * 2 - p.y - 1 : s.y + s.vy, s.back ? s.z * 2 - p.z : s.z + s.vz);
  const a = lineM.geometry.attributes.position; a.setXYZ(0, p.x, p.y + 1, p.z); a.setXYZ(1, s.x, s.y, s.z); a.needsUpdate = true;
}
function hit(m) {
  burst(m.x, m.y, m.z, 18, [0xffffff, 0xff4f8b, 0x5ff6ff, 0xffe14a], 6, .2, .6, -1); G.hitStop = Math.max(G.hitStop || 0, .06);
  tone(520, .08, 'square', .08, 900); tone(880, .1, 'triangle', .08, 1320, .06); G.shake = Math.max(G.shake || 0, .15);
}
function caught(m) {
  const K = KINDS[m.kind], b = book(), first = !b[m.kind]; b[m.kind] = (b[m.kind] || 0) + 1; persist?.();
  addCoins(K.pay); SFX.yay?.(); m.g.visible = false; m.respawn = G.t + 45;
  G.popText?.(m.x, m.y + 1.5, m.z, (first ? 'NEW! ' : '') + K.name + '!', first ? '#ffd23f' : '#ffffff');
  toast((first ? 'New in your book: ' : '') + K.name + '  +' + K.pay, 2.6); updBook();
  if (first) G.speak?.('narrator', 'Whoa! A ' + K.name + '! That one is going in the Weird Fish Book!', 3);
  if (Object.keys(b).length === Object.keys(KINDS).length && first) { toast('Weird Fish Book complete! +100', 3.5); addCoins(100); }
}

// ---------------- creature behaviour ----------------
function mobStep(dt) {
  const p = G.player, t = G.t;
  for (const m of mobs) {
    if (m.got) { if (m.respawn && t > m.respawn && (!spear || spear.carry !== m)) { m.respawn = 0; spawn(m); } continue; }
    if (!G._uwVis && !p.swimming) continue;
    const K = KINDS[m.kind], dx = m.x - p.x, dy = m.y - p.y, dz = m.z - p.z, d = Math.hypot(dx, dy, dz);
    if (d > 90) continue;
    let ax = 0, ay = 0, az = 0;
    if (p.swimming && d < 6) { m.flee = 1.2; }
    if (m.flee > 0) { m.flee -= dt; ax = dx / d * K.speed * 2.2; az = dz / d * K.speed * 2.2; ay = dy / d * K.speed; }
    else { m.dir += Math.sin(t * .3 + m.seed) * dt * .8; ax = Math.cos(m.dir) * K.speed * .5; az = Math.sin(m.dir) * K.speed * .5; const hx = m.home[0] - m.x, hz = m.home[1] - m.z, hd = Math.hypot(hx, hz); if (hd > 14) { ax += hx / hd * K.speed; az += hz / hd * K.speed; } }
    m.vx = lerp(m.vx, ax, Math.min(1, dt * 2)); m.vz = lerp(m.vz, az, Math.min(1, dt * 2)); m.vy = lerp(m.vy, ay + (m.kind === 'jelly' ? Math.sin(t * 1.4 + m.seed) * .8 : 0), Math.min(1, dt * 2));
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    const fl = seabed(m.x, m.z); m.y = clamp(m.y, fl + 1.2, SURF - 1.2); if (m.z < SEA + 6) m.z = SEA + 6;
    const g = m.g, P = m.parts; g.position.set(m.x, m.y, m.z);
    const sp = Math.hypot(m.vx, m.vz); if (sp > .3 && m.kind !== 'jelly') g.rotation.y = lerp(g.rotation.y, Math.atan2(m.vx, m.vz), Math.min(1, dt * 4)) ;
    const ph = t * (2 + sp) + m.seed;
    if (m.kind === 'jelly') { const k = Math.sin(t * 2.6 + m.seed); P.bell.scale.set(1 + k * .12, 1 - k * .15, 1 + k * .12); P.ten.forEach((tn, i) => { tn.rotation.x = Math.sin(t * 2 + i) * .35; tn.rotation.z = Math.cos(t * 1.7 + i) * .35; }); }
    if (m.kind === 'gulper') { P.jaw.rotation.x = .25 + Math.sin(t * 3 + m.seed) * .25; P.lure.rotation.x = Math.sin(t * 1.5) * .25; P.tail.rotation.y = Math.sin(ph * 2) * .5; }
    if (m.kind === 'ray') P.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(ph * 1.3) * .5; });
    if (m.kind === 'eel') P.seg.forEach((s, i) => { s.position.x = Math.sin(ph * 2 - i * .55) * .35 * (i / 6); s.position.y = Math.cos(ph - i * .4) * .1; });
    if (m.kind === 'puffer') { const puff = m.flee > 0 ? 1.6 : 1; P.ball.scale.setScalar(lerp(P.ball.scale.x, puff, Math.min(1, dt * 6))); P.ball.rotation.y += dt; }
    if (m.kind === 'squid') P.arms.forEach((a, i) => { a.rotation.x = Math.sin(ph * 3 + i) * .4; a.rotation.y = Math.cos(ph * 2 + i) * .3; });
  }
}

// ---------------- hooks ----------------
G.deepDebug = () => mobs;
export function initDeep() {
  buildAtmos(); buildTrench(); spearHud();
  for (const [x, z, kind] of HOMES) { const { g, parts } = build(kind); G.scene.add(g); const m = { kind, g, parts, home: [x, z], seed: rand(0, 99) }; spawn(m); g.visible = false; mobs.push(m); }
  built = true;
}
let lastVis = null;
export function deepTick(dt) {
  if (!built) return;
  const vis = !!(G._uwVis || G.player.swimming || G.player.z > SEA - 15);
  if (vis !== lastVis) { lastVis = vis; for (const m of mobs) if (!m.got) m.g.visible = !!lastVis; for (const v of vents) v.g.visible = !!lastVis; }
  if (G.player.swimming) spearHint(); mobStep(dt); spearStep(dt);
}
export function deepPost(dt) { if (built) atmos(dt); }
