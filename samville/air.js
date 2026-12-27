// Air: small life near the player only (pollen, blowing leaves, a few birds) plus washing that flaps
// in the wind. Each is one instanced draw. Small life is the first thing dropped on Low.
import { G, THREE, GRAD, celPatch, heightAt } from './core.js';

let life = null, birds = null, wash = null, P = [], B = [], on = false;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const WIND = new THREE.Vector2(1.6, .7);
const R = 16;

export function initAir(q) {
  // washing on balconies (every level: it is part of the town)
  const W = G.washing || [];
  if (W.length) {
    const g = new THREE.PlaneGeometry(.42, .55, 1, 3); g.translate(0, -.275, 0);
    const m = new THREE.MeshToonMaterial({ gradientMap: GRAD, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => { celPatch(sh, .15); sh.uniforms.uTime = G.timeU; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float d = -position.y / .55, ph = uTime * 3.1 + ip.x * .7 + ip.z * .3;
      float gust = .55 + .45 * sin(uTime * .37 + ip.x * .05);
      transformed.z += (sin(ph) * .5 + .6) * .22 * d * d * gust + sin(ph * 2.3 + position.x * 9.) * .03 * d;`); };
    m.customProgramCacheKey = () => 'washing';
    wash = new THREE.InstancedMesh(g, m, W.length);
    W.forEach((w, i) => { _m.compose(_p.set(w[0], w[1], w[2]), _q.setFromEuler(_e.set(0, w[3], 0)), _s.set(1, 1, 1)); wash.setMatrixAt(i, _m); wash.setColorAt(i, _c.set(w[4])); });
    wash.userData.static = true; wash.castShadow = false; wash.userData.sh = 1; G.scene.add(wash);
  }
  if (q === 'low') return;
  on = true;
  // pollen and leaves
  const n = 70;
  const lg = new THREE.PlaneGeometry(.12, .08);
  life = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: true }), n);
  life.frustumCulled = false; life.castShadow = false; life.userData.sh = 1;
  for (let i = 0; i < n; i++) {
    const leaf = i < 18;
    P.push({ x: 0, y: -99, z: 0, vy: 0, ph: Math.random() * 9, leaf, s: leaf ? .8 + Math.random() * .6 : .25 + Math.random() * .25 });
    life.setColorAt(i, _c.set(leaf ? [0x6fbf4a, 0xe0a13a, 0x9acd4c, 0xd9783a][i % 4] : [0xfff6d0, 0xffffff, 0xfff0a8][i % 3]));
  }
  G.scene.add(life);
  // birds: little Vs circling high above
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .15, -.6, 0, -.1, 0, 0, -.1, 0, 0, .15, 0, 0, -.1, .6, 0, -.1], 3)); bg.computeVertexNormals();
  const bm = new THREE.MeshBasicMaterial({ color: 0x3a3646, side: THREE.DoubleSide });
  bm.onBeforeCompile = sh => { sh.uniforms.uTime = G.timeU; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += abs(position.x) * sin(uTime * 9. + instanceMatrix[3][0] * .3) * .55;'); };
  bm.customProgramCacheKey = () => 'birdflap';
  birds = new THREE.InstancedMesh(bg, bm, 7);
  birds.frustumCulled = false; birds.castShadow = false; birds.userData.sh = 1;
  for (let i = 0; i < 7; i++) B.push({ a: i * .9, r: 18 + i * 3, h: 22 + (i % 3) * 3, sp: .25 + i * .02, ph: i * 1.7 });
  G.scene.add(birds);
}

function respawn(p, cx, cz, far) {
  const a = Math.random() * Math.PI * 2, d = far ? R * (.7 + Math.random() * .3) : Math.random() * R;
  p.x = cx + Math.cos(a) * d - WIND.x * 2; p.z = cz + Math.sin(a) * d - WIND.y * 2;
  p.y = heightAt(p.x, p.z) + (p.leaf ? 2 + Math.random() * 5 : .5 + Math.random() * 4);
}

export function updateAir(dt) {
  if (!on) return;
  const vis = !G.room && G.started;
  life.visible = birds.visible = vis; if (!vis) return;
  const c = G.player, t = G.timeU.value;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (p.y < -50 || Math.hypot(p.x - c.x, p.z - c.z) > R) respawn(p, c.x, c.z, p.y > -50);
    const gust = .6 + .4 * Math.sin(t * .37 + p.ph);
    if (p.leaf) {
      p.x += (WIND.x * gust * 1.4 + Math.sin(t * 1.3 + p.ph) * .6) * dt; p.z += (WIND.y * gust * 1.4 + Math.cos(t * 1.1 + p.ph) * .6) * dt;
      p.y += (Math.sin(t * 2 + p.ph) * .6 - .45) * dt;
      const gy = heightAt(p.x, p.z) + .05; if (p.y < gy) { p.y = gy; p.x -= WIND.x * gust * 1.2 * dt; } // rests, then gets picked up again
      _q.setFromEuler(_e.set(t * 2.1 + p.ph, t * 1.3 + p.ph * 2, t * .7));
    } else {
      p.x += (WIND.x * gust * .5 + Math.sin(t * .8 + p.ph) * .25) * dt; p.z += (WIND.y * gust * .5 + Math.cos(t * .7 + p.ph) * .25) * dt; p.y += Math.sin(t * 1.1 + p.ph) * .12 * dt;
      _q.copy(G.camera.quaternion);
    }
    _m.compose(_p.set(p.x, p.y, p.z), _q, _s.setScalar(p.s)); life.setMatrixAt(i, _m);
  }
  life.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < B.length; i++) {
    const b = B[i]; b.a += b.sp * dt;
    const x = c.x + Math.cos(b.a) * b.r, z = c.z + Math.sin(b.a) * b.r;
    _q.setFromEuler(_e.set(0, -b.a, 0)); _m.compose(_p.set(x, b.h + Math.sin(t * .5 + b.ph) * 1.5, z), _q, _s.set(1.2, 1, 1.2));
    birds.setMatrixAt(i, _m);
  }
  birds.instanceMatrix.needsUpdate = true;
}
