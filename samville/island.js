// The island around the town: Troodos-style mountains with pine forest in the west (and a motocross
// track carved into the foothills), rolling forest hills in the north, sand dunes in the east past the
// airfield. One height function drives everything (walking, driving, flying, trees, the terrain mesh),
// so what you see is what you stand on.
import { G, THREE, mat, GRAD, clamp, lerp, bakeGroup } from './core.js';

const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// cheap smooth value noise
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), u), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}
const fbm = (x, z) => vnoise(x, z) * .55 + vnoise(x * 2.1, z * 2.1) * .28 + vnoise(x * 4.3, z * 4.3) * .17;

// ---------- the motocross track: an oval loop in the western foothills ----------
export const TRACK = { cx: -335, cz: -40, rx: 52, rz: 120, w: 6 };
export function trackAt(x, z) {
  const T = TRACK, ex = (x - T.cx) / T.rx, ez = (z - T.cz) / T.rz, e = Math.hypot(ex, ez);
  const th = Math.atan2(ez, ex), d = (e - 1) * Math.min(T.rx, T.rz) * (1 + .35 * Math.abs(Math.sin(th)));
  return { d, th };
}
// track height along the loop: rolling, whoops, and a few tabletop kickers that drop off sharply
function trackH(th) {
  let h = 6 + 3 * Math.sin(th * 2) + 1.5 * Math.sin(th * 3 + 1);
  const a = ((th % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  for (const j of [.6, 2.0, 3.4, 4.9]) { const t = (a - j) / .09; if (t > 0 && t < 1) h += 3.2 * t; else if (t >= 1 && t < 1.9) h += 3.2 * (1 - ss(1, 1.9, t)) * 0; }
  if (a > 5.4 && a < 6.1) h += .55 * Math.sin(a * 70);                                           // whoops
  return h;
}
export function terrainH(x, z) {
  if (Math.abs(x) > 1200 || Math.abs(z) > 1200) return 0; // far away = the indoor rooms (x 3000, z -3000): flat floor
  // west mountains
  let h = 0;
  const wm = ss(-250, -300, x);
  if (wm > 0) { const n = fbm(x * .012, z * .012); h = Math.max(h, wm * (6 + n * 24 + ss(-330, -440, x) * 34 * (.6 + .4 * fbm(x * .02 + 9, z * .02)))); }
  // north forest hills
  const nf = ss(-300, -335, z);
  if (nf > 0) { const n = fbm(x * .015 + 4, z * .015); h = Math.max(h, nf * (3 + n * 12 + ss(-380, -450, z) * 10)); }
  // east dunes
  const ed = ss(356, 385, x);
  if (ed > 0) h = Math.max(h, ed * (2 + 3.4 * (Math.sin(x * .06 + Math.sin(z * .021) * 2) * .5 + .5) + 2 * fbm(x * .03, z * .03)));
  // carve the track: flatten a strip to its own profile and blend the banks
  if (x < -270) {
    const { d, th } = trackAt(x, z), ad = Math.abs(d);
    if (ad < TRACK.w + 10) { const k = 1 - ss(TRACK.w, TRACK.w + 10, ad); h = lerp(h, trackH(th) + (ad > TRACK.w ? (ad - TRACK.w) * .25 : 0), k); }
  }
  // keep the town and the coast flat
  return x > -250 && x < 356 && z > -300 ? 0 : Math.max(0, h);
}
export function biomeColor(x, z, h, slope, out) {
  const grass = [.42, .78, .44], pine = [.25, .55, .33], rock = [.66, .55, .42], dry = [.78, .68, .45], sand = [.95, .84, .6], dirt = [.62, .45, .32];
  let c = grass;
  if (x > 350) c = sand;
  else if (x < -250 || z < -300) { const t = clamp((h - 4) / 24, 0, 1); c = slope > .55 ? rock : h > 30 ? dry : [lerp(grass[0], pine[0], t), lerp(grass[1], pine[1], t), lerp(grass[2], pine[2], t)]; }
  if (x < -270) { const { d } = trackAt(x, z); if (Math.abs(d) < TRACK.w) c = dirt; else if (Math.abs(d) < TRACK.w + 1.2) c = [.95, .95, .95]; }
  const v = .94 + hash(Math.floor(x * .3), Math.floor(z * .3)) * .1; out[0] = c[0] * v; out[1] = c[1] * v; out[2] = c[2] * v;
}
// ---------- build the terrain mesh, pine forests, rocks, the track's flags, and ring races ----------
export function buildIsland() {
  G.terrainH = terrainH;
  Object.assign(G.bounds, { x0: -470, x1: 470, z0: -460 });
  const X0 = -480, X1 = 480, Z0 = -470, Z1 = 236, S = 5;
  const nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
  const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const P = geo.attributes.position, col = new Float32Array(P.count * 3), c = [0, 0, 0];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), h = terrainH(x, z);
    const sl = Math.hypot(terrainH(x + 2, z) - terrainH(x - 2, z), terrainH(x, z + 2) - terrainH(x, z - 2)) / 4;
    P.setY(i, h > .05 ? (x < -265 && Math.abs(trackAt(x, z).d) < TRACK.w + .4 ? h - 1.0 : h) : -.08); biomeColor(x, z, h, sl, c); col.set(c, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD })); terrain.receiveShadow = true; G.scene.add(terrain); G.terrain = terrain;
  // pines (instanced): trunk + three stacked cones
  const pts = [];
  for (let i = 0; i < 2600 && pts.length < 700; i++) {
    const x = -470 + Math.random() * 940, z = -455 + Math.random() * 680, h = terrainH(x, z);
    const west = x < -262, north = z < -310; if (!(west || north) || h < 2) continue;
    if (x < -270 && Math.abs(trackAt(x, z).d) < TRACK.w + 5) continue;
    if (Math.random() < (h > 34 ? .3 : .85)) pts.push([x, h, z, .8 + Math.random() * .9]);
  }
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.3, .45, 3, 6), mat(0x7a5236), pts.length);
  const cone = new THREE.ConeGeometry(2.6, 4.2, 7), cones = [0, 1, 2].map(() => new THREE.InstancedMesh(cone, new THREE.MeshToonMaterial({ gradientMap: GRAD }), pts.length));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), cc = new THREE.Color();
  pts.forEach(([x, h, z, k], i) => {
    m4.compose(p.set(x, h + 1.4 * k, z), q.identity(), s.set(k, k, k)); trunk.setMatrixAt(i, m4);
    cc.setHSL(.36 + Math.random() * .04, .45, .26 + Math.random() * .08);
    for (let j = 0; j < 3; j++) { const f = 1 - j * .24; m4.compose(p.set(x, h + (3.6 + j * 2.1) * k, z), q, s.set(k * f, k * f, k * f)); cones[j].setMatrixAt(i, m4); cones[j].setColorAt(i, cc); }
    G.trees.push({ x, z, r: .9 * k, h: h + 10 * k }); G.circles?.push({ x, z, r: .6 * k });
  });
  G.scene.add(trunk, ...cones); for (const o of [trunk, ...cones]) o.userData.static = 1;
  // rocks on the high slopes
  const rocks = []; for (let i = 0; i < 260; i++) { const x = -470 + Math.random() * 220, z = -455 + Math.random() * 640, h = terrainH(x, z); if (h > 16) rocks.push([x, h, z]); }
  const rk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.6, 0), mat(0xa89580), rocks.length);
  rocks.forEach(([x, h, z], i) => { const k = .6 + Math.random() * 1.6; m4.compose(p.set(x, h + .3 * k, z), q.setFromAxisAngle(s.set(0, 1, 0), Math.random() * 6), s.set(k, k * .7, k)); rk.setMatrixAt(i, m4); }); G.scene.add(rk);
  // track dressing: checkered start arch, tyre walls and flags along the outside
  const TG = new THREE.Group(); G.scene.add(TG); const add = o => TG.add(o);
  const T = TRACK, startX = T.cx + T.rx, startZ = T.cz, sh = terrainH(startX, startZ);
  for (const s2 of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(.5, 6, .5), mat(0x2b2140)); post.position.set(startX + s2 * (T.w + 1), sh + 3, startZ); add(post); }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(T.w * 2 + 2.5, 1.2, .3), mat(0xffffff)); banner.position.set(startX, sh + 6, startZ); add(banner);
  for (let i = 0; i < 8; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, .32), mat(0x2b2140)); b.position.set(startX - T.w - .5 + i * 1.6 * 1.06 + (i % 2) * .0, sh + 6 + (i % 2 ? .3 : -.3) * 0, startZ + .02); if (i % 2) add(b); }
  const flagCols = [0xff3b4d, 0xffd23f, 0x3fb8ff, 0x2ed15a];
  for (let i = 0; i < 48; i++) {
    const th = i / 48 * Math.PI * 2, r = 1 + (T.w + 2.5) / Math.min(T.rx, T.rz), x = T.cx + Math.cos(th) * T.rx * r, z = T.cz + Math.sin(th) * T.rz * r, h = terrainH(x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.6, 5), mat(0xffffff)); pole.position.set(x, h + 1.3, z); add(pole);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(.05, .6, .9), mat(flagCols[i % 4])); fl.position.set(x, h + 2.3, z + .45); add(fl);
  }
  bakeGroup(TG);
  // ring races in the new areas (picked up by the fun layer's course system)
  const ringOn = (x, z, up, yaw) => [x, terrainH(x, z) + up, z, yaw];
  const tr = [];
  for (let i = 1; i <= 8; i++) { const th = i / 9 * Math.PI * 2, x = T.cx + Math.cos(th) * T.rx, z = T.cz + Math.sin(th) * T.rz; tr.push(ringOn(x, z, 3.5, Math.atan2(-Math.sin(th) * T.rx, Math.cos(th) * T.rz) + Math.PI / 2)); }
  G.extraCourses = [
    { name: 'Mountain Motocross', start: [startX + 4, startZ - 10], pts: tr },
    { name: 'Desert Dash', start: [372, -150], pts: [ringOn(390, -110, 4, 0), ringOn(410, -50, 5, 0), ringOn(395, 20, 4, 0), ringOn(420, 80, 6, 0), ringOn(400, 150, 4, 0), ringOn(380, 200, 4, 0)] },
    { name: 'Forest Trail', start: [-60, -305], pts: [ringOn(-40, -340, 4, Math.PI / 2), ringOn(0, -360, 5, Math.PI / 2), ringOn(60, -350, 5, Math.PI / 2), ringOn(120, -380, 6, Math.PI / 2), ringOn(180, -350, 5, Math.PI / 2)] },
  ];
  G.trackStart = { x: startX, z: startZ };
}
