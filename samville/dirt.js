// The motocross track, made muddy and cinematic.
// • A track surface that follows the ground exactly, drawn with a mud shader: tyre ruts that wander,
//   wet dark puddles that catch the sun, drier crumbly berms at the edges, clods and pebbles, all with
//   bumpy lighting so it looks deep, not painted.
// • Riding on it throws roost (mud clods flying off the back wheel) and rolling dust clouds,
//   and landing a jump splats mud.
import { G, THREE, GRAD, clamp, lerp, rand, pick, particle, burst, noise } from './core.js';
import { celPatch } from './core.js';
import { TRACK, terrainH, trackAt } from './island.js';

const MUD = `
float h21(vec2 p){ p = mod(p, 289.); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return vn(p) * .55 + vn(p * 2.13) * .28 + vn(p * 4.37) * .17; }
// ruts: tyre lines that wander along the track
float ruts(vec2 uv){ float r = 0.; for (int i = 0; i < 5; i++){ float fi = float(i); float lane = -.62 + fi * .31 + sin(uv.y * (.045 + fi * .01) + fi * 1.7) * .14 + (vn(vec2(uv.y * .08, fi * 3.)) - .5) * .12;
  float w = .035 + .02 * vn(vec2(uv.y * .2, fi)); r = max(r, exp(-pow((uv.x - lane) / w, 2.)) * (.55 + .45 * vn(vec2(uv.y * .05, fi * 7.)))); } return r; }
float puddle(vec2 wp){ return smoothstep(.56, .64, fb(wp * .09 + 3.1)); }
float mudH(vec2 uv, vec2 wp){ float r = ruts(uv); float e = smoothstep(.78, 1., abs(uv.x)); return -r * .9 + fb(wp * 1.1) * .3 + e * .5 - puddle(wp) * .3; }
`;
function mudMaterial() {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD });
  m.onBeforeCompile = sh => {
    celPatch(sh, .2);
    sh.uniforms.uSun = { value: G.sunDir || new THREE.Vector3(.4, .8, .3) };
    sh.vertexShader = 'varying vec2 vTU; varying vec3 vWP2;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTU = uv; vWP2 = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'varying vec2 vTU; varying vec3 vWP2; uniform vec3 uSun;\n' + MUD + sh.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
  vec2 wp = vWP2.xz - vec2(-335., -40.); float rt = ruts(vTU), pd = puddle(wp), edge = smoothstep(.72, 1., abs(vTU.x)), n = fb(wp * .9), n2 = fb(wp * 7.);
  vec3 wet = vec3(.13, .08, .05), mid = vec3(.30, .19, .11), dry = vec3(.50, .36, .23);
  vec3 mc = mix(mid, dry, smoothstep(.35, .75, n) * .7 + edge * .6);
  mc = mix(mc, wet, rt * .9); mc = mix(mc, vec3(.09, .07, .06), pd * .9);
  mc *= .92 + n2 * .14; { vec2 c = wp * 5.; vec2 f = fract(c) - .5; float pb = step(.985, h21(floor(c))) * smoothstep(.32, .18, length(f)); mc = mix(mc, vec3(.55, .47, .40), pb * .7 * (1. - pd)); } // pebbles
  float wetK = clamp(rt * .8 + pd, 0., 1.);
  vec4 diffuseColor = vec4(mc, opacity);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { float H = mudH(vTU, vWP2.xz - vec2(-335., -40.)) * .3; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1);
    vec3 gr = sign(det) * (dFdx(H) * R1 + dFdy(H) * R2); normal = normalize(abs(det) * normal - gr * 1.1); }`)
      .replace('#include <opaque_fragment>', `
  { vec3 Nw = inverseTransformDirection(normal, viewMatrix), V = normalize(cameraPosition - vWP2), Rf = reflect(-V, Nw);
    float sp = pow(max(dot(Rf, normalize(uSun)), 0.), 70.) * wetK * 2.2 + pow(max(dot(Rf, normalize(uSun)), 0.), 12.) * pd * .25;
    float fres = pow(1. - max(dot(Nw, V), 0.), 4.) * pd * .35;
    outgoingLight += vec3(1., .9, .75) * sp + vec3(.55, .7, .9) * fres; }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'mud';
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  return m;
}

export function buildTrackSurface() {
  const T = TRACK, N = 900, A = 9, pos = [], uv = [], idx = [];
  let s = 0, px = 0, pz = 0;
  for (let i = 0; i <= N; i++) {
    const th = i / N * Math.PI * 2, cx = T.cx + Math.cos(th) * T.rx, cz = T.cz + Math.sin(th) * T.rz;
    if (i) s += Math.hypot(cx - px, cz - pz); px = cx; pz = cz;
    let nx = Math.cos(th) / T.rx, nz = Math.sin(th) / T.rz; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
    const k = trackAt(cx + nx, cz + nz).d - trackAt(cx, cz).d || 1, half = (T.w + 1.6) / Math.abs(k);
    for (let j = 0; j < A; j++) { const a = j / (A - 1) * 2 - 1, x = cx + nx * a * half, z = cz + nz * a * half; pos.push(x, terrainH(x, z) + .06, z); uv.push(a, s); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < A - 1; j++) { const a = i * A + j, b = a + A; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mudMaterial()); m.receiveShadow = true; m.userData.static = 1; G.scene.add(m);
  return m;
}

// ---------------- roost, dust and mud splats ----------------
const DUST = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const puffs = [];
function puff(x, y, z, vx, vz, col, size) {
  let p = puffs.find(q => !q.on);
  if (!p) { if (puffs.length > 60) return; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: DUST, transparent: true, depthWrite: false, color: col })); G.scene.add(s); p = { s }; puffs.push(p); }
  Object.assign(p, { on: true, x, y, z, vx, vz, t: 0, life: rand(1.2, 2.2), size }); p.s.visible = true; p.s.material.color.setHex(col);
}
const onTrack = (x, z) => x < -270 && Math.abs(trackAt(x, z).d) < TRACK.w + .5;
let wasAir = new WeakMap();
export function dirtTick(dt) {
  for (const p of puffs) if (p.on) { p.t += dt; const k = p.t / p.life; if (k >= 1) { p.on = false; p.s.visible = false; continue; } p.x += p.vx * dt; p.z += p.vz * dt; p.y += dt * .6; p.vx *= .97; p.vz *= .97; p.s.position.set(p.x, p.y, p.z); p.s.scale.setScalar(p.size * (1 + k * 2.5)); p.s.material.opacity = .55 * (1 - k) * Math.min(1, k * 6); }
  const pl = G.player, v = pl.vehicle; if (!v || v.fly) return;
  if (!onTrack(v.x, v.z)) return;
  const sp = Math.abs(v.fwd || Math.hypot(v.vx, v.vz)), gy = terrainH(v.x, v.z), grounded = v.y < gy + .5;
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), bx = v.x - fx * 1.1, bz = v.z - fz * 1.1;
  // landing a jump: a big mud splat
  const air = !grounded; if (wasAir.get(v) && grounded && (v.vy || 0) < -4) { burst(v.x, gy + .3, v.z, 26, [0x4a3220, 0x6b4a2f, 0x8a6440], 9, .22, .8, 18); for (let i = 0; i < 5; i++) puff(v.x + rand(-1.5, 1.5), gy + .6, v.z + rand(-1.5, 1.5), rand(-2, 2), rand(-2, 2), 0xb89a78, 2.2); noise(.2, .3, 300); G.shake = Math.max(G.shake || 0, .25); }
  wasAir.set(v, air);
  if (!grounded || sp < 3) return;
  const k = clamp(sp / 20, 0, 1);
  // roost: clods thrown back and up off the rear tyre
  for (let i = 0, n = Math.floor(dt * 70 * k + Math.random()); i < n; i++) particle(bx + rand(-.3, .3), gy + .3, bz + rand(-.3, .3), -fx * rand(4, 9) * k + rand(-1.5, 1.5), rand(3, 7) * k, -fz * rand(4, 9) * k + rand(-1.5, 1.5), pick([0x3d2a1a, 0x5a3e27, 0x7a5636]), rand(.08, .18), rand(.5, .9), 1, 18);
  // rolling dust
  if (Math.random() < dt * 14 * k) puff(bx, gy + .5, bz, -fx * 2 + rand(-1, 1), -fz * 2 + rand(-1, 1), 0xc9ab86, 1.6 + k);
}
