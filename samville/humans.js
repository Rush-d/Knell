// Real people: rigged, fully animated characters (Quaternius, CC0) for you, your friends and everyone in town.
// Each model's parts are merged into ONE skinned mesh with a colour per part (skin, hair, shirt, pants…),
// so every person costs a single draw call and can wear their own colours. The game still moves the same
// invisible skeleton; here we just pick the right animation for what each person is doing.
import { G, THREE, GRAD, celPatch, clamp, lerp } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const HUMANS = ['adventurer', 'worker', 'rogue', 'hooded_adventurer'];
const H = 2.05; // standing height in metres, same as the old town people
const SRC = {};
const CLIP = { // what each game action is called in each model (first match wins)
  idle: [/\|Idle$|^Idle$|Man_Idle|Idle_Neutral/], walk: [/Walk$/], run: [/\|Run$|^Run$|Man_Run$/], jump: [/Jump_Idle|Man_Jump$|\|Jump$|Roll$/],
  wave: [/Wave$|Man_Clapping/], cheer: [/Man_Clapping|Wave$|Yes$/], punch: [/Punch_Right|Man_Punch|\|Punch$|^Punch$|Sword_Slash/], hit: [/HitRecieve$|RecieveHit$|HitReact$|Man_Death/],
  sit: [/Man_Sitting|Sit/], pick: [/PickUp|Interact/],
};
function prep(gl) {
  const root = gl.scene; root.updateMatrixWorld(true);
  const parts = []; root.traverse(o => { if (o.isSkinnedMesh) parts.push(o); });
  if (!parts.length) return null;
  // bake every part into root space in its rest pose (CPU skinning once), so parts with different node
  // transforms and quantization all agree; then bind one skeleton whose inverses come from that same pose
  root.updateMatrixWorld(true);
  const cols = [], names = [], geos = [], bones0 = parts[0].skeleton.bones;
  const v = new THREE.Vector3(), nv = new THREE.Vector3(), M = new THREE.Matrix4(), nm = new THREE.Matrix3();
  for (const m of parts) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, n = src.attributes.position.count;
    const remap = m.skeleton.bones.map(b => Math.max(0, bones0.findIndex(q => q.name === b.name)));
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), slot = new Float32Array(n);
    const oi = m.geometry.index, sp = src.attributes.position, sn = src.attributes.normal, si = src.attributes.skinIndex, sw = src.attributes.skinWeight;
    for (let k = 0; k < n; k++) {
      v.fromBufferAttribute(sp, k); m.applyBoneTransform(oi ? oi.getX(k) : k, v); v.applyMatrix4(m.matrixWorld); P.set([v.x, v.y, v.z], k * 3);
      const W4 = [sw.getX(k), sw.getY(k), sw.getZ(k), sw.getW(k)], I4 = [si.getX(k), si.getY(k), si.getZ(k), si.getW(k)], ws = W4[0] + W4[1] + W4[2] + W4[3] || 1;
      let bq = 0; for (let q = 0; q < 4; q++) { SI[k * 4 + q] = remap[I4[q]]; SW[k * 4 + q] = W4[q] / ws; if (W4[q] > W4[bq]) bq = q; }
      if (sn) { const b = I4[bq]; M.multiplyMatrices(m.matrixWorld, m.bindMatrixInverse).multiply(m.skeleton.bones[b].matrixWorld).multiply(m.skeleton.boneInverses[b]).multiply(m.bindMatrix); nm.getNormalMatrix(M); nv.fromBufferAttribute(sn, k).applyMatrix3(nm).normalize(); N.set([nv.x, nv.y, nv.z], k * 3); }
    }
    if (m.geometry.groups.length > 1) { let vi = 0; for (const gr of m.geometry.groups) { const s0 = cols.length + (gr.materialIndex || 0); for (let q = 0; q < gr.count && vi < n; q++) slot[vi++] = s0; } }
    else slot.fill(cols.length);
    for (const mt of mats) { cols.push(mt.color.clone()); names.push(mt.name || ''); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    if (!sn) g.computeVertexNormals(); geos.push(g);
  }
  const geo = mergeGeometries(geos, false); if (!geo) return null;
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshToonMaterial({ gradientMap: GRAD }));
  for (const m of parts) m.parent.remove(m);
  root.add(mesh); root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones0), new THREE.Matrix4()); mesh.castShadow = true; mesh.frustumCulled = false;
  root.updateMatrixWorld(true); mesh.skeleton.update(); const box = new THREE.Box3().setFromObject(mesh, true), h = box.max.y - box.min.y;
  const clips = {}; for (const [k, res] of Object.entries(CLIP)) { for (const re of res) { const c = gl.animations.find(a => re.test(a.name)); if (c) { clips[k] = c; break; } } }
  return { root, cols, names, scale: H / h, minY: box.min.y, h, clips };
}
export function loadHumans(base = 'models/') {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  return Promise.all(HUMANS.map(async f => { try { const p = prep(await L.loadAsync(base + f + '.glb')); if (p) SRC[f] = p; else G.humErr = (G.humErr || '') + f + ':null '; } catch (e) { G.humErr = (G.humErr || '') + f + ':' + e.message + ' '; console.warn('human failed', f, e); } }));
}
export const humanReady = () => Object.keys(SRC).length > 0;

// The skin/cloth shader: per-part colours, plus
// • clothing patterns (stripes, dots, checks, a star badge) drawn in the body's own space so they move with it
// • soft fabric sheen, warm light through skin at the edges, a shiny band on hair
// • a dark ink edge on the silhouette and a bright rim, so people pop out of the busy town
// • wet look after swimming and mud splatter on the legs after motocross
const KIND = { other: 0, shirt: 1, pants: 2, skin: 3, hair: 4 };
function slotMaterial(cols, kinds, look) {
  const m = new THREE.MeshToonMaterial({ gradientMap: GRAD });
  m.userData.cols = cols; m.userData.look = look;
  m.onBeforeCompile = sh => {
    celPatch(sh, .26);
    Object.assign(sh.uniforms, { uCols: { value: cols }, uKind: { value: kinds }, uPat: look.pat, uPatCol: look.patCol, uWet: look.wet, uMud: look.mud, uHgt: look.hgt });
    sh.vertexShader = 'attribute float aSlot; varying float vSlot; varying vec3 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSlot = aSlot; vBP = position;');
    sh.fragmentShader = `uniform vec3 uCols[16]; uniform float uKind[16]; uniform float uPat, uWet, uMud; uniform vec3 uPatCol; uniform vec2 uHgt; varying float vSlot; varying vec3 vBP;
float hh(vec2 p){ p = mod(p, 289.); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
` + sh.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
  int si = int(vSlot + .5); float kd = uKind[si]; vec3 bc = uCols[si];
  float yN = (vBP.y - uHgt.x) / uHgt.y; // 0 at the feet, 1 at the top of the head
  vec2 q = vec2(atan(vBP.x, vBP.z) * .5, vBP.y / uHgt.y * 6.);
  if (kd > .5 && kd < 1.5 && uPat > .5) {
    float pm = 0.;
    if (uPat < 1.5) pm = step(.5, fract(q.y * 3.2));
    else if (uPat < 2.5) { vec2 g = fract(q * vec2(3., 3.2)) - .5; pm = step(length(g), .2); }
    else if (uPat < 3.5) pm = abs(step(.5, fract(q.x * 2.)) - step(.5, fract(q.y * 3.2)));
    else { vec2 g = vec2(vBP.x / uHgt.y * 9., (yN - .68) * 9.); float a = atan(g.y, g.x), r = length(g); pm = step(r, .55 + .25 * cos(a * 5.)) * step(0., vBP.z); }
    bc = mix(bc, uPatCol, pm);
  }
  // mud: speckled splatter that is thickest at the feet
  float md = uMud * smoothstep(.55, .05, yN) * step(.45, vn2(vBP.xz / uHgt.y * 18. + vBP.y / uHgt.y * 9.) + (1. - yN) * .35);
  bc = mix(bc, vec3(.27, .18, .11), clamp(md, 0., 1.) * .85);
  bc *= 1. - uWet * .22 * step(.5, kd) * step(kd, 2.5); // soaked cloth is darker
  vec4 diffuseColor = vec4( diffuse * bc, opacity );`)
      .replace('#include <opaque_fragment>', `
  { vec3 V = normalize(vViewPosition); float nv = clamp(dot(normal, V), 0., 1.), fr = pow(1. - nv, 3.);
    if (kd > .5 && kd < 2.5) outgoingLight += diffuseColor.rgb * fr * .35;                 // fabric sheen
    if (kd > 2.5 && kd < 3.5) outgoingLight += vec3(1., .45, .3) * fr * .22;                // light through skin
    if (kd > 3.5) { float band = smoothstep(.75, .95, nv) * (1. - smoothstep(.95, 1., nv)); outgoingLight += vec3(.35) * band; } // hair shine
    float wetSp = uWet * pow(max(dot(reflect(-V, normal), normalize(vec3(.3, .9, .4))), 0.), 30.) * 1.4; outgoingLight += vec3(wetSp);
    outgoingLight += vec3(.9, .95, 1.) * smoothstep(.72, .95, 1. - nv) * .18;               // bright rim
    outgoingLight = mix(outgoingLight, outgoingLight * .25, smoothstep(.83, .97, 1. - nv)); // ink edge
  }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'human2';
  return m;
}
// dress a person: c is any town character (player, people, friends)
export function attachHuman(c, kind) {
  const S = SRC[kind] || SRC[Object.keys(SRC)[0]]; if (!S) return null;
  const root = skClone(S.root), holder = new THREE.Group(); holder.add(root);
  root.scale.setScalar(S.scale); root.position.y = -S.minY * S.scale - .55; // feet on the ground (pivot sits .55 up)
  const cols = S.cols.map(c => c.clone()); while (cols.length < 16) cols.push(new THREE.Color(1, 1, 1));
  // this person's own colours
  S.names.forEach((n, i) => {
    if (/skin/i.test(n)) cols[i].copy(c.skinC || new THREE.Color(c.skin ?? 0xe8b48a));
    else if (/hair/i.test(n)) cols[i].copy(c.hairC || cols[i]);
    else if (/^shirt$|^green$|character_main/i.test(n) && c.bodyMat) cols[i].copy(c.bodyMat.color);
    else if (/pants/i.test(n) && c.pantsC) cols[i].copy(c.pantsC);
  });
  let mesh = null; root.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
  const kinds = S.names.map(n => /skin/i.test(n) ? KIND.skin : /hair|beard|eyebrow/i.test(n) ? KIND.hair : /pants|trouser|legs/i.test(n) ? KIND.pants : /^shirt$|^green$|character_main|undershirt|jacket|hood/i.test(n) ? KIND.shirt : KIND.other); while (kinds.length < 16) kinds.push(0);
  const r = ((c.seed || Math.random()) * 7.31) % 1, PC = [0xffffff, 0xffd23f, 0x2b2140, 0xff4f8b, 0x24e0ff];
  const look = { pat: { value: c === G.player ? 4 : r < .4 ? 0 : r < .6 ? 1 : r < .75 ? 2 : r < .9 ? 3 : 4 }, patCol: { value: new THREE.Color(PC[Math.floor(r * 97) % PC.length]) }, wet: { value: 0 }, mud: { value: 0 }, hgt: { value: new THREE.Vector2(S.minY, S.h) } };
  mesh.material = slotMaterial(cols, kinds, look);
  const mix = new THREE.AnimationMixer(root), acts = {};
  for (const [k, clip] of Object.entries(S.clips)) acts[k] = mix.clipAction(clip);
  const hum = { kind, holder, root, mesh, mix, acts, cur: null, S, look };
  c.pivot.add(holder); c.hum = hum; c.crowd = false; c.P.visible = false;
  // hats and the toy gun move from the old body onto the new one
  play(hum, 'idle', 0); mix.update(.01);
  // hats ride on the head bone and the toy gun sits in the right hand, set up so that in the idle pose
  // they face the same way as before; after that they follow every animation
  let head = null, hand = null; root.traverse(o => { if (!o.isBone) return; if (!head && /head/i.test(o.name) && !/end|top/i.test(o.name)) head = o; if (!hand && /(fist|hand|wrist).*(r$|right)|^(right).*(hand|fist)/i.test(o.name.replace(/[._]/g, ''))) hand = o; });
  c.g.updateMatrixWorld(true);
  const sock = (bone, obj, pos) => {
    const h = new THREE.Group(), bq = new THREE.Quaternion(), pq = new THREE.Quaternion(), bs = new THREE.Vector3(), gs = new THREE.Vector3();
    bone.getWorldQuaternion(bq); c.pivot.getWorldQuaternion(pq); bone.getWorldScale(bs); c.pivot.getWorldScale(gs);
    h.quaternion.copy(bq.invert().multiply(pq)); h.scale.setScalar(gs.y / bs.y); bone.add(h); obj.position.copy(pos); h.add(obj); return h;
  };
  if (c.hatSlot) { if (head) sock(head, c.hatSlot, new THREE.Vector3(0, .32, 0)); else { c.hatSlot.position.y = H - .45; c.pivot.add(c.hatSlot); } }
  if (c.gun) { if (hand) sock(hand, c.gun, new THREE.Vector3(0, -.02, .12)); else { c.gun.position.set(.38, .62, .55); c.pivot.add(c.gun); } }
  hum.head = head; hum.hand = hand;
  return hum;
}
function play(h, name, fade = .2, speed = 1, once = false) {
  const a = h.acts[name] || h.acts.idle; if (!a) return;
  a.timeScale = speed;
  if (h.cur === a) return;
  a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1);
  if (h.cur && fade > 0) a.crossFadeFrom(h.cur, fade, false); else if (h.cur) h.cur.stop();
  a.play(); h.cur = a; h.curName = name;
}

// ---------- every frame ----------
const FLY = new Set(['knock', 'tumble', 'held', 'float', 'ride', 'twister', 'yank', 'fly', 'dizzy', 'getup']);
let frame = 0;
const visibleUp = o => { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === G.scene) return true; } return false; };
function pickPeds() { return G.critters.filter(c => c.kind === 'ped' && !c.dead); }
const DIST_LIST = [], _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere(new THREE.Vector3(), 1.6);
export function humansTick(dt) {
  if (!humanReady()) return;
  frame++;
  const p = G.player; if (p && !p.hum) attachHuman(p, 'adventurer');
  for (const c of G.critters) if (c.kind === 'ped' && !c.hum && c.pivot) attachHuman(c, pedKind(c));
  for (const r of G.remotes || []) if (!r.hum && r.pivot) attachHuman(r, 'adventurer');
  if (p?.hum) { // you get soaked swimming (dries off slowly) and muddy riding the motocross track (washes off in the sea)
    const L = p.hum.look, v = p.vehicle, onMud = v && v.x < -270 && Math.abs(v.x + 335) < 70 && Math.abs(v.z + 40) < 135 && Math.hypot(v.vx || 0, v.vz || 0) > 4;
    if (p.swimming) { L.wet.value = 1; L.mud.value = Math.max(0, L.mud.value - dt * .5); } else L.wet.value = Math.max(0, L.wet.value - dt / 25);
    if (onMud) L.mud.value = Math.min(1, L.mud.value + dt * .12);
  }
  const cam = G.camera.position; _pm.multiplyMatrices(G.camera.projectionMatrix, G.camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
  DIST_LIST.length = 0; DIST_LIST.push(p); for (const c of G.critters) if (c.hum) DIST_LIST.push(c); for (const r of G.remotes || []) if (r.hum) DIST_LIST.push(r);
  for (const c of DIST_LIST) {
    const h = c.hum; if (!h) continue;
    // speed from how far they really moved
    const d = Math.hypot(c.x - (h.lx ?? c.x), c.z - (h.lz ?? c.z)); h.lx = c.x; h.lz = c.z; h.sp = lerp(h.sp || 0, dt > 0 ? Math.min(20, d / dt) : 0, Math.min(1, dt * 8));
    const dc = Math.hypot(c.x - cam.x, c.z - cam.z); h.mesh.visible = c === p || dc < 80; h.mesh.castShadow = c === p || dc < 30; if (dc > 80 || (c !== p && !visibleUp(c.g))) continue;
    if (c !== p) { _sph.center.set(c.x, (c.y || 0) + 1, c.z); if (!_fr.intersectsSphere(_sph)) continue; }
    const step = dc > 45 ? 3 : dc > 22 ? 2 : 1; if ((frame + (c.seed * 10 | 0)) % step) continue;
    decide(c, h); h.mix.update(dt * step);
  }
}
function pedKind(c) { if (c.type === 'grandpa') return 'worker'; if (c.type === 'jogger') return 'rogue'; const r = (c.seed || Math.random()) % 1; return r < .55 ? 'worker' : r < .85 ? 'rogue' : 'hooded_adventurer'; }
function decide(c, h) {
  const p = G.player, sp = h.sp;
  if (c === p) {
    if (p.mode === 'drive') return play(h, h.acts.sit ? 'sit' : 'idle', .2);
    if (p.swimming) return play(h, 'run', .25, .55);
    if (p.throwT > 0 || (G.recoil || 0) > .05) return play(h, 'punch', .08, 1.6, true);
    if (p.dance > 0) return play(h, 'cheer', .2);
    if (!p.onGround && p.mode === 'foot' && (p.vy > 2 || p.vy < -4)) return play(h, h.acts.jump ? 'jump' : 'run', .12, 1);
  } else {
    const st = c.state;
    if (FLY.has(st)) return play(h, h.acts.hit ? 'hit' : 'jump', .12, 1, st === 'knock');
    if (st === 'wave' || st === 'film' || st === 'giver') return play(h, 'wave', .25);
    if (st === 'dance' || st === 'party' || c.waving) return play(h, 'cheer', .25, 1.2);
    if (st === 'sit') return play(h, h.acts.sit ? 'sit' : 'idle', .3);
  }
  if (sp < .35) return play(h, 'idle', .25);
  if (sp < 3.6) return play(h, 'walk', .2, clamp(sp / 1.7, .6, 1.8));
  return play(h, 'run', .18, clamp(sp / 5.5, .7, 1.8));
}
