// Lean BotW-style rendering: one pass, no post-processing. Cel lighting comes from the materials
// (core.js), depth comes from cool sky haze, crisp sun shadows and wind-swept grass.
// Quality levels keep phones smooth; resolution drops automatically if frames slow down.
import { G, THREE, PAL, clamp, lerp, celPatch } from './core.js';
import { renderGolden } from './golden.js';
import { LEAF_GLOW } from './look.js';

export const QUALITY = ['low', 'medium', 'high'];
const Q = {
  // shadow = map size, shR = half-width in metres around the player (texel = 2*shR/shadow)
  low: { shadows: 1024, shR: 22, grass: 0, grassR: 0, pr: 1, shEvery: 1 },
  medium: { shadows: 1536, shR: 36, grass: 9000, grassR: 24, pr: 1.3, shEvery: 1 }, // shadows every frame: half-rate shadows made walking look jumpy
  high: { shadows: 2048, shR: 44, grass: 14000, grassR: 28, pr: 1.6, shEvery: 1 },
};
let level = 'medium', cfg = Q.medium, sun = null, prNow = 1, prMax = 1.5, shFrame = 0;
const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1100);

export function pickQuality() {
  try { const s = localStorage.getItem('cityville_gfx'); if (s && Q[s]) return s; } catch (e) { }
  return mobile ? 'medium' : 'high';
}
export function setupGfx(renderer, scene, camera, sunLight, q) {
  sun = sunLight; level = q; cfg = Q[q];
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; // used where we draw straight to screen (Low); Medium/High tone-map in golden.js
  renderer.shadowMap.enabled = cfg.shadows > 0; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  if (cfg.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(cfg.shadows, cfg.shadows);
    const c = sun.shadow.camera; c.left = c.bottom = -cfg.shR; c.right = c.top = cfg.shR; c.near = 1; c.far = 560; c.updateProjectionMatrix();
    sun.shadow.bias = -.0005; sun.shadow.normalBias = .035; sun.shadow.intensity = q === "low" ? .78 : .9; scene.add(sun.target);
  } else sun.castShadow = false;
  G.realShadows = cfg.shadows > 0;
  prMax = Math.min(devicePixelRatio, cfg.pr); prNow = prMax; renderer.setPixelRatio(prNow);
  fixCulling(scene); markShadows(scene);
  grassSetup(scene, cfg);
}
export const gfxLevel = () => level;
export function setQuality(q) { try { localStorage.setItem('cityville_gfx', q); } catch (e) { } location.reload(); }

// Instanced batches: moving ones are never frustum-culled (their bounds go stale), static ones get
// bounds that cover every instance. Without this, coins/balloons vanished whenever the town centre was off-screen.
export function fixCulling(root) {
  root.traverse(o => {
    if (!o.isInstancedMesh || o.userData.cullFixed) return; o.userData.cullFixed = 1;
    if (o.userData.static) { o.computeBoundingSphere(); o.computeBoundingBox?.(); }
    else o.frustumCulled = false;
  });
}
// which meshes cast / receive shadows (runs again now and then for things spawned later)
export function markShadows(root) {
  if (!G.realShadows) return;
  root.traverse(o => {
    if (!o.isMesh || o.userData.sh) return; o.userData.sh = 1;
    const m = o.material; if (!m) return;
    if (m.side === THREE.BackSide || m.isMeshBasicMaterial || m.transparent || m.visible === false || o.isPoints) { o.castShadow = false; o.receiveShadow = false; return; }
    o.receiveShadow = true;
    const ground = o.geometry?.type === 'PlaneGeometry' || o.userData.ground;
    o.castShadow = !ground && !o.userData.noCast;
  });
}
let shT = 0; const _lm = new THREE.Matrix4(), _li = new THREE.Matrix4(), _o0 = new THREE.Vector3(), _sd = new THREE.Vector3(), _sd2 = new THREE.Vector3(), _upY = new THREE.Vector3(0, 1, 0), _fp = new THREE.Vector3();
const heightAt0 = f => f.y ?? 0;
export function updateShadows(dt, focus) {
  shT -= dt; if (shT <= 0) { shT = 1.5; fixCulling(G.scene); if (G.realShadows) markShadows(G.scene); }
  if (!G.realShadows) return;
  // snap the shadow box to whole texels in the sun's own view, so edges don't crawl as you move
  const ext = 2 * cfg.shR / cfg.shadows, dir = G.sunDir || _sd.set(.5, .8, .3).normalize();
  _lm.lookAt(_o0, _sd2.copy(dir).negate(), _upY); _li.copy(_lm).transpose();
  _fp.set(focus.x, heightAt0(focus), focus.z).applyMatrix4(_li); _fp.x = Math.round(_fp.x / ext) * ext; _fp.y = Math.round(_fp.y / ext) * ext; _fp.applyMatrix4(_lm);
  const D = 200; sun.target.position.copy(_fp); sun.position.copy(_fp).addScaledVector(dir, D);
}

// ---------- rendering + automatic resolution ----------
let ft = 1 / 60, lowT = 0, highT = 0, holdT = 0;
const _v = new THREE.Vector3();
export function renderFrame(renderer, scene, camera, rdt) {
  ft = lerp(ft, rdt, .05);
  // automatic resolution, with patience: changing it resizes the canvas (a visible hitch), so only
  // drop after 2 s of being slow, only climb back after 6 s of being fast, and wait between changes
  if (G.started && !G.fixedDt && rdt < .25) {
    const fps = 1 / ft; let np = prNow; holdT -= rdt;
    if (fps < 45) { lowT += rdt; highT = 0; } else if (fps > 58) { highT += rdt; lowT = 0; } else { lowT = Math.max(0, lowT - rdt); highT = 0; }
    if (lowT > 2 && prNow > .7) { np = Math.max(.7, prNow - .2); lowT = 0; holdT = 15; }
    else if (highT > 6 && holdT <= 0 && prNow < prMax) { np = Math.min(prMax, prNow + .1); highT = 0; holdT = 10; }
    if (Math.abs(np - prNow) > .01) { prNow = np; renderer.setPixelRatio(prNow); ft = 1 / 52; }
  }
  // sun direction in view space for the rim light
  if (G.sunDir) { _v.copy(G.sunDir).transformDirection(camera.matrixWorldInverse); G.sunV.value.copy(_v); }
  // shadows every frame while you move (half-rate shadows made walking look jumpy), every other frame when standing still
  const pl = G.player, still = pl && !pl.vehicle && Math.hypot(pl.vx || 0, pl.vz || 0) < .3 && Math.abs(pl.vy || 0) < .3;
  if (G.realShadows && ++shFrame % (still ? 2 : cfg.shEvery) === 0) renderer.shadowMap.needsUpdate = true;
  if (G.golden?.baked) renderGolden(renderer, scene, camera); else renderer.render(scene, camera);
}
export function resizeGfx(w, h) { }

// ---------- GPU grass: blades placed in the shader around the camera, culled by a world mask ----------
let grass = null, grassU = null;
function grassSetup(scene, cfg) {
  if (!cfg.grass) return;
  // world mask: white = grass
  const S = 1024, W = 640, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const tx = v => (v + W / 2) / W * S;
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
  x.fillStyle = '#000';
  x.fillRect(tx(-212), tx(-212), (424 / W) * S, (424 / W) * S); // town
  x.fillRect(tx(-320), tx(206), S, S); // beach + sea
  x.fillRect(tx(-152), tx(-278), (304 / W) * S, (64 / W) * S); // stunt park
  const Rk = (x0, z0, x1, z1) => x.fillRect(tx(x0), tx(z0), (x1 - x0) / W * S, (z1 - z0) / W * S);
  Rk(-320, -320, -247, 320); Rk(-320, -320, 320, -297); Rk(352, -320, 320, 320);
  Rk(285, -162, 316, 162); Rk(205, -48, 292, -32); Rk(302, -68, 334, -52); x.beginPath(); x.arc(tx(322), tx(92), 8 / W * S, 0, 7); x.fill(); x.beginPath(); x.arc(tx(-150), tx(222), 8 / W * S, 0, 7); x.fill(); // airfield, road, helipads
  x.fillStyle = '#fff';
  const p = G.spots.park; x.fillRect(tx(p.x - 28), tx(p.z - 28), 56 / W * S, 56 / W * S);
  x.fillStyle = '#000'; const pd = G.spots.pond; x.beginPath(); x.arc(tx(pd.x), tx(pd.z), (pd.r + .8) / W * S, 0, 7); x.fill();
  x.fillRect(tx(p.x - 12), tx(p.z - 30), 24 / W * S, 3 / W * S);
  for (const k of G.colliders) x.fillRect(tx(k.x0 - .5), tx(k.z0 - .5), (k.x1 - k.x0 + 1) / W * S, (k.z1 - k.z0 + 1) / W * S);
  const mask = new THREE.CanvasTexture(c); mask.flipY = false; mask.minFilter = mask.magFilter = THREE.LinearFilter;
  // blade: 5 vertices, tapered
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.07, 0, 0, .07, 0, 0, -.05, .45, 0, .05, .45, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const n = cfg.grass, side = Math.ceil(Math.sqrt(n)), R = cfg.grassR;
  grassU = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uPlayer: { value: new THREE.Vector3() }, uMask: { value: mask }, uSide: { value: side }, uSpacing: { value: R * 2 / side }, uR: { value: R }, uWorld: { value: W },
    uLow: { value: new THREE.Color(PAL.grass).multiplyScalar(.78) }, uHigh: { value: new THREE.Color(0xd8f59a) }, uSunW: { value: new THREE.Vector3(.32, .2, .93).normalize() }, uGold: { value: 0 }, uLight: { value: 1 }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) };
  const mat = new THREE.ShaderMaterial({
    uniforms: grassU, fog: true, side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime, uSide, uSpacing, uR, uWorld; uniform vec2 uCenter; uniform vec3 uPlayer; uniform sampler2D uMask;
      varying float vH; varying float vShade; varying float vBack; uniform vec3 uSunW;
      #include <fog_pars_vertex>
      float h1(float n){ return fract(sin(n) * 43758.5453); }
      void main(){
        float id = float(gl_InstanceID);
        vec2 grid = vec2(mod(id, uSide), floor(id / uSide));
        vec2 cell = floor(uCenter / uSpacing);
        vec2 gw = cell + grid - uSide * .5;
        float s = gw.x * 12.9898 + gw.y * 78.233;
        vec2 wp = (gw + vec2(h1(s), h1(s + 1.7))) * uSpacing;
        float d = length(wp - uCenter);
        float m = texture2D(uMask, (wp + uWorld * .5) / uWorld).r;
        float fade = 1. - smoothstep(uR * .7, uR, d);
        float hgt = (.45 + h1(s + 3.1) * .55) * fade * step(.5, m);
        float rot = h1(s + 5.3) * 6.283;
        vec3 p = position; p.y *= hgt; p.xz *= .8 + h1(s + 7.) * .6;
        p.xz = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * p.xz;
        float t = position.y;
        float wind = sin(uTime * 1.8 + wp.x * .18 + wp.y * .11) * .22 + sin(uTime * 3.7 + wp.x * .6) * .06;
        vec2 away = wp - uPlayer.xz; float pd = length(away); vec2 push = pd < 1.6 ? normalize(away + .001) * (1.6 - pd) * .8 : vec2(0.);
        p.x += (wind + push.x) * t * t * hgt; p.z += (wind * .5 + push.y) * t * t * hgt; p.y -= length(push) * t * .35 * hgt;
        vec4 mvPosition = modelViewMatrix * vec4(p + vec3(wp.x, 0., wp.y), 1.);
        gl_Position = projectionMatrix * mvPosition; vH = t; vShade = .9 + h1(s + 9.) * .18; vBack = max(dot(normalize(p + vec3(wp.x, 0., wp.y) - cameraPosition), uSunW), 0.);
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uLow, uHigh; uniform float uLight, uGold; varying float vH; varying float vShade; varying float vBack;
      #include <fog_pars_fragment>
      void main(){ vec3 c = mix(uLow, uHigh, smoothstep(.25, 1., vH)) * vShade * uLight; c = mix(c, c * vec3(1.15, .92, .55), uGold * .6); c += uGold * vec3(.9, .55, .18) * pow(vBack, 4.) * smoothstep(.55, 1., vH) * .4; gl_FragColor = vec4(c, 1.);
        #include <fog_fragment>
      }`,
  });
  grass = new THREE.InstancedMesh(g, mat, side * side); grass.frustumCulled = false; grass.userData.noCast = true; grass.userData.sh = 1; scene.add(grass);
}
// ---------- animated water ----------
const waters = [];
export function makeWater(shore = 238) {
  const waterU = { uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x0f86c6) }, uShallow: { value: new THREE.Color(0x3fe3d2) }, uSky: { value: new THREE.Color(0xc9ecff) }, uSun: { value: new THREE.Vector3(.5, .8, .3) }, uShore: { value: shore }, uLight: { value: 1 }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) };
  waters.push(waterU);
  return new THREE.ShaderMaterial({
    uniforms: waterU, fog: true,
    vertexShader: `uniform float uTime; varying vec3 vW; varying vec3 vN;
      #include <fog_pars_vertex>
      float wv(vec2 p){ return sin(p.x * .08 + uTime * 1.1) * .35 + sin(p.y * .11 - uTime * .9) * .3 + sin((p.x + p.y) * .21 + uTime * 1.7) * .12; }
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); float h = wv(w.xz); w.y += h;
        float e = .5; vN = normalize(vec3(wv(w.xz - vec2(e, 0.)) - wv(w.xz + vec2(e, 0.)), 2. * e, wv(w.xz - vec2(0., e)) - wv(w.xz + vec2(0., e))));
        vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime, uShore, uLight; uniform vec3 uDeep, uShallow, uSky, uSun; varying vec3 vW; varying vec3 vN;
      #include <fog_pars_fragment>
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN + vec3(sin(vW.x * 1.3 + uTime * 2.) * .04, 0., cos(vW.z * 1.1 - uTime * 1.7) * .04));
        float fres = pow(1. - max(dot(N, V), 0.), 3.); float dist = vW.z - uShore;
        vec3 c = mix(uShallow, uDeep, smoothstep(0., 60., dist));
        { vec2 p = vW.xz * .55; float t = uTime * .6; float c1 = abs(sin(p.x + sin(p.y * 1.3 + t) * 1.4 + t)), c2 = abs(sin(p.y * 1.1 + sin(p.x * .9 - t * 1.2) * 1.3 - t * .8));
          vec3 floorC = vec3(.62, .90, .80) + vec3(.35, .3, .2) * pow(1. - min(c1, c2), 6.);
          if (cameraPosition.y > vW.y) c = mix(floorC, c, smoothstep(0., 22., dist)); }
        c = mix(c, uSky, fres * .55);
        float band = floor(max(dot(N, normalize(uSun)), 0.) * 3.) / 3.; c *= .82 + band * .25;
        vec3 H = normalize(normalize(uSun) + V); float spec = pow(max(dot(N, H), 0.), 600.); float spark = step(.82, fract(sin(dot(floor(vW.xz * 1.5), vec2(12.9898, 78.233))) * 43758.5)); c += vec3(1., .95, .8) * step(.5, spec) * spark * 1.4;
        float foam = smoothstep(.75, 1., sin(dist * .9 - uTime * 2.2) * .5 + .5) * (1. - smoothstep(0., 9., dist)) + (1. - smoothstep(0., 1.8, dist));
        c = mix(c, vec3(1.), clamp(foam, 0., 1.) * .85);
        gl_FragColor = vec4(min(c, vec3(1.)) * uLight + vec3(1., .95, .8) * step(.5, spec) * spark * .8 * uLight, 1.);
        #include <fog_fragment>
      }`,
  });
}
export function goldenWater() { for (const w of waters) { w.uDeep.value.setHex(0x0c78b8); w.uShallow.value.setHex(0x2fd6c8); w.uSky.value.setHex(0xd8f0ff); } if (grassU) { grassU.uHigh.value.setHex(0xa6cf5c); grassU.uLow.value.multiplyScalar(.85); } }
// swaying tree canopies (applies to instanced canopy materials)
const swayMats = [];
export function sway(m, amt = .22) {
  const ink = m.side === THREE.BackSide;
  m.onBeforeCompile = sh => { if (!ink) { celPatch(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', LEAF_GLOW + '\n#include <opaque_fragment>'); } sh.uniforms.uTime = G.timeU; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  vec3 ip = vec3(instanceMatrix[3][0], 0., instanceMatrix[3][2]);
  #else
  vec3 ip = vec3(0.);
  #endif
  float sw = sin(uTime * 1.3 + ip.x * .21 + ip.z * .17) * ${amt.toFixed(2)} + sin(uTime * 2.9 + ip.x) * ${(amt * .3).toFixed(2)};
  transformed.x += sw * max(position.y + 1.2, 0.); transformed.z += sw * .6 * max(position.y + 1.2, 0.);`); };
  m.customProgramCacheKey = () => 'sway' + amt + (m.side === THREE.BackSide ? 'ink' : '');
  swayMats.push(m); return m;
}
G.timeU = { value: 0 };
export function updateGfx(dt, light) {
  G.timeU.value += dt;
  if (grass) { grass.visible = !G.room; grassU.uTime.value += dt; const c = G.camera.position; grassU.uCenter.value.set(c.x + Math.sin(G.camYaw) * grassU.uR.value * .45, c.z + Math.cos(G.camYaw) * grassU.uR.value * .45); grassU.uPlayer.value.set(G.player.x, G.player.y, G.player.z); grassU.uLight.value = .45 + light * .6; grassU.uGold.value = 0; }
  for (const w of waters) { w.uTime.value += dt; w.uLight.value = .45 + light * .6; if (G.sunDir) w.uSun.value.copy(G.sunDir); }
}
