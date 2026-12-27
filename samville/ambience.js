// Atmosphere: ambient sound that changes with where you are (park birds, beach waves and seagulls,
// city hum, night crickets) and little living things: butterflies, seagulls, sailboats, kites, pollen in the air.
import { G, THREE, GRAD, rand, pick, clamp, lerp, mat, ink, rbox, sph, cyl, mesh } from './core.js';

let AC = null, out = null, wavesG = null, cityG = null, nb = null, birdT = 1, gullT = 3, cricketT = 1, hornT = 12;
export function initAmbience(ctx) {
  AC = ctx; if (!AC) return;
  out = AC.createGain(); out.gain.value = 0; out.connect(AC.destination);
  nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = nb.getChannelData(0); let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5; } // brown-ish noise
  const loop = (freq, q) => { const s = AC.createBufferSource(); s.buffer = nb; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(out); s.start(); return g; };
  wavesG = loop(700, .7); cityG = loop(180, .5);
  // slow swell on the waves
  const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = .13; lg.gain.value = .35; lfo.connect(lg); lg.connect(wavesG.gain); lfo.start();
}
function chirp(t, f, vol) { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rand(1.2, 1.6), t + .06); o.frequency.exponentialRampToValueAtTime(f * .9, t + .11); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .12); o.connect(g); g.connect(out); o.start(t); o.stop(t + .14); }
function gull(t, vol) { for (let k = 0; k < 2; k++) { const o = AC.createOscillator(), v = AC.createOscillator(), vg = AC.createGain(), g = AC.createGain(); o.type = 'triangle'; const t0 = t + k * .32; o.frequency.setValueAtTime(1350, t0); o.frequency.exponentialRampToValueAtTime(720, t0 + .28); v.frequency.value = 28; vg.gain.value = 40; v.connect(vg); vg.connect(o.frequency); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .03); g.gain.exponentialRampToValueAtTime(.001, t0 + .3); o.connect(g); g.connect(out); o.start(t0); v.start(t0); o.stop(t0 + .32); v.stop(t0 + .32); } }
function cricket(t, vol) { for (let k = 0; k < 3; k++) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = 4600; const t0 = t + k * .05; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .005); g.gain.exponentialRampToValueAtTime(.001, t0 + .035); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + .04); } }
function horn(t, vol) { for (const f of [330, 415]) { const o = AC.createOscillator(), g = AC.createGain(), fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.setValueAtTime(vol, t + .25); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(fl); fl.connect(g); g.connect(out); o.start(t); o.stop(t + .36); } }

// ---- living things ----
const flies = [], gulls = [], boats = [], kites = [];
let motes = null, moteBase = null;
export function initLife3D() {
  const P = G.spots.park, B = G.spots.beach;
  const wingGeo = new THREE.PlaneGeometry(.5, .4).translate(.25, 0, 0);
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group(), c = pick([0xff8fc4, 0xffd23f, 0x8fd6ff, 0xffffff, 0xff8f45, 0xb79cff]);
    const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const l = new THREE.Mesh(wingGeo, m), r = new THREE.Mesh(wingGeo, m); r.scale.x = -1; g.add(l, r); g.rotation.x = -.4; G.scene.add(g);
    flies.push({ g, l, r, hx: P.x + rand(-26, 26), hz: P.z + rand(-26, 26), seed: rand(0, 9) });
  }
  const gw = new THREE.BoxGeometry(1.6, .08, .35).translate(.75, 0, 0);
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group(); const m = mat(0xffffff); const l = new THREE.Mesh(gw, m), r = new THREE.Mesh(gw, m); r.scale.x = -1;
    const bd = mesh(sph(.28, 8), m, 0, 0, 0, g); bd.scale.set(.8, .8, 1.8); g.add(l, r); G.scene.add(g);
    gulls.push({ g, l, r, cx: rand(-160, 160), cz: rand(230, 300), rad: rand(15, 35), h: rand(18, 32), sp: rand(.15, .3) * (Math.random() < .5 ? 1 : -1), seed: rand(0, 9) });
  }
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group(); ink(mesh(rbox(3, .9, 7, .4), mat(pick([0xffffff, 0xff6b5b, 0x4dabf7])), 0, .3, 0, g), .08);
    mesh(cyl(.08, .08, 7, 6), mat(0x9a5b3c), 0, 4, 0, g);
    const sail = new THREE.Shape(); sail.moveTo(0, 0); sail.lineTo(0, 6); sail.lineTo(3.4, 0); const sm = ink(new THREE.Mesh(new THREE.ShapeGeometry(sail), new THREE.MeshToonMaterial({ color: pick([0xffffff, 0xffd23f, 0xff7eb6]), side: THREE.DoubleSide, gradientMap: GRAD })), .06); sm.position.set(.1, 1, .5); g.add(sm);
    g.position.set(rand(-220, 220), 0, rand(290, 420)); g.rotation.y = rand(0, 6); G.scene.add(g); boats.push({ g, seed: rand(0, 9), vx: rand(-1.5, 1.5) });
  }
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); const k = ink(mesh(new THREE.OctahedronGeometry(1.4, 0), mat(pick([0xff4f8b, 0x3fb8ff, 0xffd23f])), 0, 0, 0, g), .06); k.scale.set(1, 1.3, .12);
    for (let j = 1; j <= 4; j++) mesh(sph(.18, 6), mat(pick([0xffffff, 0xff8f45, 0x7bdc5c])), 0, -1.6 - j * .6, 0, g);
    const ax = B.x + rand(-150, 150), az = rand(222, 234); g.position.set(ax, 22, az + 10); G.scene.add(g);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, 1, az), new THREE.Vector3(ax, 22, az + 10)]), new THREE.LineBasicMaterial({ color: 0xffffff })); G.scene.add(line);
    kites.push({ g, ax, az, line, seed: rand(0, 9) });
  }
  // pollen / dust motes floating around the camera
  const n = 140, pos = new Float32Array(n * 3); moteBase = [];
  for (let i = 0; i < n; i++) moteBase.push([rand(-30, 30), rand(.5, 6), rand(-30, 30), rand(0, 9)]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(1, 'rgba(255,255,240,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  motes = new THREE.Points(geo, new THREE.PointsMaterial({ size: .2, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: .55 })); motes.frustumCulled = false; G.scene.add(motes);
}

export function updateAmbience(dt, night) {
  const t = G.t, p = G.player, cam = G.camera.position;
  // butterflies flutter around flowers
  for (const f of flies) { const s = f.seed; const x = f.hx + Math.sin(t * .4 + s) * 6 + Math.sin(t * 1.3 + s * 2) * 1.5, z = f.hz + Math.cos(t * .35 + s) * 6, y = 1.2 + Math.sin(t * 2 + s) * .5; f.g.position.set(x, y, z); f.g.rotation.y = t * .4 + s; const flap = Math.sin(t * 22 + s) * 1.1; f.l.rotation.y = flap; f.r.rotation.y = -flap; f.g.visible = !night && Math.hypot(x - p.x, z - p.z) < 70; }
  for (const g of gulls) { const a = t * g.sp + g.seed; g.g.position.set(g.cx + Math.cos(a) * g.rad, g.h + Math.sin(t * .7 + g.seed) * 2, g.cz + Math.sin(a) * g.rad); g.g.rotation.y = -a + (g.sp > 0 ? Math.PI : 0); const fl = Math.sin(t * 6 + g.seed) * .4; g.l.rotation.z = fl; g.r.rotation.z = -fl; }
  for (const b of boats) { b.g.position.x += b.vx * dt; if (Math.abs(b.g.position.x) > 260) b.vx *= -1; b.g.position.y = Math.sin(t * 1.1 + b.seed) * .25; b.g.rotation.z = Math.sin(t * .9 + b.seed) * .06; b.g.rotation.x = Math.sin(t * .7 + b.seed) * .04; }
  for (const k of kites) { const x = k.ax + Math.sin(t * .5 + k.seed) * 3, y = 22 + Math.sin(t * .8 + k.seed) * 2, z = k.az + 10 + Math.cos(t * .4 + k.seed) * 2; k.g.position.set(x, y, z); k.g.rotation.z = Math.sin(t * 1.3 + k.seed) * .3; const a = k.line.geometry.attributes.position; a.setXYZ(1, x, y - 1, z); a.needsUpdate = true; }
  if (motes) { const a = motes.geometry.attributes.position; for (let i = 0; i < moteBase.length; i++) { const m = moteBase[i]; const x = ((m[0] + t * .6 + Math.sin(t * .3 + m[3]) * 2 - cam.x) % 60 + 90) % 60 - 30, z = ((m[2] + Math.cos(t * .25 + m[3]) * 2 - cam.z) % 60 + 90) % 60 - 30; a.setXYZ(i, cam.x + x, m[1] + Math.sin(t * .5 + m[3]) * .6, cam.z + z); } a.needsUpdate = true; motes.material.color.setHex(night ? 0xcfe8ff : 0xfff6d0); }
  // ---- sound ----
  if (!AC || !out) return;
  const quiet = !G.started || G.tennisOn;
  out.gain.setTargetAtTime(quiet ? 0 : G.paused || G.room ? .2 : 1, AC.currentTime, .3);
  const beach = clamp(1 - Math.abs(p.z - 245) / 80, 0, 1), park = clamp(1 - Math.hypot(p.x - G.spots.park.x, p.z - G.spots.park.z) / 70, 0, 1), town = clamp(1 - beach - park * .5, 0, 1);
  wavesG.gain.setTargetAtTime(beach * .5, AC.currentTime, .5); cityG.gain.setTargetAtTime(town * .12, AC.currentTime, .5);
  const now = AC.currentTime;
  if (!night) {
    birdT -= dt; if (birdT <= 0) { birdT = rand(.6, 2.2) / (.3 + park + .3 * town); const v = .015 + park * .04, f = rand(2600, 4200); for (let k = 0, n = 2 + (Math.random() * 3 | 0); k < n; k++) chirp(now + k * .13, f * rand(.9, 1.1), v); }
    gullT -= dt; if (gullT <= 0) { gullT = rand(4, 9); if (beach > .2) gull(now, beach * .05); }
  } else { cricketT -= dt; if (cricketT <= 0) { cricketT = rand(.35, .8); cricket(now, .02); } }
  hornT -= dt; if (hornT <= 0) { hornT = rand(14, 30); if (town > .4) horn(now, .02); }
}
