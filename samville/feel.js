// Weight and snap, after Lampblack's FEEL: trauma that falls off with distance, a spring camera kick,
// a camera dip on landings, a tiny freeze on big hits, a deep thump and a phone buzz. Only the player
// who is involved feels it: nothing here touches the shared world, and in multiplayer the freeze only
// slows this screen's own player and camera (see main.js).
import { G, THREE, clamp, tone, noise } from './core.js';

const kp = new THREE.Vector3(), kv = new THREE.Vector3(), _d = new THREE.Vector3();
let dipP = 0, dipV = 0;
const calm = () => !!G.calm;
try { G.calm = localStorage.getItem('samville_calm') === '1'; } catch (e) { }
export function setCalm(on) { G.calm = !!on; try { localStorage.setItem('samville_calm', on ? '1' : '0'); } catch (e) { } }

// power ~ 1 (small bump) .. 10 (huge boom). x,y,z = where it happened.
G.feel = (x, y, z, power, o = {}) => {
  const p = G.player; if (!p) return;
  const d = Math.hypot(x - p.x, (y ?? p.y) - p.y, z - p.z), fall = clamp(1 - d / (o.reach || 28), 0, 1);
  if (fall <= 0) return;
  const pw = power * fall;
  G.shake = Math.max(G.shake || 0, Math.min(.7, pw * .06) * (calm() ? .3 : 1));
  // kick the camera away from the hit
  const c = G.camera; if (c) { _d.set(c.position.x - x, .4, c.position.z - z); const l = _d.length() || 1; kv.addScaledVector(_d, (calm() ? .4 : 1) * Math.min(6, pw * .9) / l); }
  if (d < 14 && pw > 2.5 && !o.noHalt) G.hitStop = Math.max(G.hitStop || 0, clamp(.025 + pw * .005, .03, .06));
  if (pw > 2 && !o.quiet) { tone(Math.max(38, 70 - pw * 3), .35 + pw * .02, 'sine', Math.min(.35, .08 + pw * .03), 30); if (pw > 4) noise(.25, Math.min(.3, pw * .03), 220); }
  if (pw > 3 && d < 14) try { navigator.vibrate?.(Math.round(Math.min(60, 12 + pw * 5))); } catch (e) { }
};
// landing dip: the camera sinks a little and springs back
G.feelLand = fall => { dipV -= Math.min(4.5, fall * .28) * (calm() ? .5 : 1); };

export function updateFeel(dt, camera) {
  dt = Math.min(dt, .05);
  // springs: stiff and well damped so they snap and settle
  kv.addScaledVector(kp, -220 * dt); kv.multiplyScalar(Math.exp(-15 * dt)); kp.addScaledVector(kv, dt);
  dipV += (-dipP * 200 - dipV * 17) * dt; dipP += dipV * dt;
  camera.position.add(kp); camera.position.y += dipP;
}

// ---------- toy-weapon splashes: a bright pop of light and a colour splat on whatever ground it hits ----------
import { heightAt, burst, particle, contactTex } from './core.js';
import { flash } from './fx.js';
const SPL = 70; let splM = null, splI = 0; const splT = new Float32Array(SPL), splS = new Float32Array(SPL);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);
const KCOL = { bubble: 0xbfe9ff, balloon: 0xffd23f, rope: 0xff6b5b, pad: 0x3fb8ff, rocket: 0xff8f45, ball: 0xff4f8b, air: 0x7be0ff, nerf: 0xff8f45, goo: 0x7bdc5c };
G.splash = (x, y, z, color = 0xffffff, size = 1) => {
  if (!splM) {
    splM = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: contactTex(), transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), SPL);
    splM.frustumCulled = false; splM.renderOrder = 1; splM.count = 0; splM.castShadow = false; splM.userData.sh = 1; G.scene.add(splM);
  }
  if (!calm()) flash(x, y + .3, z, color, 2.6 * size, .16);
  burst(x, y + .2, z, 10, [color, 0xffffff], 5, .18, .45, 9);
  const gy = heightAt(x, z); if (y - gy > 2.5) return; // only splat the ground when it is near
  const i = splI; splI = (splI + 1) % SPL; splM.count = Math.max(splM.count, splI); splT[i] = 8; splS[i] = (.9 + Math.random() * .6) * size;
  _m.compose(_p.set(x, gy + .06, z), _q.setFromAxisAngle(_up, Math.random() * 6.28), _s.set(splS[i], 1, splS[i] * (.7 + Math.random() * .4))); splM.setMatrixAt(i, _m); splM.setColorAt(i, _c.set(color));
  splM.instanceMatrix.needsUpdate = true; if (splM.instanceColor) splM.instanceColor.needsUpdate = true;
};
G.onImpact = (kind, x, y, z, t) => { G.splash(x, y, z, KCOL[kind] ?? 0xffffff, kind === 'rocket' ? 2.2 : 1); if (kind === 'rocket') G.feel(x, y, z, 8); else if (t) G.feel(x, y, z, 2.2, { quiet: true }); };
// a bright streak behind anything flying out of a toy
G.trail = (x, y, z, color) => particle(x, y, z, 0, 0, 0, color, .14, .22, 0);
export function updateSplats(dt) {
  if (!splM) return; let ch = false;
  for (let i = 0; i < splM.count; i++) { if (splT[i] <= 0) continue; splT[i] -= dt; if (splT[i] < 1.5) { splM.getMatrixAt(i, _m); _m.decompose(_p, _q, _s); const k = Math.max(0, splT[i] / 1.5) * splS[i] / Math.max(_s.x, 1e-3); _s.x *= k; _s.z *= k; _m.compose(_p, _q, _s); splM.setMatrixAt(i, _m); ch = true; } }
  if (ch) splM.instanceMatrix.needsUpdate = true;
}
// recoil: the camera pops back toward you a touch, the gun kicks up (systems.js animates p.recoil)
G.feelRecoil = amt => { const c = G.camera; if (!c) return; c.getWorldDirection(_d); kv.addScaledVector(_d, -amt * (calm() ? .5 : 1)); if (G.player) G.player.recoil = Math.max(G.player.recoil || 0, Math.min(.2, amt * .05)); };
