// Playing together. One phone is the HOST: it runs the town (people, animals, traffic, parked cars) and
// sends a compact snapshot of it ~8 times a second. Every other phone is a GUEST: its copies of the same
// people and cars (both phones build an identical town from the same random seed) follow the snapshot.
// Players send their own position, outfit, waves, hits, coins they grab and anything they knock over.
// The host also keeps the high-score board and shares it.
// The messages travel either through the claude.ai room (when the game runs on claude.ai) or directly
// phone-to-phone (p2p.js) when it runs on its own website. Both feed the same functions below.
import { G, THREE, CFG, lerp, clamp, say, toast, SFX, burst, canvasTex, persist } from './core.js';
import { makeCharacter, setHat, makeVehicle, animChar, setFace, knock, resumeCritter } from './actors.js';
import { node } from './systems.js';

const remotes = new Map(); G.remotes = []; G.netRole = 'solo';
let T = null, me = 'me', hostPeer = null, room = null, user = null;
let sendT = 0, hitN = 0, emN = 0, myHit = null, myEm = null, ccN = 0, knN = 0, snapN = 0, snapT = 0, lastSnapAt = 0;
const ccLog = [], knLog = [], seen = new Map();
const COLS = ['#ff7a00', '#00b4ff', '#ff3b8b', '#2ec46a', '#9b6bff', '#ffc400'];
const EXPR = ['happy', 'blink', 'oh', 'angry', 'dizzy'];
export function myName() { try { return (localStorage.getItem('samville_name') || CFG.kid || 'Player').slice(0, 12); } catch (e) { return CFG.kid || 'Player'; } }
export function setMyName(n) { try { localStorage.setItem('samville_name', n.slice(0, 12)); } catch (e) { } }

// ---------- name tags ----------
function tagSprite(name, col) {
  const tex = canvasTex(256, 80, x => {
    x.font = '800 40px "Baloo 2",system-ui,sans-serif'; const w = Math.min(240, x.measureText(name).width + 40);
    x.fillStyle = col; x.beginPath(); x.roundRect(128 - w / 2, 8, w, 60, 30); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 128, 40);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false, transparent: true })); s.renderOrder = 8; G.scene.add(s); return s;
}
function setTag(r, name) { if (!name || name === r.name) return; r.name = name; G.scene.remove(r.tag); r.tag = tagSprite(name, r.col); }

// ======================= world snapshot (host → guests) =======================
const C_B = 10, V_B = 17;
function encodeWorld() {
  const C = G.baseCritters, V = G.baseVehicles, now = performance.now(), dts = Math.max(.05, (now - lastSnapAt) / 1000); lastSnapAt = now;
  const buf = new ArrayBuffer(6 + C.length * C_B + V.length * V_B), d = new DataView(buf); let o = 0;
  d.setUint16(o, ++snapN & 65535); d.setUint16(o + 2, C.length); d.setUint16(o + 4, V.length); o = 6;
  const i16 = v => clamp(Math.round(v), -32767, 32767), a8 = y => Math.round(((y % 6.2832) + 6.2832) % 6.2832 / 6.2832 * 256) & 255;
  for (const c of C) {
    const spd = c._lx == null ? 0 : Math.hypot(c.x - c._lx, c.z - c._lz) / dts; c._lx = c.x; c._lz = c.z;
    d.setInt16(o, i16(c.x * 10)); d.setInt16(o + 2, i16(c.z * 10)); d.setUint8(o + 4, clamp(Math.round(c.y * 10), 0, 255)); d.setUint8(o + 5, a8(c.yaw));
    d.setUint8(o + 6, clamp(Math.round(spd * 20), 0, 255)); d.setInt8(o + 7, clamp(Math.round((c.pivot?.rotation.x || 0) * 20), -127, 127)); d.setInt8(o + 8, clamp(Math.round((c.pivot?.rotation.z || 0) * 20), -127, 127));
    const ex = Math.max(0, EXPR.indexOf(c.expr === 'blink' ? 'happy' : c.expr)); d.setUint8(o + 9, (c.g.visible && !c.dead ? 1 : 0) | (c.waving ? 2 : 0) | (ex << 4)); o += C_B;
  }
  for (const v of V) {
    d.setInt16(o, i16(v.x * 10)); d.setInt16(o + 2, i16(v.z * 10)); d.setInt16(o + 4, i16(v.y * 100)); d.setUint16(o + 6, Math.round(((v.yaw % 6.2832) + 6.2832) % 6.2832 / 6.2832 * 65535));
    d.setUint8(o + 8, (v.g.visible ? 1 : 0) | (v.mode === 'traffic' ? 2 : 0) | (v.bubble ? 4 : 0));
    const a = v.ai || {}; d.setUint8(o + 9, a.a?.i ?? 0); d.setUint8(o + 10, a.a?.j ?? 0); d.setUint8(o + 11, a.b?.i ?? 0); d.setUint8(o + 12, a.b?.j ?? 0); d.setUint8(o + 13, clamp(Math.round((a.s || 0) * 255), 0, 255));
    const col = v.bodyMat.color.getHex(); d.setUint8(o + 14, col >> 16); d.setUint8(o + 15, (col >> 8) & 255); d.setUint8(o + 16, col & 255); o += V_B;
  }
  // presence strings are at most 1 KiB each, so the snapshot travels in pieces
  const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  const b = btoa(s), out = []; for (let i = 0; i < b.length; i += 1000) out.push(b.slice(i, i + 1000)); return out;
}
let lastApplied = -1, lastApplyAt = 0;
function applyWorld(parts) {
  if (!Array.isArray(parts) || !parts.length) return;
  let bin; try { bin = atob(parts.join('')); } catch (e) { return; }
  const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const d = new DataView(u.buffer); if (u.length < 6) return;
  const seq = d.getUint16(0); if (seq === lastApplied) return; lastApplied = seq;
  const now = performance.now(), dts = clamp((now - (lastApplyAt || now - 120)) / 1000, .05, .5); lastApplyAt = now;
  const nc = Math.min(d.getUint16(2), G.baseCritters.length), nv = Math.min(d.getUint16(4), G.baseVehicles.length), NC = d.getUint16(2); let o = 6;
  if (u.length < 6 + NC * C_B + d.getUint16(4) * V_B) return;
  for (let i = 0; i < nc; i++, o += C_B) {
    const c = G.baseCritters[i]; if (!c || c.state !== 'net') continue;
    const x = d.getInt16(o) / 10, z = d.getInt16(o + 2) / 10, f = d.getUint8(o + 9);
    if (c.ntx == null || Math.hypot(x - c.x, z - c.z) > 15) { c.x = x; c.z = z; c.nvx = c.nvz = 0; }
    else { c.nvx = (x - c.ntx) / dts; c.nvz = (z - c.ntz) / dts; }
    c.ntx = x; c.ntz = z; c.nty = d.getUint8(o + 4) / 10; c.nyaw = d.getUint8(o + 5) / 256 * 6.2832; c.nspd = d.getUint8(o + 6) / 20;
    c.nrx = d.getInt8(o + 7) / 20; c.nrz = d.getInt8(o + 8) / 20; c.nvis = !!(f & 1); c.nwave = !!(f & 2); c.nexpr = EXPR[f >> 4] || 'happy';
  }
  o = 6 + NC * C_B;
  const p = G.player;
  for (let i = 0; i < nv; i++, o += V_B) {
    const v = G.baseVehicles[i]; if (!v || v.remoteBy || (p.mode === 'drive' && p.vehicle === v)) continue;
    const x = d.getInt16(o) / 10, z = d.getInt16(o + 2) / 10, f = d.getUint8(o + 8);
    if (v.ntx == null || Math.hypot(x - v.x, z - v.z) > 25) { v.x = x; v.z = z; v.nvx = v.nvz = 0; } else { v.nvx = (x - v.ntx) / dts; v.nvz = (z - v.ntz) / dts; }
    v.ntx = x; v.ntz = z; v.nty = d.getInt16(o + 4) / 100; v.nyaw = d.getUint16(o + 6) / 65535 * 6.2832; v.nvis = !!(f & 1);
    const col = (d.getUint8(o + 14) << 16) | (d.getUint8(o + 15) << 8) | d.getUint8(o + 16); if (v.bodyMat.color.getHex() !== col) { v.bodyMat.color.setHex(col); v.baseColor = col; }
    const traffic = !!(f & 2);
    if (traffic) {
      v.ai ??= { spd: 8, block: 0 }; v.ai.a = node(d.getUint8(o + 9), d.getUint8(o + 10)); v.ai.b = node(d.getUint8(o + 11), d.getUint8(o + 12)); v.ai.s = d.getUint8(o + 13) / 255;
      if (v.mode !== 'traffic') { v.mode = 'traffic'; if (!G.traffic.includes(v)) G.traffic.push(v); }
    } else if (v.mode === 'traffic') { v.mode = 'parked'; G.traffic = G.traffic.filter(t => t !== v); }
  }
}
// a person or animal following the host (runs inside updateCritters, state 'net')
G.netStep = (c, dt) => {
  if (c.ntx == null) return 0;
  const k = 1 - Math.exp(-dt * 9), lead = .08;
  c.x = lerp(c.x, c.ntx + c.nvx * lead, k); c.z = lerp(c.z, c.ntz + c.nvz * lead, k); c.y = lerp(c.y, c.nty, k);
  c.yaw += Math.atan2(Math.sin(c.nyaw - c.yaw), Math.cos(c.nyaw - c.yaw)) * k;
  if (c.pivot) { c.pivot.rotation.x = lerp(c.pivot.rotation.x, c.nrx, k); c.pivot.rotation.z = lerp(c.pivot.rotation.z, c.nrz, k); }
  c.g.visible = c.nvis; c.waving = c.nwave;
  if (c.kind === 'ped' && (c.nexpr !== 'happy' || c.expr !== 'blink')) setFace(c, c.nexpr);
  return c.nspd;
};
function glideVehicles(dt) {
  const k = 1 - Math.exp(-dt * 9), p = G.player;
  for (const v of G.baseVehicles) {
    if (!v.puppet || v.ntx == null || v.remoteBy || (p.mode === 'drive' && p.vehicle === v)) continue;
    const nx = lerp(v.x, v.ntx + v.nvx * .08, k), nz = lerp(v.z, v.ntz + v.nvz * .08, k);
    v.vx = (nx - v.x) / Math.max(dt, 1e-3); v.vz = (nz - v.z) / Math.max(dt, 1e-3); v.x = nx; v.z = nz; v.y = lerp(v.y, v.nty, k); v.vy = 0;
    v.yaw += Math.atan2(Math.sin(v.nyaw - v.yaw), Math.cos(v.nyaw - v.yaw)) * k; v.fwd = Math.hypot(v.nvx, v.nvz); v.onGround = true; v.g.visible = v.nvis;
  }
}
const BUSY = new Set(['tumble', 'getup', 'dizzy', 'grump', 'held', 'stuck', 'frozen', 'float', 'twister', 'bubble', 'fly']);
function puppetAll(on) {
  for (const c of G.baseCritters) {
    c.puppet = on; c.ntx = null;
    if (on) { if (!BUSY.has(c.state) && c.state !== 'ride') c.state = 'net'; }
    else if (c.state === 'net') resumeCritter(c);
  }
  for (const v of G.baseVehicles) { v.puppet = on; v.ntx = null; if (on) v.phys = false; }
  if (!on) lastApplied = -1;
}
function setRole(r) {
  const was = G.netRole; if (r === was) return; G.netRole = r;
  if (r === 'guest') puppetAll(true); else if (was === 'guest') puppetAll(false);
  if (r === 'host' && G.remotes.length) toast('You are the host');
}
function recomputeRole() {
  if (!T) return setRole('solo');
  if (T.kind === 'room') {
    if (!remotes.size) { hostPeer = null; return setRole('solo'); }
    hostPeer = [me, ...remotes.keys()].sort()[0]; return setRole(hostPeer === me ? 'host' : 'guest');
  }
  if (T.kind === 'host') { hostPeer = me; return setRole('host'); }
  if (T.kind === 'guest') { hostPeer = remotes.has('host') ? 'host' : null; return setRole(hostPeer ? 'guest' : 'solo'); }
}

// ======================= high scores (kept by the host) =======================
function myScores() {
  const s = G.save; return { t: s.tennisWins || 0, j: s.bestJump || 0, m: s.missions || 0, c: Object.entries(s.best || {}).map(([n, t]) => [n, Math.round(t * 10) / 10]) };
}
function loadBoard() { try { return JSON.parse(localStorage.getItem('samville_board_v1') || '{}') || {}; } catch (e) { return {}; } }
G.board = loadBoard(); G.boardIn = null;
function mergeScore(name, sc) {
  if (!name || !sc) return; const b = G.board[name] ??= { t: 0, j: 0, m: 0, c: {} }; let ch = false;
  for (const k of ['t', 'j', 'm']) { const v = +sc[k] || 0; if (v > b[k]) { b[k] = v; ch = true; } }
  for (const [n, t] of sc.c || []) { if (typeof n !== 'string' || !(t > 0)) continue; if (!b.c[n] || t < b.c[n]) { b.c[n] = t; ch = true; } }
  if (ch) { try { localStorage.setItem('samville_board_v1', JSON.stringify(G.board)); } catch (e) { } }
}
function boardOut() { return Object.entries(G.board).slice(0, 16).map(([n, b]) => [n, b.t, b.j, b.m, Object.entries(b.c)]); }
G.onScore = () => { mergeScore(myName(), myScores()); toast('Score saved!'); };
export function boardRows() {
  // the host's board when you're a guest, your own phone's board otherwise
  mergeScore(myName(), myScores());
  const src = G.netRole === 'guest' && G.boardIn ? G.boardIn : boardOut();
  return src.map(([n, t, j, m, c]) => ({ name: n, t, j, m, c: Object.fromEntries(c || []) }));
}

// ======================= remote players =======================
function upsert(peerId, pr) {
  if (!pr || pr.v !== 2 || typeof pr.x !== 'number') return;
  let r = remotes.get(peerId);
  if (!r) {
    const col = COLS[remotes.size % COLS.length];
    const ch = makeCharacter({ shirt: pr.sh ?? 0xff7a00, hairStyle: 'short', acc: false, shoe: 0xffffff });
    r = { kind: 'remote', ...ch, peer: peerId, col, name: '', x: pr.x, y: pr.y, z: pr.z, yaw: pr.yw || 0, vx: 0, vz: 0, tx: pr.x, ty: pr.y, tz: pr.z, tyaw: pr.yw || 0, r: .45, top: 2.6, spd: 0, hat: null, veh: null };
    G.scene.add(r.g); r.tag = tagSprite('Friend', col); r.name = 'Friend'; remotes.set(peerId, r); G.remotes.push(r);
    SFX.yay(); toast('A friend joined!'); G.speak?.('narrator', 'Your friend is here! Tap the friends button to find them.', 2);
  }
  r.lastPr = pr;
  setTag(r, typeof pr.nm === 'string' ? pr.nm.slice(0, 12) : '');
  const now = performance.now(), dtp = Math.max(.03, (now - (r.lastT || now - 66)) / 1000);
  r.vx = lerp(r.vx, (pr.x - r.tx) / dtp, .5); r.vz = lerp(r.vz, (pr.z - r.tz) / dtp, .5); r.lastT = now;
  r.tx = pr.x; r.ty = pr.y; r.tz = pr.z; r.tyaw = pr.yw || 0; r.spd = pr.sp || 0; r.air = !!pr.air; r.ex = pr.ex || 'happy';
  r.drive = pr.m === 'd' ? { t: pr.vt, c: pr.vc, yaw: pr.vy || 0, vi: Number.isInteger(pr.vi) ? pr.vi : null } : null; r.inside = !!pr.in;
  if (pr.sh != null && r.bodyMat.color.getHex() !== pr.sh) r.bodyMat.color.setHex(pr.sh);
  if ((pr.hat || null) !== r.hat) { r.hat = pr.hat || null; setHat(r, r.hat); }
  // things that happen once: waves, hits on us, coins, knocks for the host. The first time we see a
  // player, whatever is already in their state is old news.
  let s = seen.get(peerId); if (!s) { s = { hit: pr.hit?.n ?? 0, em: pr.em?.[1] ?? 0, cc: Math.max(0, ...(pr.cc || []).map(e => e[0])), kn: Math.max(0, ...(pr.kn || []).map(e => e[0])) }; seen.set(peerId, s); }
  if (pr.em && pr.em[1] !== s.em) { G.emote?.(r, pr.em[0], 2); SFX.pop(); s.em = pr.em[1]; }
  if (pr.hit && pr.hit.n !== s.hit) { if (pr.hit.to === me) gotHit(pr.hit); s.hit = pr.hit.n; }
  for (const [n, i] of pr.cc || []) if (n > s.cc) { s.cc = n; const c = G.coins[i]; if (c && c.alive) { c.alive = false; c.t = 45; } }
  for (const e of pr.kn || []) if (e[0] > s.kn) { s.kn = e[0]; if (G.netRole === 'host') applyKnock(e); }
  if (G.netRole === 'host' && pr.sc) mergeScore(r.name, pr.sc);
  G.tennisNet?.inp(peerId, pr, r);
  if (peerId === hostPeer && G.netRole === 'guest') { if (pr.w) applyWorld(pr.w); if (Array.isArray(pr.bd)) G.boardIn = pr.bd; }
}
function applyKnock([, type, i, vx, vy, vz, spin]) {
  if (type === 0) { const c = G.baseCritters[i]; if (c) { G.netApplying = true; try { knock(c, vx, vy, vz, spin || 1); } finally { G.netApplying = false; } } }
  else if (type === 1) { const v = G.baseVehicles[i]; if (v && v.mode === 'traffic') { G.crashTraffic?.(v); v.vx = vx; v.vz = vz; } }
  else if (type === 2) { const v = G.baseVehicles[i]; if (v && !v.remoteBy) G.launch?.(v, vx, vy, vz); }
}
function releaseVeh(r) {
  const v = r.veh; if (!v) return;
  if (r.vehOwn) G.scene.remove(v.g); else { v.remoteBy = null; if (v.mode === 'remote') { v.mode = 'parked'; v.vx = v.vz = 0; } }
  r.veh = null; r.vehOwn = false;
}
function drop(peerId) {
  const r = remotes.get(peerId); if (!r) return;
  releaseVeh(r); G.scene.remove(r.g); G.scene.remove(r.tag); remotes.delete(peerId); seen.delete(peerId); G.remotes = G.remotes.filter(q => q !== r); toast('👋');
}
// room transport hands us its whole peer list; the p2p transport calls peerUpdate/peerLeft directly
function handleRoomPeers(change) {
  for (const p of change.peers) { if (p.isMe) { if (p.sameTab) me = p.peer; continue; } if (p.kind !== 'viewer') continue; if (remotes.get(p.peer)?.lastPr === p.presence) continue; upsert(p.peer, p.presence); }
  for (const p of change.left) drop(p.peer);
  recomputeRole();
}
G.netHandle = handleRoomPeers;
export function peerUpdate(id, pr) { upsert(id, pr); recomputeRole(); }
export function peerLeft(id) { drop(id); recomputeRole(); }
export function setTransport(t, myId) { T = t; if (myId) me = myId; if (!t) { for (const id of [...remotes.keys()]) drop(id); } recomputeRole(); sendNow(); }
export function transportKind() { return T?.kind || null; }

// ---------- hits, waves, coins, knocks ----------
G.netHit = (r, vx, vy, vz) => {
  if (!r || r.kind !== 'remote' || (r.hitCd || 0) > G.t) return; r.hitCd = G.t + .6;
  myHit = { to: r.peer, n: ++hitN, vx: Math.round(vx * 10) / 10, vy: Math.round(vy * 10) / 10, vz: Math.round(vz * 10) / 10 };
  burst(r.x, r.y + 1.2, r.z, 14, [0xffffff, 0xffd23f], 5, .22, .5); SFX.bonk(); G.hitMarker?.(); sendNow();
};
function gotHit(h) {
  const p = G.player; if (p.mode === 'drive' || G.room) return;
  p.vx = clamp(h.vx, -40, 40); p.vz = clamp(h.vz, -40, 40); p.vy = Math.max(p.vy, clamp(h.vy, 4, 30)); p.onGround = false; G.flingT = 1.6; p.flipT = .6;
  setFace(p, 'oh'); setTimeout(() => setFace(p, 'happy'), 1500); SFX.bonk(); G.shake = Math.max(G.shake || 0, .3);
  say(p, ['Hey!', 'Whoaaa!', 'No fair!', 'Got me!'][Math.floor(Math.random() * 4)], 1.2);
}
G.netWave = () => { myEm = ['👋', ++emN]; G.emote?.(G.player, '👋', 1.6); SFX.pop(); sendNow(); };
const r1 = v => Math.round(v * 10) / 10;
const pushLog = (log, e, n) => { log.push(e); if (log.length > n) log.shift(); };
G.netCoin = i => { if (G.netRole !== 'solo') pushLog(ccLog, [++ccN, i], 12); };
G.netKnock = (c, vx, vy, vz, spin) => { if (G.netRole === 'guest' && c.netI != null) { pushLog(knLog, [++knN, 0, c.netI, r1(vx), r1(vy), r1(vz), r1(spin)], 8); sendNow(); } };
G.netCrash = v => { if (G.netRole === 'guest' && v.netI != null) { pushLog(knLog, [++knN, 1, v.netI, r1(v.vx || 0), 0, r1(v.vz || 0), 1], 8); sendNow(); } };
G.netLaunchV = (v, vx, vy, vz) => { if (G.netRole === 'guest' && v.netI != null) { pushLog(knLog, [++knN, 2, v.netI, r1(vx), r1(vy), r1(vz), 1], 8); sendNow(); } };

// ---------- our own state ----------
function state(withWorld) {
  const p = G.player, v = p.vehicle, drive = p.mode === 'drive' && v;
  const o = { v: 2, nm: myName(), x: +(drive ? v.x : p.x).toFixed(2), y: +(drive ? v.y : p.y).toFixed(2), z: +(drive ? v.z : p.z).toFixed(2), yw: +p.yaw.toFixed(2),
    sp: +Math.hypot(p.vx || 0, p.vz || 0).toFixed(1), air: p.onGround ? 0 : 1, m: drive ? 'd' : 'f', sh: p.bodyMat.color.getHex(), hat: G.save.hat || null, ex: p.expr || 'happy', in: G.room ? 1 : 0,
    sc: myScores(), cc: ccLog, kn: knLog };
  if (drive) { o.vt = v.type; o.vc = v.bodyMat.color.getHex(); o.vy = +v.yaw.toFixed(2); if (v.netI != null) o.vi = v.netI; }
  if (myHit) o.hit = myHit; if (myEm) o.em = myEm;
  if (withWorld && G.netRole === 'host') { o.w = encodeWorld(); o.bd = boardOut(); }
  if (G.tennisNet) Object.assign(o, G.tennisNet.out());
  return o;
}
let sendBusy = false;
function sendNow() {
  sendT = G.tennisOn ? 1 / 30 : 1 / 15; if (!T || !G.player) return;
  snapT--; const withWorld = G.netRole === 'host' && snapT <= 0; if (withWorld) snapT = 2;
  try { T.send(state(withWorld)); } catch (e) { }
}

// ======================= per frame =======================
const _v = new THREE.Vector3();
export function updateNet(dt) {
  if (!T || !G.player) return;
  sendT -= dt; if (sendT <= 0) sendNow();
  if (G.netRole === 'guest') glideVehicles(dt);
  const k = 1 - Math.exp(-dt * 10), cam = G.camera, p = G.player;
  for (const r of G.remotes) {
    const lead = .07;
    r.x = lerp(r.x, r.tx + r.vx * lead, k); r.z = lerp(r.z, r.tz + r.vz * lead, k); r.y = lerp(r.y, r.ty, k);
    r.yaw += Math.atan2(Math.sin(r.tyaw - r.yaw), Math.cos(r.tyaw - r.yaw)) * k;
    const hidden = r.inside !== !!G.room;
    if (r.drive) {
      // the very same car from our town when we have it, otherwise a look-alike
      const base = r.drive.vi != null ? G.baseVehicles[r.drive.vi] : null;
      if (base) {
        if (r.veh !== base) { releaseVeh(r); r.veh = base; base.remoteBy = r; if (base.mode !== 'player') { if (base.mode === 'traffic') G.traffic = G.traffic.filter(t => t !== base); base.mode = 'remote'; } }
      } else if (!r.veh || !r.vehOwn || r.veh.type !== r.drive.t) {
        releaseVeh(r); r.veh = makeVehicle(r.drive.t || 'car', r.drive.c ?? 0xff4f8b, 'remote'); r.vehOwn = true; G.vehicles = G.vehicles.filter(v => v !== r.veh);
      }
      const v = r.veh; if (r.vehOwn && v.bodyMat.color.getHex() !== r.drive.c) v.bodyMat.color.setHex(r.drive.c);
      v.vx = (r.x - v.x) / Math.max(dt, 1e-3); v.vz = (r.z - v.z) / Math.max(dt, 1e-3); v.x = r.x; v.y = r.y; v.z = r.z; v.yaw = r.drive.yaw; v.fwd = Math.hypot(r.vx, r.vz); v.onGround = true; v.phys = false;
      v.g.visible = !hidden; if (r.vehOwn) { v.g.position.set(v.x, v.y, v.z); v.g.rotation.y = v.yaw; for (const w of v.wheels) w.rotation.x += dt * v.fwd * 2; }
      r.g.visible = false;
    } else {
      if (r.veh) releaseVeh(r);
      r.g.visible = !hidden; r.g.position.set(r.x, r.y, r.z); r.g.rotation.y = r.yaw;
      animChar(r, r.air ? 0 : r.spd, G.t, dt); r.expr = r.ex;
    }
    const d = cam.position.distanceTo(_v.set(r.x, r.y, r.z)), s = Math.max(1, d * .05);
    r.tag.visible = !hidden; r.tag.scale.set(3.2 * s * .55, s * .55, 1); r.tag.position.set(r.x, r.y + (r.drive ? 3.4 : 2.9) + .4 * s, r.z);
    if (!hidden && p.mode === 'drive' && !r.drive) { const v = p.vehicle, sp = Math.hypot(v.vx, v.vz); if (sp > 7 && Math.hypot(v.x - r.x, v.z - r.z) < v.r + .7) G.netHit(r, v.vx * .9, 8 + sp * .25, v.vz * .9); }
  }
  chip.style.display = G.remotes.length ? '' : 'none'; chipN.textContent = G.remotes.length;
}

// ---------- HUD: 👫 chip, tap for GPS to your friend ----------
const chip = document.createElement('button'); chip.id = 'friends'; chip.style.cssText = 'position:fixed;left:max(10px,env(safe-area-inset-left));top:calc(max(10px,env(safe-area-inset-top)) + 124px);z-index:6;display:none;border:0;border-radius:22px;padding:6px 14px;font:800 20px "Baloo 2",system-ui;background:#fffaf5;box-shadow:0 4px 0 rgba(90,70,120,.18);pointer-events:auto';
chip.innerHTML = '👫 <span>0</span>'; const chipN = chip.querySelector('span'); document.body.appendChild(chip);
chip.onclick = () => {
  const p = G.player, r = [...G.remotes].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (!r) return;
  if (G.event) { toast('Finish your job first'); return; }
  G.friendGps = r; SFX.ding(); G.speak?.('narrator', 'Follow the arrows to ' + r.name + '!', 2);
};
export function friendObjective() {
  const r = G.friendGps; if (!r || G.event || !G.remotes.includes(r)) { if (G.friendGps && !G.event) G.objective = null; G.friendGps = null; return; }
  const p = G.player; G.objective = { icon: '👫', text: '👫 ' + r.name, x: r.x, z: r.z, pic: ['👫'] };
  if (Math.hypot(r.x - p.x, r.z - p.z) < 5) { G.friendGps = null; G.objective = null; SFX.yay(); G.netWave(); }
}

// ---------- claude.ai room (only works when the game is opened on claude.ai) ----------
export async function initNet() {
  if (!window.claude?.use) return;
  try { room = await window.claude.use('room'); } catch (e) { room = null; }
  if (!room || T) return;
  try { user = await window.claude.use('user'); } catch (e) { user = null; }
  // on claude.ai your name tag is your claude.ai first name
  try { const id = await user?.id?.(); const ps = id && await user.profiles([id]); const nm = (ps?.[id]?.name || '').split(' ')[0]; if (nm && !localStorage.getItem('samville_name')) setMyName(nm); } catch (e) { }
  T = { kind: 'room', send: s => room.presence(s).catch(() => { }) };
  room.onPeers(handleRoomPeers, () => { });
  sendNow();
}

// test hook: a fake transport that records what we send
G.netFake = (kind = 'room', id = 'me-test') => { T = { kind, send: s => { G.netLastSent = s; } }; me = id; recomputeRole(); };
G.netMe = () => me; G.netSendNow = () => sendNow();
G.netPeerUpdate = peerUpdate; G.netPeerLeft = peerLeft; G.netState = state; G.netApplyWorld = applyWorld; G.netEncodeWorld = encodeWorld;
