// The island map: tap the minimap (or press M, or open Map on the phone).
// • Drag to move around, pinch / mouse wheel / + – to zoom, the target button jumps back to you.
// • Tap anywhere (or a place chip) to pick a spot: set a waypoint (GPS arrows lead you there) or fast travel.
// • The whole island is drawn from the same height and biome functions as the 3D world, so it matches.
import { G, CFG, clamp, lerp, angDiff, SFX, tone, toast, burst, heightAt, insideBuilding, collideWorld } from './core.js';
import { ROADS, ROADW } from './world.js';
import { terrainH, biomeColor, TRACK } from './island.js';
import { iconSvg, iconImage } from './icons.js';

const X0 = -480, X1 = 480, Z0 = -470, Z1 = 340, PX = 2; // base image: 2 px per metre
let base = null;
const isSea = (x, z) => z > 239 || Math.abs(x) > 472 || z < -462;
// built a few rows at a time in the background so the game never freezes for it
let job = null;
function stepBase(budget) {
  if (base) return true;
  const S = 4, nx = (X1 - X0) / S | 0, nz = (Z1 - Z0) / S | 0;
  if (!job) job = { j: -1, k: 0, H: new Float32Array((nx + 2) * (nz + 2)), t: null };
  const H = job.H, t0 = performance.now();
  while (job.j <= nz) { const j = job.j++; for (let i = -1; i <= nx; i++) H[(j + 1) * (nx + 2) + i + 1] = terrainH(X0 + i * S, Z0 + j * S); if (performance.now() - t0 > budget) return false; }
  buildBase(H); return true;
}
export function warmMap() { const tick = () => { if (!stepBase(5)) setTimeout(tick, 16); }; setTimeout(tick, 1500); }
function buildBase(H) {
  if (base) return base;
  // 1) terrain colours, sampled every 4 m, smoothed up
  const S = 4, nx = (X1 - X0) / S | 0, nz = (Z1 - Z0) / S | 0, t = document.createElement('canvas'); t.width = nx; t.height = nz;
  const tx = t.getContext('2d'), im = tx.createImageData(nx, nz), c = [0, 0, 0];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * S, z = Z0 + j * S, k = (j * nx + i) * 4, h = H[(j + 1) * (nx + 2) + i + 1];
    let r, g, b;
    if (isSea(x, z)) { const d = clamp((z - 239) / 70, 0, 1); r = lerp(.45, .2, d); g = lerp(.82, .6, d); b = lerp(1, .9, d); }
    else if (h <= .05) { r = .62; g = .88; b = .6; }
    else {
      const sl = Math.hypot(H[(j + 1) * (nx + 2) + i + 2] - H[(j + 1) * (nx + 2) + i], H[(j + 2) * (nx + 2) + i + 1] - H[j * (nx + 2) + i + 1]) / (S * 2);
      biomeColor(x, z, h, sl, c); const sh = clamp(1 + (H[(j + 1) * (nx + 2) + i] - h) * .06, .75, 1.2); // a little hill shading
      r = c[0] * sh; g = c[1] * sh; b = c[2] * sh;
    }
    im.data[k] = clamp(r, 0, 1) * 255; im.data[k + 1] = clamp(g, 0, 1) * 255; im.data[k + 2] = clamp(b, 0, 1) * 255; im.data[k + 3] = 255;
  }
  tx.putImageData(im, 0, 0);
  const cv = document.createElement('canvas'); cv.width = (X1 - X0) * PX; cv.height = (Z1 - Z0) * PX;
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(t, 0, 0, cv.width, cv.height);
  x.setTransform(PX, 0, 0, PX, -X0 * PX, -Z0 * PX); // draw in world metres from here on
  // beach
  x.fillStyle = '#ffe1a1'; x.fillRect(-260, 208, 520, 31);
  // roads: town grid, airfield road, runway
  x.lineCap = 'round'; x.strokeStyle = '#ffffff'; x.lineWidth = ROADW + 2;
  for (const r of ROADS) { x.beginPath(); x.moveTo(r, -208); x.lineTo(r, 208); x.stroke(); x.beginPath(); x.moveTo(-208, r); x.lineTo(208, r); x.stroke(); }
  x.fillStyle = '#ffffff'; x.fillRect(206, -47, 84, 14);
  x.fillStyle = '#6d6880'; x.fillRect(287, -160, 26, 320); x.fillStyle = '#ffffff'; for (let z = -140; z <= 140; z += 14) x.fillRect(299.5, z - 3, 1.2, 6);
  // motocross loop
  x.strokeStyle = '#c99a6b'; x.lineWidth = TRACK.w + 2; x.beginPath(); x.ellipse(TRACK.cx, TRACK.cz, TRACK.rx, TRACK.rz, 0, 0, 7); x.stroke();
  // buildings
  x.fillStyle = '#f7d9ea'; x.strokeStyle = '#d6a9c6'; x.lineWidth = 1;
  for (const c of G.colliders) { if (c.x1 - c.x0 > 120 || Math.abs(c.x0) > 1000) continue; x.fillRect(c.x0, c.z0, c.x1 - c.x0, c.z1 - c.z0); x.strokeRect(c.x0, c.z0, c.x1 - c.x0, c.z1 - c.z0); }
  // pond, pier
  const pd = G.spots.pond; if (pd) { x.fillStyle = '#7fd0ff'; x.beginPath(); x.arc(pd.x, pd.z, pd.r, 0, 7); x.fill(); }
  x.fillStyle = '#c99a6b'; x.fillRect(58, 228, 4.2, 74);
  base = cv; return base;
}

// ---------- places ----------
function places() {
  const s = G.spots, L = [
    ['Town', { x: 0, z: 0 }, 'home', '#ff8a3d'], ['Beach', s.beach, 'sun', '#ffb020'], ['Stunt park', s.stunt, 'flag', '#ff4f8b'], ['Park', s.park, 'tree', '#3fbf6a'],
    ['Pizza', s.pizza, 'pizza', '#ff6b5b'], ['Chapel', s.chapel, 'heart', '#ff7eb6'], ['Police', s.police, 'star', '#4d7cff'], ['Garage', s.garage, 'car', '#e0a800'],
    ['Tennis', s.tennis, 'tennis', '#2ec4a0'], ['Car wash', s.wash, 'bubble', '#9b8cff'], ['Airfield', { x: 300, z: -20 }, 'plane', '#3fb8ff'],
    ['Helipad', { x: 322, z: 92 }, 'heli', '#3fb8ff'], ['Beach helipad', { x: -150, z: 222 }, 'heli', '#3fb8ff'], ['Motocross', G.trackStart || { x: TRACK.cx + TRACK.rx, z: TRACK.cz }, 'moto', '#c9772b'],
    ['Mountains', { x: -390, z: -260 }, 'mountain', '#8a6f55'], ['Forest', { x: 40, z: -370 }, 'tree', '#2e8b57'], ['Desert', { x: 415, z: 60 }, 'sun', '#e0a800'], ['Fishing pier', G.fishSpot, 'fish', '#2b8fd6'],
  ];
  return L.filter(p => p[1]).map(([name, p, icon, col]) => ({ name, x: p.x, z: p.z, icon, col }));
}

// ---------- the overlay ----------
let root = null, cv, ctx, open = false, view = { x: 0, z: 0, s: 1.4 }, sel = null, raf = 0;
const ptrs = new Map(); let drag = null;
function css() {
  const st = document.createElement('style'); st.textContent = `
#mapO{position:fixed;inset:0;z-index:30;display:none;background:rgba(43,33,64,.55);backdrop-filter:blur(3px);font-family:"Baloo 2",system-ui;color:#2b2140}
#mapO.on{display:block;animation:mapIn .28s cubic-bezier(.2,1.5,.4,1)}
@keyframes mapIn{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}
#mapO .card{position:absolute;inset:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));border-radius:28px;overflow:hidden;border:6px solid #fffaf5;box-shadow:0 10px 0 rgba(43,33,64,.35);background:#5cc8ff}
#mapO canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
#mapO .top{position:absolute;left:12px;right:12px;top:12px;display:flex;gap:10px;align-items:center;pointer-events:none}
#mapO .ttl{background:#ff8a3d;color:#fff;font-weight:900;font-size:22px;padding:4px 16px 4px 10px;border-radius:18px;box-shadow:0 4px 0 #c75f1c;display:flex;align-items:center;gap:6px;-webkit-text-stroke:0}
#mapO .ttl svg{width:30px;height:30px}
#mapO .sp{flex:1}
#mapO button{font-family:inherit;border:0;cursor:pointer;pointer-events:auto;touch-action:manipulation}
#mapO .rb{width:52px;height:52px;border-radius:50%;background:#fffaf5;box-shadow:0 4px 0 rgba(43,33,64,.25);display:grid;place-items:center;padding:0}
#mapO .rb svg{width:26px;height:26px}#mapO .rb:active{transform:translateY(3px);box-shadow:0 1px 0 rgba(43,33,64,.25)}
#mapO .x{background:#ff4f6d}#mapO .zi,#mapO .zo{background:#7a5cff}#mapO .me{background:#ff4f8b}
#mapO .zoom{position:absolute;right:12px;top:76px;display:flex;flex-direction:column;gap:10px}
#mapO .chips{position:absolute;left:0;right:0;bottom:12px;display:flex;gap:8px;overflow-x:auto;padding:4px 12px 8px;scrollbar-width:none}
#mapO .chips::-webkit-scrollbar{display:none}
#mapO .chip{flex:none;display:flex;align-items:center;gap:6px;padding:6px 14px 6px 6px;border-radius:22px;background:#fffaf5;font-weight:800;font-size:16px;color:#2b2140;box-shadow:0 4px 0 rgba(43,33,64,.22)}
#mapO .chip i{width:30px;height:30px;border-radius:50%;display:grid;place-items:center}#mapO .chip i svg{width:20px;height:20px}
#mapO .chip:active{transform:translateY(3px)}
#mapO .wp{position:absolute;left:12px;top:76px;display:none;align-items:center;gap:8px;background:#fffaf5;border-radius:20px;padding:6px 8px 6px 14px;font-weight:800;font-size:15px;box-shadow:0 4px 0 rgba(43,33,64,.22);pointer-events:auto}
#mapO .wp.on{display:flex}#mapO .wp button{background:#ffe3e8;color:#ff3b5c;border-radius:14px;padding:4px 10px;font-weight:900;font-size:14px}
#mapO .pop{position:absolute;left:50%;bottom:74px;transform:translate(-50%,30px) scale(.9);opacity:0;pointer-events:none;transition:.22s cubic-bezier(.2,1.5,.4,1);background:#fffaf5;border-radius:24px;padding:12px 14px 14px;box-shadow:0 8px 0 rgba(43,33,64,.3);min-width:min(320px,86vw);text-align:center}
#mapO .pop.on{transform:translate(-50%,0) scale(1);opacity:1;pointer-events:auto}
#mapO .pop h3{margin:0;font-size:24px;line-height:1.1;font-weight:900}#mapO .pop p{margin:2px 0 10px;font-size:15px;font-weight:700;color:#8a7fb0}
#mapO .pop .acts{display:flex;gap:10px;justify-content:center}
#mapO .pop .acts button{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;font-weight:900;font-size:18px;color:#fff;padding:10px 12px;border-radius:18px}
#mapO .pop .acts svg{width:24px;height:24px}
#mapO .bW{background:#ff4f8b;box-shadow:0 5px 0 #c42d65}#mapO .bF{background:#7a5cff;box-shadow:0 5px 0 #5236c9}#mapO .bF.no{background:#b9b2cc;box-shadow:0 5px 0 #8f88a6}
#mapO .pop .acts button:active{transform:translateY(4px);box-shadow:0 1px 0 rgba(0,0,0,.2)}
#mini{pointer-events:auto;cursor:pointer;transition:transform .15s}#mini:active{transform:scale(.92)}
#miniTag{position:absolute;top:calc(max(10px,env(safe-area-inset-top)) + 42px + 104px);right:calc(max(10px,env(safe-area-inset-right)) + 30px);pointer-events:auto;cursor:pointer;background:#ff8a3d;color:#fff;font:900 13px/1 "Baloo 2",system-ui;padding:5px 10px 4px;border-radius:12px;box-shadow:0 3px 0 #c75f1c;display:flex;gap:4px;align-items:center}
#miniTag svg{width:15px;height:15px}
@media (max-width:560px){#miniTag{top:calc(max(10px,env(safe-area-inset-top)) + 42px + 80px);right:calc(max(10px,env(safe-area-inset-right)) + 18px)}}
body.indoor #miniTag,body.tn #miniTag{display:none}`;
  document.head.appendChild(st);
}
function build() {
  root = document.createElement('div'); root.id = 'mapO';
  root.innerHTML = `<div class="card"><canvas></canvas>
  <div class="top"><div class="ttl">${iconSvg('map')}${CFG.kid}ville Island</div><div class="sp"></div><button class="rb x" aria-label="Close map">${iconSvg('close')}</button></div>
  <div class="wp"><span>Waypoint set</span><button>Clear</button></div>
  <div class="zoom"><button class="rb zi" aria-label="Zoom in">${iconSvg('plus')}</button><button class="rb zo" aria-label="Zoom out">${iconSvg('minus')}</button><button class="rb me" aria-label="Find me">${iconSvg('me')}</button></div>
  <div class="pop"><h3></h3><p></p><div class="acts"><button class="bW">${iconSvg('pin')}<span>Waypoint</span></button><button class="bF">${iconSvg('bolt')}<span>Fast travel</span></button></div></div>
  <div class="chips"></div></div>`;
  document.body.appendChild(root);
  cv = root.querySelector('canvas'); ctx = cv.getContext('2d');
  root.querySelector('.x').onclick = closeMap;
  root.addEventListener('pointerdown', e => { if (e.target === root) closeMap(); });
  root.querySelector('.zi').onclick = () => zoomBy(1.5); root.querySelector('.zo').onclick = () => zoomBy(1 / 1.5);
  root.querySelector('.me').onclick = () => { glide(G.player.x, G.player.z); tone(700, .06, 'triangle', .07); };
  root.querySelector('.wp button').onclick = () => { clearWaypoint(); tone(300, .08, 'triangle', .07); };
  root.querySelector('.bW').onclick = () => { if (!sel) return; setWaypoint(sel.x, sel.z, sel.name); closeMap(); };
  root.querySelector('.bF').onclick = () => { if (!sel) return; fastTravel(sel.x, sel.z, sel.name); };
  const chips = root.querySelector('.chips');
  chips.innerHTML = places().map((p, i) => `<button class="chip" data-i="${i}"><i style="background:${p.col}">${iconSvg(p.icon)}</i>${p.name}</button>`).join('');
  chips.querySelectorAll('.chip').forEach(b => b.onclick = () => { const p = places()[+b.dataset.i]; select(p.x, p.z, p); glide(p.x, p.z, Math.max(view.s, 1.6)); });
  // drag / pinch / wheel / tap
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, vx: view.x, vz: view.z, d0: pinchD(), s0: view.s }; view.glide = null; });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId); const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!drag) return; drag.moved += Math.hypot(dx, dy);
    if (ptrs.size >= 2) { const d = pinchD(); if (drag.d0) view.s = clamp(drag.s0 * d / drag.d0, .45, 6); }
    else { view.x -= dx / view.s; view.z -= dy / view.s; }
    clampView();
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
    if (drag && ptrs.size === 0) { if (drag.moved < 10 && performance.now() - drag.t < 500) tapAt(e.clientX, e.clientY); drag = null; }
    else if (drag) { drag.d0 = pinchD(); drag.s0 = view.s; }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
  addEventListener('resize', () => open && size());
}
export function initMap() {
  css(); warmMap();
  const mini = document.getElementById('mini');
  if (mini) { mini.addEventListener('click', openMap); const tag = document.createElement('button'); tag.id = 'miniTag'; tag.innerHTML = iconSvg('map') + 'MAP'; tag.style.border = '0'; tag.onclick = openMap; mini.after(tag); }
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !G.tennisOn && G.started && !document.activeElement?.matches?.('input,textarea')) { open ? closeMap() : openMap(); } else if (open && e.code === 'Escape') closeMap(); });
}
const pinchD = () => { const a = [...ptrs.values()]; return a.length >= 2 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0; };
function clampView() { view.x = clamp(view.x, X0, X1); view.z = clamp(view.z, Z0, Z1); }
function zoomBy(f) { view.glide = { x: view.x, z: view.z, s: clamp(view.s * f, .45, 6) }; tone(f > 1 ? 640 : 480, .05, 'triangle', .06); }
function glide(x, z, s = view.s) { view.glide = { x, z, s }; }
function size() { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); cv.width = r.width * d | 0; cv.height = r.height * d | 0; view.dpr = d; view.w = r.width; view.h = r.height; }
const toScreen = (x, z) => [view.w / 2 + (x - view.x) * view.s, view.h / 2 + (z - view.z) * view.s];
const toWorld = (sx, sy) => [view.x + (sx - view.w / 2) / view.s, view.z + (sy - view.h / 2) / view.s];

function tapAt(cx, cy) {
  const r = cv.getBoundingClientRect(), sx = cx - r.left, sy = cy - r.top;
  // a place pin under the finger wins
  let best = null, bd = 30;
  for (const p of places()) { const [a, b] = toScreen(p.x, p.z), d = Math.hypot(a - sx, b - sy); if (d < bd) { bd = d; best = p; } }
  if (best) { select(best.x, best.z, best); return; }
  const [x, z] = toWorld(sx, sy);
  if (isSea(x, z) && z > 300) { sel = null; pop(false); toast('That\'s the deep sea!'); return; }
  select(x, z, null);
}
function select(x, z, place) {
  const p = G.player, d = Math.hypot(x - p.x, z - p.z);
  sel = { x, z, name: place ? place.name : areaName(x, z), place };
  root.querySelector('.pop h3').textContent = sel.name;
  root.querySelector('.pop p').textContent = d < 15 ? 'You are here!' : Math.round(d) + ' m away';
  const busy = !!G.event, bF = root.querySelector('.bF'); bF.classList.toggle('no', busy); bF.querySelector('span').textContent = busy ? 'Finish job first' : 'Fast travel';
  pop(true); SFX.ding?.();
}
function areaName(x, z) {
  if (z > 239) return 'The sea'; if (z > 205) return 'The beach';
  if (Math.abs(x) <= 215 && Math.abs(z) <= 215) return 'In town';
  if (x > 280 && x < 340 && Math.abs(z) < 170) return 'Airfield'; if (x > 350) return 'Desert';
  if (x < -250) return 'Mountains'; if (z < -250) return 'Forest'; return 'Countryside';
}
function pop(on) { root.querySelector('.pop').classList.toggle('on', on); }

// ---------- waypoints and fast travel ----------
export function setWaypoint(x, z, name) {
  G.gpsTo = { x, z, icon: '📍', until: 1e12, name, wp: true };
  G.objective = { icon: '📍', text: name || 'Waypoint', x, z, pic: ['📍'] };
  toast((name ? name : 'Waypoint') + ': follow the arrows!', 2.5); SFX.yay?.();
}
export function clearWaypoint() { if (G.gpsTo?.wp) { G.gpsTo = null; if (G.objective?.icon === '📍') G.objective = null; } updateWpTag(); }
function updateWpTag() { if (root) root.querySelector('.wp').classList.toggle('on', !!G.gpsTo?.wp); }
function safeSpot(x, z) {
  for (let r = 0; r <= 60; r += 3) for (let a = 0; a < 12; a++) {
    const th = a / 12 * Math.PI * 2, px = x + Math.cos(th) * r, pz = z + Math.sin(th) * r;
    if (isSea(px, pz) || insideBuilding(px, pz, 0, 1.5) || Math.abs(px) > 470) continue;
    if (G.spots.pond && Math.hypot(px - G.spots.pond.x, pz - G.spots.pond.z) < G.spots.pond.r + 1) continue;
    return { x: px, z: pz };
    if (r === 0) break;
  }
  return { x: 0, z: 40 };
}
let fadeEl = null;
function fade(v, ms) {
  if (!fadeEl) { fadeEl = document.createElement('div'); fadeEl.style.cssText = 'position:fixed;inset:0;z-index:41;pointer-events:none;opacity:0;background:radial-gradient(circle,#fffaf5 0%,#b9a8ff 60%,#7a5cff 100%)'; document.body.appendChild(fadeEl); }
  fadeEl.style.transition = `opacity ${ms}ms`; fadeEl.style.opacity = v;
}
export function fastTravel(x, z, name) {
  if (G.event) { toast('Finish or skip your job first!', 2.2); SFX.buzz?.(); return; }
  const p = G.player, sp = safeSpot(x, z);
  closeMap(); fade(1, 300); tone(300, .35, 'sine', .12, 1200); SFX.whoosh?.();
  setTimeout(() => {
    const v = p.vehicle, keep = v && !v.st?.fly && !['drone', 'plane', 'heli', 'boat'].includes(v.type);
    if (v) G.exitVehicle?.();
    p.x = sp.x; p.z = sp.z; collideWorld(p, p.r || .5); p.y = heightAt(p.x, p.z) + .2; p.vx = p.vy = p.vz = 0; p.g?.position.set(p.x, p.y, p.z);
    if (keep) { const cs = safeSpot(sp.x + 5, sp.z + 2); v.x = cs.x; v.z = cs.z; v.y = heightAt(cs.x, cs.z); v.vx = v.vy = v.vz = 0; v.g.position.set(v.x, v.y, v.z); }
    if (G.gpsTo?.wp && Math.hypot(G.gpsTo.x - p.x, G.gpsTo.z - p.z) < 70) clearWaypoint();
    G.camSnap = true; G.cheerKid?.(1);
    burst(p.x, p.y + 1, p.z, 26, [0xffffff, 0xb9a8ff, 0xffd23f, 0x7a5cff], 7, .25, .7, 1);
    fade(0, 500); tone(900, .2, 'triangle', .1, 1400, .05); toast('Whoosh! ' + (name || ''), 2);
  }, 380);
}

// ---------- open / close / draw ----------
export function openMap() {
  if (G.tennisOn || G.room) return;
  if (!root) build();
  stepBase(1e9);
  open = true; root.classList.add('on'); size(); sel = null; pop(false); updateWpTag();
  view.x = clamp(G.player.x, X0, X1); view.z = clamp(G.player.z, Z0, Z1); view.s = .9; view.glide = null;
  G.mapOpen = true; G.paused = true; tone(520, .06, 'triangle', .07); tone(780, .08, 'triangle', .06, null, .06);
  cancelAnimationFrame(raf); const loop = () => { if (!open) return; draw(); raf = requestAnimationFrame(loop); }; loop();
}
export function closeMap() { if (!open) return; open = false; root.classList.remove('on'); G.mapOpen = false; G.paused = false; cancelAnimationFrame(raf); }
G.openMap = openMap; G.closeMap = closeMap; G.setWaypoint = setWaypoint; G.fastTravel = fastTravel;

const pinImg = {};
function pinIcon(k) { return pinImg[k] || (pinImg[k] = iconImage(k, '#fff')); }
function pinAt(x, z, col, icon, r, label, ring) {
  const [a, b] = toScreen(x, z); if (a < -40 || b < -40 || a > view.w + 40 || b > view.h + 40) return;
  ctx.fillStyle = 'rgba(43,33,64,.25)'; ctx.beginPath(); ctx.ellipse(a, b + r * .9, r * .8, r * .3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = col; ctx.strokeStyle = ring || '#fff'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill(); ctx.stroke();
  const im = icon && pinIcon(icon); if (im && im.complete && im.naturalWidth) ctx.drawImage(im, a - r * .68, b - r * .68, r * 1.36, r * 1.36);
  if (label) { ctx.font = '900 14px "Baloo 2",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = 4; ctx.strokeStyle = '#fffaf5'; ctx.strokeText(label, a, b - r - 6); ctx.fillStyle = '#2b2140'; ctx.fillText(label, a, b - r - 6); }
}
function draw() {
  if (view.glide) { const g = view.glide, k = .2; view.x = lerp(view.x, g.x, k); view.z = lerp(view.z, g.z, k); view.s = lerp(view.s, g.s, k); if (Math.abs(view.x - g.x) + Math.abs(view.z - g.z) < .5 && Math.abs(view.s - g.s) < .01) view.glide = null; clampView(); }
  const d = view.dpr, W = view.w, H = view.h; ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = '#2f8fd8'; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = view.s < 2.5;
  const [ox, oy] = toScreen(X0, Z0); ctx.drawImage(base, ox, oy, (X1 - X0) * view.s, (Z1 - Z0) * view.s);
  // GPS route
  if (G.route && G.objective) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; for (const [w, c] of [[9, '#fff'], [5, CFG.color]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); G.route.forEach((q, i) => { const [a, b] = toScreen(q.x, q.z); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.stroke(); } }
  // places (labels when zoomed in enough)
  const lab = view.s > .75;
  for (const p of places()) pinAt(p.x, p.z, p.col, p.icon, view.s > 2 ? 15 : 12, lab ? p.name : '');
  for (const g of G.givers || []) if (g.avail) pinAt(g.x, g.z, '#ff3b5c', 'talk', 10);
  for (const q of G.parties || []) pinAt(q.x, q.z, '#ff4f8b', 'party', 11);
  for (const r of G.remotes || []) pinAt(r.x, r.z, r.col || '#7a5cff', 'wave', 12, r.name);
  // objective / waypoint
  if (G.objective) { const o = G.objective, pul = 1 + Math.sin(performance.now() / 160) * .12; pinAt(o.x, o.z, G.gpsTo?.wp && o.icon === '📍' ? '#ff4f8b' : CFG.color, 'pin', 15 * pul, G.gpsTo?.wp ? (G.gpsTo.name || 'Waypoint') : ''); }
  // selected spot
  if (sel) { const [a, b] = toScreen(sel.x, sel.z), t = performance.now() / 300; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.setLineDash([8, 7]); ctx.lineDashOffset = -t * 10; ctx.beginPath(); ctx.arc(a, b, 22, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = '#ff4f8b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a - 9, b); ctx.lineTo(a + 9, b); ctx.moveTo(a, b - 9); ctx.lineTo(a, b + 9); ctx.stroke(); }
  // me: a bold arrow
  const p = G.player, [a, b] = toScreen(p.x, p.z), pul = 1 + Math.sin(performance.now() / 200) * .15;
  ctx.fillStyle = 'rgba(255,79,139,.25)'; ctx.beginPath(); ctx.arc(a, b, 22 * pul, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(a, b); ctx.rotate(-(p.yaw) + Math.PI); ctx.fillStyle = '#ff4f8b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(11, 11); ctx.lineTo(0, 5); ctx.lineTo(-11, 11); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  updateWpTag();
}

// ---------- the minimap: drawn with the same island picture, rotated with the camera ----------
export function drawMini(cv, R) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, p = G.player, cy = G.camYaw;
  const fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy), sc = .55;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.save(); x.beginPath(); x.arc(W / 2, H / 2, R, 0, 7); x.clip();
  x.fillStyle = '#2f8fd8'; x.fillRect(0, 0, W, H);
  // world -> screen: a = W/2 + ((x-px)*rx + (z-pz)*rz)*sc, b = H/2 - ((x-px)*fx + (z-pz)*fz)*sc
  x.setTransform(sc * rx, -sc * fx, sc * rz, -sc * fz, W / 2 - sc * (rx * p.x + rz * p.z), H / 2 + sc * (fx * p.x + fz * p.z));
  if (base) x.drawImage(base, X0, Z0, X1 - X0, Z1 - Z0);
  else { x.fillStyle = '#9fe0a0'; x.fillRect(X0, Z0, X1 - X0, 239 - Z0); x.strokeStyle = '#fff'; x.lineWidth = ROADW; for (const r of ROADS) { x.beginPath(); x.moveTo(r, -208); x.lineTo(r, 208); x.moveTo(-208, r); x.lineTo(208, r); x.stroke(); } }
  if (G.route && G.objective) { x.lineJoin = 'round'; x.lineCap = 'round'; for (const [w, c] of [[11, '#fff'], [6.5, CFG.color]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); G.route.forEach((q, i) => i ? x.lineTo(q.x, q.z) : x.moveTo(q.x, q.z)); x.stroke(); } }
  x.setTransform(1, 0, 0, 1, 0, 0);
  const T = (wx, wz) => { const dx = wx - p.x, dz = wz - p.z; return [W / 2 + (dx * rx + dz * rz) * sc, H / 2 - (dx * fx + dz * fz) * sc]; };
  for (const c of G.cops || []) { const [a, b] = T(c.x, c.z); x.fillStyle = (G.t * 4 | 0) % 2 ? '#ff5b7a' : '#5b8cff'; x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); }
  for (const g of G.givers || []) { if (!g.avail) continue; const [a, b] = T(g.x, g.z); x.fillStyle = '#ff3b5c'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 6, 0, 7); x.fill(); x.stroke(); }
  for (const r of G.remotes || []) { const [a, b] = T(r.x, r.z); x.fillStyle = r.col; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(a, b, 6, 0, 7); x.fill(); x.stroke(); }
  if (G.objective) {
    let [a, b] = T(G.objective.x, G.objective.z); const dx = a - W / 2, dy = b - H / 2, dl = Math.hypot(dx, dy), lim = R - 10;
    if (dl > lim) { a = W / 2 + dx / dl * lim; b = H / 2 + dy / dl * lim; }
    x.fillStyle = G.gpsTo?.wp ? '#ff4f8b' : CFG.color; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); x.stroke();
    if (dl > lim) { x.save(); x.translate(a, b); x.rotate(Math.atan2(dy, dx)); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(4, -4); x.lineTo(9, 0); x.lineTo(4, 4); x.fill(); x.restore(); }
  }
  // me
  x.translate(W / 2, H / 2); x.rotate(-angDiff(cy, p.yaw)); x.fillStyle = '#ff4f8b'; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(0, -9); x.lineTo(7, 7); x.lineTo(0, 3); x.lineTo(-7, 7); x.closePath(); x.fill(); x.stroke();
  x.restore();
  // north marker on the rim
  const na = Math.atan2(-(-fz) * 1, 0); // direction of -z (north) on screen
  { const nx = -rz, ny = fz; const l = Math.hypot(nx, ny) || 1, ax = W / 2 + nx / l * (R - 9), ay = H / 2 + ny / l * (R - 9); x.fillStyle = '#ff4f6d'; x.beginPath(); x.arc(ax, ay, 8, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '900 11px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N', ax, ay + .5); void na; }
}
