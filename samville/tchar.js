// Animated tennis players: Kenney "Mini Characters" (CC0) with real idle/run/jump/emote clips.
// The clips move the legs, body and head; the racket arm is posed on top of them for swings,
// so every forehand, backhand, smash and serve looks like tennis instead of a sword chop.
import { THREE, GRAD, celPatch } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

const FILES = ['mini_male_a', 'mini_male_d', 'mini_female_b', 'mini_female_e'];
const SRC = {}; let loading = null;
export function loadMinis(base = 'models/') {
  if (loading) return loading;
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  loading = Promise.all(FILES.map(async f => {
    try {
      const gl = await L.loadAsync(base + f + '.glb');
      gl.scene.traverse(o => { if (o.isMesh) {
        const m = new THREE.MeshToonMaterial({ map: o.material.map, gradientMap: GRAD });
        m.onBeforeCompile = sh => celPatch(sh); m.customProgramCacheKey = () => 'cel'; o.material = m; o.frustumCulled = false; o.castShadow = true;
      } });
      SRC[f] = gl;
    } catch (e) { console.warn('mini model failed', f, e); }
  }));
  return loading;
}
export const miniReady = f => !!SRC[f];

const HEIGHT = 2.15; // same height as the town's people
export function makeMini(f) {
  const s = SRC[f]; if (!s) return null;
  const root = skClone(s.scene), holder = new THREE.Group(); holder.add(root);
  root.scale.setScalar(HEIGHT / .67);
  const bones = {}; root.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const mix = new THREE.AnimationMixer(root), acts = {};
  for (const c of s.animations) acts[c.name] = mix.clipAction(c);
  const k = { holder, root, mix, acts, bones, cur: null, armR: bones['arm-right'], armL: bones['arm-left'], wR: 0, wL: 0, tR: [0, 0, 0], tL: [0, 0, 0] };
  play(k, 'idle', 0);
  return k;
}
export function play(k, name, fade = .12, speed = 1) {
  const a = k.acts[name]; if (!a) return;
  a.timeScale = speed;
  if (k.cur === name) return;
  const old = k.cur && k.acts[k.cur];
  a.reset(); a.setLoop(name === 'jump' ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true; a.enabled = true; a.setEffectiveWeight(1);
  if (old && fade > 0) a.crossFadeFrom(old, fade, false); else if (old) old.stop();
  a.play(); k.cur = name;
}
// hand position on the right arm bone (bone space: the arm points along -x)
export function attachRacket(k, racket) {
  const hand = new THREE.Group(); hand.position.set(-.2, 0, .01);
  hand.scale.setScalar(.67 / HEIGHT); // undo the model's scale so the racket stays the same size
  racket.position.set(0, 0, 0); racket.rotation.set(0, 0, -Math.PI / 2); // racket handle along the arm
  hand.add(racket); k.armR.add(hand); k.hand = hand; return hand;
}
// after the clips: blend the arms toward a pose. Euler XYZ, right arm: z>0 lowers the arm, y>0 brings it forward,
// x>0 tilts it forward from overhead. Left arm mirrors z (z>0 raises it) and y (y<0 brings it forward).
export function update(k, dt) {
  k.mix.update(dt);
  for (const [arm, w, t] of [[k.armR, k.wR, k.tR], [k.armL, k.wL, k.tL]]) {
    if (w <= .001) continue;
    arm.rotation.x += (t[0] - arm.rotation.x) * w; arm.rotation.y += (t[1] - arm.rotation.y) * w; arm.rotation.z += (t[2] - arm.rotation.z) * w;
  }
}
