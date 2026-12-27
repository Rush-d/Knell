// Voiceovers: natural Claude voices first (4 voices, each character gets one plus their own speed),
// then the device's built-in speech, and finally cartoon babble so characters are never silent.
import { G, tone } from './core.js';

const V = { on: true, synth: null, voices: [], claude: null, busyUntil: 0, prio: -1, lastChat: 0, claudeCd: 0 };
export const voiceState = V;
const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

export function initVoice() {
  try { if (window.speechSynthesis && window.SpeechSynthesisUtterance) V.synth = window.speechSynthesis; } catch (e) { }
  const load = () => { if (!V.synth) return; const all = V.synth.getVoices() || []; V.voices = all.filter(v => /^en/i.test(v.lang)); if (!V.voices.length) V.voices = all; };
  load(); if (V.synth) V.synth.onvoiceschanged = load;
  (async () => { try { V.claude = await window.claude?.use?.('tts'); V.claude?.onState?.(({ state }) => { if (state === 'idle') { V.busyUntil = 0; V.prio = -1; } }); } catch (e) { V.claude = null; } })();
  try { V.on = JSON.parse(localStorage.getItem('cityville_voice') ?? 'true'); } catch (e) { }
}
// must run inside a tap/click so phones allow speech later
export function unlockVoice() { try { if (V.synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; V.synth.speak(u); } } catch (e) { } }
export function setVoiceOn(on) { V.on = on; try { localStorage.setItem('cityville_voice', JSON.stringify(on)); } catch (e) { } if (!on) { try { V.synth?.cancel(); V.claude?.stop?.(); } catch (e) { } } }
export const voiceKind = () => V.claude && !V.claudeOff ? 'natural' : V.synth && V.voices.length ? 'device' : 'babble';

function profile(ent) {
  if (ent.voice) return ent.voice;
  const h = Math.abs(hash(ent.name || ent.type || 'x')), r = (h % 1000) / 1000;
  let pitch = .9 + r * .5, rate = 1 + r * .15;
  let cv = ['buttery', 'glassy', 'rounded', 'airy'][h % 4];
  if (ent.kind === 'player') { pitch = 1.55; rate = 1.15; cv = 'airy'; }
  else if (ent.mode === 'cop') { pitch = .75; rate = 1.05; cv = 'glassy'; }
  else if (ent.type === 'kid' || ent.friend) { pitch = 1.75; rate = 1.2; cv = 'airy'; }
  else if (ent.type === 'grandpa') { pitch = .55; rate = .85; cv = 'rounded'; }
  else if (ent.type === 'jogger') { pitch = 1.2; rate = 1.3; }
  else if (ent.mode === 'traffic' || ent.mode === 'parked') { pitch = .9; rate = 1.1; }
  return ent.voice = { pitch, rate, vi: h, claudeVoice: cv };
}
const clean = t => String(t).replace(/[^\w\s'!?.,-]/g, ' ').replace(/\s+/g, ' ').trim();

// prio: 0 chatter, 1 reaction, 2 player/cops/messages
export function speak(ent, text, prio = 1) {
  if (!V.on || !G.started || G.paused && prio < 2) return;
  const t = clean(text); if (!t || /^(woof|quack|hiss|mrrow|meow|yip)/i.test(t)) return;
  if (ent && ent !== 'narrator' && ent.kind && ['dog', 'cat', 'duck', 'bird'].includes(ent.kind)) return;
  const p = G.player; if (ent && ent !== 'narrator' && ent.kind !== 'player') { const d = Math.hypot(ent.x - p.x, ent.z - p.z); if (d > (prio >= 2 ? 55 : 30)) return; }
  const now = performance.now();
  if (prio === 0 && now - V.lastChat < 4000) return;
  const busy = now < V.busyUntil;
  if (busy && prio <= V.prio) return;
  const pr = ent === 'narrator' ? { pitch: 1, rate: 1.05, vi: 0, claudeVoice: 'rounded' } : profile(ent || {});
  V.prio = prio; V.busyUntil = now + 400 + t.length * 65 / pr.rate; if (prio === 0) V.lastChat = now;
  if (V.claude && !V.claudeOff && now > V.claudeCd) {
    V.claude.speak(t, { voice: pr.claudeVoice, rate: Math.min(1.5, Math.max(.75, pr.rate)), language: 'en' }).catch(e => {
      const c = e?.code; V.busyUntil = 0; V.prio = -1;
      if (c === 'not_granted' || c === 'unavailable') V.claudeOff = true; // fall back to device speech from now on
      else if (c === 'rate_limited') V.claudeCd = performance.now() + 4000;
    });
    return;
  }
  if (V.synth && V.voices.length) {
    try {
      V.synth.cancel();
      const u = new SpeechSynthesisUtterance(t); u.pitch = Math.min(2, pr.pitch); u.rate = pr.rate; u.volume = 1;
      u.voice = V.voices[pr.vi % V.voices.length]; u.onend = () => { V.busyUntil = 0; V.prio = -1; };
      V.synth.speak(u); return;
    } catch (e) { }
  }
  babble(t, pr);
}
// cartoon gibberish: one blip per syllable at the character's pitch
function babble(t, pr) {
  const n = Math.min(14, Math.ceil(t.length / 3)), base = 180 * pr.pitch;
  for (let i = 0; i < n; i++) tone(base * (1 + ((hash(t[i * 2] || 'a') % 7) / 14)), .07, 'triangle', .07, null, i * .075 / pr.rate);
}
