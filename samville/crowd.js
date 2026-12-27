// Crowd renderer: every person in town is one instance of a single merged toy-character model,
// drawn in ONE draw call (+ one for shadows). Arms, legs, head turns, blinking and facial expressions
// are done in the vertex shader from a few numbers per person. Gameplay code still moves the same
// invisible skeleton (c.pivot, c.arms, c.feet, c.head), so nothing else had to change.
import { G, THREE, GRAD, celPatch, PAL } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MAX = 180;
// colour slots: 0 shirt, 1 skin, 2 hair, 3 pants, 4 shoe, 5 ink, 6 white, 7 blush, 8 accessory
const SHOES = [0x5b5470, 0xffffff, 0xff8fa8, 0x7aa7ff], ACCS = [0x2b2140, 0xff4f8b, 0x3fb8ff, 0xffc93c, 0xff6b5b, 0x2ed1a8];
const lin = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
const EX = { happy: 0, blink: 1, oh: 2, angry: 3, dizzy: 4 };
export const exprCode = e => EX[e] ?? 0;

// ---------- the model (built once, in the character's local space) ----------
function buildModel(q = 1) {
  const parts = [];
  // grp: 0 body, 1 head, 2 left arm, 3 right arm, 4 left leg, 5 right leg
  // vis: 0 always, 1-4 hair style, 10 glasses, 11 moustache, 12 backpack, 13 grandpa tufts, 20 eyes, 21 smile, 22 O mouth, 24 brows
  const add = (geo, grp, col, vis, m, colFn) => {
    geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv'); if (m) geo.applyMatrix4(m);
    const n = geo.attributes.position.count, info = new Float32Array(n * 3), P = geo.attributes.position;
    for (let i = 0; i < n; i++) { info[i * 3] = grp; info[i * 3 + 1] = colFn ? colFn(P.getX(i), P.getY(i), P.getZ(i)) : col; info[i * 3 + 2] = vis; }
    geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 3)); parts.push(geo);
  };
  const M = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, Math.max(5, Math.round(w * q)), Math.max(4, Math.round(h * q))), cap = (r, l, s = 12) => new THREE.CapsuleGeometry(r, l, q < 1 ? 2 : 4, Math.max(5, Math.round(s * q)));
  // body: shirt on top, shorts below, a little belly
  add(cap(.42, .42, 16), 0, 0, 0, M(0, .86, 0, 1, 1, .95), (x, y) => y < .7 ? 3 : 0);
  add(sph(.1, 8, 6), 0, 0, 0, M(0, .98, .39, 1, 1, .5));                                   // collar button
  // legs + shoes (skinned to the feet in the shader)
  for (const [g, s] of [[4, -1], [5, 1]]) {
    add(cap(.13, .3, 10), g, 3, 0, M(s * .2, .38, 0));
    add(sph(.17, 12, 8), g, 4, 0, M(s * .2, .12, .07, 1, .7, 1.45));
  }
  // arms: sleeve + hand, hanging from the shoulder
  for (const [g, s] of [[2, -1], [3, 1]]) {
    add(cap(.13, .22, 10), g, 0, 0, M(s * .44, 1.12 - .18, 0));
    add(cap(.11, .14, 10), g, 1, 0, M(s * .44, 1.12 - .44, 0));
    add(sph(.12, 10, 8), g, 1, 0, M(s * .44, 1.12 - .6, .02));
  }
  // head, ears, nose, cheeks
  add(sph(.54, 22, 16), 1, 1, 0, M(0, 1.68, 0, 1, .96, .98));
  for (const s of [-1, 1]) add(sph(.12, 8, 6), 1, 1, 0, M(s * .53, 1.66, 0, .6, 1, 1));
  add(sph(.075, 8, 6), 1, 1, 0, M(0, 1.6, .53));
  for (const s of [-1, 1]) add(new THREE.CircleGeometry(.09, 12), 1, 7, 0, M(s * .3, 1.55, .47, 1, .7, 1, 0, s * .55, 0));
  // eyes (white + pupil + shine), they squash flat to blink
  for (const s of [-1, 1]) {
    add(sph(.13, 12, 10), 1, 6, 20, M(s * .19, 1.75, .43, 1, 1.22, .55));
    add(sph(.075, 10, 8), 1, 5, 20, M(s * .19, 1.73, .5, 1, 1.15, .5));
    add(sph(.025, 6, 4), 1, 6, 20, M(s * .19 + .025, 1.77, .535, 1, 1, .5));
    add(new THREE.BoxGeometry(.18, .045, .04), 1, 5, 24, M(s * .19, 1.93, .47, 1, 1, 1, 0, 0, -s * .35));   // angry brows
  }
  // mouths: smile (flipped into a frown when angry) and an O for surprise
  add(new THREE.TorusGeometry(.12, .028, 6, 14, Math.PI), 1, 5, 21, M(0, 1.5, .5, 1, 1, 1, 0, 0, Math.PI));
  add(new THREE.TorusGeometry(.06, .026, 6, 14), 1, 5, 22, M(0, 1.46, .51));
  // hair styles
  const cut = (r, t) => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, t);
  add(cut(.56, 1.35), 1, 2, 1, M(0, 1.71, -.04, 1.03, 1.03, 1.03, -.25));                                // short
  add(cut(.56, 1.3), 1, 2, 2, M(0, 1.71, -.04, 1.03, 1.03, 1.03, -.25)); add(sph(.22, 12, 8), 1, 2, 2, M(0, 2.15, -.2)); // bun
  add(cut(.56, 1.3), 1, 2, 3, M(0, 1.71, -.04, 1.03, 1.03, 1.03, -.25)); for (const s of [-1, 1]) add(sph(.17, 10, 8), 1, 2, 3, M(s * .52, 1.55, -.15)); // pigtails
  add(cut(.55, 1.15), 1, 2, 4, M(0, 1.71, -.04, 1.04, 1.04, 1.04, -.25)); add(new THREE.CylinderGeometry(.32, .32, .06, 16), 1, 2, 4, M(0, 1.98, .32, 1, 1, 1.2)); // cap
  for (const s of [-1, 1]) add(sph(.16, 10, 8), 1, 6, 13, M(s * .44, 1.65, -.1));                      // grandpa tufts
  // glasses, moustache, backpack
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(.13, .03, 6, 16), 1, 8, 10, M(s * .19, 1.74, .52));
  add(new THREE.BoxGeometry(.14, .04, .04), 1, 8, 10, M(0, 1.75, .54));
  add(new THREE.CapsuleGeometry(.05, .26, 4, 8), 1, 2, 11, M(0, 1.555, .52, 1, 1, 1, 0, 0, Math.PI / 2));
  add(new THREE.BoxGeometry(.55, .6, .3), 0, 8, 12, M(0, .95, -.44));
  const geo = mergeGeometries(parts); geo.computeBoundingSphere(); return geo;
}

const VERT = `
attribute vec3 aInfo; attribute vec4 iArm; attribute vec4 iFoot; attribute vec4 iMisc; attribute vec4 iHead;
attribute vec3 iShirt; attribute vec3 iSkin; attribute vec3 iHair; attribute vec4 iPants;
varying vec3 vCrowdCol;
mat3 crx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 cry(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 crz(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
bool isv(float a, float b){ return abs(a-b) < .5; }
void crowdX(inout vec3 p, inout vec3 n){
  float grp=aInfo.x, col=aInfo.y, vis=aInfo.z;
  float bw=iMisc.x, bh=iMisc.y, fl=iMisc.z, ex=iMisc.w, hy=(bh-1.)*.8;
  float style=mod(fl,8.), glasses=mod(floor(fl/8.),2.), must=mod(floor(fl/16.),2.), pack=mod(floor(fl/32.),2.), gp=mod(floor(fl/64.),2.), acc=floor(fl/128.);
  bool show = true;
  if (vis>.5 && vis<4.5) show = isv(vis, style);
  else if (isv(vis,10.)) show = glasses>.5;
  else if (isv(vis,11.)) show = must>.5;
  else if (isv(vis,12.)) show = pack>.5;
  else if (isv(vis,13.)) show = gp>.5;
  else if (isv(vis,21.)) show = ex<1.5 || isv(ex,3.);
  else if (isv(vis,22.)) show = isv(ex,2.) || isv(ex,4.);
  else if (isv(vis,24.)) show = isv(ex,3.);
  if (!show) { p = vec3(0.); return; }
  if (isv(vis,20.) && isv(ex,1.)) p.y = 1.745 + (p.y-1.745)*.1;
  if (isv(vis,20.) && isv(ex,4.)) p.y = 1.745 + (p.y-1.745)*.45;
  if (isv(vis,21.) && isv(ex,3.)) p.y = 2.*1.47 - p.y;
  if (grp < .5) { p.x*=bw; p.z*=bw; p.y*=bh; n=normalize(vec3(n.x/bw, n.y/bh, n.z/bw)); }
  else if (grp < 1.5) { vec3 c=vec3(0.,1.68,0.); p=(p-c)*.86+c; mat3 R=cry(iHead.x)*crx(iHead.y); p=R*(p-c)+c; n=R*n; p.y+=hy+iHead.z-.075; } // a slightly smaller head
  else if (grp < 3.5) { float s = grp<2.5 ? -1. : 1.; vec2 a = grp<2.5 ? iArm.xy : iArm.zw;
    // elbow: the forearm and hand bend forward, more when the arm swings forward
    float we = 1. - smoothstep(.72, .86, p.y); float eb = (.32 + max(0., -a.x) * .75) * we; vec3 el = vec3(s*.44, .79, 0.); mat3 E = crx(-eb); p = E*(p-el)+el; n = E*n;
    vec3 sh=vec3(s*.44,1.12,0.); mat3 R=crx(a.x)*crz(a.y); p=R*(p-sh)+vec3(s*.44*bw,1.12*bh,0.); n=R*n; }
  else { vec2 f = grp<4.5 ? iFoot.xy : iFoot.zw; float s = grp<4.5 ? -1. : 1.;
    // knee: the shin folds back as the foot lifts, then the foot steps forward
    float wk = 1. - smoothstep(.3, .44, p.y); float kb = clamp((f.y-.12)*2.6, 0., 1.3) * wk; vec3 kn = vec3(s*.2, .4, 0.); mat3 K = crx(kb); p = K*(p-kn)+kn; n = K*n;
    float w=clamp((p.y-.12)/.45,0.,1.); p += vec3(0., (f.y-.12)*.55, f.x-.05)*(1.-w); }
  vec3 c = iShirt;
  if (isv(col,1.)) c = iSkin; else if (isv(col,2.)) c = iHair; else if (isv(col,3.)) c = iPants.rgb;
  else if (isv(col,4.)) { float k=iPants.w; c = k<.5 ? ${lin(SHOES[0])} : k<1.5 ? ${lin(SHOES[1])} : k<2.5 ? ${lin(SHOES[2])} : ${lin(SHOES[3])}; }
  else if (isv(col,5.)) c = ${lin(0x2b2140)}; else if (isv(col,6.)) c = vec3(1.); else if (isv(col,7.)) c = ${lin(0xff8fa8)};
  else if (isv(col,8.)) { c = acc<.5 ? ${lin(ACCS[0])} : acc<1.5 ? ${lin(ACCS[1])} : acc<2.5 ? ${lin(ACCS[2])} : acc<3.5 ? ${lin(ACCS[3])} : acc<4.5 ? ${lin(ACCS[4])} : ${lin(ACCS[5])}; }
  vCrowdCol = c;
}
`;
function patchVert(sh, withNormal) {
  sh.vertexShader = VERT + sh.vertexShader;
  if (withNormal) {
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal ); vec3 crowdP = position; crowdX(crowdP, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = crowdP;');
  } else sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 crowdP = position; vec3 crowdN = vec3(0.,1.,0.); crowdX(crowdP, crowdN); vec3 transformed = crowdP;');
}

let mesh = null, attrs = null, farMesh = null, farAttrs = null;
const _c = new THREE.Color();
export function initCrowd() {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD });
  m.onBeforeCompile = sh => {
    celPatch(sh, .36); patchVert(sh, true);
    sh.fragmentShader = 'varying vec3 vCrowdCol;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vCrowdCol, opacity );');
  };
  m.customProgramCacheKey = () => 'crowd';
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = sh => patchVert(sh, false); dm.customProgramCacheKey = () => 'crowdDepth';
  // two copies of the same toy: full detail near the camera, a light one (about a third of the triangles) far away
  const make = (q, cast) => {
    const geo = buildModel(q);
    const I = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; };
    const A = { arm: I('iArm', 4), foot: I('iFoot', 4), misc: I('iMisc', 4), head: I('iHead', 4), shirt: I('iShirt', 3), skin: I('iSkin', 3), hair: I('iHair', 3), pants: I('iPants', 4) };
    const me = new THREE.InstancedMesh(geo, m, MAX); me.instanceMatrix.setUsage(THREE.DynamicDrawUsage); me.frustumCulled = false; me.count = 0;
    me.customDepthMaterial = dm; me.castShadow = cast; me.receiveShadow = true; me.userData.sh = 1; me.userData.noCull = 1; me.userData.crowd = 1;
    G.scene.add(me); return [me, A];
  };
  [mesh, attrs] = make(1, true); [farMesh, farAttrs] = make(.42, false);
  G.crowdMesh = mesh;
}
const visibleUp = o => { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === G.scene) return true; } return false; };
const _v = new THREE.Vector3();
// every frame, right before drawing: copy each person's skeleton into the instance buffers
const LISTS = [];
function flushMesh(me, A, cnt) { me.count = cnt; if (cnt) { me.instanceMatrix.needsUpdate = true; for (const k in A) A[k].needsUpdate = true; } }
export function updateCrowd() {
  if (!mesh) return;
  const cam = G.camera; let n = 0, nf = 0;
  LISTS[0] = G.critters; LISTS[1] = G.remotes || []; LISTS[2] = G.extraCrowd || [];
  const fx = -cam.matrixWorld.elements[8], fz = -cam.matrixWorld.elements[10];
  const put = c => {
    if (!c || !c.crowd || c.dead || !visibleUp(c.P)) return;
    const dx = c.x - cam.position.x, dz = c.z - cam.position.z, d2 = dx * dx + dz * dz;
    if (dx * fx + dz * fz < -4 && d2 > 30) return;           // behind the camera
    const far = d2 > 34 * 34 && c !== G.player;
    if (far ? nf >= MAX : n >= MAX) return;
    const me = far ? farMesh : mesh, A = far ? farAttrs : attrs, i = far ? nf++ : n++;
    c.P.updateWorldMatrix(true, false); me.setMatrixAt(i, c.P.matrixWorld);
    const a = c.arms, f = c.feet, h = c.head;
    A.arm.setXYZW(i, a[0].rotation.x, a[0].rotation.z, a[1].rotation.x, a[1].rotation.z);
    A.foot.setXYZW(i, f[0].position.z, f[0].position.y, f[1].position.z, f[1].position.y);
    A.misc.setXYZW(i, c.bw, c.bh, c.flags, exprCode(c.expr));
    A.head.setXYZW(i, h.rotation.y, h.rotation.x, c.body.position.y - .86 * c.body.scale.y, 0);
    _c.copy(c.bodyMat.color); A.shirt.setXYZ(i, _c.r, _c.g, _c.b);
    A.skin.setXYZ(i, c.skinC.r, c.skinC.g, c.skinC.b); A.hair.setXYZ(i, c.hairC.r, c.hairC.g, c.hairC.b);
    A.pants.setXYZW(i, c.pantsC.r, c.pantsC.g, c.pantsC.b, c.shoeI);
  };
  put(G.player);
  for (const L of LISTS) for (let k = 0; k < L.length; k++) put(L[k]);
  flushMesh(mesh, attrs, n); flushMesh(farMesh, farAttrs, nf);
  G.crowdCount = n + nf;
}
// the invisible skeleton the rest of the game moves around
export function makeSkeleton(o, rand, pick) {
  const g = new THREE.Group(), pivot = new THREE.Group(); pivot.position.y = .55; g.add(pivot);
  const P = new THREE.Group(); P.position.y = -.55; pivot.add(P);
  const skin = o.skin ?? pick(PAL.skin), shirt = o.shirt ?? pick(PAL.shirts), hair = o.hair ?? pick(PAL.hair);
  const bw = o.bw ?? 1, bh = o.bh ?? 1, hy = (bh - 1) * .8;
  const body = new THREE.Object3D(); body.position.y = .86 * bh; body.scale.set(bw, bh, bw * .95); P.add(body);
  const head = new THREE.Object3D(); head.position.y = 1.68 + hy; P.add(head);
  const hs = o.hairStyle ?? pick(['short', 'short', 'bun', 'pig', 'none', 'cap']);
  let flags = { none: 0, short: 1, bun: 2, pig: 3, cap: 4 }[hs] ?? 1, hairC = hair;
  if (hs === 'cap') hairC = pick(PAL.shirts);
  if (hs === 'none' && o.grandpa) flags += 64;
  if (o.acc !== false) {
    const r = Math.random();
    if (r < .22) flags += 8; else if (r < .32 && !o.kid) flags += 16;
    if (Math.random() < .2) flags += 32;
    flags += 128 * Math.floor(Math.random() * 6);
  }
  const arms = [-1, 1].map(s => { const a = new THREE.Object3D(); a.position.set(s * .44 * bw, 1.12 * bh, 0); a.rotation.z = s * .25; P.add(a); return a; });
  const feet = [-1, 1].map(s => { const f = new THREE.Object3D(); f.position.set(s * .2, .12, .05); P.add(f); return f; });
  const hatSlot = new THREE.Group(); hatSlot.position.y = 2.0 + hy; P.add(hatSlot);
  const scale = o.scale ?? 1; g.scale.setScalar(scale);
  const shoeI = o.shoe != null ? Math.max(0, SHOES.indexOf(o.shoe)) : Math.floor(Math.random() * 4);
  const pants = o.pants ?? pick([0x3a4a7a, 0x2b2140, 0x6b5a4a, 0x4a7a6a, 0x7a3a5a, 0xc9b28a]);
  const c = { g, pivot, P, body, head, arms, feet, hatSlot, skin, shirt, scale, bw, bh, flags, shoeI, expr: 'happy',
    bodyMat: { color: new THREE.Color(shirt) }, skinC: new THREE.Color(skin), hairC: new THREE.Color(hairC), pantsC: new THREE.Color(pants), seed: Math.random() * 10, blinkT: rand(1, 4) };
  c.armMat = { color: c.bodyMat.color }; // sleeves follow the shirt
  c.crowd = true;
  return c;
}
