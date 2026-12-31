// Niebieska: prototyp z trybu fabularnego. Przód w +z, koła w `wheels`.
import * as THREE from '../../vendor/three.module.js';
export function buildNieb() {
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => Math.min(b, Math.max(a, v));
const P = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, side: 2, ...o });
const M = { blue: P('#1283d6', { roughness: 0.28, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.04 }), black: P('#0c0d0f', { roughness: 0.45 }), gloss: P('#1a2a38', { roughness: 0.04, metalness: 0.7, clearcoat: 1, envMapIntensity: 2 }),
  glass: P('#2a4458', { roughness: 0.02, metalness: 0.75, clearcoat: 1, envMapIntensity: 2.2 }), cream: P('#f1e6c4', { roughness: 0.3, clearcoat: 1 }), gold: P('#c99a35', { roughness: 0.28, metalness: 0.9 }),
  tyre: P('#111214', { roughness: 0.85 }), metal: P('#c9ced4', { roughness: 0.2, metalness: 1 }), red: P('#b5101a', { roughness: 0.15, clearcoat: 1, emissive: '#3a0003' }), amber: P('#e58a10', { roughness: 0.2, clearcoat: 1, emissive: '#2a1500' }),
  lamp: P('#f4f1e2', { roughness: 0.08, metalness: 0.3, emissive: '#5a5648', clearcoat: 1 }), inner: P('#17181c', { roughness: 0.9 }) };
// ---- krzywe nadwozia (z: przód dodatni) ----
function curve(k) { // monotoniczna krzywa sześcienna przez punkty [z, v]
  k = [...k].sort((a, b) => a[0] - b[0]); const n = k.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  for (let i = 0; i < n; i++) m.push(!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (z) => { if (z <= k[0][0]) return k[0][1]; if (z >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (z > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], t = (z - k[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * k[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
const NOSE = 2.14, TAIL = -2.04, ZF = 1.34, ZR = -1.18, RF = 0.315, RR = 0.345;
const wS = curve([[NOSE, 0.74], [1.9, 0.87], [1.34, 0.955], [0.7, 0.875], [0, 0.865], [-0.6, 0.93], [-1.18, 0.99], [-1.7, 0.975], [TAIL, 0.93]]);   // szerokość linii barków
const ySh = curve([[NOSE, 0.335], [1.92, 0.45], [1.70, 0.60], [1.34, 0.735], [0.98, 0.715], [0.7, 0.69], [0.3, 0.675], [-0.5, 0.75], [-1.18, 0.855], [-1.7, 0.865], [TAIL, 0.86]]);  // linia klina
const yC = curve([[NOSE, 0.325], [1.8, 0.495], [1.34, 0.665], [0.95, 0.705], [0.5, 0.69], [-0.6, 0.79], [-1.3, 0.815], [TAIL, 0.82]]);             // środek maski i pokrywy
const yLow = curve([[NOSE, 0.20], [1.8, 0.17], [-1.6, 0.17], [-1.85, 0.27], [TAIL, 0.36]]);
const arch = (z) => { let y = 0; { const d = (z - ZF) / 0.375; if (Math.abs(d) < 1) y = RF + 0.365 * Math.pow(1 - Math.pow(Math.abs(d), 2.4), 1 / 2.4); }
  const u = z - ZR; // tylne nadkole ścięte ukośnie z przodu
  if (u > -0.43 && u < 0.60) y = curve2([[-0.43, 0.17], [-0.40, 0.56], [-0.24, 0.735], [0.02, 0.765], [0.24, 0.735], [0.60, 0.17]], u); return y; };
function curve2(k, x) { for (let i = 0; i < k.length - 1; i++) if (x <= k[i + 1][0]) return lerp(k[i][1], k[i + 1][1], (x - k[i][0]) / (k[i + 1][0] - k[i][0])); return 0; }
// przekrój: 0 spód, 1 dolna krawędź, 2 góra czarnego progu, 3 przełamanie, 4 barki, 5 krawędź pokrywy, 6 środek
function sec(z) {
  const w = wS(z), s = ySh(z), lo = Math.max(yLow(z), arch(z)), b = Math.min(s - 0.012, Math.max(lo, 0.30 + Math.max(0, -z) * 0.02)), m = Math.max(b, Math.min(s - 0.01, lerp(0.30, s, 0.50)));
  return [[0.52, Math.min(lo, 0.30)], [w - 0.035, lo], [w - 0.02, b], [w + 0.004, m], [w - 0.01, s], [w - 0.15, Math.max(yC(z), s - 0.045) + (s > yC(z) ? 0.012 : 0)], [0, yC(z)]];
}
const sideX = (y, z) => { const p = sec(z); for (let i = 1; i < 4; i++) if (y <= p[i + 1][1]) { const t = cl((y - p[i][1]) / (p[i + 1][1] - p[i][1] || 1), 0, 1); return lerp(p[i][0], p[i + 1][0], t); } return p[4][0]; };
const zs = (a, b, step = 0.028) => { const n = Math.max(2, Math.ceil(Math.abs(b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)); };
function grid(rows, mat, parent) { // rows: tablica wierszy punktów
  const p = [], ix = [], n = rows[0].length;
  rows.forEach((row) => row.forEach((q) => p.push(q.x, q.y, q.z)));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; ix.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  // blacha ma patrzeć na zewnątrz: odwrócone normalne dawały cętki cienia na prawym boku
  { const P = g.attributes.position, N = g.attributes.normal; let out = 0; for (let i = 0; i < P.count; i++) out += P.getX(i) * N.getX(i) + (P.getY(i) - 0.5) * N.getY(i); if (out < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); } }
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
const car = new THREE.Group(), wheels = []; const doors = [new THREE.Group(), new THREE.Group()];
const DA = 0.74, DB = -0.36; // drzwi od z do z
for (const [si, s] of [[0, 1], [1, -1]]) {
  const hinge = V(s * 0.46, 1.08, 0), D = doors[si]; D.position.copy(hinge); car.add(D);
  const inD = new THREE.Group(); inD.position.copy(hinge).negate(); D.add(inD);
  const strip = (a, b, mat, z0, z1, par) => grid(zs(z0, z1).map((z) => { const p = sec(z); return [V(s * p[a][0], p[a][1], z), V(s * p[b][0], p[b][1], z)]; }), mat, par);
  for (const [z0, z1, door] of [[NOSE, DA, false], [DA, DB, true], [DB, TAIL, false]]) {
    strip(0, 1, M.black, z0, z1, car); strip(1, 2, M.black, z0, z1, car);
    const par = door ? inD : car; strip(2, 3, M.blue, z0, z1, par); strip(3, 4, M.blue, z0, z1, par);
    if (!door) { strip(4, 5, M.blue, z0, z1, car); strip(5, 6, M.blue, z0, z1, car); } else strip(4, 5, M.blue, z0, z1, inD);
    // kremowy pas pod linią klina
    grid(zs(z0, z1).map((z) => { const y = ySh(z); return [0.052, 0.028].map((d) => V(s * (sideX(y - d, z) + 0.004), y - d, z)); }), M.cream, par);
  }
}
// czoło i tył
for (const z of [NOSE, TAIL]) { const p = sec(z), pts = [...p.map((q) => V(q[0], q[1], z)), ...p.slice(0, -1).reverse().map((q) => V(-q[0], q[1], z))];
  const g = new THREE.BufferGeometry(), v = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; v.push(0, 0.45, z, a.x, a.y, z, b.x, b.y, z); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, M.blue); m.castShadow = true; car.add(m); }
// ---- kabina ----
const cTop = curve([[1.00, 0.705], [0.62, 0.90], [0.20, 1.075], [-0.06, 1.11], [-0.40, 1.085], [-0.62, 0.99], [-0.86, 0.81]]);
const cW = curve([[1.00, 0.70], [0.5, 0.75], [0, 0.755], [-0.5, 0.71], [-0.86, 0.60]]);
const csec = (z) => { const top = cTop(z), base = Math.min(ySh(z) - 0.02, top), w = cW(z), h = top - base, rw = lerp(w, 0.50, cl(h / 0.36, 0, 1)); return [[w, base], [rw + 0.015, top - 0.05 * cl(h / 0.3, 0, 1)], [rw - 0.07, top - 0.008 * cl(h / 0.3, 0, 1)], [0, top + 0.012]]; };
const cstrip = (s, a, b, mat, z0, z1, par) => grid(zs(z0, z1).map((z) => { const p = csec(z); return [V(s * p[a][0], p[a][1], z), V(s * p[b][0], p[b][1], z)]; }), mat, par);
for (const [si, s] of [[0, 1], [1, -1]]) {
  const inD = doors[si].children[0];
  cstrip(s, 0, 1, M.blue, 1.00, DA, car); cstrip(s, 0, 1, M.glass, DA, DB, inD); cstrip(s, 0, 1, M.gloss, DB, -0.50, car); cstrip(s, 0, 1, M.blue, -0.50, -0.86, car);
  cstrip(s, 1, 2, M.gloss, 1.00, 0.20, car); cstrip(s, 1, 2, M.blue, 0.20, -0.86, car);
  cstrip(s, 2, 3, M.glass, 1.00, 0.20, car); cstrip(s, 2, 3, M.blue, 0.20, -0.42, car); cstrip(s, 2, 3, M.glass, -0.42, -0.80, car); cstrip(s, 2, 3, M.blue, -0.80, -0.86, car);
}
const tube = (pts, rad, mat, par = car) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.0), pts.length * 3, rad, 6), mat); m.castShadow = true; par.add(m); return m; };
// ramy kabiny: słupki i krawędź dachu
for (const [si, s] of [[0, 1], [1, -1]]) { const inD = doors[si].children[0]; for (const [i, z0, z1, par, mat, rad] of [[1, 1.0, 0.2, car, M.blue, 0.022], [1, 0.2, -0.86, car, M.blue, 0.018], [0, 1.0, -0.86, car, M.black, 0.012], [0, DA, DB, inD, M.black, 0.014]]) tube(zs(z0, z1, 0.09).map((z) => { const p = csec(z)[i]; return V(s * p[0], p[1], z); }), rad, mat, par); tube([DB, DB - 0.05].flatMap((z) => csec(z).slice(0, 2)).slice(0, 2).map((p) => V(s * p[0], p[1], DB)), 0.02, M.blue, car); }
const box = (sx, sy, sz, mat, x, y, z, rx = 0, ry = 0, rz = 0, par = car) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
const poly = (pts, mat, par = car) => { const g = new THREE.BufferGeometry(), p = []; for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) p.push(q.x, q.y, q.z); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = true; par.add(m); return m; };
const prism = (pts, dx, mat, par = car) => { const o = pts.map((q) => q.clone().add(dx)); poly(pts, mat, par); poly(o, mat, par); for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; poly([pts[i], pts[j], o[j], o[i]], mat, par); } };
for (const [si, s] of [[0, 1], [1, -1]]) {
  const inD = doors[si].children[0];
  // linie drzwi, klamka, lusterko
  for (const z of [DA, DB]) { const y = [0.30, 0.42, 0.55, ySh(z) - 0.06, ySh(z)]; tube(y.map((q) => V(s * (sideX(q, z) + 0.002), q, z)), 0.0045, M.black); }
  tube(zs(DA, DB, 0.1).map((z) => V(s * (sideX(0.302, z) + 0.002), 0.302, z)), 0.0045, M.black);
  box(0.02, 0.025, 0.13, M.black, s * (sideX(0.58, -0.22) + 0.006), 0.58, -0.22, 0, 0, 0, inD);
  box(0.16, 0.028, 0.05, M.black, s * 0.84, 0.735, 0.70, 0, s * 0.25, s * 0.18, inD); box(0.17, 0.09, 0.11, M.blue, s * 0.985, 0.775, 0.68, 0, s * 0.2, 0, inD); box(0.14, 0.066, 0.006, M.gloss, s * 0.975, 0.775, 0.622, 0, s * 0.2, 0, inD);
  // duży wlot przed tylnym kołem
  const on = (z, y, o = 0.006) => V(s * (sideX(y, z) + o), y, z);
  const A = [[0.02, 0.60], [-0.20, 0.355], [-0.54, 0.355], [-0.60, 0.695], [-0.42, 0.69]];
  poly(A.map(([z, y]) => on(z, y, 0.010)), M.black);
  for (let i = 0; i < 3; i++) { const y = 0.43 + i * 0.075; tube([on(-0.14 - 0.05 * (2 - i) + 0.02 * i, y, 0.022), on(-0.55, y, 0.022)], 0.010, M.blue); }
  tube([...A, A[0]].map(([z, y]) => on(z, y, 0.012)), 0.010, M.gloss);
  // płetwy od dachu do ogona
  prism([V(s * 0.50, 1.075, -0.38), V(s * 0.52, 1.09, -0.52), V(s * 0.83, 0.985, -1.55), V(s * 0.86, 0.875, -1.90), V(s * 0.83, 0.85, -1.55), V(s * 0.66, 0.80, -0.90), V(s * 0.52, 0.95, -0.55)], V(s * 0.055, 0, 0), M.blue);
  // obwódki nadkoli
  for (const [z0, z1] of [[ZF - 0.375, ZF + 0.375], [ZR - 0.43, ZR + 0.60]]) tube(zs(z0 + 0.004, z1 - 0.004, 0.03).map((z) => { const y = Math.max(0.19, Math.min(arch(z), ySh(z) - 0.025)); return V(s * (sideX(y, z) + 0.004), y, z); }), 0.014, M.black);
  // lampy chowane: obrys klap
  const lid = [[1.86, 0.46], [1.86, 0.70], [1.58, 0.70], [1.58, 0.46], [1.86, 0.46]];
  const onTop = (z, x) => { const p = sec(z), a = p[5], b = p[6], t = cl(x / a[0], 0, 1); return V(s * x, lerp(b[1], a[1], t) + 0.004, z); };
  tube(lid.flatMap(([z, x], i) => i < 4 ? [0, 0.33, 0.66].map((t) => onTop(lerp(z, lid[i + 1][0], t), lerp(x, lid[i + 1][1], t))) : [onTop(z, x)]), 0.0042, M.black);
  // kierunkowskazy w zderzaku
  box(0.22, 0.052, 0.02, M.amber, s * 0.52, 0.272, NOSE + 0.008); box(0.11, 0.052, 0.022, M.lamp, s * 0.355, 0.272, NOSE + 0.008);
  // tylne lampy okrągłe
  for (const x of [0.72, 0.50]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.04, 40), M.red); m.rotation.x = Math.PI / 2; m.position.set(s * x, 0.665, TAIL - 0.04); car.add(m); const t = new THREE.Mesh(new THREE.TorusGeometry(0.090, 0.010, 10, 40), M.metal); t.position.set(s * x, 0.665, TAIL - 0.062); car.add(t); }
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.2, 28, 1, true), M.metal); ex.rotation.x = Math.PI / 2; ex.position.set(s * 0.24, 0.40, TAIL - 0.09); car.add(ex); const hole = new THREE.Mesh(new THREE.CircleGeometry(0.060, 28), M.black); hole.position.set(s * 0.24, 0.40, TAIL - 0.12); hole.rotation.y = Math.PI; car.add(hole);
  box(0.30, 0.30, 0.012, M.black, s * 0.80, 0.17, ZR - 0.50); box(0.24, 0.25, 0.012, M.black, s * 0.78, 0.17, ZF - 0.44);
  // wnętrze
  box(0.36, 0.55, 0.12, M.inner, s * 0.33, 0.55, -0.22, -0.22); box(0.36, 0.10, 0.48, M.inner, s * 0.33, 0.32, 0.02); box(0.05, 0.12, 0.95, M.inner, s * 0.66, 0.30, 0.19);
  // słupki na spojler i boczne płytki
  box(0.05, 0.24, 0.14, M.blue, s * 0.70, 0.95, -1.88, -0.18); box(0.035, 0.17, 0.40, M.blue, s * 0.945, 1.085, -1.92, -0.05);
}
box(1.50, 0.04, 2.3, M.inner, 0, 0.20, 0.1); box(1.45, 0.45, 0.05, M.inner, 0, 0.45, -0.50); box(1.3, 0.12, 0.24, M.inner, 0, 0.62, 0.76); box(1.2, 0.3, 2.9, M.inner, 0, 0.34, 0.1).visible = false;
const sw = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 40), M.black); sw.position.set(-0.33, 0.66, 0.55); sw.rotation.x = -0.35; car.add(sw);
// spojler: profil skrzydła
{ const prof = [[0.17, 0], [0.12, 0.030], [-0.04, 0.038], [-0.19, 0.022], [-0.19, 0.008], [0.02, -0.012], [0.13, -0.014]];
  grid(Array.from({ length: 21 }, (_, i) => { const x = -0.93 + i * 0.093, bow = 0.035 * Math.pow(x / 0.93, 2); return [...prof, prof[0]].map(([z, y]) => V(x, 1.085 + y + bow * 0.4, -1.92 + z - bow)); }), M.blue, car); }
// żaluzje silnika
for (let i = 0; i < 10; i++) { const z = -0.93 - i * 0.082; box(1.04 + i * 0.012, 0.016, 0.052, M.black, 0, yC(z) + 0.032, z, -0.38); }
// przód: splitter, wlot, chłodnica w masce
box(1.52, 0.035, 0.22, M.black, 0, 0.165, NOSE - 0.05); box(0.56, 0.085, 0.03, M.black, 0, 0.245, NOSE + 0.004);
for (const s of [1, -1]) { const q = (z, x) => { const p = sec(z); return V(s * x, lerp(p[6][1], p[5][1], cl(x / p[5][0], 0, 1)) + 0.006, z); }; grid(zs(1.38, 1.08).map((z) => [q(z, 0.10), q(z, 0.22 + (1.38 - z) * 0.3)]), M.black, car); for (let i = 0; i < 4; i++) { const z = 1.34 - i * 0.07; tube([q(z, 0.11), q(z, 0.21 + (1.38 - z) * 0.3)].map((v) => v.add(V(0, 0.008, 0))), 0.006, M.blue); } }
box(1.70, 0.19, 0.03, M.gloss, 0, 0.665, TAIL - 0.014); box(1.74, 0.20, 0.10, M.black, 0, 0.42, TAIL - 0.01); for (let i = -3; i <= 3; i++) box(0.018, 0.13, 0.28, M.black, i * 0.13, 0.25, TAIL + 0.10, 0.3);
{ const t = document.createElement('canvas'); t.width = 512; t.height = 96; const x = t.getContext('2d'); x.fillStyle = '#f1e6c4'; x.fillRect(0, 0, 512, 96); x.fillStyle = '#111'; x.font = '800 68px "Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NIEBIESKA', 256, 52); const m = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.095), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(t), roughness: 0.5 })); m.material.map.colorSpace = THREE.SRGBColorSpace; m.position.set(0, 0.665, TAIL - 0.032); m.rotation.y = Math.PI; car.add(m); }
// koła: tył większy i szerszy, złote felgi
function wheel(s, z, R, wd) {
  const g = new THREE.Group(), x = s * (wS(z) - wd / 2 + 0.012); g.position.set(x, R, z); car.add(g); wheels.push({ g, s, front: z > 0, R });
  const lathe = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 72), mat); m.rotation.z = -s * Math.PI / 2; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const h = wd / 2, ri = R * 0.72;
  lathe([[ri, -h], [R * 0.93, -h], [R, -h * 0.72], [R, h * 0.72], [R * 0.93, h], [ri, h * 0.94]], M.tyre);
  lathe([[ri * 1.02, h * 0.90], [ri * 1.01, h * 1.02], [ri * 0.90, h * 1.0], [ri * 0.84, h * 0.35], [ri * 0.84, -h]], M.gold);
  const dk = new THREE.Mesh(new THREE.CircleGeometry(ri * 0.86, 48), M.inner); dk.rotation.y = s * Math.PI / 2; dk.position.x = s * h * 0.25; g.add(dk);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ri * 0.66, ri * 0.66, 0.02, 48), M.metal); disc.rotation.z = Math.PI / 2; disc.position.x = s * h * 0.42; g.add(disc);
  for (let i = 0; i < 7; i++) for (const d of [-0.11, 0.11]) { const a = i / 7 * Math.PI * 2 + d, sp = new THREE.Mesh(new THREE.BoxGeometry(0.030, ri * 0.88, 0.024), M.gold); sp.position.set(s * h * 0.78, Math.cos(a) * ri * 0.46, Math.sin(a) * ri * 0.46); sp.rotation.x = a + d * 0.55; sp.castShadow = true; g.add(sp); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(ri * 0.20, ri * 0.24, 0.06, 32), M.gold); hub.rotation.z = Math.PI / 2; hub.position.x = s * h * 0.84; g.add(hub);
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.08, 6), M.metal); nut.rotation.z = Math.PI / 2; nut.position.x = s * h * 0.9; g.add(nut);
}
for (const s of [1, -1]) { wheel(s, ZF, RF, 0.25); wheel(s, ZR, RR, 0.34);
  for (const [z, R] of [[ZF, RF + 0.07], [ZR, RR + 0.075]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(R, 40, 0, Math.PI), M.black); m.rotation.y = Math.PI / 2; m.position.set(s * 0.55, R > 0.4 ? RR : RF, z); car.add(m); } }
// lampy: chowane (podniesione) i rajdowe
const pop = new THREE.Group(), rally = new THREE.Group(); car.add(pop, rally);
for (const s of [1, -1]) { const y = sec(1.72)[5][1]; box(0.25, 0.115, 0.10, M.blue, s * 0.58, y + 0.045, 1.70, 0, 0, 0, pop); box(0.21, 0.080, 0.012, M.lamp, s * 0.58, y + 0.048, 1.755, 0, 0, 0, pop); }
for (const x of [-0.45, -0.15, 0.15, 0.45]) { const g = new THREE.Group(); g.position.set(x, 0.455, NOSE - 0.01); rally.add(g); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.11, 36), M.black); h.rotation.x = Math.PI / 2; g.add(h); const l = new THREE.Mesh(new THREE.SphereGeometry(0.099, 36, 12, 0, 7, 0, Math.PI / 2), M.lamp); l.rotation.x = Math.PI / 2; l.scale.y = 0.4; l.position.z = 0.055; g.add(l); }
return { car, pop, rally, doors, M, wheels };
}
