// Things you own: your own house to decorate, your outfits, and businesses that earn coins.
// • My House: the pink-roofed house near the start is yours. Walk in, tap DECORATE, buy furniture,
//   carry it around and drop it where you like. Everything is saved.
// • Wardrobe (in your house, or the phone's Outfits app): shirt, pants, hair, shoes, glasses, backpack, hats.
// • Businesses (phone app): buy a lemonade stand up to a movie theater. They earn coins every minute,
//   even while you're away (up to a few hours). Level them up to earn more. Your shops get a gold star sign.
import { G, THREE, PAL, clamp, rand, pick, mat, mesh, sph, cyl, toast, SFX, tone, addCoins, persist, heightAt } from './core.js';
import { iconSvg } from './icons.js';
import { setHat } from './actors.js';

const S = () => (G.save ||= {});
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = n => '#' + n.toString(16).padStart(6, '0');
const spend = n => { if ((S().coins || 0) < n) { toast(`You need ${n} coins (you have ${S().coins || 0})`); SFX.buzz?.(); return false; } addCoins(-n); return true; };

// ---------------- furniture ----------------
// each item: name, price, footprint (w, d) and a builder that makes it out of rounded boxes
export const FURN = {
  sofa: { n: 'Comfy sofa', p: 60, w: 3.6, d: 1.4, b: (B, c) => { B(3.6, .7, 1.4, c, 0, .35, 0); B(3.6, 1.1, .4, c, 0, .9, -.55); B(.4, .9, 1.4, c, -1.6, .55, 0); B(.4, .9, 1.4, c, 1.6, .55, 0); } },
  bed: { n: 'Big bed', p: 80, w: 2.4, d: 3.4, b: (B, c) => { B(2.4, .6, 3.4, 0xc98d5e, 0, .3, 0); B(2.2, .35, 3.2, 0xffffff, 0, .75, 0); B(2.2, .2, 2, c, 0, .95, .6); B(1.5, .3, .7, 0xfff6ea, 0, 1, -1.1); B(2.4, 1.3, .2, 0xc98d5e, 0, .9, -1.65); } },
  tv: { n: 'Giant TV', p: 120, w: 3, d: .8, b: (B) => { B(3, .8, .8, 0x5b4f7a, 0, .4, 0); const s = B(2.8, 1.6, .12, 0x2b2140, 0, 1.75, -.1); s.material = mat(0x2b2140, { emissive: 0x3a5fc4 }); } },
  plant: { n: 'Leafy plant', p: 20, w: .8, d: .8, b: (B) => { B(.7, .7, .7, 0xe07a4f, 0, .35, 0); B(1.1, 1.1, 1.1, 0x3fbf6a, 0, 1.3, 0, .5); B(.8, .8, .8, 0x58d47e, .2, 1.9, .1, .4); } },
  lamp: { n: 'Floor lamp', p: 30, w: .7, d: .7, b: (B) => { B(.6, .1, .6, 0x2b2140, 0, .05, 0); B(.1, 1.8, .1, 0x2b2140, 0, .95, 0); const l = B(.8, .6, .8, 0xfff1c4, 0, 2, 0); l.material = mat(0xfff1c4, { emissive: 0xffd27a }); } },
  rug: { n: 'Round rug', p: 25, w: 3, d: 3, flat: 1, b: (B, c) => { const m = mesh(cyl(1.5, 1.5, .04, 28), mat(c), 0, .02, 0); B.g.add(m); const m2 = mesh(cyl(1, 1, .05, 28), mat(0xfff6ea), 0, .03, 0); B.g.add(m2); } },
  table: { n: 'Table + chairs', p: 50, w: 3, d: 3, b: (B, c) => { B(1.8, .12, 1.8, 0xc98d5e, 0, .9, 0); B(.2, .9, .2, 0xc98d5e, 0, .45, 0); for (const [x, z] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) { B(.6, .1, .6, c, x, .5, z); B(.1, .5, .1, c, x, .25, z); } } },
  shelf: { n: 'Bookshelf', p: 45, w: 2, d: .6, b: (B) => { B(2, 2.4, .6, 0xa0704a, 0, 1.2, 0); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) B(.22, .5, .4, pick(PAL.shirts), -.7 + i * .28, .45 + r * .75, .05); } },
  aquarium: { n: 'Aquarium', p: 150, w: 2.2, d: .9, b: (B) => { B(2.2, .8, .9, 0x2b2140, 0, .4, 0); const gl = B(2, 1.2, .8, 0x7fd0ff, 0, 1.4, 0); gl.material = mat(0x7fd0ff, { transparent: true, opacity: .45 }); for (let i = 0; i < 4; i++) { const f = B(.3, .18, .08, pick([0xff4f8b, 0xffd23f, 0x5ff6ff]), rand(-.7, .7), rand(1, 1.8), 0); f.material = mat(f.material.color.getHex(), { emissive: f.material.color.getHex() }); } } },
  arcade: { n: 'Arcade machine', p: 200, w: 1.1, d: 1, b: (B, c) => { B(1.1, 2.2, 1, c, 0, 1.1, 0); const s = B(.8, .6, .1, 0x2b2140, 0, 1.6, .5); s.material = mat(0x2b2140, { emissive: 0x7a5cff }); B(.9, .1, .4, 0x2b2140, 0, 1.05, .55); } },
  trophy: { n: 'Gold trophy', p: 90, w: .8, d: .8, b: (B) => { B(.7, .9, .7, 0xfff6ea, 0, .45, 0); const t = B(.4, .6, .4, PAL.gold, 0, 1.25, 0, .2); t.material = mat(PAL.gold, { emissive: 0x9a6a00 }); B(.6, .15, .15, PAL.gold, 0, 1.4, 0); } },
  beanbag: { n: 'Beanbag', p: 25, w: 1.3, d: 1.3, b: (B, c) => { B(1.3, .8, 1.3, c, 0, .4, 0, .4); } },
  piano: { n: 'Piano', p: 160, w: 2.2, d: 1.1, b: (B) => { B(2.2, 1.2, 1, 0x2b2140, 0, .6, 0); B(2.1, .15, .4, 0xffffff, 0, 1.25, .5); B(2.2, 1, .2, 0x2b2140, 0, 1.7, -.4); } },
  fridge: { n: 'Snack fridge', p: 70, w: 1, d: .9, b: (B) => { B(1, 2.2, .9, 0xeaf6ff, 0, 1.1, 0); B(.08, .6, .08, 0x9aa0b4, .35, 1.4, .47); } },
  disco: { n: 'Disco ball', p: 110, w: 1, d: 1, b: (B) => { B(.06, 1.2, .06, 0x2b2140, 0, 3.4, 0); const d = mesh(sph(.5, 12, 8), mat(0xd8d8f0, { emissive: 0x8a7aff }), 0, 2.7, 0); B.g.add(d); B.g.userData.spin = d; } },
  petbed: { n: 'Pet bed', p: 35, w: 1.3, d: 1.3, b: (B, c) => { const m = mesh(cyl(.65, .6, .3, 18), mat(c), 0, .15, 0); B.g.add(m); const m2 = mesh(cyl(.5, .5, .1, 18), mat(0xfff6ea), 0, .3, 0); B.g.add(m2); } },
};
const FURN_COLS = [0xff6b5b, 0x4dabf7, 0x2ed1a8, 0xffc93c, 0xb98cff, 0xff8fb8];
function buildItem(it, parent, RX, RZ) {
  const F = FURN[it.k]; if (!F) return null;
  const g = new THREE.Group(); g.position.set(RX + it.x, 0, RZ + it.z); g.rotation.y = it.r || 0; parent.add(g);
  const B = (w, h, d, c, x, y, z, r) => { const m = mesh(new THREE.BoxGeometry(w, h, d), mat(c), x, y, z); if (r) { m.geometry = new THREE.SphereGeometry(.5, 14, 10); m.scale.set(w, h, d); } g.add(m); return m; };
  B.g = g; F.b(B, FURN_COLS[(it.c ?? 0) % FURN_COLS.length]);
  g.userData.item = it; g.userData.room = 1; return g;
}

// ---------------- my house ----------------
let ctx = null, roomRef = null, held = null, hud = null;
G.buildMyHome = (room, helpers, W, D) => {
  roomRef = room; ctx = { ...helpers, W, D, items: [] };
  const { box, spot } = helpers;
  // walls get a bit of personality: a big window strip and a welcome sign
  box(W - 2, .08, 3, 0xfff1c4, 0, .04, -D / 2 + 2, { flat: 1, r: .02 });
  const sign = box(4.5, 1, .15, 0xff8a3d, 0, 3.6, -D / 2 + .2); sign.material = mat(0xff8a3d, { emissive: 0x7a3a10 });
  spot(W / 2 - 2, D / 2 - 2.5, 'shirt', 'Wardrobe', () => openWardrobe());
  box(1.6, 2.6, .8, 0xc98d5e, W / 2 - 1.2, 1.3, D / 2 - 2.5); box(1.4, .1, .1, PAL.gold, W / 2 - 1.2, 2.2, D / 2 - 2.1);
  for (const it of (S().home ||= starterHome())) ctx.items.push(buildItem(it, room.g.parent, helpers.RX, helpers.RZ));
  for (const g of ctx.items) if (g) g.userData.room = 1;
  showHud(true);
};
function starterHome() { return [{ k: 'bed', x: 7, z: -4, r: 0, c: 0 }, { k: 'rug', x: -3, z: 0, r: 0, c: 1 }, { k: 'sofa', x: -3, z: 2.5, r: Math.PI, c: 1 }, { k: 'plant', x: -9, z: -6, r: 0 }]; }
const inMyHome = () => G.room && G.room.theme === 'myhome';
function showHud(on) {
  if (!hud) {
    const st = document.createElement('style'); st.textContent = `
#decoB{position:fixed;left:50%;transform:translateX(-50%);top:calc(max(10px,env(safe-area-inset-top)) + 64px);z-index:9;display:none;gap:8px}
#decoB button,#decoP button{font:800 15px "Baloo 2",system-ui;border:0;border-radius:16px;padding:9px 16px;color:#fff;box-shadow:0 4px 0 rgba(0,0,0,.2);pointer-events:auto}
#decoP{position:fixed;left:0;right:0;top:calc(max(10px,env(safe-area-inset-top)) + 116px);z-index:9;display:none;overflow-x:auto;padding:6px 12px;gap:8px;scrollbar-width:none}
#decoP .it{flex:none;background:#fffaf5;color:#2b2140;border-radius:16px;padding:8px 12px;text-align:center;min-width:92px}
#decoP .it small{display:block;color:#ff8a3d;font-weight:900}
body.indoor.myhome #decoB{display:flex}body.decorating #decoP{display:flex}`;
    document.head.appendChild(st);
    hud = document.createElement('div'); hud.id = 'decoB'; document.body.appendChild(hud);
    const pal = document.createElement('div'); pal.id = 'decoP'; document.body.appendChild(pal);
    pal.innerHTML = Object.entries(FURN).map(([k, f]) => `<button class="it" data-k="${k}">${esc(f.n)}<small>${f.p} coins</small></button>`).join('');
    pal.querySelectorAll('[data-k]').forEach(b => b.onclick = () => buy(b.dataset.k));
  }
  document.body.classList.toggle('myhome', !!on);
  renderHud();
}
function renderHud() {
  if (!hud) return;
  const deco = document.body.classList.contains('decorating');
  hud.innerHTML = held ? `<button style="background:#7a5cff" id="dTurn">Turn</button><button style="background:#2ec4a0" id="dPlace">Put down</button><button style="background:#ff8fb8" id="dColor">Colour</button><button style="background:#ff4f6d" id="dSell">Sell</button>`
    : `<button style="background:#ff8a3d" id="dDeco">${deco ? 'Done' : 'Decorate'}</button>${deco ? '<button style="background:#7a5cff" id="dPick">Pick up</button>' : ''}<button style="background:#ff4f8b" id="dWard">Outfits</button>`;
  const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  on('dDeco', () => { document.body.classList.toggle('decorating'); renderHud(); });
  on('dWard', openWardrobe);
  on('dTurn', () => { held.rotation.y += Math.PI / 2; tone(600, .05, 'triangle', .05); });
  on('dColor', () => { const it = held.userData.item; it.c = ((it.c || 0) + 1) % FURN_COLS.length; const p = held.parent, pos = held.position.clone(), r = held.rotation.y; p.remove(held); held = buildItem(it, p, 0, 0); held.position.copy(pos); held.rotation.y = r; ctx.items.push(held); });
  on('dPlace', place);
  on('dSell', () => { const it = held.userData.item; addCoins(Math.round(FURN[it.k].p / 2)); held.parent.remove(held); ctx.items = ctx.items.filter(g => g !== held); held = null; save(); renderHud(); });
  on('dPick', pickNear);
}
function buy(k) { if (!inMyHome() || held) return; if (!spend(FURN[k].p)) return; held = buildItem({ k, x: 0, z: 0, r: 0, c: Math.floor(Math.random() * 6) }, roomRef.g.parent, ctx.RX, ctx.RZ); ctx.items.push(held); SFX.ding?.(); renderHud(); }
function pickNear() {
  const p = G.player, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); let best = null, bd = 2.6;
  for (const g of ctx.items) { if (!g) continue; const d = Math.hypot(g.position.x - (p.x + fx * 1.6), g.position.z - (p.z + fz * 1.6)); if (d < bd) { bd = d; best = g; } }
  if (best) { held = best; tone(500, .06, 'triangle', .06); renderHud(); } else toast('Walk up to something and face it to pick it up');
}
function place() { if (!held) return; tone(380, .08, 'sine', .08); G.vfx?.impact(held.position.x, .3, held.position.z, 0xfff1c4, .5, true); held = null; save(); renderHud(); }
function save() { S().home = ctx.items.filter(Boolean).map(g => { const it = g.userData.item; it.x = +(g.position.x - ctx.RX).toFixed(2); it.z = +(g.position.z - ctx.RZ).toFixed(2); it.r = g.rotation.y; return it; }); persist(); }

// ---------------- wardrobe ----------------
const SHIRTS = [0xff4f8b, 0xff8a3d, 0xffd23f, 0x7bdc5c, 0x2ec4a0, 0x4dabf7, 0x7a5cff, 0xb98cff, 0xffffff, 0x2b2140, 0xe0453a, 0x6b4a2f];
const PANTS = [0x3a4a7a, 0x2b2140, 0x6b5a4a, 0x4a7a6a, 0x7a3a5a, 0xc9b28a, 0xff4f8b, 0x4dabf7];
const HAIRS = [0x2b1d14, 0x6b3a1e, 0xc98d5e, 0xffd27a, 0xe0453a, 0xff8fb8, 0x7a5cff, 0x2ec4a0, 0xeeeeee];
const STYLES = [['none', 0], ['short', 1], ['bun', 2], ['pigtails', 3], ['cap', 4]];
const HATS = ['none', 'party', 'crown', 'cowboy', 'propeller', 'bunny'];
function outfit() { return (S().outfit ||= {}); }
export function applyOutfit() {
  const c = G.player, o = outfit(); if (!c?.bodyMat) return;
  if (o.shirt != null) c.bodyMat.color.setHex(o.shirt);
  if (o.pants != null) c.pantsC.setHex(o.pants);
  if (o.hair != null) c.hairC.setHex(o.hair);
  if (o.style != null || o.glasses != null || o.must != null || o.pack != null) {
    let f = c.flags; const acc = Math.floor(f / 128), gp = Math.floor(f / 64) % 2;
    f = (o.style ?? (f % 8)) + 8 * (o.glasses ? 1 : 0) + 16 * (o.must ? 1 : 0) + 32 * (o.pack ? 1 : 0) + 64 * gp + 128 * acc; c.flags = f;
  }
  if (o.shoe != null) c.shoeI = o.shoe;
  if (o.hat !== undefined) { try { setHat(c, o.hat === 'none' ? null : o.hat); } catch (e) { } }
}
function openWardrobe() { G.togglePhone?.(); setTimeout(() => G.openApp?.('outfits'), 80); }
function renderOutfits(body, again) {
  const o = outfit(), sw = (k, list) => list.map(c => `<button class="sw ${o[k] === c ? 'on' : ''}" data-k="${k}" data-v="${c}" style="background:${hex(c)}"></button>`).join('');
  const tog = (k, label) => `<button class="tg ${o[k] ? 'on' : ''}" data-t="${k}">${label}</button>`;
  body.innerHTML = `<style>.wr h4{margin:10px 0 4px;font-size:15px}.wr .row{display:flex;flex-wrap:wrap;gap:8px}.wr .sw{width:34px;height:34px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 0 rgba(0,0,0,.15)}.wr .sw.on{border-color:#2b2140;transform:scale(1.15)}
  .wr .tg{border:0;border-radius:14px;padding:6px 12px;font:800 14px "Baloo 2";background:#eee;color:#2b2140}.wr .tg.on{background:#7a5cff;color:#fff}</style>
  <div class="wr"><h4>Shirt</h4><div class="row">${sw('shirt', SHIRTS)}</div><h4>Pants</h4><div class="row">${sw('pants', PANTS)}</div><h4>Hair colour</h4><div class="row">${sw('hair', HAIRS)}</div>
  <h4>Hair style</h4><div class="row">${STYLES.map(([n, v]) => `<button class="tg ${o.style === v ? 'on' : ''}" data-s="${v}">${n}</button>`).join('')}</div>
  <h4>Shoes</h4><div class="row">${[0, 1, 2, 3].map(v => `<button class="tg ${o.shoe === v ? 'on' : ''}" data-sh="${v}">Style ${v + 1}</button>`).join('')}</div>
  <h4>Extras</h4><div class="row">${tog('glasses', 'Glasses')}${tog('must', 'Moustache')}${tog('pack', 'Backpack')}</div>
  <h4>Hat</h4><div class="row">${HATS.filter(h => h === 'none' || (S().hats || []).includes(h) || h === 'party').map(h => `<button class="tg ${(o.hat ?? 'none') === h ? 'on' : ''}" data-h="${h}">${h}</button>`).join('')}</div>
  <p style="font-size:13px;color:#8a7fb0">More hats in the Toy shop.</p></div>`;
  const set = (k, v) => { o[k] = v; applyOutfit(); persist(); tone(700, .05, 'triangle', .05); again(); };
  body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => set(b.dataset.k, +b.dataset.v));
  body.querySelectorAll('[data-s]').forEach(b => b.onclick = () => set('style', +b.dataset.s));
  body.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => set('shoe', +b.dataset.sh));
  body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => set(b.dataset.t, !o[b.dataset.t]));
  body.querySelectorAll('[data-h]').forEach(b => b.onclick = () => set('hat', b.dataset.h));
}

// ---------------- businesses ----------------
export const BIZ = [
  { id: 'lemon', n: 'Lemonade stand', p: 100, rate: 3 }, { id: 'ice', n: 'Ice cream truck', p: 350, rate: 9, spot: 'beach' },
  { id: 'pizza', n: 'Pizza shop', p: 900, rate: 22, spot: 'pizza' }, { id: 'wash', n: 'Car wash', p: 1800, rate: 40, spot: 'wash' },
  { id: 'garage', n: 'Garage', p: 3500, rate: 75, spot: 'garage' }, { id: 'arcade', n: 'Arcade', p: 7000, rate: 140 }, { id: 'cinema', n: 'Movie theater', p: 14000, rate: 260 },
];
const biz = () => (S().biz ||= {});
const lvlRate = (b, l) => b.rate * Math.pow(1.8, l - 1);
const upCost = (b, l) => Math.round(b.p * .6 * Math.pow(1.9, l));
function pending() { const now = Date.now(); let t = 0; for (const b of BIZ) { const o = biz()[b.id]; if (!o) continue; const mins = Math.min(240, (now - o.t) / 60000); t += lvlRate(b, o.l) * mins; } return Math.floor(t); }
function collect() { const n = pending(); if (n < 1) { toast('Nothing to collect yet'); return; } const now = Date.now(); for (const b of BIZ) if (biz()[b.id]) biz()[b.id].t = now; addCoins(n); persist(); SFX.yay?.(); toast(`Collected ${n} coins from your businesses!`, 2.4); const p = G.player; G.vfx?.impact(p.x, p.y + 2, p.z, PAL.gold, 2, false); }
function renderBiz(body, again) {
  const owned = biz(), cash = pending();
  body.innerHTML = `<style>.bz{display:grid;grid-template-columns:1fr auto;gap:6px;align-items:center;background:#fff;border-radius:18px;padding:10px 12px;margin-bottom:10px;box-shadow:0 3px 0 rgba(90,70,120,.1)}.bz b{font-size:16px}.bz p{margin:0;font-size:13px;color:#8a7fb0}
  .bz button,.cl{border:0;border-radius:14px;padding:8px 12px;font:800 14px "Baloo 2";color:#fff;background:#2ec4a0}.bz button.up{background:#7a5cff}.cl{width:100%;font-size:18px;padding:12px;margin-bottom:12px;background:#ffb020}</style>
  <button class="cl" id="bzC">Collect ${cash.toLocaleString()} coins</button>` +
    BIZ.map(b => { const o = owned[b.id]; return `<div class="bz"><div><b>${esc(b.n)}${o ? ' · level ' + o.l : ''}</b><p>${o ? `Earns ${Math.round(lvlRate(b, o.l))} coins a minute` : `Earns ${b.rate} coins a minute`}</p></div>` +
      (o ? (o.l < 5 ? `<button class="up" data-u="${b.id}">Level up ${upCost(b, o.l).toLocaleString()}</button>` : '<p>Max level</p>') : `<button data-b="${b.id}">Buy ${b.p.toLocaleString()}</button>`) + '</div>'; }).join('') +
    '<p style="font-size:13px;color:#8a7fb0">Businesses keep earning while you play or are away (up to 4 hours). Walk past one of your shops to collect too.</p>';
  body.querySelector('#bzC').onclick = () => { collect(); again(); };
  body.querySelectorAll('[data-b]').forEach(x => x.onclick = () => { const b = BIZ.find(b => b.id === x.dataset.b); if (!spend(b.p)) return; owned[b.id] = { l: 1, t: Date.now() }; persist(); SFX.yay?.(); toast(`You own the ${b.n}!`, 2.4); signs(); again(); });
  body.querySelectorAll('[data-u]').forEach(x => x.onclick = () => { const b = BIZ.find(b => b.id === x.dataset.u), o = owned[b.id]; if (!spend(upCost(b, o.l))) return; const add = pending(); o.l++; persist(); SFX.yay?.(); again(); });
}
// gold star signs over the shops you own, and walk-past collecting
let signG = [];
function signs() {
  for (const s of signG) G.scene.remove(s); signG = [];
  for (const b of BIZ) { if (!biz()[b.id] || !b.spot || !G.spots?.[b.spot]) continue; const sp = G.spots[b.spot], g = new THREE.Group(); g.position.set(sp.x, heightAt(sp.x, sp.z) + 7, sp.z);
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + Math.PI / 2, r = i % 2 ? .5 : 1.2; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: .25, bevelEnabled: false }), mat(PAL.gold, { emissive: 0x9a6a00 })); g.add(m); g.userData.spot = b; G.scene.add(g); signG.push(g); }
}

// ---------------- the house marker in town ----------------
let homeDoor = null, marker = null;
function pickHome() {
  const doors = (G.doors || []).filter(d => d.theme === 'home'); if (!doors.length) return;
  homeDoor = doors.sort((a, b) => Math.hypot(a.x, a.z - 30) - Math.hypot(b.x, b.z - 30))[0];
  homeDoor.theme = 'myhome'; homeDoor.mine = true; homeDoor.c = 0xff8fb8;
  marker = new THREE.Group(); const h = mesh(new THREE.ConeGeometry(1.1, .9, 4), mat(0xff4f8b, { emissive: 0x7a1d42 }), 0, .9, 0); h.rotation.y = Math.PI / 4; marker.add(h); marker.add(mesh(new THREE.BoxGeometry(1.3, .9, 1.3), mat(0xfff6ea, { emissive: 0x666666 }), 0, 0, 0));
  marker.position.set(homeDoor.x, 6, homeDoor.z); G.scene.add(marker);
}
export function ownerTick(dt) {
  if (!homeDoor && G.doors?.length) pickHome();
  if (marker) { marker.rotation.y += dt; marker.position.y = 6 + Math.sin(G.t * 2) * .3; marker.visible = !G.room; }
  for (const s of signG) { s.rotation.y += dt * 1.2; const b = s.userData.spot, p = G.player; if (Math.hypot(p.x - s.position.x, p.z - s.position.z) < 9 && pending() >= 5 && !G.room) { const o = biz()[b.id]; if (o && (Date.now() - o.t) > 20000) collect(); } }
  if (held && inMyHome()) { const p = G.player, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), F = FURN[held.userData.item.k];
    let x = p.x + fx * (1.6 + Math.max(F.w, F.d) / 2), z = p.z + fz * (1.6 + Math.max(F.w, F.d) / 2); x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2;
    x = clamp(x, ctx.RX - ctx.W / 2 + 1, ctx.RX + ctx.W / 2 - 1); z = clamp(z, ctx.RZ - ctx.D / 2 + 1, ctx.RZ + ctx.D / 2 - 1);
    held.position.x += (x - held.position.x) * Math.min(1, dt * 14); held.position.z += (z - held.position.z) * Math.min(1, dt * 14); held.position.y = .15 + Math.sin(G.t * 6) * .05; }
  for (const g of ctx?.items || []) if (g?.userData.spin) g.userData.spin.rotation.y += dt * 1.5;
  if (!inMyHome() && document.body.classList.contains('myhome')) { document.body.classList.remove('myhome', 'decorating'); held = null; }
}
export function initOwner() {
  G.addApp?.('outfits', 'Outfits', '#ff8fb8', '<path d="M10 5l-6 5 4 4 2-2v15h12V12l2 2 4-4-6-5c-1 3-3 4-6 4s-5-1-6-4z" fill="#fff"/>', renderOutfits);
  G.addApp?.('biz', 'Business', '#2ec4a0', '<rect x="5" y="12" width="22" height="15" rx="2" fill="#fff"/><path d="M3 12l4-7h18l4 7z" fill="#fff"/><rect x="13" y="18" width="6" height="9" fill="#2ec4a0"/>', renderBiz);
  G.addApp?.('home2', 'My house', '#ff8a3d', '<path d="M4 16L16 5l12 11h-4v11H8V16z" fill="#fff"/><rect x="13" y="19" width="6" height="8" fill="#ff8a3d"/>', (body) => {
    body.innerHTML = `<p style="font-weight:700">Your house has the spinning pink roof above it. Walk in, tap <b>Decorate</b>, buy furniture, carry it and put it down where you like.</p><button id="goHome" style="border:0;border-radius:16px;padding:12px;width:100%;font:900 18px 'Baloo 2';color:#fff;background:#ff8a3d">Go home now</button>`;
    body.querySelector('#goHome').onclick = () => { G.togglePhone?.(); if (homeDoor) setTimeout(() => G.fastTravel?.(homeDoor.x + (homeDoor.fx || 0) * 3, homeDoor.z + (homeDoor.fz || 0) * 3, 'Home'), 120); };
  });
  setTimeout(() => { applyOutfit(); signs(); }, 500);
}
