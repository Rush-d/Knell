// GPU particles: every particle is simulated in the vertex shader from the moment it was born,
// so the CPU only writes a few numbers when something spawns (nothing per frame, no matter how many).
// Two layers:
//  • glow  (additive, HDR-bright so the post glow picks it up): sparks stretched along their motion,
//          soft glows, embers, magic dust
//  • matter (alpha): round shaded blobs (paint, mud, water drops, confetti bits) and soft smoke/dust puffs
// Types: 0 glow dot · 1 spark streak · 2 blob · 3 smoke puff · 4 ring flare (flat, camera-facing)
import { G, THREE } from './core.js';

const CAP = 4096;
const VS = `
attribute vec3 aP; attribute vec3 aV; attribute vec4 aT; // born, life, size, type
attribute vec4 aC; attribute vec2 aG;                    // colour+intensity · gravity, drag
uniform float uTime; uniform float uPr;
varying vec4 vC; varying vec2 vUv; varying float vK; varying float vType; varying vec3 vVN; varying float vSeed;
void main(){
  vSeed = fract(aP.x * 3.17 + aP.z * 1.37 + aT.x * 7.1);
  float age = uTime - aT.x, life = aT.y, k = age / life;
  vType = aT.w; vC = aC; vUv = position.xy;
  if (age < 0. || k >= 1. || life <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vK = k;
  // closed-form motion with drag and gravity
  float d = aG.y, e = d > 0. ? (1. - exp(-d * age)) / d : age;
  vec3 p = aP + aV * e; p.y -= aG.x * (d > 0. ? (age - e) / d : .5 * age * age);
  vec3 vel = aV * exp(-d * age) - vec3(0., aG.x * (d > 0. ? e : age), 0.);
  if (aG.x > 0. && p.y < .03) p.y = .03 + abs(p.y - .03) * .15; // land on the ground instead of sinking
  float size = aT.z;
  if (vType > 2.5 && vType < 3.5) size *= .6 + 1.6 * sqrt(k);          // smoke grows
  else if (vType < .5) size *= 1. - k * k;                             // glow shrinks out
  else if (vType > 3.5) size *= .3 + 2.2 * k;                          // ring flare expands
  else size *= min(1., (1. - k) * 3.);                                 // blobs pop out at the end
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vec2 q = position.xy;
  if (vType > .5 && vType < 1.5) { // spark: stretch along the screen-space velocity
    vec4 mv2 = modelViewMatrix * vec4(p + vel * .07, 1.);
    vec2 dir = mv2.xy - mv.xy; float L = length(dir) + 1e-4; dir /= L;
    vec2 side = vec2(dir.y, -dir.x);
    mv.xy += dir * q.y * (size + L * 2.2) + side * q.x * size * .35;
  } else mv.xy += q * size;
  vVN = vec3(q, 0.);
  gl_Position = projectionMatrix * mv;
}`;
const FS_GLOW = `
varying vec4 vC; varying vec2 vUv; varying float vK; varying float vType;
void main(){
  float r = length(vUv), a;
  if (vType > 3.5) { a = (1. - smoothstep(.82, 1., r)) * smoothstep(.55, .85, r) * (1. - vK); }
  else if (vType > .5) { a = 1. - smoothstep(0., 1., length(vUv * vec2(1.6, 1.))); a *= a; }
  else { a = exp(-r * r * 4.) ; }
  a *= (1. - vK * .6);
  if (a < .01) discard;
  gl_FragColor = vec4(vC.rgb * vC.a * a, 1.);
}`;
const FS_MATTER = `
uniform vec3 uSun;
varying vec4 vC; varying vec2 vUv; varying float vK; varying float vType; varying float vSeed;
float h1(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
void main(){
  float r = length(vUv);
  if (vType > 2.5) { // smoke: soft, lit from above, fades
    vec2 w = vUv * 2.2 + vSeed * 17. + vK * 1.5; float nz = n2(w) * .6 + n2(w * 2.3) * .4; // billowy edge
    float a = (1. - smoothstep(.25, 1., r + (nz - .5) * .7)) * (1. - vK) * (1. - vK) * vC.a;
    if (a < .01) discard;
    vec3 c = vC.rgb * (.78 + .3 * (vUv.y + 1.) * .5 + (nz - .5) * .25);
    gl_FragColor = vec4(c, a * .6); return;
  }
  if (r > 1.) discard; // blob: a little shaded ball with a highlight and a dark rim
  vec3 n = vec3(vUv, sqrt(1. - r * r));
  float l = .55 + .55 * max(dot(n, normalize(vec3(-.35, .55, .75))), 0.);
  vec3 c = vC.rgb * l + pow(max(dot(n, normalize(vec3(-.4, .5, .8))), 0.), 24.) * .55;
  c *= 1. - smoothstep(.75, 1., r) * .35;
  gl_FragColor = vec4(c, 1.);
}`;
function layer(fs, blending, transparent, depthWrite) {
  const quad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(quad, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const L = { g, aP: A('aP', 3), aV: A('aV', 3), aT: A('aT', 4), aC: A('aC', 4), aG: A('aG', 2), next: 0, lo: CAP, hi: -1 };
  g.instanceCount = CAP;
  L.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: { uTime: U.time, uPr: { value: 1 }, uSun: { value: new THREE.Vector3(.4, .8, .3) } }, transparent, depthWrite, blending, side: THREE.DoubleSide });
  L.mesh = new THREE.Mesh(g, L.mat); L.mesh.frustumCulled = false; L.mesh.renderOrder = blending === THREE.AdditiveBlending ? 6 : 3;
  return L;
}
const U = { time: { value: 0 } };
let glowL = null, matL = null;
export function initVfx() {
  glowL = layer(FS_GLOW, THREE.AdditiveBlending, true, false);
  matL = layer(FS_MATTER, THREE.NormalBlending, true, true);
  G.scene.add(matL.mesh, glowL.mesh);
}
const _c = new THREE.Color();
function put(L, x, y, z, vx, vy, vz, life, size, type, col, inten, grav, drag) {
  const i = L.next; L.next = (L.next + 1) % CAP;
  L.aP.array.set([x, y, z], i * 3); L.aV.array.set([vx, vy, vz], i * 3); L.aT.array.set([U.time.value, life, size, type], i * 4);
  _c.set(col); L.aC.array.set([_c.r, _c.g, _c.b, inten], i * 4); L.aG.array.set([grav, drag], i * 2);
  if (i < L.lo) L.lo = i; if (i > L.hi) L.hi = i;
}
// ---- the public toolkit ----
export const vfx = {
  glow(x, y, z, vx, vy, vz, col, size = .3, life = .6, grav = 0, drag = 1, inten = 2.2) { glowL && put(glowL, x, y, z, vx, vy, vz, life, size, 0, col, inten, grav, drag); },
  spark(x, y, z, vx, vy, vz, col, size = .11, life = .4, grav = 9, drag = 1.5, inten = 4) { glowL && put(glowL, x, y, z, vx, vy, vz, life, size, 1, col, inten, grav, drag); },
  blob(x, y, z, vx, vy, vz, col, size = .15, life = .8, grav = 12, drag = 0) { matL && put(matL, x, y, z, vx, vy, vz, life, size, 2, col, 1, grav, drag); },
  smoke(x, y, z, vx, vy, vz, col = 0xe8e2da, size = .6, life = 1.4, rise = -.6, drag = 1.6, a = .8) { matL && put(matL, x, y, z, vx, vy, vz, life, size, 3, col, a, rise, drag); },
  ring(x, y, z, col, size = 1.6, life = .35, inten = 2) { glowL && put(glowL, x, y, z, 0, 0, 0, life, size, 4, col, inten, 0, 0); },
  // a full impact: flare, ring, sparks, a few blobs and a puff of dust
  impact(x, y, z, col, power = 1, dust = true) {
    const P = Math.min(3, power);
    vfx.glow(x, y, z, 0, 0, 0, 0xffffff, 1.1 * P, .14, 0, 0, 4);
    vfx.glow(x, y, z, 0, 0, 0, col, 2 * P, .32, 0, 0, 2.4);
    vfx.ring(x, y, z, col, 1.2 * P, .3, 2.2);
    for (let i = 0, n = Math.round(8 + 10 * P); i < n; i++) { const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = (6 + Math.random() * 10) * (.6 + .4 * P), r = Math.sqrt(1 - u * u); vfx.spark(x, y, z, Math.cos(a) * r * s, Math.abs(u) * s * .9 + 2, Math.sin(a) * r * s, Math.random() < .5 ? col : 0xfff4c8, .1 + .04 * P, .3 + Math.random() * .35); }
    if (dust) for (let i = 0; i < 3 + 2 * P; i++) vfx.smoke(x + (Math.random() - .5), y, z + (Math.random() - .5), (Math.random() - .5) * 3, Math.random() * 1.5, (Math.random() - .5) * 3, 0xf2ece4, .5 + .3 * P, 1 + Math.random() * .6);
  },
};
export function vfxTick(dt) {
  if (!glowL) return;
  U.time.value += dt;
  for (const L of [glowL, matL]) {
    if (L.hi < 0) continue;
    for (const a of [L.aP, L.aV, L.aT, L.aC, L.aG]) { const k = a.itemSize; a.clearUpdateRanges(); a.addUpdateRange(L.lo * k, (L.hi - L.lo + 1) * k); a.needsUpdate = true; }
    L.lo = CAP; L.hi = -1;
  }
}
G.vfx = vfx;
