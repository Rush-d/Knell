// Ready-made vehicles: Kenney's Car Kit (CC0 1.0, kenney.nl), shipped in models/.
// Each model's palette texture is baked into vertex colours at load so the whole car still draws in
// one or two calls, keeps our glossy paint / glass / chrome / rubber looks, and the main paint colour
// becomes our recolourable body (paint shop, traffic colours). Wheels stay separate so they spin.
import { THREE } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// which models each vehicle type can use, and how long the model should be (metres, nose to tail)
export const KMODELS = {
  car: { files: ['sedan', 'sedan_sports', 'hatchback_sports', 'suv', 'taxi'], len: 5.0 },
  cop: { files: ['police_car'], len: 5.4 },
  van: { files: ['van', 'delivery_van', 'ambulance'], len: 5.9 },
  truck: { files: ['truck', 'truck_flat', 'garbage_truck', 'firetruck'], len: 6.6 },
};
const KEEP_COLOUR = new Set(['taxi', 'police_car', 'ambulance', 'firetruck', 'garbage_truck', 'delivery_van']); // liveries stay as they are
const SRC = {}; // file -> { body: [{geo, paint}], wheels: [{geo, pos}], size }
export let kenneyReady = false;

function texReader(map) {
  const img = map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
  map.updateMatrix(); const M = map.matrix, v = new THREE.Vector3();
  return (u, w) => { v.set(u, w, 1).applyMatrix3(M); let px = Math.floor((v.x - Math.floor(v.x)) * c.width), py = Math.floor((v.y - Math.floor(v.y)) * c.height); if (!map.flipY) py = py; else py = c.height - 1 - py; const i = (Math.min(c.height - 1, py) * c.width + Math.min(c.width - 1, px)) * 4; return [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; };
}
const lin = x => x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4);
// a mesh of the model -> non-indexed geometry in the model's space with a per-triangle colour and a kind
function bakeMesh(m, root) {
  const read = texReader(m.material.map);
  m.updateWorldMatrix(true, false); const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(m.matrixWorld);
  // quantized (int16) attributes -> plain floats, so the geometry can be transformed and merged
  const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, g = new THREE.BufferGeometry(), v3 = new THREE.Vector3();
  for (const k of ['position', 'normal', 'uv']) { const A = src.attributes[k]; if (!A) continue; const n = A.count, it = A.itemSize, out = new Float32Array(n * it);
    for (let i = 0; i < n; i++) { out[i * it] = A.getX(i); if (it > 1) out[i * it + 1] = A.getY(i); if (it > 2) out[i * it + 2] = A.getZ(i); } // getX/Y/Z undo the quantization
    g.setAttribute(k, new THREE.BufferAttribute(out, it)); }
  g.applyMatrix4(toRoot); if (g.attributes.normal) g.normalizeNormals();
  const P = g.attributes.position, U = g.attributes.uv, n = P.count, col = new Float32Array(n * 3), srgb = new Float32Array(n * 3);
  for (let t = 0; t < n; t += 3) {
    const u = (U.getX(t) + U.getX(t + 1) + U.getX(t + 2)) / 3, w = (U.getY(t) + U.getY(t + 1) + U.getY(t + 2)) / 3, c = read(u, w);
    for (let k = 0; k < 3; k++) { srgb.set(c, (t + k) * 3); col.set([lin(c[0]), lin(c[1]), lin(c[2])], (t + k) * 3); }
  }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.userData.srgb = srgb; return g;
}
const sat = c => Math.max(...c) - Math.min(...c);
// part kinds for look.js: 1 glass, 2 chrome, 3 rubber
function kindOf(c, isWheel) {
  const l = (c[0] + c[1] + c[2]) / 3, s = sat(c);
  if (isWheel) return l < .35 ? 3 : 2;
  if (s < .08 && l < .3) return 3;                     // black trim, tyres, grille
  if (c[2] > c[0] + .04 && l > .55 && s < .35) return 1; // pale blue windows
  if (s < .06 && l > .5 && l < .85) return 2;          // light grey bumpers, chrome
  return 0;
}

export async function loadKenney(base = 'models/') {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const files = [...new Set(Object.values(KMODELS).flatMap(t => t.files))];
  await Promise.all(files.map(async f => {
    try {
      const gl = await L.loadAsync(base + f + '.glb'), root = gl.scene; root.updateMatrixWorld(true);
      const body = [], wheels = [];
      root.traverse(o => {
        if (!o.isMesh) return;
        let isWheel = false; for (let q = o; q && q !== root; q = q.parent) if (/wheel/i.test(q.name)) isWheel = q;
        if (isWheel) { // wheel geometry around its own centre
          const g = bakeMesh(o, root); g.computeBoundingBox(); const ctr = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-ctr.x, -ctr.y, -ctr.z);
          wheels.push({ geo: g, pos: ctr });
        } else body.push(bakeMesh(o, root));
      });
      const box = new THREE.Box3().setFromObject(root);
      SRC[f] = { body, wheels, box };
    } catch (e) { console.warn('kenney model failed', f, e); }
  }));
  kenneyReady = Object.keys(SRC).length > 0;
}

// split a body into paint (every shade of the biggest saturated colour) and everything else.
// The paint keeps its light/dark two-tone as a grey vertex colour that the paint colour multiplies.
const hsl = (c, o = {}) => new THREE.Color(c[0], c[1], c[2]).getHSL(o);
function splitPaint(geos, keep) {
  const area = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), H = {};
  if (!keep) for (const g of geos) { const P = g.attributes.position, S = g.userData.srgb; for (let t = 0; t < P.count; t += 3) {
    hsl([S[t * 3], S[t * 3 + 1], S[t * 3 + 2]], H); if (H.s < .3 || H.l < .15 || H.l > .9) continue; const k = Math.round(H.h * 24) % 24;
    a.fromBufferAttribute(P, t); b.fromBufferAttribute(P, t + 1); c.fromBufferAttribute(P, t + 2); area.set(k, (area.get(k) || 0) + b.sub(a).cross(c.sub(a)).length()); } }
  let best = -1, bA = 0; for (const [k, v] of area) if (v > bA) { bA = v; best = k; }
  // reference lightness: the most common shade of that hue
  const pos = [], nor = [], pc = [], oPos = [], oNor = [], oCol = [], oK = []; let refL = 0, refN = 0;
  const isPaint = S3 => { hsl(S3, H); if (best < 0 || H.s < .3 || H.l < .15 || H.l > .9) return false; const d = Math.abs(H.h * 24 - best); return Math.min(d, 24 - d) < .75; };
  for (const g of geos) { const S = g.userData.srgb; for (let t = 0; t < g.attributes.position.count; t += 3) { const S3 = [S[t * 3], S[t * 3 + 1], S[t * 3 + 2]]; if (isPaint(S3)) { refL += H.l; refN++; } } }
  refL = refN ? refL / refN : .5;
  for (const g of geos) { const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, S = g.userData.srgb;
    for (let t = 0; t < g.attributes.position.count; t += 3) {
      const S3 = [S[t * 3], S[t * 3 + 1], S[t * 3 + 2]], paint = isPaint(S3), shade = paint ? Math.pow(Math.min(1.25, H.l / refL), 2.2) : 0;
      for (let v = t; v < t + 3; v++) { const i = v * 3;
        if (paint) { pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); pc.push(shade, shade, shade); }
        else { oPos.push(P[i], P[i + 1], P[i + 2]); oNor.push(N[i], N[i + 1], N[i + 2]); oCol.push(C[i], C[i + 1], C[i + 2]); oK.push(kindOf([S[i], S[i + 1], S[i + 2]], false)); } } } }
  const mk = (p, n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; };
  const paint = pos.length ? mk(pos, nor) : null; if (paint) paint.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
  const rest = mk(oPos, oNor); rest.setAttribute('color', new THREE.Float32BufferAttribute(oCol, 3)); rest.setAttribute('aK', new THREE.Float32BufferAttribute(oK, 1));
  return { paint, rest };
}
const CACHE = {};
function prepared(f) {
  if (CACHE[f]) return CACHE[f];
  const s = SRC[f]; if (!s) return null;
  const { paint, rest } = splitPaint(s.body, KEEP_COLOUR.has(f));
  const wheels = s.wheels.map(w => { const g = w.geo.clone(); const S = g.userData.srgb = w.geo.userData.srgb; const n = g.attributes.position.count, k = new Float32Array(n); for (let i = 0; i < n; i++) k[i] = kindOf([S[i * 3], S[i * 3 + 1], S[i * 3 + 2]], true); g.setAttribute('aK', new THREE.BufferAttribute(k, 1)); return { geo: g, pos: w.pos }; });
  return (CACHE[f] = { paint, rest, wheels, box: s.box });
}

// build a vehicle from a model into `tilt`. pick: a number to choose the variant (seeded by the caller)
export function buildKenney(type, tilt, bodyMat, partsMat, pick = 0) {
  const T = KMODELS[type]; if (!T || !kenneyReady) return null;
  const avail = T.files.filter(f => SRC[f]); if (!avail.length) return null;
  const f = avail[Math.floor(pick * avail.length) % avail.length], P = prepared(f); if (!P) return null;
  const size = P.box.getSize(new THREE.Vector3()), s = T.len / size.z, y0 = -P.box.min.y * s;
  const holder = new THREE.Group(); holder.scale.setScalar(s); holder.position.y = y0; tilt.add(holder);
  if (P.paint) { bodyMat.vertexColors = true; bodyMat.needsUpdate = true; const m = new THREE.Mesh(P.paint, bodyMat); m.castShadow = true; holder.add(m); }
  const rest = new THREE.Mesh(P.rest, partsMat); rest.castShadow = true; holder.add(rest);
  const wheels = [];
  for (const w of P.wheels) { const g = new THREE.Group(); g.position.copy(w.pos).multiplyScalar(s); g.position.y += y0; g.scale.setScalar(s); g.add(new THREE.Mesh(w.geo, partsMat)); tilt.add(g); wheels.push(g); }
  // police: two flashing lamps on the roof (the light bar in the model is painted on)
  const lights = [];
  if (type === 'cop') for (const k of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.42, .16, .3), new THREE.MeshToonMaterial({ color: k < 0 ? 0xff4060 : 0x4060ff, emissive: 0 })); l.position.set(k * .38, size.y * s + y0 * 0 - .02, -.15 * s); tilt.add(l); lights.push(l); }
  const dims = { L: size.z * s / 2, W: size.x * s, roof: size.y * s };
  return { wheels, lights, seat: null, dims, model: f };
}
