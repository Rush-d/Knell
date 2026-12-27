// Four spells, four buttons: which rune each foe carries, and the marks that show it.
import { THREE, clamp } from './ink.js';
export const RUNES = [ // drawn once, used in the buttons and on the foes. 100 x 100
  { n: 'Cleave', c: '#a80f2a', d: '#3d0412', l: '#ff5a6e', p: 'M84 6C88 42 66 68 40 76L46 87L36 92L28 80L12 88L8 78L22 71L14 60L23 54L32 62C54 53 70 34 84 6Z' },
  { n: 'Pyre', c: '#c4540a', d: '#4a1503', l: '#ffc14d', p: 'M52 6C58 28 82 38 80 64C78 84 64 94 50 94C34 94 20 82 20 64C20 50 28 44 32 32C40 38 42 44 42 52C52 42 56 26 52 6ZM51 58C46 68 38 70 39 79C40 86 45 88 50 88C57 88 62 83 61 76C60 68 53 66 51 58Z' },
  { n: 'Storm', c: '#1f3fb4', d: '#0b1142', l: '#8fc0ff', p: 'M62 3L18 56L45 58L34 97L82 40L55 39Z' },
  { n: 'Void', c: '#5a1fa8', d: '#1c0740', l: '#cf96ff', p: 'M50 22A28 28 0 1 0 78 50A28 28 0 0 0 50 22ZM50 34A16 16 0 1 1 34 50A16 16 0 0 1 50 34ZM88 58C84 76 70 90 50 92C66 84 76 74 80 60ZM12 42C16 24 30 10 50 8C34 16 24 26 20 40ZM42 88C24 84 10 70 8 50C16 66 26 76 40 80ZM58 12C76 16 90 30 92 50C84 34 74 24 60 20Z' }];
export function runeTexture() { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; RUNES.forEach((r, i) => { g.save(); g.translate(i * 128 + 14, 14); g.fill(new Path2D(r.p), 'evenodd'); g.restore(); }); const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; return t; }
export const lanes = k => k === 3 ? [0, 1, 2] : [0, 1, 2, 3];
const laneX = (b, k) => k === 3 ? b - 1 : [-1.04, -.36, .36, 1.04][b];

export function deal(S, X) { // which button each note wants was written with the music, so it already sounds like its spell
  const K = S.D.keys, bar = S.bl * S.song.beats; S.n.forEach((n, i) => { const b = Math.floor((n.t + .02) / bar); if (n.l === 2) { n.bs = K === 3 ? [1] : [[0, 3], [1, 2], [0, 2], [1, 3]][n.b % 4]; n.b = n.bs[0]; n.got = 0; } else n.bs = [n.b]; n.sc = n.b; n.hand = n.b < K / 2 - .5 ? 0 : n.b > K / 2 - .5 ? 1 : b % 2; if (n.l !== 2) n.l = n.hand; n.ky = 2.35 + (i * 7 % 5) * .22; n.kx = laneX(n.b, K); n.gx = n.bs.map(q => laneX(q, K)); n.ang = (i % 2 ? 1 : -1) * (.35 + (i * 3 % 4) * .16); });
  spread(S, X); }
export function spread(S, X) { S.X = X; for (const n of S.n) { n.X = X; n.x = n.tx = n.kx * X; n.y = n.ty = n.d ? 3.3 : n.ky; } }
