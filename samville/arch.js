// Detailed buildings. Every facade gets real geometry instead of a painted-on window texture:
// framed windows with sills and painted shutters, flower boxes, balconies with railings and pots,
// air-conditioners, floor bands, a stone plinth, doors with steps and canopies, shop fronts with
// striped awnings and café tables, and Cyprus rooftops with solar water heaters, tanks and aerials.
// Everything is built into one vertex-coloured geometry per building (baked into the town tiles, so
// it costs no extra draw calls); window glass is kept apart so it can glow at night.
import { G, THREE, rand, pick } from './core.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color();
const T = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 7).toNonIndexed(),
  sph: new THREE.SphereGeometry(1, 6, 4).toNonIndexed(),
  cone: new THREE.ConeGeometry(1, 1, 4).toNonIndexed(),
  quad: new THREE.PlaneGeometry(1, 1).toNonIndexed(),   // flat parts on a wall: only the front can be seen
};
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(t, x, y, z, sx, sy, sz, col, ry = 0, rx = 0, rz = 0, jit = .04) {
    const g = T[t], P = g.attributes.position, N = g.attributes.normal;
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); _n.getNormalMatrix(_m);
    _c.set(col); if (jit) { const k = 1 + (Math.random() - .5) * jit; _c.r *= k; _c.g *= k; _c.b *= k; }
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
  }
  box(...a) { this.add('box', ...a); }
  geo() {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}

export const WALLS = [0xf6e7c8, 0xf2c98a, 0xeeaa86, 0xf7d3c8, 0xbfdcec, 0xd3e9cc, 0xfbf7ef, 0xead6ab, 0xf4bba6, 0xd4cdee, 0xf7e08f];
const SHUTTERS = [0x3f9a72, 0x3d7fc0, 0x2f8f9a, 0x8a5a3c, 0x5b8a3a, 0xc0503d];
const TRIM = 0xfffaf0, STONE = 0xcbbfa8, GLASS_SIDE = 0x56708f, DOORS = [0x7a4e33, 0x3d6fa8, 0x2f7f6a, 0xa8443d, 0x5b4f7a];
const FLOWERS = [0xff5b8a, 0xffffff, 0xff3b3b, 0xffc93c, 0xc77dff];
const shade = (c, k) => { _c.set(c); _c.r *= k; _c.g *= k; _c.b *= k; return _c.getHex(); };

// one side of a building: u runs along the wall, `out` sticks out of it
function side(b, g, x, z, w, d, nx, nz) {
  const tx = nz, tz = -nx, S = nx ? w / 2 : d / 2, L = nx ? d : w, ry = Math.atan2(nx, nz);
  return { L, at: (u, out) => [x + tx * u + nx * (S + out), z + tz * u + nz * (S + out)], ry,
    box(u, y, out, sx, sy, sz, col, jit) { const [px, pz] = this.at(u, out); b.box(px, y, pz, sx, sy, sz, col, ry, 0, 0, jit); },
    quad(u, y, out, sx, sy, col, jit) { const [px, pz] = this.at(u, out); b.add('quad', px, y, pz, sx, sy, 1, col, ry, 0, 0, jit); },
    glass(u, y, out, sx, sy) { const [px, pz] = this.at(u, out); g.add('quad', px, y, pz, sx, sy, 1, 0xffffff, ry, 0, 0, 0); } };
}
function windowAt(s, u, y, o) {
  const ww = o.ww ?? 1.3, wh = o.wh ?? 1.9;
  s.quad(u, y, .04, ww + .34, wh + .3, TRIM);               // frame
  s.glass(u, y, .08, ww, wh);                                 // glass (separate, glows at night)
  s.quad(u, y, .1, .08, wh, TRIM);                           // mullion
  s.quad(u, y + wh * .18, .1, ww, .07, TRIM);                // transom
  s.box(u, y - wh / 2 - .2, .16, ww + .6, .14, .34, TRIM);    // sill
  s.box(u, y + wh / 2 + .22, .1, ww + .5, .16, .2, shade(o.wall, .9)); // lintel
  if (o.shutters) for (const k of [-1, 1]) {
    const open = o.open ? 1 : 0;
    if (open) s.quad(u + k * (ww / 2 + .55), y, .07, .64, wh + .1, o.shutter);
    else s.quad(u + k * ww / 4, y, .12, ww / 2 + .02, wh + .05, o.shutter);
    for (let i = 0; i < 2; i++) s.quad(u + k * (open ? ww / 2 + .55 : ww / 4), y - wh * .22 + i * wh * .44, open ? .09 : .14, open ? .56 : ww / 2 - .06, .05, shade(o.shutter, .78), 0);
  }
  if (o.flowers) {
    s.box(u, y - wh / 2 - .03, .4, ww + .2, .32, .36, 0xc8673e);
    for (let i = 0; i < 5; i++) { const [px, pz] = s.at(u - ww / 2 + .1 + i * ww / 4.5, .42); o.b.add('sph', px, y - wh / 2 + .2, pz, .22, .2, .22, i % 2 ? pick(FLOWERS) : 0x4fae4f); }
  }
  if (o.ac) { const ua = u + (ww / 2 + .75) * (Math.random() < .5 ? -1 : 1); s.box(ua, y - .5, .3, .95, .62, .55, 0xf1f1ee); s.box(ua, y - .5, .58, .7, .4, .02, 0x9a9aa6, 0); }
}
function balconyAt(s, u, y, o) {
  const bw = o.bw ?? 2.6;
  s.box(u, y - .1, .62, bw + .3, .22, 1.24, TRIM);
  s.box(u, y + .95, 1.22, bw + .3, .08, .1, o.rail);
  for (const k of [-1, 1]) s.box(u + k * (bw / 2 + .1), y + .5, .65, .08, .9, 1.2, o.rail);
  for (let i = 0; i <= 4; i++) s.box(u - bw / 2 + i * bw / 4, y + .48, 1.22, .05, .9, .05, o.rail, 0);
  if (Math.random() < .7) { const [px, pz] = s.at(u + rand(-.8, .8), .9); o.b.add('cyl', px, y + .25, pz, .22, .45, .22, 0xc8673e); o.b.add('sph', px, y + .75, pz, .42, .5, .42, pick([0x4fae4f, 0x5cbf5a, 0xff5b8a])); }
  if (Math.random() < .25) { // washing line
    s.box(u, y + 1.75, 1.0, bw, .03, .03, 0xffffff, 0);
    // clothes are drawn by air.js so they can flap in the wind
    for (let i = 0; i < 4; i++) { const [px, pz] = s.at(u - bw / 2 + .4 + i * .6, 1.0); (G.washing ||= []).push([px, y + 1.72, pz, s.ry, pick([0xff8fb8, 0x8fd6ff, 0xffffff, 0xffe27a, 0x7bdc5c])]); }
  }
}
function plinthAndBands(s, h, o) {
  s.box(0, .5, .06, s.L + .3, 1.0, .12, STONE);
  for (let f = 1; f * o.fh < h - 1; f++) s.box(0, f * o.fh, .07, s.L + .12, .16, .16, shade(o.wall, 1.06));
  s.box(0, h - .35, .1, s.L + .3, .5, .22, shade(o.wall, 1.1));
}
// ---------- rooftops: Cyprus solar water heaters, tanks, aerials ----------
function rooftop(b, x, z, w, d, h) {
  const n = Math.random() < .8 ? 1 + Math.floor(Math.random() * 3) : 0;
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + 2.5 + i * 3.2, pz = z + rand(-d / 4, d / 4);
    if (px > x + w / 2 - 2) break;
    b.box(px, h + 1.1, pz, 1.6, .1, 2.2, 0x2a3f6e, 0, -.6); b.box(px, h + 1.12, pz + .02, 1.5, .02, 2.0, 0x8fb3e0, 0, -.6, 0, 0);
    b.add('cyl', px, h + 2.1, pz - .9, .42, 1.9, .42, 0xf4f4f0, 0, 0, Math.PI / 2);
    for (const k of [-.6, .6]) b.box(px + k, h + .75, pz + .5, .08, 1.3, .08, 0xb0b0b8);
  }
  if (Math.random() < .5) b.add('cyl', x + rand(-w / 4, w / 4), h + 1.1, z + d / 2 - 2, .9, 1.9, .9, 0xe8e8e2);
  if (Math.random() < .6) { const px = x + rand(-w / 3, w / 3), pz = z - d / 2 + 2; b.box(px, h + 2.2, pz, .07, 4, .07, 0x8a8a96); for (let i = 0; i < 4; i++) b.box(px, h + 2.6 + i * .4, pz, 1.4 - i * .25, .05, .05, 0x8a8a96); }
  if (Math.random() < .5) { b.box(x + w / 2 - 2, h + .5, z - d / 2 + 2.2, 1.1, .8, .7, 0xf1f1ee); }
  if (Math.random() < .4) { const px = x - w / 2 + 2.2, pz = z - d / 2 + 2.2; b.box(px, h + 1.4, pz, 2.6, 2.4, 2.6, shade(0xf6e7c8, .95)); b.box(px + 1.32, h + 1.1, pz, .05, 1.8, .9, 0x7a4e33); }
}

// ---------- building types ----------
export function apartmentDetail(b, g, x, z, w, d, h, wall, fx, fz, ox = 0, oz = 0) {
  const fh = 4, floors = Math.round(h / fh), shut = Math.random() < .6, shutter = pick(SHUTTERS), rail = pick([0xffffff, 0x4a4658, 0x3d7fc0, 0x3f9a72]);
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const s = side(b, g, x, z, w, d, nx, nz), front = nx === fx && nz === fz, o = { wall, fh, b }, seen = front || (nx && Math.sign(ox) === nx) || (nz && Math.sign(oz) === nz);
    plinthAndBands(s, h, o);
    const cols = Math.max(2, Math.floor((s.L - 1.5) / 3.4)), step = (s.L - 1) / cols;
    for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
      const u = -s.L / 2 + .5 + step * (i + .5), y = f * fh + fh * .55;
      if (front && f === 0 && Math.abs(u) < step * .6) continue;           // the entrance
      windowAt(s, u, y, { wall, shutters: seen && shut && Math.random() < .85, shutter, open: Math.random() < .5, flowers: seen && Math.random() < .12, ac: Math.random() < .1, b, ww: 1.3, wh: 2.0 });
      if (seen && f > 0 && i % 2 === (f % 2) && Math.random() < (front ? .8 : .35)) balconyAt(s, u, f * fh + .25, { rail, b });
    }
    if (front) { // entrance: door, frame, steps, canopy, number, lamp
      const dc = pick(DOORS);
      s.box(0, 1.45, .05, 2.4, 3.1, .12, TRIM); s.box(0, 1.35, .1, 1.9, 2.7, .1, dc); s.glass(0, 2.25, .17, 1.3, .7);
      s.box(0, .12, .6, 3.2, .24, 1.2, STONE); s.box(0, 3.25, .8, 3.4, .14, 1.6, TRIM); s.box(1.4, 2.3, .2, .26, .32, .1, 0xffffff);
    }
  }
  rooftop(b, x, z, w, d, h);
}
export function houseDetail(b, g, x, z, w, d, h, wall, fx, fz, ox = 0, oz = 0) {
  const fh = h / 2, shutter = pick(SHUTTERS), dc = pick(DOORS);
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const s = side(b, g, x, z, w, d, nx, nz), front = nx === fx && nz === fz, o = { wall, fh, b }, seen = front || (nx && Math.sign(ox) === nx) || (nz && Math.sign(oz) === nz);
    s.box(0, .45, .06, s.L + .3, .9, .12, STONE);
    s.box(0, fh, .06, s.L + .1, .14, .14, shade(wall, 1.06));
    const cols = Math.max(2, Math.floor((s.L - 1) / 3.6)), step = (s.L - 1) / cols;
    for (let f = 0; f < 2; f++) for (let i = 0; i < cols; i++) {
      const u = -s.L / 2 + .5 + step * (i + .5), y = f * fh + fh * .52;
      if (front && f === 0 && Math.abs(u) < step * .6) continue;
      windowAt(s, u, y, { wall, shutters: seen, shutter, open: Math.random() < .6, flowers: seen && Math.random() < .35, b, ww: 1.1, wh: Math.min(1.7, fh * .5) });
    }
    if (front) {
      s.box(0, 1.5, .05, 2.2, 3.2, .12, TRIM); s.box(0, 1.4, .1, 1.7, 2.8, .1, dc); s.box(.5, 1.4, .18, .08, .08, .08, 0xffd23f);
      s.box(0, .1, .7, 2.6, .2, 1.4, STONE); s.box(0, 3.25, .65, 2.6, .12, 1.3, shade(wall, .85));
      for (const k of [-1.7, 1.7]) { const [px, pz] = s.at(k, .5); b.add('cyl', px, .4, pz, .32, .8, .32, 0xc8673e); b.add('sph', px, 1.1, pz, .5, .6, .5, 0x4fae4f); }
      // bougainvillea climbing the wall
      if (Math.random() < .6) { const k = pick([-1, 1]) * (s.L / 2 - 1.2); for (let i = 0; i < 9; i++) { const [px, pz] = s.at(k + rand(-.7, .7), .25); b.add('sph', px, .8 + i * (fh * 1.6 / 9), pz, rand(.4, .65), rand(.35, .55), .3, i % 3 ? 0xff4fa3 : 0x4fae4f); } }
    }
  }
}
export function shopDetail(b, g, x, z, W, D, h, wall, fx, fz, col) {
  const fh = 4.4, shutter = pick(SHUTTERS);
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const s = side(b, g, x, z, W, D, nx, nz), front = nx === fx && nz === fz, o = { wall, fh, b };
    s.box(0, .4, .06, s.L + .3, .8, .12, STONE); s.box(0, fh, .07, s.L + .12, .2, .2, TRIM); s.box(0, h - .35, .1, s.L + .3, .5, .22, shade(wall, 1.1));
    const cols = Math.max(2, Math.floor((s.L - 1.5) / 3.6)), step = (s.L - 1) / cols;
    for (let i = 0; i < cols; i++) { const u = -s.L / 2 + .5 + step * (i + .5); windowAt(s, u, fh + (h - fh) * .5, { wall, shutters: true, shutter, open: true, flowers: Math.random() < .3, b, ww: 1.2, wh: 1.7 }); }
    if (front) {
      // shop front: big windows, a door, display shelves
      s.box(0, 1.9, .04, s.L - 1.2, 3.2, .12, 0x4a4658);
      s.glass(-s.L / 4 - .4, 1.95, .12, s.L / 2 - 2.2, 2.7); s.glass(s.L / 4 + .4, 1.95, .12, s.L / 2 - 2.2, 2.7);
      s.box(0, 1.5, .14, 1.6, 2.9, .08, 0x7a4e33); s.glass(0, 1.9, .2, 1.1, 1.4);
      for (const k of [-1, 1]) { s.box(k * (s.L / 4 + .4), .85, .4, s.L / 2 - 2.2, .1, .5, TRIM); for (let i = 0; i < 5; i++) s.box(k * (s.L / 4 + .4) - s.L / 4 + 1.4 + i * (s.L / 2 - 3) / 4.5, 1.1, .4, .4, .4, .4, pick([0xff8fb8, 0xffe27a, 0x8fd6ff, 0xff6b5b, 0x7bdc5c])); }
      // striped awning
      const n = Math.max(6, Math.round(s.L / 1.1)), aw = (s.L - .6) / n;
      for (let i = 0; i < n; i++) { const [px, pz] = s.at(-s.L / 2 + .3 + aw * (i + .5), 1.3); b.box(px, 3.7, pz, aw + .01, .08, 2.6, i % 2 ? 0xffffff : col, s.ry, -.32, 0, 0); }
      for (let i = 0; i < n; i++) { const [px, pz] = s.at(-s.L / 2 + .3 + aw * (i + .5), 2.55); b.box(px, 3.15, pz, aw + .01, .5, .06, i % 2 ? 0xffffff : col, s.ry, 0, 0, 0); }
      // café tables or crates outside
      for (const k of [-1, 1]) {
        const [px, pz] = s.at(k * (s.L / 4 + 1), 3.4);
        if (Math.random() < .65) {
          b.add('cyl', px, .9, pz, .7, .06, .7, 0xffffff); b.add('cyl', px, .45, pz, .07, .9, .07, 0x4a4658);
          for (const a of [0, Math.PI]) { const cx = px + Math.cos(a + s.ry) * 1.1, cz = pz + Math.sin(a + s.ry) * 1.1; b.box(cx, .5, cz, .5, .08, .5, 0x8a5a3c); b.box(cx + Math.cos(a + s.ry) * .25, .85, cz + Math.sin(a + s.ry) * .25, .06, .7, .5, 0x8a5a3c, s.ry + a + Math.PI / 2); for (const lx of [-.2, .2]) for (const lz of [-.2, .2]) b.box(cx + lx, .25, cz + lz, .05, .5, .05, 0x5b4f7a); }
          b.add('cyl', px, 1.9, pz, .05, 2, .05, 0xffffff); b.add('cone', px, 2.85, pz, 1.6, .55, 1.6, i2c(col), Math.PI / 4);
        } else for (let i = 0; i < 3; i++) { b.box(px + i * .3, .3 + i * .55, pz, .9, .5, .7, 0xc9935a); for (let j = 0; j < 3; j++) b.add('sph', px + i * .3 - .25 + j * .25, .62 + i * .55, pz, .14, .14, .14, pick([0xff4f4f, 0xffa53d, 0x7bdc5c, 0xffd23f])); }
      }
    }
  }
  rooftop(b, x, z, W, D, h);
}
const i2c = c => typeof c === 'string' ? new THREE.Color(c).getHex() : c;
// landmarks keep their own fronts; they get the same windows, bands and rooftops above the ground floor
export function landmarkDetail(b, g, x, z, w, d, h, wall) {
  const fh = 4.6, shutter = pick(SHUTTERS);
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const s = side(b, g, x, z, w, d, nx, nz), o = { wall, fh, b };
    s.box(0, .45, .06, s.L + .3, .9, .12, STONE); s.box(0, fh, .07, s.L + .12, .2, .2, TRIM); s.box(0, h - .35, .1, s.L + .3, .5, .22, shade(wall, 1.1));
    const cols = Math.max(2, Math.floor((s.L - 1.5) / 3.6)), step = (s.L - 1) / cols;
    for (let i = 0; i < cols; i++) { const u = -s.L / 2 + .5 + step * (i + .5); windowAt(s, u, fh + (h - fh) * .48, { wall, shutters: Math.random() < .5, shutter, open: true, b, ww: 1.3, wh: Math.min(2, (h - fh) * .5) }); }
  }
  rooftop(b, x, z, w, d, h);
}
