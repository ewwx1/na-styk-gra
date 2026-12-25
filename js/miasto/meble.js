// Drobiazgi ulicy: kosze, pojemniki, ogródki kawiarniane, znaki przejść i pastorały na Trakcie Królewskim.
// place() ustawia je bez grafiki (działa też w Node), street() rysuje. Ławka, kosz i pojemnik to gotowe modele CC0 (tools/modele).
import * as THREE from '../../vendor/three.module.js';
import { Geo } from '../obraz/geo.js';
import { hash2 } from '../noise.js';
import { MODELE } from './modele-dane.js';

export function place(T, { B, benches, plates, cross, lamps, things, inB, clearOf, royal, world }) {
  const at = (x, z, h = 0) => ({ x, z, y: T.groundAt(x, z), h }), free = (x, z, r, e = 1.1) => T.edgeAt(x, z) > e && !things.hit(x, z, r) && !inB(x, z, 0.3) && !T.rail(x, z) && clearOf(x, z, 1), R = (x, z) => royal([[x, z]]), out = { bins: [], carts: [], tables: [], zebra: [] };
  const post = (l, r, h, hard) => { things.add(l.x, l.z, r); world.push({ x: l.x, z: l.z, y: l.y, r, h, hard, kind: 'post' }); };
  benches.forEach((b, i) => { if (!R(b.x, b.z) && hash2(b.x, b.z, 5) > 0.35) return; const s = hash2(i, 4, 8) < 0.5 ? 1.45 : -1.45, x = b.x + Math.cos(b.h) * s, z = b.z - Math.sin(b.h) * s; if (T.edgeAt(x, z) < 0.9 || inB(x, z, 0.3) || !clearOf(x, z, 1)) return; const l = at(x, z, b.h); out.bins.push(l); post(l, 0.3, 0.9, 0.35); });
  // znak przejścia stoi po prawej stronie jadącego, tuż przed pasami
  for (const q of cross) for (const s of [1, -1]) { const p = T.pointAt(q - s * 2.6, s * (T.w[q] + 0.75), {}); if (T.hov[Math.round(q)] || T.edgeAt(p.x, p.z) < 0.45 || inB(p.x, p.z, 0.3) || !clearOf(p.x, p.z, 0)) continue; const l = at(p.x, p.z, p.h + (s > 0 ? Math.PI : 0)); out.zebra.push(l); world.push({ x: l.x, z: l.z, y: l.y, r: 0.05, h: 2.9, hard: 0.4, kind: 'post' }); }
  // ogródki przy lokalach z jedzeniem, tylko tam, gdzie chodnik jest szeroki i nikt nimi nie jeździ
  for (const p of plates) { if (p.i > 11 || !R(p.x, p.z)) continue; const o = 2.5; let n = 0; for (const u of [-1.55, 1.55]) { const x = p.x + p.nx * o + p.tx * u, z = p.z + p.nz * o + p.tz * u; if (T.edgeAt(x, z) < 2.9 || !free(x, z, 1.2) || out.tables.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 8)) continue; const l = at(x, z, Math.atan2(p.nx, p.nz) + (hash2(x, z, 3) - 0.5) * 0.3); if (Math.abs(l.y - (p.y - 3.51)) > 0.9) continue; l.c = p.i; out.tables.push(l); post(l, 0.35, 2.4, 0.3); n++; } }
  // pojemniki na śmieci przy ślepych końcach ścian bez witryn
  for (const b of B) { if (!b.poly || !b.royal || b.id) continue; for (let i = 0; i < b.poly.length; i++) { if (b.shop[i] || hash2(b.seed, i, 21) > 0.3) continue; const a = b.poly[i], c = b.poly[(i + 1) % b.poly.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 9) continue; const tx = (c[0] - a[0]) / l, tz = (c[1] - a[1]) / l, nx = tz, nz = -tx, n = 1 + Math.floor(hash2(i, b.seed, 5) * 3); for (let k = 0; k < n; k++) { const s = 1.1 + k * 0.84, x = a[0] + tx * s + nx * 0.55, z = a[1] + tz * s + nz * 0.55; if (T.edgeAt(x, z) > 26 || T.edgeAt(x, z) < 1.8 || things.hit(x, z, 0.2) || T.groundAt(x, z) < b.y - 1.2) continue; const w = at(x, z, Math.atan2(nx, nz) + (hash2(k, i, 9) - 0.5) * 0.35); w.c = Math.floor(hash2(k, b.seed, 3) * 4); out.carts.push(w); post(w, 0.4, 1.1, 0.3); } } }
  for (const l of lamps) if (!l.deck && !l.park && R(l.x, l.z)) l.old = 1;
  return out;
}

const model = (d) => { const g = new THREE.BufferGeometry(), f = (a, k) => Float32Array.from(a, (v) => v / k); g.setAttribute('position', new THREE.BufferAttribute(f(d.p, 1000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f(d.n, 100), 3)); g.setAttribute('uv', new THREE.BufferAttribute(f(d.u, 4096), 2)); g.setIndex(d.i); return g; };
const IRON = '#23282a', IRON2 = '#30373a';
// pastorał: żeliwny cokół, smukły słup i zawinięte ramię z kloszem
export function oldLamp() {
  const g = new Geo(), T = (y0, r0, y1, r1, n = 7) => g.tube([0, y0, 0], [0, y1, 0], r0, r1, n, IRON, IRON2); T(-0.3, 0.27, 0.35, 0.25); T(0.35, 0.29, 0.45, 0.2); T(0.45, 0.17, 1.15, 0.13); T(1.15, 0.18, 1.25, 0.12); T(1.25, 0.085, 6.6, 0.055, 6); T(3.6, 0.1, 3.75, 0.08);
  let p = null; for (let i = 0; i <= 12; i++) { const t = i / 12, a = Math.PI * (1 - t * 1.25), q = [0, 6.6 + Math.sin(a) * 0.95 * (t < 0.5 ? 1 : 1), 0.78 + Math.cos(a) * 0.78]; if (p) g.tube(p, q, 0.05 - t * 0.012, 0.048 - t * 0.012, 5, IRON2); p = q; }
  p = null; for (let i = 0; i <= 10; i++) { const a = i * 0.62, r = 0.3 * (1 - i / 13), q = [0, 6.35 + Math.sin(a) * r, 0.36 + Math.cos(a) * r]; if (p) g.tube(p, q, 0.022, 0.022, 4, IRON2); p = q; }
  const z = 1.33; g.tube([0, 6.02, z], [0, 5.86, z], 0.05, 0.12, 8, IRON2).tube([0, 5.86, z], [0, 5.7, z], 0.13, 0.3, 10, IRON2, IRON).tube([0, 5.7, z], [0, 5.5, z], 0.24, 0.27, 10, '#e9e4d2').tube([0, 5.5, z], [0, 5.28, z], 0.27, 0.08, 10, '#d9d3bf'); return g.build();
}
function garden(col) { // stolik, cztery krzesła i parasol
  const g = new Geo(), w = '#8d6a45', k = '#2b2f31'; g.tube([0, 0.72, 0], [0, 0.75, 0], 0.46, 0.46, 12, '#b9b2a2', '#c4bdad', true).tube([0, 0, 0], [0, 2.75, 0], 0.028, 0.024, 6, '#cfc6b4').tube([0, 0, 0], [0, 0.09, 0], 0.33, 0.3, 10, '#6d6f6e', '#6d6f6e', true);
  for (let i = 0; i < 4; i++) { const a = 0.785 + i * 1.5708, c = Math.cos(a), s = Math.sin(a), V = (u, v) => [c * u - s * v, s * u + c * v], r = 0.82, [x, z] = V(r, 0); g.box(x, 0.45, z, 0.4, 0.035, 0.4, w, -a); const [bx, bz] = V(r + 0.2, 0); g.box(bx, 0.74, bz, 0.03, 0.26, 0.4, w, -a); for (const u of [-0.17, 0.17]) for (const v of [-0.17, 0.17]) { const [lx, lz] = V(r + u, v), h = u > 0 ? 0.86 : 0.44; g.box(lx, h / 2, lz, 0.026, h, 0.026, k, -a); } }
  const N = 8, P = (i, R, y) => { const a = (i / N) * 6.2832 + 0.39; return [Math.cos(a) * R, y, Math.sin(a) * R]; }; for (let i = 0; i < N; i++) { const c = i % 2 ? col[0] : col[1]; g.tri([0, 2.78, 0], P(i + 1, 1.45, 2.3), P(i, 1.45, 2.3), c); g.quad(P(i, 1.45, 2.3), P(i + 1, 1.45, 2.3), P(i + 1, 1.45, 2.12), P(i, 1.45, 2.12), c); g.tube([0, 2.5, 0], P(i, 1.4, 2.29), 0.009, 0.009, 3, '#cfc6b4'); } return g.build();
}
function zebraSign() { // D-6: biały trójkąt na niebieskim polu, sylwetka na pasach
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#0b4a9c'; x.fillRect(7, 7, 242, 242); x.fillStyle = '#f2f2ee'; x.beginPath(); x.moveTo(128, 26); x.lineTo(236, 222); x.lineTo(20, 222); x.fill(); x.fillStyle = '#101214'; x.beginPath(); x.arc(134, 84, 13, 0, 7); x.fill(); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#101214'; const L = (w, ...p) => { x.lineWidth = w; x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.stroke(); }; L(22, [132, 108], [126, 146]); L(9, [130, 108], [106, 128], [98, 146]); L(9, [134, 108], [152, 130], [166, 136]); L(12, [126, 148], [146, 172], [154, 200]); L(12, [124, 148], [112, 178], [88, 196]); for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(52 + i * 27, 206); x.lineTo(66 + i * 27, 206); x.lineTo(60 + i * 28, 217); x.lineTo(44 + i * 28, 217); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function street(plan, many, plain, put) {
  const S = plan.street, tex = new THREE.TextureLoader().load(new URL('../../tex/modele_c.webp', import.meta.url).href); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = true; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, side: THREE.DoubleSide }), c = new THREE.Color(), TINT = ['#ffffff', '#ffffff', '#c9b04a', '#5f7fae'];
  many(model(MODELE.lawka), mat, plan.benches, put, 90); many(model(MODELE.kosz), mat, S.bins, put, 80); many(model(MODELE.pojemnik), mat, S.carts, (l, i, o, m) => { put(l, i, o); m.setColorAt(i, c.set(TINT[l.c])); }, 80);
  [['#e8e0cc', '#e8e0cc'], ['#7d2a26', '#e6dcc4'], ['#2f4a3a', '#e6dcc4']].forEach((k, j) => many(garden(k), plain, S.tables.filter((t) => t.c % 3 === j), put, 130));
  const sign = new THREE.PlaneGeometry(0.62, 0.62); sign.translate(0, 2.55, 0.045); const sm = new THREE.MeshStandardMaterial({ map: zebraSign(), roughness: 0.45 }); many(sign, sm, S.zebra, put, 140); many(new Geo().tube([0, -0.2, 0], [0, 2.9, 0], 0.032, 0.032, 5, '#8b9094').box(0, 2.55, 0.03, 0.62, 0.62, 0.02, '#74797d').build(), plain, S.zebra, put, 140);
}
