// Procedural soundtrack: a bouncy town tune, which switches to faster chase music while cops are after you.
import { G } from './core.js';

let AC = null, out = null, pOut = null, timer = null, nextT = 0, step = 0, on = true, mode = 'town', partyV = 0;
export function setPartyVolume(v) { partyV = v; }
const N = n => 440 * Math.pow(2, (n - 69) / 12);
// 4 bars per section; each bar: chord root (midi) + chord tones
const TOWN = { bpm: 112, prog: [[48, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [41, [60, 65, 69]]],
  mel: [72, -1, 76, 79, 77, -1, 76, 74, 72, -1, 74, 76, 79, -1, 76, -1, 74, -1, 71, 74, 79, -1, 77, 76, 74, -1, 76, 77, 76, -1, 74, -1, 72, -1, 76, 79, 81, -1, 79, 76, 77, -1, 76, 74, 72, -1, -1, -1, 77, -1, 76, 74, 72, -1, 69, 72, 77, 76, 74, 72, 72, -1, -1, -1] };
const CHASE = { bpm: 150, prog: [[45, [57, 60, 64]], [41, [57, 60, 65]], [43, [55, 59, 62]], [40, [56, 59, 64]]],
  mel: [69, 72, 76, 72, 69, 72, 76, 81, 77, 72, 69, 72, 77, 81, 84, 81, 79, 74, 71, 74, 79, 83, 79, 74, 76, 80, 83, 80, 76, 71, 68, 71] };

export function initMusic(ctx) {
  AC = ctx; if (!AC) return;
  out = AC.createGain(); out.gain.value = .16; out.connect(AC.destination);
  pOut = AC.createGain(); pOut.gain.value = 0; pOut.connect(AC.destination);
  try { on = JSON.parse(localStorage.getItem('cityville_music') ?? 'true'); } catch (e) { }
  nextT = AC.currentTime + .1; timer = setInterval(schedule, 60);
}
export function setMusicOn(v) { on = v; try { localStorage.setItem('cityville_music', JSON.stringify(v)); } catch (e) { } }
export const musicOn = () => on;
function note(f, t, dur, type, vol) {
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02);
}
let NB = null;
function hat(t, vol) { if (!NB) { NB = AC.createBuffer(1, AC.sampleRate * .1, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = AC.createBufferSource(); s.buffer = NB; const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .05); s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + .06); }
function kick(t) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .12); g.gain.setValueAtTime(.7, t); g.gain.exponentialRampToValueAtTime(.001, t + .15); o.connect(g); g.connect(out); o.start(t); o.stop(t + .16); }
function schedule() {
  if (!AC) return;
  const want = G.cops?.some(c => !c.ai?.leave) ? 'chase' : 'town';
  if (want !== mode && step % 8 === 0) { mode = want; step = 0; }
  const S = mode === 'chase' ? CHASE : TOWN, spb = 60 / S.bpm / 2; // eighth notes
  const quiet = !on || !G.started || G.tennisOn;
  out.gain.setTargetAtTime(quiet ? 0 : (G.paused ? .07 : .16) * (1 - partyV * .8), AC.currentTime, .3);
  pOut.gain.setTargetAtTime(quiet || G.paused ? 0 : partyV * .3, AC.currentTime, .2);
  while (nextT < AC.currentTime + .25) {
    const t = nextT, bar = Math.floor(step / 8) % 4, beat = step % 8, [root, ch] = S.prog[bar];
    if (!quiet) {
      if (beat % 2 === 0) note(N(root - 12 + (beat === 4 ? 7 : 0)), t, spb * 1.8, 'triangle', .5);
      note(N(ch[beat % 3] + (mode === 'chase' ? 12 : 0)), t, spb * .9, 'square', mode === 'chase' ? .05 : .035);
      const m = S.mel[step % S.mel.length]; if (m > 0) note(N(m), t, spb * 1.6, mode === 'chase' ? 'sawtooth' : 'triangle', mode === 'chase' ? .09 : .16);
      if (beat === 0 || beat === 4 || (mode === 'chase' && beat % 2 === 0)) kick(t);
      hat(t, beat % 2 ? .05 : .025);
      if (partyV > .02) { if (beat % 2 === 0) pk(t); else ph(t); pn(N(root - 12 + (beat % 2 ? 12 : 0)), t, spb * .9, 'sawtooth', .3); if (beat === 2 || beat === 6) pn(N(ch[(step >> 3) % 3] + 12), t, spb * 1.5, 'square', .12); }
    }
    nextT += spb; step++;
  }
}
// party layer (four-on-the-floor), routed to its own gain so it fades with distance
function pn(f, t, dur, type, vol) { const o = AC.createOscillator(), g = AC.createGain(), fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1400; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(fl); fl.connect(g); g.connect(pOut); o.start(t); o.stop(t + dur + .02); }
function pk(t) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + .14); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g); g.connect(pOut); o.start(t); o.stop(t + .2); }
function ph(t) { if (!NB) return; const s = AC.createBufferSource(); s.buffer = NB; const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000; const g = AC.createGain(); g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .08); s.connect(f); f.connect(g); g.connect(pOut); s.start(t); s.stop(t + .09); }
