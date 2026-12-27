// Clean dark comic: flat colour in two tones, a hard rim of light, and a drawn ink line round everything.
// No texture, no grain. Shade is a colour, never a dirty black.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, mergeGeometries };

export const DR = +(new URLSearchParams(location.search).get('d') || 1);
export const U = { uTint: { value: new THREE.Vector4(0, 0, 0, 0) }, uSty: { value: 0 }, uSun: { value: new THREE.Vector3(-.5, .6, .6).normalize() }, uLW: { value: 1 }, uPR: { value: 1 }, // shared by every material
  uTime: { value: 0 }, uBeat: { value: 0 }, uNoise: { value: null }, uKey: { value: new THREE.Vector3(0, .5, -1).normalize() }, uKeyC: { value: new THREE.Color(.5, .8, .9) }, uAmb: { value: new THREE.Color(.05, .07, .09) }, uShade: { value: new THREE.Color(.2, .27, .5) }, uLight: { value: new THREE.Color(.8, 1, 1) }, uInk: { value: new THREE.Color(.01, .012, .03) },
  uFogC: { value: new THREE.Color(.05, .12, .14) }, uFogD: { value: .022 }, uDark: { value: 0 }, uScroll: { value: 0 },
  uLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
};
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const ease = { out: t => 1 - (1 - clamp(t)) ** 3, out5: t => 1 - (1 - clamp(t)) ** 5, in: t => clamp(t) ** 3, io: t => { t = clamp(t); return t * t * (3 - 2 * t); }, back: t => { t = clamp(t) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; } };

export function makeNoise() { // one tiling texture: soft cloud, fine grain, ridges, white noise
  const S = 256, d = new Uint8Array(S * S * 4); let seed = 91; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lay = n => { const g = new Float32Array(n * n).map(R); return (x, y) => { const fx = x / S * n, fy = y / S * n, i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = (i + 1) % n, b = (j + 1) % n; return lerp(lerp(g[j * n + i], g[j * n + a], u), lerp(g[b * n + i], g[b * n + a], u), v); }; };
  const A = [4, 8, 16].map(lay), B = [8, 16].map(lay), C = [4, 8].map(lay); // broad, smooth shapes only
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4; let a = 0, b = 0, c = 0, w = .5;
    for (const f of A) { a += f(x, y) * w; w *= .5; } w = .57; for (const f of B) { b += f(x, y) * w; w *= .5; } w = .53; for (const f of C) { c += (1 - Math.abs(f(x, y) * 2 - 1)) * w; w *= .5; }
    d[k] = clamp((a - .18) * 1.95) * 255; d[k + 1] = clamp((b - .16) * 1.9) * 255; d[k + 2] = clamp(c * 1.05) ** 2 * 255; d[k + 3] = R() * 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uNoise.value = t; return t;
}

// Written for phones: spell light is worked out per corner, not per pixel, each pixel reads the noise once, and
// colours leave here finished (toned, print-ready), so nothing downstream needs a heavy buffer.
export const TONE = 'vec3 fin(vec3 c){ c = 1. - exp(-c * 1.35); return pow(c, vec3(.60)); }\n';
const VS = `
attribute vec3 color; attribute float aW;
#ifdef USE_INSTANCING
attribute vec4 iA;
#endif
uniform float uTime, uSty, uSway, uFogD, uScroll; uniform vec4 uLP[4]; uniform vec3 uLC[4]; varying vec3 vW, vN, vC, vO, vL; varying vec4 vI; varying float vF;
void main(){
  vec3 p = position; vC = color; vO = position; vI = vec4(0.);
  #ifdef USE_INSTANCING
  vI = iA;
  #endif
  float s = vI.x * 17.; p.x += (sin(uTime * 5.1 + p.y * 2.3 + s) * .5 + sin(uTime * 9. + p.y * 3.3 + s) * .25) * aW * uSway; p.z += (sin(uTime * 6.3 + p.y * 2.9 + s) * .4 + .7) * aW * uSway;
  vec4 w = vec4(p, 1.); vec3 n = normal;
  #ifdef USE_INSTANCING
  w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
  #endif
  w = modelMatrix * w; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  vL = vec3(0.); for(int i = 0; i < 4; i++){ vec3 L = uLP[i].xyz - vW; float d = length(L) + .01; float a = max(0., 1. - d / (uLP[i].w * 3.4)); vL += uLC[i] * a * a * (max(dot(vN, L / d), 0.) * .9 + .06) * .62; }
  vec4 m = viewMatrix * w; vF = 1. - exp(-pow(max(-m.z - 5., 0.) * uFogD, 1.7)); gl_Position = projectionMatrix * m; if(uSty > 3.5 && uSty < 4.5){ vec2 g = vec2(110., 238.); gl_Position.xy = floor(gl_Position.xy / gl_Position.w * g + .5) / g * gl_Position.w; } }`;
const HEADF = `
uniform float uTime, uBeat, uDark, uSty, uRim, uGlow, uDis, uFill, uScroll; uniform vec3 uKey, uKeyC, uFogC, uCol, uEdge, uShade, uLight, uInk; uniform sampler2D uNoise;
varying vec3 vW, vN, vC, vO, vL; varying vec4 vI; varying float vF;
${TONE}
float gone(){ // cut away by a slash, or burning off; > 0 is how close to the burning edge we are
  #ifdef CUT
  if(vI.w > .5){ float a = fract(vI.w * .1) * 10. - 0.; float h = floor(vI.w * .1); float cp = dot(vO.xy - vec2(0., 1.95), vec2(-sin(a), cos(a))); if(h < 1.5 ? cp < 0. : cp > 0.) discard; }
  #endif
  float d = max(uDis, vI.y); if(d <= 0.) return 0.; float c = texture2D(uNoise, vO.xy * .16 + vO.z * .11 + vI.x).r; if(c < d * 1.1) discard; return 1. - smoothstep(d * 1.1, d * 1.1 + .09, c); }
`;
const FS = HEADF + `
void main(){
  float burn = gone(); vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition - vW), an = abs(N); vec3 P = vec3(vW.xy, vW.z - uScroll); vec3 alb = uCol * vC; float cut = 1.;
  #ifdef STONE
  { vec2 uv = an.y > .62 ? P.xz : an.x > an.z ? P.zy : P.xy; vec2 b = uv * vec2(.26, .42); float row = floor(b.y); b.x += .5 * mod(row, 2.); vec2 f = fract(b), id = vec2(floor(b.x), row); float h = fract(sin(dot(id, vec2(12.98, 78.2))) * 43758.5); vec2 e = min(f, 1. - f) / vec2(.26, .42); float g = step(.55, h) * (1. - smoothstep(.05, .09, min(e.x, e.y))); cut = 1. - g * .55; alb *= h > .86 ? 1.16 : 1.; } // only some of the blocks are drawn, as an inker would
  #endif
  #ifdef FLOOR
  { vec2 b = P.xz * vec2(.25, .1667); b.x += .5 * mod(floor(b.y), 2.); vec2 f = fract(b), id = floor(b); float h = fract(sin(dot(id, vec2(12.98, 78.2))) * 43758.5); vec2 e = min(f, 1. - f) / vec2(.25, .1667); float w = .045 + .004 * length(cameraPosition - vW); cut = mix(.42, 1., smoothstep(w, w + .05, min(e.x, e.y))); alb *= h > .7 ? 1.14 : h < .2 ? .88 : 1.; }
  #endif
  float ndv = max(dot(N, V), 0.), k = dot(N, uKey), f = dot(N, vec3(-.48, .62, .62));
  float lit = smoothstep(.16, .21, f), hi = smoothstep(.80, .84, f); vec3 tone = mix(uShade * (.85 + uFill * .25), uLight * (.62 + uFill * .30), lit); tone = mix(tone, uLight * (.88 + uFill * .35), hi * .8); vec3 c = alb * tone * cut;
  float s = max(vL.r, max(vL.g, vL.b)); vec3 L = vL / max(s, 1e-3) * (smoothstep(.06, .11, s) * .28 + smoothstep(.26, .32, s) * .40 + smoothstep(.75, .85, s) * .55); c += L * (alb * 1.5 + .05);
  float rm = smoothstep(.56, .62, 1. - ndv) * smoothstep(-.25, .05, k + N.y * .35); c = mix(c, uKeyC * (.55 + .5 * vC.r * .2) + L * .5, clamp(rm * uRim, 0., .92));
  #ifdef FLOOR
  { vec3 Rv = reflect(-V, N); float sr = max(dot(Rv, normalize(vec3(0., .20, -1.))), 0.); c += uKeyC * (smoothstep(.955, .975, sr) * .16 + smoothstep(.985, .992, sr) * .22) * cut * (.8 + uBeat * .5); c += L * .25 * cut; }
  #endif
  if(vC.r > 20.) c = uEdge * (1.6 + uBeat); c += uEdge * uGlow * 1.2 + uEdge * min(vI.z, 1.) * (.12 + smoothstep(.45, .5, 1. - ndv) * 1.4); if(vI.z > 1.5) c = lit > .5 ? vec3(1.25) : vec3(.004); // struck: one frame of pure ink
  if(uSty > 1.5 && uSty < 2.5 || uSty > 3.5 && uSty != 5.){ // light that falls off softly, for the painted, the old console and the real looks
    float rl = step(5.5, uSty); vec2 fu = an.y > .7 ? P.xz : P.xy + P.z * vec2(.6, .3); vec4 nz = texture2D(uNoise, fu * .23), n2 = texture2D(uNoise, fu.yx * .61); vec3 Nn = normalize(N + (vec3(nz.r, n2.g, n2.r) - .5) * .35 * rl);
    float back = max(dot(Nn, normalize(vec3(0., 13., -52.) - vW)), 0.), sky = Nn.y * .5 + .5; vec3 cd = vec3(sign(vW.x) * 5.1, .9, vW.z + 1.2 * sin(vW.z)) - vW; float dl = length(cd); vec3 warm = vec3(1.5, .66, .22) * (max(dot(Nn, cd / dl), 0.) + .10) * (9. + 5. * rl) / (1.2 + dl * dl);
    vec3 am = mix(uShade * .55, uLight * .22, sky) * (1. - rl * .55); vec3 L3 = am + uKeyC * back * mix(.62, .85, rl) + warm + uLight * max(dot(Nn, vec3(-.3, .5, .81)), 0.) * (.13 + .25 * uFill + .12 * (1. - rl)); vec3 al2 = alb * (1. - rl * .38 * (1. - nz.r)); c = al2 * L3 * cut * 1.25 + vL * (al2 * 1.3 + .05); vec3 H = normalize(V + normalize(vec3(0., 13., -52.) - vW)); c += uKeyC * pow(max(dot(Nn, H), 0.), 26.) * .30 * rl + uKeyC * pow(1. - ndv, 3.) * (.10 + .30 * uRim) * (.5 + back);
    #ifdef FLOOR
    c += uKeyC * pow(max(dot(reflect(-V, Nn), normalize(vec3(0., .2, -1.))), 0.), 18.) * .45 * cut;
    #endif
    if(vC.r > 20.) c = uEdge * 2.4; c += uEdge * (uGlow * .9 + min(vI.z, 1.) * .35); }
  if(uSty > 4.5 && uSty < 5.5){ c = uKeyC * .02 + clamp(rm * uRim, 0., 1.) * uKeyC * .30 * step(vW.z, 4.); c += L * alb * .9; if(vC.r > 20.) c = uEdge * 2.6; c += uEdge * min(vI.z, 1.) * .3; }
  c = mix(c, uEdge * 2.6, burn);
  #ifdef NOFOG
  float g = 0.;
  #else
  float g = clamp(vF + (1. - smoothstep(-.5, 4.5, vW.y)) * vF * .45, 0., 1.);
  #endif
  c = mix(c * mix(vec3(1.), uShade * 1.1 + .1, uDark * .8) * (1. - uDark * .42) + L * L * .5 * uDark, uFogC * (1. - uDark * .62), uSty == 5. ? pow(g, .62) : g); gl_FragColor = vec4(fin(c), 1.); }`;

const FS2 = 'uniform vec3 uSun; uniform float uPR;\n#define DR ' + DR + '\n' + HEADF + `
float ln(vec2 p, float a, float w){ return abs(fract(dot(p, vec2(cos(a), sin(a))) / w) - .5) * 2.; }
void main(){
  float burn = gone(); vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition - vW), an = abs(N); vec3 P = vW, alb = uCol * vC; float cut = 1., ink = 0.; vec2 px = gl_FragCoord.xy / uPR; float ndv = max(dot(N, V), 0.); bool glow = vC.r >= 20.;
  vec2 fu = an.y > .7 ? P.xz : P.xy + P.z * vec2(.6, .3); vec4 nz = texture2D(uNoise, fu * .21); float dist = length(cameraPosition - vW);
  #ifdef FLOOR
  { float w = .02 + .0035 * dist;
  #if DR == 1
    vec2 b = P.xz * vec2(.30, .2); b.x += .5 * mod(floor(b.y), 2.) + (nz.g - .5) * .06; vec2 f = fract(b), id = floor(b), e = min(f, 1. - f) / vec2(.30, .2); float h = fract(sin(dot(id, vec2(12.98, 78.2))) * 43758.5); ink = (1. - smoothstep(w, w + .03, min(e.x, e.y))); ink = max(ink, step(.70, h + nz.r * .35) ); alb *= h < .25 ? 1.2 : 1.;
  #elif DR == 2
    vec2 b = P.xz * vec2(1.05, .85); b.x += .5 * mod(floor(b.y), 2.) + (nz.g - .5) * .5; vec2 f = fract(b) - .5, id = floor(b); float h = fract(sin(dot(id, vec2(12.98, 78.2))) * 43758.5); float d = length(f * vec2(1., 1.1)); ink = smoothstep(.43 - w * .5, .47, d) * .75 * (1. - smoothstep(14., 34., dist)); alb *= .78 + .40 * h; alb = mix(alb, uKeyC * .62, smoothstep(2.6, .4, abs(P.x + sin(P.z * .2) * 1.2)) * .25);
  #elif DR == 3
    float r = P.z * .75 + sin(P.x * .35 + P.z * .12) * 1.6 + nz.r * 2.2; float l = abs(fract(r) - .5) * 2.; float g = texture2D(uNoise, P.xz * .045 + 3.).r; ink = (1. - smoothstep(w * 1.3, w * 1.3 + .05, l)) * step(.50, g) * .55 * (1. - smoothstep(20., 46., dist)); alb = mix(alb, alb * vec3(1.12, 1.05, .92), step(.56, g));
  #elif DR == 4
    alb *= nz.r > .52 ? 1.10 : nz.r < .36 ? .80 : .97; ink = (1. - smoothstep(.0, .10, abs(nz.g - .5) - w * .2)) * .8 * step(.5, nz.b + nz.r * .3) * (1. - smoothstep(20., 44., dist)); ink = max(ink, step(.63, nz.b) * step(ln(px, .5, 7.), .34) * .8);
  #else
    float b = P.x * .62, id = floor(b), f = fract(b), h = fract(sin(id * 12.98) * 43758.5); ink = 1. - smoothstep(w * .6, w * .6 + .02, min(f, 1. - f) / .62); float jz = fract(P.z * .11 + h * 7.); ink = max(ink, 1. - smoothstep(w * .7, w * .7 + .02, min(jz, 1. - jz) / .11)); alb *= .80 + .38 * h; float gr = abs(fract(P.x * 3.2 + nz.r * 1.4 + sin(P.z * .35 + h * 9.) * .35) - .5); ink = max(ink, (1. - smoothstep(.05, .09, gr)) * .35 * step(.45, h + nz.g * .4));
  #endif
  }
  #endif
  float f = dot(N, uSun), k = dot(N, uKey); vec3 c; vec3 I = uInk;
  float s = max(vL.r, max(vL.g, vL.b)); vec3 L = vL / max(s, 1e-3) * (smoothstep(.06, .11, s) * .28 + smoothstep(.26, .32, s) * .40 + smoothstep(.75, .85, s) * .55);
  float rm = smoothstep(.60, .66, 1. - ndv) * smoothstep(-.25, .05, k + N.y * .35);
  #if DR == 1
    float t = f + (nz.r - .5) * .34, lit = smoothstep(.20, .235, t); c = mix(I, alb * uLight * mix(.72, 1., smoothstep(.62, .66, t)), lit); c = mix(c, uKeyC * .85, rm * (1. - lit) * step(.9, uRim)); c += L * alb * 2.2;
  #elif DR == 2
    float lit = smoothstep(-.05, .30, f + (nz.g - .5) * .25); c = alb * mix(uShade, uLight, lit) * (.86 + .28 * nz.r); float h2 = step(ln(px + (nz.rg - .5) * 9., 2.1, 6.5), .24) * step(f, .02) * step(.42, nz.b + .1); c = mix(c, I, h2 * .55 * (1. - smoothstep(9., 24., dist))); c = mix(c, uKeyC * .8, rm * .55); c += L * (alb * 1.5 + .05);
  #elif DR == 3
    float lit = smoothstep(.10, .125, f); c = alb * mix(uShade, uLight, lit); float tk = step(ln(px, .9, 5.), .28) * step(abs(f - .17), .07); c = mix(c, alb * uShade, tk * (1. - smoothstep(8., 30., dist))); c += L * (alb * 1.4 + .04);
  #elif DR == 4
    float v = f * .5 + .5 + (nz.r - .5) * .16; c = alb * mix(uShade, uLight, smoothstep(.46, .52, v)); float a = clamp((.72 - v) * 2.4, 0., .82); float hw = step(ln(px, .72, 5.2), a); hw = max(hw, step(ln(px, 2.35, 5.2), clamp((.46 - v) * 2.6, 0., .8))); hw = max(hw, step(v, .13));
    #ifdef FLOOR
    hw = 0.;
    #endif
    float fa = 1. - smoothstep(18., 48., dist); c = mix(c, I, hw * mix(.35, .95, fa)); c += L * (alb * 1.5 + .06);
  #else
    float lit = smoothstep(.02, .10, f), hi = smoothstep(.70, .76, f); c = alb * mix(uShade, uLight * .84, lit); c = mix(c, alb * uLight * 1.15, hi); vec3 Hf = normalize(V + uSun); float sp = smoothstep(.955, .965, dot(N, Hf));
    #ifndef FLOOR
    c = mix(c, vec3(1.0, .93, .8), sp * .6);
    #endif
    c = mix(c, uKeyC * .8, rm * .45); c += L * (alb * 1.6 + .05); float spot = smoothstep(1.25, .35, length((vW.xz - vec2(0., -5.)) / vec2(8.5, 14.))); c *= mix(.42, 1.12, spot);
  #endif
  c = mix(c, I, clamp(ink, 0., 1.)); if(glow) c = (vC - 20.) * uCol * 1.05;
  c += uEdge * uGlow * 1.2 + uEdge * min(vI.z, 1.) * (.12 + smoothstep(.45, .5, 1. - ndv) * 1.4); if(vI.z > 1.5) c = f > .1 ? vec3(1.25) : vec3(.004);
  c = mix(c, uEdge * 2.6, burn);
  #ifdef NOFOG
  float g = 0.;
  #else
  float g = clamp(vF + (1. - smoothstep(-.5, 4.5, vW.y)) * vF * .45, 0., 1.);
  #if DR != 2 && !defined(FLOOR)
  g = mix(g, floor(g * 5. + .5) / 5., .8);
  #endif
  if(glow) g *= .45;
  #endif
  c = mix(c * (1. - uDark * .45) + L * L * .4 * uDark, uFogC * (1. - uDark * .55), g); gl_FragColor = vec4(fin(c), 1.); }`;
// the shadow a thing throws on the ground: its own shape, laid flat, one solid tone
const SV = VS.replace('w = modelMatrix * w; vW = w.xyz;', 'w = modelMatrix * w; w.y = max(w.y, 0.); w.xz += w.y * uCast; w.y = .02; vW = w.xyz;').replace('uniform float uTime,', 'uniform vec2 uCast; uniform float uTime,');
export const CAST = { value: new THREE.Vector2(.5, .4) }, SHC = { value: new THREE.Color(0, 0, 0) };
export function shadow(m) { const u = { ...m.material.uniforms, uCast: CAST, uSh: SHC }, mt = new THREE.ShaderMaterial({ defines: { ...m.material.defines }, vertexShader: SV, fragmentShader: HEADF.replace('uniform float uTime,', 'uniform vec3 uSh; uniform float uTime,') + 'void main(){ gone(); gl_FragColor = vec4(fin(mix(uSh * (1. - uDark * .45), uFogC * (1. - uDark * .55), vF)), 1.); }', side: THREE.DoubleSide, uniforms: u, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); let t; if (m.isInstancedMesh) { t = new THREE.InstancedMesh(m.geometry, mt, 1); t.instanceMatrix = m.instanceMatrix; Object.defineProperty(t, 'count', { get: () => m.count, set() { } }); } else t = new THREE.Mesh(m.geometry, mt); t.frustumCulled = false; t.isLine2 = true; m.add(t); }
// the ink line: the same shape again, a little fatter, seen from the inside, in one flat dark colour
const HV = VS.replace('attribute float aW;', 'attribute float aW; attribute vec3 aH; uniform float uLine, uLW;').replace('vec4 m = viewMatrix * w;', `vec3 hn = aH;
  #ifdef USE_INSTANCING
  hn = mat3(instanceMatrix) * hn;
  #endif
  hn = normalize(mat3(modelMatrix) * hn + 1e-5); w.xyz += hn * uLW * uLine * (.35 + .062 * distance(cameraPosition, w.xyz)); vec4 m = viewMatrix * w;`);
const HF = HEADF + `void main(){ gone(); vec3 c = vI.z > 1.5 ? vec3(.004) : uInk;
  #ifndef NOFOG
  c = mix(c, uFogC * (1. - uDark * .5), vF * .85);
  #endif
  gl_FragColor = vec4(fin(c), 1.); }`;
export function outline(m, w = .034) {
  const g = m.geometry; if (!g.attributes.aH) { const P = g.attributes.position, N = g.attributes.normal, M = new Map(), n = P.count, H = new Float32Array(n * 3), K = i => `${Math.round(P.getX(i) * 400)},${Math.round(P.getY(i) * 400)},${Math.round(P.getZ(i) * 400)}`; for (let i = 0; i < n; i++) { const k = K(i); let a = M.get(k); if (!a) M.set(k, a = [0, 0, 0]); a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); } for (let i = 0; i < n; i++) { const a = M.get(K(i)), l = Math.hypot(...a) || 1; H.set([a[0] / l, a[1] / l, a[2] / l], i * 3); } g.setAttribute('aH', new THREE.BufferAttribute(H, 3)); }
  const mt = new THREE.ShaderMaterial({ defines: { ...m.material.defines }, vertexShader: HV, fragmentShader: HF, side: THREE.BackSide, uniforms: { ...m.material.uniforms, uLine: { value: w } } }); let t;
  if (m.isInstancedMesh) { t = new THREE.InstancedMesh(g, mt, 1); t.instanceMatrix = m.instanceMatrix; Object.defineProperty(t, 'count', { get: () => m.inked ?? m.count, set() { } }); } else t = new THREE.Mesh(g, mt);
  t.frustumCulled = false; t.isLine2 = true; m.add(t); return m; }
export function ink(col, o = {}) {
  const defines = {}; for (const k of ['STONE', 'FLOOR', 'MOVES', 'NOFOG', 'CUT']) if (o[k]) defines[k] = 1;
  return new THREE.ShaderMaterial({ defines, vertexShader: VS, fragmentShader: FS2, side: o.side ?? THREE.FrontSide,
    uniforms: { ...U, uCol: { value: new THREE.Color(...col) }, uRim: { value: o.rim ?? .7 }, uSway: { value: o.sway ?? 0 }, uGlow: { value: 0 }, uFill: { value: o.fill ?? 0 }, uDis: { value: 0 }, uEdge: { value: new THREE.Color(...(o.edge || [1, .3, .1])) } } });
}

// ---------- building shapes: a part = geometry + placement + tint + cloth weight ----------
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Eu = new THREE.Euler();
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
export function part(g, m, tint = 1, w = 0) {
  g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (m) g.applyMatrix4(m);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), a = new Float32Array(n), P = g.attributes.position, t = Array.isArray(tint) ? tint : [tint, tint, tint];
  for (let i = 0; i < n; i++) { c.set(t, i * 3); a[i] = typeof w === 'function' ? w(P.getX(i), P.getY(i), P.getZ(i)) : w; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aW', new THREE.BufferAttribute(a, 1)); return g;
}
export const weld = a => mergeGeometries(a);
export function instanced(geo, mat, n) { const g = geo.clone(), a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (let i = 0; i < n; i++) a.setX(i, Math.random()); g.setAttribute('iA', a); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.iA = a; return m; }
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export function limb(pts, r0, r1, seg = 10, rad = 6) { // tapering bone or branch along a curve
  const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), g = new THREE.TubeGeometry(c, seg, 1, rad, false), P = g.attributes.position, v = V3(0, 0, 0), o = V3(0, 0, 0);
  for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, o); const t = i / seg, r = lerp(r0, r1, t) * (1 + .18 * Math.sin(t * 19)); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(P, k).sub(o).multiplyScalar(r).add(o); P.setXYZ(k, v.x, v.y, v.z); } }
  g.computeVertexNormals(); return g;
}
export function robe(H, r0, r1, folds = 9, seg = 40, tatter = .5, open = 0) { // hanging cloth with deep folds and a torn hem
  const rows = 14, g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, true, open / 2, Math.PI * 2 - open), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i) + .5, z = P.getZ(i), a = Math.atan2(x, z), d = 1 - y; const r = lerp(r0, r1, Math.pow(d, .8)) * (1 + Math.sin(a * folds + Math.sin(a * 3) * 1.3) * .13 * d + Math.sin(a * folds * 2.3 + 1) * .05 * d);
    const hem = d > .9 ? (Math.sin(a * folds * 1.7) * .5 + Math.sin(a * folds * 3.1 + 2) * .5) * tatter : 0; P.setXYZ(i, Math.sin(a) * r, y * H + hem, Math.cos(a) * r); }
  g.computeVertexNormals(); return g;
}
export function skull(s = 1, long = 0, fine = 1) { // bone face looking down +z; long > 0 stretches it into a beast's
  const a = [], cr = new THREE.SphereGeometry(1, fine ? 16 : 9, fine ? 12 : 7), P = cr.attributes.position;
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (z > 0) { x *= 1 - .22 * z * (y < .1 ? 1 : .4); if (y < -.1) z += long * -y * 1.2; } if (y < -.35) { y = -.35 + (y + .35) * .8; x *= .8; } if (y > -.05 && y < .3 && z > .5 && Math.abs(x) > .15) z += .09; P.setXYZ(i, x * .84, y * 1.02, z); }
  cr.computeVertexNormals(); a.push(part(cr, null, 1));
  a.push(part(new THREE.BoxGeometry(.8, .34, .72), at(0, -.92 - long * .15, .42 + long * .8, .15), .8));
  for (const q of [-1, 1]) { a.push(part(new THREE.SphereGeometry(.27, 7, 5), at(q * .34, .02, .8, 0, 0, q * .3, 1, 1.12, .55), .015)); a.push(part(new THREE.SphereGeometry(.3, 6, 4), at(q * .56, -.33, .55, 0, 0, 0, .8, .4, .9), .9)); }
  a.push(part(new THREE.ConeGeometry(.13, .3, 3), at(0, -.36, .93 + long * .35, .2, 0, 0), .015));
  for (let i = -3; i <= 3; i += fine ? 1 : 2) { a.push(part(new THREE.BoxGeometry(fine ? .085 : .15, .2, .06), at(i * .105, -.72 - long * .1, .82 + long * .95 - Math.abs(i) * .03), 1.15)); }
  const g = weld(a); g.scale(s, s, s); return g;
}
export function hand(s = 1, curl = .3, spread = 1, fine = 0) { // long bony hand, fingers along -y, palm to +z
  const R = fine ? 6 : 3, kn = fine ? [7, 6] : [4, 3], a = [part(new THREE.SphereGeometry(.30, fine ? 9 : 6, fine ? 7 : 4), at(0, -.30, -.03, 0, 0, 0, 1.05, 1.25, .35), .45)];
  for (let f = 0; f < 5; f++) { const th = f === 4, x = th ? .42 : (f - 1.5) * .24, L = th ? .8 : [1.25, 1.5, 1.42, 1.1][f], q = (th ? .75 : (f - 1.5) * .22) * spread, p = [[x, th ? -.25 : -.65, 0]]; let ang = 0, px = x, py = p[0][1], pz = 0;
    a.push(part(limb([[x * .35, 0, 0], [x * .8, -.32, .05], [x, p[0][1], 0]], .085, .11, fine ? 6 : 2, R), null, .9)); for (let k = 0; k < 3; k++) { ang += curl * (.5 + k * .45); const l = L * [.42, .33, .29][k]; px += Math.sin(q) * l * Math.cos(ang); py -= Math.cos(q) * l * Math.cos(ang); pz += Math.sin(ang) * l; p.push([px, py, pz]); if (k < 2) a.push(part(new THREE.SphereGeometry(.09 - k * .015, ...kn), at(px, py, pz), 1)); }
    a.push(part(limb(p, .08, .016, fine ? 12 : 6, R), null, 1)); }
  const g = weld(a); g.scale(s, s, s); return g;
}
export function antler(side, s = 1, rough = 0) { const a = [], j = n => rnd(-n, n) * rough;
  a.push(part(limb([[0, 0, 0], [side * .7, .8, -.2], [side * 1.5, 1.7, -.1], [side * 1.7, 2.9, .3], [side * 1.3, 3.9 + j(.4), .5]], .16, .03, 14, 6), null, 1));
  for (const [x, y, z, dx, dy, dz] of [[.6, .7, -.2, .3, .9, .8], [1.3, 1.45, -.1, 1.2, .5, .3], [1.6, 2.2, .1, 1.0, .9, .2], [1.68, 2.9, .3, -.5, 1.0, .5]]) a.push(part(limb([[side * x, y, z], [side * (x + dx * .5), y + dy * .35, z + dz * .5], [side * (x + dx), y + dy, z + dz]], .1, .015, 7, 5), null, 1));
  const g = weld(a); g.scale(s, s, s); return g; }
