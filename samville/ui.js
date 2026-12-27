import { iconSvg } from './icons.js';
import { drawMini, openMap, initMap } from './mapui.js';
// Input, HUD, minimap, phone (messages, camera, video, FriendGram, map, shop, paint), tennis, tickets.
import { G, CFG, PAL, rand, pick, clamp, angDiff, lerp, SFX, tone, toast, addCoins, persist, initAudio, hex, say } from './core.js';
import { ROADS, ROADW } from './world.js';
import { setHat } from './actors.js';
import { WEAPONS, interactionTarget, skipEvent, setWeapon } from './systems.js';
import { THREE } from './core.js';
import { musicOn, setMusicOn, initMusic } from './music.js';
import { initAmbience } from './ambience.js';
import { voiceState, setVoiceOn, unlockVoice, voiceKind } from './voice.js';
import { promptIcon, markerIcon } from './fx.js';
import { QUALITY, gfxLevel, setQuality } from './gfx.js';
import { setCalm } from './feel.js';
import { renderShop } from './fun.js';
const WICON = { nerf: '🎯', goo: '🟢', water: '💦', paint: '🎨', bubble: '🫧', gust: '🍃', bouncy: '🔴', grab: '🧤', shrink: '✨', freeze: '❄️', party: '🎉', banana: '🍌' };
import { audioCtx } from './core.js';
import { muzzle as muzzleRef, lockTarget as lockRef, centerOf as centerRef } from './weapons.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ======================= input =======================
export const inp = { x: 0, y: 0, jump: false, jumpP: false, fire: false, actP: false, swapP: false, hornP: false };
const keys = new Set();
const KEYMAP = { Space: 'jump', KeyE: 'act', Enter: 'act', KeyF: 'fire', KeyK: 'fire', KeyQ: 'wheel', Tab: 'wheel', KeyH: 'horn', KeyP: 'phone', KeyC: 'photo' };
let joy = { id: null, x: 0, y: 0 }, mouseFire = false, look = { id: null, lx: 0 };
export function initInput() {
  addEventListener('keydown', e => {
    if (e.repeat) return; keys.add(e.code); const a = KEYMAP[e.code];
    if (G.tennisOn) { tennisKey(e.code, true); return; }
    if (a === 'jump') inp.jumpP = true; if (a === 'act') inp.actP = true; if (a === 'swap') inp.swapP = true; if (a === 'horn') inp.hornP = true;
    if (a === 'phone') togglePhone(); if (a === 'photo' && camOn) shoot();
    if (a === 'wheel' && G.started && !phoneOpen) { openWheel(innerWidth / 2, innerHeight / 2, true); e.preventDefault(); }
    if (/^Digit[0-9]$/.test(e.code) && G.started) { const n = (+e.code.slice(5) + 9) % 10; if (n < WEAPONS.length) setWeapon(n); }
    if (e.code === 'Escape') { if (camOn) closeCam(); else if (phoneOpen) togglePhone(); }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (G.tennisOn) tennisKey(e.code, false); if (KEYMAP[e.code] === 'wheel' && G.wheelOpen) closeWheel(true); });
  addEventListener('mousemove', e => { if (G.wheelOpen) wheelPoint(e.clientX, e.clientY); });
  addEventListener('blur', () => keys.clear());
  // joystick (left side)
  const jz = $('joyZone'), base = $('joyBase'), knob = $('joyKnob');
  jz.addEventListener('pointerdown', e => { if (joy.id !== null) return; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; jz.setPointerCapture(e.pointerId); base.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; knob.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; e.preventDefault(); });
  jz.addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const d = Math.hypot(dx, dy), m = 55; if (d > m) { dx *= m / d; dy *= m / d; } joy.x = dx / m; joy.y = -dy / m; knob.style.left = joy.ox + dx + 'px'; knob.style.top = joy.oy + dy + 'px'; });
  const end = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; base.style.display = knob.style.display = 'none'; };
  jz.addEventListener('pointerup', end); jz.addEventListener('pointercancel', end);
  // look drag (right side) on touch, fire on mouse
  const lz = $('lookZone');
  lz.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { if (G.started && lz.requestPointerLock) { try { const r = lz.requestPointerLock(); r?.catch?.(() => { }); } catch (er) { } } mouseFire = true; look.id = e.pointerId; look.lx = e.clientX; look.ly = e.clientY; return; } look.id = e.pointerId; look.lx = e.clientX; look.ly = e.clientY; lz.setPointerCapture(e.pointerId); });
  lz.addEventListener('pointermove', e => { if (e.pointerId === look.id && !document.pointerLockElement) { aimBy(e.clientX - look.lx, e.clientY - look.ly, 1); look.lx = e.clientX; look.ly = e.clientY; } });
  const lend = e => { mouseFire = false; if (e.pointerId === look.id) look.id = null; };
  lz.addEventListener('pointerup', lend); lz.addEventListener('pointercancel', lend);
  // buttons
  const hold = (id, k) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); inp[k] = true; if (k === 'jump') inp.jumpP = true; b.classList.add('on'); }); const u = () => { inp[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); };
  const tap = (id, f) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); f(); });
  hold('bFire', 'fire'); hold('bJump', 'jump');
  const fb = $('bFire'); let fx0 = 0, fy0 = 0;
  fb.addEventListener('pointerdown', e => { fx0 = e.clientX; fy0 = e.clientY; });
  fb.addEventListener('pointermove', e => { if (!fb.classList.contains('on')) return; aimBy(e.clientX - fx0, e.clientY - fy0, 1.3); fx0 = e.clientX; fy0 = e.clientY; });
  document.addEventListener('mousemove', e => { if (document.pointerLockElement) aimBy(e.movementX, e.movementY, .7); });
  document.addEventListener('mousedown', e => { if (document.pointerLockElement && e.button === 0) mouseFire = true; });
  document.addEventListener('mouseup', e => { if (e.button === 0) mouseFire = false; });
  document.addEventListener('pointerlockchange', () => { document.body.classList.toggle('locked', !!document.pointerLockElement); if (!document.pointerLockElement) mouseFire = false; });
  tap('bAct', () => inp.actP = true);
  const sw = $('bSwap');
  sw.addEventListener('pointerdown', e => { e.preventDefault(); if (!G.started) return; sw.setPointerCapture(e.pointerId); openWheel(innerWidth / 2, innerHeight / 2, false); });
  sw.addEventListener('pointermove', e => { if (G.wheelOpen) wheelPoint(e.clientX, e.clientY); });
  sw.addEventListener('pointerup', () => { if (G.wheelOpen && !wMoved && performance.now() - wOpenT < 350) { $('wheel').style.pointerEvents = 'auto'; return; } closeWheel(true); });
  $('wheel').addEventListener('pointerdown', e => { if (e.target.id === 'wheel') closeWheel(false); }); sw.addEventListener('pointercancel', () => closeWheel(false)); tap('bHorn', () => inp.hornP = true); tap('bPhone', togglePhone);
  document.addEventListener('contextmenu', e => e.preventDefault());
}
function aimBy(dx, dy, k) { G.camDrag = (G.camDrag || 0) - dx * .006 * k; G.aimPitch = clamp((G.aimPitch || 0) - dy * .0045 * k, -.6, 1.0); G.lookT = 2.5; }
export function readInput() {
  let x = joy.x, y = joy.y;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  inp.x = clamp(x, -1, 1); inp.y = clamp(y, -1, 1);
  inp.jump = keys.has('Space') || $('bJump').classList.contains('on');
  inp.fire = !!G.testFire || keys.has('KeyF') || keys.has('KeyK') || mouseFire || $('bFire').classList.contains('on');
}
export function clearPresses() { inp.jumpP = inp.actP = inp.swapP = inp.hornP = false; }

// ======================= HUD =======================
let hudF = 0;
export function updateHUD(dt) {
  hudF++;
  const p = G.player;
  // trouble whistles
  const tr = $('trouble').children; for (let i = 0; i < 5; i++) tr[i].className = G.trouble >= i + 1 ? 'w on' : G.trouble > i + .05 ? 'w half' : 'w';
  $('trouble').classList.toggle('hot', G.trouble >= 1);
  // objective
  const ob = G.objective, obEl = $('objective');
  if (ob) {
    const d = Math.hypot(ob.x - p.x, ob.z - p.z);
    obEl.style.display = ''; if (hudF % 6 === 0) $('objText').textContent = (ob.icon && !ob.pic ? ob.icon + ' ' : '') + ob.text + '  ' + Math.round(d) + 'm';
    const far = d > 4; markerIcon(far ? ob.icon : null, ob.x, 5.5, ob.z);
    const a = angDiff(G.camYaw, Math.atan2(ob.x - p.x, ob.z - p.z));
    $('objArrow').style.transform = `rotate(${-a}rad)`;
    G.marker.visible = d > 14; G.marker.position.set(ob.x, 5.5 + Math.sin(G.t * 3) * .5, ob.z); G.marker.rotation.y += dt * 2;
  } else { obEl.style.display = 'none'; G.marker.visible = false; markerIcon(null); }
  // prompt
  if (hudF % 3 === 0) { const it = interactionTarget(); G.curIt = it; { const ic = it ? (iconSvg(it.icon) || iconSvg('hand')) : ''; if ($('bActL').dataset.k !== (it?.icon || '')) { $('bActL').innerHTML = ic; $('bActL').dataset.k = it?.icon || ''; } } $('bAct').classList.toggle('ready', !!it?.obj); }
  promptIcon(G.curIt?.obj && G.curIt.obj !== G.player && G.curIt.obj !== G.pet ? G.curIt.obj : null, G.curIt?.icon);
  if (hudF % 2 === 0) drawMini($('mini'), 58);
  updateReticle();
  if (G.chaosState?.t > 0) $('chaosBar').style.width = (G.chaosState.t / 3.5 * 100).toFixed(0) + '%';
}
export const ICONS = {
  nerf: '<rect x="4" y="15" width="26" height="10" rx="5"/><rect x="28" y="17" width="8" height="6" rx="3" fill="#2f7bff"/><rect x="8" y="23" width="7" height="11" rx="3"/>',
  goo: '<path d="M8 22c0-8 5-14 12-14s12 6 12 14c0 3-1 5-3 5 0 3-2 6-4 6s-2-3-3-5c-1 2-2 4-4 4s-3-3-3-5c-2 1-3 4-5 4s-2-3-2-5z"/>',
  water: '<path d="M20 5C26 14 31 19 31 25a11 11 0 0 1-22 0c0-6 5-11 11-20z"/><circle cx="16" cy="25" r="3" fill-opacity=".45" fill="#2b2140"/>',
  paint: '<circle cx="20" cy="21" r="9"/><circle cx="9" cy="13" r="3.5"/><circle cx="31" cy="11" r="3"/><circle cx="32" cy="29" r="4"/><circle cx="10" cy="31" r="2.6"/>',
  bubble: '<circle cx="16" cy="22" r="9" fill="none" stroke="#fff" stroke-width="3.5"/><circle cx="29" cy="12" r="5" fill="none" stroke="#fff" stroke-width="3"/><circle cx="30" cy="28" r="3" fill="none" stroke="#fff" stroke-width="2.5"/>',
  gust: '<path d="M5 14h20a5 5 0 1 0-5-5M5 21h27a5 5 0 1 1-5 5M5 28h14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
  bouncy: '<circle cx="20" cy="20" r="13"/><path d="M8 15c8 4 16 4 24 0M8 25c8-4 16-4 24 0" fill="none" stroke="#2b2140" stroke-opacity=".35" stroke-width="3"/>',
  grab: '<rect x="9" y="17" width="22" height="17" rx="7"/><rect x="9" y="7" width="5" height="14" rx="2.5"/><rect x="15.5" y="4" width="5" height="15" rx="2.5"/><rect x="22" y="6" width="5" height="14" rx="2.5"/><rect x="28" y="12" width="5" height="12" rx="2.5" transform="rotate(20 30 18)"/>',
  shrink: '<path d="M4 4l11 11M4 4h8M4 4v8M36 36L25 25M36 36h-8M36 36v-8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="20" r="5"/>',
  freeze: '<path d="M20 4v32M6 12l28 16M6 28l28-16M15 6l5 4 5-4M15 34l5-4 5 4" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>',
  party: '<path d="M8 34l7-21 13 13z"/><circle cx="25" cy="8" r="2.5"/><circle cx="32" cy="14" r="2.5"/><circle cx="20" cy="5" r="2"/><path d="M27 21c3-3 6-3 8-1" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  banana: '<path d="M8 10c2 14 12 22 26 20-2 4-8 6-14 4C11 31 5 21 6 10z"/><rect x="6" y="6" width="4" height="6" rx="1.5"/>',
};
const svg = id => iconSvg(id) || `<svg viewBox="0 0 40 40" fill="#fff">${ICONS[id] || ''}</svg>`;
const hexs = c => '#' + c.toString(16).padStart(6, '0');
let hmT = 0; G.hitMarker = () => { const r = $('reticle'); r.classList.add('hit'); clearTimeout(hmT); hmT = setTimeout(() => r.classList.remove('hit'), 140); tone(1800, .025, 'square', .03); };
G.onHonor = (d) => { const h = G.save.honor || 0, el = $('honor'); $('honE').innerHTML = iconSvg(h > 30 ? 'angel' : h < -30 ? 'imp' : 'smile', '#ffd23f'); $('honBar').style.left = (50 + h / 2) + '%'; if (d) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); const s = document.createElement('span'); s.className = 'dlt'; s.textContent = d > 0 ? '😇+' + d : '😈' + d; s.style.color = d > 0 ? '#e0a800' : '#ff4f6b'; el.appendChild(s); setTimeout(() => s.remove(), 1000); } };
G.onChaos = (n, label) => { const el = $('chaos'); if (!n) { el.classList.remove('on'); return; } el.classList.add('on'); $('chaosN').textContent = 'x' + n; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); if (n >= 3) tone(400 + n * 60, .08, 'square', .05); };
export function setWeaponUI(w, quiet = false) {
  $('bFire').style.setProperty('--wc', hexs(w.color));
  $('bFireIco').innerHTML = svg(w.id);
  $('bFireL').textContent = w.short || w.name.split(' ').pop();
  if (G.started && !quiet) toast(w.short || w.name);
}
// ---- weapon wheel ----
let wheelSel = -1, wheelCx = 0, wheelCy = 0, wOpenT = 0, wMoved = false;
function buildWheel() {
  const el = $('wheelItems'); const n = WEAPONS.length;
  el.innerHTML = WEAPONS.map((w, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2; return `<button class="wi" data-i="${i}" style="--x:${Math.cos(a).toFixed(3)};--y:${Math.sin(a).toFixed(3)};--c:${hexs(w.color)}">${svg(w.id)}</button>`; }).join('');
  el.querySelectorAll('.wi').forEach(b => b.addEventListener('pointerup', () => { wheelSel = +b.dataset.i; closeWheel(true); }));
}
function openWheel(x, y, keyboard) {
  if (G.wheelOpen || G.tennisOn || G.paused) return;
  if (!$('wheelItems').children.length) buildWheel();
  G.wheelOpen = true; wOpenT = performance.now(); wMoved = false; wheelCx = x; wheelCy = y; wheelSel = G.player.weapon; $('wheel').classList.add('on'); highlight(); SFX.blow();
}
function wheelPoint(x, y) {
  const dx = x - wheelCx, dy = y - wheelCy; if (Math.hypot(dx, dy) < 40) return; wMoved = true;
  const n = WEAPONS.length; let a = Math.atan2(dy, dx) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
  const i = Math.round(a / (Math.PI * 2) * n) % n; if (i !== wheelSel) { wheelSel = i; highlight(); tone(700 + i * 40, .05, 'sine', .05); }
}
function highlight() { $('wheelItems').querySelectorAll('.wi').forEach((b, i) => b.classList.toggle('sel', i === wheelSel)); const w = WEAPONS[wheelSel]; $('wName').textContent = w.name; $('wDesc').textContent = w.desc; $('wIco').innerHTML = svg(w.id); $('wIco').style.background = hexs(w.color); }
function closeWheel(apply) { if (!G.wheelOpen) return; G.wheelOpen = false; $('wheel').classList.remove('on'); $('wheel').style.pointerEvents = ''; if (apply && wheelSel >= 0) setWeapon(wheelSel); }

// ======================= crosshair & lock-on =======================
const _rv = new THREE.Vector3();
function updateReticle() {
  const p = G.player, ret = $('reticle'), lk = $('lock'), w = WEAPONS[p.weapon];
  const show = p.mode === 'foot' || G.lookT > 0 || inp.fire;
  if (!show || G.camMode) { ret.style.display = lk.style.display = 'none'; return; }
  const A = G.aim; if (!A) return;
  _rv.set(A.px, A.py, A.pz).project(G.camera);
  ret.style.display = ''; ret.style.transform = `translate(${(_rv.x * .5 + .5) * innerWidth}px,${(-_rv.y * .5 + .5) * innerHeight}px) translate(-50%,-50%)`;
  ret.style.setProperty('--wc', '#' + w.color.toString(16).padStart(6, '0')); ret.classList.toggle('firing', inp.fire);
  const t = lockRef();
  if (t) { _rv.set(t.x, centerRef(t), t.z).project(G.camera); lk.style.display = ''; lk.style.transform = `translate(${(_rv.x * .5 + .5) * innerWidth}px,${(-_rv.y * .5 + .5) * innerHeight}px) translate(-50%,-50%)`; }
  else lk.style.display = 'none';
}

// ======================= minimap =======================
const LANDMARKS = () => [['Beach', G.spots.beach, '#ffc93c'], ['Stunt park', G.spots.stunt, '#ff4f8b'], ['Park', G.spots.park, '#8fe3a8'], ['Pizza', G.spots.pizza, '#ff8a7a'], ['Chapel', G.spots.chapel, '#ffb6cf'], ['Police', G.spots.police, '#7aa0ff'], ['Garage', G.spots.garage, '#ffe066'], ['Tennis', G.spots.tennis, '#9fe0c4'], ['Car wash', G.spots.wash, '#d0c0ff']];
function drawMinimap(cv, sc, R, full = false) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, p = G.player;
  const cy = full ? Math.PI : G.camYaw, fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy);
  const cx0 = full ? 0 : p.x, cz0 = full ? 0 : p.z;
  const T = (wx, wz) => { const dx = wx - cx0, dz = wz - cz0; return [W / 2 + (dx * rx + dz * rz) * sc, H / 2 - (dx * fx + dz * fz) * sc]; };
  x.clearRect(0, 0, W, H); x.save();
  if (!full) { x.beginPath(); x.arc(W / 2, H / 2, R, 0, 7); x.clip(); }
  x.fillStyle = '#bfeac4'; x.fillRect(0, 0, W, H);
  if (full) { x.fillStyle = '#ffe1a1'; let [a0, b0] = T(-260, 208), [a1, b1] = T(260, 238); x.fillRect(Math.min(a0, a1), Math.min(b0, b1), Math.abs(a1 - a0), Math.abs(b1 - b0)); x.fillStyle = '#3fb8ff'; [a0, b0] = T(-260, 238); [a1, b1] = T(260, 320); x.fillRect(Math.min(a0, a1), Math.min(b0, b1), Math.abs(a1 - a0), Math.abs(b1 - b0)); }
  x.strokeStyle = '#ffffff'; x.lineWidth = ROADW * sc; x.lineCap = 'round';
  for (const r of ROADS) { let [a, b] = T(r, -208), [c, d] = T(r, 208); x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); [a, b] = T(-208, r); [c, d] = T(208, r); x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
  x.fillStyle = '#f2dcea'; for (const c of G.colliders) { const pts = [T(c.x0, c.z0), T(c.x1, c.z0), T(c.x1, c.z1), T(c.x0, c.z1)]; x.beginPath(); pts.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.fill(); }
  for (const q of G.parties || []) { const [a, b] = T(q.x, q.z); x.fillStyle = '#ff4f8b'; x.beginPath(); x.arc(a, b, full ? 9 : 6, 0, 7); x.fill(); x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(a, b, full ? 4 : 2.5, 0, 7); x.fill(); }
  const pd = G.spots.pond, [px, py] = T(pd.x, pd.z); x.fillStyle = '#8fd6ff'; x.beginPath(); x.arc(px, py, pd.r * sc, 0, 7); x.fill();
  if (full) { x.font = '700 13px "Baloo 2",system-ui'; x.textAlign = 'center'; for (const [n, s, c] of LANDMARKS()) { const [a, b] = T(s.x, s.z); x.fillStyle = c; x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); x.fillStyle = '#4a4060'; x.fillText(n, a, b - 11); } }
  for (const c of G.cops) { const [a, b] = T(c.x, c.z); x.fillStyle = (G.t * 4 | 0) % 2 ? '#ff5b7a' : '#5b8cff'; x.beginPath(); x.arc(a, b, full ? 6 : 4, 0, 7); x.fill(); }
  // quest givers waiting for help
  for (const g of G.givers || []) { if (!g.avail) continue; const [a, b] = T(g.x, g.z); x.fillStyle = '#ff3b5c'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, full ? 9 : 7, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.font = `900 ${full ? 13 : 11}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', a, b + .5); }
  for (const r of G.remotes || []) { const [a, b] = T(r.x, r.z); x.fillStyle = r.col; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(a, b, full ? 9 : 7, 0, 7); x.fill(); x.stroke(); }
  // GPS route
  if (G.route && G.objective) { x.lineJoin = 'round'; x.lineCap = 'round'; for (const [w, c] of [[full ? 8 : 7, '#fff'], [full ? 4.5 : 4, CFG.color]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); G.route.forEach((q, i) => { const [a, b] = T(q.x, q.z); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); } }
  if (G.objective) {
    let [a, b] = T(G.objective.x, G.objective.z); const dx = a - W / 2, dy = b - H / 2, dl = Math.hypot(dx, dy), lim = full ? 1e9 : R - 9;
    if (dl > lim) { a = W / 2 + dx / dl * lim; b = H / 2 + dy / dl * lim; }
    x.fillStyle = CFG.color; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, full ? 10 : 8, 0, 7); x.fill(); x.stroke();
    if (dl > lim) { x.save(); x.translate(a, b); x.rotate(Math.atan2(dy, dx)); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(5, -4); x.lineTo(10, 0); x.lineTo(5, 4); x.fill(); x.restore(); }
    else if (full) { x.font = '22px system-ui'; x.textAlign = 'center'; x.fillText(G.objective.icon || '📍', a, b - 18); }
  }
  const [a, b] = T(p.x, p.z); x.translate(a, b); x.rotate(full ? -(p.yaw - Math.PI) : -angDiff(cy, p.yaw)); x.fillStyle = '#5b5470'; x.beginPath(); x.moveTo(0, -8); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.closePath(); x.fill();
  x.restore();
}

// ======================= phone =======================
let phoneOpen = false, camOn = false, rec = null;
const messages = []; const photos = [];
export function initPhone() {
  initMap();
  $('objective').onclick = () => { G.repeatObjective?.(); };
  $('phoneClose').onclick = togglePhone;
  document.querySelectorAll('#home [data-app]').forEach(b => b.onclick = () => openApp(b.dataset.app));
  $('appBack').onclick = () => openApp(null);
  $('shutter').onclick = shoot; $('camClose').onclick = closeCam; $('camFlip').onclick = () => { G.selfie = !G.selfie; SFX.ding(); };
  $('recBtn').onclick = toggleRec;
  setInterval(() => { const d = new Date(); $('pTime').textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }, 5000);
  (async () => { try { G.downloads = await window.claude?.use?.('downloads'); } catch (e) { G.downloads = null; } })();
}
G.togglePhone = () => togglePhone();
G.openApp = a => openApp(a);
// other modules add their own phone apps: an icon on the home screen and a page
G.addApp = (id, title, color, svg, render) => {
  G.extraApps = { ...(G.extraApps || {}), [id]: { title, render } };
  const home = document.getElementById('home'); if (!home || home.querySelector(`[data-app="${id}"]`)) return;
  const b = document.createElement('button'); b.dataset.app = id; b.innerHTML = `<b style="background:${color}"><svg viewBox="0 0 32 32">${svg}</svg></b>${title}`; b.onclick = () => openApp(id); home.appendChild(b);
};
export function togglePhone() {
  if (G.tennisOn || $('ticket').classList.contains('on')) return;
  if (camOn) { closeCam(); return; }
  phoneOpen = !phoneOpen; $('phone').classList.toggle('on', phoneOpen); G.paused = phoneOpen; SFX.ding();
  if (phoneOpen) { openApp(null); unread = 0; const jb = document.querySelector('#home [data-app=jobs]'); if (jb) jb.dataset.n = (G.jobs || []).length || ''; }
  phoneBadge();
}
// ---------- notifications: they slide in from the top like a real phone ----------
const queue = []; let shown = null, hideT = 0, unread = 0;
let lastNoteAt = -999;
G.notify = (n) => {
  if (n.optional && (G.t - lastNoteAt < 120 || queue.length || shown || (G.jobs || []).length || G.event)) return; // nice-to-know news never piles up
  lastNoteAt = G.t;
  messages.unshift({ from: n.from, text: n.text, t: new Date() });
  queue.push(n); if (!shown && !noteBusy()) nextNote();
  unread++; phoneBadge();
};
G.onMessage = (from, text, icon = '💬') => G.notify({ icon, from, text });
function phoneBadge() {
  const b = $('bPhone'), jobs = (G.jobs || []).length, n = Math.max(unread, jobs);
  b.classList.toggle('badge', n > 0); b.dataset.n = n > 9 ? '9+' : n; b.classList.toggle('ring', jobs > 0 && !phoneOpen);
}
G.phoneBadge = phoneBadge;
function nextNote() {
  const n = shown = queue.shift(), el = $('note'); if (!n) { el.classList.remove('on'); return; }
  { const ni = el.querySelector('.ni'), sv = iconSvg(n.icon || 'message'); if (sv) ni.innerHTML = sv; else ni.textContent = n.icon; } el.querySelector('.nf').textContent = n.from; el.querySelector('.nt').textContent = n.title || ''; el.querySelector('.nx').textContent = n.text;
  const acts = el.querySelector('.na'); acts.innerHTML = '';
  for (const a of n.actions || []) { const b = document.createElement('button'); b.textContent = a.label; if (a.go) b.className = 'go'; b.onclick = e => { e.stopPropagation(); SFX.pop(); a.fn?.(); closeNote(); }; acts.appendChild(b); }
  el.classList.toggle('acts', !!n.actions?.length); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  SFX.buzz(); [988, 1319].forEach((f, i) => tone(f, .12, 'sine', .07, null, .05 + i * .13));
  setTimeout(() => G.speak?.('narrator', n.from + (n.title ? ': ' + n.title + '! ' : ' says: ') + n.text, 2), 400);
  hideT = n.actions?.length ? 12 : 6;
}
function closeNote() { const el = $('note'); el.classList.remove('on'); shown = null; setTimeout(() => { if (!shown && !noteBusy()) nextNote(); }, 350); phoneBadge(); }
// fishing and tennis use the top of the screen: hold banners until they're done
const noteBusy = () => !!(G.fishing || G.tennisOn);
G.updateNotes = dt => {
  if (noteBusy()) { if (shown) { $('note').classList.remove('on'); queue.unshift(shown); shown = null; } }
  else if (!shown && queue.length) nextNote();
  else if (shown && !phoneOpen) { hideT -= dt; if (hideT <= 0) closeNote(); }
  phoneBadge();
};
G.extraApps = { ...(G.extraApps || {}), jobs: { title: 'Jobs', render(body, again) {
  const cur = G.event ? `<div class="job"><b>Doing now</b><span>${esc(G.objective?.text || '…')}</span><button id="skipJob">Skip job</button></div>` : '';
  const list = (G.jobs || []).map(j => `<div class="jobc"><i>${iconSvg(j.icon, '#ffb84d') || j.icon}</i><div><b>${esc(j.title)}</b><p>${esc(j.text)}</p><small>${esc(j.from)} · ${Math.max(1, Math.ceil((j.until - G.t) / 60))} min left</small></div><button data-j="${j.id}">Accept</button></div>`).join('');
  body.innerHTML = cur + (list || (G.event ? '' : '<p class="empty">No jobs right now. New ones pop up as notifications. You can also help people with a HELP! bubble in the street.</p>'));
  const s = $('skipJob'); if (s) s.onclick = () => { skipEvent(); again(); };
  G.renderJobsExtra?.(body, again);
  body.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { const j = G.jobs.find(x => x.id === +b.dataset.j); if (j && G.acceptJob(j)) togglePhone(); else again(); });
} } };
function openApp(app) {
  const v = $('appView'), home = $('home');
  if (!app) { v.style.display = 'none'; home.style.display = ''; return; }
  if (app === 'camera' || app === 'video') { togglePhone(); openCam(app === 'video'); return; }
  home.style.display = 'none'; v.style.display = ''; const body = $('appBody');
  if (G.extraApps?.[app]) { const A = G.extraApps[app]; $('appTitle').textContent = A.title; A.render(body, () => openApp(app)); return; }
  $('appTitle').textContent = { msg: 'Messages', photos: 'FriendGram', map: 'Map', shop: 'Toy shop', paint: 'Paint shop', horn: 'Horns', settings: 'Settings' }[app];
  if (app === 'settings') {
    body.innerHTML = `<div class="row"><span>Graphics</span><span class="gq">${QUALITY.map(q => `<button data-q="${q}" class="${gfxLevel() === q ? 'eq' : ''}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</span></div><div class="row"><span>Less shake, no flashes</span><button id="tgC" class="${G.calm ? 'eq' : ''}">${G.calm ? 'On' : 'Off'}</button></div><div class="row"><span>Music</span><button id="tgM" class="${musicOn() ? 'eq' : ''}">${musicOn() ? 'On' : 'Off'}</button></div><div class="row"><span>Voices</span><button id="tgV" class="${voiceState.on ? 'eq' : ''}">${voiceState.on ? 'On' : 'Off'}</button></div><p class="hint">${voiceKind() === 'natural' ? 'Natural voices on' : voiceKind() === 'device' ? 'Using your device voice' : 'Cartoon babble'}</p>`;
    $('tgM').onclick = () => { setMusicOn(!musicOn()); openApp('settings'); };
    $('tgC').onclick = () => { setCalm(!G.calm); openApp('settings'); };
    body.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { if (b.dataset.q === gfxLevel()) return; if (G.netRole && G.netRole !== 'solo' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again'; toast('Changing graphics restarts the game. Friends will need to join again.'); return; } setQuality(b.dataset.q); }); $('tgV').onclick = () => { setVoiceOn(!voiceState.on); openApp('settings'); };
    return;
  }
  if (app === 'msg') {
    body.innerHTML = (G.event ? `<div class="job"><b>Current job</b><span>${esc(G.objective?.text || '')}</span><button id="skipJob">Skip job</button></div>` : '') +
      (messages.length ? messages.map(m => `<div class="msg"><div class="av" style="background:${avatarCol(m.from)}">${esc(m.from[0])}</div><div><b>${esc(m.from)}</b><p>${esc(m.text)}</p></div></div>`).join('') : '<p class="empty">No messages yet. People in town will text you when they need help!</p>');
    const s = $('skipJob'); if (s) s.onclick = () => { skipEvent(); openApp('msg'); };
  } else if (app === 'photos') {
    if (!photos.length) { body.innerHTML = '<p class="empty">Take photos and videos with the Camera and Video apps. They show up here for your friends to like!</p>'; return; }
    body.innerHTML = '<div class="grid">' + photos.map((p, i) => p.video ? `<button class="th" data-i="${i}"><video src="${p.url}" muted playsinline></video><i>video</i></button>` : `<button class="th" data-i="${i}"><img src="${p.url}" alt="Photo ${i + 1}"></button>`).join('') + '</div>';
    body.querySelectorAll('.th').forEach(b => b.onclick = () => viewPhoto(+b.dataset.i));
  } else if (app === 'map') {
    openApp(null); if (phoneOpen) togglePhone(); setTimeout(openMap, 60); return;
  } else if (app === 'shop') {
    renderShop(body); return;
    const hats = [['party', 'Party hat', 15], ['cowboy', 'Cowboy hat', 30], ['propeller', 'Propeller cap', 50], ['crown', 'Golden crown', 100]];
    body.innerHTML = `<p class="bal">You have <b>${G.save.coins}</b> coins</p>` + hats.map(([id, n, c]) => { const own = G.save.hats.includes(id), on = G.save.hat === id; return `<div class="row"><span>${n}</span><button data-h="${id}" data-c="${c}" class="${on ? 'eq' : ''}">${on ? 'Wearing' : own ? 'Wear' : c + ' coins'}</button></div>`; }).join('') + `<div class="row"><span>No hat</span><button data-h="">Take off</button></div>`;
    body.querySelectorAll('[data-h]').forEach(b => b.onclick = () => {
      const id = b.dataset.h, c = +b.dataset.c || 0;
      if (id && !G.save.hats.includes(id)) { if (G.save.coins < c) { toast('Not enough coins'); SFX.buzz(); return; } addCoins(-c); G.save.hats.push(id); SFX.yay(); }
      G.save.hat = id || null; setHat(G.player, G.save.hat); persist(); openApp('shop');
    });
  } else if (app === 'paint') {
    const v = G.player.vehicle;
    if (!v) { body.innerHTML = '<p class="empty">Hop in a vehicle first, then come back to paint it!</p>'; return; }
    const cols = [hex(CFG.color), 0xffb6cf, 0xa9ecd2, 0xffe49a, 0xd0c0ff, 0xffcca8, 0xaad6ff, 0xffffff, 0x5b5470, 0xff7a8a];
    body.innerHTML = '<p class="bal">Free paint jobs!</p><div class="sw">' + cols.map(c => `<button data-c="${c}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="Colour"></button>`).join('') + '</div>';
    body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const c = +b.dataset.c; v.bodyMat.color.setHex(c); v.baseColor = c; SFX.splat(); });
  } else if (app === 'horn') {
    const hs = [['honk', 'Classic honk'], ['tune', 'Party tune'], ['quack', 'Duck quack'], ['clown', 'Clown horn']];
    body.innerHTML = hs.map(([id, n]) => `<div class="row"><span>${n}</span><button data-k="${id}" class="${G.save.horn === id ? 'eq' : ''}">${G.save.horn === id ? 'Using' : 'Use'}</button></div>`).join('');
    body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { G.save.horn = b.dataset.k; persist(); SFX.horn(G.save.horn); openApp('horn'); });
  }
}
const avatarCol = s => ['#ffb6cf', '#a9ecd2', '#ffe49a', '#d0c0ff', '#ffcca8', '#aad6ff'][[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
const COMMENTS = ['LOL!!', 'So cool!', 'Wish I was there', 'Haha that face', 'Best photo ever', 'Can I come next time?', 'Wow!', 'Epic!'];
function viewPhoto(i) {
  const p = photos[i], body = $('appBody');
  body.innerHTML = `<div class="post">${p.video ? `<video src="${p.url}" controls playsinline autoplay loop></video>` : `<img src="${p.url}" alt="Photo">`}
    <div class="likes"><b id="likeN">${p.likes}</b> likes</div>${p.comments.map(c => `<p class="cm"><b>${esc(c[0])}</b> ${esc(c[1])}</p>`).join('')}
    <div class="acts"><button id="likeB">Like</button>${G.downloads ? '<button id="saveB">Save / share</button>' : ''}<button id="backB">All photos</button></div></div>`;
  $('likeB').onclick = () => { p.likes++; $('likeN').textContent = p.likes; SFX.pop(); };
  $('backB').onclick = () => openApp('photos');
  const sb = $('saveB'); if (sb) sb.onclick = async () => {
    try { await G.downloads.save({ filename: `${CFG.kid}ville-${p.video ? 'video' : 'photo'}-${i + 1}.${p.ext}`, data: p.blob }); toast('💾✅'); }
    catch (e) { toast(e?.code === 'host_unavailable' ? 'Open in a browser to save' : 'Could not save'); }
  };
}
function addPost(item) {
  item.likes = 0; item.comments = []; photos.unshift(item);
  const fr = CFG.friends; let k = 0;
  const tick = setInterval(() => { item.likes += Math.ceil(Math.random() * 3); if (Math.random() < .35 && item.comments.length < 3) item.comments.push([pick(fr), pick(COMMENTS)]); if (++k > 8) clearInterval(tick); }, 1500);
  setTimeout(() => toast('❤️ ' + pick(fr)), 2500);
}

// ---- camera ----
function openCam(video) {
  camOn = true; G.camMode = true; $('cam').classList.add('on'); $('cam').classList.toggle('video', video);
  $('shutter').style.display = video ? 'none' : ''; $('recBtn').style.display = video ? '' : 'none';
  if (video && !canRecord()) toast('Video does not work here');
}
function closeCam() { if (rec) stopRec(); camOn = false; G.camMode = false; G.selfie = false; $('cam').classList.remove('on'); }
function shoot() { G.wantShot = true; SFX.shutter(); if (G.calm) return; const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
export function captureShot(canvas) {
  const W = 900, H = Math.round(W * canvas.height / canvas.width);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.drawImage(canvas, 0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.roundRect(20, H - 74, 330, 54, 27); x.fill();
  x.fillStyle = CFG.color; x.font = '800 30px "Baloo 2",system-ui'; x.fillText(CFG.kid + 'ville', 40, H - 37);
  x.fillStyle = '#7a7090'; x.font = '600 20px "Baloo 2",system-ui'; x.fillText(new Date().toLocaleDateString(), 200, H - 39);
  c.toBlob(b => { if (!b) return; addPost({ url: URL.createObjectURL(b), blob: b, ext: 'jpg' }); G.save.photos++; toast('📸✅'); }, 'image/jpeg', .88);
}
function canRecord() { return !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream); }
function toggleRec() { if (rec) stopRec(); else startRec(); }
function startRec() {
  if (!canRecord()) { toast('Video does not work here'); return; }
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const mime = types.find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  try {
    const stream = G.renderer.domElement.captureStream(30); const chunks = [];
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 3e6 } : undefined);
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    mr.onstop = () => { const type = mr.mimeType || mime || 'video/webm'; const b = new Blob(chunks, { type }); if (b.size) { addPost({ video: true, url: URL.createObjectURL(b), blob: b, ext: type.includes('mp4') ? 'mp4' : 'webm' }); toast('🎥✅'); } };
    mr.start(250); rec = { mr, t0: performance.now() }; $('cam').classList.add('rec'); SFX.ding();
    rec.timer = setTimeout(stopRec, 10000);
  } catch (e) { toast('Video does not work here'); rec = null; }
}
function stopRec() { if (!rec) return; clearTimeout(rec.timer); try { rec.mr.stop(); } catch (e) { } rec = null; $('cam').classList.remove('rec'); SFX.ding(); }
export function updateCamUI() { if (rec) $('recT').textContent = Math.ceil(10 - (performance.now() - rec.t0) / 1000) + 's'; }

// ======================= ticket =======================
G.onBusted = (officer, why) => {
  G.paused = true; SFX.whistle();
  $('tOfficer').textContent = officer; $('tWhy').textContent = why;
  $('ticket').classList.add('on');
  $('tOk').onclick = () => { $('ticket').classList.remove('on'); G.paused = false; SFX.ding(); };
  setTimeout(() => G.speak?.(G.cops?.[0] || { mode: 'cop', name: officer, x: G.player.x, z: G.player.z }, 'Busted! That is a ticket for ' + why + '!', 2), 300);
};

// ======================= tennis =======================
let T = null;
export function initTennis() {
  G.startTennis = startTennis;
  $('tnExit').onclick = () => endTennis(false);
  $('tnSwing').addEventListener('pointerdown', e => { e.preventDefault(); if (T) T.swing = .25; });
  const cv = $('tnCanvas');
  cv.addEventListener('pointerdown', e => { if (!T) return; T.drag = e.pointerId; T.tx = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (T && e.pointerId === T.drag) T.tx = e.clientX; });
  cv.addEventListener('pointerup', e => { if (T && e.pointerId === T.drag) T.drag = null; });
}
function tennisKey(code, down) {
  if (!T) return;
  if (code === 'KeyA' || code === 'ArrowLeft') T.kl = down; if (code === 'KeyD' || code === 'ArrowRight') T.kr = down;
  if ((code === 'Space' || code === 'KeyF') && down) T.swing = .25; if (code === 'Escape' && down) endTennis(false);
}
function startTennis() {
  const opp = pick(CFG.friends);
  T = { opp, me: 0, them: 0, px: 0, ox: 0, ball: null, serve: 'me', wait: 1.2, swing: 0, msg: 'Your serve!', msgT: 1.5, rally: 0, kl: false, kr: false, tx: null };
  G.tennisOn = true; G.paused = true; $('tennis').classList.add('on'); $('tnOpp').textContent = opp; scoreUI(); SFX.ding();
  resizeTennis();
}
function resizeTennis() { const cv = $('tnCanvas'); cv.width = innerWidth * Math.min(2, devicePixelRatio); cv.height = innerHeight * Math.min(2, devicePixelRatio); }
addEventListener('resize', () => T && resizeTennis());
function scoreUI() { $('tnScore').textContent = `${CFG.kid} ${T.me} – ${T.them} ${T.opp}`; }
function endTennis(finished) {
  if (!T) return; const won = T.me > T.them;
  $('tennis').classList.remove('on'); G.tennisOn = false; G.paused = false;
  if (finished) { if (won) { G.save.tennisWins = (G.save.tennisWins || 0) + 1; G.onScore?.(); addCoins(40); toast('🏆 +40 🪙', 3.5); SFX.yay(); } else { addCoins(10); toast('🎾 +10 🪙', 3); } }
  T = null;
}
function serve(who) {
  const b = { x: who === 'me' ? T.px : T.ox, y: who === 'me' ? .02 : .98, h: .9, vx: rand(-.25, .25), vy: who === 'me' ? 1.05 : -1.0, vh: .6, bounces: 0, last: who };
  T.ball = b; SFX.boing();
}
function point(winner) {
  if (winner === 'me') { T.me++; T.msg = pick(['Point!', 'Ace!', 'Nice shot!', 'Yesss!']); SFX.coin(); } else { T.them++; T.msg = pick([T.opp + ' scores!', 'So close!', 'Oops!']); SFX.bonk(); }
  T.msgT = 1.3; T.ball = null; T.wait = 1.3; T.serve = winner === 'me' ? 'them' : 'me'; T.rally = 0; scoreUI();
  if (T.me >= 5 || T.them >= 5) { T.msg = T.me >= 5 ? 'YOU WIN!' : T.opp + ' wins!'; T.msgT = 9; T.done = 2.2; }
}
export function updateTennis(dt) {
  if (!T) return;
  const cv = $('tnCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height, dpr = W / innerWidth;
  if (T.done) { T.done -= dt; if (T.done <= 0) { endTennis(true); return; } }
  // player movement
  const proj = (cx, cy, h = 0) => { const s = lerp(1, .5, cy), top = H * .2, bot = H * .9; const yy = lerp(bot, top, cy); const half = Math.min(W * .42, H * .36) * s; return [W / 2 + cx * half, yy - h * H * .12 * s, s]; };
  let want = T.px;
  if (T.tx !== null && T.drag !== null) { want = ((T.tx * dpr) - W / 2) / (Math.min(W * .42, H * .36)); }
  if (T.kl) want = T.px - 3 * dt; if (T.kr) want = T.px + 3 * dt;
  if (T.drag === null && !T.kl && !T.kr && T.ball && T.ball.vy < 0) want = T.ball.x + T.ball.vx * Math.max(0, T.ball.y) / Math.max(.4, -T.ball.vy); // auto-move to the ball
  T.px += clamp(want - T.px, -3 * dt, 3 * dt); T.px = clamp(T.px, -1.2, 1.2);
  T.swing = Math.max(0, T.swing - dt);
  if (!T.ball && !T.done) { T.wait -= dt; if (T.wait <= 0) serve(T.serve); }
  const b = T.ball;
  if (b) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.vh -= 3.2 * dt; b.h += b.vh * dt;
    if (b.h <= 0) { b.h = 0; b.vh = Math.abs(b.vh) * .75; b.bounces++; SFX.pop();
      const side = b.y < .5 ? 'me' : 'them';
      if (b.bounces === 1 && (Math.abs(b.x) > 1.05 || b.y < -0.02 || b.y > 1.02)) { point(b.last === 'me' ? 'them' : 'me'); }
      else if (b.bounces >= 2) point(side === 'me' ? 'them' : 'me');
    }
    if (T.ball) {
      // player hit
      if (b.vy < 0 && b.y < .12 && b.y > -.15 && Math.abs(b.x - T.px) < .32 && b.h < 1.4) {
        const power = T.swing > 0; T.rally++;
        b.vy = power ? rand(1.35, 1.6) : rand(.9, 1.1); b.vx = clamp((b.x - T.px) * 2.2 + rand(-.35, .35) + (power ? (Math.random() < .5 ? -.6 : .6) : 0), -1.3, 1.3); b.vh = power ? .5 : .95; b.h = Math.max(b.h, .4); b.bounces = 0; b.last = 'me';
        T.swing = 0; SFX[power ? 'splat' : 'boing'](); if (power) { T.msg = 'POWER SHOT!'; T.msgT = .7; }
      }
      // opponent AI
      const tx = b.vy > 0 ? b.x + b.vx * ((1 - b.y) / Math.max(.3, b.vy)) * .85 : 0;
      T.ox += clamp(tx - T.ox, -1.45 * dt, 1.45 * dt);
      if (T.ball && b.vy > 0 && b.y > .9 && b.y < 1.15 && b.h < 1.5) {
        const reach = Math.abs(b.x - T.ox) < .3, lucky = Math.random() < Math.max(.15, .9 - T.rally * .06 - Math.abs(b.vx) * .25);
        if (reach && lucky) { b.vy = -rand(.95, 1.25); b.vx = clamp(rand(-.9, .9) - T.ox * .3, -1.2, 1.2); b.vh = .95; b.h = Math.max(b.h, .4); b.bounces = 0; b.last = 'them'; SFX.boing(); }
        else if (b.y > 1.1) point('me');
      }
      if (T.ball && b.y < -.25) point('them');
      if (T.ball && b.y > 1.25) point('me');
    }
  }
  // draw
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#bfe6ff'); g.addColorStop(1, '#d8f5e6'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const c = [proj(-1.15, -.05), proj(1.15, -.05), proj(1.15, 1.05), proj(-1.15, 1.05)];
  x.fillStyle = '#9fd8c0'; x.beginPath(); c.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.fill();
  const L = (a, b2) => { x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b2[0], b2[1]); x.stroke(); };
  x.strokeStyle = '#fff'; x.lineWidth = 4 * dpr; L(proj(-1, 0), proj(1, 0)); L(proj(1, 0), proj(1, 1)); L(proj(1, 1), proj(-1, 1)); L(proj(-1, 1), proj(-1, 0)); L(proj(0, .25), proj(0, .75)); L(proj(-1, .25), proj(1, .25)); L(proj(-1, .75), proj(1, .75));
  // net
  const nl = proj(-1.15, .5), nr = proj(1.15, .5), nh = H * .07 * nl[2]; x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(nl[0], nl[1] - nh, nr[0] - nl[0], nh); x.fillStyle = '#fff'; x.fillRect(nl[0], nl[1] - nh - 3 * dpr, nr[0] - nl[0], 6 * dpr);
  const person = (cx, cy, col, name, swing) => { const [px, py, s] = proj(cx, cy); const r = 34 * s * dpr; x.fillStyle = 'rgba(70,60,100,.18)'; x.beginPath(); x.ellipse(px, py, r, r * .35, 0, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.roundRect(px - r * .6, py - r * 1.9, r * 1.2, r * 1.6, r * .5); x.fill(); x.fillStyle = '#f2c4a0'; x.beginPath(); x.arc(px, py - r * 2.3, r * .62, 0, 7); x.fill(); x.fillStyle = '#3a2f4a'; x.beginPath(); x.arc(px - r * .2, py - r * 2.35, r * .08, 0, 7); x.arc(px + r * .2, py - r * 2.35, r * .08, 0, 7); x.fill(); x.save(); x.translate(px + r * .7, py - r * 1.2); x.rotate(swing ? -1.4 : -.3); x.strokeStyle = '#8f86a8'; x.lineWidth = 4 * dpr * s; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r * 1.1); x.stroke(); x.strokeStyle = '#fff'; x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.ellipse(0, -r * 1.5, r * .35, r * .45, 0, 0, 7); x.fill(); x.stroke(); x.restore(); x.fillStyle = '#4a4060'; x.font = `700 ${14 * dpr * Math.max(.7, s)}px "Baloo 2",system-ui`; x.textAlign = 'center'; x.fillText(name, px, py + r * .9); };
  person(T.ox, 1.02, '#b9a7ff', T.opp, false);
  if (b) { const [sx, sy, s] = proj(b.x, b.y); x.fillStyle = 'rgba(70,60,100,.22)'; x.beginPath(); x.ellipse(sx, sy, 10 * s * dpr, 4 * s * dpr, 0, 0, 7); x.fill(); const [bx, by] = proj(b.x, b.y, b.h); x.fillStyle = '#e6ff6b'; x.strokeStyle = '#c3d64a'; x.lineWidth = 2 * dpr; x.beginPath(); x.arc(bx, by, 11 * s * dpr, 0, 7); x.fill(); x.stroke(); }
  person(T.px, -.02, CFG.color, CFG.kid, T.swing > 0);
  if (T.msgT > 0) { T.msgT -= dt; x.fillStyle = '#ffffff'; x.strokeStyle = '#5b5470'; x.lineWidth = 6 * dpr; x.font = `800 ${38 * dpr}px "Baloo 2",system-ui`; x.textAlign = 'center'; x.strokeText(T.msg, W / 2, H * .5); x.fillText(T.msg, W / 2, H * .5); }
}

// ======================= start screen =======================
export function initStart(onStart) {
  $('title').textContent = CFG.kid + 'ville'; document.title = CFG.kid + 'ville – city adventure';
  $('sub').textContent = 'A city adventure for ' + CFG.kid + ' and ' + CFG.pet.name;
  $('play').onclick = () => { initAudio(); unlockVoice(); initMusic(audioCtx()); initAmbience(audioCtx()); $('start').classList.add('off'); onStart(); SFX.yay(); setTimeout(() => G.speak?.(G.player, 'Welcome to ' + CFG.kid + 'ville! Let\'s go!', 2), 600); };
}

// flying: Jump climbs, Grab descends (labels follow)
G.onFly = (on, v) => {
  const jl = document.querySelector('#bJump .lbl');
  if (on) {
    if (jl) jl.textContent = 'Up'; $('bFireL').textContent = 'Down'; $('bFireIco').innerHTML = iconSvg('down');
    G.speak?.('narrator', v.type === 'drone' ? 'Drone ready! Jump to go up, Grab to go down. Tap the horn to switch camera.' : v.type === 'plane' ? 'Push forward to speed down the runway, then pull up to fly! Jump for boost.' : 'Jump to go up, Grab to go down, and steer with the stick!', 2);
  } else { if (jl) jl.textContent = 'Jump'; setWeaponUI(WEAPONS[G.player.weapon], true); } // back on foot: restore the button quietly
};
