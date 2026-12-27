import { iconImage } from './icons.js';
// In-world feedback: emoji speech bubbles that float above characters, and real visual effects
// (shockwave rings, flashes, sparks, splashes) instead of comic words.
import { G, THREE, rand, pick, particle, burst } from './core.js';

// ---------- emoji bubbles (3D sprites, hidden behind walls like real objects) ----------
const TEX = new Map();
function bubbleTex(e, plain = false) {
  const k = e + plain; if (TEX.has(k)) return TEX.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  if (!plain) {
    x.fillStyle = '#fff'; x.strokeStyle = '#2b2140'; x.lineWidth = 7;
    x.beginPath(); x.arc(64, 58, 48, 0, 7); x.moveTo(50, 100); x.lineTo(64, 124); x.lineTo(78, 100); x.fill(); x.stroke();
    x.beginPath(); x.arc(64, 58, 44, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; TEX.set(k, t);
  // a drawn icon when we have one (dark on the white bubble, or white on a coloured disc), emoji otherwise
  const im = iconImage(e, plain ? '#fff' : '#2b2140', () => { draw(); t.needsUpdate = true; });
  const draw = () => {
    if (plain) { x.fillStyle = '#ff4f8b'; x.strokeStyle = '#fff'; x.lineWidth = 8; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.fill(); x.stroke(); }
    if (im && im.complete && im.naturalWidth) x.drawImage(im, plain ? 30 : 30, plain ? 30 : 24, 68, 68);
  };
  if (im) draw();
  else { x.font = `${plain ? 92 : 58}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 64, plain ? 66 : 62); }
  return t;
}
const pool = [];
function getSprite() {
  let s = pool.find(s => !s.userData.on);
  if (!s) { if (pool.length > 24) { s = pool.reduce((a, b) => a.userData.t < b.userData.t ? a : b); } else { s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); s.renderOrder = 5; G.scene.add(s); pool.push(s); } }
  return s;
}
export function emote(ent, emoji, dur = 1.8) {
  if (!ent || !G.player) return;
  if (Math.hypot(ent.x - G.player.x, ent.z - G.player.z) > 60) return;
  let s = pool.find(s => s.userData.on && s.userData.ent === ent) || getSprite();
  s.material.map = bubbleTex(emoji); s.material.needsUpdate = true;
  Object.assign(s.userData, { on: true, ent, t: dur, max: dur, size: ent.kind === 'ped' ? 1.5 : ent.st ? 2.2 : 1.2 });
  s.visible = true;
}
// a fixed icon above a thing you can interact with (no bubble, gently bobbing)
let promptS = null;
export function promptIcon(obj, emoji) {
  if (!promptS) { promptS = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); promptS.renderOrder = 6; G.scene.add(promptS); }
  if (!obj) { promptS.visible = false; return; }
  if (promptS.userData.e !== emoji) { promptS.material.map = bubbleTex(emoji); promptS.material.needsUpdate = true; promptS.userData.e = emoji; }
  const top = obj.st ? (obj.type === 'truck' || obj.type === 'van' ? 4.4 : 3) : (obj.top || 2.4) + .3;
  promptS.position.set(obj.x, (obj.y || 0) + top + .5 + Math.sin(G.t * 4) * .15, obj.z); promptS.scale.setScalar(1.3); promptS.visible = true;
}
// floating icon above the job marker
let markS = null;
export function markerIcon(emoji, x, y, z) {
  if (!markS) { markS = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); markS.renderOrder = 6; G.scene.add(markS); }
  if (!emoji) { markS.visible = false; return; }
  if (markS.userData.e !== emoji) { markS.material.map = bubbleTex(emoji, true); markS.material.needsUpdate = true; markS.userData.e = emoji; }
  const d = G.camera.position.distanceTo(new THREE.Vector3(x, y, z));
  markS.position.set(x, y + 2.6, z); markS.scale.setScalar(Math.max(2.4, d * .07)); markS.visible = true;
}

// ---------- effects ----------
const rings = [], flashes = [];
let ringGeo, flashTex;
function ring() {
  let r = rings.find(r => !r.userData.on);
  if (!r) { if (!ringGeo) ringGeo = new THREE.RingGeometry(.78, 1, 40); r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); r.renderOrder = 3; G.scene.add(r); rings.push(r); }
  return r;
}
// expanding shockwave ring; flat on the ground, or facing the camera in the air
export function shock(x, y, z, color = 0xffffff, size = 3, dur = .45, flat = true) {
  if (rings.filter(r => r.userData.on).length > 22) return;
  if (!flat && G.vfx) { G.vfx.ring(x, y, z, color, size * .7, dur, 2.2); return; }
  const r = ring(); r.material.color.setHex(color).multiplyScalar(1.8); r.material.opacity = 1;
  r.position.set(x, y + .08, z); if (flat) r.rotation.set(-Math.PI / 2, 0, 0); else r.quaternion.copy(G.camera.quaternion);
  Object.assign(r.userData, { on: true, t: 0, dur, size, flat }); r.scale.setScalar(.1); r.visible = true;
}
export function flash(x, y, z, color = 0xffffff, size = 2.2, dur = .18) {
  if (G.calm) return; // 'less shake, no flashes' setting
  if (G.vfx) { G.vfx.glow(x, y, z, 0, 0, 0, 0xffffff, size * .35, dur * .7, 0, 0, 3); G.vfx.glow(x, y, z, 0, 0, 0, color, size * .7, dur * 1.4, 0, 0, 1.6); return; }
  if (!flashTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); flashTex = new THREE.CanvasTexture(c); }
  let f = flashes.find(f => !f.userData.on);
  if (!f) { if (flashes.length > 10) return; f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); f.renderOrder = 4; G.scene.add(f); flashes.push(f); }
  f.material.color.setHex(color); f.position.set(x, y, z); Object.assign(f.userData, { on: true, t: 0, dur, size }); f.visible = true;
}
const STAR = [0xffd23f, 0xffffff, 0xffe680];
export function sparks(x, y, z, colors = STAR, n = 10, speed = 6) { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), e = rand(-.3, 1.2); particle(x, y, z, Math.cos(a) * speed * Math.cos(e), Math.sin(e) * speed + 2, Math.sin(a) * speed * Math.cos(e), pick(colors), rand(.1, .2), rand(.3, .55), 10, 2); } }

// The game calls this where it used to print a comic word; each word becomes a matching effect.
export function hitFx(x, y, z, word = '', color, big = false) {
  const w = word.toUpperCase(), col = typeof color === 'string' && color[0] === '#' ? parseInt(color.slice(1), 16) : (color ?? 0xffffff);
  const gy = Math.max(0, y - 1.5);
  if (/SPLASH|SPLOOSH|GEYSER/.test(w)) { shock(x, gy, z, 0x8fd6ff, 3, .5); burst(x, y - .5, z, 12, [0x8fd6ff, 0xffffff, 0x3fb8ff], 6, .18, .6, 14); flash(x, y - .5, z, 0x8fd6ff, 1.8); }
  else if (/SPLAT/.test(w)) { shock(x, y - .5, z, col, 2.2, .3, false); flash(x, y - .5, z, col, 1.6); }
  else if (/POW|BONK|BOINK|BOING|CRASH/.test(w)) { if (G.vfx) G.vfx.impact(x, y - .6, z, 0xffd23f, big ? 2 : 1.2); else { flash(x, y - .6, z, 0xffffff, 2.4); sparks(x, y - .6, z); shock(x, y - .6, z, 0xffd23f, 2.2, .3, false); } }
  else if (/BLOOP/.test(w)) { shock(x, y - .5, z, 0xbfe9ff, 2.6, .5, false); burst(x, y - .5, z, 8, 0xe6f4ff, 3, .2, .6, -1); }
  else if (/BRRR/.test(w)) { shock(x, gy, z, 0x9fe8ff, 3.5, .6); flash(x, y - .5, z, 0x9fe8ff, 2.5, .3); sparks(x, y - .5, z, [0xffffff, 0x9fe8ff, 0xd6f6ff], 14, 5); }
  else if (/HUGE|TINY/.test(w)) { flash(x, y - .5, z, 0xffd23f, 3, .3); shock(x, y - .5, z, 0xffd23f, 3, .4, false); sparks(x, y - .5, z, [0xffd23f, 0xffffff, 0xff7eb6], 16, 5); }
  else if (/GOTCHA|YEET/.test(w)) { shock(x, y - .5, z, 0x9b8cff, 2.6, .35, false); sparks(x, y - .5, z, [0x9b8cff, 0xffffff, 0xd9ceff], 10, 5); }
  else if (/WHOOSH/.test(w)) { burst(x, y - 1, z, 10, [0x7bdc5c, 0xffd23f, 0xffffff], 6, .15, .6, 2); }
  else if (/NOTHING/.test(w)) { burst(x, y - .5, z, 6, 0xd9d4e6, 2, .25, .4, -1); }
  else if (/POUND/.test(w)) { shock(x, gy + .1, z, 0xfff4e0, 7, .55); shock(x, gy + .1, z, 0xff8f45, 4.5, .4); flash(x, gy + .5, z, 0xffffff, 4, .22); }
  else if (/PARTY/.test(w)) { shock(x, gy, z, 0xff4f8b, 8, .6); shock(x, gy, z, 0xffd23f, 5, .45); flash(x, y - 1, z, 0xffffff, 5, .25); }
  else { shock(x, gy, z, 0xffd23f, big ? 6 : 3.5, .5); flash(x, y - .5, z, 0xffd23f, big ? 4 : 2.5, .25); sparks(x, y - .5, z, [0xffd23f, 0xff7eb6, 0xffffff, 0x8fd6ff], big ? 26 : 14, big ? 9 : 6); }
}

export function updateFx(dt) {
  for (const s of pool) {
    const u = s.userData; if (!u.on) continue;
    u.t -= dt; const e = u.ent;
    if (u.t <= 0 || !e || e.dead || (e.g && !e.g.visible && e.kind !== 'player')) { u.on = false; s.visible = false; continue; }
    const age = u.max - u.t, pop = age < .25 ? 1 + Math.sin(age / .25 * Math.PI) * .35 : 1, fade = Math.min(1, u.t * 4);
    const top = e.g && e.kind ? e.g.position.y + (e.top || 2.2) : (e.y || 0) + (e.st ? 3.2 : 2.4);
    s.position.set(e.x, top + .9 + Math.sin(age * 5) * .08, e.z); s.scale.setScalar(u.size * Math.min(1, age * 8) * pop); s.material.opacity = fade;
  }
  for (const r of rings) {
    const u = r.userData; if (!u.on) continue; u.t += dt; const k = u.t / u.dur;
    if (k >= 1) { u.on = false; r.visible = false; continue; }
    const ease = 1 - Math.pow(1 - k, 3); r.scale.setScalar(.2 + ease * u.size); r.material.opacity = 1 - k;
    if (!u.flat) r.quaternion.copy(G.camera.quaternion);
  }
  for (const f of flashes) {
    const u = f.userData; if (!u.on) continue; u.t += dt; const k = u.t / u.dur;
    if (k >= 1) { u.on = false; f.visible = false; continue; }
    f.scale.setScalar(u.size * (.5 + k)); f.material.opacity = (1 - k) * .55;
  }
}

// What a line of speech looks like as a picture. The voice still says the words.
const EMO = [
  [/soak|splash|splish|dried|fish|blub|wet|slippy|geyser/i, '💦'], [/paint|clothes|fabulous|squad car!!/i, '🎨'], [/float|bubble|put (me|us) down|i can see my house/i, '🫧'],
  [/brrr|chilly|cold|achoo|toes|popsicle|steer/i, '🥶'], [/teeny|tiny|squeak|huge|toy|normal again/i, '🤏'], [/party|dance|conga|woo-hoo|let's dance/i, '🎉'],
  [/help|ran away/i, '🆘'], [/taxi|wedding|late/i, '🚕'], [/pizza|cheese|yum|smells/i, '🍕'], [/thank|hero|just in time/i, '❤️'],
  [/strike/i, '🎳'], [/banana/i, '🍌'], [/fire/i, '🔥'], [/race/i, '🏁'], [/ice cream/i, '🍦'], [/borrow|take it|spin|mind the ducks/i, '🔑'],
  [/my car|bumper|whoa there|where's my car/i, '😫'], [/pull over|stop right|law|nee-naw|donut|ticket|busted/i, '🚨'],
  [/awesome|amazing|wow|so cool|yeah|go |do it again|hooray|best|yahoo|fly|mega|flip|ta-da|yeet|catch|bye|wheee|boom|ka-pow|ground pound|mission|easy|done/i, '🤩'],
  [/hi |hi!|hello|over here|nice|love your|cool ride|have a|welcome/i, '👋'], [/watch it|slow down|hey|kids these days|hmph|excuse|toes|dignity|beep|coming through/i, '😠'],
  [/again|tickled/i, '😆'], [/okay|ow|oof|whoa|aah|eek|yikes|look out|run|wig|windy|help, i'm|my hat/i, '😵'], [/training|left, right/i, '🏃'],
  [/woof|yip/i, '🐶'], [/quack/i, '🦆'], [/hiss|mrrow|meow|purr/i, '🐱'], [/♥/, '❤️'],
];
export function emojiFor(text) { for (const [re, e] of EMO) if (re.test(text)) return e; return '💬'; }

// coins that fly from the world into the coin counter
export function coinFly(x, y, z, n = 1) {
  const v = new THREE.Vector3(x, y, z).project(G.camera); if (v.z > 1) return;
  const sx = (v.x * .5 + .5) * innerWidth, sy = (-v.y * .5 + .5) * innerHeight, tgt = document.getElementById('coins').getBoundingClientRect();
  for (let i = 0; i < Math.min(n, 8); i++) {
    const el = document.createElement('div'); el.className = 'flycoin'; el.style.left = sx + 'px'; el.style.top = sy + 'px'; document.body.appendChild(el);
    const dx = tgt.left + 20 - sx, dy = tgt.top + 18 - sy, d = i * 70;
    el.animate([{ transform: 'translate(-50%,-50%) scale(.6)' }, { transform: `translate(calc(-50% + ${dx * .3 + rand(-40, 40)}px), calc(-50% + ${dy * .1 - 60}px)) scale(1.2)`, offset: .35 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7)` }], { duration: 750, delay: d, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => el.remove(), 800 + d);
  }
}
