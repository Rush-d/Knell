// Boot, camera, day/night and the main loop.
import { G, THREE, CFG, PAL, GRAD, inkMat, rand, pick, clamp, lerp, angDiff, heightAt, insideBuilding, mat, initParticles, updateParticles, initShadows, shadowsBegin, shadow, shadowsEnd, updateBubbles, updateToast, loadSave, hex, engine, seedRandom } from './core.js';
import { buildWorld, setNight, updateClouds } from './world.js';
import { initAir, updateAir } from './air.js';
import { loadKenney } from './kenney.js';
import { updateFeel, updateSplats } from './feel.js';
import { vehicleLod, spawnPed, populate, makeVehicle, placeVehicle, driveVehicle, poseVehicle, vehicleContacts, updateCritters, addProp, updateProps } from './actors.js';
import { createPlayer, tintGun, updateChaos, updatePlayer, updateCops, spawnTraffic, updateTraffic, updateCoins, updateEvents, WEAPONS } from './systems.js';
import { initWeapons, updateWeapons } from './weapons.js';
import { updateInteriors } from './interiors.js';
import { initFun, updateFun } from './fun.js';
import { initCrowd, updateCrowd } from './crowd.js';
import { initNet, updateNet, friendObjective } from './net.js';
import './p2p.js';
import './work.js';
import { waterTick, fishTick, startFishing, stopFishing } from './water.js';
import { initDeep, deepTick, deepPost } from './deep.js';
import { buildTrackSurface, dirtTick } from './dirt.js';
import { initVfx, vfxTick } from './vfx.js';
import { initOwner, ownerTick } from './owner.js';
import { golfTick } from './minigolf.js';
import { rcTick } from './rcrace.js';
import { sealabTick } from './sealab.js';
import { flyStep as flyStepT } from './fly.js';
import { initTennis3D, updateTennis as updateTennis3D } from './tennis.js';
import { setHat } from './actors.js';
import { initGolden, SUNW } from './golden.js';
import { goldenRamp } from './core.js';
import { goldenWater } from './gfx.js';
import { setupGfx, pickQuality, renderFrame, resizeGfx, updateShadows, updateGfx } from './gfx.js';
import { initTargets, updateTargets } from './targets.js';
import { initLife3D, updateAmbience } from './ambience.js';
import { initVoice, speak } from './voice.js';
import { emote, emojiFor, updateFx } from './fx.js';
import { updateLife, startDance, filmStep, partyStep, addHonor, fame, makePartyCar } from './life.js';
import { inp, initInput, readInput, clearPresses, updateHUD, setWeaponUI, initPhone, captureShot, updateCamUI, initTennis, updateTennis, initStart } from './ui.js';

loadSave();
try { await Promise.race([document.fonts.load('800 40px "Baloo 2"'), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
const GFXQ = pickQuality(); G.goldenRim = GFXQ !== 'low';
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('view').appendChild(renderer.domElement);
const HAZE = new THREE.Color(0xeef6ff); const scene = new THREE.Scene(); const SKY = new THREE.Color(PAL.sky); scene.background = SKY.clone(); scene.fog = new THREE.Fog(new THREE.Color(0xbfe6ff), 60, 470);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .4, 1600);
// gradient sky dome
const skyU = { top: { value: new THREE.Color(0x3fa4ff) }, bot: { value: new THREE.Color(0xc9ecff) } };
const dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 24, 16), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying float h; void main(){ gl_FragColor = vec4(mix(bot, top, smoothstep(-.02, .45, h)), 1.); }' }));
dome.renderOrder = -1; scene.add(dome);
const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.MeshBasicMaterial({ color: 0xfff3a8, fog: false })); scene.add(sunDisc);
Object.assign(G, { scene, camera, renderer, camYaw: Math.PI });

const hemi = new THREE.HemisphereLight(0x9cc2ff, 0xe8c896, .95); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1da, 1.45); sun.position.set(60, 90, 40); scene.add(sun);
const fill = new THREE.DirectionalLight(0xe4ecff, 0); fill.position.set(-40, 30, -40); scene.add(fill);

initParticles(); initShadows(); initVfx();
await loadKenney(); // ready-made vehicle models; loaded before seeding so nothing async can use the seeded random numbers
const unseed1 = seedRandom(20261222);
buildWorld(); initDeep(); buildTrackSurface(); initOwner(); G.dome = dome;
for (const [k, x, z, y] of G.spawnProps) addProp(k, x, z, y ?? null);
for (const r of G.ramps) for (const s of [-1, 1]) addProp('cone', r.x - r.dx * (r.l / 2 + 1) + r.dz * s * (r.w / 2 + .6), r.z - r.dz * (r.l / 2 + 1) - r.dx * s * (r.w / 2 + .6));
populate();
G.baseCritters = G.critters.slice(); unseed1();
const player = createPlayer(); player.g.scale.setScalar(.86); // a bit smaller in the world, so the town feels bigger
initWeapons(); initTargets(); initLife3D(); initCrowd(); initFun(); initNet(); if (G.save.hat) setHat(player, G.save.hat);
setupGfx(renderer, scene, camera, sun, GFXQ); initAir(GFXQ);
if (GFXQ !== 'low') { initGolden(renderer, scene, camera, GFXQ); dome.visible = false; sunDisc.visible = false; G.cloudMesh?.forEach(m => m.visible = false); }
// stunt park toys: bowling and a crate pyramid
const unseed2 = seedRandom(77), v0 = G.vehicles.length;
G.pins = [];
for (let k = 0; k < 4; k++) for (let j = 0; j <= k; j++) G.pins.push(addProp('pin', 132 + k * 1.9, -268 + (j - k / 2) * 2));
G.bball = addProp('bball', 98, -268);
for (let row = 0; row < 5; row++) for (let k = 0; k < 5 - row; k++) addProp('crate', -128 + (k - (4 - row) / 2) * 1.12, -236, .5 + row * 1.06);
for (let i = 0; i < 12; i++) addProp('crate', -60 + (i % 3) * 1.1, -262 + Math.floor(i / 3) * 0, .5 + Math.floor(i / 3) * 1.06);

// parked vehicles
const start = makeVehicle(CFG.startVehicle in { car: 1, moto: 1, bike: 1, truck: 1 } ? CFG.startVehicle : 'car', hex(CFG.color)); placeVehicle(start, 12, -34.5, Math.PI / 2);
const others = [['moto', 0x2ed1a8, 0, -34.5, Math.PI / 2], ['bike', 0xffc93c, -6, -29.5, Math.PI / 2], ['car', 0x9b8cff, 24, -34.5, Math.PI / 2],
  ['truck', 0x4dabf7, 70, 45, -Math.PI / 2], ['car', 0xff6b5b, 92, 46, Math.PI], ['moto', 0xff7eb6, 80, 46, Math.PI], ['bike', 0xff9f5a, -72, 37, 0],
  ['dirt', 0xff8a3d, -283, -54, Math.PI], ['dirt', 0x3fb8ff, -283, -26, 0], ['dirt', 0x2ed15a, 24, -232, Math.PI / 2],
    ['drone', 0xff4f8b, 9, -27, Math.PI], ['heli', 0xff6b5b, -150, 222, 0], ['heli', 0x4dabf7, 322, 92, Math.PI], ['plane', 0xffc93c, 300, -125, 0], ['drone', 0x2ed1a8, 316, -58, -Math.PI / 2],
    ['car', 0xffc93c, 124, -80, 0], ['truck', 0xff9f5a, -124, 80, Math.PI], ['car', 0xffffff, -36, -140, Math.PI], ['moto', 0xffc93c, 20, -232, Math.PI / 2], ['car', 0xff4f8b, -20, -232, Math.PI / 2], ['bike', 0x2ed1a8, 30, 216, 0], ['car', 0x7bdc5c, 160, 196, -Math.PI / 2]];
if (CFG.startVehicle !== 'car') others.push(['car', 0xff7eb6, 36, -34.5, Math.PI / 2]);
for (const [t, c, x, z, y] of others) { if (t === CFG.startVehicle && x === 0 && z === -34.5) continue; placeVehicle(makeVehicle(t, c), x, z, y); }
spawnTraffic(10);
G.baseVehicles = G.vehicles.slice(v0); unseed2();
G.baseCritters.forEach((c, i) => c.netI = i); G.baseVehicles.forEach((v, i) => v.netI = i);

// objective marker
G.marker = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), new THREE.MeshToonMaterial({ color: hex(CFG.color), emissive: hex(CFG.color), emissiveIntensity: .35, gradientMap: GRAD, fog: false }));
G.marker.add(new THREE.Mesh(G.marker.geometry, inkMat(.15))); G.marker.scale.y = 1.4; G.marker.visible = false; scene.add(G.marker);

initInput(); initPhone(); initTennis(); initTennis3D(); initVoice(); G.speak = speak; G.emote = emote; G.emojiFor = emojiFor;
Object.assign(G, { startDance, filmStep, partyStep, addHonor, fame, makeVehicleT: makeVehicle, placeVehicleT: placeVehicle, spawnPedT: spawnPed, startFishing, stopFishing });
G.traffic.filter(v => v.type === 'car').slice(0, 2).forEach(makePartyCar);
G.onWeapon = setWeaponUI; setWeaponUI(WEAPONS[0]); tintGun();
document.getElementById('coinN').textContent = G.save.coins; G.onHonor?.(0);
initStart(() => { G.started = true; });
// compile every shader now, while the start screen is up, so nothing stalls the first time
// you walk up to something new (the 'skipping' when walking around)
try {
  const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  renderer.compile(scene, camera); hidden.forEach(o => o.visible = false);
} catch (e) { console.warn('prewarm', e); }
document.getElementById('play').disabled = false; document.getElementById('play').textContent = 'Play';

// save/restore across page updates
try { const h = window.claude?.hot; h?.snapshot?.(() => ({ save: G.save })); h?.ready?.(d => { if (d?.save) { Object.assign(G.save, d.save); document.getElementById('coinN').textContent = G.save.coins; } }); } catch (e) { }

// ---------------- camera ----------------
const camPos = new THREE.Vector3(0, 30, -60), look = new THREE.Vector3(), tmp = new THREE.Vector3();
function updateCamera(dt) {
  const p = G.player, drive = p.mode === 'drive', v = p.vehicle;
  G.lookT = Math.max(0, (G.lookT || 0) - dt);
  if (G.camDrag) { G.camYaw += G.camDrag; G.camDrag = 0; }
  const moving = drive ? Math.abs(v.fwd || 0) > 2 : Math.hypot(p.vx, p.vz) > 1;
  if (G.lookT <= 0 && !(G.aimT > 0)) G.aimPitch = lerp(G.aimPitch || 0, 0, Math.min(1, dt * 1.5));
  if (!drive && G.aimT > 0) { /* aiming: camera stays where the player points it */ }
  else if (G.lookT <= 0 && moving) { const want = drive ? (v.fwd < -1 ? v.yaw : v.yaw) : p.yaw; G.camYaw += angDiff(G.camYaw, want) * Math.min(1, dt * (drive ? 3 : 1.6)); }
  const sp = drive ? Math.abs(v.fwd || 0) : 0;
  if (drive && v.fly) G.camYaw += angDiff(G.camYaw, v.yaw) * Math.min(1, dt * (v.type === 'plane' ? 4 : 3));
  // street-level camera (like the classic GTA chase cam): low, close behind, looking down the road so the town feels big
  let dist = drive ? (v.type === 'heli' ? 16 : v.type === 'plane' ? 19 : v.type === 'drone' ? 6 : v.type === 'truck' || v.type === 'van' ? 15.5 : v.type === 'car' || v.type === 'cop' ? 13 : 11) + sp * .04 : G.room ? 5.5 : 11,
    h = drive ? (v.type === 'heli' ? 6 : v.type === 'plane' ? 5 : v.type === 'drone' ? 2.2 : v.type === 'truck' || v.type === 'van' ? 3.6 : v.type === 'car' || v.type === 'cop' ? 2.8 : 2.2) : G.room ? 3.1 : 2.1;
  const lookDy = drive && v.fly ? .6 : G.room ? .6 : -.7; // aim a little below the head so the horizon sits high
  if (innerWidth < innerHeight && !G.room) { const k = drive && !v.fly ? 1 : drive ? 1.25 : 1; dist *= k; h *= drive && v.fly ? k * .96 : 1; }
  const fx = Math.sin(G.camYaw), fz = Math.cos(G.camYaw);
  G.aimBlend = lerp(G.aimBlend || 0, !drive && (G.aimT > 0 || G.lookT > 0) ? 1 : 0, Math.min(1, dt * 6));
  const ab = G.aimBlend, pitch = G.aimPitch || 0; dist = lerp(dist, 5.4, ab); h = lerp(h, 2.1, ab) - Math.sin(pitch) * 2.4 * ab;
  const sx = -Math.cos(G.camYaw) * 1.3 * ab, sz = Math.sin(G.camYaw) * 1.3 * ab; // shoulder offset (to the right)
  const tx = p.x + sx, ty = p.y + 1.4, tz = p.z + sz;
  if (p.swimming && p.under) h = .6;
  let cx = tx - fx * dist, cz = tz - fz * dist, cy = ty + h;
  if (p.swimming && p.under) cy = Math.min(cy, -.6);
  if (G.selfie && G.camMode && !drive) { cx = tx + Math.sin(p.yaw) * 4.2; cz = tz + Math.cos(p.yaw) * 4.2; cy = ty + .8; }
  else { // pull in if a building is in the way
    for (let k = 1; k <= 10; k++) { const f = k / 10, sx = lerp(tx, cx, f), sz = lerp(tz, cz, f), sy = lerp(ty, cy, f); if (insideBuilding(sx, sz, sy, .6) || (G.trees || []).some(q => sy < q.h * .55 && Math.abs(sx - q.x) < q.r * .3 && Math.abs(sz - q.z) < q.r * .3)) { const g = Math.max(.35, (k - 1.5) / 10); cx = lerp(tx, cx, g); cz = lerp(tz, cz, g); cy = lerp(ty, cy, g) + (1 - g) * 2; break; } }
  }
  cy = Math.max(cy, heightAt(cx, cz) + 1);
  if (G.room) { const B = G.room.b; cx = clamp(cx, B.x0 - .1, B.x1 + .1); cz = clamp(cz, B.z0 - .1, B.z1 + .1); cy = Math.min(cy, 5.2); }
  tmp.set(cx, cy, cz); if (G.camSnap) { camPos.copy(tmp); G.camSnap = false; } else camPos.lerp(tmp, Math.min(1, dt * (G.selfie ? 10 : ab > .5 ? 14 : drive && !v.fly ? 12 : 7))); // driving: stay close behind the car instead of trailing far back
  // never let the smoothing drag the camera through a wall: if it would end up inside one, jump to the safe spot
  if (!G.room && (insideBuilding(camPos.x, camPos.z, camPos.y, .5) || (G.trees || []).some(q => camPos.y < q.h * .55 && Math.abs(camPos.x - q.x) < q.r * .3 && Math.abs(camPos.z - q.z) < q.r * .3))) camPos.copy(tmp);
  camera.position.copy(camPos);
  if (G.shake > 0) { const t = performance.now() / 1000, k = G.shake * G.shake * 1.6 * (G.calm ? .3 : 1); camera.position.x += (Math.sin(t * 61) + Math.sin(t * 37) * .5) * k; camera.position.y += (Math.sin(t * 53 + 1) + Math.sin(t * 29) * .5) * k; G.shake = Math.max(0, G.shake - dt * 2.2); }
  updateFeel(dt, camera);
  if (G.selfie && G.camMode && !drive) look.set(tx, ty + .5, tz); else {
    const la = drive && !v.fly ? 14 : 12; look.set(tx + fx * la, ty + lookDy + pitch * 4, tz + fz * la);
    if (ab > .01) { const cp = Math.cos(pitch); tmp.set(tx + fx * cp * 30, ty + .35 + Math.sin(pitch) * 30, tz + fz * cp * 30); look.lerp(tmp, ab); }
  }
  camera.lookAt(look);
  if (drive && v.type === 'drone') v.tilt.visible = G.fpv === false;
  if (drive && v.type === 'drone' && G.fpv !== false) { // first-person: sit on the drone's camera, tilt with it
    camera.position.set(v.x + Math.sin(v.yaw) * .5, v.y + .5, v.z + Math.cos(v.yaw) * .5); camPos.copy(camera.position);
    const tp = (v.tP || 0) * .6 - .08; look.set(v.x + Math.sin(v.yaw) * 10 * Math.cos(tp), v.y + .5 - Math.sin(tp) * 10, v.z + Math.cos(v.yaw) * 10 * Math.cos(tp)); camera.up.set(Math.cos(v.yaw) * Math.sin(-(v.tR || 0)), Math.cos(v.tR || 0), -Math.sin(v.yaw) * Math.sin(-(v.tR || 0))); camera.lookAt(look);
  } else camera.up.set(0, 1, 0);
  G.fovKick = Math.max(0, (G.fovKick || 0) - dt * 20) * (G.calm ? .5 : 1); G.sprintFov = lerp(G.sprintFov || 0, G.sprint ? 7 : 0, Math.min(1, dt * 5)); const fpv = drive && v.type === 'drone' && G.fpv !== false, fov = (innerWidth < innerHeight ? 58 : 52) + Math.min(8, sp * .2) + G.fovKick + G.sprintFov + (fpv ? 28 : 0); if (Math.abs(camera.fov - fov) > .1) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * (G.fovKick > 0 ? 12 : 3))); camera.updateProjectionMatrix(); }
}
function attractCamera(t) {
  const a = t * .05; camera.position.set(Math.sin(a) * 120, 55, Math.cos(a) * 120); camera.lookAt(0, 0, 0);
}

// ---------------- day / night ----------------
const C_DAY = new THREE.Color(0xbfe6ff), C_DUSK = new THREE.Color(0xffb38f), C_NIGHT = new THREE.Color(0x2f2a66), T_DAY = new THREE.Color(0x3fa4ff), T_NIGHT = new THREE.Color(0x15123a), T_DUSK = new THREE.Color(0x8e6bd8);
function dayNight() {
  if (G.golden) { // permanent golden hour: low warm sun over the sea, cool sky fill, long shadows
    (G.sunDir ||= new THREE.Vector3()).copy(SUNW); G.light = 1; G.night = false;
    // one strong warm sun; shade is filled only by cool sky from above and warm light bounced off the ground
    hemi.color.setHex(0x96bcff); hemi.groundColor.setHex(0xf0cc94); hemi.intensity = G.room ? 1.7 : .95;
    sun.color.setHex(0xffe6c2); sun.intensity = G.room ? .7 : 3.0;
    if (!G._gSet) { G._gSet = 1; setNight(0); scene.fog.near = 28; scene.fog.far = 900; }
    return;
  }
  const ph = (G.t / 420 + .12) % 1, s = Math.sin(ph * Math.PI * 2);
  const light = clamp(.78 + s * 1.1, 0, 1), dusk = clamp(1 - Math.abs(s + .1) * 3, 0, 1) * (light > .05 ? 1 : 0);
  SKY.copy(C_NIGHT).lerp(C_DAY, light).lerp(C_DUSK, dusk * .6);
  scene.background.copy(SKY); scene.fog.color.copy(SKY).lerp(HAZE, .45 * light);
  skyU.bot.value.copy(scene.fog.color); skyU.top.value.copy(T_NIGHT).lerp(T_DAY, light).lerp(T_DUSK, dusk * .5);
  hemi.color.setHex(0x96bcff); hemi.groundColor.setHex(0xf0cc94); hemi.intensity = G.room ? 1.6 : .6 + light * .75; sun.intensity = G.room ? .7 : .15 + light * 2.6; sun.color.setHex(dusk > .3 ? 0xffb090 : 0xfff2dc);
  const sa = ph * Math.PI * 2; sunDisc.position.set(camera.position.x + Math.cos(sa) * 900, camera.position.y + Math.sin(sa) * 500, camera.position.z - 700); sunDisc.lookAt(camera.position); sunDisc.material.color.setHex(light < .2 ? 0xf4f1ff : 0xfff3a8);
  (G.sunDir ||= new THREE.Vector3()).set(Math.cos(sa) * 900, Math.max(Math.sin(sa) * 500, 260), -700).normalize(); G.light = light;
  dome.position.copy(camera.position);
  setNight(1 - light); G.night = light < .35;
}

// speed lines when going fast
const speedEl = document.getElementById('speed');
function updateSpeedFx(dt) { const p = G.player, v = p.mode === 'drive' ? p.vehicle : null; const sp = v ? Math.abs(v.fwd || 0) : 0; const o = G.started && !G.paused ? clamp((sp - 24) / 16, 0, 1) : 0; speedEl.style.opacity = o.toFixed(2); }

// ---------------- distance culling (keeps phones fast) ----------------
let cullF = 0;
function cull() {
  const cx = camera.position.x, cz = camera.position.z;
  for (const c of G.critters) { const d = Math.hypot(c.x - cx, c.z - cz); c.pivot.visible = d < (c.kind === 'ped' ? 95 : 70); }
  for (const p of G.props) { const far = Math.hypot(p.x - cx, p.z - cz) > 62; if (far !== p.far) { p.far = far; for (const m of p.g.children) m.visible = !far; } }
  for (const v of G.vehicles) { const d = Math.hypot(v.x - cx, v.z - cz); v.tilt.visible = d < 200; vehicleLod(v, d > 52 && v !== G.player.vehicle && !v.fly); }
  // building detail (windows, balconies, shutters…) only near the camera; far away the plain shapes are enough
  for (const m of G.detailTiles || []) { const c = m.geometry.boundingSphere.center; m.visible = Math.hypot(c.x - cx, c.z - cz) - m.geometry.boundingSphere.radius < 90; }
}

// when the host has the phone or tennis open, the shared town keeps living for everyone else
function worldTick(dt) {
  if (!G.tennisOn) G.t += dt; updateTraffic(dt);
  for (const v of G.vehicles) if (v.mode === 'parked' && !v.puppet && !v.phys && (v.bubble || !v.onGround || Math.abs(v.vx) + Math.abs(v.vz) > .05 || v.spin > 0)) driveVehicle(v, {}, dt);
  vehicleContacts(dt); for (const v of G.vehicles) poseVehicle(v, dt); updateCritters(dt, G.t); updateProps(dt);
}
// ---------------- loop ----------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(.05, (now - last) / 1000); last = now; if (G.hitStop > 0) G.hitStop -= rdt;
  // a hit freeze only slows this screen's own player and camera when friends are connected; the shared town keeps running
  const base = (G.fixedDt || rdt) * (G.wheelOpen ? .12 : 1), frz = G.hitStop > 0 ? .08 : 1, shared = G.netRole !== 'solo';
  const dt = base * (shared ? 1 : frz), ldt = base * frz;
  readInput();
  updateNet(rdt); if ((G.tennisOn || G.paused || G.mini) && G.started && G.netRole === 'host' && G.remotes.length) worldTick(dt);
  if (G.mini) { G.updateNotes?.(dt); shadowsBegin(); G.mini.tick(dt, inp); updateParticles(dt); vfxTick(dt); updateFx(dt); shadowsEnd(); updateGfx(dt, G.light ?? 1); updateCrowd(); renderFrame(renderer, scene, camera, rdt); clearPresses(); return; }
  if (G.tennisOn) { G.updateNotes?.(dt); shadowsBegin(); updateTennis3D(dt); updateParticles(dt); vfxTick(dt); updateFx(dt); shadowsEnd(); updateGfx(dt, G.light ?? 1); updateCrowd(); renderFrame(renderer, scene, camera, rdt); clearPresses(); return; }
  const run = G.started && !G.paused;
  if (run) {
    G.t += dt; const t = G.t;
    shadowsBegin();
    waterTick(dt); deepTick(dt); dirtTick(dt); ownerTick(dt); golfTick(); rcTick(); sealabTick(dt); if (G.fishing) { inp.x = inp.y = 0; inp.jump = inp.fire = inp.jumpP = inp.actP = false; }
    updatePlayer(inp, ldt, t); fishTick(dt);
    updateTraffic(dt); updateCops(dt);
    for (const v of G.vehicles) if (v.fly && v.mode === 'parked' && !v.puppet && (v.spinUp > 0 || !v.onGround)) flyStepT(v, {}, dt);
    for (const v of G.vehicles) if (v.mode === 'parked' && !v.fly && !v.puppet && !v.phys && (v.bubble || !v.onGround || Math.abs(v.vx) + Math.abs(v.vz) > .05 || v.spin > 0)) driveVehicle(v, {}, dt);
    vehicleContacts(dt);
    for (const v of G.vehicles) poseVehicle(v, dt);
    updateCritters(dt, t); updateProps(dt); updateWeapons(dt); updateCoins(dt, t); updateEvents(dt); updateChaos(dt); updateLife(dt); updateTargets(dt); updateFun(dt); friendObjective(); updateAmbience(dt, G.night);
    updateParticles(ldt); vfxTick(ldt); updateFx(ldt); updateSplats(dt);
    if ((++cullF & 7) === 0) cull();
    if (player.mode === 'foot') shadow(player.x, player.z, .6);
    shadowsEnd();
    for (const b of G.brushes) b.rotation.y += dt * 6;
    updateClouds(dt); updateShadows(dt, player); updateGfx(dt, G.light ?? 1); updateAir(dt); updateInteriors(dt);
    if (G.pizzaSign) G.pizzaSign.rotation.y += dt * .8;
    if (G.heart) { const u = G.heart.userData; u.pulse = Math.max(0, (u.pulse || 0) - dt); const s = .9 * (1 + Math.sin(t * (u.pulse ? 14 : 3)) * (u.pulse ? .2 : .05)); G.heart.scale.setScalar(s); }
    dayNight(); deepPost(dt);
    updateCamera(ldt);
    updateHUD(dt); G.updateNotes?.(dt);
  } else if (!G.started) { attractCamera(now / 1000); shadowsBegin(); updateCritters(0.016, now / 1000); for (const v of G.vehicles) poseVehicle(v, .016); shadowsEnd(); }
  else { engine(0, false); }
  updateCrowd(); renderFrame(renderer, scene, camera, rdt);
  if (G.wantShot) { G.wantShot = false; captureShot(renderer.domElement); }
  updateBubbles(run ? dt : 0); updateToast(rdt); updateCamUI(); updateSpeedFx(rdt);
  clearPresses();
}
// first frame for the critters' bubbles etc.
shadowsBegin(); shadowsEnd();
requestAnimationFrame(frame);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); resizeGfx(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
window.__G = G; window.__W = WEAPONS; G.THREE = THREE;
