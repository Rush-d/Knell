// RC plane racing over Samville: fly a little remote-control plane through glowing ring gates.
// Stick: steer (left/right banks, up/down climbs and dives). BOOST button for a burst of speed.
// Bump into a building or the ground and you pop back at the last gate. Beat your best time;
// your best run flies along as a see-through ghost plane to race against.
import { G, THREE, clamp, lerp, rand, pick, mat, mesh, sph, cyl, toast, SFX, tone, noise, addCoins, persist, heightAt } from './core.js';

// the course: a loop round the town, over the park, down the main street, past the beach and back
const GATES = [[0, 18, 60], [60, 22, 40], [100, 30, -10], [80, 16, -80], [20, 12, -110], [-50, 20, -90], [-100, 34, -30], [-90, 14, 50], [-40, 10, 120], [20, 26, 180], [70, 18, 130], [30, 12, 90]];
const GR = 4.2; // ring radius
let R = null, hud = null, gates = [], plane = null, ghost = null;
function makePlane(col, see) {
  const g = new THREE.Group(), m = c => see ? mat(c, { transparent: true, opacity: .35 }) : mat(c);
  mesh(new THREE.CapsuleGeometry(.28, 1.5, 4, 10).rotateX(Math.PI / 2), m(col), 0, 0, 0, g);
  mesh(new THREE.BoxGeometry(3, .08, .55), m(0xffffff), 0, .05, .15, g);
  mesh(new THREE.BoxGeometry(1.2, .06, .35), m(0xffffff), 0, .1, -.85, g);
  mesh(new THREE.BoxGeometry(.06, .5, .35), m(col), 0, .32, -.85, g);
  mesh(sph(.2, 10, 8), m(0x7fd0ff), 0, .22, .35, g);
  const prop = new THREE.Group(); prop.position.z = 1; g.add(prop); mesh(new THREE.BoxGeometry(.9, .08, .04), m(0x2b2140), 0, 0, 0, prop); g.userData.prop = prop;
  g.scale.setScalar(1.6); return g;
}
function build() {
  // keep every ring well above whatever is under it
  for (const q of GATES) { let top = heightAt(q[0], q[2]); for (const c of G.colliders) if (q[0] > c.x0 - 5 && q[0] < c.x1 + 5 && q[2] > c.z0 - 5 && q[2] < c.z1 + 5) top = Math.max(top, c.top ?? c.h); q[1] = Math.max(q[1], top + GR + 3); }
  gates = GATES.map(([x, y, z], i) => {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const ring = mesh(new THREE.TorusGeometry(GR, .35, 10, 40), mat(0xffd23f, { emissive: 0xb07a00 }), 0, 0, 0, g);
    const inner = mesh(new THREE.CircleGeometry(GR - .3, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, g);
    const [nx, , nz] = GATES[(i + 1) % GATES.length], [px, , pz] = GATES[(i + GATES.length - 1) % GATES.length];
    g.rotation.y = Math.atan2(nx - px, nz - pz); g.userData = { ring, inner };
    G.scene.add(g); g.visible = false; return g;
  });
  plane = makePlane(0xff4f8b); G.scene.add(plane); plane.visible = false;
  ghost = makePlane(0xffffff, true); G.scene.add(ghost); ghost.visible = false;
}
export function startRC() {
  if (G.mini || G.tennisOn) return;
  if (!gates.length) build();
  const p = G.player, a = GATES[0], b = GATES[GATES.length - 1];
  R = { x: b[0], y: b[1] + 4, z: b[2], yaw: Math.atan2(a[0] - b[0], a[2] - b[2]), pitch: 0, roll: 0, sp: 22, next: 0, t: 0, lap: [], boost: 1, boostT: 0, crashT: 0, rec: [], recT: 0 };
  for (const g of gates) g.visible = true; plane.visible = true; ghost.visible = !!G.save.rcGhost;
  G.mini = { tick, kind: 'rc' }; document.body.classList.add('tn', 'mini', 'rc'); makeHud(); colorGates();
  toast('Fly through the gold rings! Stick to steer, BOOST to go fast', 3.5); tone(400, .3, 'sawtooth', .05, 900);
}
function endRC() { G.mini = null; document.body.classList.remove('tn', 'mini', 'rc'); for (const g of gates) g.visible = false; plane.visible = ghost.visible = false; hud?.remove(); hud = null; G.camSnap = true; }
function makeHud() {
  hud = document.createElement('div'); hud.id = 'rcH';
  hud.innerHTML = `<style>#rcH{position:fixed;inset:0;z-index:18;pointer-events:none;font-family:"Baloo 2",system-ui;color:#2b2140}
  #rcH .top{position:absolute;left:10px;right:10px;top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;align-items:center}
  #rcH .pill{background:#fffaf5;border-radius:18px;padding:5px 14px;font-weight:900;font-size:17px;box-shadow:0 4px 0 rgba(43,33,64,.2);pointer-events:auto;border:0}
  #rcH .x{background:#ff4f6d;color:#fff}#rcH .bo{position:absolute;right:calc(max(16px,env(safe-area-inset-right)) + 8px);bottom:calc(max(20px,env(safe-area-inset-bottom)) + 30px);width:110px;height:110px;border-radius:50%;border:0;background:#ff8a3d;color:#fff;font:900 22px "Baloo 2";box-shadow:0 7px 0 #c75f1c;pointer-events:auto;touch-action:none}
  #rcH .bo:active{transform:translateY(5px);box-shadow:0 2px 0 #c75f1c}</style>
  <div class="top"><button class="pill x">✕</button><div class="pill" id="rcG"></div><div class="pill" id="rcT"></div></div><button class="bo">BOOST</button>`;
  document.body.appendChild(hud); hud.querySelector('.x').onclick = endRC;
  const bo = hud.querySelector('.bo'); bo.addEventListener('pointerdown', e => { e.preventDefault(); boost(); });
  addEventListener('keydown', kb);
}
function kb(e) { if (!R) return removeEventListener('keydown', kb); if (e.code === 'ShiftLeft' || e.code === 'KeyB' || e.code === 'Space') boost(); }
function boost() { if (!R || R.boostT > 0) return; R.boostT = 1.6; tone(200, .5, 'sawtooth', .07, 800); G.fovKick = 8; }
function colorGates() { gates.forEach((g, i) => { const on = i === R.next, nx = i === (R.next + 1) % gates.length; g.userData.ring.material = mat(on ? 0x5ff6ff : nx ? 0xffd23f : 0xb9b2cc, { emissive: on ? 0x1f8a9a : nx ? 0x7a5a00 : 0x333344 }); g.userData.inner.material.opacity = on ? .22 : .06; }); }
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
function tick(dt, inp) {
  if (!R) return;
  R.t += dt;
  const steer = inp.x || 0, climb = -(inp.y || 0);
  if (R.crashT > 0) { R.crashT -= dt; if (R.crashT <= 0) respawn(); }
  else {
    // arcade flight: bank to turn, stick up/down to climb and dive, the plane rights itself when you let go
    R.roll = lerp(R.roll, -steer * .9, Math.min(1, dt * 5)); R.yaw -= steer * dt * 1.7;
    R.pitch = lerp(R.pitch, climb * .55, Math.min(1, dt * 4));
    R.boostT -= dt; const want = R.boostT > 0 ? 40 : 24; R.sp = lerp(R.sp, want, Math.min(1, dt * (R.boostT > 0 ? 3 : 1.2)));
    const cp = Math.cos(R.pitch); R.x += Math.sin(R.yaw) * cp * R.sp * dt; R.z += Math.cos(R.yaw) * cp * R.sp * dt; R.y += Math.sin(R.pitch) * R.sp * dt;
    R.y = Math.min(R.y, 70);
    // gates
    const gp = GATES[R.next], d = Math.hypot(R.x - gp[0], R.y - gp[1], R.z - gp[2]);
    if (d < GR + 1) passGate();
    // crash into the ground or a building
    let top = heightAt(R.x, R.z); for (const c of G.colliders) if (R.x > c.x0 && R.x < c.x1 && R.z > c.z0 && R.z < c.z1) top = Math.max(top, c.top ?? c.h);
    if (R.y < top + .6) crash();
    if (Math.random() < dt * 30) G.vfx?.glow(R.x - Math.sin(R.yaw) * 2, R.y, R.z - Math.cos(R.yaw) * 2, 0, 0, 0, R.boostT > 0 ? 0xff8a3d : 0xffffff, R.boostT > 0 ? .45 : .2, .6, 0, 0, R.boostT > 0 ? 2.5 : 1.2);
  }
  plane.position.set(R.x, R.y, R.z); plane.rotation.set(0, 0, 0); plane.rotateY(R.yaw); plane.rotateX(-R.pitch); plane.rotateZ(R.roll); plane.userData.prop.rotation.z += dt * 40;
  for (const g of gates) g.userData.ring.rotation.z += dt * .5;
  // ghost of your best run
  R.recT += dt; if (R.recT > .1) { R.recT = 0; R.rec.push([R.x, R.y, R.z, R.yaw]); }
  const gh = G.save.rcGhost; if (gh && ghost.visible) { const k = R.t / .1, i = Math.min(gh.length - 2, Math.floor(k)), f = k - i; if (i >= 0 && gh[i + 1]) { const a = gh[i], b = gh[i + 1]; ghost.position.set(lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)); ghost.rotation.set(0, a[3], 0); ghost.userData.prop.rotation.z += dt * 40; } }
  // chase camera
  const cam = G.camera, bx = R.x - Math.sin(R.yaw) * 9, bz = R.z - Math.cos(R.yaw) * 9;
  cam.position.lerp(new THREE.Vector3(bx, R.y + 3.2 - R.pitch * 3, bz), Math.min(1, dt * 6)); cam.lookAt(R.x + Math.sin(R.yaw) * 6, R.y + 1 + R.pitch * 4, R.z + Math.cos(R.yaw) * 6);
  cam.fov = lerp(cam.fov, (innerWidth < innerHeight ? 70 : 58) + (R.sp - 24) * .4, Math.min(1, dt * 3)); cam.updateProjectionMatrix();
  if (hud) { hud.querySelector('#rcG').textContent = `Ring ${R.next + 1}/${GATES.length}`; hud.querySelector('#rcT').textContent = fmt(R.t) + (G.save.rcBest ? ` · best ${fmt(G.save.rcBest)}` : ''); }
}
function passGate() {
  const g = gates[R.next]; G.vfx?.ring(g.position.x, g.position.y, g.position.z, 0x5ff6ff, GR * 2.2, .4, 2.5);
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; G.vfx?.spark(g.position.x + Math.cos(a) * GR, g.position.y + Math.sin(a) * GR, g.position.z, Math.cos(a) * 6, Math.sin(a) * 6, 0, 0xffd23f, .12, .5, 4); }
  tone(660 + R.next * 40, .12, 'triangle', .09); R.last = R.next; R.next++;
  if (R.next >= GATES.length) return finish();
  colorGates();
}
function finish() {
  const t = R.t, best = G.save.rcBest, nb = !best || t < best;
  if (nb) { G.save.rcBest = t; G.save.rcGhost = R.rec; persist(); }
  SFX.yay?.(); addCoins(nb ? 80 : 30); toast(nb ? `NEW RECORD! ${fmt(t)}` : `Finished in ${fmt(t)}`, 3.5);
  G.vfx?.impact(R.x, R.y, R.z, 0xffd23f, 3, false);
  R = null; setTimeout(endRC, 1800);
}
function crash() { if (R.crashT > 0) return; R.crashT = 1.2; G.vfx?.impact(R.x, R.y, R.z, 0xff8a3d, 1.6, true); noise(.3, .3, 400); tone(120, .3, 'sawtooth', .1, 40); G.shake = .3; toast('Bonk! Back to the last ring', 1.5); }
function respawn() { const g = GATES[R.last ?? GATES.length - 1], n = GATES[R.next]; R.x = g[0]; R.y = g[1]; R.z = g[2]; R.yaw = Math.atan2(n[0] - g[0], n[2] - g[2]); R.pitch = R.roll = 0; R.sp = 20; }
// RC hobby stand at the airfield road, plus a phone app
let stand = null;
export function rcTick() {
  if (!stand && G.spots?.park) { const s = G.spots.park; stand = new THREE.Group(); stand.position.set(s.x - 14, 0, s.z + 14); const p = makePlane(0x4dabf7); p.position.y = 2.4; stand.add(p); stand.userData.p = p; mesh(cyl(.3, .4, 2, 8), mat(0xfff1c4), 0, 1, 0, stand); mesh(cyl(1.4, 1.4, .05, 20), mat(0x7fd0ff), 0, .03, 0, stand); G.scene.add(stand); }
  if (stand && !G.mini && !G.room) { stand.userData.p.rotation.y += .02; const p = G.player, d = Math.hypot(p.x - stand.position.x, p.z - stand.position.z); if (d < 2 && p.mode === 'foot' && !G.rcAsked) { G.rcAsked = true; startRC(); } else if (d > 5) G.rcAsked = false; }
}
G.startRC = startRC;
G.addApp?.('rc', 'RC Racing', '#4dabf7', '<path d="M4 17l9-2 3-9h3l-1 9 9 1v3l-9 1 1 6h-3l-3-6-9-1z" fill="#fff"/>', (body) => {
  body.innerHTML = `<p style="font-weight:700">Fly a little RC plane through ${GATES.length} rings around town. Best time: <b>${G.save.rcBest ? fmt(G.save.rcBest) : 'none yet'}</b>. Your best run flies with you as a ghost.</p><button id="rcGo" style="border:0;border-radius:16px;padding:12px;width:100%;font:900 18px 'Baloo 2';color:#fff;background:#4dabf7">Start a race</button>`;
  body.querySelector('#rcGo').onclick = () => { G.togglePhone?.(); setTimeout(startRC, 150); };
});
G.addApp?.('golf', 'Mini golf', '#3fbf6a', '<path d="M12 4v20" stroke="#fff" stroke-width="3"/><path d="M12 4l10 4-10 4z" fill="#fff"/><circle cx="20" cy="25" r="3.5" fill="#fff"/>', (body) => {
  body.innerHTML = `<p style="font-weight:700">Six crazy holes: bumpers, a windmill and a volcano. Best round: <b>${G.save.golfBest ?? 'none yet'}</b> shots.</p><button id="gGo" style="border:0;border-radius:16px;padding:12px;width:100%;font:900 18px 'Baloo 2';color:#fff;background:#3fbf6a">Play a round</button>`;
  body.querySelector('#gGo').onclick = () => { G.togglePhone?.(); setTimeout(() => G.startGolf?.(), 150); };
});
