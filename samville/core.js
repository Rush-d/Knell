// Shared state, helpers, materials, audio, particles, shadows, speech bubbles.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import CFG from './config.js';
export { THREE, CFG };

export const G = {
  t: 0, dt: 0, paused: false, day: 0.32,
  scene: null, camera: null, renderer: null,
  colliders: [], circles: [], ramps: [], spots: {}, doors: [], spawnProps: [], peels: [], objective: null,
  critters: [], vehicles: [], props: [], coins: [],
  player: null, bounds: { x0: -245, x1: 352, z0: -290, z1: 300 }, trouble: 0, troubleWhy: '', shake: 0,
  save: { coins: 0, hats: [], hat: null, horn: 'honk', paint: null, photos: 0 },
};

export const rand = (a, b) => a + Math.random() * (b - a);
// the same seed on every phone builds the same town, people and cars, so players can share it
export function seedRandom(seed) { const real = Math.random; let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => { Math.random = real; }; }
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dist2 = (a, b) => { const dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; };

// ---------- palette (soft plastic toys) ----------
export const PAL = {
  sky: 0x7cc8ff, grass: 0x74d66a, grass2: 0x5fc95a, road: 0x6a6688, line: 0xffffff, walk: 0xf3e7d3,
  water: 0x3fb8ff, pink: 0xff7eb6, mint: 0x2ed1a8, butter: 0xffc93c, lilac: 0x9b8cff, peach: 0xff9f5a,
  baby: 0x4dabf7, coral: 0xff6b5b, cream: 0xfff4e0, choc: 0x9a5b3c, dark: 0x3b3150, gold: 0xffc928,
  sand: 0xffe1a1, ink: 0x2b2140,
  skin: [0xffd5b8, 0xf5bf94, 0xd99a6c, 0xa86f4c, 0x744832],
  hair: [0x4a2f22, 0x2a2238, 0xf2c14e, 0xe0663a, 0x7a4a2a, 0xd8d2e4],
  shirts: [0xff6b8b, 0x4dabf7, 0xffc93c, 0x8e7dff, 0x2ed1a8, 0xff8f45, 0xffffff, 0x5b7cff]
};
export const BUILD_COLORS = [0xff7eb6, 0x2ed1a8, 0xffc93c, 0x9b8cff, 0xff9f5a, 0x4dabf7, 0xff6b5b, 0x7bdc5c];
export const hex = s => new THREE.Color(s).getHex();

// ---------- materials & geometry caches ----------
// BotW-style cel shading: one soft step from lit to shade. Shade is filled by the cool sky light,
// so cast shadows and form shadows match.
export const GRAD = (() => { const N = 64, d = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { const x = i / (N - 1), v = Math.round(255 * (x < .45 ? 0 : x > .55 ? 1 : (x - .45) / .1)); d.set([v, v, v, 255], i * 4); } const t = new THREE.DataTexture(d, N, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
// golden hour: grazing light only half-lights the ground; faces turned to the sun get the full glow
export function goldenRamp() { const N = 64, d = GRAD.image.data; for (let i = 0; i < N; i++) { const x = i / (N - 1); let v = x < .47 ? 0 : x < .53 ? (x - .47) / .06 * .5 : .5 + .5 * Math.min(1, (x - .53) / .3); v = Math.round(v * 255); d.set([v, v, v, 255], i * 4); } GRAD.needsUpdate = true; }
// sun direction in view space, updated every frame (for the bright rim on the sun side)
G.sunV = { value: new THREE.Vector3(.5, .8, .3) };
// one small tileable noise texture shared by every shader: a texture read is far cheaper on phones than hashing in maths
export const NOISE_DECL = '#ifndef HAS_UNOISE\n#define HAS_UNOISE\nuniform sampler2D uNoise;\n#endif\n';
export function noiseTex() {
  if (G._noise) return G._noise; const N = 128, d = new Uint8Array(N * N * 4); let a = 12345;
  for (let i = 0; i < N * N; i++) { a = (a * 1103515245 + 12345) >>> 0; const v = (a >>> 16) & 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return (G._noise = { value: t });
}
export function celPatch(sh, strength = .32) {
  sh.uniforms.uSunV = G.sunV; sh.uniforms.uNoise = noiseTex();
  // thin warm rim only on the edge that faces the sun; brighter when the sun is behind the object
  sh.uniforms.uTime = G.timeU || (G.timeU = { value: 0 });
  sh.vertexShader = 'varying vec3 vCW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec4 cw = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    cw = instanceMatrix * cw;
  #endif
    vCW = (modelMatrix * cw).xyz; }`);
  // soft cloud shadows sliding across town with the wind: they only take away sunlight
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ vec2 cp = vCW.xz * .0065 + uTime * vec2(.010, .004) + G_SUNOFF * vCW.y * .0065;
    float n = texture2D(uNoise, cp * (1. / 128.)).r * .7 + texture2D(uNoise, (cp * 2.7 + 3.1) * (1. / 128.)).r * .3;
    outgoingLight -= reflectedLight.directDiffuse * smoothstep(.56, .72, n) * .42; }
  #include <opaque_fragment>`);
  sh.fragmentShader = NOISE_DECL + 'uniform vec3 uSunV; uniform float uTime; varying vec3 vCW;\n#define G_SUNOFF vec2(-.6, -.9)\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
  { vec3 nn = normalize(normal); float rr = 1.0 - max(dot(nn, normalize(vViewPosition)), 0.0);
    float side = smoothstep(-.05, .5, dot(normalize(nn.xy + vec2(1e-4)), normalize(uSunV.xy + vec2(1e-4))));
    float back = .35 + .9 * smoothstep(-.2, .8, -uSunV.z);
    gl_FragColor.rgb += vec3(1.0, .86, .62) * smoothstep(.7, .9, rr) * side * back * ${(strength * .9).toFixed(2)}; }`);
}
const MC = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (MC.has(key)) return MC.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...(o.extra || {}) });
  if (!o.transparent && !o.emissive) { m.onBeforeCompile = sh => celPatch(sh); m.customProgramCacheKey = () => 'cel'; }
  if (o.emissive) m.emissive = new THREE.Color(o.emissive);
  if (o.transparent) { m.transparent = true; m.opacity = o.opacity ?? .5; m.depthWrite = false; }
  MC.set(key, m); return m;
}
// ink outlines (inverted hull)
const IM = new Map();
export function inkMat(thick = .05, color = PAL.ink) {
  const k = thick + ':' + color; if (IM.has(k)) return IM.get(k);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }); m.visible = G.outlines ?? false;
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${thick.toFixed(3)};`); };
  m.customProgramCacheKey = () => 'ink' + k;
  IM.set(k, m); return m;
}
// soft rim light so round characters don't look flat
export function rim(m, strength = .38) {
  if (m.userData.rim) return m; m.userData.rim = true;
  m.onBeforeCompile = sh => celPatch(sh, strength); m.customProgramCacheKey = () => 'cel' + strength; return m;
}
export function ink(m, thick = .05, color) { if (!(G.outlines ?? false)) return m; const o = new THREE.Mesh(m.geometry, inkMat(thick, color)); o.raycast = () => { }; m.add(o); return m; }
export const umat = (color, o = {}) => { const a = mat(color, o), m = a.clone(); if (a.onBeforeCompile) { m.onBeforeCompile = a.onBeforeCompile; m.customProgramCacheKey = a.customProgramCacheKey; } return m; };
const GC = new Map();
const gget = (k, f) => { if (!GC.has(k)) GC.set(k, f()); return GC.get(k); };
export const rbox = (w, h, d, r = .3) => gget(`rb${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - .01, h / 2 - .01, d / 2 - .01)));
export const sph = (r, s = 16) => gget(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(8, s * .75 | 0)));
export const cyl = (rt, rb, h, s = 16) => gget(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
export const cap = (r, l) => gget(`cp${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 12));
export const cone = (r, h, s = 16) => gget(`cn${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
export const tor = (r, t) => gget(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 10, 24));
export function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); if (parent) parent.add(m); return m;
}

// canvas texture helper
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function roundRect(x, X, Y, W, H, R) { x.beginPath(); x.roundRect(X, Y, W, H, R); }
export function signTex(text, bg = '#ffffff', fg = '#5b5470', w = 512, h = 128) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg; roundRect(x, 8, 8, w - 16, h - 16, 40); x.fill();
    x.lineWidth = 8; x.strokeStyle = '#2b2140'; x.stroke();
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = 70; x.font = `800 ${fs}px "Baloo 2", system-ui, sans-serif`;
    while (x.measureText(text).width > w - 50 && fs > 20) { fs -= 4; x.font = `800 ${fs}px "Baloo 2", system-ui, sans-serif`; }
    x.lineWidth = 10; x.strokeStyle = '#2b2140'; x.lineJoin = 'round'; if (fg === '#ffffff') x.strokeText(text, w / 2, h / 2 + 4);
    x.fillText(text, w / 2, h / 2 + 4);
  });
}

// ---------- world queries ----------
export function heightAt(x, z) {
  const sea = G.seaHeight?.(x, z); if (sea != null) return sea;
  let h = G.terrainH ? G.terrainH(x, z) : 0;
  for (const r of G.ramps) {
    const dx = x - r.x, dz = z - r.z;
    const a = dx * r.dx + dz * r.dz, s = -dx * r.dz + dz * r.dx;
    if (Math.abs(s) < r.w / 2 && a > -r.l / 2 && a < r.l / 2) h = Math.max(h, r.h * (a + r.l / 2) / r.l);
  }
  return h;
}
// push a circle (o.x,o.z, radius r) out of buildings/obstacles. returns collision normal (or null) and penetration
const N = { x: 0, z: 0, d: 0 };
export function collideWorld(o, r, y = 0) {
  let hit = null;
  for (const c of G.colliders) {
    if (y > c.h) continue;
    if (o.x < c.x0 - r || o.x > c.x1 + r || o.z < c.z0 - r || o.z > c.z1 + r) continue;
    const px = clamp(o.x, c.x0, c.x1), pz = clamp(o.z, c.z0, c.z1);
    let dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz);
    if (d === 0) { // inside: push along shortest axis
      const l = o.x - c.x0, rr = c.x1 - o.x, t = o.z - c.z0, b = c.z1 - o.z, m = Math.min(l, rr, t, b);
      if (m === l) { dx = -1; dz = 0; d = -l; } else if (m === rr) { dx = 1; dz = 0; d = -rr; } else if (m === t) { dx = 0; dz = -1; d = -t; } else { dx = 0; dz = 1; d = -b; }
      o.x += dx * (r - d); o.z += dz * (r - d); N.x = dx; N.z = dz; N.d = r - d; hit = N; continue;
    }
    if (d < r) { dx /= d; dz /= d; o.x += dx * (r - d); o.z += dz * (r - d); N.x = dx; N.z = dz; N.d = r - d; hit = N; }
  }
  for (const c of G.circles) {
    if (y > c.h) continue;
    const dx = o.x - c.x, dz = o.z - c.z, rr = r + c.r;
    if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const d = Math.hypot(dx, dz);
    if (d < rr && d > 0) { const nx = dx / d, nz = dz / d; o.x = c.x + nx * rr; o.z = c.z + nz * rr; N.x = nx; N.z = nz; N.d = rr - d; hit = N; }
  }
  const B = G.room && o.x > 2000 ? G.room.b : G.bounds;
  if (o.x < B.x0) { o.x = B.x0; N.x = 1; N.z = 0; N.d = 1; hit = N; } if (o.x > B.x1) { o.x = B.x1; N.x = -1; N.z = 0; N.d = 1; hit = N; }
  if (o.z < B.z0) { o.z = B.z0; N.x = 0; N.z = 1; N.d = 1; hit = N; } if (o.z > B.z1) { o.z = B.z1; N.x = 0; N.z = -1; N.d = 1; hit = N; }
  return hit;
}
export function inWater(x, z) { const p = G.spots.pond; return (p && Math.hypot(x - p.x, z - p.z) < p.r) || (G.seaZ && z > G.seaZ); }
export function insideBuilding(x, z, y = 0, pad = 0) {
  for (const c of G.colliders) if (y < c.h && x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) return c;
  return null;
}

// ---------- audio (tiny synth) ----------
let AC = null, master = null, engO = null, engG = null, engF = null;
export function initAudio() {
  try {
    if (AC) { AC.resume(); return; }
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = .55; master.connect(AC.destination);
    engO = AC.createOscillator(); engO.type = 'sawtooth'; engF = AC.createBiquadFilter(); engF.type = 'lowpass'; engF.frequency.value = 400;
    engG = AC.createGain(); engG.gain.value = 0; engO.connect(engF); engF.connect(engG); engG.connect(master); engO.start();
  } catch (e) { AC = null; }
}
export const audioCtx = () => AC;
export function tone(f, dur = .15, type = 'sine', vol = .2, f2 = null, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05);
}
let NB = null;
export function noise(dur = .2, vol = .2, freq = 1000, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay;
  if (!NB) { NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = AC.createBufferSource(); s.buffer = NB; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8;
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + .05);
}
export function engine(speed, on) {
  if (!AC || !engO) return; const t = AC.currentTime;
  engO.frequency.setTargetAtTime(55 + speed * 4.5, t, .08); engF.frequency.setTargetAtTime(300 + speed * 25, t, .1);
  engG.gain.setTargetAtTime(on ? .05 + Math.min(speed, 35) * .0015 : 0, t, .15);
}
export const SFX = {
  coin() { tone(988, .07, 'square', .08); tone(1319, .16, 'square', .08, null, .07); },
  boing() { tone(200, .35, 'sine', .28, 700); },
  bonk() { tone(150, .18, 'triangle', .3, 60); noise(.1, .15, 500); },
  splash() { noise(.25, .1, 2200); },
  squirt() { noise(.06, .04, 3000); },
  splat() { noise(.12, .14, 700); tone(180, .1, 'sine', .12, 90); },
  pop() { tone(500, .09, 'sine', .25, 1500); },
  blow() { tone(300, .2, 'sine', .08, 500); },
  whistle() { tone(2300, .12, 'sine', .14); tone(2700, .3, 'sine', .14, null, .14); },
  woof() { tone(330, .1, 'sawtooth', .12, 200); tone(300, .12, 'sawtooth', .12, 180, .15); },
  quack() { tone(520, .13, 'sawtooth', .1, 340); },
  meow() { tone(650, .35, 'triangle', .12, 480); },
  hey() { tone(260, .12, 'triangle', .14, 340); tone(340, .16, 'triangle', .12, 250, .1); },
  yay() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .18, 'triangle', .13, null, i * .09)); },
  ding() { tone(1568, .3, 'sine', .14); },
  buzz() { tone(180, .08, 'square', .06); tone(180, .08, 'square', .06, null, .12); },
  shutter() { noise(.05, .2, 4000); noise(.06, .15, 2500, .07); },
  jump() { tone(300, .15, 'sine', .14, 600); },
  slip() { tone(900, .3, 'sine', .14, 200); },
  horn(kind) {
    if (kind === 'tune') [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, .14, 'square', .07, null, i * .12));
    else if (kind === 'quack') { tone(520, .15, 'sawtooth', .14, 320); tone(520, .15, 'sawtooth', .14, 320, .2); }
    else if (kind === 'clown') { tone(300, .25, 'sine', .2, 600); tone(600, .25, 'sine', .2, 300, .25); }
    else { tone(392, .3, 'square', .1); tone(494, .3, 'square', .07); }
  },
  siren(p) { tone(p ? 880 : 660, .45, 'triangle', .03); },
};

// ---------- particles (one instanced mesh) ----------
const PMAX = 420; let PI = null; const P = []; const _m = new THREE.Matrix4(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function initParticles() {
  PI = new THREE.InstancedMesh(sph(1, 6), new THREE.MeshToonMaterial({ gradientMap: GRAD }), PMAX);
  PI.instanceMatrix.setUsage(THREE.DynamicDrawUsage); PI.frustumCulled = false;
  for (let i = 0; i < PMAX; i++) { PI.setColorAt(i, _c.set(0xffffff)); P.push({ life: 0 }); }
  PI.userData.dyn = 1; PI.frustumCulled = false; G.scene.add(PI);
}
let pNext = 0;
// all particles now go to the GPU system in vfx.js: falling bits become shaded blobs, floating bits glow
export function particle(x, y, z, vx, vy, vz, color, size = .2, life = .8, grav = 12, drag = 0) {
  const V = G.vfx; if (!V) return;
  if (grav <= 0) V.glow(x, y, z, vx, vy, vz, color, size * 1.6, life, grav, drag || .8, 1.8);
  else V.blob(x, y, z, vx, vy, vz, color, size, life, grav, drag);
}
export function burst(x, y, z, n, colors, speed = 5, size = .22, life = .9, grav = 14) {
  const V = G.vfx;
  if (V) { // every burst also gets a bright flare and a spray of sparks
    const c0 = Array.isArray(colors) ? colors[0] : colors;
    V.glow(x, y, z, 0, 0, 0, c0, size * 5 + .4, .2, 0, 0, 1.8);
    for (let i = 0, m = Math.ceil(n * .6); i < m; i++) { const a = Math.random() * 6.283, s = speed * (1 + Math.random() * 1.4); V.spark(x, y, z, Math.cos(a) * s, speed * (.5 + Math.random() * 1.2), Math.sin(a) * s, Array.isArray(colors) ? pick(colors) : colors, .08 + size * .3, .25 + Math.random() * .35, grav * .6); }
  }
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (.4 + Math.random() * .8);
    particle(x, y, z, Math.cos(a) * s, speed * (.4 + Math.random()), Math.sin(a) * s, Array.isArray(colors) ? pick(colors) : colors, size * (.6 + Math.random() * .8), life * (.6 + Math.random() * .6), grav);
  }
}
export function updateParticles(dt) {
  if (G.vfx) { if (PI.parent) PI.parent.remove(PI); return; }
  for (let i = 0; i < PMAX; i++) {
    const p = P[i];
    if (p.life <= 0) { _m.makeScale(0, 0, 0); PI.setMatrixAt(i, _m); continue; }
    p.life -= dt; p.vy -= p.grav * dt;
    if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy *= k; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < .05 && p.grav > 0) { p.y = .05; p.vy *= -.3; p.vx *= .6; p.vz *= .6; }
    const s = p.size * Math.min(1, p.life / p.max * 2.5);
    _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(s, s, s)); PI.setMatrixAt(i, _m);
  }
  PI.instanceMatrix.needsUpdate = true;
}

// ---------- blob shadows ----------
const SMAX = 260; let SI = null; let sCount = 0;
export function initShadows() {
  // contact shadows: a soft dark pool right under feet, wheels and props (on every quality level)
  const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
  SI = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: contactTex(), color: 0x1a2140, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SMAX);
  SI.instanceMatrix.setUsage(THREE.DynamicDrawUsage); SI.frustumCulled = false; SI.userData.dyn = 1; SI.renderOrder = 1; G.scene.add(SI);
}
export function shadowsBegin() { sCount = 0; }
export function contactTex() {
  if (G._ctex) return G._ctex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (G._ctex = t);
}
const _up = new THREE.Vector3(0, 1, 0);
export function shadow(x, z, r, y = null, sz = 1, yaw = 0) {
  if (sCount >= SMAX) return; const gy = (y ?? heightAt(x, z)) + .05;
  const k = G.realShadows ? .78 : 1; // with real sun shadows this is just the tight dark contact
  _m.compose(_p.set(x, gy, z), _q.setFromAxisAngle(_up, yaw), _s.set(r * k, 1, r * sz * k)); SI.setMatrixAt(sCount++, _m);
}
export function shadowsEnd() { SI.count = sCount; SI.instanceMatrix.needsUpdate = true; }

// ---------- speech bubbles (HTML, crisp text) ----------
const bubbles = []; let layer = null; const _v = new THREE.Vector3();
export function say(ent, text, dur = 2.4, cls = '') {
  if (!ent) return;
  if (G.emote) { G.emote(ent, G.emojiFor(text), Math.min(2.2, dur)); G.speak?.(ent, text, cls === 'chat' ? 0 : (ent.kind === 'player' || ent.mode === 'cop') ? 2 : 1); return; }
  if (!layer) layer = document.getElementById('bubbles');
  if (!layer) return;
  const camD = G.camera ? G.camera.position.distanceTo(_v.set(ent.x, ent.y || 0, ent.z)) : 0;
  if (camD > 60) return;
  let b = bubbles.find(b => b.ent === ent);
  if (!b) {
    if (bubbles.length >= 9) { const o = bubbles.shift(); o.el.remove(); }
    const el = document.createElement('div'); el.className = 'bub ' + cls; layer.appendChild(el);
    b = { el, ent }; bubbles.push(b);
  }
  b.el.className = 'bub ' + cls; b.el.textContent = text; b.t = dur;
  G.speak?.(ent, text, cls === 'chat' ? 0 : (ent.kind === 'player' || ent.mode === 'cop') ? 2 : 1);
}
export function updateBubbles(dt) {
  const w = innerWidth, h = innerHeight;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]; b.t -= dt;
    if (b.t <= 0 || b.ent.dead) { b.el.remove(); bubbles.splice(i, 1); continue; }
    const e = b.ent; const g = e.g || e.mesh;
    let hx = e.x, hy = (e.y || 0) + (e.top || 2.2), hz = e.z;
    if (g && e.kind) { hy = g.position.y + (e.top || 2.2); }
    _v.set(hx, hy, hz).project(G.camera);
    if (_v.z > 1) { b.el.style.display = 'none'; continue; }
    b.el.style.display = '';
    b.el.style.transform = `translate(${(_v.x * .5 + .5) * w}px,${(-_v.y * .5 + .5) * h}px) translate(-50%,-100%)`;
    b.el.style.opacity = Math.min(1, b.t * 3);
  }
}

// ---------- HUD helpers ----------
let toastT = 0;
export function toast(html, t = 2.6) {
  const el = document.getElementById('toast'); if (!el) return;
  el.textContent = html; el.classList.add('on'); toastT = t;
}
export function updateToast(dt) { if (toastT > 0) { toastT -= dt; if (toastT <= 0) document.getElementById('toast').classList.remove('on'); } }
export function addCoins(n, x, y, z) {
  G.save.coins = Math.max(0, G.save.coins + n); persist();
  const el = document.getElementById('coinN'); if (el) { el.textContent = G.save.coins; el.parentElement.classList.remove('bump'); void el.offsetWidth; el.parentElement.classList.add('bump'); }
}
export function persist() {
  try { localStorage.setItem('cityville_save_v1', JSON.stringify(G.save)); } catch (e) { }
}
export function loadSave() {
  try { const s = JSON.parse(localStorage.getItem('cityville_save_v1') || 'null'); if (s) Object.assign(G.save, s); } catch (e) { }
}
// merge every plain-coloured mesh inside a group into one vertex-coloured mesh (one draw call)
import { mergeGeometries as _mergeG } from 'three/addons/utils/BufferGeometryUtils.js';
let _vcm = null;
export function bakeGroup(group) {
  group.updateMatrixWorld(true); const geos = [];
  const list = []; group.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.material?.color && !o.material.transparent && !o.material.map) list.push(o); });
  for (const m of list) {
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = m.material.color.clone(); if (m.material.emissive) c.add(m.material.emissive.clone().multiplyScalar(m.material.emissiveIntensity ?? 1));
    const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.applyMatrix4(m.matrixWorld); geos.push(g); m.parent.remove(m);
  }
  if (!geos.length) return null;
  if (!_vcm) _vcm = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD });
  const me = new THREE.Mesh(_mergeG(geos), _vcm); G.scene.add(me); return me;
}
