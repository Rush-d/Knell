// Surface looks, borrowed from Lampblack's SH.solid / SH.ground ideas but kept bright and toy-like:
// noise-varied plaster, roof tiles, worn asphalt, dusty kerbs, glossy car paint with sky reflection
// and sharp sun glints, glass / chrome / rubber that read differently, leaves that glow with the sun
// behind them, and moving light on the sea floor. All of it lives inside the existing toon materials,
// so it costs no extra draw calls or passes.
import { G, THREE, celPatch, NOISE_DECL } from './core.js';

export const NOISE = NOISE_DECL + `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ return texture2D(uNoise, (p + .5) * (1. / 128.)).r; } // shared noise texture: one read instead of four hashes
float fbm(vec2 p){ return vn(p)*.55+vn(p*2.3+7.1)*.3+vn(p*5.1+3.7)*.15; }
vec3 skyEnv(vec3 d, float dark){ float y=d.y;
  vec3 up=mix(vec3(.80,.88,1.0),vec3(.30,.55,.98),smoothstep(0.,.55,y));
  vec3 dn=mix(vec3(.80,.88,1.0),vec3(.42,.38,.34)*(1.-dark*.6),smoothstep(0.,-.18,y));
  return y>0.?up:dn; }
float litOf(vec3 dd, vec3 df){ return clamp(dot(dd,vec3(.3,.59,.11))/max(dot(df,vec3(.3,.59,.11))*.85,1e-3),0.,1.); }
`;
export const KIND = { none: 0, road: 1, walk: 2, roof: 3, wall: 4, grass: 5, line: 6, sand: 7 };

// ---------- town surfaces (merged scenery tiles) ----------
export function surfacePatch(sh) {
  sh.vertexShader = 'attribute float aK; varying float vK; varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vK = aK; vWP = (modelMatrix * vec4(transformed, 1.)).xyz;`);
  sh.fragmentShader = 'varying float vK; varying vec3 vWP;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float k = floor(vK + .5); vec3 wp = vWP;
    if (k == 1.) { // asphalt: big soft patches, darker repairs, fine grain, lighter worn tyre lanes
      float pat = fbm(wp.xz * .07), rep = step(.66, vn(floor(wp.xz * .35) * .7 + 3.)) * step(.5, vn(wp.xz * .5 + 9.));
      diffuseColor.rgb *= .9 + pat * .16 + h21(floor(wp.xz * 11.)) * .05 - rep * .1;
      vec3 tv = cameraPosition - wp; float dd = length(tv), graze = 1. - clamp(tv.y / dd * 6., 0., 1.);
      float wob = .5 + .5 * sin(wp.x * 1.9 + wp.z * 1.3 + uTime * 5.) * sin(wp.z * 2.3 - uTime * 3.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .86, .98), graze * smoothstep(18., 60., dd) * (1. - smoothstep(90., 150., dd)) * (.22 + .14 * wob));
    } else if (k == 2.) { // pavement and kerbs: dusty, warm, a little grain
      diffuseColor.rgb *= .93 + fbm(wp.xz * .45) * .09 + h21(floor(wp.xz * 7.)) * .035;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .70, .52), .14 * fbm(wp.xz * .18 + 4.));
    } else if (k == 3.) { // roof tiles: courses, each tile a slightly different warm shade
      vec2 cl = floor(vec2((wp.x + wp.z) * 2.1, wp.y * 3.4)); float c = fract(wp.y * 3.4);
      diffuseColor.rgb *= (.80 + .20 * smoothstep(0., .3, c)) * (.9 + h21(cl) * .2);
      diffuseColor.rgb *= vec3(1.06, .97, .9);
    } else if (k == 4.) { // plaster: gentle blotches, sun-faded higher up, grain
      float n = fbm(vec2(wp.x + wp.z * .7, wp.y) * .32);
      diffuseColor.rgb *= .91 + n * .14 + h21(floor(vec2(wp.x + wp.z, wp.y) * 14.)) * .025;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .6 + vec3(.4, .38, .34), smoothstep(3., 16., wp.y) * .14 * (.5 + n));
    } else if (k == 5.) { // lawns: light and dark patches
      diffuseColor.rgb *= .86 + fbm(wp.xz * .08) * .26;
    } else if (k == 7.) { // sand: grain and soft wind ripples
      diffuseColor.rgb *= .93 + fbm(wp.xz * .3) * .1 + h21(floor(wp.xz * 13.)) * .04 + sin(wp.x * 1.7 + fbm(wp.xz * .2) * 6.) * .02;
    } else if (k == 6.) { // painted lines, worn through in places
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .29, .40), smoothstep(.45, .8, fbm(wp.xz * 1.6)) * .55);
    }
  }`);
}

// which kind of surface a merged-scenery vertex is (colour + facing + height)
const SAND = new THREE.Color(0xffe1a1), ROAD = new THREE.Color(0x6a6688), WALK = new THREE.Color(0xf3e7d3), LINE = new THREE.Color(0xffffff);
const near = (r, g, b, c, t = .03) => Math.abs(r - c.r) < t && Math.abs(g - c.g) < t && Math.abs(b - c.b) < t;
export function surfaceKinds(g2) {
  const P = g2.attributes.position, N = g2.attributes.normal, C = g2.attributes.color, n = P.count, k = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ny = N.getY(i), y = P.getY(i), r = C.getX(i), gg = C.getY(i), b = C.getZ(i);
    let K = 0;
    if (ny > .9 && y < .6) {
      if (near(r, gg, b, ROAD, .06)) K = 1; else if (near(r, gg, b, SAND, .06)) K = 7; else if (near(r, gg, b, LINE, .05)) K = 6;
      else if (near(r, gg, b, WALK, .08) || (r > .55 && gg > .5 && b > .4 && Math.abs(r - gg) < .15)) K = 2;
      else if (gg > r * 1.15 && gg > b * 1.2) K = 5;
    } else if (ny > .25 && ny < .97 && y > 2.5) K = 3;
    else if (Math.abs(ny) < .3 && y > .15) K = 4;
    else if (ny > .9 && y < 1.2 && y >= .6) K = 2; // kerb tops
    k[i] = K;
  }
  g2.setAttribute('aK', new THREE.BufferAttribute(k, 1));
}

// ---------- vehicles: paint, glass, chrome, rubber ----------
// aK on baked vehicle parts: 1 glass, 2 chrome, 3 rubber, 4 paint. Painted bodies use PAINT directly.
const GLASS = [0x2a3a58, 0x9fc4e8], CHROME = [0xeef0f5, 0xd9dbe3], RUBBER = [0x2b2833, 0x1e1c24, 0x24222b];
export function partKind(m) {
  if (m.userData?.paint) return 4;
  const h = m.color?.getHex?.(); if (h == null) return 0;
  return GLASS.includes(h) ? 1 : CHROME.includes(h) ? 2 : RUBBER.includes(h) ? 3 : 0;
}
export function addKind(g, k) { const n = g.attributes.position.count; g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1)); return g; }

const VEH = `
  { vec3 N = normalize(normal), V = normalize(vViewPosition), Rv = reflect(-V, N);
    vec3 rw = (vec4(Rv, 0.) * viewMatrix).xyz; float ndv = max(dot(N, V), 0.);
    float lit = litOf(reflectedLight.directDiffuse, diffuseColor.rgb);
    float g = max(dot(Rv, uSunV), 0.);
    if (VK == 4.) { // glossy paint: sky in the clearcoat at grazing angles, tight white sun glint
      float fr = .03 + .5 * pow(1. - ndv, 5.);
      outgoingLight = mix(outgoingLight, skyEnv(rw, 0.) * .9, fr * .5);
      // the horizon reflected along the side panels: lighter above, deeper below, a crisp line between
      float hz = rw.y + (vLY - 1.0) * .55; float sideW = 1. - abs(N.y);
      outgoingLight *= 1. + sideW * (smoothstep(-.04, .04, hz) * .22 - .12);
      outgoingLight += vec3(.9, .95, 1.) * smoothstep(.02, .0, abs(hz - .03)) * sideW * .12;
      outgoingLight += vec3(1., .94, .84) * (smoothstep(.975, .99, g) * 3.2 + pow(g, 16.) * .4) * lit;
      outgoingLight *= 1. - .18 * (1. - lit); // paint in shade goes a touch deeper, so the panels read
    } else if (VK == 1.) { // glass: dark, mostly reflection
      float fr = .25 + .65 * pow(1. - ndv, 2.);
      outgoingLight = mix(outgoingLight * .7, skyEnv(rw, 1.) * .85, fr);
      outgoingLight += vec3(1., .96, .9) * smoothstep(.992, .998, g) * 4. * lit;
    } else if (VK == 2.) { // chrome: a mirror of bright sky over dark ground
      outgoingLight = mix(outgoingLight, skyEnv(rw, 1.) * 1.15, .75);
      outgoingLight += vec3(1., .96, .9) * smoothstep(.97, .99, g) * 3. * lit;
    } else if (VK == 3.) { // rubber: matte and a bit darker
      outgoingLight *= .82;
    }
  }`;
export function vehiclePatch(sh, paint) {
  sh.vertexShader = (paint ? '' : 'attribute float aK; varying float vK;\n') + 'varying float vLY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLY = position.y;' + (paint ? '' : ' vK = aK;'));
  sh.fragmentShader = (paint ? '' : 'varying float vK;\n') + 'varying float vLY;\n' + sh.fragmentShader;
  sh.fragmentShader = NOISE + sh.fragmentShader.replace('#include <opaque_fragment>', `{ float VK = ${paint ? '4.' : 'floor(vK + .5)'};` + VEH + '}\n#include <opaque_fragment>');
}
export function paintMat(m) {
  m.userData.paint = true;
  m.onBeforeCompile = sh => { celPatch(sh, .2); vehiclePatch(sh, true); }; m.customProgramCacheKey = () => 'paint'; m.needsUpdate = true; return m;
}
export function partsMat(m) {
  m.onBeforeCompile = sh => { celPatch(sh, .2); vehiclePatch(sh, false); }; m.customProgramCacheKey = () => 'vparts'; return m;
}

// ---------- leaves glow when the sun is behind them ----------
export const LEAF_GLOW = `
  { float bk = smoothstep(-.1, .8, -uSunV.z); float ed = pow(1. - max(dot(normalize(normal), normalize(vViewPosition)), 0.), 1.4);
    outgoingLight += diffuseColor.rgb * vec3(1.15, 1.2, .55) * bk * (.25 + .75 * ed) * .75; }`;

// ---------- moving light on the sand under the sea ----------
export function causticPatch(sh, surf) {
  sh.uniforms.uTime = G.timeU;
  sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
  sh.fragmentShader = 'varying vec3 vWP;\n' + NOISE + sh.fragmentShader.replace('#include <opaque_fragment>', `
  { float d = ${surf.toFixed(2)} - vWP.y; if (d > 0.) {
      vec2 p = vWP.xz * .55; float t = uTime * .6;
      float c1 = abs(sin(p.x + sin(p.y * 1.3 + t) * 1.4 + t)), c2 = abs(sin(p.y * 1.1 + sin(p.x * .9 - t * 1.2) * 1.3 - t * .8));
      float c = pow(1. - min(c1, c2), 6.);
      outgoingLight += vec3(.95, 1., .85) * c * .55 * smoothstep(0., .6, d) * (1. - smoothstep(3., 14., d));
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(.75, .98, 1.02), smoothstep(0., 6., d)); } }
  #include <opaque_fragment>`);
}
