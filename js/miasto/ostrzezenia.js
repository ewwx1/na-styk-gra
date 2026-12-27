// Znaki ostrzegawcze na trasach za miastem: żółte trójkąty z czerwoną obwódką. Jeden obrazek na wszystkie rodzaje i jedna siatka na trasę.
import * as THREE from '../../vendor/three.module.js';
import { nightOnly } from './latarnie.js';

const KINDS = ['jump', 'left', 'right', 'narrow', 'mist', 'water'], C = 256, SIDE = 1.5, H = SIDE * 0.866;
// piktogramy w polu 256 na 256; wnętrze trójkąta ma środek w (128, 160)
const DRAW = {
  jump: (x) => { x.moveTo(62, 206); x.lineTo(92, 206); x.quadraticCurveTo(112, 206, 118, 168); x.quadraticCurveTo(128, 128, 138, 168); x.quadraticCurveTo(144, 206, 164, 206); x.lineTo(194, 206); },
  left: (x) => { x.moveTo(146, 212); x.lineTo(146, 176); x.quadraticCurveTo(146, 150, 112, 140); x.moveTo(130, 118); x.lineTo(106, 138); x.lineTo(124, 162); },
  right: (x) => { x.moveTo(110, 212); x.lineTo(110, 176); x.quadraticCurveTo(110, 150, 144, 140); x.moveTo(126, 118); x.lineTo(150, 138); x.lineTo(132, 162); },
  narrow: (x) => { for (const s of [-1, 1]) { x.moveTo(128 + s * 40, 212); x.lineTo(128 + s * 40, 188); x.lineTo(128 + s * 16, 160); x.lineTo(128 + s * 16, 112); } },
  mist: (x) => { x.moveTo(108, 134); x.lineTo(148, 134); x.moveTo(84, 160); x.lineTo(160, 160); x.moveTo(96, 186); x.lineTo(180, 186); x.moveTo(66, 212); x.lineTo(166, 212); },
  water: (x) => { for (const [a, y, n] of [[104, 144, 1], [80, 176, 2], [56, 208, 3]]) { x.moveTo(a, y); for (let i = 0; i < n; i++) { x.quadraticCurveTo(a + i * 48 + 12, y - 22, a + i * 48 + 24, y); x.quadraticCurveTo(a + i * 48 + 36, y + 18, a + i * 48 + 48, y); } } },
};
function atlas() {
  const cv = document.createElement('canvas'); cv.width = C * 3; cv.height = C * 2; const x = cv.getContext('2d'); x.fillStyle = '#c9201a'; x.fillRect(0, 0, cv.width, cv.height); x.lineJoin = x.lineCap = 'round';
  KINDS.forEach((k, i) => { x.save(); x.translate((i % 3) * C, Math.floor(i / 3) * C); x.beginPath(); x.moveTo(128, 72); x.lineTo(214, 222); x.lineTo(42, 222); x.closePath(); x.fillStyle = x.strokeStyle = '#ffd21a'; x.lineWidth = 10; x.stroke(); x.fill(); x.beginPath(); DRAW[k](x); x.strokeStyle = '#14130f'; x.lineWidth = k === 'mist' ? 12 : 15; x.stroke(); x.restore(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// signs: { x, z, y, h, t: [rodzaje], id }; g(x, z): bryła okolicy na słupki i szary spód
export function warnings(signs, g) {
  const t = atlas(), M = nightOnly(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', roughness: 0.6 }), 0.45), by = new Map();
  for (const s of signs) {
    if (!by.has(s.id)) by.set(s.id, { p: [], n: [], u: [] }); const B = by.get(s.id), c = Math.cos(s.h), n = Math.sin(s.h), G = g(s.x, s.z), top = 1.35 + H * s.t.length + 0.12 * (s.t.length - 1); G.box(s.x, s.y + top / 2 - 0.2, s.z, 0.08, top, 0.08, '#6a6e72', s.h);
    s.t.forEach((k, j) => {
      const i = KINDS.indexOf(k), u0 = (i % 3) / 3, v1 = 1 - Math.floor(i / 3) / 2, y = s.y + 1.35 + (s.t.length - 1 - j) * (H + 0.12), at = (d, b, f) => [s.x - c * d - n * f, y + b, s.z + n * d - c * f];
      // przód patrzy na nadjeżdżające auto
      const a = at(-SIDE / 2, 0, 0.07), b = at(SIDE / 2, 0, 0.07), e = at(0, H, 0.07); B.p.push(...a, ...b, ...e); for (let q = 0; q < 3; q++) B.n.push(-n, 0, -c); B.u.push(u0 + 0.004, v1 - 0.5 * 0.96, u0 + 1 / 3 - 0.004, v1 - 0.5 * 0.96, u0 + 1 / 6, v1 - 0.02);
      G.tri(at(SIDE / 2, 0, 0.05), at(-SIDE / 2, 0, 0.05), at(0, H, 0.05), '#7d8184');
    });
  }
  return [...by.values()].map((B) => { const q = new THREE.BufferGeometry(); for (const [k, v, w] of [['position', B.p, 3], ['normal', B.n, 3], ['uv', B.u, 2]]) q.setAttribute(k, new THREE.Float32BufferAttribute(v, w)); q.computeBoundingSphere(); const m = new THREE.Mesh(q, M); m.matrixAutoUpdate = false; m.userData.far = 260; return m; });
}
