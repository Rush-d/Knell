// Paint! Splatoon-style ink that sticks to everything.
// • Splats on roads, grass, roofs and walls (one big instanced layer, oldest paint fades out first).
// • Goo blobs stick to people and cars and ride around with them.
// • Your ink colour changes each time you pick a paint toy, so you can paint the town in rainbow.
// • Turf counter: how many square metres of Samville you have painted.
import { G, THREE, GRAD, clamp, rand, pick, heightAt, burst, particle, noise, tone, mat, sph } from './core.js';
import { iconSvg } from './icons.js';

export const INKS = [0xff2fb4, 0x24e0ff, 0x7dff2b, 0xffd21f, 0xa64dff, 0xff6a1f];
export const ink = () => INKS[(G.save?.ink ?? 0) % INKS.length];
export function nextInk() { G.save.ink = ((G.save.ink ?? 0) + 1) % INKS.length; updTurf(); }

// ---------- the splat texture: a blob with droplets and streaks ----------
function splatTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.translate(128, 128);
  const blob = (cx, cy, r, n = 14) => { x.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = r * (.78 + Math.random() * .4); const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.fill(); };
  blob(0, 0, 70, 18);
  for (let i = 0; i < 9; i++) { const a = rand(0, 6.28), d = rand(70, 110); x.lineWidth = rand(8, 18); x.lineCap = 'round'; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(Math.cos(a) * 40, Math.sin(a) * 40); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); x.stroke(); blob(Math.cos(a) * d, Math.sin(a) * d, rand(8, 15), 8); }
  for (let i = 0; i < 14; i++) { const a = rand(0, 6.28), d = rand(80, 120); blob(Math.cos(a) * d, Math.sin(a) * d, rand(3, 8), 7); }
  // a glossy wet highlight baked into the alpha-tested shape (kept as brightness in RGB)
  const g = x.createRadialGradient(-22, -26, 4, -10, -10, 70); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(230,230,230,1)');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(-128, -128, 256, 256);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

const N = 2200;
let dLo = N, dHi = -1, turfDirty = false, turfT = 0;
// upload only the splats that changed this frame, and refresh the counter a few times a second (not on every splat)
export function paintTick(dt) {
  if (dHi >= 0 && decals) { for (const [a, k] of [[decals.instanceMatrix, 16], [decals.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(dLo * k, (dHi - dLo + 1) * k); a.needsUpdate = true; } dLo = N; dHi = -1; }
  if (turfDirty && (turfT -= dt) <= 0) { turfT = .3; turfDirty = false; updTurf(); }
}
let decals = null, next = 0, goo = null;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _c = new THREE.Color();
export function initPaint() {
  const m = new THREE.MeshToonMaterial({ map: splatTex(), alphaTest: .45, gradientMap: GRAD, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= 1.08; outgoingLight += diffuseColor.rgb * .12;\n#include <opaque_fragment>'); };
  decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, N); decals.count = 0; decals.frustumCulled = false; decals.receiveShadow = true;
  decals.setColorAt(0, _c.set(0xffffff)); G.scene.add(decals);
  goo = new THREE.SphereGeometry(.22, 8, 6);
  turfHud();
}
// one splat on a surface with the given normal
export function decal(x, y, z, nx, ny, nz, r, col) {
  if (!decals) return;
  _n.set(nx, ny, nz).normalize(); _q.setFromUnitVectors(_z, _n); _q2.setFromAxisAngle(_z, rand(0, 6.28)); _q.multiply(_q2);
  const sx = r * 2 * rand(.85, 1.2), sy = r * 2 * rand(.85, 1.2);
  _m.compose(_p.set(x + _n.x * .03, y + _n.y * .03, z + _n.z * .03), _q, _s.set(sx, sy, 1));
  const i = next; next = (next + 1) % N; decals.setMatrixAt(i, _m); decals.setColorAt(i, _c.setHex(col).offsetHSL(0, 0, rand(-.04, .04)));
  decals.count = Math.max(decals.count, i + 1); dLo = Math.min(dLo, i); dHi = Math.max(dHi, i);
  if (ny > .7) { G.save.turf = (G.save.turf || 0) + Math.PI * r * r * .8; turfDirty = true; }
}
const topAt = (x, z) => { let h = heightAt(x, z); for (const c of G.colliders) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) h = Math.max(h, c.top ?? c.h); return h; };
const seaAt = (x, z) => G.seaHeight?.(x, z) != null && heightAt(x, z) < -.3;
// paint the ground (or a roof) around a point, with a few satellite drops
export function paintGround(x, z, r, col, drops = 3) {
  if (seaAt(x, z)) return;
  decal(x, topAt(x, z), z, 0, 1, 0, r, col);
  for (let i = 0; i < drops; i++) { const a = rand(0, 6.28), d = r * rand(.9, 1.8), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!seaAt(px, pz)) decal(px, topAt(px, pz), pz, 0, 1, 0, r * rand(.2, .4), col); }
}
// paint wherever a blob hit the world: roof, wall or ground
export function paintWorld(x, y, z, r, col) {
  for (const c of G.colliders) {
    if (x < c.x0 - .2 || x > c.x1 + .2 || z < c.z0 - .2 || z > c.z1 + .2 || y > (c.top ?? c.h) + .3) continue;
    const top = c.top ?? c.h, d = [[x - c.x0, -1, 0], [c.x1 - x, 1, 0], [z - c.z0, 0, -1], [c.z1 - z, 0, 1], [top - y, 0, 0]].sort((a, b) => a[0] - b[0])[0];
    if (!d[1] && !d[2]) { paintGround(x, z, r, col, 2); return; }
    const px = d[1] < 0 ? c.x0 : d[1] > 0 ? c.x1 : x, pz = d[2] < 0 ? c.z0 : d[2] > 0 ? c.z1 : z;
    decal(px, clamp(y, heightAt(px, pz) + r * .6, top - .1), pz, d[1], 0, d[2], r, col);
    // drips running down the wall
    for (let i = 0; i < 2; i++) decal(px, clamp(y - r * rand(.8, 1.6), heightAt(px, pz) + .2, top), pz + (d[1] ? rand(-.3, .3) : 0) + 0, d[1], 0, d[2], r * .3, col);
    return;
  }
  paintGround(x, z, r, col);
}
// goo that sticks to people and cars and rides along with them
export function paintBody(t, col, n = 1, veh = false) {
  const host = t.tilt || t.g; if (!host) return;
  t.goo ??= [];
  const big = t.r || .6;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(goo, mat(col)); const s = rand(.6, 1.3) * (veh ? 2 : 1); m.scale.set(s, s * .45, s);
    if (veh) m.position.set(rand(-.9, .9), rand(.6, 1.6), rand(-big * .8, big * .8)); else m.position.set(rand(-.35, .35), rand(.5, 1.9), rand(-.25, .3));
    m.rotation.set(rand(-1, 1), rand(0, 6), rand(-1, 1)); host.add(m); t.goo.push(m);
    if (t.goo.length > 12) { const o = t.goo.shift(); o.parent?.remove(o); }
  }
}
export function splatFx(x, y, z, col, big = 1) {
  burst(x, y, z, Math.round(8 * big), [col, col, 0xffffff], 4 + big * 3, .14 * big + .06, .45, 14);
  noise(.08, .22 * Math.min(1.5, big), 500 + rand(-120, 120)); tone(rand(150, 210), .09, 'sine', .1 * Math.min(1.5, big), 70);
}

// ---------- turf counter ----------
let turfEl = null;
function turfHud() {
  const st = document.createElement('style'); st.textContent = `#turf{position:fixed;left:max(10px,env(safe-area-inset-left));top:calc(max(10px,env(safe-area-inset-top)) + 205px);z-index:6;display:none;align-items:center;gap:6px;background:#fffaf5;border-radius:18px;padding:4px 12px 4px 5px;font:900 16px "Baloo 2",system-ui;color:#2b2140;box-shadow:0 4px 0 rgba(43,33,64,.18);pointer-events:none}
#turf i{width:28px;height:28px;border-radius:50%;display:grid;place-items:center}#turf svg{width:20px;height:20px}body.painting #turf{display:flex}body.tn #turf,body.indoor #turf{display:none!important}`;
  document.head.appendChild(st); turfEl = document.createElement('div'); turfEl.id = 'turf'; document.body.appendChild(turfEl); updTurf();
}
let lastT = -1;
function updTurf() { if (!turfEl) return; const v = Math.round(G.save?.turf || 0); if (v === lastT && turfEl.firstChild) { turfEl.querySelector('i').style.background = '#' + ink().toString(16).padStart(6, '0'); return; } lastT = v; turfEl.innerHTML = `<i style="background:#${ink().toString(16).padStart(6, '0')}">${iconSvg('roller') || ''}</i>${v.toLocaleString()} m² painted`; }
export { updTurf };
