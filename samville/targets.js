// Things that are fun to shoot: balloon bunches around town (some on rooftops) and piñatas at parties.
import { G, THREE, GRAD, rand, pick, mat, inkMat, ink, sph, cyl, cone, rbox, mesh, tone, noise, burst, particle, addCoins, toast } from './core.js';
import { flash, shock, sparks, coinFly } from './fx.js';

const BCOL = [0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff, 0xff8f45];
const balloons = []; let BM, BI, SM;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
export function initTargets() {
  const spots = [];
  const P = G.spots;
  for (const [x, z] of [[-14, 14], [16, -6], [-22, -10], [4, 22]]) spots.push([P.park.x + x, 4, P.park.z + z]);
  for (let i = 0; i < 4; i++) spots.push([rand(-180, 180), 5, rand(216, 232)]);
  for (let i = 0; i < 3; i++) spots.push([rand(-120, 120), 6 + i * 3, rand(-270, -230)]);
  // rooftops: aim up to get these
  const roofs = G.colliders.filter(c => c.h > 9 && c.x1 - c.x0 > 8).sort(() => Math.random() - .5).slice(0, 8);
  for (const c of roofs) spots.push([(c.x0 + c.x1) / 2, (c.top ?? c.h) + 2.5, (c.z0 + c.z1) / 2]);
  for (const [x, y, z] of spots) for (let k = 0; k < 3; k++) balloons.push({ x: x + rand(-.9, .9), y: y + rand(0, 1.4), z: z + rand(-.9, .9), by: 0, seed: rand(0, 9), alive: true, t: 0, c: pick(BCOL) });
  for (const b of balloons) b.by = b.y;
  const g = new THREE.SphereGeometry(.75, 14, 10); g.scale(1, 1.18, 1);
  BM = new THREE.InstancedMesh(g, new THREE.MeshToonMaterial({ gradientMap: GRAD }), balloons.length);
  BI = new THREE.InstancedMesh(g, inkMat(.06), balloons.length);
  SM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.015, .015, 2.4, 4).translate(0, -1.2, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), balloons.length);
  balloons.forEach((b, i) => BM.setColorAt(i, C.set(b.c)));
  for (const m of [BM, BI, SM]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; G.scene.add(m); }
  G.hitTargets = hitTargets; G.balloonMeshes = [BM, BI, SM];
}
function pop(b) {
  b.alive = false; b.t = 50;
  flash(b.x, b.y, b.z, b.c, 2.2, .15); sparks(b.x, b.y, b.z, [b.c, 0xffffff], 12, 6); noise(.08, .25, 3000); tone(700, .06, 'square', .06, 1400);
  addCoins(1); coinFly(b.x, b.y, b.z, 1); G.chaos?.('POP');
}
export function hitTargets(x, y, z, pr) {
  for (const b of balloons) if (b.alive && Math.abs(b.x - x) < .95 && Math.abs(b.z - z) < .95 && Math.abs(b.y - y) < 1.05) { pop(b); return true; }
  for (const q of G.parties || []) { const pn = q.pinata; if (!pn || pn.broken) continue; const wx = q.x + pn.ox, wz = q.z + pn.oz; if (Math.abs(wx - x) < 1.3 && Math.abs(wz - z) < 1.3 && Math.abs(pn.wy - y) < 1.4) { hitPinata(q, pn, pr); return true; } }
  return false;
}
export function updateTargets(dt) {
  const t = G.t;
  balloons.forEach((b, i) => {
    if (!b.alive) { b.t -= dt; if (b.t <= 0) { b.alive = true; flash(b.x, b.y, b.z, 0xffffff, 1.2); } }
    const s = b.alive ? 1 : 0; b.y = b.by + Math.sin(t * 1.4 + b.seed) * .3;
    Q.setFromAxisAngle(V.set(0, 0, 1), Math.sin(t * .9 + b.seed) * .12);
    M4.compose(V.set(b.x, b.y, b.z), Q, S.set(s, s, s)); BM.setMatrixAt(i, M4); BI.setMatrixAt(i, M4);
    M4.compose(V.set(b.x, b.y - .85, b.z), Q, S.set(s, s, s)); SM.setMatrixAt(i, M4);
  });
  BM.instanceMatrix.needsUpdate = BI.instanceMatrix.needsUpdate = SM.instanceMatrix.needsUpdate = true;
  for (const q of G.parties || []) if (q.pinata && !q.pinata.broken) { const pn = q.pinata; pn.va -= pn.a * 14 * dt; pn.va *= Math.exp(-.8 * dt); pn.a += pn.va * dt; pn.vb -= pn.b * 14 * dt; pn.vb *= Math.exp(-.8 * dt); pn.b += pn.vb * dt; pn.pivot.rotation.x = pn.a; pn.pivot.rotation.z = pn.b; pn.body.rotation.y += dt * (.5 + Math.abs(pn.va)); }
}

// ---- piñata, hung from a pole at a party ----
export function addPinata(q) {
  const g = q.g, ox = 3.2, oz = 0;
  ink(mesh(cyl(.12, .14, 6, 8), mat(0x9a5b3c), ox + 2.6, 3, oz, g), .04);
  ink(mesh(rbox(2.8, .16, .16, .06), mat(0x9a5b3c), ox + 1.3, 6, oz, g), .04);
  const pivot = new THREE.Group(); pivot.position.set(ox, 6, oz); g.add(pivot);
  mesh(cyl(.02, .02, 1.6, 4), mat(0xffffff), 0, -.8, 0, pivot);
  const body = new THREE.Group(); body.position.y = -2.2; pivot.add(body);
  ink(mesh(sph(.65, 14), mat(0xff4f8b), 0, 0, 0, body), .05);
  const cols = [0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff, 0xff8f45, 0xffffff];
  [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach(([a, b, c], i) => { const m = ink(mesh(cone(.32, .8, 10), mat(cols[i]), a * .75, b * .75, c * .75, body), .04); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(a, b, c)); });
  q.pinata = { ox, oz, wy: 3.8, pivot, body, hp: 10, a: 0, b: 0, va: 0, vb: 0, broken: false };
}
function hitPinata(q, pn, pr) {
  pn.hp--; const vx = pr?.vx || 0, vz = pr?.vz || 0, n = Math.max(1, Math.hypot(vx, vz));
  pn.va += vz / n * 2.2; pn.vb -= vx / n * 2.2; tone(220 + pn.hp * 30, .08, 'triangle', .12, 160); sparks(q.x + pn.ox, pn.wy, q.z + pn.oz, [0xffd23f, 0xff4f8b, 0xffffff], 6, 4);
  for (const c of q.peds) if (Math.random() < .15) G.emote?.(c, pick(['🤩', '🎉', '👏']), 1.2);
  if (pn.hp > 0) return;
  pn.broken = true; pn.pivot.visible = false;
  const x = q.x + pn.ox, z = q.z + pn.oz;
  for (let i = 0; i < 80; i++) { const a = rand(0, 6.3), s = rand(2, 9); particle(x, pn.wy, z, Math.cos(a) * s, rand(3, 10), Math.sin(a) * s, pick([0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff, 0xffffff, 0xff8f45]), rand(.15, .3), rand(1.5, 2.5), 16, .3); }
  flash(x, pn.wy, z, 0xffffff, 5, .25); shock(x, pn.wy, z, 0xffd23f, 6, .5, false); noise(.3, .3, 500); setTimeout(() => tone(523, .15, 'triangle', .12), 0);
  addCoins(15); coinFly(x, pn.wy, z, 8); toast('🪅 +15 🪙', 3); G.addHonor?.(2); G.cheer?.(x, z); G.chaos?.('PINATA');
  for (const c of q.peds) { G.emote?.(c, pick(['🍬', '🤩', '🎉', '🍭']), 2); }
}
