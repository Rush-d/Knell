// Fun layer: stunt rings, ring courses, mega ramps and air-time scores; picture-and-voice missions from
// townsfolk with a ❗ over their head; and the Toy Shop (hats, shirts, capes, trails, car paint, pet tricks).
// Everything is shown with pictures and spoken out loud, so it works for kids who can't read yet.
import { G, THREE, CFG, PAL, rand, pick, clamp, lerp, mat, mesh, sph, cyl, tor, cone, rbox, heightAt, SFX, tone, say, toast, addCoins, burst, particle, persist, hex, canvasTex } from './core.js';
import { spawnPed, spawnAnimal, setHat } from './actors.js';
import { ROADS } from './world.js';

const css = document.createElement('style');
css.textContent = `
#pic{position:fixed;left:50%;top:18%;transform:translate(-50%,-10px) scale(.9);display:flex;gap:10px;align-items:center;background:#fffdf6;border-radius:28px;padding:14px 22px;box-shadow:0 10px 0 #0002,0 0 0 6px #ffd23f;font-size:min(11vw,60px);line-height:1;white-space:nowrap;opacity:0;pointer-events:none;transition:.25s;z-index:30}
#pic.on{opacity:1;transform:translate(-50%,0) scale(1)}
#stunt{position:fixed;left:50%;top:30%;transform:translate(-50%,0) scale(.6);display:flex;gap:14px;align-items:center;font:800 min(8vw,40px)/1 "Baloo 2",system-ui,sans-serif;color:#fff;text-shadow:0 4px 0 #2b2140,0 0 12px #0006;opacity:0;pointer-events:none;transition:.2s;z-index:29;white-space:nowrap}
#stunt.on{opacity:1;transform:translate(-50%,0) scale(1)}
#stunt b{color:#ffd23f;font-size:1.25em}
.ts-tabs{display:flex;gap:6px;justify-content:space-between;margin:0 0 10px}
.ts-tabs button{flex:1;font-size:26px;min-height:48px;border-radius:14px;border:0;background:#f1ecff}
.ts-tabs button.on{background:#ffd23f;box-shadow:0 3px 0 #c99a00}
.ts-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.ts-card{display:flex;flex-direction:column;align-items:center;gap:4px;border:0;border-radius:18px;padding:10px 4px;background:#fff;box-shadow:0 3px 0 #0001,0 0 0 2px #eee inset;font:700 15px "Baloo 2",system-ui}
.ts-card i{font-style:normal;font-size:40px;line-height:1.1;display:grid;place-items:center;width:52px;height:52px;border-radius:50%}
.ts-card.own{box-shadow:0 0 0 3px #7bdc5c inset}
.ts-card.on{background:#eaffdf;box-shadow:0 0 0 4px #2ec46a inset}
.ts-card.no{animation:tsno .3s}
@keyframes tsno{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
body:has(#phone.on) #pic,body:has(#phone.on) #stunt{visibility:hidden!important}
.ts-bal{font:800 22px "Baloo 2",system-ui;text-align:center;margin:0 0 8px}`;
document.head.appendChild(css);
const pic = document.createElement('div'); pic.id = 'pic'; document.body.appendChild(pic);
const stuntEl = document.createElement('div'); stuntEl.id = 'stunt'; document.body.appendChild(stuntEl);
let picT = 0, stuntT = 0;
export function showPicture(emojis, dur = 4.5) { pic.innerHTML = emojis.map(e => `<span>${e}</span>`).join(''); pic.classList.add('on'); picT = dur; }
function showStunt(html, dur = 2.2) { stuntEl.innerHTML = html; stuntEl.classList.add('on'); stuntT = dur; }

// ---------- emoji sprites (always visible markers) ----------
const etex = new Map();
function emojiTex(e) { if (!etex.has(e)) etex.set(e, canvasTex(128, 128, x => { x.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 64, 70); })); return etex.get(e); }
const helpTex = canvasTex(256, 150, x => {
  x.fillStyle = '#fff'; x.strokeStyle = '#ff3b5c'; x.lineWidth = 10; x.beginPath(); x.roundRect(10, 10, 236, 100, 40); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(110, 106); x.lineTo(128, 142); x.lineTo(146, 106); x.closePath(); x.fill(); x.beginPath(); x.moveTo(108, 112); x.lineTo(128, 142); x.lineTo(148, 112); x.stroke();
  x.fillStyle = '#fff'; x.fillRect(104, 100, 48, 12);
  x.font = '900 62px "Baloo 2",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ff3b5c'; x.fillText('HELP!', 128, 64);
});
function helpBubble() { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: helpTex, depthTest: false, fog: false, transparent: true })); sp.renderOrder = 8; G.scene.add(sp); return sp; }
function emojiSprite(e, s = 2.4) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(e), depthTest: false, fog: false, transparent: true })); sp.renderOrder = 7; sp.scale.setScalar(s); G.scene.add(sp); return sp; }

// =====================================================================
// STUNTS
// =====================================================================
const rings = [];
const ringGeo = new THREE.TorusGeometry(5, .45, 10, 40);
function makeRing(x, y, z, yaw, o = {}) {
  const m = new THREE.Mesh(ringGeo, mat(o.color ?? 0xffd23f, { emissive: o.emis ?? 0x7a5200 })); m.position.set(x, y, z); m.rotation.y = yaw; m.scale.setScalar(o.s ?? 1);
  G.scene.add(m); const r = { m, x, y, z, nx: Math.sin(yaw), nz: Math.cos(yaw), r: 5 * (o.s ?? 1) - .4, cd: 0, course: o.course ?? null, idx: o.idx ?? 0 }; rings.push(r); return r;
}
// rings over every ramp's flight path, plus the mega ramps
const MEGA = [{ x: -126, z: -262, dx: 1, dz: 0, l: 30, w: 14, h: 13 }, { x: -170, z: 200, dx: 1, dz: 0, l: 30, w: 12, h: 12 }];
function buildStunts() {
  for (const r of MEGA) {
    G.ramps.push(r);
    const s = new THREE.Shape(); s.moveTo(-r.l / 2, 0); s.lineTo(r.l / 2, 0); s.lineTo(r.l / 2, r.h); s.lineTo(-r.l / 2, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: r.w, bevelEnabled: true, bevelThickness: .3, bevelSize: .3, bevelSegments: 2 }); geo.translate(0, 0, -r.w / 2);
    const m = mesh(geo, mat(0xff4f8b), r.x, 0, r.z, G.scene); m.rotation.y = Math.atan2(-r.dz, r.dx);
    for (let k = 0; k < 6; k++) { const st = mesh(rbox(.5, .5, r.w + .4, .1), mat(0xffffff), r.x + r.dx * (-r.l / 2 + k * r.l / 6 + 2), (k * r.l / 6 + 2) / r.l * r.h + .2, r.z, G.scene); st.rotation.y = Math.atan2(-r.dz, r.dx); st.rotation.z = Math.atan2(r.h, r.l); }
    const sup = mesh(rbox(1, r.h, r.w, .2), mat(0xffd23f), r.x + r.dx * (r.l / 2 - .5), r.h / 2, r.z + r.dz * (r.l / 2 - .5), G.scene); sup.rotation.y = Math.atan2(-r.dz, r.dx);
    const yaw = Math.atan2(r.dx, r.dz);
    [[16, 19], [30, 21], [44, 18]].forEach(([d, y]) => makeRing(r.x + r.dx * (r.l / 2 + d), y, r.z + r.dz * (r.l / 2 + d), yaw, { s: 1.15, color: 0xff7eb6, emis: 0x6a1a40 }));
    const flag = emojiSprite('🚀', 3); flag.position.set(r.x - r.dx * (r.l / 2 + 4), 4, r.z - r.dz * (r.l / 2 + 4));
  }
  for (const r of G.ramps) { if (MEGA.includes(r)) continue; const d = 10 + r.h * 1.6; makeRing(r.x + r.dx * (r.l / 2 + d), r.h + 3.5 + r.h * .35, r.z + r.dz * (r.l / 2 + d), Math.atan2(r.dx, r.dz)); }
  // a couple of high rings to reach with Boing Pads and the rope
  const p = G.spots.park; makeRing(p.x, 11, p.z, 0); makeRing(p.x + 12, 16, p.z + 8, Math.PI / 2, { color: 0x7be0ff, emis: 0x0a4a6a });
  // ring courses: step on the start pad to race through them
  COURSES.push(...(G.extraCourses || []));
  COURSES.forEach((c, ci) => {
    c.rings = c.pts.map(([x, y, z, yaw], i) => { const r = makeRing(x, y, z, yaw, { course: ci, idx: i, color: 0x7bdc5c, emis: 0x1d5a10 }); r.m.visible = false; return r; });
    const gy = heightAt(c.start[0], c.start[1]);
    c.pad = mesh(cyl(4, 4, .25, 28), mat(0x7bdc5c, { emissive: 0x1d5a10 }), c.start[0], gy + .13, c.start[1], G.scene); c.flag = emojiSprite('🏁', 3.2); c.flag.position.set(c.start[0], gy + 4.5, c.start[1]);
  });
}
const COURSES = [
  { name: 'Stunt park', start: [-150, -236], pts: [[-104, 6, -238, Math.PI / 2], [-66, 12, -238, Math.PI / 2], [-30, 6, -252, Math.PI / 2], [10, 4, -238, Math.PI / 2], [66, 15, -238, Math.PI / 2], [120, 5, -238, Math.PI / 2]] },
  { name: 'Beach', start: [-205, 214], pts: [[-140, 19, 200, Math.PI / 2], [-120, 20, 200, Math.PI / 2], [-80, 6, 214, Math.PI / 2], [-30, 4, 222, Math.PI / 2], [30, 4, 214, Math.PI / 2], [90, 4, 205, Math.PI / 2]] },
];
let course = null;
function startCourse(ci) {
  if (G.event) return; const c = COURSES[ci]; let k = 0, t = 0;
  c.rings.forEach(r => r.m.visible = true); c.flag.visible = false; SFX.whistle(); showPicture(['🏁', '➡️', '💍', '💍', '💍', '⏱️']);
  say(G.player, pick(['Ready, set, GO!', 'Here we go!', 'Let\'s race!']), 1.5);
  course = { ci, c, get k() { return k; }, next() { k++; } };
  G.event = {
    update(dt) {
      t += dt; c.rings.forEach((r, i) => { r.m.visible = i >= k; r.m.scale.setScalar(i === k ? 1.1 + Math.sin(G.t * 6) * .06 : .85); });
      const r = c.rings[k]; if (r) step('💍', ['💍'], r.x, r.z, 'Go through the green rings! Fast!', '  ' + (k + 1) + '/' + c.rings.length + '  ⏱️' + t.toFixed(0));
      if (k >= c.rings.length) {
        const best = (G.save.best ??= {})[c.name], prize = Math.max(12, Math.round(70 - t)), rec = !best || t < best; if (rec) { G.save.best[c.name] = t; G.onScore?.(); } persist();
        showStunt(`🏁 <b>${t.toFixed(1)}s</b>${rec ? ' 🏆' : ''} +${prize}🪙`, 3.5); confetti(); G.endEvent?.('', prize); this.cleanup();
      } else if (t > 90) { showStunt('⏱️ 😅', 2); G.endEvent?.('', 0); this.cleanup(); }
    },
    cleanup() { c.rings.forEach(r => { r.m.visible = false; r.m.scale.setScalar(1); }); c.flag.visible = true; course = null; },
  };
}
// air time: big jumps, barrel rolls, flips and rings, paid out on landing
let air = null, lastLand = -9, combo = 1;
const prevPos = new Map();
function subject() { const p = G.player; return p.mode === 'drive' ? p.vehicle : p; }
function updateStunts(dt) {
  const p = G.player, s = subject(), drive = p.mode === 'drive';
  for (const r of rings) { if (r.cd > 0) { r.cd -= dt; if (r.cd <= 0) r.m.material = mat(r.course != null ? 0x7bdc5c : r.m.userData.c ?? 0xffd23f, { emissive: r.course != null ? 0x1d5a10 : 0x7a5200 }); } r.m.rotation.z += dt * .3; }
  // ring passes: did the player (or their car) cross a ring's plane inside the hoop?
  const cy = s.y + (drive ? 1 : 1.1), pp = prevPos.get(s);
  if (pp && !G.room) for (const r of rings) {
    if (!r.m.visible || r.cd > 0 || Math.abs(r.x - s.x) > 30 || Math.abs(r.z - s.z) > 30) continue;
    const s0 = (pp.x - r.x) * r.nx + (pp.z - r.z) * r.nz, s1 = (s.x - r.x) * r.nx + (s.z - r.z) * r.nz; if (s0 === s1 || Math.sign(s0) === Math.sign(s1)) continue;
    const f = s0 / (s0 - s1), ix = lerp(pp.x, s.x, f) - r.x, iy = lerp(pp.y, cy, f) - r.y, iz = lerp(pp.z, s.z, f) - r.z;
    if (Math.hypot(ix, iy, iz) > r.r + (drive ? 1 : .6)) continue;
    if (r.course != null) { if (!course || course.ci !== r.course || course.k !== r.idx) continue; course.next(); }
    else { r.cd = 20; r.m.material = mat(0xd9d4e6); addCoins(2, r.x, r.y, r.z); }
    if (air) air.rings++; SFX.ding(); tone(1318, .2, 'sine', .1, null, .08); burst(r.x, r.y, r.z, 24, [0xffd23f, 0xffffff, 0xff7eb6, 0x7be0ff], 7, .25, .8, 3); G.fovKick = 5; G.hitMarker?.();
  }
  prevPos.set(s, { x: s.x, y: cy, z: s.z });
  // course start pads
  if (!G.event && !G.room) COURSES.forEach((c, ci) => { if (Math.hypot(s.x - c.start[0], s.z - c.start[1]) < 4.2 && s.y < heightAt(c.start[0], c.start[1]) + 2) startCourse(ci); });
  // airtime
  const up = drive ? !s.onGround : !p.onGround && p.state === 'ok' && !G.room;
  if (up) {
    air ??= { t: 0, top: s.y, rings: 0, rolls: 0, flips: 0, wasRoll: false, wasFlip: false, drive };
    air.t += dt; air.top = Math.max(air.top, s.y);
    const rolling = drive ? s.rollT > 0 : p.flipT > 0; if (rolling && !(drive ? air.wasRoll : air.wasFlip)) drive ? air.rolls++ : air.flips++; if (drive) air.wasRoll = rolling; else air.wasFlip = rolling;
  } else if (air) {
    const a = air; air = null; const min = a.drive ? .75 : 1.1;
    if (a.t > min || a.rings) {
      combo = G.t - lastLand < 3 ? Math.min(5, combo + 1) : 1; lastLand = G.t;
      const score = Math.round((a.t * 10 + a.top * 1.5 + a.rolls * 15 + a.flips * 6 + a.rings * 20) * combo), coins = Math.max(1, Math.floor(score / 10));
      addCoins(coins); G.onStunt?.(score);
      const bits = [`✈️ <b>${a.t.toFixed(1)}s</b>`]; if (a.rolls + a.flips) bits.push(`🔄${a.rolls + a.flips}`); if (a.rings) bits.push(`💍${a.rings}`); if (combo > 1) bits.push(`🔥x${combo}`); bits.push(`+${coins}🪙`);
      showStunt(bits.join(' '), 2.2); if (score > 40) { G.cheer?.(s.x, s.z); SFX.yay(); } else tone(880, .15, 'square', .06, 1400);
      if (score > (G.save.bestJump || 0)) { G.save.bestJump = score; persist(); G.onScore?.(); }
    }
  }
}
function confetti() { const s = subject(); for (let i = 0; i < 60; i++) particle(s.x + rand(-2, 2), s.y + 3, s.z + rand(-2, 2), rand(-6, 6), rand(4, 12), rand(-6, 6), pick([0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff]), .2, 1.6, 9, 1); }

// =====================================================================
// MISSIONS: people with a ❗ ask for help with a picture and their voice
// =====================================================================
const givers = []; G.givers = givers;
const GIVER_SPOTS = () => { const p = G.spots.park, b = G.spots.beach; return [[p.x + 22, p.z - 26], [b.x + 30, b.z - 14], [44, -34], [-36, 86]]; };
function spawnGivers() {
  for (const [x, z] of GIVER_SPOTS()) {
    const c = spawnPed({ type: pick(['norm', 'kid', 'grandpa']) }); c.x = x; c.z = z; c.state = 'giver'; c.home = { x, z }; c.giver = true;
    c.mark = helpBubble(); c.callT = 0; c.list = ['kitten', 'balloons', 'ducks', 'gift', 'stunt'].sort(() => Math.random() - .5); c.li = 0; c.cool = 0;
    givers.push(c);
  }
}
let ngT = -1, ngL = [];
function nearestGivers(p) { if (G.t - ngT > 1) { ngT = G.t; ngL = givers.filter(g => g.cool <= 0).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 2); } return ngL; }
function giverFor(p) { return givers.find(g => !G.event && g.cool <= 0 && Math.hypot(g.x - p.x, g.z - p.z) < 2.8); }
G.extraInteract = (p) => { if (G.room || p.mode === 'drive') return null; const g = giverFor(p); return g ? { label: 'Help', icon: '❗', obj: g, act: () => startMission(g) } : null; };

function startMission(g) {
  const kind = g.list[g.li++ % g.list.length], m = MISSIONS[kind](g);
  if (!m) { g.li++; return; }
  g.yaw = Math.atan2(G.player.x - g.x, G.player.z - g.z); g.waving = true; setTimeout(() => g.waving = false, 1500);
  say(g, m.line, 4); showPicture(m.pic, 5); SFX.hey();
  G.event = { update: dt => m.update(dt), cleanup: () => { m.cleanup?.(); g.cool = 8; } };
}
let lastSay = '', sayT = 0, curPic = null;
function step(icon, pics, x, z, sayLine, extra = '') {
  G.objective = { icon, text: pics.join(' ') + extra, x, z, pic: pics, say: sayLine };
  if (sayLine !== lastSay) { lastSay = sayLine; sayT = 28; curPic = pics; showPicture(pics, 3.5); G.speak?.('narrator', sayLine, 2); }
}
G.repeatObjective = () => { const o = G.objective; if (!o) return; showPicture(o.pic || [o.icon], 3.5); if (o.say) G.speak?.('narrator', o.say, 3); };
function win(g, coins, line) {
  say(g, line ?? pick(['Thank you so much!', 'You\'re a hero!', 'Yay! You did it!', 'Wow, amazing!']), 2.5); showPicture(['⭐', '🎉', '+' + coins + '🪙'], 3); confetti();
  g.waving = true; setTimeout(() => g.waving = false, 2000); G.addHonor?.(6); G.endEvent?.('', coins); g.cool = 12;
}
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;
function topSpot(g) { // a flat roof not too far away
  const c = G.colliders.filter(c => c.top && c.top > 6 && c.top < 13 && c.x1 - c.x0 > 6 && c.x1 - c.x0 < 18 && Math.hypot((c.x0 + c.x1) / 2 - g.x, (c.z0 + c.z1) / 2 - g.z) > 20 && Math.hypot((c.x0 + c.x1) / 2 - g.x, (c.z0 + c.z1) / 2 - g.z) < 70);
  if (!c.length) return null; const k = pick(c); return { x: (k.x0 + k.x1) / 2, z: (k.z0 + k.z1) / 2, y: k.top, c: k };
}
const followers = [];
function lead(list, dt) { // animals that follow you in a line
  let prev = subject();
  for (const a of list) {
    const dx = prev.x - a.x, dz = prev.z - a.z, d = Math.hypot(dx, dz), want = 1.6;
    if (d > 22) { a.x = prev.x - dx / d * 2; a.z = prev.z - dz / d * 2; }
    else if (d > want) { const sp = Math.min(32, (d - want) * 5); a.x += dx / d * sp * dt; a.z += dz / d * sp * dt; a.yaw = Math.atan2(dx, dz); a.pivot.rotation.z = Math.sin(G.t * 14 + a.seedX) * .15; }
    prev = a;
  }
}
const MISSIONS = {
  kitten(g) {
    const s = topSpot(g); if (!s) return null;
    const k = spawnAnimal('cat', s.x, s.z, { state: 'perch' }); k.y = s.y; k.g.scale.setScalar(.7); k.seedX = rand(0, 6);
    // a trampoline appears next to the building to help
    const side = { x: s.c.x1 + 3, z: s.z }; G.placePad?.(side.x, side.z);
    let got = false, mewT = 0;
    return {
      line: 'Oh no! My kitten is stuck on the roof! Can you get her down?', pic: ['🐱', '⬆️', '🏠', '🟣'],
      update(dt) {
        const p = G.player;
        if (!got) {
          step('🐱', ['🐱', '⬆️', '🏠'], k.x, k.z, 'Climb up to the kitten on the roof! Bounce on the trampoline!'); k.y = s.y; mewT -= dt; if (mewT <= 0) { mewT = rand(2, 4); SFX.meow(); G.emote?.(k, '😿', 1.5); }
          if (Math.hypot(p.x - k.x, p.z - k.z) < 2.6 && Math.abs(p.y - k.y) < 2.6) { got = true; k.state = 'mfollow'; SFX.meow(); G.emote?.(k, '😻', 2); showPicture(['🐱', '➡️', '🙂'], 3); }
        } else {
          lead([k], dt); step('🙋', ['🐱', '➡️', '🙋'], g.x, g.z, 'You got her! Now take the kitten back to her owner!');
          if (near(k, g, 4.5)) { k.dead = true; k.g.visible = false; win(g, 20, 'My kitty! Thank you, ' + CFG.kid + '!'); }
        }
      },
      cleanup() { k.dead = true; G.scene.remove(k.g); G.critters = G.critters.filter(c => c !== k); },
    };
  },
  balloons(g) {
    const bs = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + rand(-.3, .3), r = rand(10, 22), m = mesh(sph(.9, 14), mat(pick([0xff4f8b, 0xffd23f, 0x3fb8ff, 0x7bdc5c, 0x9b6bff]))); m.scale.set(1, 1.2, 1); G.scene.add(m); bs.push({ m, x: g.x + Math.cos(a) * r, z: g.z + Math.sin(a) * r, y: rand(4, 11), s: rand(0, 6), alive: true }); }
    const prevHit = G.hitTargets; let left = 5;
    const pop = b => { b.alive = false; G.scene.remove(b.m); SFX.pop(); burst(b.x, b.y, b.z, 16, [b.m.material.color.getHex(), 0xffffff], 5, .2, .6); left--; G.hitMarker?.(); };
    G.hitTargets = (x, y, z, pr) => { for (const b of bs) if (b.alive && Math.hypot(b.x - x, b.y - y, b.z - z) < 1.4) { pop(b); return true; } return prevHit?.(x, y, z, pr); };
    return {
      line: 'My party balloons flew away! Can you pop them all?', pic: ['🎈', '🎈', '🎈', '💥'],
      update(dt) {
        const p = G.player, s = subject();
        for (const b of bs) { if (!b.alive) continue; b.y += Math.sin(G.t * 1.3 + b.s) * dt * .6; b.x += Math.sin(G.t * .4 + b.s) * dt * .8; b.m.position.set(b.x, b.y, b.z);
          if (Math.hypot(s.x - b.x, s.y + 1 - b.y, s.z - b.z) < (p.mode === 'drive' ? 3 : 1.8)) pop(b);
          else for (const q of G.props) if (q.mine && !q.gone && Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < 1.5) { pop(b); break; } }
        const n = bs.find(b => b.alive); if (n) step('🎈', ['🎈', '💥'], n.x, n.z, 'Pop the balloons! Jump into them or shoot them!', '  ' + left + ' left');
        if (!left) win(g, 20, 'Pop pop pop! You got them all!');
      },
      cleanup() { bs.forEach(b => G.scene.remove(b.m)); G.hitTargets = prevHit; },
    };
  },
  ducks(g) {
    const pond = G.spots.pond; if (!pond) return null;
    const a0 = rand(0, 6.28), sx = g.x + Math.cos(a0) * 14, sz = g.z + Math.sin(a0) * 14, ducks = [];
    for (let i = 0; i < 4; i++) { const d = spawnAnimal('duck', sx + rand(-4, 4), sz + rand(-4, 4), { state: 'wander' }); d.hx = sx; d.hz = sz; d.g.scale.setScalar(.6); d.seedX = rand(0, 6); ducks.push(d); }
    const line = [];
    return {
      line: 'My baby ducks are lost! Can you take them to the pond?', pic: ['🦆', '🦆', '🦆', '➡️', '💧'],
      update(dt) {
        const s = subject();
        for (const d of ducks) if (!line.includes(d) && Math.hypot(s.x - d.x, s.z - d.z) < 2.6) { line.push(d); d.state = 'mfollow'; SFX.quack(); G.emote?.(d, '💛', 1.2); }
        lead(line, dt);
        if (line.length < ducks.length) { const n = ducks.find(d => !line.includes(d)); step('🦆', ['🦆', '🔍'], n.x, n.z, 'Find the baby ducks! Walk right up to them!', '  ' + line.length + '/4'); }
        else { step('💧', ['🦆', '➡️', '💧'], pond.x, pond.z, 'Now lead the ducks to the pond! They follow you!'); if (line.every(d => Math.hypot(d.x - pond.x, d.z - pond.z) < pond.r + 4)) { line.forEach(d => { d.state = 'swim'; }); win(g, 25, 'Quack quack! They\'re home! Thank you!'); } }
      },
      cleanup() { ducks.forEach(d => { if (d.state === 'mfollow') d.state = 'wander'; d.hx = pond.x; d.hz = pond.z; }); },
    };
  },
  gift(g) {
    const doors = G.doors.filter(d => !d.noTaxi && Math.hypot(d.x - g.x, d.z - g.z) > 50 && Math.hypot(d.x - g.x, d.z - g.z) < 120); if (!doors.length) return null;
    const door = pick(doors), box = new THREE.Group(); mesh(rbox(.8, .8, .8, .1), mat(0xff4f8b), 0, 0, 0, box); mesh(rbox(.84, .84, .18, .05), mat(0xffd23f), 0, 0, 0, box); mesh(rbox(.18, .84, .84, .05), mat(0xffd23f), 0, 0, 0, box); G.scene.add(box);
    const dm = emojiSprite('🏠', 3); dm.position.set(door.x, 5, door.z); let t = 75;
    return {
      line: 'Please take this present to my friend! Quick, before the party starts!', pic: ['🎁', '➡️', '🏠', '⏱️'],
      update(dt) {
        t -= dt; const s = subject(), drive = G.player.mode === 'drive'; const fw = drive ? 0 : .55, yw = drive ? s.yaw : G.player.yaw; box.scale.setScalar(drive ? 1 : .6); box.position.set(s.x + Math.sin(yw) * fw, s.y + (drive ? 2.6 : 1.25) + Math.sin(G.t * 5) * .05, s.z + Math.cos(yw) * fw); box.rotation.y = yw;
        step('🎁', ['🎁', '➡️', '🏠'], door.x, door.z, 'Take the present to the house with the little house sign! Hurry!', '  ⏱️' + Math.ceil(t));
        if (Math.hypot(s.x - door.x, s.z - door.z) < (drive ? 6 : 3.5)) { this.cleanup(); win(g, 15 + Math.floor(t / 4), 'Delivered! You\'re the fastest!'); }
        else if (t <= 0) { showPicture(['⏱️', '😅', '🔁'], 3); say(G.player, 'Oops, too slow! Next time!', 2); G.endEvent?.('', 0); this.cleanup(); }
      },
      cleanup() { G.scene.remove(box); G.scene.remove(dm); },
    };
  },
  stunt(g) {
    let done = false; const R = MEGA.reduce((a, r) => !a || Math.hypot(r.x - g.x, r.z - g.z) < Math.hypot(a.x - g.x, a.z - g.z) ? r : a, null);
    G.onStunt = sc => { if (sc >= 30 && !done) { done = true; G.onStunt = null; win(g, 25, 'WOW! What a jump! You\'re a stunt star!'); } };
    return {
      line: 'I want to see a super big jump! Find a ramp and fly!', pic: ['🚗', '↗️', '✈️', '⭐'],
      update() { step('🚀', ['🚗', '➡️', '🚀', '✈️'], R.x - R.dx * R.l / 2, R.z - R.dz * R.l / 2, 'Get in a car and drive up the big pink ramp! Fly high!'); },
      cleanup() { G.onStunt = null; },
    };
  },
};
function updateGivers(dt) {
  const p = G.player;
  for (const g of givers) {
    g.cool -= dt;
    if (['walk', 'goto', 'idle', 'roam'].includes(g.state)) g.state = 'giver';
    if (g.state === 'giver') { g.x = lerp(g.x, g.home.x, Math.min(1, dt * 2)); g.z = lerp(g.z, g.home.z, Math.min(1, dt * 2)); if (Math.hypot(p.x - g.x, p.z - g.z) < 12) g.yaw = Math.atan2(p.x - g.x, p.z - g.z); }
    const d = Math.hypot(p.x - g.x, p.z - g.z), near2 = nearestGivers(p).includes(g);
    const show = !G.event && g.cool <= 0 && !G.room && near2, avail = !G.event && g.cool <= 0 && !G.room; g.mark.visible = show && d < 60; g.avail = avail;
    if (show) {
      const dc = G.camera.position.distanceTo(g.g.position), k = Math.max(1, dc * .045), bob = Math.abs(Math.sin(G.t * 4)) * .25;
      g.mark.scale.set(3.2 * k, 1.9 * k, 1); g.mark.position.set(g.x, g.y + 2.6 + .95 * k + bob, g.z);
      g.waving = d < 45; g.callT -= dt;
      if (d < 18 && d > 3.5 && g.callT <= 0) { g.callT = 20; say(g, pick(['Help!', 'Over here! Help!', 'Can you help me?', 'Help me please!']), 1.6); }
    }
  }
}

// =====================================================================
// TOY SHOP: hats, shirts, capes, trails, car paint, pet tricks
// =====================================================================
export const SHOP = {
  '🎩': [['hat', 'party', '🎉', 'Party hat', 15], ['hat', 'bunny', '🐰', 'Bunny ears', 20], ['hat', 'chef', '👨‍🍳', 'Chef hat', 25], ['hat', 'cowboy', '🤠', 'Cowboy hat', 30], ['hat', 'propeller', '🌀', 'Propeller cap', 50], ['hat', 'viking', '⚔️', 'Viking helmet', 60], ['hat', 'wizard', '🧙', 'Wizard hat', 80], ['hat', 'crown', '👑', 'Golden crown', 100]],
  '👕': [['shirt', 0xff4f8b, '', 'Pink shirt', 10], ['shirt', 0x3fb8ff, '', 'Blue shirt', 10], ['shirt', 0x7bdc5c, '', 'Green shirt', 10], ['shirt', 0xff8f45, '', 'Orange shirt', 10], ['shirt', 0x9b6bff, '', 'Purple shirt', 10], ['shirt', 0x2b2140, '', 'Ninja black', 20], ['shirt', 0xffffff, '', 'Snow white', 15], ['shirt', 0xffc93c, '', 'Gold shirt', 60]],
  '🦸': [['cape', 0xff3b4f, '', 'Red hero cape', 40], ['cape', 0x3f6bff, '', 'Blue hero cape', 40], ['cape', 0x9b6bff, '', 'Magic cape', 50], ['cape', 0xffc93c, '', 'Golden cape', 90]],
  '✨': [['trail', 'sparkle', '✨', 'Sparkle trail', 30], ['trail', 'hearts', '💖', 'Heart trail', 40], ['trail', 'stars', '⭐', 'Star trail', 50], ['trail', 'rainbow', '🌈', 'Rainbow trail', 60]],
  '🚗': [['paint', 0xff7eb6, '', 'Bubblegum car', 30], ['paint', 0x2b2140, '', 'Midnight car', 40], ['paint', 0x7be0ff, '', 'Ice car', 40], ['paint', 0xffc93c, '', 'Golden car', 80]],
  '🐶': [['trick', 'spin', '🌀', 'Spin trick', 15], ['trick', 'jump', '⤴️', 'Jump trick', 20], ['trick', 'dance', '💃', 'Dance trick', 30], ['trick', 'flip', '🤸', 'Backflip trick', 40]],
};
const idOf = it => it[0] + ':' + it[1];
function owned(it) { const S = G.save; if (it[0] === 'hat') return S.hats.includes(it[1]); return (S.own ??= []).includes(idOf(it)); }
function equipped(it) { const S = G.save; return it[0] === 'hat' ? S.hat === it[1] : it[0] === 'trick' ? owned(it) : S[it[0]] === it[1]; }
function equip(it) {
  const S = G.save, k = it[0], v = it[1];
  if (k === 'hat') { S.hat = S.hat === v ? null : v; setHat(G.player, S.hat); }
  else if (k === 'trick') { G.petTrick?.(v); }
  else { S[k] = S[k] === v ? null : v; }
  applyLook(); persist();
}
let tab = '🎩';
export function renderShop(body) {
  body.innerHTML = `<p class="ts-bal">🪙 ${G.save.coins}</p><div class="ts-tabs">${Object.keys(SHOP).map(t => `<button data-t="${t}" class="${t === tab ? 'on' : ''}" aria-label="${t}">${t}</button>`).join('')}</div>
  <div class="ts-grid">${SHOP[tab].map((it, i) => { const o = owned(it), e = o && equipped(it), sw = typeof it[1] === 'number' ? `<i style="background:#${it[1].toString(16).padStart(6, '0')};box-shadow:0 0 0 3px #0001 inset">${it[0] === 'cape' ? '🦸' : it[0] === 'paint' ? '🚗' : ''}</i>` : `<i>${it[2]}</i>`;
    return `<button class="ts-card ${o ? 'own' : ''} ${e ? 'on' : ''}" data-i="${i}" aria-label="${it[3]}">${sw}<span>${e ? '✅' : o ? '👆' : it[4] + ' 🪙'}</span></button>`; }).join('')}</div>`;
  body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; SFX.pop(); renderShop(body); });
  body.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
    const it = SHOP[tab][+b.dataset.i];
    if (!owned(it)) {
      if (G.save.coins < it[4]) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); SFX.buzz(); G.speak?.('narrator', it[3] + '. ' + it[4] + ' coins. Find more coins!', 2); return; }
      addCoins(-it[4]); if (it[0] === 'hat') G.save.hats.push(it[1]); else G.save.own.push(idOf(it)); SFX.yay(); G.speak?.('narrator', it[3] + '!', 2);
    } else G.speak?.('narrator', it[3], 1);
    equip(it); renderShop(body);
  });
}
// ---- look: shirt, cape, trail, car paint ----
let cape = null;
export function applyLook() {
  const p = G.player, S = G.save;
  const shirt = S.shirt ?? hex(CFG.color); p.bodyMat.color.setHex(shirt); p.armMat.color.setHex(shirt);
  if (cape) { cape.parent?.remove(cape); cape = null; }
  if (S.cape != null) {
    const geo = new THREE.PlaneGeometry(.9, 1.25, 1, 4); geo.translate(0, -.62, 0);
    cape = new THREE.Mesh(geo, mat(S.cape, { extra: { side: THREE.DoubleSide } })); cape.position.set(0, 1.55, -.33); p.P.add(cape);
  }
  const v = p.vehicle; if (v && S.paint != null) { v.bodyMat.color.setHex(S.paint); v.baseColor = S.paint; }
}
const TR = { sparkle: [0xffffff, 0xfff3a8, 0xffd23f], hearts: [0xff4f8b, 0xff8fb8, 0xff2e6b], stars: [0xffd23f, 0xffe680, 0xffffff], rainbow: [0xff4f6b, 0xff8f45, 0xffd23f, 0x7bdc5c, 0x3fb8ff, 0x9b6bff] };
let trI = 0;
function updateLook(dt) {
  const p = G.player, s = subject(), sp = Math.hypot(s.vx || 0, s.vz || 0);
  if (cape) { cape.rotation.x = .12 + Math.min(1.2, sp * .07) + Math.sin(G.t * 9) * .06 * Math.min(1, sp / 4) + (p.onGround ? 0 : .5); cape.visible = p.g.visible; }
  const t = G.save.trail; if (t && sp > 3 && !G.room && Math.random() < dt * (12 + sp)) {
    const c = TR[t], col = t === 'rainbow' ? c[trI++ % c.length] : pick(c), drive = p.mode === 'drive';
    particle(s.x + rand(-.4, .4), s.y + (drive ? .6 : .9), s.z + rand(-.4, .4), rand(-.5, .5), t === 'hearts' ? 1.5 : rand(0, 1), rand(-.5, .5), col, t === 'rainbow' ? .32 : .2, t === 'rainbow' ? .9 : .7, t === 'stars' ? -1 : 0);
  }
}
// ---- pet tricks (tap 🐾 near your pet) ----
let trick = null;
G.petTrick = (forced) => {
  const S = G.save, list = ['spin', 'jump', 'dance', 'flip'].filter(k => (S.own ?? []).includes('trick:' + k)); const k = forced || (list.length ? list[(S.trickI = ((S.trickI ?? -1) + 1)) % list.length] : null);
  if (!k || !G.pet) return false; trick = { k, t: 0 }; G.emote?.(G.pet, { spin: '🌀', jump: '⤴️', dance: '💃', flip: '🤸' }[k], 1.4); return true;
};
function updateTrick(dt) {
  if (!trick || !G.pet) return; const pet = G.pet, T = trick; T.t += dt; const u = T.t / .9;
  if (T.k === 'spin') pet.yaw += dt * 14;
  if (T.k === 'jump') pet.pivot.position.y = .35 + Math.sin(Math.min(1, u) * Math.PI) * 1.4;
  if (T.k === 'flip') { pet.pivot.position.y = .35 + Math.sin(Math.min(1, u) * Math.PI) * 1.6; pet.pivot.rotation.x = -Math.min(1, u) * Math.PI * 2; }
  if (T.k === 'dance') { pet.pivot.rotation.z = Math.sin(T.t * 14) * .4; pet.pivot.position.y = .35 + Math.abs(Math.sin(T.t * 10)) * .3; pet.yaw += Math.sin(T.t * 5) * dt * 4; }
  if (T.t > (T.k === 'dance' ? 1.8 : .9)) { pet.pivot.position.y = .35; pet.pivot.rotation.x = 0; pet.pivot.rotation.z = 0; trick = null; burst(pet.x, 1.2, pet.z, 10, [0xff8fb8, 0xffd23f], 3, .18, .6, -1); CFG.pet.type === 'cat' ? SFX.meow() : SFX.woof(); }
}

// ---------- GPS: a road route to the objective, drawn on the map and as arrows on the ground ----------
const RW = 208;
function snap(x, z) {
  let best = null, bd = 1e9;
  for (const r of ROADS) { const d1 = Math.abs(x - r); if (d1 < bd) { bd = d1; best = { x: r, z: clamp(z, -RW, RW), ax: 'v', r }; } const d2 = Math.abs(z - r); if (d2 < bd) { bd = d2; best = { x: clamp(x, -RW, RW), z: r, ax: 'h', r }; } }
  return best;
}
export function route(ax, az, bx, bz) {
  if (Math.hypot(bx - ax, bz - az) < 45 || G.room) return [{ x: ax, z: az }, { x: bx, z: bz }];
  const n = ROADS.length, I = (i, j) => i * n + j, nodes = [];
  for (const x of ROADS) for (const z of ROADS) nodes.push({ x, z });
  const A = snap(ax, az), B = snap(bx, bz), ia = nodes.length, ib = ia + 1; nodes.push(A, B);
  const adj = nodes.map(() => []), link = (i, j) => { const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z); adj[i].push([j, d]); adj[j].push([i, d]); };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (i < n - 1) link(I(i, j), I(i + 1, j)); if (j < n - 1) link(I(i, j), I(i, j + 1)); }
  for (const [k, S] of [[ia, A], [ib, B]]) {
    const ri = ROADS.indexOf(S.r), along = S.ax === 'v' ? S.z : S.x; let lo = -1, hi = -1;
    ROADS.forEach((v, q) => { if (v <= along) lo = q; if (v >= along && hi < 0) hi = q; });
    for (const q of [lo, hi]) if (q >= 0) link(k, S.ax === 'v' ? I(ri, q) : I(q, ri));
  }
  if (A.ax === B.ax && A.r === B.r) link(ia, ib);
  const dist = nodes.map(() => 1e9), prev = nodes.map(() => -1), done = nodes.map(() => false); dist[ia] = 0;
  for (;;) { let u = -1, bd = 1e9; for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; u = i; } if (u < 0 || u === ib) break; done[u] = true; for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; } }
  const path = []; for (let u = ib; u >= 0; u = prev[u]) path.unshift({ x: nodes[u].x, z: nodes[u].z });
  return [{ x: ax, z: az }, ...path, { x: bx, z: bz }];
}
let chev = null, routeT = 0;
const NCH = 18, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function initGPS() {
  const sh = new THREE.Shape(); sh.moveTo(0, .9); sh.lineTo(.9, -.2); sh.lineTo(.5, -.5); sh.lineTo(0, .15); sh.lineTo(-.5, -.5); sh.lineTo(-.9, -.2); sh.closePath();
  const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI);
  chev = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: hex(CFG.color), fog: false, side: THREE.DoubleSide }), NCH);
  chev.frustumCulled = false; chev.renderOrder = 3; chev.count = 0; G.scene.add(chev);
}
function updateGPS(dt) {
  const ob = G.objective, s = subject();
  routeT -= dt; if (!ob) { G.route = null; chev.count = 0; return; }
  if (routeT <= 0 || !G.route) { routeT = .5; G.route = route(s.x, s.z, ob.x, ob.z); }
  // chevrons every 5 m along the route ahead of you
  const R = G.route; let n = 0, acc = -3 - (G.t * 6) % 5;
  for (let i = 0; i < R.length - 1 && n < NCH; i++) {
    const a = R[i], b = R[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < .01) continue; const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    for (let t = Math.max(0, -acc); t < L && n < NCH; t += 5) {
      const x = a.x + ux * t, z = a.z + uz * t; if (Math.hypot(ob.x - x, ob.z - z) < 3) break;
      const fade = 1 - n / NCH, pulse = 1 + Math.sin(G.t * 8 - n * .8) * .12; _p.set(x, heightAt(x, z) + .3, z); _q.setFromEuler(_e.set(0, Math.atan2(ux, uz), 0)); _s.setScalar((1.6 * fade + .7) * pulse);
      chev.setMatrixAt(n++, _m.compose(_p, _q, _s));
    }
    acc = (acc + L) % 5 - 5;
  }
  chev.count = G.room ? 0 : n; chev.instanceMatrix.needsUpdate = true;
  sayT -= dt; if (sayT <= 0 && ob.say) { sayT = 30; G.speak?.('narrator', ob.say, 1); }
}
export function initFun() {
  initGPS();
  buildStunts(); spawnGivers(); applyLook();
  const prevEnter = G.onEnter; G.onEnter = v => { prevEnter?.(v); if (G.save.paint != null) { v.bodyMat.color.setHex(G.save.paint); v.baseColor = G.save.paint; } };
}
export function updateFun(dt) {
  if (picT > 0) { picT -= dt; if (picT <= 0) pic.classList.remove('on'); }
  const ph = document.getElementById('phone')?.classList.contains('on'); pic.style.visibility = stuntEl.style.visibility = ph ? 'hidden' : '';
  if (stuntT > 0) { stuntT -= dt; if (stuntT <= 0) stuntEl.classList.remove('on'); }
  updateStunts(dt); updateGivers(dt); updateLook(dt); updateTrick(dt); updateGPS(dt);
  if (!G.objective) lastSay = '';
}
