// Work and wheels.
// • Shifts: pick a job in the phone and keep working it: each finished run starts the next one,
//   pays a shift bonus, and the phone shows what you earned. Postie (new parcel runs), Taxi driver,
//   Pizza rider and Firefighter.
// • Garage: buy parts with coins and they're fitted to any car you drive: spoiler, gold rims,
//   monster wheels, neon underglow, racing stripes, roof rack, bull bar.
import { G, THREE, CFG, mat, mesh, rbox, cyl, sph, pick, rand, clamp, toast, SFX, burst, addCoins, persist, say } from './core.js';
import { iconSvg } from './icons.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ======================= shifts =======================
const SHIFTS = [
  { type: 'parcel', icon: 'gift', name: 'Postie', desc: 'Pick up parcels at the depot and deliver them to doors around town.' },
  { type: 'taxi', icon: 'taxi', name: 'Taxi driver', desc: 'Drive people where they need to go. Fast rides pay more!' },
  { type: 'pizza', icon: 'pizza', name: 'Pizza rider', desc: 'Hot pizzas, hungry houses. Beat the timer for tips.' },
  { type: 'fire', icon: 'fire', name: 'Firefighter', desc: 'Blast out bin fires with the Air Cannon before they spread.' },
  { type: 'fisher', icon: 'fish', name: 'Fisher', desc: 'Catch fresh fish off the pier for the market.' },
  { type: 'rescue', icon: 'buoy', name: 'Lifeguard', desc: 'Swim out and bring tired swimmers back to the beach.' },
];
G.shift = null;
function startShift(type) {
  if (G.event) { G.speak?.('narrator', 'Finish or skip your current job first.', 2); return false; }
  G.shift = { type, runs: 0, earned: 0 }; SFX.whistle?.();
  const s = SHIFTS.find(s => s.type === type); toast(s.name); G.speak?.('narrator', 'Shift started: ' + s.name + '! Let\'s go!', 2);
  nextRun(); return true;
}
function nextRun() {
  if (!G.shift || G.event) return;
  const ok = G.debugEvent?.(G.shift.type);
  if (!ok) setTimeout(nextRun, 3000);
}
export function endShift() {
  if (!G.shift) return; const s = G.shift; G.shift = null;
  if (G.event) { G.event.cleanup?.(); G.endEvent?.('', 0); }
  toast('🪙 ' + s.earned); G.speak?.('narrator', 'Shift over! You did ' + s.runs + ' runs and earned ' + s.earned + ' coins.', 2);
}
// a finished job during a shift: shift bonus, then the next run starts by itself
G.onJobDone = (coins) => {
  if (!G.shift || !coins) return;
  const bonus = Math.round(coins * .25 + G.shift.runs * 2); G.shift.runs++; G.shift.earned += coins + bonus;
  addCoins(bonus); setTimeout(() => toast('Shift bonus +' + bonus), 1400);
  setTimeout(nextRun, 2600);
};

// ---------- the parcel run (new job) ----------
let depot = null;
function makeDepot() {
  if (depot) return depot;
  const x = 46, z = -28, g = new THREE.Group(); g.position.set(x, 0, z); G.scene.add(g);
  mesh(rbox(6, 3.2, 3.4, .2), mat(0xff6b5b), 0, 1.6, 0, g); mesh(rbox(6.6, .4, 4, .1), mat(0xffd23f), 0, 3.4, 0, g);
  mesh(new THREE.BoxGeometry(2.4, 2.2, .1), mat(0x4a4658), 0, 1.2, 1.72, g);
  for (let i = 0; i < 6; i++) mesh(rbox(.8, .6, .7, .06), mat(0xc9935a), -2 + (i % 3) * .85, .3 + Math.floor(i / 3) * .6, 2.3, g);
  const sg = document.createElement('canvas'); sg.width = 256; sg.height = 64; const c = sg.getContext('2d'); c.fillStyle = '#ffd23f'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#2b2140'; c.font = '800 38px system-ui'; c.textAlign = 'center'; c.fillText('POST', 128, 46);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sg) })); sign.position.set(0, 4.1, 2.02); g.add(sign);
  G.colliders.push({ x0: x - 3, x1: x + 3, z0: z - 1.7, z1: z + 1.7, h: 3.6, top: 3.6 });
  return depot = { x, z: z + 4.5 };
}
G.extraEvents = { ...(G.extraEvents || {}),
  parcel() {
    const p = G.player, D = makeDepot();
    G.onMessage?.('Samville Post', 'Four parcels to deliver! Pick them up at the POST depot.', '🎁');
    let stage = 0, n = 0, timer = 0, door = null;
    const pickDoor = () => { const far = G.doors.filter(d => !d.noTaxi && Math.hypot(d.x - p.x, d.z - p.z) > 50 && Math.hypot(d.x - p.x, d.z - p.z) < 200); return pick(far.length ? far : G.doors.filter(d => !d.noTaxi)); };
    return {
      update(dt) {
        if (stage === 0) {
          G.objective = { icon: '🎁', text: 'Post depot', x: D.x, z: D.z, pic: ['🎁'] };
          if (Math.hypot(D.x - p.x, D.z - p.z) < 7) { stage = 1; p.carry = 'parcel'; door = pickDoor(); timer = 60; SFX.ding(); toast('📦 x4'); }
        } else {
          timer = Math.max(0, timer - dt);
          G.objective = { icon: '🏠', text: (n + 1) + '/4' + (timer > 0 ? '  ' + Math.ceil(timer) + 's' : ''), x: door.x, z: door.z };
          if (Math.hypot(door.x - p.x, door.z - p.z) < 6) {
            const pay = 9 + (timer > 0 ? 6 : 0); addCoins(pay); toast('📦 +' + pay); SFX.coin(); burst(door.x, 2, door.z, 10, [0xc9935a, 0xffd23f], 3, .18, .8);
            n++; if (n >= 4) { p.carry = null; G.endEvent('All parcels delivered!', 12); } else { door = pickDoor(); timer = 60; }
          }
        }
      },
      cleanup() { p.carry = null; },
    };
  },
};

// ======================= garage: car parts =======================
const PARTS = [
  { id: 'spoiler', name: 'Spoiler', price: 40, icon: 'flag' },
  { id: 'rims', name: 'Gold rims', price: 30, icon: 'star' },
  { id: 'monster', name: 'Monster wheels', price: 90, icon: 'car' },
  { id: 'neon', name: 'Neon underglow', price: 50, icon: 'party' },
  { id: 'stripes', name: 'Racing stripes', price: 25, icon: 'flag' },
  { id: 'rack', name: 'Roof rack', price: 20, icon: 'gift' },
  { id: 'bull', name: 'Bull bar', price: 30, icon: 'truck' },
];
const NEONS = [0xff3bd4, 0x3bf0ff, 0x7bff4a, 0xffd23f];
G.save.mods ??= { owned: {}, on: {}, neon: 0 };
const fits = v => v && (v.type === 'car' || v.type === 'cop' || v.type === 'truck' || v.type === 'van');
export function applyMods(v) {
  if (!fits(v)) return;
  const S = G.save.mods, on = S.on;
  if (v.modG) { v.tilt.remove(v.modG); v.modG = null; }
  const g = new THREE.Group(); v.tilt.add(g); v.modG = g;
  const big = v.type !== 'car' && v.type !== 'cop', D = v.dims, L = D ? D.L : big ? 3.2 : 2.7, W = D ? D.W : big ? 2.7 : 2.5, roof = D ? D.roof : big ? 3.15 : 2.27;
  if (on.spoiler && !big) { mesh(rbox(W - .1, .1, .6, .04), mat(0x2b2140), 0, 1.78, -L + .25, g); for (const s of [-1, 1]) mesh(rbox(.1, .4, .2, .03), mat(0x2b2140), s * .8, 1.55, -L + .3, g); }
  if (on.stripes) for (const s of [-.28, .28]) { mesh(new THREE.BoxGeometry(.3, .02, 2.2), mat(0xffffff), s, 1.41, 1.4, g); mesh(new THREE.BoxGeometry(.3, .02, 1.5), mat(0xffffff), s, roof + .01, -.5, g); }
  if (on.rack) { for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(.08, .1, 1.6), mat(0x4a4658), s * .8, roof + .12, -.5, g); for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(1.7, .07, .07), mat(0x4a4658), 0, roof + .18, -1.1 + i * .6, g); mesh(rbox(1.2, .5, .9, .1), mat(pick([0xff8a3d, 0x3fb8ff, 0x2ed15a])), 0, roof + .48, -.5, g); }
  if (on.bull) { for (const s of [-1, 1]) mesh(cyl(.06, .06, .9, 8), mat(0xdfe3ea), s * .7, .85, L + .38, g); const t = mesh(cyl(.06, .06, 1.5, 8), mat(0xdfe3ea), 0, 1.28, L + .38, g); t.rotation.z = Math.PI / 2; const b = mesh(cyl(.06, .06, 1.5, 8), mat(0xdfe3ea), 0, .62, L + .45, g); b.rotation.z = Math.PI / 2; }
  if (on.neon) { const n = new THREE.Mesh(new THREE.PlaneGeometry(W + .6, L * 2 + .4), new THREE.MeshBasicMaterial({ color: NEONS[S.neon % NEONS.length], transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); n.rotation.x = -Math.PI / 2; n.position.y = .08; g.add(n); v.neonM = n; } else v.neonM = null;
  // rims & monster wheels change the wheels themselves
  const lift = on.monster ? .75 : 0; v.lift = lift;
  for (const w of v.wheels) {
    w.userData.y0 ??= w.position.y; w.userData.x0 ??= w.position.x;
    w.userData.s0 ??= w.scale.x; w.scale.setScalar(w.userData.s0 * (on.monster ? 1.55 : 1)); w.position.y = w.userData.y0 * (on.monster ? 1.55 : 1) - lift; w.position.x = w.userData.x0 * (on.monster ? 1.12 : 1);
    w.traverse(o => { if (o.isMesh && o.material?.vertexColors) { o.userData.mat0 ??= o.material; o.material = on.rims ? goldRim(o.userData.mat0) : o.userData.mat0; } });
  }
}
let gold = null;
function goldRim(m0) { if (!gold) { gold = m0.clone(); gold.color = new THREE.Color(0xffd84a).multiplyScalar(1.15); gold.needsUpdate = true; } return gold; }
const prevEnter = G.onEnter; G.onEnter = v => { prevEnter?.(v); applyMods(v); };
G.applyMods = applyMods;

// ======================= phone apps =======================
function renderJobsExtra(body, again) {
  const wrap = document.createElement('div'); wrap.className = 'shifts';
  wrap.innerHTML = `<h3>Work a shift</h3>` + (G.shift ? `<div class="jobc on"><i>${iconSvg(SHIFTS.find(s => s.type === G.shift.type).icon, '#7bdc5c')}</i><div><b>${esc(SHIFTS.find(s => s.type === G.shift.type).name)} shift</b><p>${G.shift.runs} runs · ${G.shift.earned} coins earned</p></div><button data-end>End</button></div>` :
    SHIFTS.map(s => `<div class="jobc"><i>${iconSvg(s.icon, '#ffb84d')}</i><div><b>${esc(s.name)}</b><p>${esc(s.desc)}</p></div><button data-sh="${s.type}">Start</button></div>`).join(''));
  body.appendChild(wrap);
  wrap.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { if (startShift(b.dataset.sh)) G.togglePhone?.(); else again(); });
  const e = wrap.querySelector('[data-end]'); if (e) e.onclick = () => { endShift(); again(); };
}
G.renderJobsExtra = renderJobsExtra;
function renderGarage(body, again) {
  const S = G.save.mods, v = G.player.vehicle;
  body.innerHTML = `<p class="hint">${fits(v) ? 'Parts go straight on the car you\'re driving.' : 'Parts are fitted to any car you drive.'}</p>` + PARTS.map(p => {
    const own = S.owned[p.id], on = S.on[p.id];
    return `<div class="jobc"><i>${iconSvg(p.icon, '#4dabf7')}</i><div><b>${esc(p.name)}</b><p>${own ? (on ? 'Fitted' : 'In the garage') : p.price + ' coins'}</p></div><button data-p="${p.id}" class="${own ? (on ? 'off' : '') : 'buy'}">${own ? (on ? 'Remove' : 'Fit') : 'Buy'}</button></div>`;
  }).join('') + (S.owned.neon ? `<div class="row"><span>Neon colour</span><span>${NEONS.map((c, i) => `<button data-n="${i}" style="width:34px;height:34px;border-radius:50%;border:3px solid ${i === S.neon ? '#2b2140' : '#fff'};background:#${c.toString(16).padStart(6, '0')}"></button>`).join(' ')}</span></div>` : '');
  body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    const p = PARTS.find(x => x.id === b.dataset.p);
    if (!S.owned[p.id]) { if (G.save.coins < p.price) { toast('🪙 ' + G.save.coins + ' / ' + p.price); SFX.bonk?.(); return; } addCoins(-p.price); S.owned[p.id] = true; S.on[p.id] = true; SFX.yay?.(); }
    else S.on[p.id] = !S.on[p.id];
    persist(); if (fits(G.player.vehicle)) applyMods(G.player.vehicle); again();
  });
  body.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { S.neon = +b.dataset.n; persist(); if (fits(G.player.vehicle)) applyMods(G.player.vehicle); again(); });
}
G.extraApps = { ...(G.extraApps || {}), garage: { title: 'Garage', render: renderGarage } };
const st = document.createElement('style'); st.textContent = `.shifts h3{margin:16px 0 8px;font:900 18px "Baloo 2",system-ui}.jobc.on{outline:3px solid #7bdc5c}.jobc button.off{background:#ff8f8f;box-shadow:0 3px 0 #cc5d5d}.jobc button.buy{background:#ffb84d;box-shadow:0 3px 0 #c98a2a}`;
document.head.appendChild(st);
