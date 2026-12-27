// Sea Lab: Subnautica-style salvage and base building under the sea, off the beach.
// • Dive and swim past scrap piles, glowing crystals and shells to collect them (just swim close).
// • The Sea Lab site sits on the seabed straight out from the beach. Swim to it with enough stuff and tap BUILD.
//   1 Air dome (refills your air inside) · 2 Coral garden & lights · 3 Glass tunnel + observatory
//   4 Sea scooter dock (you swim almost twice as fast) · 5 Beacon tower (shines up to the surface)
// Friends can dive with you and help gather; each diver keeps their own stuff.
import { G, THREE, clamp, rand, pick, mat, mesh, sph, cyl, toast, SFX, tone, addCoins, persist } from './core.js';
import { SURF, seabed } from './water.js';

const LAB = { x: 10, z: 292 };
const MODS = [
  { n: 'Air dome', need: { scrap: 6 } }, { n: 'Coral garden & lights', need: { crystal: 3, shell: 4 } },
  { n: 'Glass tunnel + observatory', need: { scrap: 8, crystal: 4 } }, { n: 'Sea scooter dock', need: { scrap: 10, crystal: 5, shell: 5 } },
  { n: 'Beacon tower', need: { crystal: 8, shell: 6 } }];
const KIND = { scrap: { col: 0x8a93a6, n: 'scrap' }, crystal: { col: 0x5ff6ff, n: 'crystal' }, shell: { col: 0xff8fb8, n: 'shell' } };
const inv = () => (G.save.sea ||= { scrap: 0, crystal: 0, shell: 0 });
const lvl = () => G.save.lab || 0;
let nodes = [], labG = null, built = [], hud = null, ghostG = null;
function node(kind) {
  const g = new THREE.Group();
  if (kind === 'scrap') { mesh(cyl(.5, .5, 1, 10), mat(0xb5652e), 0, .5, 0, g).rotation.z = 1.2; mesh(new THREE.BoxGeometry(1.2, .3, .8), mat(0x8a93a6), .6, .2, .4, g).rotation.y = .6; mesh(new THREE.BoxGeometry(.7, .7, .1), mat(0x6b7386), -.4, .35, -.3, g).rotation.x = .5; }
  if (kind === 'crystal') for (let i = 0; i < 4; i++) { const c = mesh(new THREE.OctahedronGeometry(.35 + Math.random() * .3, 0), mat(0x5ff6ff, { emissive: 0x1f9aaa }), rand(-.4, .4), .5, rand(-.4, .4), g); c.scale.y = 2; c.rotation.z = rand(-.4, .4); }
  if (kind === 'shell') { const c = mesh(new THREE.ConeGeometry(.45, .9, 8), mat(0xff8fb8, { emissive: 0x7a2a4a }), 0, .3, 0, g); c.rotation.z = 1.3; mesh(sph(.25, 8, 6), mat(0xfff1e6), .3, .2, .2, g); }
  return g;
}
function spawnNode(n) { const a = rand(0, 6.283), r = rand(6, 60); n.x = LAB.x + Math.cos(a) * r * 1.4; n.z = clamp(LAB.z + Math.sin(a) * r * .6, 250, 335); n.g.position.set(n.x, seabed(n.x, n.z), n.z); n.g.visible = true; n.got = false; }
function buildLab() {
  labG = new THREE.Group(); labG.position.set(LAB.x, seabed(LAB.x, LAB.z), LAB.z); G.scene.add(labG);
  // the build site: a glowing blueprint pad
  ghostG = mesh(cyl(6, 6, .1, 40), mat(0x5ff6ff, { transparent: true, opacity: .35 }), 0, .1, 0, labG);
  const glass = mat(0x9ff4ff, { transparent: true, opacity: .28 }), frame = mat(0xfff1c4), glow = c => mat(c, { emissive: c });
  built = [
    () => { const g = new THREE.Group(); g.add(mesh(new THREE.SphereGeometry(5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass)); for (let i = 0; i < 8; i++) { const r = mesh(new THREE.TorusGeometry(5, .12, 6, 30, Math.PI), frame); r.rotation.y = i / 8 * Math.PI; g.add(r); } g.add(mesh(cyl(5.2, 5.2, .4, 32), frame, 0, .2, 0)); return g; },
    () => { const g = new THREE.Group(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; const c = mesh(new THREE.ConeGeometry(.4, rand(1, 2.4), 6), mat(pick([0xff8fb8, 0xffb347, 0xb98cff])), Math.cos(a) * 7.5, .6, Math.sin(a) * 7.5); g.add(c); } for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .4; g.add(mesh(cyl(.12, .12, 3, 6), frame, Math.cos(a) * 6, 1.5, Math.sin(a) * 6)); g.add(mesh(sph(.4, 10, 8), glow(0xfff1c4), Math.cos(a) * 6, 3.1, Math.sin(a) * 6)); } return g; },
    () => { const g = new THREE.Group(); const t = mesh(cyl(1.4, 1.4, 10, 16, 1, true), glass, 9.5, 1.5, 0); t.rotation.z = Math.PI / 2; g.add(t); g.add(mesh(new THREE.SphereGeometry(3.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass, 17, 0, 0)); for (let i = 0; i < Object.keys(G.save.weirdBook || {}).length + 2; i++) g.add(mesh(sph(.3, 8, 6), glow(pick([0x5ff6ff, 0xff4fd8, 0x7dff2b, 0xffe14a])), 17 + rand(-1.5, 1.5), rand(.6, 2.2), rand(-1.5, 1.5))); return g; },
    () => { const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(4, .4, 3), frame, -9, .2, 0)); const sc = mesh(new THREE.CapsuleGeometry(.4, 1.2, 4, 8), mat(0xffd23f), -9, 1, 0); sc.rotation.z = Math.PI / 2; g.add(sc); g.add(mesh(cyl(.35, .35, .3, 10), mat(0x2b2140), -9.9, 1, 0)); return g; },
    () => { const g = new THREE.Group(); const top = SURF - labG.position.y + 3; g.add(mesh(cyl(.4, .6, top, 8), frame, 0, top / 2, -7)); g.add(mesh(sph(1, 14, 10), glow(0x5ff6ff), 0, top, -7)); return g; },
  ];
  for (let i = 0; i < lvl(); i++) labG.add(built[i]());
  if (lvl() >= 4) G.seaScoot = true;
}
function makeHud() {
  const st = document.createElement('style'); st.textContent = `#seaH{position:fixed;left:50%;transform:translateX(-50%);top:calc(max(10px,env(safe-area-inset-top)) + 178px);z-index:8;display:none;gap:5px;font:800 13px "Baloo 2",system-ui;pointer-events:none;white-space:nowrap}
  #seaH span{background:#fffaf5;border-radius:14px;padding:3px 10px;color:#2b2140;box-shadow:0 3px 0 rgba(43,33,64,.18)}body.swim #seaH{display:flex}body.tn #seaH{display:none!important}
  #buildB{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(max(18px,env(safe-area-inset-bottom)) + 210px);z-index:9;display:none;border:0;border-radius:20px;padding:12px 18px;font:900 17px "Baloo 2",system-ui;color:#fff;background:#2ec4a0;box-shadow:0 5px 0 #1f8a70;pointer-events:auto}
  #buildB.no{background:#9a94b0;box-shadow:0 5px 0 #6b6582}`;
  document.head.appendChild(st);
  hud = document.createElement('div'); hud.id = 'seaH'; document.body.appendChild(hud);
  const b = document.createElement('button'); b.id = 'buildB'; b.onclick = build; document.body.appendChild(b);
}
const afford = m => Object.entries(m.need).every(([k, v]) => inv()[k] >= v);
const needTxt = m => Object.entries(m.need).map(([k, v]) => `${v} ${k}`).join(' + ');
function build() {
  const m = MODS[lvl()]; if (!m) return; if (!afford(m)) { toast('You need ' + needTxt(m) + '. Dive and collect more!'); return; }
  for (const [k, v] of Object.entries(m.need)) inv()[k] -= v;
  const g = built[lvl()](); labG.add(g); G.save.lab = lvl() + 1; persist(); if (lvl() >= 4) G.seaScoot = true;
  SFX.yay?.(); addCoins(40); toast(`Built the ${m.n}!` + (lvl() === 1 ? ' Your air refills inside the dome.' : lvl() === 4 ? ' You can swim super fast now!' : ''), 3.5);
  G.vfx?.impact(LAB.x, labG.position.y + 2, LAB.z, 0x5ff6ff, 3, false); G.speak?.('narrator', `The ${m.n} is ready! Sea Lab is growing!`, 3);
}
let lastInv = '';
export function sealabTick(dt) {
  if (!labG) { if (!G.scene) return; buildLab(); makeHud(); for (let i = 0; i < 30; i++) { const kind = i % 3 === 0 ? 'crystal' : i % 3 === 1 ? 'scrap' : 'shell', n = { kind, g: node(kind) }; G.scene.add(n.g); spawnNode(n); nodes.push(n); } }
  const p = G.player, vis = !!(G._uwVis || p.swimming);
  for (const n of nodes) {
    if (n.got) { if (G.t > n.back) spawnNode(n); continue; }
    n.g.visible = vis; if (!vis) continue;
    if (n.kind === 'crystal') n.g.rotation.y += dt;
    if (p.swimming && Math.hypot(p.x - n.x, p.z - n.z) < 2.6 && Math.abs(p.y - n.g.position.y) < 3.2) {
      n.got = true; n.back = G.t + 90; n.g.visible = false; inv()[n.kind]++; persist();
      tone(800, .08, 'triangle', .08, 1200); G.vfx?.impact(n.x, n.g.position.y + .5, n.z, KIND[n.kind].col, .7, false); G.popText?.(n.x, n.g.position.y + 1.5, n.z, '+1 ' + KIND[n.kind].n, '#' + KIND[n.kind].col.toString(16));
    }
  }
  if (labG) { labG.visible = vis; ghostG.material.opacity = .25 + Math.sin(G.t * 3) * .1; }
  // inside the dome: free air
  const dl = Math.hypot(p.x - LAB.x, p.z - LAB.z); G.inDome = lvl() >= 1 && p.under && dl < 4.8;
  const near = p.swimming && dl < 12, m = MODS[lvl()], b = document.getElementById('buildB');
  if (b) { b.style.display = near && m ? 'block' : 'none'; if (near && m) { b.textContent = `BUILD ${m.n} (${needTxt(m)})`; b.classList.toggle('no', !afford(m)); } }
  const t = `Scrap ${inv().scrap}|Crystal ${inv().crystal}|Shell ${inv().shell}|Sea Lab ${lvl()}/5`; if (hud && t !== lastInv) { lastInv = t; hud.innerHTML = t.split('|').map(x => `<span>${x}</span>`).join(''); }
  if (G.seaScoot && p.swimming && Math.hypot(p.vx || 0, p.vz || 0) > 6 && Math.random() < dt * 20) G.vfx?.glow(p.x, p.y + .6, p.z, 0, 1, 0, 0xdff6ff, .15, .8, -2, 0, 1.2);
}
