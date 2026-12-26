// Mały budowniczy siatek rekwizytów: płaskie normalne, kolor na wierzchołkach.
import * as THREE from '../../vendor/three.module.js';
import { rng } from '../noise.js';

const tmpC = new THREE.Color();
const cache = new Map();
export const col = (c) => { if (Array.isArray(c)) return c; let v = cache.get(c); if (!v) { tmpC.set(c); v = [tmpC.r, tmpC.g, tmpC.b]; cache.set(c, v); } return v; };
export const mixc = (a, b, t) => { a = col(a); b = col(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const mul = (a, k) => { a = col(a); return [a[0] * k, a[1] * k, a[2] * k]; };

export class Geo {
  constructor() { this.p = []; this.c = []; this.uv = null; this.x = null; }
  tri(a, b, c, k) { const q = col(k); this.p.push(...a, ...b, ...c); this.c.push(...q, ...q, ...q); return this; }
  quad(a, b, c, d, k) { return this.tri(a, b, c, k).tri(a, c, d, k); }
  quadUV(a, b, c, d, u0, v0, u1, v1, k = '#fff') {
    this.uv ||= []; this.quad(a, b, c, d, k); this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); return this;
  }
  // skrzynka: środek, rozmiar, kolor, obrót wokół Y
  box(x, y, z, sx, sy, sz, k, ry = 0, top = 1) {
    const c = Math.cos(ry), s = Math.sin(ry), hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const v = (a, b, d) => { const t = b > 0 ? top : 1, X = a * hx * t, Z = d * hz * t; return [x + X * c + Z * s, y + b * hy, z - X * s + Z * c]; };
    const A = v(-1, -1, -1), B = v(1, -1, -1), C = v(1, -1, 1), D = v(-1, -1, 1), E = v(-1, 1, -1), F = v(1, 1, -1), G = v(1, 1, 1), H = v(-1, 1, 1);
    this.quad(A, B, C, D, mul(k, 0.8)); this.quad(E, H, G, F, k); this.quad(D, C, G, H, k); this.quad(B, A, E, F, k); this.quad(C, B, F, G, k); this.quad(A, D, H, E, k); return this;
  }
  // graniastosłup / stożek ścięty między punktami
  tube(a, b, r0, r1, n, k, k2 = k, cap = false) {
    const ax = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = Math.abs(ax.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const v = new THREE.Vector3().crossVectors(ax, u).normalize(); u.crossVectors(v, ax);
    const P = (o, r, t) => { const c = Math.cos(t) * r, s = Math.sin(t) * r; return [o[0] + u.x * c + v.x * s, o[1] + u.y * c + v.y * s, o[2] + u.z * c + v.z * s]; };
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * 6.28319, t1 = ((i + 1) / n) * 6.28319;
      const A = P(a, r0, t0), B = P(a, r0, t1), C = P(b, r1, t1), D = P(b, r1, t0);
      const q0 = col(k), q1 = col(k2);
      this.p.push(...A, ...D, ...C); this.c.push(...q0, ...q1, ...q1);
      this.p.push(...A, ...C, ...B); this.c.push(...q0, ...q1, ...q0);
      if (cap) { this.tri(b, D, C, k2); this.tri(a, B, A, k); }
    }
    return this;
  }
  // nieregularna bryła listowia
  blob(x, y, z, sx, sy, sz, detail, k, kTop, seed, jit = 0.22) {
    const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, R = rng(seed), off = new Map();
    const key = (i) => `${a.getX(i).toFixed(3)},${a.getY(i).toFixed(3)},${a.getZ(i).toFixed(3)}`;
    const pt = (i) => { const q = key(i); let o = off.get(q); if (o === undefined) { o = 1 + (R() - 0.5) * 2 * jit; off.set(q, o); } return [x + a.getX(i) * sx * o, y + a.getY(i) * sy * o, z + a.getZ(i) * sz * o]; };
    for (let i = 0; i < a.count; i += 3) {
      const A = pt(i), B = pt(i + 1), C = pt(i + 2), my = (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3;
      this.tri(A, B, C, mul(mixc(k, kTop, Math.max(0, Math.min(1, my * 0.6 + 0.45))), 0.9 + R() * 0.2));
    }
    return this;
  }
  // ząbkowany stożek świerka
  skirt(y0, y1, r, n, k, kTop, seed, droop = 0.35) {
    const R = rng(seed), top = [0, y1, 0], ring = [];
    for (let i = 0; i < n; i++) { const t = (i / n) * 6.28319 + R() * 0.25, o = i % 2 ? 0.66 : 1.05 + R() * 0.16; ring.push([Math.cos(t) * r * o, y0 - (i % 2 ? 0 : droop) + R() * 0.12, Math.sin(t) * r * o]); }
    for (let i = 0; i < n; i++) {
      const A = ring[i], B = ring[(i + 1) % n], v = 0.86 + R() * 0.28;
      const q = mul(k, v), t = mul(kTop, v);
      this.p.push(...B, ...A, ...top); this.c.push(...q, ...q, ...t);
      this.tri(A, B, [0, y0 + (y1 - y0) * 0.22, 0], mul(k, 0.55));
    }
    return this;
  }
  build(normals = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (normals) g.computeVertexNormals();
    return g;
  }
}
// gładkie normalne po scaleniu wierzchołków: do obrysu
export function hullOf(geos) {
  const p = [], nrm = new Map(), key = (x, y, z) => `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`;
  for (const g of geos) {
    const a = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = key(x, y, z); let v = nrm.get(k); if (!v) nrm.set(k, (v = [0, 0, 0]));
      v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); p.push(x, y, z);
    }
  }
  const nn = []; for (let i = 0; i < p.length; i += 3) { const v = nrm.get(key(p[i], p[i + 1], p[i + 2])), l = Math.hypot(...v) || 1; nn.push(v[0] / l, v[1] / l, v[2] / l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return g;
}

// wygładza normalne siatki bez indeksu tam, gdzie ściany schodzą się pod kątem mniejszym niż deg; krawędzie ostrzejsze zostają
export function smooth(g, deg) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, O = N.slice(), at = new Map(), lim = Math.cos((deg * Math.PI) / 180), n = P.length / 3;
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`; at.has(k) ? at.get(k).push(i) : at.set(k, [i]); }
  for (const l of at.values()) for (const i of l) { let x = 0, y = 0, z = 0; for (const j of l) { const d = O[i * 3] * O[j * 3] + O[i * 3 + 1] * O[j * 3 + 1] + O[i * 3 + 2] * O[j * 3 + 2]; if (Math.abs(d) < lim) continue; const s = Math.sign(d); x += s * O[j * 3]; y += s * O[j * 3 + 1]; z += s * O[j * 3 + 2]; } const m = Math.hypot(x, y, z) || 1; N[i * 3] = x / m; N[i * 3 + 1] = y / m; N[i * 3 + 2] = z / m; }
  return g;
}
