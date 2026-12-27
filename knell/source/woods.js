// Three woods: same ground, another day, another sky.
import { U } from './ink.js';
import { HEX, setHues } from './paint.js';
import { THREE } from './ink.js';
const W = [{ sk: ['#2f5674', '#5f8896', '#93a597', '#d8c48e'], sun: '#ffe2b4', si: 4.0, hs: '#b9d0dc', hg: '#6d6a4c', hi: 1.45, fd: 1, fog: '#7d938f', hu: ['#5a7a34', '#80903a', '#c2902c', '#a84f28', '#728a3a', '#4f7638'] },
  { sk: ['#3c5450', '#6b857a', '#9caa8c', '#c9cda0'], sun: '#e4ecc0', si: 2.9, hs: '#a9c4b8', hg: '#4c5a40', hi: 1.7, fd: 1.9, fog: '#8a9a80', hu: ['#3f6a4a', '#5f8250', '#7f8f4a', '#4a6f5a', '#5f8f4a', '#3f7a52'] },
  { sk: ['#2c3f5c', '#5f7488', '#a3a08c', '#efcf92'], sun: '#ffcf8e', si: 4.2, hs: '#9fb0cc', hg: '#5f5a48', hi: 1.2, fd: 1.2, fog: '#8d8f86', hu: ['#7a6a34', '#a8842c', '#c26a24', '#8f3a2c', '#8a7a4a', '#6f6a3a'] }];
export function wood(n, hall, scene) { const w = W[n]; w.sk.forEach((h, i) => U.uSk.value[i].copy(HEX(h))); U.uFd.value = w.fd; U.uFogC.value.copy(new THREE.Color(...HEX(w.fog).toArray())); scene.fog.color.copy(U.uFogC.value); hall.kl.color.set(w.sun); hall.kl.intensity = w.si; hall.hl.color.set(w.hs); hall.hl.groundColor.set(w.hg); hall.hl.intensity = w.hi; setHues(w.hu); }
