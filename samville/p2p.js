// Play together straight between phones (WebRTC data channels), for when the game runs on its own
// website. Two ways to find each other:
//  • Join code: the host gets a 4-letter code from the free PeerJS matchmaking service, which only passes
//    the first hello between the phones and then drops out.
//  • QR / copy-paste: no outside service at all. The host shows a code, the friend answers with one.
// The host relays every player's state to the others; game logic lives in net.js.
import { G, CFG, SFX, toast } from './core.js';
import { iconSvg } from './icons.js';
import { peerUpdate, peerLeft, setTransport, transportKind, myName, setMyName, boardRows } from './net.js';

const LIB = {
  peer: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  qr: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
  scan: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
};
const loaded = {};
function lib(k) { return loaded[k] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB[k]; s.onload = ok; s.onerror = () => { loaded[k] = null; no(new Error('load')); }; document.head.appendChild(s); }); }
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const onClaude = !!window.claude?.use;            // claude.ai pages can't make direct connections
const canP2P = !onClaude && typeof RTCPeerConnection === 'function';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------- UI state ----------------
const S = { view: 'home', msg: '', code: '', myCode: '', answer: '', guests: 0, hostName: '' };
let body = null, rerender = null;
function draw() { if (body && document.body.contains(body) && rerender) rerender(); }
function say(m) { S.msg = m; draw(); }

// ---------------- host side ----------------
const guests = new Map(), lastPr = new Map(); let gN = 0, peer = null;
const hostT = { kind: 'host', send(o) { const m = JSON.stringify({ t: 'p', id: 'host', pr: o }); for (const g of guests.values()) g.send(m); } };
function startHosting() {
  if (transportKind() === 'host') return;
  if (hostLink) { const l = hostLink; hostLink = null; try { l.close(); } catch (e) { } }
  setTransport(hostT, 'host');
}
function addGuest(g) {
  startHosting(); guests.set(g.id, g); S.guests = guests.size;
  g.send(JSON.stringify({ t: 'id', id: g.id }));
  for (const [id, pr] of lastPr) if (id !== g.id) g.send(JSON.stringify({ t: 'p', id, pr }));
  SFX.yay(); S.view = 'hosting'; say('A friend joined! 🎉');
}
function fromGuest(g, raw) {
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (m.t !== 'p' || !m.pr) return;
  lastPr.set(g.id, m.pr); peerUpdate(g.id, m.pr);
  const out = JSON.stringify({ t: 'p', id: g.id, pr: m.pr }); for (const o of guests.values()) if (o !== g) o.send(out);
}
function guestGone(g) {
  if (!guests.delete(g.id)) return; lastPr.delete(g.id); peerLeft(g.id); S.guests = guests.size;
  const out = JSON.stringify({ t: 'l', id: g.id }); for (const o of guests.values()) o.send(out); draw();
}
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
async function hostWithCode() {
  S.view = 'hosting'; say('Getting a code…');
  try { await lib('peer'); } catch (e) { say('Couldn’t load the matchmaking helper. Check the internet, or use the QR way below.'); return; }
  if (peer) { try { peer.destroy(); } catch (e) { } }
  const code = newCode();
  peer = new window.Peer('samville-v1-' + code.toLowerCase(), { debug: 0, config: { iceServers: [...ICE, { urls: 'turn:eu-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' }, { urls: 'turn:us-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' }] } });
  peer.on('open', () => { S.code = code; startHosting(); say('Tell your friend this code'); });
  peer.on('connection', conn => {
    const g = { id: 'g' + (++gN), send: s => { if (conn.open) conn.send(s); }, close: () => conn.close() };
    conn.on('open', () => addGuest(g)); conn.on('data', d => fromGuest(g, d)); conn.on('close', () => guestGone(g)); conn.on('error', () => guestGone(g));
  });
  peer.on('error', e => { if (e.type === 'unavailable-id') hostWithCode(); else if (!S.code) say('Couldn’t reach the matchmaking service. Try again, or use the QR way below.'); });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
}

// ---------------- guest side ----------------
let hostLink = null;
const guestT = { kind: 'guest', send(o) { hostLink?.send(JSON.stringify({ t: 'p', pr: o })); } };
function joined(link) {
  if (hostLink === link) return; leave(true); hostLink = link; setTransport(guestT, 'g?'); S.view = 'joined'; SFX.yay(); say('Connected! 🎉'); toast('👫 ✅');
}
function fromHost(raw) {
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (m.t === 'id') setTransport(guestT, m.id);
  else if (m.t === 'p' && m.pr) { if (m.id === 'host' && typeof m.pr.nm === 'string') S.hostName = m.pr.nm.slice(0, 12); peerUpdate(m.id, m.pr); }
  else if (m.t === 'l') peerLeft(m.id);
}
function hostGone() { if (!hostLink) return; hostLink = null; setTransport(null); S.view = 'home'; say('The game ended. 👋'); toast('👋'); }
async function joinCode(code) {
  code = (code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (code.length !== 4) { say('Codes have 4 letters.'); return; }
  S.view = 'joining'; say('Looking for game ' + code + '…');
  try { await lib('peer'); } catch (e) { say('Couldn’t load the matchmaking helper. Check the internet, or use the QR way.'); return; }
  if (peer) { try { peer.destroy(); } catch (e) { } }
  peer = new window.Peer({ debug: 0, config: { iceServers: [...ICE, { urls: 'turn:eu-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' }, { urls: 'turn:us-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' }] } });
  peer.on('open', () => {
    const conn = peer.connect('samville-v1-' + code.toLowerCase(), { reliable: true, serialization: 'raw' });
    const link = { send: s => { if (conn.open) conn.send(s); }, close: () => conn.close() };
    conn.on('open', () => joined(link)); conn.on('data', fromHost); conn.on('close', hostGone); conn.on('error', hostGone);
    setTimeout(() => { if (S.view === 'joining') say('Still looking… is the code right, and is your friend hosting?'); }, 9000);
  });
  peer.on('error', e => { say(e.type === 'peer-unavailable' ? 'No game with code ' + code + '. Check the letters!' : 'Couldn’t connect. Try again, or use the QR way.'); S.view = 'home'; draw(); });
}

// ---------------- no-service way: QR codes / copy-paste ----------------
const b64u = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function pack(desc) {
  const json = JSON.stringify({ t: desc.type, s: desc.sdp });
  if (window.CompressionStream) { const st = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'SV1' + b64u(new Uint8Array(await new Response(st).arrayBuffer())); }
  return 'SV0' + b64u(new TextEncoder().encode(json));
}
async function unpack(code) {
  code = (code || '').replace(/\s+/g, ''); const k = code.slice(0, 3), u = unb64u(code.slice(3));
  let json; if (k === 'SV1') json = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); else if (k === 'SV0') json = new TextDecoder().decode(u); else throw new Error('code');
  const o = JSON.parse(json); return { type: o.t, sdp: o.s };
}
const waitIce = pc => pc.iceGatheringState === 'complete' ? null : new Promise(r => { const t = setTimeout(r, 4000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
function wrapDC(dc, onMsg, onClose) {
  dc.onmessage = e => onMsg(e.data); dc.onclose = onClose;
  return { send: s => { if (dc.readyState === 'open') dc.send(s); }, close: () => dc.close() };
}
let qrPc = null;
async function hostWithQR() {
  S.view = 'qrhost'; S.myCode = ''; say('Making your code…');
  const pc = qrPc = new RTCPeerConnection({ iceServers: ICE }), dc = pc.createDataChannel('g');
  const g = { id: 'g' + (++gN) }; Object.assign(g, wrapDC(dc, d => fromGuest(g, d), () => guestGone(g)));
  dc.onopen = () => { qrPc = null; addGuest(g); };
  await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc);
  S.myCode = await pack(pc.localDescription); say('1. Your friend scans this (or you send it). 2. Then scan their answer.');
}
async function useAnswer(code) {
  if (!qrPc) return; try { await qrPc.setRemoteDescription(await unpack(code)); say('Connecting…'); } catch (e) { say('That code didn’t work. Try again.'); }
}
async function joinWithQR(code) {
  S.view = 'qrjoin'; say('Making your answer…'); let offer;
  try { offer = await unpack(code); } catch (e) { say('That code didn’t work. Try again.'); return; }
  const pc = new RTCPeerConnection({ iceServers: ICE });
  pc.ondatachannel = e => { const dc = e.channel; const link = wrapDC(dc, fromHost, hostGone); dc.onopen = () => joined(link); if (dc.readyState === 'open') joined(link); };
  await pc.setRemoteDescription(offer); await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc);
  S.myCode = await pack(pc.localDescription); say('Now the host scans this answer (or you send it to them).');
}
// camera scanner
async function scan(onCode) {
  try { await lib('scan'); } catch (e) { say('Couldn’t load the scanner. Use paste instead.'); return; }
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch (e) { say('Camera not allowed. Use paste instead.'); return; }
  const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:99;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px';
  const vid = document.createElement('video'); vid.playsInline = true; vid.muted = true; vid.srcObject = stream; vid.style.cssText = 'max-width:92vw;max-height:70vh;border-radius:18px';
  const x = document.createElement('button'); x.textContent = 'Cancel'; x.style.cssText = 'font:800 20px system-ui;padding:12px 26px;border:0;border-radius:20px;background:#fff';
  ov.append(vid, x); document.body.appendChild(ov); await vid.play().catch(() => { });
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }); let live = true;
  const stop = () => { live = false; stream.getTracks().forEach(t => t.stop()); ov.remove(); };
  x.onclick = stop;
  const tick = () => {
    if (!live) return;
    if (vid.videoWidth) { const w = 480, h = Math.round(vid.videoHeight / vid.videoWidth * w); cv.width = w; cv.height = h; cx.drawImage(vid, 0, 0, w, h); const r = window.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (r && /^SV[01]/.test(r.data)) { stop(); SFX.ding(); onCode(r.data); return; } }
    requestAnimationFrame(tick);
  };
  tick();
}
function leave(keepView) {
  if (peer) { try { peer.destroy(); } catch (e) { } peer = null; }
  for (const g of [...guests.values()]) { try { g.close(); } catch (e) { } guestGone(g); }
  if (hostLink) { const l = hostLink; hostLink = null; try { l.close(); } catch (e) { } }
  if (qrPc) { try { qrPc.close(); } catch (e) { } qrPc = null; }
  if (transportKind() === 'host' || transportKind() === 'guest') setTransport(null);
  S.code = ''; S.myCode = ''; S.guests = 0; if (!keepView) { S.view = 'home'; S.msg = ''; }
}

// ---------------- the "Play together" phone app ----------------
const css = `<style>
.pt{display:flex;flex-direction:column;gap:12px;font-weight:700}
.pt .big{font:900 54px/1 "Baloo 2",system-ui;letter-spacing:.12em;text-align:center;background:#fff3c4;border-radius:20px;padding:14px 0;color:#2b2140}
.pt button.go{font:800 19px "Baloo 2",system-ui;border:0;border-radius:18px;padding:14px;background:#7bdc5c;color:#fff;box-shadow:0 4px 0 #4fa83a}
.pt button.alt{background:#8fd6ff;box-shadow:0 4px 0 #4d9fcc}.pt button.stop{background:#ff8f8f;box-shadow:0 4px 0 #cc5d5d}
.pt button.sm{font:800 16px system-ui;border:0;border-radius:14px;padding:10px 14px;background:#efe9ff;color:#2b2140}
.pt input,.pt textarea{font:700 18px system-ui;border:2px solid #d8d0f0;border-radius:14px;padding:10px 12px;width:100%;box-sizing:border-box}
.pt .code{text-transform:uppercase;font:900 30px "Baloo 2",system-ui;letter-spacing:.2em;text-align:center}
.pt .msg{background:#f3f0ff;border-radius:14px;padding:10px 12px;color:#4a3d78}
.pt .row{display:flex;gap:8px;flex-wrap:wrap}.pt .row>*{flex:1}
.pt img.qr{width:min(100%,280px);align-self:center;image-rendering:pixelated;background:#fff;padding:8px;border-radius:12px}
.pt details{background:#faf8ff;border-radius:14px;padding:8px 12px}.pt summary{cursor:pointer}
.pt small{color:#7a6fa0;font-weight:600}
.sc table{width:100%;border-collapse:collapse;font-weight:700}.sc td,.sc th{padding:8px 4px;text-align:center;border-bottom:1px solid #eee}.sc td:first-child,.sc th:first-child{text-align:left}
.sc .me{background:#fff3c4}.sc small{display:block;color:#7a6fa0;font-weight:600;margin-top:10px}
</style>`;
async function qrImg(code) {
  try { await lib('qr'); const q = window.qrcode(0, 'L'); q.addData(code); q.make(); return `<img class="qr" alt="QR code" src="${q.createDataURL(5, 2)}">`; } catch (e) { return ''; }
}
function copyShare(code) {
  return `<div class="row"><button class="sm" data-a="copy">📋 Copy code</button>${navigator.share ? '<button class="sm" data-a="share">📤 Send code</button>' : ''}</div>`;
}
async function renderFriends(b, again) {
  body = b; rerender = again;
  if (onClaude) {
    b.innerHTML = css + `<div class="pt"><div class="msg">${G.remotes.length ? '👫 ' + G.remotes.length + ' friend(s) playing with you!' : 'On claude.ai, friends you invite to this game join you automatically when they open it.'}</div><small>Want to host from your own phone without claude.ai in the middle? Open the game from its own website, then use this app.</small></div>`;
    return;
  }
  if (!canP2P) { b.innerHTML = css + '<div class="pt"><div class="msg">This browser can’t connect to other phones.</div></div>'; return; }
  const nameRow = `<label>Your name<input id="ptName" maxlength="12" value="${esc(myName())}"></label>`;
  let h = '';
  if (S.view === 'home') {
    h = nameRow + `<button class="go" data-a="host">Host a game</button>
      <div class="row"><input id="ptCode" class="code" maxlength="4" placeholder="ABCD" autocapitalize="characters" autocomplete="off"><button class="go alt" data-a="join">Join</button></div>
      <details><summary>Private way: QR codes, no service</summary><p><small>Works best on the same Wi-Fi. Nothing goes through any service.</small></p>
      <div class="row"><button class="sm" data-a="qrhost">Host with QR</button><button class="sm" data-a="qrjoin">Join: scan QR</button></div>
      <textarea id="ptPaste" rows="2" placeholder="…or paste a code you were sent"></textarea><button class="sm" data-a="pastejoin">Join with pasted code</button></details>`;
  } else if (S.view === 'hosting') {
    h = S.code ? `<div class="big">${esc(S.code)}</div>${navigator.share ? '<button class="sm" data-a="invite">📤 Send invite</button>' : ''}` : '';
    h += `<div class="msg">${S.guests ? '👫 ' + S.guests + ' friend(s) in your town' : 'Waiting for friends…'}</div><small>Your phone runs the town and keeps the high scores. Keep the game open.</small><button class="go stop" data-a="leave">Stop hosting</button>`;
  } else if (S.view === 'joining') {
    h = `<button class="go stop" data-a="leave">Cancel</button>`;
  } else if (S.view === 'joined') {
    h = `<div class="msg">👫 Playing in ${esc(S.hostName || 'your friend')}’s town</div><button class="go stop" data-a="leave">Leave</button>`;
  } else if (S.view === 'qrhost') {
    h = (S.myCode ? await qrImg(S.myCode) + copyShare() : '') + (S.guests ? `<div class="msg">👫 ${S.guests} friend(s) in your town</div>` : `<div class="row"><button class="go alt" data-a="scanans">📷 Scan answer</button></div><textarea id="ptPaste" rows="2" placeholder="…or paste their answer"></textarea><button class="sm" data-a="pasteans">Use pasted answer</button>`) + `<button class="go stop" data-a="leave">Stop</button>`;
  } else if (S.view === 'qrjoin') {
    h = (S.myCode ? await qrImg(S.myCode) + copyShare() : '') + `<button class="go stop" data-a="leave">Cancel</button>`;
  }
  if (body !== b) return;
  b.innerHTML = css + `<div class="pt">${S.msg ? `<div class="msg">${esc(S.msg)}</div>` : ''}${h}</div>`;
  const nm = b.querySelector('#ptName'); if (nm) nm.onchange = () => { const v = nm.value.trim(); if (v) setMyName(v); };
  const A = {
    host: hostWithCode, join: () => joinCode(b.querySelector('#ptCode').value), leave: () => { leave(); draw(); },
    qrhost: hostWithQR, qrjoin: () => scan(joinWithQR), pastejoin: () => joinWithQR(b.querySelector('#ptPaste').value),
    scanans: () => scan(useAnswer), pasteans: () => useAnswer(b.querySelector('#ptPaste').value),
    copy: () => navigator.clipboard?.writeText(S.myCode).then(() => toast('Code copied'), () => { }),
    share: () => navigator.share?.({ text: S.myCode }).catch(() => { }),
    invite: () => navigator.share?.({ text: `Come play Samville with me! Open ${location.origin + location.pathname}#join-${S.code} or type the code ${S.code}` }).catch(() => { }),
  };
  b.querySelectorAll('[data-a]').forEach(el => el.onclick = () => { SFX.pop(); A[el.dataset.a]?.(); });
}
const ic = k => `<span style="display:inline-block;width:1.2em;height:1.2em;vertical-align:-.25em">${iconSvg(k, '#7a5cff')}</span>`;
function renderScores(b) {
  const rows = boardRows(), mine = myName();
  const courses = [...new Set(rows.flatMap(r => Object.keys(r.c)))];
  rows.sort((a, b) => (b.t * 5 + b.m * 3 + b.j / 20) - (a.t * 5 + a.m * 3 + a.j / 20));
  b.innerHTML = css + `<div class="sc"><table><tr><th>Player</th><th>${ic('tennis')}</th><th>${ic('star')}</th><th>${ic('rocket')}</th>${courses.map(c => `<th>${ic('flag')} ${esc(c)}</th>`).join('')}</tr>` +
    rows.map(r => `<tr class="${r.name === mine ? 'me' : ''}"><td>${esc(r.name)}</td><td>${r.t}</td><td>${r.m}</td><td>${r.j}</td>${courses.map(c => `<td>${r.c[c] ? r.c[c].toFixed(1) + 's' : '–'}</td>`).join('')}</tr>`).join('') +
    `</table><small>${ic('tennis')} tennis wins · ${ic('star')} missions done · ${ic('rocket')} best stunt jump · ${ic('flag')} fastest race. ${G.netRole === 'guest' ? 'Kept on the host’s phone.' : 'Kept on this phone.'}</small></div>`;
}
G.extraApps = { ...(G.extraApps || {}), friends: { title: 'Play together', render: renderFriends }, scores: { title: 'High scores', render: renderScores } };
// a friend's invite link opens the game with #join-CODE
if (canP2P) { const m = /^#join-([A-Za-z]{4})$/.exec(location.hash); if (m) setTimeout(() => { joinCode(m[1]); history.replaceState(null, '', location.pathname); }, 1200); }
G.p2p = { hostWithCode, joinCode, hostWithQR, joinWithQR, useAnswer, leave, state: S, pack, unpack };
