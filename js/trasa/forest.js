// Realistyczny las: gałęzie z atlasu zdjęć, zdjęciowa kora, bliskie drzewa 3D, dalekie jako impostory wypiekane przy starcie.
import * as THREE from '../../vendor/three.module.js';
import { hash2, rng, clamp, vnoise } from '../noise.js';
import { DAY, LAMP, lampG, lv } from './look.js';

const CELL = (x, y, w = 1, h = 1) => [x / 4 + 0.002, 1 - (y + h) / 4 + 0.002, (x + w) / 4 - 0.002, 1 - y / 4 - 0.002];   // u0 v0 u1 v1
const A = { frond: [CELL(0, 0, 2), CELL(2, 0, 2)], pine: [CELL(0, 1), CELL(1, 1)], birch: [CELL(2, 1), CELL(3, 1)], oak: [CELL(0, 2), CELL(1, 2)], bush: CELL(2, 2), fern: CELL(3, 2), grass: [0, 1, 2, 3].map((i) => CELL(i, 3)) };

class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  vert(p, n, u, v, c) { this.p.push(...p); this.n.push(...n); this.u.push(u, v); this.c.push(c, c, c); return this.p.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
  // rura po krzywej z tablicy [x,y,z,r]
  tube(P, seg, vs, us = 1, shade = 1) {
    const base = []; let L = 0; for (let k = 0; k < P.length; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(d, u).normalize(), t = new THREE.Vector3().crossVectors(s, d); if (k) L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]); base.push(this.p.length / 3); for (let j = 0; j <= seg; j++) { const w = (j / seg) * 6.28319, c = Math.cos(w), e = Math.sin(w), n = [s.x * c + t.x * e, s.y * c + t.y * e, s.z * c + t.z * e]; this.vert([P[k][0] + n[0] * P[k][3], P[k][1] + n[1] * P[k][3], P[k][2] + n[2] * P[k][3]], n, (j / seg) * us, L / vs, shade * (P[k][4] ?? 1)); } }
    for (let k = 0; k < P.length - 1; k++) for (let j = 0; j < seg; j++) { const a = base[k] + j, b = base[k + 1] + j; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  // karta listowia: pas z segmentami wzdłuż osi, normalne odchylone od środka korony
  card(o, dir, side, len, wid, uv, segs, bend, cen, ao, along = true) {
    const [u0, v0, u1, v1] = uv, b = []; const p = [...o], d = new THREE.Vector3(...dir).normalize(), s = new THREE.Vector3(...side).normalize();
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, n = new THREE.Vector3(p[0] - cen[0], (p[1] - cen[1]) * 0.8 + 0.5, p[2] - cen[2]).normalize(); const row = [];
      for (const q of [-1, 1]) { const N = [n.x + s.x * q * 0.25, n.y, n.z + s.z * q * 0.25], P = [p[0] + s.x * q * wid / 2, p[1] + s.y * q * wid / 2, p[2] + s.z * q * wid / 2]; const f = (q + 1) / 2; row.push(this.vert(P, N, along ? u0 + (u1 - u0) * t : u0 + (u1 - u0) * f, along ? v0 + (v1 - v0) * f : v0 + (v1 - v0) * t, ao * (along ? 0.72 + 0.4 * t : 1))); }
      b.push(row); for (let j = 0; j < 3; j++) p[j] += [d.x, d.y, d.z][j] * len / segs; d.y += bend / segs; d.normalize();
    }
    for (let k = 0; k < segs; k++) this.i.push(b[k][0], b[k][1], b[k + 1][1], b[k][0], b[k + 1][1], b[k + 1][0]);
  }
  blob(c, size, uv, cen, ao, R, planes = 3) { // skrzyżowane karty kępy
    const e = new THREE.Euler(R() * 3, R() * 6.3, R() * 3), m = new THREE.Matrix4().makeRotationFromEuler(e), ax = [[1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0]];
    for (let k = 0; k < planes; k++) { const a = new THREE.Vector3(...ax[k].slice(0, 3)).applyMatrix4(m), b = new THREE.Vector3(...ax[k].slice(3)).applyMatrix4(m); this.card([c[0] - a.x * size / 2, c[1] - a.y * size / 2, c[2] - a.z * size / 2], [a.x, a.y, a.z], [b.x, b.y, b.z], size, size, uv, 1, 0, cen, ao, true); }
  }
}
const bendTrunk = (h, r0, r1, n, lean, R, flare = 1.5) => { const P = []; let x = 0, z = 0; const a = R() * 6.28; for (let k = 0; k <= n; k++) { const t = k / n; x = Math.cos(a) * lean * t * t + Math.sin(t * 5 + a) * lean * 0.12; z = Math.sin(a) * lean * t * t + Math.cos(t * 4 + a) * lean * 0.12; P.push([x, t * h - (k ? 0 : 0.5), z, (r0 + (r1 - r0) * Math.pow(t, 0.85)) * (k === 0 ? flare : k === 1 ? 1.06 : 1)]); } return P; };
const at = (P, y, h) => { const t = clamp(y / h, 0, 1) * (P.length - 1), k = Math.min(P.length - 2, Math.floor(t)), f = t - k; return [0, 1, 2].map((j) => P[k][j] + (P[k + 1][j] - P[k][j]) * f); };

function spruce(seed, winter, lod) {
  const R = rng(seed), B = new Mesher(), F = new Mesher(), h = 17.5, P = bendTrunk(h, 0.21, 0.02, lod ? 4 : 7, 0.25, R); B.tube(P, lod ? 5 : 8, 1.6, 2);
  const n = lod ? 34 : 76; for (let k = 0; k < n; k++) {
    const t = Math.pow(k / (n - 1), 0.88), y = 0.9 + t * (h - 1.3), L = (3.05 * Math.pow(1 - t, 0.78) + 0.35) * (0.82 + R() * 0.32) * (t < 0.07 ? 0.72 : 1), a = k * 2.39996 + R() * 0.5, o = at(P, y, h), up = -0.34 + t * 0.95 + (R() - 0.5) * 0.16 - (winter ? 0.10 : 0);
    const d = [Math.cos(a), up, Math.sin(a)], s = [-Math.sin(a), 0, Math.cos(a)], cen = [o[0], y - 0.6, o[2]], uv = A.frond[k & 1], ao = 0.74 + 0.28 * t, w = L * 0.56 * (lod ? 1.25 : 1);
    F.card(o, d, [s[0], (R() - 0.5) * 0.5, s[2]], L, w, uv, lod ? 1 : 3, winter ? -0.10 : 0.34 - t * 0.4, cen, ao);
    if (!lod) { F.card([o[0], o[1] - 0.04, o[2]], d, [s[0] * 0.35, -0.94, s[2] * 0.35], L * 0.94, w * 0.62, uv, 2, 0.12, cen, ao * 0.86); }
  }
  F.card([P.at(-1)[0], h - 1.1, P.at(-1)[2]], [0, 1, 0], [1, 0, 0], 1.7, 0.7, A.frond[0], 1, 0, [0, h - 2, 0], 1); F.card([P.at(-1)[0], h - 1.1, P.at(-1)[2]], [0, 1, 0], [0, 0, 1], 1.7, 0.7, A.frond[1], 1, 0, [0, h - 2, 0], 1);
  return { bark: B.geo(), leaf: F.geo(), h: h + 0.8, w: 7.2 };
}
function pine(seed, lod) {
  const R = rng(seed), B = new Mesher(), F = new Mesher(), h = 17.5, P = bendTrunk(h, 0.235, 0.07, lod ? 4 : 8, 0.9, R); P.forEach((p, i) => { p[4] = 0.9 + 0.5 * (i / P.length); }); B.tube(P, lod ? 5 : 9, 1.5, 2);
  if (!lod) for (let k = 0; k < 7; k++) { const y = 5 + k * 1.05 + R(), o = at(P, y, h), a = R() * 6.28, L = 0.5 + R() * 1.3; B.tube([[...o, 0.035], [o[0] + Math.cos(a) * L, y + 0.1 - R() * 0.3, o[2] + Math.sin(a) * L, 0.012]], 4, 1, 1, 0.8); }
  const n = lod ? 9 : 15, cen = [P.at(-1)[0] * 0.8, h - 2.4, P.at(-1)[2] * 0.8]; for (let k = 0; k < n; k++) {
    const t = k / (n - 1), y = h - 6.4 + t * 6.2, o = at(P, y, h), a = k * 2.39996 + R(), L = (3.0 * Math.sqrt(1 - Math.pow(t * 0.92, 2)) + 0.4) * (0.75 + R() * 0.5), e = [o[0] + Math.cos(a) * L, y + 0.5 + R() * 0.9 + t * 0.5, o[2] + Math.sin(a) * L];
    B.tube([[...o, 0.075 * (1.2 - t * 0.6), 1.25], [(o[0] + e[0]) / 2, (o[1] + e[1]) / 2 - 0.12, (o[2] + e[2]) / 2, 0.045, 1.25], [...e, 0.015, 1.1]], lod ? 3 : 5, 1.2);
    const m = lod ? 2 : 5; for (let j = 0; j < m; j++) { const f = 0.45 + 0.6 * ((j + 0.5) / m), c = [o[0] + (e[0] - o[0]) * f + (R() - 0.5) * 1.1, o[1] + (e[1] - o[1]) * f + 0.15 + (R() - 0.5) * 0.6, o[2] + (e[2] - o[2]) * f + (R() - 0.5) * 1.1]; F.blob(c, (lod ? 2.5 : 1.75) * (0.8 + R() * 0.45), A.pine[(k + j) & 1], cen, 0.72 + 0.34 * clamp((c[1] - (h - 6)) / 6, 0, 1), R, lod ? 2 : 3); }
  }
  return { bark: B.geo(), leaf: F.geo(), h: h + 1.6, w: 9 };
}
function birch(seed, winter, lod) {
  const R = rng(seed), B = new Mesher(), F = new Mesher(), h = 15.5, P = bendTrunk(h, 0.145, 0.018, lod ? 4 : 8, 0.8, R, 1.35); B.tube(P, lod ? 5 : 8, 1.9, 1, 1.12);
  const n = lod ? 9 : 20, cen = [P.at(-1)[0] * 0.5, 9.6, P.at(-1)[2] * 0.5]; for (let k = 0; k < n; k++) {
    const t = k / (n - 1), y = 4.4 + t * (h - 5), o = at(P, y, h), a = k * 2.39996 + R() * 0.6, L = (2.5 * Math.sin(Math.min(1, 0.32 + t * 0.9) * 2.5) + 0.5) * (0.8 + R() * 0.4), e = [o[0] + Math.cos(a) * L, y + L * (0.85 - t * 0.2), o[2] + Math.sin(a) * L];
    if (winter) { const d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]], l = Math.hypot(...d), sd = [-Math.sin(a), 0, Math.cos(a)]; F.card(o, d, sd, l * 1.55, l * 1.35, A.birch[k & 1], 1, -0.25, cen, 1, false); F.card(o, d, [Math.cos(a) * 0.75, -0.65, Math.sin(a) * 0.75], l * 1.45, l * 1.2, A.birch[(k + 1) & 1], 1, -0.25, cen, 0.95, false); continue; }
    if (!lod) B.tube([[...o, 0.034], [(o[0] + e[0]) / 2, (o[1] + e[1]) / 2 + 0.15, (o[2] + e[2]) / 2, 0.02], [...e, 0.006]], 4, 1, 1, 0.55);
    const m = lod ? 2 : 4; for (let j = 0; j < m; j++) { const f = 0.4 + 0.65 * ((j + 0.5) / m), c = [o[0] + (e[0] - o[0]) * f + (R() - 0.5) * 0.9, o[1] + (e[1] - o[1]) * f - 0.35 * f + (R() - 0.5) * 0.5, o[2] + (e[2] - o[2]) * f + (R() - 0.5) * 0.9]; F.blob(c, (lod ? 2.5 : 1.75) * (0.8 + R() * 0.4), A.birch[(k + j) & 1], cen, 0.74 + 0.32 * clamp((c[1] - 4) / 10, 0, 1), R, lod ? 2 : 3); }
  }
  return { bark: B.geo(), leaf: F.geo(), h: h + 1.2, w: 7.2 };
}
function oak(seed, lod) {
  const R = rng(seed), B = new Mesher(), F = new Mesher(), h = 6.2, P = bendTrunk(h, 0.36, 0.2, lod ? 3 : 5, 0.35, R, 1.45); B.tube(P, lod ? 6 : 10, 2, 2);
  const cen = [0, 8.2, 0], top = P.at(-1), n = lod ? 6 : 11; for (let k = 0; k < n; k++) {
    const t = k / (n - 1), y = 3.6 + t * 2.6, o = at(P, y, h), a = k * 2.39996 + R() * 0.7, L = 3.4 * (0.75 + R() * 0.45) * (1 - t * 0.35), e = [o[0] + Math.cos(a) * L, y + 1.6 + t * 4.4 + R(), o[2] + Math.sin(a) * L], m1 = [(o[0] + e[0]) / 2 + (R() - 0.5) * 0.7, (o[1] + e[1]) / 2 + 0.3, (o[2] + e[2]) / 2 + (R() - 0.5) * 0.7];
    B.tube([[...o, 0.16], [...m1, 0.10], [...e, 0.03]], lod ? 4 : 6, 1.6);
    const m = lod ? 4 : 8; for (let j = 0; j < m; j++) { const f = 0.45 + 0.68 * ((j + R()) / m), c = [o[0] + (e[0] - o[0]) * f + (R() - 0.5) * 2.3, o[1] + (e[1] - o[1]) * f + (R() - 0.35) * 1.6, o[2] + (e[2] - o[2]) * f + (R() - 0.5) * 2.3]; F.blob(c, (lod ? 3.0 : 2.15) * (0.8 + R() * 0.4), A.oak[(k + j) & 1], cen, 0.66 + 0.4 * clamp((c[1] - 4) / 8, 0, 1), R, lod ? 2 : 3); }
  }
  return { bark: B.geo(), leaf: F.geo(), h: 13.6, w: 11 };
}
// saguaro: żebrowany pień i dwa, trzy ramiona zgięte w górę
function cactus(seed, lod) {
  const R = rng(seed), B = new Mesher(), h = 5.4, sg = lod ? 7 : 14, P = []; const dome = (o, r) => { for (const [a, b] of [[0.25, 0.94], [0.5, 0.74], [0.68, 0.42], [0.74, 0.04]]) P.push([o[0], o[1] + r * a * 1.5, o[2], r * b, 1.05]); };
  for (let k = 0; k <= 5; k++) P.push([Math.sin(k) * 0.02, (k / 5) * h - (k ? 0 : 0.4), Math.cos(k * 1.7) * 0.02, 0.215 + 0.05 * Math.sin((k / 5) * 2.6), 0.78 + k * 0.05]); dome(P.at(-1), 0.23); B.tube(P.slice(), sg, 1.4, 1);
  for (let k = 0; k < 3; k++) { const a = k * 2.3 + R() * 0.7, y = 1.9 + k * 0.62 + R() * 0.4, L = 0.62 + R() * 0.2, up = 1.0 + R() * 1.3, c = Math.cos(a), s = Math.sin(a), r = 0.145; P.length = 0; P.push([c * 0.12, y - 0.04, s * 0.12, r * 0.85, 0.8], [c * L * 0.62, y + 0.02, s * L * 0.62, r, 0.8], [c * L * 0.93, y + 0.18, s * L * 0.93, r, 0.86], [c * L, y + 0.5, s * L, r, 0.92], [c * L, y + 0.5 + up, s * L, r * 0.95, 1.05]); dome(P.at(-1), r); B.tube(P, sg - 4 > 5 ? sg - 4 : 6, 1.4, 1); }
  return { bark: B.geo(), leaf: null };
}
// akacja: krótki pień i płaski parasol korony
function acacia(seed, lod) {
  const R = rng(seed), B = new Mesher(), F = new Mesher(), h = 2.6, P = bendTrunk(h, 0.17, 0.12, lod ? 3 : 5, 0.5, R, 1.4); B.tube(P, lod ? 5 : 8, 1.6, 1); const cen = [0, 2.2, 0], n = lod ? 6 : 10;
  for (let k = 0; k < n; k++) { const a = k * 2.39996 + R() * 0.6, L = 1.3 + Math.sqrt(k / n) * 2.1, o = at(P, h * (0.7 + 0.3 * R()), h), e = [o[0] + Math.cos(a) * L, 4.3 + R() * 0.5 - L * 0.06, o[2] + Math.sin(a) * L]; B.tube([[...o, 0.085], [o[0] + Math.cos(a) * L * 0.42, o[1] + 0.95, o[2] + Math.sin(a) * L * 0.42, 0.055], [...e, 0.018]], lod ? 3 : 5, 1.4);
    const m = lod ? 3 : 6; for (let j = 0; j < m; j++) { const f = 0.55 + 0.6 * ((j + R()) / m), c = [o[0] + (e[0] - o[0]) * f + (R() - 0.5) * 1.2, 4.35 + (R() - 0.5) * 0.45, o[2] + (e[2] - o[2]) * f + (R() - 0.5) * 1.2], q = R() * 3.14; F.card([c[0] - Math.cos(q) * 0.85, c[1], c[2] - Math.sin(q) * 0.85], [Math.cos(q), 0.10, Math.sin(q)], [-Math.sin(q), (R() - 0.5) * 0.5, Math.cos(q)], 1.7, 1.5, A.oak[(k + j) & 1], 1, -0.1, cen, 0.8 + R() * 0.25); F.blob(c, 1.0 + R() * 0.35, A.oak[j & 1], cen, 0.72 + R() * 0.3, R, 2); } }
  return { bark: B.geo(), leaf: F.geo() };
}
// skórka kaktusa: żebra z rzędami cierni, rysowana raz
function cactusSkin() {
  const mk = (fn, srgb) => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), d = x.createImageData(256, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 256; i++) { const q = fn(i, j); d.data.set([...q, 255], (j * 256 + i) * 4); } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const rib = (i) => ((i / 256) * 14) % 1, top = (i) => 0.5 - 0.5 * Math.cos(rib(i) * 6.28319);
  return { c: mk((i, j) => { const t = top(i), s = Math.abs(rib(i) - 0.5) < 0.09 && j % 13 < 4 ? 1 : 0, k = (0.42 + 0.58 * t) * (0.88 + hash2(i >> 1, j >> 1, 4) * 0.2); return s ? [206, 190, 142] : [104 * k, 128 * k, 72 * k]; }, true), n: mk((i) => [128 - Math.sin(rib(i) * 6.28319) * 96, 128, 200], false) };
}
function bush(winter) { const R = rng(9), F = new Mesher(), cen = [0, -0.2, 0]; for (let k = 0; k < 7; k++) { const a = k * 2.4, r = k ? 0.55 : 0; F.blob([Math.cos(a) * r, 0.55 + R() * 0.35, Math.sin(a) * r], 1.25 + R() * 0.35, winter ? A.fern : A.bush, cen, 0.7 + R() * 0.35, R, 2); } return { leaf: F.geo() }; }
function fernG() { const F = new Mesher(), R = rng(4); for (let k = 0; k < 4; k++) { const a = (k / 4) * 3.1416 + R() * 0.3; F.card([0, -0.06, 0], [Math.cos(a + 1.57) * 0.12, 1, Math.sin(a + 1.57) * 0.12], [Math.cos(a), 0, Math.sin(a)], 0.85, 1.15, A.fern, 1, 0, [0, -1.5, 0], 0.95, false); } return { leaf: F.geo() }; }
function rockG(seed) { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, R = rng(seed), pl = []; for (let k = 0; k < 13; k++) { const v = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); pl.push([v, 0.66 + R() * 0.3]); } const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let k = 1; for (const [n, d] of pl) { const q = v.dot(n); if (q > 1e-3) k = Math.min(k, d / q); } const j = 1 + (hash2(Math.round(v.x * 5), Math.round(v.y * 5) * 31 + Math.round(v.z * 5), 3) - 0.5) * 0.05; v.multiplyScalar(k * j); p.setXYZ(i, v.x, v.y * 0.72 + 0.22, v.z * 0.86); } g.computeVertexNormals(); return g; }

export class Forest {
  constructor(renderer, T, L, lists, tex, uniforms) {
    const W = T.winter, D = this.D = T.desert; if (D) tex.bark.pine = cactusSkin(); this.T = T; this.L = L; this.W = W; this.lists = lists; this.group = new THREE.Group(); this.last = null; this.near = 62; this.sets = []; this.tex = tex;
    const leaf = this.leafMat = this.leafMaterial(uniforms, 1), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.leaf, alphaTest: 0.42, side: THREE.DoubleSide }); this.depth = depth;
    const G = D ? [cactus(4, 0), null, null, acacia(7, 0)] : W ? [null, spruce(3, true, 0), birch(5, true, 0), null] : [pine(2, 0), spruce(3, false, 0), birch(5, false, 0), oak(7, 0)], bk = ['pine', 'spruce', 'birch', 'oak'];
    for (const g of G) if (g) { const p = (g.leaf || g.bark).attributes.position; let h = 0, w = 0; for (let i = 0; i < p.count; i++) { h = Math.max(h, p.getY(i)); w = Math.max(w, Math.hypot(p.getX(i), p.getZ(i))); } g.h = h + 0.15; g.w = w * 2 * 0.96; }
    this.kinds = G; this.barkMat = {};
    G.forEach((g, t) => { if (!g) { this.sets.push(null); return; } const b = tex.bark[bk[t]], bm = new THREE.MeshStandardMaterial({ map: b.c, normalMap: b.n, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.95, vertexColors: true, color: t === 0 ? (D ? '#ffffff' : '#a98b78') : t === 1 ? '#8d8078' : '#ffffff' }); this.near3(bm, uniforms); this.barkMat[t] = bm; this.sets.push(this.make(g, bm, leaf, depth, lists[t], W ? 0.12 : 0, t)); });
    this.bake(renderer, G);
    this.far = this.impostors(lists, uniforms); this.group.add(this.far);
    // podszyt: krzaki, paprocie, głazy
    const u = W ? null : this.make({ leaf: bush(false).leaf }, null, leaf, depth, lists[4], 0, 4, 420, 70); this.sets.push(u);
    const rm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }); rm.onBeforeCompile = (s) => { s.uniforms.uAlb = { value: tex.albedo }; s.uniforms.uNrm = { value: tex.normal }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP; varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRP=(instanceMatrix*vec4(position,1.)).xyz; vRN=normalize(mat3(instanceMatrix)*normal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uAlb,uNrm; varying vec3 vRP; varying vec3 vRN;').replace('#include <color_fragment>', `vec3 bw=pow(abs(vRN),vec3(4.)); bw/=bw.x+bw.y+bw.z; vec3 q=vRP/2.2; vec3 rc=texture(uAlb,vec3(q.zy,3.)).rgb*bw.x+texture(uAlb,vec3(q.xz,3.)).rgb*bw.y+texture(uAlb,vec3(q.xy,3.)).rgb*bw.z; ${D ? 'rc*=vec3(1.95,1.12,.68)*(.82+.30*sin(vRP.y*7.+sin(vRP.x*1.3)*.8)*step(.0,1.)); rc=mix(rc,vec3(.50,.33,.18),smoothstep(.72,.98,vRN.y)*.55);' : W ? 'rc=mix(rc,vec3(.80,.84,.90),smoothstep(.35,.62,vRN.y+(rc.r-.2)*.8));' : 'rc=mix(rc*1.25,vec3(.07,.10,.025),smoothstep(.45,.95,vRN.y+(rc.r-.2))*.75);'} diffuseColor.rgb*=rc;`); };
    this.rockMat = rm; this.sets.push(this.make({ bark: rockG(3) }, rm, null, null, lists[5], 0, 5, 260, 130));
  }
  // rozpływanie koron tuż przy kamerze + kołysanie
  near3(m, uniforms) { m.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT; this.sway(s, 0); this.fade(s); }; }
  sway(s, leaf) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        { float hh=max(0.,position.y-1.); float ph=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23; transformed.xz+=vec2(sin(uT*1.0+ph),cos(uT*.83+ph))*hh*hh*.00055; ${leaf ? 'float q=position.x*1.7+position.z*2.1+position.y*1.3+ph; transformed+=vec3(sin(uT*2.7+q),sin(uT*3.3+q*1.3)*.6,cos(uT*2.4+q))*.028*min(1.,hh*.3);' : ''} }
      #endif`); }
  fade(s) { s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n { float nd=length(vViewPosition); if(nd<5.5){ float dd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(dd>smoothstep(1.6,5.5,nd)) discard; } }'); }
  leafMaterial(uniforms) {
    const m = new THREE.MeshLambertMaterial({ map: this.tex.leaf, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true }), L = this.L, W = this.W;
    m.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT; this.sway(s, 1); this.fade(s); leafLight(s, L, W); solid(s, uniforms.uCut); };
    return m;
  }
  make(g, bm, lm, dm, list, sink, t, cap = 340, lim = 0) {
    const n = list.length; if (!n) return null; const N = Math.min(n, cap), im = new THREE.InstancedBufferAttribute(new Float32Array(N * 16), 16), ic = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); im.setUsage(THREE.DynamicDrawUsage); ic.setUsage(THREE.DynamicDrawUsage); const ms = [];
    for (const [geo, mat, d] of [[g.bark, bm, null], [g.leaf, lm, dm]]) { if (!geo) continue; const m = new THREE.InstancedMesh(geo, mat, N); m.instanceMatrix = im; m.instanceColor = ic; m.frustumCulled = false; m.count = 0; m.castShadow = m.receiveShadow = true; if (d) m.customDepthMaterial = d; this.group.add(m); ms.push(m); }
    const M = new Float32Array(n * 16), C = new Float32Array(n * 3), o = new THREE.Object3D(); list.forEach((q, i) => { this.place(o, q, i, t); M.set(o.matrix.elements, i * 16); const k = 0.82 + hash2(i, t, 8) * 0.34, w = hash2(i, t, 9); C[i * 3] = k * (0.94 + w * 0.16); C[i * 3 + 1] = k; C[i * 3 + 2] = k * (1.05 - w * 0.16); if (this.D && t > 2 && t < 5) { C[i * 3] *= t === 4 ? 1.75 : 1.25; C[i * 3 + 1] *= t === 4 ? 1.22 : 1.0; C[i * 3 + 2] *= t === 4 ? 0.72 : 0.62; } if (this.W && t === 2) { C[i * 3] *= 0.70; C[i * 3 + 1] *= 0.80; C[i * 3 + 2] *= 0.95; } });
    return { ms, im, ic, M, C, n, N, l: list, lim };
  }
  place(o, q, i, t) { const big = t < 4; o.position.set(q.x, q.y - (t === 5 ? 0.15 : 0.08), q.z); o.rotation.set(big ? (q.v - 0.5) * 0.06 : 0, q.r, big ? (hash2(i, t, 5) - 0.5) * 0.06 : 0); const s = q.sc, h = big ? 0.86 + hash2(i, t, 6) * 0.3 : 1; o.scale.set(s * (0.92 + q.v * 0.2), s * h, s * (0.92 + q.v * 0.2)); o.updateMatrix(); }

  // --- wypiek impostorów: 8 kierunków × gatunki ---
  bake(r, G) {
    const N = 2048, cw = 256, ch = 512, mk = (srgb) => new THREE.WebGLRenderTarget(N, N, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4, samples: 0 });
    this.rtC = mk(); this.rtN = mk(); const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 100), sc = new THREE.Scene(), W = this.W;
    const flat = (map, n) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, K: { value: new THREE.Vector3(1, 1, 1) } }, vertexShader: 'varying vec2 u; varying vec3 n; varying vec3 c; varying vec3 P; attribute vec3 color; void main(){ u=uv; n=normal; c=color; P=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D map; uniform vec3 K; varying vec2 u; varying vec3 n; varying vec3 c; varying vec3 P; void main(){ vec4 t=texture2D(map,u); if(t.a<.42) discard; float cn=sin(P.x*2.9+sin(P.y*2.3+P.z)*1.4)*sin(P.y*3.3+sin(P.z*2.6)*1.3)*sin(P.z*3.1+sin(P.x*2.2+P.y)*1.5); float ck=clamp(.92+cn*.62,.42,1.5); if(K.x>.999) t.rgb*=ck; ${n ? 'gl_FragColor=vec4(normalize(n)*.5+.5,1.);' : 'gl_FragColor=vec4(sqrt(t.rgb*K*c),1.);'} }` });
    const none = new THREE.BufferGeometry(), bk = ['pine', 'spruce', 'birch', 'oak'], tint = [[0.36, 0.265, 0.20], [0.27, 0.22, 0.19], [1, 1, 1], [1, 1, 1]], old = r.getRenderTarget(), oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(), sa = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const ac = r.autoClear; r.autoClear = false;
    for (const nm of [0, 1]) { const rt = nm ? this.rtN : this.rtC; r.setClearColor(nm ? new THREE.Color(0.5, 0.8, 0.5) : W ? new THREE.Color(0.42, 0.47, 0.5) : this.D ? new THREE.Color(0.32, 0.33, 0.19) : new THREE.Color(0.25, 0.31, 0.15), 0); rt.scissorTest = false; rt.viewport.set(0, 0, N, N); r.setRenderTarget(rt); r.clear();
      G.forEach((g, t) => { if (!g) return; const a = new THREE.Mesh(g.bark, flat(this.tex.bark[bk[t]].c, nm)), b = new THREE.Mesh(g.leaf || none, flat(this.tex.leaf, nm)); a.material.uniforms.K.value.set(...(this.D ? [0.995, 1, 1] : tint[t])); if (this.D) b.material.uniforms.K.value.set(1.25, 1, 0.62); if (W && t === 2) b.material.uniforms.K.value.set(0.62, 0.74, 0.92); a.frustumCulled = b.frustumCulled = false; sc.add(a, b); cam.left = -g.w / 2; cam.right = g.w / 2; cam.bottom = 0; cam.top = g.h; cam.updateProjectionMatrix();
        for (let k = 0; k < 8; k++) { const q = (k / 8) * 6.28319; cam.position.set(Math.sin(q) * 40, 0, Math.cos(q) * 40); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); rt.viewport.set(k * cw, t * ch, cw, ch); rt.scissor.set(k * cw, t * ch, cw, ch); rt.scissorTest = true; r.setRenderTarget(rt); r.render(sc, cam); }
        sc.remove(a, b); a.material.dispose(); b.material.dispose(); }); rt.scissorTest = false; }
    r.setRenderTarget(old); r.setClearColor(oc, oa); r.shadowMap.autoUpdate = sa; r.autoClear = ac;
  }
  // drzewa w kaflach 480 m: kafle poza kadrem nie trafiają do karty graficznej, więc długi odcinek kosztuje tyle co krótki
  impostors(lists, uniforms) {
    const G = this.kinds, S = 480, tiles = new Map(), L = this.L, W = this.W;
    lists.forEach((l, t) => { if (t > 3 || !G[t]) return; l.forEach((q, j) => { const key = Math.floor(q.x / S) + ',' + Math.floor(q.z / S); let c = tiles.get(key); if (!c) tiles.set(key, (c = { a: [], b: [], y0: 1e9, y1: -1e9, x: (Math.floor(q.x / S) + 0.5) * S, z: (Math.floor(q.z / S) + 0.5) * S })); const h = 0.86 + hash2(j, t, 6) * 0.3, k = 0.82 + hash2(j, t, 8) * 0.34; c.a.push(q.x, q.y - 0.12, q.z, q.r); c.b.push(G[t].w * q.sc * (0.92 + q.v * 0.2), G[t].h * q.sc * h, t, k); c.y0 = Math.min(c.y0, q.y); c.y1 = Math.max(c.y1, q.y + 24); }); });
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { uC: { value: this.rtC.texture }, uNm: { value: this.rtN.texture }, uCam: { value: new THREE.Vector3() }, uNear: { value: this.near }, uCut: uniforms.uCut, uDay: { value: DAY }, uLamp: { value: LAMP } },
      vertexShader: `attribute vec4 aP,aQ; uniform vec3 uCam; uniform float uNear; varying vec2 vU; varying float vR,vK,vH; varying vec3 vFogP; ${L.live ? lampG + 'varying vec3 vLm;' : ''}
        void main(){ vec3 d=cameraPosition-aP.xyz; vec2 c=normalize(d.xz); float dn=length(uCam.xz-aP.xz); float hide=step(dn,uNear); vec3 r=vec3(c.y,0.,-c.x); float ang=atan(c.x,c.y)-aP.w; float k=mod(floor(ang/6.2831853*8.+.5),8.); vR=aP.w; vK=aQ.w; vH=position.y;
          vec3 p=aP.xyz+r*position.x*aQ.x+vec3(0.,position.y*aQ.y,0.); vU=vec2((k+clamp(position.x+.5,.01,.99))/8.,(aQ.z+clamp(position.y,.004,.996))/4.); vec4 mv=viewMatrix*vec4(p,1.); vFogP=mv.xyz; ${L.live ? 'vLm=lampAt(aP.xz).rgb*uDay[0].w*1.3;' : ''} gl_Position=projectionMatrix*mv; if(hide>.5) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `uniform sampler2D uC,uNm; uniform float uCut; varying vec2 vU; varying float vR,vK,vH; ${L.live ? 'varying vec3 vLm;' : ''}
        #define USE_FOG
        ${THREE.ShaderChunk.fog_pars_fragment}
        #define SH ${W ? '.80' : '.50'}
        void main(){ vec4 t=texture2D(uC,vU); vec2 dx=dFdx(vU*2048.),dy=dFdy(vU*2048.); float lod=.5*log2(max(dot(dx,dx),dot(dy,dy))); float a=t.a*(1.+max(0.,lod)*.22); a=clamp((a-.45)/max(fwidth(a),.08)+.5,0.,1.); if(a<uCut) discard;
          vec3 al=t.rgb*t.rgb/max(t.a*t.a,.2); vec3 n=texture2D(uNm,vU).rgb*2.-1.; float s=sin(vR),c=cos(vR); n=normalize(vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c)); vec3 S=${lv(L, 'sun')}; vec3 v=normalize((vec4(vFogP,0.)*viewMatrix).xyz);
          float nl=dot(n,S); float sh=mix(.12,1.,smoothstep(.15,.85,vH))*SH; float dif=max(0.,nl*.88+.12)*.318; float tr=pow(max(0.,dot(v,S)),3.)*.16+max(0.,-nl)*.05; vec3 amb=mix(${lv(L, 'ambBot')},${lv(L, 'ambTop')},n.y*.5+.5)*mix(.45,${W ? '1.05' : '.95'},vH);
          vec3 col=al*vK*(${lv(L, 'sunRGB')}*(dif+tr${W ? '*.3' : ''})*sh+amb${L.live ? '+vLm*(1.15-.75*vH)' : ''}); gl_FragColor=vec4(airLight(col,vFogP),uCut>.2?1.:a); }` });
    const o = new THREE.Group(); o.material = m;
    for (const c of tiles.values()) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(c.a), 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(c.b), 4)); g.instanceCount = c.a.length / 4; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.x, (c.y0 + c.y1) / 2, c.z), Math.hypot(S * 0.71 + 6, (c.y1 - c.y0) / 2)); const q = new THREE.Mesh(g, m); q.matrixAutoUpdate = false; o.add(q); }
    return o;
  }
  // cień całego lasu rzucony na grunt, wypiekany raz do tekstury mapy
  bakeShadow(r, field, size = 4096, keep = false) {
    const lists = this.lists, G = this.kinds, F = field.userData; let n = 0; lists.forEach((l, t) => { if (t < 4 && G[t]) n += l.length; }); const a = new Float32Array(n * 4), b = new Float32Array(n * 2); let i = 0; lists.forEach((l, t) => { if (t > 3 || !G[t]) return; l.forEach((q, j) => { a.set([q.x, q.z, G[t].w * q.sc, G[t].h * q.sc * (0.86 + hash2(j, t, 6) * 0.3)], i * 4); b.set([t, q.r], i * 2); i++; }); });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { uS: { value: sunRay(this.L.sun) }, uC: { value: this.rtC.texture }, uM: { value: F.min }, uZ: { value: F.size } },
      vertexShader: `attribute vec4 aP; attribute vec2 aQ; uniform vec2 uM,uZ; uniform vec3 uS; varying vec2 u; varying float h; void main(){ vec2 d=uS.xy, r=vec2(d.y,-d.x); vec2 p=aP.xy+r*position.x*aP.z+d*position.y*aP.w*uS.z; float an=atan(-d.x,-d.y)-aQ.y; float k=mod(floor(an/6.2831853*8.+.5),8.); u=vec2((k+clamp(position.x+.5,.01,.99))/8.,(aQ.x+position.y)/4.); h=position.y; gl_Position=vec4((p-uM)/uZ*2.-1.,0.,1.); }`,
      fragmentShader: 'uniform sampler2D uC; varying vec2 u; varying float h; void main(){ float a=texture2D(uC,u).a; float s=1.-min(1.,a*1.35)*.86; gl_FragColor=vec4(s,s,s,1.); }' });
    const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RedFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: 4 }), sc = new THREE.Scene(), o = new THREE.Mesh(g, m), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); o.frustumCulled = false; sc.add(o);
    const oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(); r.setClearColor(0xffffff, 1); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); r.setRenderTarget(null); r.setClearColor(oc, oa); if (keep) this.shade = { g, m, n, a, b }; else { g.dispose(); m.dispose(); } this.rtS = rt; return rt.texture;
  }
  update(cam, force) {
    const p = cam.position, d = cam.getWorldDirection(this._d ||= new THREE.Vector3()); if (!force && this.last && Math.hypot(p.x - this.last[0], p.z - this.last[1]) < 4 && d.x * this.last[2] + d.z * this.last[3] > 0.997) return;
    const dl = Math.hypot(d.x, d.z) || 1, fx = d.x / dl, fz = d.z / dl; this.last = [p.x, p.z, fx, fz]; const half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.aspect)) + 0.26, cs = Math.cos(Math.min(1.5, half)); let total = 0; this.far.material.uniforms.uCam.value.copy(p); this.far.material.uniforms.uNear.value = this.near;
    for (const s of this.sets) { if (!s) continue; const lim = s.lim || this.near; let a = 0; const m = s.im.array, c = s.ic.array;
      for (let i = 0; i < s.n && a < s.N; i++) { const o = s.l[i], dx = o.x - p.x, dz = o.z - p.z; if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue; const dd = dx * dx + dz * dz; if (dd > lim * lim) continue; const q = Math.sqrt(dd); if (q > (s.lim ? 14 : 34) && (dx * fx + dz * fz) / q < cs) continue; m.set(s.M.subarray(i * 16, i * 16 + 16), a * 16); c.set(s.C.subarray(i * 3, i * 3 + 3), a * 3); a++; }
      for (const k of s.ms) { k.count = a; k.visible = a > 0; } total += a; s.im.clearUpdateRanges(); s.ic.clearUpdateRanges(); s.im.addUpdateRange(0, a * 16); s.ic.addUpdateRange(0, a * 3); s.im.needsUpdate = s.ic.needsUpdate = true; }
    this.total = total;
  }
  dispose() { this.rtC.dispose(); this.rtN.dispose(); this.rtS?.dispose(); this.shade?.g.dispose(); this.shade?.m.dispose(); this.depth.dispose(); for (const g of this.kinds) if (g) { g.bark.dispose(); g.leaf?.dispose(); } }
}
// światło przechodzące przez liście i kompensacja alfy w mipmapach
// Bez MSAA przezroczystość liścia nie zamienia się w pokrycie próbek, a w obrazie zostawałaby udawana maska własnego auta: listek albo jest, albo go nie ma
const solid = (s, uCut) => { s.uniforms.uCut = uCut; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCut;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n if(uCut>.2){ if(diffuseColor.a<.5) discard; diffuseColor.a=1.; }'); };
// kierunek cienia na płaskim gruncie i jego długość na metr wysokości
export const sunRay = (S, v = new THREE.Vector3()) => { const l = Math.hypot(S[0], S[2]) || 1e-6; return v.set(-S[0] / l, -S[2] / l, l / S[1]); };
export function leafLight(s, L, W, far = false) {
  s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n { vec2 dx=dFdx(vMapUv*2048.),dy=dFdy(vMapUv*2048.); diffuseColor.a*=1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.13; }${far ? '' : `\n { vec3 P=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz; float cn=sin(P.x*2.9+sin(P.y*2.3+P.z)*1.4)*sin(P.y*3.3+sin(P.z*2.6)*1.3)*sin(P.z*3.1+sin(P.x*2.2+P.y)*1.5); float ck=clamp(.92+cn*.62,.42,1.5); diffuseColor.rgb*=ck; }`}`)
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n { vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); normal=normalize(vNormal); fn*=sign(dot(fn,normal)+1e-4); normal=normalize(normal+fn*.55); nonPerturbedNormal=normal; }')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 Lv=directLight.direction, V=normalize(vViewPosition); float b=max(0.,-dot(normal,Lv))*.35+pow(max(0.,dot(-V,Lv)),4.)*.9; reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*${W ? 'vec3(.9,.95,1.)*.12' : 'vec3(1.05,1.15,.45)*.44'}*b; reflectedLight.indirectDiffuse*=${W ? '1.10' : '1.55'}; }`);
}

// ---------- trawa w stałych komórkach wokół kamery ----------
// komórki wypełniane wokół kamery; wspólne dla trawy i kamieni. Do karty graficznej trafiają tylko istniejące źdźbła i kamienie
// z komórek w polu widzenia, od najbliższej, więc puste miejsca nic nie kosztują.
class Cells {
  attrs() { return [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3]]; }
  setup() { this.src = this.attrs().map(([at]) => new Float32Array(at.array.length)); for (const [at] of this.attrs()) at.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; }
  // gęstość 0..1 dla poziomów jakości
  density(d) { const K = Math.round(this.K0 * d); if (K === this.K) return; this.K = K; const n = (2 * this.R + 1) ** 2; this.mesh.count = 0; this.mesh.visible = K > 0; this.cells.clear(); this.free = []; for (let i = n - 1; i >= 0; i--) this.free.push(i); this.cx = undefined; this.queue = []; this.dirty = true; }
  update(cam, dir, all) {
    if (!this.K) return; const { S, R } = this, p = cam.position, f = (R - 1) * S * 0.42, x = Math.floor((p.x + dir.x * f) / S), z = Math.floor((p.z + dir.z * f) / S);
    if (x !== this.cx || z !== this.cz) { this.cx = x; this.cz = z; for (const [k, c] of this.cells) if (Math.abs(c[0] - x) > R || Math.abs(c[1] - z) > R) { this.free.push(c[2]); this.cells.delete(k); this.dirty = true; } this.queue = []; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (!this.cells.has((x + a) + ',' + (z + b))) this.queue.push([x + a, z + b, a * a + b * b]); this.queue.sort((p, q) => p[2] - q[2]); }
    let n = all ? 999 : 4; while (this.queue.length && n--) { const [a, b] = this.queue.shift(), s = this.free.pop(); if (s === undefined) break; this.cells.set(a + ',' + b, [a, b, s, this.fill(a, b, s)]); this.dirty = true; }
    const l = Math.hypot(dir.x, dir.z) || 1, hx = dir.x / l, hz = dir.z / l, L = this.seen; if (all || this.dirty || !L || hx * L[2] + hz * L[3] < 0.9986 || Math.hypot(p.x - L[0], p.z - L[1]) > 1.5) this.pack(cam, p, hx, hz);
  }
  // stożek widzenia z zapasem na obrót i ruch między przebudowami
  pack(cam, p, hx, hz) {
    const { S, K } = this, A = this.attrs(), rad = S * 0.72 + 3, half = Math.min(1.5, Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + 0.14), sn = Math.sin(half), cs = Math.cos(half), see = []; this.seen = [p.x, p.z, hx, hz]; this.dirty = false;
    for (const c of this.cells.values()) { if (!c[3]) continue; const dx = (c[0] + 0.5) * S - p.x, dz = (c[1] + 0.5) * S - p.z, f = dx * hx + dz * hz, r = Math.abs(dx * hz - dz * hx), d = dx * dx + dz * dz; if (d > rad * rad && r * cs - f * sn > rad) continue; see.push([d, c]); }
    see.sort((a, b) => a[0] - b[0]); let n = 0; for (const [, c] of see) { A.forEach(([at, w], i) => { at.array.set(this.src[i].subarray(c[2] * K * w, (c[2] * K + c[3]) * w), n * w); }); n += c[3]; }
    this.mesh.count = n; this.mesh.visible = n > 0; for (const [at, w] of A) { at.clearUpdateRanges(); at.addUpdateRange(0, n * w); at.needsUpdate = true; }
  }
}
// luźne kamienie na poboczu i w wałach między koleinami (zimą bryły śniegu)
export class Stones extends Cells {
  constructor(T, L, tex, uniforms, field) {
    super(); this.T = T; this.S = 6; this.R = 4; this.K = this.K0 = T.winter ? 34 : T.desert ? 80 : 64; this.cells = new Map(); this.free = []; this.P = {}; this.o = new THREE.Object3D(); this.queue = []; const n = (2 * this.R + 1) ** 2, N = n * this.K; for (let i = n - 1; i >= 0; i--) this.free.push(i);
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.34 * hash2(Math.round(x * 50), Math.round(y * 50) * 7 + Math.round(z * 50), 3); p.setXYZ(i, x * k, y * k * 0.72, z * k); } g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: T.winter ? 0.8 : 0.9 }), W = T.winter; m.defines = { ...m.defines, FARSH: 1 };
    m.onBeforeCompile = (s) => { s.uniforms.uFarSh = uniforms.uFarSh; s.uniforms.uShN = uniforms.uShN; s.uniforms.uMin = { value: field.userData.min }; s.uniforms.uSize = { value: field.userData.size }; s.uniforms.uAlb = { value: tex.albedo };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uMin,uSize; varying vec2 vFS; varying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec3 ip=instanceMatrix[3].xyz; vFS=(ip.xz-uMin)/uSize; vOP=position; transformed*=smoothstep(27.,17.,length(ip.xz-cameraPosition.xz))*.999+.001; }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uAlb; uniform sampler2D uFarSh; varying vec2 vFS; varying vec3 vOP; uniform float uShN; float farSh=1.;').replace('#include <color_fragment>', `#include <color_fragment>\n farSh=texture2D(uFarSh,vFS).r; { vec3 t=texture(uAlb,vec3(vOP.xz*.21+vOP.y*.13+vFS*400.,${W ? '1.' : '3.'})).rgb; diffuseColor.rgb*=t*${W ? '1.02' : '2.0'}*smoothstep(-.75,.35,vOP.y); }`); };
    this.mesh = new THREE.InstancedMesh(g, m, N); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.setup();
  }
  fill(cx, cz, slot) {
    const { T, P, o, S, K } = this, [A, C] = this.src, W = T.winter; let n = 0;
    for (let k = 0; k < K; k++) { const a = slot * K + n, X = (cx + hash2(cx * 53 + k, cz, 16)) * S, Z = (cz + hash2(cx, cz * 61 + k, 17)) * S, r = hash2(cx * 41 + k, cz * 23, 18), q = T.project(X, Z, P); let ok = q.i >= 0; if (ok) { const ad = Math.abs(q.d), e = ad - q.w, w = Math.exp(-((e + 0.75) ** 2) * 1.6) + Math.exp(-(ad ** 2) * 5) * 0.35 + (e < 0 ? 0.10 : 0.16 * Math.exp(-e * 0.4)); ok = r < w && q.surf !== 1 && !(q.surf === 2 && !W) && q.surf < 4; }
      if (!ok) continue; const h = hash2(k, cx * 13 + cz, 19), e = Math.abs(P.d) - P.w, s = (0.010 + 0.034 * h * h * h + (e > -0.4 ? 0.045 * Math.pow(hash2(k, cz * 7 + cx, 20), 6) : 0)) * (W ? 1.35 : 1); o.position.set(X, T.heightAt(X, Z) + s * 0.22, Z); o.rotation.set(h * 0.7, r * 60, 0); o.scale.set(s * (0.8 + r * 0.7), s, s); o.updateMatrix(); o.matrix.toArray(A, a * 16); const c = W ? 0.95 + h * 0.1 : 0.72 + ((h * 37) % 1) * 0.62; C[a * 3] = c * (W ? 1 : 1.03); C[a * 3 + 1] = c; C[a * 3 + 2] = c * (W ? 1.03 : 0.93); if (T.desert) { C[a * 3] *= 1.6; C[a * 3 + 2] *= 0.7; } n++; }
    return n;
  }
}
export class Grass extends Cells {
  constructor(T, L, tex, uniforms, field) {
    super(); this.T = T; this.S = 7; this.R = T.winter ? 5 : 6; this.K = this.K0 = T.winter ? 26 : T.desert ? 40 : 128; this.cells = new Map(); this.free = []; this.P = {}; this.o = new THREE.Object3D(); const R = rng(3), M = new Mesher();
    for (let k = 0; k < 3; k++) { const a = (k / 3) * 3.1416 + 0.3; M.card([0, -0.05, 0], [Math.cos(a + 1.57) * 0.10, 1, Math.sin(a + 1.57) * 0.10], [Math.cos(a), 0, Math.sin(a)], 0.62, 0.86, [0, 0, 1, 1], 1, 0, [0, -3, 0], 1, false); }
    const g = M.geo(), c = g.attributes.color, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < c.count; i++) { const k = 0.48 + 0.62 * clamp(p.getY(i) / 0.5, 0, 1); c.setXYZ(i, k, k, k); n.setXYZ(i, n.getX(i) * 0.25, 1, n.getZ(i) * 0.25); }
    const slots = (2 * this.R + 1) ** 2, N = slots * this.K; for (let i = slots - 1; i >= 0; i--) this.free.push(i); g.setAttribute('aV', new THREE.InstancedBufferAttribute(this.av = new Float32Array(N), 1));
    const m = new THREE.MeshLambertMaterial({ map: tex.leaf, alphaTest: 0.34, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true }), far = ((this.R - 0.3) * this.S).toFixed(1), dead = T.winter;
    m.defines = { ...m.defines, FARSH: 1 };
    m.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT; s.uniforms.uFarSh = uniforms.uFarSh; s.uniforms.uShN = uniforms.uShN; s.uniforms.uMin = { value: field.userData.min }; s.uniforms.uSize = { value: field.userData.size }; leafLight(s, L, T.winter); solid(s, uniforms.uCut);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform vec2 uMin,uSize; attribute float aV; varying vec2 vFS;').replace('#include <uv_vertex>', '#include <uv_vertex>\n { float q=mod(aV,4.); vMapUv=vec2((q+.004+vMapUv.x*.992)/4.,.002+vMapUv.y*.246); }')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip=instanceMatrix[3].xyz; vFS=(ip.xz-uMin)/uSize; float dd=length(ip.xz-cameraPosition.xz); transformed*=smoothstep(${far},${(far * 0.62).toFixed(1)},dd)*.999+.001; float w=position.y*position.y; float ph=ip.x*.6+ip.z*.4; transformed.xz+=vec2(sin(uT*1.9+ph)+sin(uT*3.7+ph*2.3)*.4,cos(uT*1.6+ph))*w*.16; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFarSh; varying vec2 vFS; uniform float uShN; float farSh=1.;').replace('#include <map_fragment>', 'farSh=texture2D(uFarSh,vFS).r;\n#include <map_fragment>'); };
    this.mesh = new THREE.InstancedMesh(g, m, N); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false; this.setup(); this.queue = [];
  }
  fill(cx, cz, slot) {
    const { T, P, o, S, K } = this, [A, C, V] = this.src, W = T.winter; let n = 0;
    for (let k = 0; k < K; k++) { const a = slot * K + n, X = (cx + hash2(cx * 97 + k, cz, 6)) * S, Z = (cz + hash2(cx, cz * 89 + k, 7)) * S, r = hash2(cx * 31 + k, cz * 17, 8), p = T.project(X, Z, P); let ok = T.lawn ? T.lawn(X, Z) : p.i >= 0; if (ok) { const e = Math.abs(p.d) - p.w; ok = e > 0.15 && (e > 2.4 || r < 0.10 + e * 0.36) && !(p.surf === 1 && Math.abs(p.d) < 42) && !(p.surf === 2 && e < 3 && r > 0.3); if (T.desert) ok = ok && e > 1.2 && vnoise(X / 70, Z / 70, T.map.seed + 40) + 0.55 * vnoise(X / 9, Z / 9, 12) > 0.12; }
      if (!ok || T.yard?.(X, Z, -1.5 + r * 2)) continue;
      const e = Math.abs(P.d) - P.w, s = (W ? 0.75 : 0.42 + clamp(e / 4.5, 0, 1) * 0.72) * (0.58 + r * 0.8); o.position.set(X, (T.groundAt || T.heightAt)(X, Z), Z); o.rotation.set(0, r * 40, 0); const mow = T.mow ? T.mow(X, Z) : 1; o.scale.set(s * (0.75 + mow * 0.5), s * mow * (0.75 + hash2(k, cx + cz, 9) * 0.6), s * (0.75 + mow * 0.5)); o.updateMatrix(); o.matrix.toArray(A, a * 16); V[a] = Math.floor(hash2(k, cx * 7 + cz, 3) * (W ? 4 : 3.35)); const t = hash2(Math.floor(X / 6), Math.floor(Z / 6), 4) * 0.25 + r * 0.3; C[a * 3] = 0.80 + t * 0.75; C[a * 3 + 1] = 0.86 + t * 0.45; C[a * 3 + 2] = 0.72 + t * 0.3; if (T.desert) { C[a * 3] *= 2.3; C[a * 3 + 1] *= 1.12; C[a * 3 + 2] *= 1.05; } n++; }
    return n;
  }
  attrs() { return [...super.attrs(), [this.mesh.geometry.attributes.aV, 1]]; }
}
