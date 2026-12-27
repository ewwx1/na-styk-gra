// Tablice z nazwami ulic na rogach skrzyżowań i sygnalizacja świetlna. Nazwy są prawdziwe, z danych mapy.
import { nightOnly } from './latarnie.js';
import * as THREE from '../../vendor/three.module.js';
import { Geo } from '../obraz/geo.js';

const SW = 256, SH = 44, NX = 8, NY = 58, SIZE = [2048, 2560], F = '"Saira Extra Condensed","Arial Narrow",sans-serif', short = (n) => n.replace(/^Aleja (Księcia )?/, 'Al. ').replace(/^Aleje /, 'Al. ').replace(/^Plac /, 'Pl. ').replace(/Generała |generała |Księcia |Świętego /g, (m) => ({ generała: 'gen. ', generala: 'gen. ' }[m.trim().toLowerCase()] || (m[0] === 'K' ? 'ks. ' : 'św. ')));
// rogi: dla każdego węzła z co najmniej dwiema nazwami jeden słupek na chodniku i tablica na każdą ulicę
export function corners(T) {
  const out = [], seen = [], p = {}; for (const nd of Object.values(T.nodes)) {
    const by = new Map(); for (const u of nd.use) for (const d of [-9, 9]) { const r = T.roads[u.st], q = u.q + d; if (q < r.a || q >= r.b || r.S.k === 's' || T.hov[q]) continue; const n = T.streetAt(q); if (n && !by.has(n)) by.set(n, T.h[q]); } if (by.size < 2) continue;
    if (seen.some((s) => (s.x - nd.x) ** 2 + (s.z - nd.z) ** 2 < 900 && [...by.keys()].every((n) => s.n.has(n)))) continue; let best = null;
    for (let r = 5; r < 22 && !best; r += 1.5) for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.3, x = nd.x + Math.cos(a) * r, z = nd.z + Math.sin(a) * r, e = T.edgeAt(x, z); if (e > 0.7 && e < 1.7 && T.urbanAt(x, z) > 0.5 && !T.rail(x, z) && !T.onDeck(x, z)) { best = [x, z]; break; } } if (!best) continue;
    seen.push({ x: nd.x, z: nd.z, n: new Set(by.keys()) }); out.push({ x: best[0], z: best[1], y: T.groundAt(best[0], best[1]), l: [...by].slice(0, 3) });
  } return out;
}
export function streetSigns(T, grp) {
  const list = corners(T), slot = new Map(), cv = document.createElement('canvas'); [cv.width, cv.height] = SIZE; const c = cv.getContext('2d'); c.fillStyle = '#5b6066'; c.fillRect(0, 0, ...SIZE); c.textBaseline = 'middle'; c.textAlign = 'center';
  const at = (n) => { let i = slot.get(n); if (i === undefined) { if (slot.size >= NX * NY - 1) return null; i = slot.size; slot.set(n, i); const x = (i % NX) * SW, y = Math.floor(i / NX) * SH; c.fillStyle = '#123f8f'; c.fillRect(x, y, SW, SH); c.fillStyle = '#c4202a'; c.fillRect(x, y + SH - 7, SW, 7); let s = 31; const t = short(n); do { c.font = `700 ${s}px ${F}`; s -= 1; } while (c.measureText(t).width > SW - 16 && s > 14); c.fillStyle = '#fff'; c.fillText(t, x + SW / 2, y + 21); } return [((i % NX) * SW + 1) / SIZE[0], 1 - (Math.floor(i / NX) * SH + 1) / SIZE[1], ((i % NX) * SW + SW - 1) / SIZE[0], 1 - (Math.floor(i / NX) * SH + SH - 1) / SIZE[1]]; };
  const cells = new Map(), GU = [0.999, 0.001]; for (const s of list) { const k = Math.floor(s.x / 220) + ',' + Math.floor(s.z / 220); let g = cells.get(k); if (!g) cells.set(k, (g = { p: [], n: [], u: [] })); const quad = (P, n, U) => { for (const i of [0, 1, 2, 0, 2, 3]) { g.p.push(...P[i]); g.n.push(...n); g.u.push(...U[i]); } }, grey = [GU, GU, GU, GU];
    for (const [a, b, n] of [[[-1, -1], [1, -1], [0, 0, -1]], [[1, -1], [1, 1], [1, 0, 0]], [[1, 1], [-1, 1], [0, 0, 1]], [[-1, 1], [-1, -1], [-1, 0, 0]]]) { const q = 0.04; quad([[s.x + a[0] * q, s.y - 0.2, s.z + a[1] * q], [s.x + b[0] * q, s.y - 0.2, s.z + b[1] * q], [s.x + b[0] * q, s.y + 3.5, s.z + b[1] * q], [s.x + a[0] * q, s.y + 3.5, s.z + a[1] * q]], n, grey); }
    s.l.forEach(([n, h], i) => { const U = at(n); if (!U) return; const dx = Math.sin(h), dz = Math.cos(h), y = s.y + 3.46 - i * 0.45, w = 1.2; for (const f of [1, -1]) { const nx = dz * f, nz = -dx * f, o = 0.05, rx = -nz, rz = nx, P = (a, b) => [s.x + nx * o - rx * a * w, y - b * 0.41, s.z + nz * o - rz * a * w]; quad([P(-1, 1), P(1, 1), P(1, 0), P(-1, 0)], [nx, 0, nz], [[U[0], U[3]], [U[2], U[3]], [U[2], U[1]], [U[0], U[1]]]); } }); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, side: THREE.DoubleSide });
  for (const g of cells.values()) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); b.computeBoundingSphere(); const m = new THREE.Mesh(b, mat); m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.far = 120; grp.add(m); }
  return { list, names: slot.size };
}

// Sygnalizatory przy pasach szerokich ulic: dwie fazy zależne od kierunku jezdni, światła liczy shader.
export function lights(L, many, uniforms) {
  const g = new Geo().tube([0, -0.3, 0], [0, 3.5, 0], 0.07, 0.06, 6, '#3b3f43', '#4a4f54').box(0, 3.0, 0.16, 0.34, 1.06, 0.26, '#15171a'), K = ['#ff0000', '#ffff00', '#00ff00']; K.forEach((c, i) => { const y = 3.34 - i * 0.34; g.quad([-0.11, y - 0.11, 0.31], [0.11, y - 0.11, 0.31], [0.11, y + 0.11, 0.31], [-0.11, y + 0.11, 0.31], c); });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying float vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=color; vF=instanceColor.r;').replace('#include <color_vertex>', 'vColor=vec4(color,1.);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vL; varying float vF;').replace('#include <emissivemap_fragment>', ` { float mx=max(vL.r,vL.g); if(mx>.95&&vL.b<.02){ float t=mod(uT+vF*22.,44.); vec3 on=t<19.?vec3(0.,1.,0.):t<22.?vec3(1.,1.,0.):t<42.?vec3(1.,0.,0.):vec3(1.,1.,0.); if(t>=42.&&vL.g<.5) on=vec3(1.,0.,0.); float k=step(length(vL-on),.2); vec3 c=vL.g<.5?vec3(1.,.05,.02):vL.r<.5?vec3(.05,1.,.35):vec3(1.,.55,.04); diffuseColor.rgb=c*.08; totalEmissiveRadiance+=c*k*2.6; } }`); };
  const col = new THREE.Color(); if (L.length) many(g.build(), m, L, (l, i, o, M) => { o.position.set(l.x, l.y, l.z); o.rotation.set(0, l.h, 0); o.scale.setScalar(1); M.setColorAt(i, col.setRGB(l.f, 0, 0)); }); return L;
}

// Wieże i kopuły, po których poznaje się miasto; obrysy naw są w danych, tu dochodzi tylko sylwetka.
// [wschód, północ, wysokość, szerokość, rodzaj, mur, hełm]
// szyldy lokali: rodzaj z mapy, bez nazw firm; jeden atlas i jedna siatka na kafel
const INK = ['#7a1f1a', '#1f3a5a', '#1d4a33', '#26282b', '#6d4a12', '#4a2350', '#ece6d6', '#0f5a5c'], FIX = { APTEKA: '#11733a', POCZTA: '#b3221d', BANK: '#1f3a5a', KWIATY: '#1d6a3a', LODY: '#c2577a', BAR: '#26282b' };
export function shopSigns(T, grp, plates, words) {
  const cv = document.createElement('canvas'), H = 84, R = Math.ceil(words.length / 2); cv.width = 1024; cv.height = 2048; const c = cv.getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'middle';
  words.forEach((w, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * H, k = FIX[w] || INK[i % INK.length], light = k === '#ece6d6'; c.fillStyle = k; c.fillRect(x, y, 512, H); c.strokeStyle = light ? '#7a1f1a' : 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.strokeRect(x + 7, y + 7, 498, H - 14); c.fillStyle = light ? '#7a1f1a' : '#f6f1e4'; c.font = `${i % 3 ? 700 : 600} 46px ${i % 4 === 1 ? 'Georgia,serif' : 'Arial,sans-serif'}`; c.fillText(w, x + 256, y + H / 2 + 3, 460); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const m = nightOnly(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', roughness: 0.6 }), 1.3), cells = new Map(); if (R * H > 2048) throw new Error('atlas szyldów za mały');
  for (const s of plates) { const k = Math.floor(s.x / 220) + ',' + Math.floor(s.z / 220); let g = cells.get(k); if (!g) cells.set(k, (g = { p: [], n: [], u: [] })); const w = 1.75, h = 0.29, u0 = (s.i % 2) / 2 + 0.002, u1 = u0 + 0.496, v1 = 1 - (Math.floor(s.i / 2) * H + 1) / 2048, v0 = v1 - (H - 2) / 2048, P = (a, b) => [s.x - s.tx * a * w, s.y + b * h, s.z - s.tz * a * w]; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { g.p.push(...P(a, b)); g.n.push(s.nx, 0, s.nz); g.u.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1); } }
  for (const g of cells.values()) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); b.computeBoundingSphere(); const o = new THREE.Mesh(b, m); o.receiveShadow = true; o.matrixAutoUpdate = false; o.userData.far = 200; grp.add(o); }
}
const TOPS = [[-234.5, -1386, 80, 8, 'iglica', '#d8cfbd', '#5f6d66'], [-215.5, -1386, 80, 8, 'iglica', '#d8cfbd', '#5f6d66'], [636, 2207, 74, 8, 'iglica', '#9a5b43', '#55605c'], [636, 2225, 74, 8, 'iglica', '#9a5b43', '#55605c'], [-1213, 396, 60, 10, 'hełm', '#d9d0bd', '#6b7672'], [-1181, 396, 60, 10, 'hełm', '#d9d0bd', '#6b7672'], [-920, -562, 46, 8, 'iglica', '#cdbfa6', '#5f6d66'], [-452, 1778, 60, 9.5, 'hełm', '#c27c5c', '#57796a'], [-660, 756, 58, 17, 'kopuła', '#d6cbb4', '#5f7f72'], [84, -299, 34, 11, 'kopuła', '#d9d2c2', '#6f8078']];
export function tops(T, cell, B = []) {
  // gdzie mapa ma własne bryły wież, dorobione nie są potrzebne
  const own = B.filter((b) => b.hid), inside = (x, z) => own.some((b) => { let on = false; const P = b.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; });
  for (const [e, n, h, w, k, a, b] of TOPS) {
    if (inside(-e, n)) continue;
    const x = -e, z = n, y = T.groundAt(x, z), g = cell(x, z).g, tube = (r0, y0, r1, y1, s, c, d = c) => g.tube([x, y + y0, z], [x, y + y1, z], r0, r1, s, c, d);
    if (k === 'kopuła') { const b0 = h * 0.42; tube(w, -2, w, b0, 28, a); tube(w + 0.6, b0, w + 0.6, b0 + 1, 28, a); const R = w * 0.94, H = h * 0.36; for (let i = 0; i < 7; i++) { const u = (i / 7) * 1.5708, v = ((i + 1) / 7) * 1.5708; tube(R * Math.cos(u), b0 + 1 + H * Math.sin(u), Math.max(0.9, R * Math.cos(v)), b0 + 1 + H * Math.sin(v), 28, b); } tube(1.7, b0 + H, 1.5, b0 + H + 4.5, 10, a); tube(1.9, b0 + H + 4.5, 0.05, h, 10, b); continue; }
    const top = h * (k === 'iglica' ? 0.56 : 0.68), box = (y0, y1, s, c) => g.box(x, y + (y0 + y1) / 2, z, s, y1 - y0, s, c); box(-3, top, w, a); for (const f of [0.42, 0.72, 1]) box(top * f - 0.4, top * f + 0.4, w + 0.8, '#e2dac9');
    for (const f of [0.52, 0.83]) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = w * 0.5 + 0.03, q = w * 0.13, c = y + top * f, H = w * 0.24, p = (s, t) => [x + u * m + v * s, c + t, z + v * m - u * s]; g.quad(p(-q, -H), p(q, -H), p(q, H), p(-q, H), '#22282b'); }
    if (k === 'iglica') { tube(w * 0.62, top + 0.4, w * 0.40, top + (h - top) * 0.22, 8, b); tube(w * 0.40, top + (h - top) * 0.22, 0.06, h, 8, b); for (const [u, v] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.tube([x + u * w * 0.42, y + top, z + v * w * 0.42], [x + u * w * 0.42, y + top + 6, z + v * w * 0.42], 0.8, 0.05, 6, b); }
    else { const H = h - top; let p = [w * 0.6, 0.4]; for (const [r, t] of [[0.56, 0.12], [0.42, 0.3], [0.24, 0.42], [0.22, 0.6], [0.3, 0.66], [0.14, 0.8], [0.02, 1]]) { tube(p[0], top + p[1], r * w, top + H * t, 8, b); p = [r * w, H * t]; } }
  }
}
