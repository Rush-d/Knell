// Builds the town: a 5x5 grid of big blocks, wide roads, landmarks, a beach and a stunt park.
// Static scenery is merged per material (few draw calls) and gets one ink-outline mesh.
import { celPatch } from './core.js';
import { G, THREE, CFG, PAL, BUILD_COLORS, GRAD, rand, randi, pick, mat, inkMat, ink, rbox, sph, cyl, cone, tor, mesh, canvasTex, signTex, heightAt , contactTex } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWater, sway } from './gfx.js';
import { buildIsland } from './island.js';
import { buildSea } from './water.js';
import { Builder, WALLS, apartmentDetail, houseDetail, shopDetail, landmarkDetail } from './arch.js';
import { surfacePatch, surfaceKinds } from './look.js';

export const PITCH = 80, ROADW = 16, HALF = 32, LANE = 4, WALK_S = 29.5;
export const ROADS = [-200, -120, -40, 40, 120, 200];
export const BLOCKS = [-160, -80, 0, 80, 160];
export const TOWN = CFG.kid + 'ville';
const LOTS = [-18, 0, 18];

// ---------- static geometry batching ----------
const buckets = new Map(); const inkGeos = []; const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
function prep(geo, keepColor) { let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(keepColor ? ['color'] : [])].includes(k)) g.deleteAttribute(k); g.clearGroups(); return g; }
function put(geo, material, x, y, z, o = {}) {
  const g = prep(geo, material === VCPUT);
  E.set(o.rx || 0, o.ry || 0, o.rz || 0); Q.setFromEuler(E); M4.compose(V.set(x, y, z), Q, SC.set(o.sx || 1, o.sy || 1, o.sz || 1)); g.applyMatrix4(M4);
  if (!buckets.has(material)) buckets.set(material, []); buckets.get(material).push(g);
  if (o.ink !== false) inkGeos.push(g);
}
let VCW = null; G.detailTiles = [];
// pieces that already carry their own colours (the detailed buildings)
const VCPUT = new THREE.MeshToonMaterial({ vertexColors: true }); VCPUT.userData.vcput = true;
let GLASS = null;
function detailed(fn, ...args) {
  const b = new Builder(), g = new Builder(); fn(b, g, ...args);
  const bg = b.geo(), gg = g.geo(); if (bg) put(bg, VCPUT, 0, 0, 0, { ink: false }); if (gg) { if (!GLASS) { GLASS = new THREE.MeshToonMaterial({ color: 0x6d8db5, emissive: 0xffd27a, emissiveIntensity: 0, gradientMap: GRAD }); winMats.push(GLASS); } put(gg, GLASS, 0, 0, 0, { ink: false }); }
}
function flush() {
  // plain-coloured pieces are baked into vertex colours and merged per 120 m tile (one draw per tile, culled when off-screen);
  // textured, transparent or glowing materials keep their own meshes
  const tiles = new Map(), _b = new THREE.Vector3();
  for (const [m, list] of buckets) {
    const plain = m.isMeshToonMaterial && !m.map && !m.transparent && m.visible !== false && !m.vertexColors && !m.onBeforeCompile?.toString().includes('uTime') && !(m.emissive && m.emissive.getHex()) && !winMats.includes(m);
    const own = m.userData?.vcput;
    if (m === GLASS) { // glass: its own tiles, drawn only near the camera
      const gt = new Map(); for (const g of list) { g.computeBoundingBox(); g.boundingBox.getCenter(_b); const k = Math.floor(_b.x / 60) + ',' + Math.floor(_b.z / 60); if (!gt.has(k)) gt.set(k, []); gt.get(k).push(g); }
      for (const l of gt.values()) { const me = new THREE.Mesh(mergeGeometries(l), m); me.geometry.computeBoundingSphere(); me.castShadow = false; me.receiveShadow = true; me.userData.sh = 1; G.scene.add(me); G.detailTiles.push(me); }
      continue;
    }
    if (!plain && !own) { G.scene.add(new THREE.Mesh(mergeGeometries(list), m)); continue; }
    for (const g of list) {
      const g2 = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g2.attributes)) if (!['position', 'normal', ...(own ? ['color'] : [])].includes(k)) g2.deleteAttribute(k);
      const n = g2.attributes.position.count;
      if (!own) { const col = new Float32Array(n * 3), c = m.color; for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g2.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
      surfaceKinds(g2);
      // walls get darker where they meet the ground, like soft contact shadow
      { const P = g2.attributes.position, N = g2.attributes.normal, C = g2.attributes.color; for (let i = 0; i < n; i++) { if (Math.abs(N.getY(i)) > .5) continue; const y = P.getY(i), t = Math.min(1, Math.max(0, y / 2.6)), k = .74 + .26 * t * t * (3 - 2 * t); C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k); } } g2.computeBoundingBox(); g2.boundingBox.getCenter(_b);
      const T = own ? 60 : 120, k = (own ? 'd' : '') + Math.floor(_b.x / T) + ',' + Math.floor(_b.z / T); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(g2);
    }
  }
  if (!VCW) { VCW = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD }); VCW.onBeforeCompile = sh => { celPatch(sh); surfacePatch(sh); }; VCW.customProgramCacheKey = () => 'surf'; }
  for (const [k, list] of tiles) { const me = new THREE.Mesh(mergeGeometries(list), VCW); me.geometry.computeBoundingSphere(); G.scene.add(me); if (k[0] === 'd') { G.detailTiles.push(me); me.castShadow = false; me.userData.sh = 1; me.receiveShadow = true; } }
  if (G.outlines) for (let i = 0; i < inkGeos.length; i += 400) G.scene.add(new THREE.Mesh(mergeGeometries(inkGeos.slice(i, i + 400)), inkMat(.13)));
  buckets.clear(); inkGeos.length = 0;
}

// ---------- cartoon window texture ----------
const winMats = []; let windowTex, windowEm;
function makeWindowTex() {
  windowTex = canvasTex(128, 128, (x) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#bfe6ff'; x.strokeStyle = '#2b2140'; x.lineWidth = 7; x.beginPath(); x.roundRect(30, 22, 68, 72, 14); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(64, 24); x.lineTo(64, 92); x.moveTo(32, 58); x.lineTo(96, 58); x.lineWidth = 5; x.stroke();
    x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(38, 29, 10, 20, 5); x.fill();
    x.fillStyle = '#2b2140'; x.fillRect(24, 98, 80, 9);
  });
  windowEm = canvasTex(128, 128, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#ffcf6a'; x.beginPath(); x.roundRect(30, 22, 68, 72, 14); x.fill(); });
  for (const t of [windowTex, windowEm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
}
function wallMat(color) {
  let m = winMats.find(m => m.userData.c === color);
  if (!m) { m = new THREE.MeshToonMaterial({ color, map: windowTex, emissiveMap: windowEm, emissive: 0xffffff, emissiveIntensity: 0, gradientMap: GRAD }); m.userData.c = color; winMats.push(m); }
  return m;
}
export function setNight(n) { for (const m of winMats) m.emissiveIntensity = n * 1.9; G.lampMat.emissiveIntensity = .3 + n * 3; }

function building(x, z, w, d, h, color, o = {}) {
  const geo = rbox(w, h, d, .9).clone();
  const uv = geo.attributes.uv, nrm = geo.attributes.normal, tile = o.tile || 4.4;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
    if (ny > .6) uv.setXY(i, .05, .05);
    else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round((nx > .5 ? d : w) / tile)), uv.getY(i) * Math.max(1, Math.round(h / tile)));
  }
  put(geo, mat(color), x, h / 2, z, { rz: o.lean || 0 });
  if (!o.plain) detailed(landmarkDetail, x, z, w, d, h, color);
  G.colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, top: h + (o.roof ?? .8) });
}
function sign(text, x, y, z, rotY, w = 6, bg = '#ffffff', fg = '#2b2140') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: signTex(text, bg, fg), transparent: true }));
  m.position.set(x, y, z); m.rotation.y = rotY; G.scene.add(m); return m;
}
// facing helper: returns [fx, fz] unit vector towards the street for a lot offset
const faceOf = (ox, oz) => oz !== 0 ? [0, Math.sign(oz)] : [Math.sign(ox) || 1, 0];

const treeList = [], palmList = [];
function tree(x, z, s = 1, kind = null) { treeList.push({ x, z, s, kind: kind ?? (Math.random() < .2 ? 1 : 0) }); G.trees.push({ x, z, r: 2.2 * s, h: 6 * s }); G.circles.push({ x, z, r: .55 * s, h: 3 }); }
function palm(x, z, s = 1) { palmList.push({ x, z, s, r: rand(0, 6) }); G.trees.push({ x, z, r: 2 * s, h: 8 * s }); G.circles.push({ x, z, r: .45 * s, h: 3 }); }
const flowerPts = [];
function flowers(x, z, r, n = 9) { for (let i = 0; i < n; i++) flowerPts.push([x + rand(-r, r), z + rand(-r, r)]); }

export function buildWorld() {
  const S = G.scene; makeWindowTex(); G.trees = [];
  // ground
  const ground = mesh(new THREE.PlaneGeometry(1400, 938), mat(PAL.grass), 0, -.02, -231, S); ground.rotation.x = -Math.PI / 2;
  // roads (one merged mesh) + markings
  const roadM = mat(PAL.road);
  for (const r of ROADS) { put(new THREE.PlaneGeometry(ROADW, 416), roadM, r, .01, 0, { rx: -Math.PI / 2, ink: false }); put(new THREE.PlaneGeometry(416, ROADW), roadM, 0, .012, r, { rx: -Math.PI / 2, ink: false }); }
  const dashes = [], edges = [], zebra = [];
  for (const r of ROADS) for (let s = -206; s < 206; s += 7) { if (ROADS.some(q => Math.abs(s + 3.5 - q) < 10)) continue; dashes.push([r, s + 3.5, 0], [s + 3.5, r, 1]); }
  for (const a of ROADS) for (const b of ROADS) for (const [dx, dz, rot] of [[0, -11, 1], [0, 11, 1], [-11, 0, 0], [11, 0, 0]]) for (let k = -3; k <= 3; k++) zebra.push([a + dx + (rot ? k * 2 : 0), b + dz + (rot ? 0 : k * 2), rot]);
  const inst = (geo, material, list, y) => { const m = new THREE.InstancedMesh(geo, material, list.length); list.forEach((d, i) => { Q.setFromAxisAngle(V.set(0, 1, 0), d[2] ? Math.PI / 2 : 0); M4.compose(V.set(d[0], y, d[1]), Q, SC.set(1, 1, 1)); m.setMatrixAt(i, M4); }); S.add(m); return m; };
  inst(new THREE.BoxGeometry(.5, .02, 3.6), mat(0xffd84a), dashes, .03);
  inst(new THREE.BoxGeometry(5, .02, 1), mat(0xffffff), zebra, .028);
  // blocks
  G.lampMat = new THREE.MeshToonMaterial({ color: 0xfff1b8, emissive: 0xffd36a, emissiveIntensity: 0, gradientMap: GRAD });
  const lampPos = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const cx = i * PITCH, cz = j * PITCH, key = i + ',' + j;
    put(rbox(HALF * 2, .3, HALF * 2, .15), mat(PAL.walk), cx, 0, cz, { ink: false });
    // curb ring
    for (const s of [-1, 1]) { put(new THREE.BoxGeometry(HALF * 2, .34, .5), mat(0xd9cfe6), cx, .02, cz + s * (HALF - .25), { ink: false }); put(new THREE.BoxGeometry(.5, .34, HALF * 2), mat(0xd9cfe6), cx + s * (HALF - .25), .02, cz, { ink: false }); }
    for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) lampPos.push([cx + a * 30, cz + b * 30]);
    if (key === '0,0') park(cx, cz);
    else if (key === '-1,1') tennis(cx, cz);
    else if (key === '1,-1') pizza(cx, cz);
    else if (key === '0,-2') chapel(cx, cz);
    else if (key === '-2,0') police(cx, cz);
    else if (key === '1,1') garage(cx, cz);
    else townBlock(cx, cz);
  }
  // lamps (instanced, outlined)
  const poles = new THREE.InstancedMesh(cyl(.16, .22, 6, 8), mat(0x5b4f7a), lampPos.length);
  const bulbs = new THREE.InstancedMesh(sph(.6, 12), G.lampMat, lampPos.length);
  const bulbInk = new THREE.InstancedMesh(sph(.6, 12), inkMat(.1), lampPos.length);
  lampPos.forEach((p, i) => { M4.compose(V.set(p[0], 3, p[1]), Q.identity(), SC.set(1, 1, 1)); poles.setMatrixAt(i, M4); M4.compose(V.set(p[0], 6.3, p[1]), Q, SC); bulbs.setMatrixAt(i, M4); bulbInk.setMatrixAt(i, M4); G.circles.push({ x: p[0], z: p[1], r: .25, h: 6 }); });
  S.add(poles, bulbs, bulbInk);

  beach(); stuntPark(); countryside();
  carWash(-120, -80);
  airfield(); helipad(-150, 222); buildIsland(); buildSea();
  ramps();
  flush();
  trees();
  G.scene.traverse(o => { if (o.isInstancedMesh && o.parent === G.scene && !o.userData.dyn) o.userData.static = 1; });
  clouds(); coins();
}

// ---------- town blocks ----------
const SHOPS = [['Toy Shop', '#ff7eb6'], ['Bakery', '#ffc93c'], ['Ice Cream', '#7be0ff'], ['Comics', '#9b8cff'], ['Pet Shop', '#2ed1a8'], ['Sweets', '#ff9f5a'], ['Bikes', '#4dabf7'], ['Books', '#ff6b5b']];
function townBlock(cx, cz) {
  for (const ox of LOTS) for (const oz of LOTS) {
    const x = cx + ox, z = cz + oz;
    if (ox === 0 && oz === 0) { tree(x - 3, z - 2, 1.3); tree(x + 4, z + 3, 1.1); flowers(x, z, 5); continue; }
    const r = Math.random();
    if (r < .08) { tree(x + rand(-3, 3), z + rand(-3, 3), 1.4); flowers(x, z, 4); continue; }
    if (r < .5) house(x, z, ox, oz);
    else if (r < .68 && (ox === 0 || oz === 0)) shop(x, z, ox, oz);
    else apartment(x, z, ox, oz);
  }
  const C = [[-27.5, -27.5], [27.5, 27.5], [-27.5, 27.5], [27.5, -27.5]];
  const [a, b] = pick(C); G.spawnProps.push(['hydrant', cx + a, cz + b]);
  const [c, d] = pick(C); G.spawnProps.push(['bin', cx + c, cz + d * .92]);
  G.spawnProps.push(['bench', cx + rand(-15, 15), cz + pick([-28.5, 28.5])]);
  if (Math.random() < .6) G.spawnProps.push(['mailbox', cx + pick([-28.5, 28.5]), cz + rand(-15, 15)]);
}
function apartment(x, z, ox, oz) {
  const w = rand(13, 15.5), d = rand(13, 15.5), h = pick([12, 16, 16, 20, 24, 28]), c = pick(BUILD_COLORS), wall = pick(WALLS);
  building(x, z, w, d, h, wall, { plain: true });
  put(rbox(w + .6, 1, d + .6, .4), mat(0xfffaf0), x, h + .3, z);
  const [fx, fz] = faceOf(ox, oz);
  detailed(apartmentDetail, x, z, w, d, h, wall, fx, fz, ox, oz);
  G.doors.push({ x: x + fx * (w / 2 + 2.5), z: z + fz * (d / 2 + 2.5), fx, fz, theme: 'apartment', c });
}
function house(x, z, ox, oz) {
  const w = rand(11, 13), d = rand(10, 12), h = rand(7.6, 8.8), c = pick(BUILD_COLORS), lean = 0;
  const wall = pick(WALLS); building(x, z, w, d, h, wall, { tile: 4.4, lean: 0, roof: 2.3, plain: true });
  const roofC = pick([0xd9643f, 0xc95a3a, 0xe07a4a, 0xb85a48, 0xd9643f, 0x5b7fb8]);
  const R = Math.max(w, d) * .8;
  put(cone(R, 5, 4), mat(roofC), x, h + 2.3, z, { ry: Math.PI / 4, sx: w / Math.max(w, d) * 1.12, sz: d / Math.max(w, d) * 1.12 });
  put(rbox(w + .5, .3, d + .5, .1), mat(0xfffaf0), x, h + .1, z);
  put(rbox(1.2, 3, 1.2, .3), mat(0xe8d3b0), x + w * .25, h + 3.2, z - d * .15); put(rbox(1.5, .3, 1.5, .1), mat(0xb85a48), x + w * .25, h + 4.8, z - d * .15);
  const [fx, fz] = faceOf(ox, oz);
  detailed(houseDetail, x, z, w, d, h, wall, fx, fz, ox, oz);
  G.doors.push({ x: x + fx * (w / 2 + 2.6), z: z + fz * (d / 2 + 2.6), fx, fz, theme: 'home', c });
  if (Math.random() < .6) flowers(x + fx * (w / 2 + 2) + (fz ? rand(-3, 3) : 0), z + fz * (d / 2 + 2) + (fx ? rand(-3, 3) : 0), 1.2, 8);
}
function shop(x, z, ox, oz) {
  const w = 15, d = 12, h = 8, c = pick(BUILD_COLORS), [name, col] = pick(SHOPS);
  const [fx, fz] = faceOf(ox, oz); const W = fz ? w : d, D = fz ? d : w;
  const wall = pick(WALLS); building(x, z, W, D, h, wall, { plain: true });
  put(rbox(W + .6, 1, D + .6, .4), mat(0xfffaf0), x, h + .3, z);
  const ry = fz ? (fz > 0 ? 0 : Math.PI) : (fx > 0 ? Math.PI / 2 : -Math.PI / 2);
  detailed(shopDetail, x, z, W, D, h, wall, fx, fz, col);
  sign(name, x + fx * (W / 2 + .3), 5.3, z + fz * (D / 2 + .3), ry, 7, col, '#ffffff');
  G.doors.push({ x: x + fx * (W / 2 + 2.8), z: z + fz * (D / 2 + 2.8), fx, fz, theme: 'shop', name, col, c });
}

// ---------- landmarks ----------
function park(cx, cz) {
  put(rbox(58, .4, 58, .2), mat(PAL.grass2), cx, .02, cz, { ink: false });
  const pond = mesh(new THREE.CircleGeometry(11, 48, 0, Math.PI * 2), makeWater(-1e5), cx + 6, .22, cz + 8, G.scene); pond.rotation.x = -Math.PI / 2; pond.geometry = new THREE.CircleGeometry(11, 48); pond.userData.noCast = true;
  put(tor(11.2, .6), mat(0xfff4e0), cx + 6, .3, cz + 8, { rx: Math.PI / 2 });
  G.spots.pond = { x: cx + 6, z: cz + 8, r: 10.6 };
  for (const [a, b] of [[-20, -20], [20, -20], [-20, 20], [22, 22], [-22, 0], [0, -22]]) tree(cx + a, cz + b, rand(1.3, 1.7), Math.random() < .35 ? 1 : 0);
  flowers(cx - 16, cz + 10, 4); flowers(cx + 18, cz - 10, 3);
  // fountain-style statue of the kid's pet? keep it a big star
  put(cyl(2, 2.4, 1.2, 16), mat(0xfff4e0), cx - 10, .6, cz - 8); put(sph(1.6, 16), mat(PAL.gold), cx - 10, 2.8, cz - 8);
  G.circles.push({ x: cx - 10, z: cz - 8, r: 2.4, h: 3 });
  // slide
  put(rbox(1.2, 5, 1.2, .3), mat(0xff6b5b), cx + 14, 2.5, cz - 14); put(rbox(2.2, .4, 9, .2), mat(0xffc93c), cx + 14, 2.6, cz - 9.6, { rx: -.55 });
  G.circles.push({ x: cx + 14, z: cz - 14, r: 1, h: 5 });
  sign(TOWN + ' Park', cx, 3.4, cz - 31, Math.PI, 9, '#2ed1a8', '#ffffff');
  put(rbox(.5, 3, .5, .2), mat(0x9a5b3c), cx - 3.5, 1.5, cz - 31); put(rbox(.5, 3, .5, .2), mat(0x9a5b3c), cx + 3.5, 1.5, cz - 31);
  G.spots.park = { x: cx, z: cz };
  for (let i = 0; i < 3; i++) G.spawnProps.push(['ball', cx + rand(-20, -6), cz + rand(-5, 20)]);
  G.spawnProps.push(['bench', cx - 6, cz - 20], ['bench', cx + 20, cz + 2]);
}
function tennis(cx, cz) {
  put(rbox(30, .3, 50, .15), mat(0x4dabf7), cx, .05, cz, { ink: false });
  put(rbox(18, .34, 38, .1), mat(0x2ed1a8), cx, .06, cz, { ink: false });
  const L = mat(0xffffff);
  const line = (x, z, w, d) => put(new THREE.BoxGeometry(w, .04, d), L, cx + x, .25, cz + z, { ink: false });
  line(-8.8, 0, .25, 38); line(8.8, 0, .25, 38); line(0, -19, 18, .25); line(0, 19, 18, .25); line(0, 0, .2, 20); line(0, -10, 18, .2); line(0, 10, 18, .2);
  put(new THREE.BoxGeometry(18.6, 1.4, .1), mat(0xffffff, { transparent: true, opacity: .6 }), cx, .9, cz, { ink: false });
  put(new THREE.BoxGeometry(18.6, .2, .2), mat(0xffffff), cx, 1.6, cz);
  for (const s of [-1, 1]) put(cyl(.18, .18, 1.8, 8), mat(PAL.dark), cx + s * 9.4, .9, cz);
  sign('Tennis Club', cx + 15.1, 3, cz - 20, Math.PI / 2, 7, '#ffc93c');
  G.spots.tennis = { x: cx, z: cz, w: 10, d: 20 };
  tree(cx - 24, cz - 24, 1.4); tree(cx + 24, cz + 24, 1.3); tree(cx - 24, cz + 24, 1.2); tree(cx + 24, cz - 24, 1.2);
}
function pizza(cx, cz) {
  const bz = cz + 16;
  building(cx, bz, 24, 20, 10, 0xff9f5a);
  put(rbox(24.6, 1, 20.6, .4), mat(0xfff4e0), cx, 10.3, bz);
  const pz = new THREE.Group(); pz.position.set(cx, 15, bz); G.scene.add(pz);
  const crust = mesh(cyl(4.5, 4.5, .8, 40), mat(0xf5b94e), 0, 0, 0, pz); ink(crust, .12); crust.rotation.x = Math.PI / 2;
  const sauce = mesh(cyl(3.9, 3.9, .9, 40), mat(0xff5b4a), 0, 0, 0, pz); sauce.rotation.x = Math.PI / 2;
  for (let i = 0; i < 7; i++) { const a = i * .9, r = i ? 2.2 : 0; const p = mesh(cyl(.6, .6, 1, 14), mat(0xc4373b), Math.cos(a) * r, Math.sin(a) * r, 0, pz); p.rotation.x = Math.PI / 2; }
  G.pizzaSign = pz;
  sign(CFG.kid + "'s Pizza", cx, 7.5, bz + 10.1, 0, 13, '#ff6b5b', '#ffffff');
  put(rbox(4, 4.2, .5, .3), mat(0xffffff), cx, 2.1, bz + 10.05);
  put(rbox(24, .5, 3.4, .2), mat(0xff7eb6), cx, 5, bz + 11.6, { rx: .25 });
  G.spots.pizza = { x: cx, z: cz + 29.5 }; G.doors.push({ x: cx, z: bz + 12.6, fx: 0, fz: 1, theme: 'pizza', c: 0xff9f5a, noTaxi: 1 });
  put(rbox(4.5, 1.4, 2, .3), mat(0x9a5b3c), cx + 14, .7, cz + 29); G.circles.push({ x: cx + 14, z: cz + 29, r: 1.8, h: 1.4 });
  for (let i = 0; i < 5; i++) G.spawnProps.push(['melon', cx + 12.2 + i * .9, cz + 29, 1.85]);
  for (let i = 0; i < 4; i++) G.spawnProps.push(['orange', cx + 12.6 + i * .9, cz + 29.6, 1.6]);
  for (let i = 0; i < 4; i++) G.spawnProps.push(['crate', cx - 13 + (i % 2) * 1.2, cz + 29.5, .6 + (i > 1 ? 1.2 : 0)]);
  house(cx - 18, cz - 18, -18, -18); house(cx + 18, cz - 18, 18, -18); house(cx, cz - 18, 0, -18);
}
function chapel(cx, cz) {
  const bz = cz + 14;
  building(cx, bz, 16, 20, 10, 0xfff0f6);
  put(cone(13, 7, 4), mat(0x9b8cff), cx, 13.4, bz, { ry: Math.PI / 4, sx: .72 });
  put(rbox(4.5, 9, 4.5, .6), mat(0xfff0f6), cx, 14, bz + 7); put(cone(3.4, 5, 4), mat(0xff7eb6), cx, 21, bz + 7, { ry: Math.PI / 4 });
  const h = new THREE.Shape(); h.moveTo(0, -1); h.bezierCurveTo(-2, .5, -1, 2, 0, 1); h.bezierCurveTo(1, 2, 2, .5, 0, -1);
  const hm = mesh(new THREE.ExtrudeGeometry(h, { depth: .5, bevelEnabled: true, bevelSize: .2, bevelThickness: .2, bevelSegments: 3 }), mat(0xff4f8b), cx, 7.4, bz + 10.2, G.scene); hm.scale.setScalar(1.3); ink(hm, .08); G.heart = hm;
  put(rbox(3.6, 4.8, .5, .4), mat(0x9b8cff), cx, 2.4, bz + 10.05);
  sign('Wedding Chapel', cx, 11, bz + 10.4, 0, 8, '#ffd6e6');
  G.spots.chapel = { x: cx, z: cz + 29.5 }; G.doors.push({ x: cx, z: bz + 12.6, fx: 0, fz: 1, theme: 'chapel', c: 0xfff0f6, noTaxi: 1 });
  house(cx - 18, cz - 18, -18, -18); house(cx + 18, cz - 18, 18, -18); tree(cx - 18, cz + 18, 1.4); tree(cx + 18, cz + 18, 1.4, 1);
}
function police(cx, cz) {
  const bx = cx + 14;
  building(bx, cz, 20, 26, 11, 0x5b8cff);
  put(rbox(20.6, 1, 26.6, .4), mat(0xeef3ff), bx, 11.3, cz);
  sign('Police', bx + 10.1, 8, cz, Math.PI / 2, 9, '#2b5bd6', '#ffffff');
  const l1 = mesh(sph(.9, 12), mat(0xff4f6b, { emissive: 0xff2050 }), bx, 12.8, cz - 3, G.scene), l2 = mesh(sph(.9, 12), mat(0x4f8bff, { emissive: 0x2050ff }), bx, 12.8, cz + 3, G.scene); ink(l1, .1); ink(l2, .1);
  G.spots.police = { x: cx + 40, z: cz }; G.doors.push({ x: bx + 12.6, z: cz, fx: 1, fz: 0, theme: 'police', c: 0x5b8cff, noTaxi: 1 }); put(rbox(.5, 4, 3.6, .3), mat(0xeef3ff), bx + 10.1, 2, cz);
  house(cx - 18, cz - 18, -18, -18); house(cx - 18, cz + 18, -18, 18); house(cx - 18, cz, -18, 0);
  for (let i = 0; i < 6; i++) G.spawnProps.push(['cone', cx + 27, cz - 12 + i * 2]);
}
function garage(cx, cz) {
  const bz = cz - 14;
  building(cx, bz, 26, 18, 10, 0x2ed1a8);
  put(rbox(26.6, 1, 18.6, .4), mat(0xeafff8), cx, 10.3, bz);
  put(rbox(14, 7, .5, .4), mat(0xfff0c8), cx, 3.5, bz - 9.05);
  for (let i = 0; i < 5; i++) put(rbox(13.6, .14, .5, .05), mat(0xd9c7a0), cx, .9 + i * 1.3, bz - 9.4, { ink: false });
  sign(CFG.kid + "'s Garage", cx, 8.6, bz - 9.3, Math.PI, 12, '#ffc93c');
  G.spots.garage = { x: cx, z: cz - 29.5 }; G.doors.push({ x: cx, z: bz - 11.8, fx: 0, fz: -1, theme: 'garage', c: 0x2ed1a8, noTaxi: 1, wide: 1 });
  for (let i = 0; i < 5; i++) G.spawnProps.push(['tire', cx + 12 + rand(-.5, .5), cz - 27 + i * .3, .3 + i * .45]);
  house(cx - 18, cz + 18, -18, 18); house(cx + 18, cz + 18, 18, 18); house(cx, cz + 18, 0, 18);
}
function carWash(x, z) {
  const c = mat(0xff7eb6);
  for (const s of [-1, 1]) { put(rbox(1.4, 8, 4, .6), c, x + s * 9.4, 4, z); G.colliders.push({ x0: x + s * 9.4 - .7, x1: x + s * 9.4 + .7, z0: z - 2, z1: z + 2, h: 8 }); }
  put(rbox(20.4, 2, 4.4, .8), c, x, 8.6, z);
  sign('Bubble Wash', x, 8.6, z + 2.25, 0, 10, '#ffffff', '#ff4f8b'); sign('Bubble Wash', x, 8.6, z - 2.25, Math.PI, 10, '#ffffff', '#ff4f8b');
  G.brushes = [];
  for (const s of [-1, 1]) { const b = mesh(cyl(1.3, 1.3, 5.5, 16), mat(s > 0 ? 0x7be0ff : 0xb9a7ff), x + s * 6.6, 4.4, z, G.scene); ink(b, .1); G.brushes.push(b); }
  for (let i = 0; i < 12; i++) put(sph(rand(.4, .9), 12), mat(0xffffff), x + rand(-8, 8), 10 + rand(0, 1.4), z + rand(-1.5, 1.5));
  G.spots.wash = { x, z, w: 8, d: 2.8 };
}

// ---------- outside town ----------
function beach() {
  G.seaZ = 238;
  put(new THREE.PlaneGeometry(960, 32), mat(PAL.sand), 0, .01, 223, { rx: -Math.PI / 2, ink: false });
  const sea = mesh(new THREE.PlaneGeometry(1400, 600, 160, 70), makeWater(238), 0, -.25, 540, G.scene); sea.rotation.x = -Math.PI / 2; sea.userData.noCast = true;
  G.sea = sea;
  // foam strip
  put(new THREE.PlaneGeometry(1400, 2), mat(0xffffff), 0, .07, G.seaZ + 1, { rx: -Math.PI / 2, ink: false });
  for (let i = 0; i < 18; i++) palm(rand(-230, 230), rand(214, 232), rand(1, 1.4));
  const umb = [0xff6b5b, 0xffc93c, 0x4dabf7, 0xff7eb6, 0x2ed1a8];
  for (let i = 0; i < 10; i++) { const x = rand(-200, 200), z = rand(222, 234); put(cyl(.12, .12, 4, 6), mat(0xffffff), x, 2, z); put(cone(3, 1.4, 10), mat(pick(umb)), x, 4.4, z); put(rbox(1.6, .2, 3.4, .1), mat(pick(umb)), x + 2, .15, z + 1); }
  for (let i = 0; i < 4; i++) G.spawnProps.push(['ball', rand(-150, 150), rand(222, 234)]);
  G.spots.beach = { x: 0, z: 226 };
  sign(TOWN + ' Beach', 0, 3.4, 213, Math.PI, 10, '#ffc93c');
  put(rbox(.5, 3, .5, .2), mat(0x9a5b3c), -4, 1.5, 213); put(rbox(.5, 3, .5, .2), mat(0x9a5b3c), 4, 1.5, 213);
}
function stuntPark() {
  const z0 = -246;
  put(rbox(300, .3, 60, .2), mat(0xc9b8ff), 0, .01, z0, { ink: false });
  sign('Stunt Park', 0, 4.4, -212.5, 0, 11, '#ff4f8b', '#ffffff');
  put(rbox(.6, 4, .6, .2), mat(PAL.dark), -5, 2, -212.5); put(rbox(.6, 4, .6, .2), mat(PAL.dark), 5, 2, -212.5);
  for (let i = 0; i < 14; i++) G.spawnProps.push(['cone', rand(-130, 130), z0 + rand(-24, 24)]);
  for (let i = 0; i < 8; i++) G.spawnProps.push(['crate', -100 + i * 1.3, z0 + 18, .7]);
  for (let i = 0; i < 6; i++) G.spawnProps.push(['crate', -100 + i * 1.3 + .6, z0 + 18, 2]);
  put(rbox(50, .25, 9, .1), mat(0xffb35c), 118, .1, -268, { ink: false });
  for (const s of [-1, 1]) put(rbox(50, .6, .6, .2), mat(0xff4f8b), 118, .3, -268 + s * 4.8);
  sign('Bowling', 118, 3.6, -273.5, 0, 8, '#9b6bff', '#ffffff');
  G.spots.stunt = { x: 0, z: z0 };
}
// ---------- airfield east of town: runway, hangar, tower, windsock, helipad ----------
function helipad(x, z) {
  // keep the pad clear: no palm or tree where the rotor and the chase camera go
  const clear = (l, r) => { for (let i = l.length - 1; i >= 0; i--) if (Math.hypot(l[i].x - x, l[i].z - z) < r) l.splice(i, 1); };
  clear(palmList, 11); clear(treeList, 11); clear(G.trees, 11); for (let i = G.circles.length - 1; i >= 0; i--) { const c = G.circles[i]; if (c.h === 3 && c.r < .6 && Math.hypot(c.x - x, c.z - z) < 11) G.circles.splice(i, 1); }
  put(cyl(7, 7, .16, 32), mat(0x6b6478), x, .05, z, { ink: false });
  put(new THREE.TorusGeometry(6, .22, 6, 40), mat(0xffd23f), x, .14, z, { rx: Math.PI / 2, ink: false });
  for (const [dx, w, d] of [[-1.6, .6, 5], [1.6, .6, 5], [0, 2.6, .6]]) put(new THREE.BoxGeometry(w, .04, d), mat(0xffffff), x + dx, .15, z, { ink: false });
}
function airfield() {
  const X = 300, asphalt = mat(0x5b5668);
  put(new THREE.PlaneGeometry(26, 320), asphalt, X, .02, 0, { rx: -Math.PI / 2, ink: false });
  put(new THREE.PlaneGeometry(84, 14), mat(PAL.road), 248, .015, -40, { rx: -Math.PI / 2, ink: false });
  put(new THREE.PlaneGeometry(30, 14), asphalt, 318, .021, -60, { rx: -Math.PI / 2, ink: false });
  for (let z = -140; z <= 140; z += 14) put(new THREE.BoxGeometry(.7, .03, 6), mat(0xffffff), X, .04, z, { ink: false });
  for (const s of [-1, 1]) { for (let i = -4; i <= 4; i++) put(new THREE.BoxGeometry(1.2, .03, 10), mat(0xffffff), X + i * 2.6, .04, s * 150, { ink: false }); put(new THREE.BoxGeometry(.4, .03, 300), mat(0xffd23f), X + s * 12.4, .04, 0, { ink: false }); }
  for (let z = -150; z <= 150; z += 15) for (const s of [-1, 1]) put(sph(.3, 8), mat(0xff9f5a, { emissive: 0x803000 }), X + s * 13.4, .2, z, { ink: false });
  // hangar
  const hx = 336, hz = -60;
  put(rbox(26, 9, 30, .4), mat(0xe8e2d6), hx, 4.5, hz);
  put(new THREE.CylinderGeometry(13.2, 13.2, 30.4, 24, 1, false, 0, Math.PI), mat(0x7aa0c8), hx, 9, hz, { ry: Math.PI / 2, rz: Math.PI / 2, ink: false });
  put(new THREE.BoxGeometry(.3, 7.6, 20), mat(0x4a4658), hx - 13.05, 3.8, hz, { ink: false });
  for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(.32, 7.4, .2), mat(0x8a8494), hx - 13.1, 3.8, hz - 9 + i * 3.6, { ink: false });
  G.colliders.push({ x0: hx - 13, x1: hx + 13, z0: hz - 15, z1: hz + 15, h: 9, top: 22 });
  sign('Samville Airfield', hx - 13.3, 12, hz, -Math.PI / 2, 12, '#4dabf7', '#ffffff');
  // control tower
  const tx = 330, tz = 40;
  put(cyl(2.4, 3, 16, 16), mat(0xfaf6ee), tx, 8, tz); put(cyl(4.2, 3.6, 3.6, 16), mat(0x6d8db5), tx, 17.8, tz); put(cyl(4.6, 4.6, .5, 16), mat(0xfaf6ee), tx, 19.8, tz);
  put(cyl(.15, .15, 3, 6), mat(0x8a8a96), tx, 21.5, tz); put(sph(.4, 8), mat(0xff3b4d, { emissive: 0x800000 }), tx, 23, tz);
  G.colliders.push({ x0: tx - 3, x1: tx + 3, z0: tz - 3, z1: tz + 3, h: 20, top: 20.2 });
  // windsock
  put(cyl(.12, .12, 7, 6), mat(0xfaf6ee), 285, 3.5, 70); put(new THREE.ConeGeometry(.8, 3.4, 12, 1, true), mat(0xff8a3d), 286.6, 6.6, 70, { rz: Math.PI / 2, ink: false });
  helipad(322, 92);
  for (let i = 0; i < 10; i++) put(new THREE.BoxGeometry(.3, 1.4, .3), mat(0xffffff), 268 + i * 3, .7, -165, { ink: false });
}
function countryside() {
  for (let i = 0; i < 70; i++) { const side = pick([-1, 1]), z = rand(-280, 205); if (side > 0 && Math.abs(z + 40) < 12) continue; tree(side * rand(212, 240), z, rand(1.4, 2.2)); }
  for (let i = 0; i < 26; i++) tree(rand(-230, 230), rand(-288, -279), rand(1.4, 2));
  const hillCols = [0x63c96a, 0x86d65c, 0x52c48f];
  for (let i = 0; i < 0; i++) { const a = i / 30 * Math.PI * 2; if (Math.sin(a) > .55 || Math.cos(a) > .3) continue; const r = rand(380, 460); put(sph(rand(50, 85), 14), mat(pick(hillCols)), Math.cos(a) * r, -rand(14, 26), Math.sin(a) * r, { sy: .55, ink: false }); }
}

function ramps() {
  const list = [
    { x: 40, z: 0, dx: 0, dz: 1, l: 13, w: 9, h: 3.2 }, { x: 0, z: 120, dx: 1, dz: 0, l: 13, w: 9, h: 3.2 },
    { x: -120, z: 80, dx: 0, dz: -1, l: 13, w: 9, h: 3.2 }, { x: 160, z: -120, dx: 1, dz: 0, l: 13, w: 9, h: 3.2 },
    { x: -40, z: -160, dx: 0, dz: 1, l: 13, w: 9, h: 3.2 }, { x: 200, z: 80, dx: 0, dz: -1, l: 20, w: 10, h: 6 },
    { x: -200, z: -40, dx: 0, dz: 1, l: 20, w: 10, h: 6 },
    // stunt park
    { x: -90, z: -238, dx: 1, dz: 0, l: 22, w: 12, h: 7 }, { x: -20, z: -252, dx: 1, dz: 0, l: 16, w: 10, h: 4.5 }, { x: 40, z: -238, dx: 1, dz: 0, l: 26, w: 12, h: 9 },
    { x: 110, z: -250, dx: -1, dz: 0, l: 18, w: 10, h: 5.5 }, { x: 0, z: -228, dx: -1, dz: 0, l: 14, w: 9, h: 3.5 },
  ];
  for (const r of list) {
    const s = new THREE.Shape(); s.moveTo(-r.l / 2, 0); s.lineTo(r.l / 2, 0); s.lineTo(r.l / 2, r.h); s.lineTo(-r.l / 2, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: r.w, bevelEnabled: true, bevelThickness: .25, bevelSize: .25, bevelSegments: 2 }); geo.translate(0, 0, -r.w / 2);
    put(geo, mat(0xffc93c), r.x, 0, r.z, { ry: Math.atan2(-r.dz, r.dx) });
    put(new THREE.BoxGeometry(.6, r.h, r.w + .2), mat(0xff4f8b), r.x + r.dx * (r.l / 2 - .3), r.h / 2, r.z + r.dz * (r.l / 2 - .3), { ry: Math.atan2(-r.dz, r.dx) });
    G.ramps.push(r);
  }
}

function trees() {
  const n = treeList.length;
  const trunks = new THREE.InstancedMesh(cyl(.38, .52, 3.4, 8), mat(0x9a5b3c), n);
  const blob = sph(2.1, 8);
  const tops = new THREE.InstancedMesh(blob, sway(new THREE.MeshToonMaterial({ gradientMap: GRAD })), n);
  const tops2 = new THREE.InstancedMesh(blob, sway(new THREE.MeshToonMaterial({ gradientMap: GRAD })), n);
  const swInk = () => { const m = new THREE.MeshBasicMaterial({ color: PAL.ink, side: THREE.BackSide }); m.visible = G.outlines ?? false; const b = m; sway(b); const prev = b.onBeforeCompile; b.onBeforeCompile = sh => { prev(sh); sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .14;'); }; return b; };
  const ink1 = new THREE.InstancedMesh(blob, swInk(), n), ink2 = new THREE.InstancedMesh(blob, swInk(), n), inkT = new THREE.InstancedMesh(cyl(.38, .52, 3.4, 8), inkMat(.1), n);
  const C = new THREE.Color(), greens = [0x5fd068, 0x48c26a, 0x7bdc5c, 0x3fbf8f], pinks = [0xff8fc4, 0xffa3d4];
  treeList.forEach((t, i) => {
    M4.compose(V.set(t.x, 1.7 * t.s, t.z), Q.identity(), SC.set(t.s, t.s, t.s)); trunks.setMatrixAt(i, M4); inkT.setMatrixAt(i, M4);
    M4.compose(V.set(t.x, 4.4 * t.s, t.z), Q, SC.set(t.s, t.s * .9, t.s)); tops.setMatrixAt(i, M4); ink1.setMatrixAt(i, M4);
    M4.compose(V.set(t.x + .9 * t.s, 5.8 * t.s, t.z - .5 * t.s), Q, SC.set(t.s * .62, t.s * .6, t.s * .62)); tops2.setMatrixAt(i, M4); ink2.setMatrixAt(i, M4);
    const c = t.kind ? pick(pinks) : pick(greens); tops.setColorAt(i, C.set(c)); tops2.setColorAt(i, C.set(c).offsetHSL(0, 0, .06));
  });
  G.scene.add(trunks, tops, tops2, ink1, ink2, inkT);
  // palms
  const pn = palmList.length;
  const pt = new THREE.InstancedMesh(cyl(.28, .45, 7, 8), mat(0xc99a6a), pn), leaf = new THREE.BoxGeometry(5, .25, 1.4);
  const leaves = new THREE.InstancedMesh(leaf, mat(0x3fc46a), pn * 5), lInk = new THREE.InstancedMesh(leaf, inkMat(.08), pn * 5);
  palmList.forEach((p, i) => {
    M4.compose(V.set(p.x, 3.5 * p.s, p.z), Q.setFromEuler(E.set(0, 0, .12)), SC.set(p.s, p.s, p.s)); pt.setMatrixAt(i, M4);
    for (let k = 0; k < 5; k++) { Q.setFromEuler(E.set(0, p.r + k * 1.256, -.45, 'YXZ')); const a = p.r + k * 1.256; M4.compose(V.set(p.x + .8 * p.s + Math.cos(a) * 2.2 * p.s, 7 * p.s - .4, p.z - Math.sin(a) * 2.2 * p.s), Q, SC.set(p.s, p.s, p.s)); leaves.setMatrixAt(i * 5 + k, M4); lInk.setMatrixAt(i * 5 + k, M4); }
  });
  G.scene.add(pt, leaves, lInk);
  // dark contact pools under every tree and palm (one draw call)
  { const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const all = treeList.length + pn;
    const cm = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: contactTex(), color: 0x1a2140, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), all);
    let i = 0; for (const t of treeList) { M4.compose(V.set(t.x, .06, t.z), Q.identity(), SC.set(2.4 * t.s, 1, 2.4 * t.s)); cm.setMatrixAt(i++, M4); }
    for (const p of palmList) { M4.compose(V.set(p.x + .4 * p.s, .06, p.z), Q.identity(), SC.set(1.5 * p.s, 1, 1.5 * p.s)); cm.setMatrixAt(i++, M4); }
    cm.userData.static = true; cm.renderOrder = 1; G.scene.add(cm); }
  const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.3, 0), new THREE.MeshToonMaterial({ gradientMap: GRAD }), flowerPts.length);
  const fc = [0xff4f8b, 0xffd23f, 0xffffff, 0x9b6bff, 0xff8f45];
  flowerPts.forEach((p, i) => { M4.compose(V.set(p[0], .34, p[1]), Q.identity(), SC.set(1, 1, 1)); fl.setMatrixAt(i, M4); fl.setColorAt(i, C.set(pick(fc))); });
  G.scene.add(fl);
}

function clouds() {
  const parts = []; for (const [x, y, z, r] of [[0, 0, 0, 6], [6, -1, 1, 4.6], [-6, -1.2, 0, 4.4], [2.5, 2.8, 0, 4], [-3, 2, -1, 3.6]]) { const g = new THREE.SphereGeometry(r, 10, 7); g.translate(x, y, z); parts.push(g); }
  const geo = mergeGeometries(parts); const n = 18;
  const cl = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xf3f5fb, fog: false }), n);
  const ci = new THREE.InstancedMesh(geo, inkMat(.5, 0x7a70b0), n); ci.material.fog = false;
  G.clouds = []; for (let i = 0; i < n; i++) G.clouds.push({ x: rand(-700, 700), y: rand(85, 120), z: rand(-700, 700), s: rand(2.6, 4.2) });
  G.cloudMesh = [cl, ci]; G.scene.add(cl, ci); updateClouds(0);
}
export function updateClouds(dt) {
  if (!G.clouds) return; const [cl, ci] = G.cloudMesh;
  G.clouds.forEach((c, i) => { c.x += dt * 3; if (c.x > 650) c.x = -650; M4.compose(V.set(c.x, c.y, c.z), Q.identity(), SC.set(c.s, c.s * .7, c.s)); cl.setMatrixAt(i, M4); ci.setMatrixAt(i, M4); });
  cl.instanceMatrix.needsUpdate = ci.instanceMatrix.needsUpdate = true;
}

function coins() {
  const pts = [];
  for (const r of G.ramps) for (let k = 1; k <= 5; k++) { const a = r.l / 2 + k * (3 + r.h * .4); pts.push([r.x + r.dx * a, r.h + 1.6 + Math.sin(k / 6 * Math.PI) * (2 + r.h * .5), r.z + r.dz * a]); }
  for (let i = 0; i < 22; i++) {
    const road = pick(ROADS), along = pick(BLOCKS) + rand(-20, 10), lane = pick([-LANE, LANE]), vert = Math.random() < .5;
    for (let k = 0; k < 5; k++) { const s = along + k * 3; pts.push(vert ? [road + lane, 1.2, s] : [s, 1.2, road + lane]); }
  }
  for (let i = 0; i < 8; i++) pts.push([rand(-24, 24), 1.2, rand(-24, 24)]);
  for (let i = 0; i < 10; i++) pts.push([rand(-200, 200), 1.2, rand(216, 234)]);
  const geo = cyl(.75, .75, .2, 20);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshToonMaterial({ color: PAL.gold, emissive: 0x7a5200, gradientMap: GRAD }), pts.length);
  const mi = new THREE.InstancedMesh(geo, inkMat(.09), pts.length);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  G.coinMesh = m; G.coinInk = mi; G.scene.add(m, mi);
  for (const p of pts) G.coins.push({ x: p[0], y: p[1], z: p[2], alive: true, t: 0 });
}
