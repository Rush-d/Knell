// Vehicle models. Bodies are real silhouettes (a side profile extruded across the car with rounded,
// bevelled edges) instead of stacked boxes, then dressed with the small parts that make a car read as a
// car: wheel arches, bumpers, grille, lamps, mirrors, door lines, handles, plates, spoked wheels.
// Fixed parts are baked into one vertex-coloured mesh by makeVehicle; the painted body stays one mesh
// so the paint shop can recolour it.
import { G, THREE, mat, mesh, rbox, sph, cyl } from './core.js';

const C = {
  glass: 0x2a3a58, glassHi: 0x9fc4e8, tire: 0x2b2833, rim: 0xd9dbe3, chrome: 0xeef0f5, dark: 0x3a3646, black: 0x24222b,
  lamp: 0xfff4c8, tail: 0xff3b4d, orange: 0xffa53d, plate: 0xfafafa, trim: 0x4a4658, arch: 0x1e1c24,
};
const M = {}; const m = c => M[c] ??= mat(c);
function emis(c, e) { return mat(c, { emissive: e }); }

// a side profile (z forward, y up) extruded across the width, centred on x
function extrudeSide(pts, width, bevel = .14, curveSeg = 10) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => {
    if (p.arc) s.absarc(p.arc[0], p.arc[1], p.arc[2], p.arc[3], p.arc[4], true);
    else if (p.q) s.quadraticCurveTo(p.q[0], p.q[1], p.q[2], p.q[3]);
    else if (i === 0) s.moveTo(p[0], p[1]); else s.lineTo(p[0], p[1]);
  });
  const depth = Math.max(.05, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .9, bevelSegments: 3, curveSegments: curveSeg });
  g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals();
  return g;
}
function quad(parent, a, b, w, thick, color, x = 0) {
  // a thin panel from point a to point b (in z,y), w wide, centred at x
  const dz = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dz, dy);
  const me = mesh(new THREE.BoxGeometry(w, thick, len), m(color), x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, parent);
  me.rotation.x = -Math.atan2(dy, dz); return me;
}

// ---------------- wheels ----------------
const tireGeo = new Map();
function tire(r, w) {
  const k = r + ',' + w; if (tireGeo.has(k)) return tireGeo.get(k);
  const pts = [], n = 8, rr = w * .32;
  pts.push(new THREE.Vector2(r * .62, -w / 2));
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI / 2; pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, -w / 2 + rr + Math.sin(a) * rr)); }
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, w / 2 - rr + Math.sin(a) * rr)); }
  pts.push(new THREE.Vector2(r * .62, w / 2));
  const g = new THREE.LatheGeometry(pts, 22); g.rotateZ(Math.PI / 2); tireGeo.set(k, g); return g;
}
export function wheel(parent, x, y, z, r, w, o = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  mesh(tire(r, w), m(o.tire ?? C.tire), 0, 0, 0, g);
  const s = Math.sign(x) || 1, face = s * (w / 2 - .02);
  const rim = mesh(cyl(r * .62, r * .62, w * .7, 18), m(o.rim ?? C.rim), 0, 0, 0, g); rim.rotation.z = Math.PI / 2;
  const dish = mesh(cyl(r * .5, r * .58, .06, 18), m(o.dish ?? C.dark), face, 0, 0, g); dish.rotation.z = Math.PI / 2;
  const spokes = o.spokes ?? 5;
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2, sp = mesh(new THREE.BoxGeometry(.07, r * .95, r * .16), m(o.rim ?? C.rim), face + s * .02, Math.cos(a) * r * .26, Math.sin(a) * r * .26, g); sp.rotation.x = -a; }
  const hub = mesh(cyl(r * .16, r * .2, .1, 12), m(C.chrome), face + s * .05, 0, 0, g); hub.rotation.z = Math.PI / 2;
  return g;
}
function bikeWheel(parent, z, r) {
  const g = new THREE.Group(); g.position.set(0, r, z); parent.add(g);
  const t = mesh(new THREE.TorusGeometry(r, .075, 8, 28), m(C.tire), 0, 0, 0, g); t.rotation.y = Math.PI / 2;
  const rim = mesh(new THREE.TorusGeometry(r - .08, .03, 6, 24), m(C.chrome), 0, 0, 0, g); rim.rotation.y = Math.PI / 2;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI, sp = mesh(cyl(.012, .012, (r - .08) * 2, 4), m(C.rim), 0, 0, 0, g); sp.rotation.x = a; }
  const hub = mesh(cyl(.06, .06, .16, 10), m(C.dark), 0, 0, 0, g); hub.rotation.z = Math.PI / 2;
  return g;
}

// ---------------- cars ----------------
// L 5.4, W 2.5: big, friendly, readable from far away
function car(tilt, bodyMat, o) {
  const L = 2.7, W = 2.5, wr = .6, wz = 1.68, cl = .42;
  // lower body: bumper to bumper, with cut-outs over the wheels
  const low = [
    [-L + .1, cl + .08], [-wz - wr - .14, cl + .08], { arc: [-wz, wr + .02, wr + .16, Math.PI, 0] },
    [wz - wr - .16, cl], { arc: [wz, wr + .02, wr + .16, Math.PI, 0] }, [L - .06, cl + .08],
    { q: [L + .16, .62, L + .1, 1.0] }, [L - .1, 1.2], [1.05, 1.36], [-2.1, 1.4], { q: [-L - .08, 1.36, -L - .02, 1.0] },
  ];
  mesh(extrudeSide(low, W, .16), bodyMat, 0, 0, 0, tilt);
  // cabin: windscreen, roof, back window
  const cab = [[1.12, 1.3], [.2, 2.22], [-1.25, 2.24], [-2.05, 1.36]];
  mesh(extrudeSide(cab, W * .86, .14), bodyMat, 0, 0, 0, tilt);
  // glass: side windows split by the pillar, windscreen and rear window
  for (const s of [-1, 1]) {
    const x = s * (W * .43 + .015);
    const front = new THREE.Shape([new THREE.Vector2(.92, 1.42), new THREE.Vector2(.18, 2.06), new THREE.Vector2(-.38, 2.08), new THREE.Vector2(-.38, 1.42)]);
    const back = new THREE.Shape([new THREE.Vector2(-.56, 1.42), new THREE.Vector2(-.56, 2.08), new THREE.Vector2(-1.18, 2.08), new THREE.Vector2(-1.8, 1.44)]);
    for (const sh of [front, back]) { const g = new THREE.ExtrudeGeometry(sh, { depth: .04, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(x + (s > 0 ? .02 : -.02), 0, 0); mesh(g, m(C.glass), 0, 0, 0, tilt); }
    // door line, handle, mirror, side skirt
    mesh(new THREE.BoxGeometry(.03, .82, .04), m(C.trim), s * (W / 2 + .005), 1.0, -.47, tilt);
    mesh(new THREE.BoxGeometry(.06, .06, .3), m(C.chrome), s * (W / 2 + .02), 1.18, -.05, tilt);
    mesh(new THREE.BoxGeometry(.06, .06, .3), m(C.chrome), s * (W / 2 + .02), 1.18, -1.15, tilt);
    mesh(rbox(.34, .22, .16, .06), bodyMat, s * (W / 2 + .14), 1.48, .9, tilt);
    mesh(new THREE.BoxGeometry(.04, .17, .1), m(C.glassHi), s * (W / 2 + .31), 1.48, .9, tilt);
    mesh(rbox(.08, .16, 2.9, .04), m(C.trim), s * (W / 2 + .01), cl + .14, 0, tilt);
    // wheel-arch shadows (so the wheels sit in the body, not on it)
    for (const z of [-wz, wz]) { const a = mesh(new THREE.CylinderGeometry(wr + .12, wr + .12, .1, 20, 1, false, Math.PI / 2, Math.PI), m(C.arch), s * (W / 2 - .2), wr + .02, z, tilt); a.rotation.z = Math.PI / 2; }
  }
  quad(tilt, [1.04, 1.38], [.24, 2.12], W * .78, .05, C.glass);
  quad(tilt, [.95, 1.5], [.55, 1.82], .26, .06, C.glassHi, -.5);
  quad(tilt, [-1.98, 1.42], [-1.28, 2.14], W * .76, .05, C.glass);
  // front: grille, lamps, bumper, plate
  mesh(rbox(1.3, .34, .14, .08), m(C.black), 0, .86, L + .1, tilt);
  for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(1.2, .03, .04), m(C.chrome), 0, .76 + i * .1, L + .17, tilt);
  for (const s of [-1, 1]) {
    const hl = mesh(sph(.22, 14), emis(C.lamp, 0x6a5a20), s * .86, .98, L - .02, tilt); hl.scale.set(1.25, .8, .6);
    mesh(sph(.09, 8), m(C.orange), s * 1.1, .74, L - .04, tilt);
    const tl = mesh(rbox(.42, .22, .1, .05), emis(C.tail, 0x5a0a10), s * .86, 1.08, -L - .03, tilt);
  }
  mesh(rbox(W - .1, .28, .34, .12), m(o.bumper ?? C.trim), 0, .58, L + .02, tilt);
  mesh(rbox(W - .1, .28, .34, .12), m(o.bumper ?? C.trim), 0, .6, -L - .02, tilt);
  mesh(new THREE.BoxGeometry(.6, .2, .03), m(C.plate), 0, .62, L + .2, tilt);
  mesh(new THREE.BoxGeometry(.6, .2, .03), m(C.plate), 0, .9, -L - .14, tilt);
  // exhaust
  const ex = mesh(cyl(.07, .07, .3, 10), m(C.chrome), .7, .48, -L - .05, tilt); ex.rotation.x = Math.PI / 2;
  const wheels = [];
  for (const [x, z] of [[-W / 2 + .3, wz], [W / 2 - .3, wz], [-W / 2 + .3, -wz], [W / 2 - .3, -wz]]) wheels.push(wheel(tilt, x, wr, z, wr, .5));
  return { wheels };
}
function copExtras(tilt) {
  const lights = [];
  mesh(rbox(1.5, .16, .5, .06), m(C.black), 0, 2.36, -.5, tilt);
  const a = mesh(rbox(.62, .24, .42, .1), mat(0xff3b5c), -.38, 2.5, -.5, tilt), b = mesh(rbox(.62, .24, .42, .1), mat(0x3b6bff), .38, 2.5, -.5, tilt);
  lights.push(a, b);
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(.03, .3, 2.6), m(0x2f5bd6), s * 1.255, .95, -.3, tilt);
  return lights;
}

// ---------------- trucks and the ice-cream van ----------------
function truckCab(tilt, bodyMat, W) {
  const cab = [[-.2, .7], [2.95, .7], { q: [3.15, .75, 3.15, 1.2] }, [3.1, 2.3], { q: [2.95, 3.05, 2.4, 3.1] }, [-.2, 3.1]];
  mesh(extrudeSide(cab, W, .2), bodyMat, 0, 0, 0, tilt);
  quad(tilt, [3.12, 2.32], [2.6, 3.0], W * .84, .06, C.glass);
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(2.75, 2.15), new THREE.Vector2(2.4, 2.9), new THREE.Vector2(1.2, 2.9), new THREE.Vector2(1.2, 2.15)]), { depth: .04, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); g.translate(s * (W / 2 + .02), 0, 0); mesh(g, m(C.glass), 0, 0, 0, tilt);
    mesh(rbox(.1, .42, .24, .04), m(C.black), s * (W / 2 + .3), 2.4, 2.6, tilt);
    mesh(new THREE.BoxGeometry(.06, .06, .3), m(C.chrome), s * (W / 2 + .02), 1.9, 1.5, tilt);
    const hl = mesh(sph(.24, 12), emis(C.lamp, 0x6a5a20), s * (W / 2 - .45), 1.25, 3.13, tilt); hl.scale.set(1.2, .9, .5);
    const st = mesh(rbox(.5, .12, .45, .04), m(C.trim), s * (W / 2 - .05), .85, .9, tilt);
  }
  mesh(rbox(W * .6, .5, .1, .08), m(C.black), 0, 1.5, 3.17, tilt);
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(W * .56, .04, .04), m(C.chrome), 0, 1.32 + i * .12, 3.23, tilt);
  mesh(rbox(W + .1, .36, .36, .12), m(C.trim), 0, .7, 3.18, tilt);
}
function truck(tilt, bodyMat) {
  const W = 2.7;
  mesh(rbox(W - .3, .35, 7.4, .1), m(C.trim), 0, .85, -.6, tilt);
  truckCab(tilt, bodyMat, W);
  // cargo box with ribs and a roll-up door
  mesh(rbox(W + .1, 2.7, 4.6, .12), m(0xf4efe4), 0, 2.45, -2.3, tilt);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(.05, 2.6, .1), m(0xd9d2c4), s * (W / 2 + .06), 2.45, -4.4 + i * .85, tilt);
  for (let i = 0; i < 7; i++) mesh(new THREE.BoxGeometry(W - .3, .05, .05), m(0xbdb6a8), 0, 1.3 + i * .33, -4.62, tilt);
  for (const s of [-1, 1]) { mesh(rbox(.3, .22, .08, .04), emis(C.tail, 0x5a0a10), s * 1.05, 1.15, -4.62, tilt); }
  mesh(rbox(W, .2, .4, .06), m(C.black), 0, .75, -4.6, tilt);
  const wheels = [];
  for (const z of [2.0, -2.6, -3.9]) for (const s of [-1, 1]) wheels.push(wheel(tilt, s * (W / 2 - .3), .62, z, .62, .55));
  return { wheels };
}
function van(tilt, bodyMat) {
  const W = 2.7;
  mesh(rbox(W - .3, .35, 6.6, .1), m(C.trim), 0, .85, -.4, tilt);
  truckCab(tilt, bodyMat, W);
  // ice-cream box: stripes, serving window, awning, giant cone on the roof
  mesh(rbox(W + .1, 2.8, 4.2, .3), m(0xfff6fb), 0, 2.5, -2.1, tilt);
  mesh(rbox(W + .14, .5, 4.24, .2), m(0xff9fc6), 0, 1.45, -2.1, tilt);
  mesh(rbox(W + .14, .22, 4.24, .1), m(0x7be0ff), 0, 3.85, -2.1, tilt);
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(.06, 1.1, 2.4), m(0x4a3d78), s * (W / 2 + .05), 2.6, -2.1, tilt);
    mesh(new THREE.BoxGeometry(.3, .12, 2.5), m(0xfff0c2), s * (W / 2 + .2), 2.05, -2.1, tilt);
    for (let i = 0; i < 6; i++) { const a = mesh(new THREE.BoxGeometry(.9, .06, .42), m(i % 2 ? 0xffffff : 0xff6b9a), s * (W / 2 + .45), 3.3, -3.15 + i * .42, tilt); a.rotation.z = s * -.35; }
    for (let i = 0; i < 3; i++) mesh(sph(.18, 10), m([0xff9fc6, 0xfff0a8, 0xa8f0d0][i]), s * (W / 2 + .2), 2.24, -2.8 + i * .6, tilt);
  }
  const cone = mesh(new THREE.ConeGeometry(.55, 1.4, 14), m(0xf5c46e), 0, 4.55, -2.1, tilt); cone.rotation.x = Math.PI;
  mesh(sph(.62, 16), m(0xffb6cf), 0, 5.35, -2.1, tilt); mesh(sph(.42, 14), m(0xfff0a8), 0, 5.85, -2.1, tilt); mesh(sph(.12, 8), m(0xff3b5c), 0, 6.3, -2.1, tilt);
  const wheels = [];
  for (const z of [2.0, -3.2]) for (const s of [-1, 1]) wheels.push(wheel(tilt, s * (W / 2 - .3), .62, z, .62, .55));
  return { wheels };
}

// ---------------- motorbike and bicycle ----------------
function moto(tilt, bodyMat) {
  const tank = mesh(sph(.42, 16), bodyMat, 0, 1.28, .3, tilt); tank.scale.set(.75, .62, 1.25);
  mesh(rbox(.5, .3, .9, .14), bodyMat, 0, 1.05, -.55, tilt);
  mesh(rbox(.46, .14, 1.0, .06), m(C.black), 0, 1.24, -.5, tilt);
  mesh(rbox(.5, .5, .62, .1), m(C.dark), 0, .82, .1, tilt);
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(.54, .04, .5), m(C.rim), 0, .66 + i * .1, .1, tilt);
  const pipe = mesh(cyl(.08, .1, 1.3, 10), m(C.chrome), .32, .65, -.6, tilt); pipe.rotation.x = Math.PI / 2 - .1;
  for (const s of [-1, 1]) { const f = mesh(cyl(.05, .05, 1.1, 8), m(C.chrome), s * .14, 1.05, 1.0, tilt); f.rotation.x = -.38; }
  const hb = mesh(cyl(.04, .04, 1.0, 8), m(C.chrome), 0, 1.62, .82, tilt); hb.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) mesh(cyl(.06, .06, .2, 8), m(C.black), s * .5, 1.62, .82, tilt).rotation.z = Math.PI / 2;
  const hl = mesh(sph(.18, 12), emis(C.lamp, 0x6a5a20), 0, 1.42, 1.12, tilt); hl.scale.z = .6;
  mesh(rbox(.36, .08, .5, .04), bodyMat, 0, 1.1, 1.32, tilt);
  mesh(rbox(.36, .08, .5, .04), bodyMat, 0, 1.1, -1.32, tilt);
  mesh(rbox(.2, .1, .08, .03), emis(C.tail, 0x5a0a10), 0, 1.14, -1.15, tilt);
  return { wheels: [bikeWheel(tilt, 1.25, .56), bikeWheel(tilt, -1.25, .56)], seat: { y: .78, z: -.42 } };
}
function dirt(tilt, bodyMat) {
  mesh(rbox(.46, .42, .9, .16), bodyMat, 0, 1.38, .3, tilt);                       // tank / shrouds
  for (const s of [-1, 1]) mesh(rbox(.06, .5, .8, .04), m(0xffffff), s * .25, 1.32, .35, tilt);
  mesh(rbox(.36, .14, 1.2, .06), m(C.black), 0, 1.52, -.45, tilt);                  // long flat seat
  mesh(rbox(.4, .5, .7, .08), bodyMat, 0, 1.25, -.85, tilt);                        // rear panels
  mesh(rbox(.3, .08, .9, .04), bodyMat, 0, 1.42, -1.45, tilt);                      // rear fender
  mesh(rbox(.32, .06, .8, .04), bodyMat, 0, 1.55, 1.2, tilt);                       // high front fender
  mesh(rbox(.42, .42, .5, .08), m(C.dark), 0, .9, .1, tilt);                        // engine
  const pipe = mesh(cyl(.07, .09, 1.2, 10), m(C.chrome), .26, 1.2, -.8, tilt); pipe.rotation.x = Math.PI / 2 - .35;
  for (const s of [-1, 1]) { const f = mesh(cyl(.05, .05, 1.4, 8), m(0xffc93c), s * .14, 1.1, 1.08, tilt); f.rotation.x = -.42; }
  const hb = mesh(cyl(.035, .035, 1.0, 8), m(C.chrome), 0, 1.9, .82, tilt); hb.rotation.z = Math.PI / 2;
  mesh(rbox(.42, .32, .06, .04), m(0xffffff), 0, 1.6, 1.12, tilt);                  // number plate
  mesh(new THREE.BoxGeometry(.2, .16, .02), m(C.black), 0, 1.62, 1.16, tilt);
  const wheel = (z, r) => { const g = new THREE.Group(); g.position.set(0, r, z); tilt.add(g); const t = mesh(new THREE.TorusGeometry(r - .08, .13, 8, 24), m(C.tire), 0, 0, 0, g); t.rotation.y = Math.PI / 2; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, k = mesh(new THREE.BoxGeometry(.3, .07, .07), m(C.tire), 0, Math.cos(a) * (r + .03), Math.sin(a) * (r + .03), g); k.rotation.x = a; } const rim = mesh(new THREE.TorusGeometry(r - .2, .03, 6, 20), m(C.chrome), 0, 0, 0, g); rim.rotation.y = Math.PI / 2; mesh(cyl(.07, .07, .2, 8), m(C.dark), 0, 0, 0, g).rotation.z = Math.PI / 2; return g; };
  return { wheels: [wheel(1.3, .62), wheel(-1.25, .6)], seat: { y: 1.0, z: -.42 } };
}
function bicycle(tilt, bodyMat) {
  const tube = (a, b, r = .05, mt = bodyMat) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); const me = mesh(cyl(r, r, l, 8), mt, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, tilt); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()); };
  const R = .52, BB = [0, .55, -.05], seat = [0, 1.3, -.4], head = [0, 1.3, .62];
  tube([0, R, -.88], BB); tube(BB, seat); tube(seat, [0, R, -.88]); tube(BB, head); tube(seat, head); tube(head, [0, R, .9], .045, m(C.chrome));
  tube([0, 1.3, .62], [0, 1.55, .55], .04, m(C.chrome)); const hb = mesh(cyl(.035, .035, .8, 8), m(C.chrome), 0, 1.57, .55, tilt); hb.rotation.z = Math.PI / 2;
  mesh(rbox(.26, .09, .4, .04), m(C.black), 0, 1.42, -.45, tilt);
  const crank = mesh(cyl(.14, .14, .06, 14), m(C.chrome), .08, .55, -.05, tilt); crank.rotation.z = Math.PI / 2;
  mesh(new THREE.BoxGeometry(.04, .04, 1.0), m(C.black), .1, .55, -.45, tilt);
  mesh(rbox(.36, .22, .3, .06), m(0xc9935a), 0, 1.2, .88, tilt);
  return { wheels: [bikeWheel(tilt, .9, R), bikeWheel(tilt, -.88, R)], seat: { y: .8, z: -.42 } };
}

export function buildVehicle(type, tilt, bodyMat) {
  if (type === 'car') return { ...car(tilt, bodyMat, {}), lights: [] };
  if (type === 'cop') { const r = car(tilt, bodyMat, {}); return { ...r, lights: copExtras(tilt) }; }
  if (type === 'truck') return { ...truck(tilt, bodyMat), lights: [] };
  if (type === 'van') return { ...van(tilt, bodyMat), lights: [] };
  if (type === 'moto') return { ...moto(tilt, bodyMat), lights: [] };
  if (type === 'dirt') return { ...dirt(tilt, bodyMat), lights: [] };
  if (type === 'bike') return { ...bicycle(tilt, bodyMat), lights: [] };
  return null;
}
