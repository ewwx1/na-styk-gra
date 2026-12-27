// Wnętrze oglądane z fotela: deska, panel środkowy, boczki, fotele, klatka i drobiazgi. Każde auto ma własny przekrój deski,
// a wykończenie wybiera gracz. Bryły o tym samym materiale są złączone, więc całość to kilkanaście wywołań rysowania.
import * as THREE from '../../vendor/three.module.js';
import { Mesh3, rbox, M4, tube, mask } from './carmesh.js';
import { clamp, lerp, rng } from '../noise.js';

const FN = '"Saira Extra Condensed","Arial Narrow",sans-serif';
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tx = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
// faktury jako mapy wysokości; liczą się raz
const maps = {}, height = (k, f, n = 256) => (maps[k] ||= tx(cv(n, n, (x) => { const im = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = clamp(f(i, j) * 255, 0, 255), o = (j * n + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255; } x.putImageData(im, 0, 0); }), false));
const cells = (seed, m, n) => { const R = rng(seed), P = Array.from({ length: m * m }, (_, i) => [(i % m + R()) * n / m, ((i / m | 0) + R()) * n / m]); return (x, y) => { const cx = Math.floor(x / n * m), cy = Math.floor(y / n * m); let a = 1e9, b = 1e9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const gx = (cx + i + m) % m, gy = (cy + j + m) % m, p = P[gy * m + gx]; let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy); const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); }; };
const grain = () => height('grain', ((c) => (x, y) => 0.25 + Math.min(1, c(x, y) / 3.2) * 0.75)(cells(5, 32, 256)));        // skóra i tworzywo: komórki rozdzielone rowkami
const suede = () => height('suede', ((R) => () => 0.35 + R() * 0.5)(rng(9)));
const cloth = () => height('cloth', (x, y) => 0.3 + 0.7 * ((x >> 2) + (y >> 2) & 1 ? Math.sin((x & 3) / 4 * Math.PI) : Math.sin((y & 3) / 4 * Math.PI)));
export const suit = () => height('suit', (x, y) => { const a = Math.abs(((x + y) % 64) - 32), b = Math.abs(((x - y + 256) % 64) - 32); return 0.35 + 0.65 * Math.min(1, Math.min(a, b) / 9); });  // pikowany kombinezon
export { grain, suede };

// wykończenia: kolor deski, wstawki, faktura, kolor nici
const TRIM = [
  { dash: '#26282c', card: '#2b2d32', seat: null, bump: grain, rough: 0.72, th: null },
  { dash: '#17181a', card: '#1b1c1f', seat: '#1d1e21', bump: suede, rough: 0.98, th: 1 },
  { dash: '#2a221d', card: '#7a4c2c', seat: '#865430', bump: grain, rough: 0.5, th: 1 },
  { dash: '#1b1c1e', card: 'body', seat: '#202226', bump: suede, rough: 0.9, th: null },
];
// materiał tapicerki każdej epoki: krata, paski, jodełka
const CLOTH = {
  w201: (x, w) => { x.fillStyle = '#2d3036'; x.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(120,128,140,.35)'; x.fillRect(i * w / 4 + 6, 0, 10, w); x.fillRect(0, i * w / 4 + 6, w, 10); x.fillStyle = 'rgba(20,21,24,.6)'; x.fillRect(i * w / 4 + 34, 0, 16, w); x.fillRect(0, i * w / 4 + 34, w, 16); } },
  delta: (x, w) => { x.fillStyle = '#23252a'; x.fillRect(0, 0, w, w); const n = 8, q = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { x.fillStyle = (i + j) % 2 ? '#7d2a26' : '#3b3e45'; x.beginPath(); x.moveTo(i * q, j * q); x.lineTo((i + 0.55) * q, j * q); x.lineTo(i * q, (j + 0.55) * q); x.fill(); } },
  p911: (x, w) => { x.fillStyle = '#c9c2b4'; x.fillRect(0, 0, w, w); const q = w / 16; x.fillStyle = '#1d1c1e'; for (let j = 0; j < 16; j += 2) for (let i = 0; i < 16; i += 2) { x.fillRect(i * q, j * q, q, q); x.beginPath(); x.moveTo(i * q + q, j * q); x.lineTo(i * q + 2 * q, j * q); x.lineTo(i * q + q, j * q + q); x.fill(); x.beginPath(); x.moveTo(i * q, j * q + q); x.lineTo(i * q + q, j * q + q); x.lineTo(i * q, j * q + 2 * q); x.fill(); } },   // pepitka
  quattro: (x, w) => { x.fillStyle = '#33312f'; x.fillRect(0, 0, w, w); for (let i = 0; i < 16; i++) { x.fillStyle = i % 4 === 0 ? '#a08a62' : i % 2 ? '#26241f' : '#4a453d'; x.fillRect(i * w / 16, 0, w / 34, w); } },
};
// przekrój deski: [wysokość względem podszybia, cofnięcie od szyby]; zaczyna się przy szybie, kończy przy kolanach
const DASH = {
  w201: [[0.004, 0.02], [0.022, 0.10], [0.030, 0.22], [0.028, 0.355], [0.018, 0.388], [-0.004, 0.402], [-0.050, 0.400], [-0.058, 0.394], [-0.092, 0.394], [-0.100, 0.402], [-0.165, 0.404], [-0.190, 0.392], [-0.235, 0.340], [-0.300, 0.290]],
  delta: [[0.004, 0.02], [0.026, 0.09], [0.034, 0.20], [0.032, 0.310], [0.020, 0.338], [-0.010, 0.344], [-0.040, 0.340], [-0.050, 0.350], [-0.056, 0.392], [-0.072, 0.404], [-0.150, 0.402], [-0.176, 0.388], [-0.225, 0.330], [-0.300, 0.285]],
  quattro: [[0.004, 0.02], [0.018, 0.10], [0.026, 0.24], [0.024, 0.375], [0.004, 0.408], [-0.030, 0.408], [-0.040, 0.372], [-0.085, 0.366], [-0.098, 0.404], [-0.160, 0.408], [-0.185, 0.396], [-0.230, 0.330], [-0.300, 0.290]],
};
const PANEL = (x, w, h, S) => {
  x.fillStyle = '#121316'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle';
  [['OLEJ °C', 0.55, ['50', '100', '150']], ['CIŚN.', 0.62, ['0', '4', '8']], [S.boost ? 'BAR' : 'VOLT', S.boost ? 0.3 : 0.7, S.boost ? ['0', '1', '2'] : ['10', '13', '16']]].forEach(([t, v, n], i) => {
    const cx = w * (0.2 + i * 0.3), cy = h * 0.27, r = w * 0.125; x.fillStyle = '#0a0b0d'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.lineWidth = 9; x.strokeStyle = '#8d9197'; x.stroke(); x.strokeStyle = '#f3efe4'; for (let k = 0; k <= 10; k++) { const a = 2.36 + k / 10 * 4.71, q = k % 5 ? 0.86 : 0.76; x.lineWidth = k % 5 ? 3 : 6; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93); x.lineTo(cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q); x.stroke(); }
    x.fillStyle = '#f3efe4'; x.font = `600 30px ${FN}`; n.forEach((s, k) => { const a = 2.36 + k / 2 * 4.71; x.fillText(s, cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55); }); x.fillStyle = '#a7abb5'; x.fillText(t, cx, cy + r * 0.78);
    const a = 2.36 + v * 4.71; x.strokeStyle = '#ff5a2a'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); x.stroke(); x.lineCap = 'butt'; x.fillStyle = '#26282c'; x.beginPath(); x.arc(cx, cy, 13, 0, 7); x.fill(); });
  ['ZAPŁON', 'POMPA', 'WENT.', 'LAMPY', 'INTER.'].forEach((t, i) => { const cx = w * (0.12 + i * 0.19); x.fillStyle = '#d7d2c6'; x.font = `600 29px ${FN}`; x.fillText(t, cx, h * 0.555); x.fillStyle = i < 4 ? '#5fd35a' : '#3a2a22'; x.beginPath(); x.arc(cx, h * 0.79, 9, 0, 7); x.fill(); });
  x.strokeStyle = '#3a3d43'; x.lineWidth = 4; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#c2412a'; x.fillRect(w * 0.06, h * 0.88, w * 0.12, 26); x.fillStyle = '#d7d2c6'; x.font = `600 27px ${FN}`; x.textAlign = 'left'; x.fillText('GAŚNICA', w * 0.2, h * 0.905); x.fillText('BEZPIECZNIKI', w * 0.52, h * 0.905); for (const [a, b] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) { x.fillStyle = '#7b7f86'; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); }
};

export function buildInterior({ car, G, std, own, acc }) {
  const { S, dy, spec } = car, T = TRIM[spec.trim | 0] || TRIM[0], id = spec.base, body = car.mats.paint.color, C = S.cowl, Z = S.cowlZ, bare = spec.trim === 3, hw = spec.bodyW / 2;
  const B = { dash: new Mesh3(), card: new Mesh3(), seat: new Mesh3(), blk: new Mesh3(), steel: new Mesh3(), acc: new Mesh3(), pad: new Mesh3(), roof: new Mesh3(), wood: new Mesh3(), sew: new Mesh3() };
  const cover = (o, bump, sc, k = 1) => { const b = bump().clone(); b.repeat.set(sc, sc); b.needsUpdate = true; own.push(b); return std({ ...o, bumpMap: b, bumpScale: k }); };
  const mat = {
    dash: cover({ color: T.dash, roughness: T.rough }, T.bump, 9, 0.8), card: T.card === 'body' ? std({ color: body.clone().multiplyScalar(0.8), roughness: 0.42 }) : cover({ color: T.card, roughness: T.rough }, T.bump, 9, 0.8), blk: std({ color: '#141518', roughness: 0.55 }), steel: std({ color: '#aeb2b8', roughness: 0.32, metalness: 0.85 }),
    pad: cover({ color: '#1a1b1e', roughness: 0.95 }, suede, 4, 1), roof: cover({ color: bare ? '#c9c6bd' : '#3a3b3f', roughness: 0.95 }, bare ? grain : cloth, 7, 0.7), acc, sew: std({ color: T.th ? '#d8481f' : '#6d7178', roughness: 0.8 }),
  };
  if (T.seat) mat.seat = cover({ color: T.seat, roughness: T.rough }, T.bump, 10, 0.8); else { const t = tx(cv(256, 256, CLOTH[id] || CLOTH.w201)); t.repeat.set(5, 5); own.push(t); mat.seat = cover({ color: '#ffffff', map: t, roughness: 0.95 }, cloth, 10, 0.8); }
  if (id === 'w201' && !bare) { const t = tx(cv(512, 128, (x, w, h) => { x.fillStyle = '#4a2a17'; x.fillRect(0, 0, w, h); const R = rng(4); for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(${R() > 0.5 ? '20,9,4' : '140,86,46'},${0.1 + R() * 0.25})`; x.lineWidth = 0.6 + R() * 2.4; const y = R() * h, a = R() * 9, p = R() * 6; x.beginPath(); for (let k = 0; k <= 16; k++) x.lineTo(k * w / 16, y + Math.sin(k * 0.7 + p) * a); x.stroke(); } })); own.push(t); mat.wood = std({ map: t, roughness: 0.22 }); } else mat.wood = id === 'delta' ? mat.seat : mat.blk;

  // deska: przekrój przeciągnięty przez szerokość kabiny, przy boczkach lekko zawinięty do kierowcy
  const P = DASH[id] || DASH.w201, W = hw * S.bw - 0.075, len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (a, b, q, nx = 40) => q.grid(nx, b - a, (u, v) => { const x = lerp(-W, W, u), i = a + Math.round(v * (b - a)), e = Math.pow(Math.abs(x) / W, 8) * 0.02; return [x, C + P[i][0] - e * 0.4, Z - P[i][1] - e, x, len[i]]; });
  const strip = { w201: [7, 9], delta: [4, 7], quattro: [6, 8] }[id] || [7, 9]; at(0, strip[0], B.dash); at(strip[0], strip[1], id === 'w201' || id === 'delta' ? B.wood : B.dash); at(strip[1], P.length - 1, B.dash);
  // przeszycie wzdłuż krawędzi deski
  const seam = P[id === 'delta' ? 4 : 4]; for (let i = 0; i < 74; i++) { const x = lerp(-W + 0.03, W - 0.03, i / 73); if (T.th || bare) B.sew.add(rbox(0.010, 0.0022, 0.0022, 0.0008), M4(x, C + seam[0] + 0.0045, Z - seam[1] - 0.001)); }
  // nawiewy
  const vent = (x, y, w, h, z) => { B.blk.add(rbox(w + 0.016, h + 0.016, 0.018, 0.005), M4(x, y, z)); for (let i = 0; i < 5; i++) B.steel.add(rbox(w - 0.004, 0.0022, 0.010, 0.0008), M4(x, y + (i - 2) * h / 5, z - 0.011, 0.5)); B.blk.add(rbox(0.004, h, 0.012, 0.001), M4(x - w * 0.18, y, z - 0.012)); B.blk.add(rbox(0.004, h, 0.012, 0.001), M4(x + w * 0.18, y, z - 0.012)); };
  const vz = Z - 0.404; for (const s of [1, -1]) vent(s * (W - 0.075), C - 0.128, 0.098, 0.046, vz - 0.002);
  // panel środkowy: trzy zegary i przełączniki z osłoną zapłonu
  const cx = -0.045, pan = new THREE.Group(); pan.position.set(cx, C - 0.118 + dy, Z - 0.424); pan.rotation.set(0.20, Math.PI, 0); G.add(pan); B.dash.add(rbox(0.268, 0.236, 0.05, 0.016), M4(cx, C - 0.118, Z - 0.397, -0.20));
  const pt = tx(cv(1024, 872, (x, w, h) => PANEL(x, w, h, spec))); own.push(pt); const pm = mask(new THREE.MeshStandardMaterial({ map: pt, emissive: '#ffffff', emissiveMap: pt, emissiveIntensity: 0.30, roughness: 0.55 })); own.push(pm); const face = new THREE.Mesh(new THREE.PlaneGeometry(0.246, 0.2095), pm); face.position.z = 0.0005; pan.add(face);
  const loc = (x, y, z, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(cx, C - 0.118, Z - 0.424), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.20, Math.PI, 0)), new THREE.Vector3(1, 1, 1)).multiply(M4(x, y, z, rx));
  for (let i = 0; i < 5; i++) { const x = (0.12 + i * 0.19 - 0.5) * 0.246, y = (0.5 - 0.675) * 0.2095; B.steel.add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, 6), loc(x, y, 0.003, Math.PI / 2)); B.steel.add(new THREE.CylinderGeometry(0.0022, 0.0032, 0.020, 10), loc(x, y + (i < 4 ? 0.005 : -0.005), 0.012, Math.PI / 2 - (i < 4 ? 0.45 : -0.45))); if (!i) { B.acc.add(rbox(0.004, 0.024, 0.022, 0.0015), loc(x - 0.010, y, 0.012)); B.acc.add(rbox(0.004, 0.024, 0.022, 0.0015), loc(x + 0.010, y, 0.012)); } }
  // licznik pilota i uchwyt przed nim
  const trip = tx(cv(512, 192, (x, w, h) => { x.fillStyle = '#0a0b0d'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffb02e'; x.font = `600 128px ${FN}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('0.00', w * 0.32, h * 0.46); x.fillText('12.84', w * 0.74, h * 0.46); x.fillStyle = '#8a8d94'; x.font = `600 30px ${FN}`; x.fillText('ODCINEK', w * 0.32, h * 0.88); x.fillText('RAZEM KM', w * 0.74, h * 0.88); })); own.push(trip); const tm = mask(new THREE.MeshStandardMaterial({ map: trip, emissive: '#ffffff', emissiveMap: trip, emissiveIntensity: 0.55, roughness: 0.4 })); own.push(tm);
  B.blk.add(rbox(0.186, 0.076, 0.06, 0.010), M4(-0.36, C + 0.052, Z - 0.335, 0.30)); const tf = new THREE.Mesh(new THREE.PlaneGeometry(0.164, 0.0615), tm); tf.applyMatrix4(M4(-0.36, C + 0.052 + dy, Z - 0.335, 0.30).multiply(M4(0, 0, -0.0306, 0, Math.PI))); G.add(tf); for (const q of [-0.05, 0, 0.05]) B.acc.add(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 12), M4(-0.36, C + 0.052, Z - 0.335, 0.30).multiply(M4(q, 0.040, 0)));
  B.steel.add(tube([[-0.17, C - 0.075, Z - 0.402], [-0.18, C - 0.072, Z - 0.452], [-0.54, C - 0.072, Z - 0.452], [-0.55, C - 0.075, Z - 0.402]], 0.010, 10, 30)); B.pad.add(tube([[-0.24, C - 0.072, Z - 0.452], [-0.48, C - 0.072, Z - 0.452]], 0.0135, 12, 6));

  // boczki: pod linią szyb, z podłokietnikiem, wstawką i pasem do zamykania
  const bx = hw * 0.985 * S.bw - 0.072, z0 = Z - 0.36, z1 = S.doors === 2 ? -0.86 : -0.72, y0 = 0.42, y1 = C - 0.012, prof = (y) => (bare ? 0 : 0.030 * Math.exp(-(((y - 0.70) / 0.045) ** 2)) + 0.012 * clamp((y - 0.80) / 0.1, 0, 1));
  for (const s of [1, -1]) {
    const wall = (q, a, b, off) => q.grid(16, 14, (u, v) => { const z = lerp(z0, z1, s > 0 ? 1 - u : u), y = lerp(a, b, v); return [s * (bx - prof(y) - off), y, z, z, y]; }); wall(B.card, y0, y1, 0.012); if (!bare) { wall(B.seat, 0.755, 0.865, 0.0145); wall(B.card, 0.44, 0.60, 0.018); }
    B.card.grid(6, 6, (u, v) => { const z = lerp(Z + 0.02, z0 - 0.03, s > 0 ? 1 - u : u), y = lerp(0.30, C - 0.10, v); return [s * (bx - 0.014), y, z, z, y]; }); B.card.grid(6, 3, (u, v) => { const z = lerp(z0, z1, s > 0 ? 1 - u : u), y = lerp(0.30, y0 + 0.01, v); return [s * (bx - 0.013), y, z, z, y]; }); // bok wnęki na nogi i próg
    B.pad.add(tube([[s * (bx - 0.022), y1 + 0.004, z0 + 0.02], [s * (bx - 0.022), y1 + 0.006, z1]], 0.021, 10, 8)); // miękka listwa pod szybą
    if (bare) { for (let i = 0; i < 4; i++) B.steel.add(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 6), M4(s * (bx - 0.015), 0.50 + (i % 2) * 0.36, i < 2 ? z0 - 0.06 : z1 + 0.10, 0, 0, Math.PI / 2)); for (const y of [0.56, 0.80]) B.steel.add(rbox(0.012, 0.012, (z0 - z1) * 0.8, 0.003), M4(s * (bx - 0.018), y, (z0 + z1) / 2)); }
    B.acc.add(tube([[s * (bx - 0.02), 0.742, 0.02], [s * (bx - 0.062), 0.748, -0.05], [s * (bx - 0.062), 0.748, -0.13], [s * (bx - 0.02), 0.742, -0.20]], 0.0085, 8, 20)); // pas
    B.steel.add(rbox(0.012, 0.022, 0.075, 0.004), M4(s * (bx - 0.026), 0.842, 0.14)); B.blk.add(rbox(0.008, 0.045, 0.11, 0.006), M4(s * (bx - 0.020), 0.842, 0.14)); // klamka
    B.steel.add(new THREE.CylinderGeometry(0.017, 0.020, 0.014, 20), M4(s * (bx - 0.045), 0.70, 0.17, 0, 0, Math.PI / 2)); B.steel.add(rbox(0.007, 0.012, 0.095, 0.003), M4(s * (bx - 0.054), 0.678, 0.135, -0.5)); B.blk.add(new THREE.SphereGeometry(0.013, 14, 10), M4(s * (bx - 0.066), 0.655, 0.095)); // korbka szyby
    // otulina klatki przy głowie i słupku, spinana opaskami
    const rx = hw * S.rw - 0.06, ry = S.roof - 0.055, a = [s * (bx - 0.012), C + 0.03, Z - 0.185], b = [s * (rx + 0.022), ry + 0.012, S.roofF - 0.01], q = (t) => a.map((v, i) => lerp(v, b[i], t)); B.pad.add(tube([q(0.10), q(0.94)], 0.0165, 14, 8)); for (const t of [0.14, 0.78]) B.acc.add(tube([q(t), q(t + 0.014)], 0.0174, 14, 2)); B.pad.add(tube([[s * rx, ry, S.roofF - 0.10], [s * rx, ry, S.roofF - 0.60]], 0.033, 12, 8));
    // osłona przeciwsłoneczna
    B.roof.add(rbox(0.36, 0.012, 0.13, 0.005), M4(s * 0.31, S.roof - 0.062, S.roofF - 0.055, 0.32));
  }
  B.roof.grid(12, 12, (u, v) => { const x = lerp(1, -1, u) * (hw * S.rw - 0.03), z = lerp(S.roofF - 0.02, S.roofF - 1.05, v); return [x, S.roof - 0.036 - 0.022 * Math.pow(Math.abs(u - 0.5) * 2, 4), z, x, z]; });
  // lusterko: odbija jasną tylną szybę
  const my = S.roof - 0.105, mz = S.roofF - 0.055; B.blk.add(rbox(0.235, 0.066, 0.022, 0.012), M4(-0.02, my, mz, 0.05, -0.26)); B.blk.add(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 10), M4(-0.02, my + 0.045, mz + 0.022, 0.5));
  const mt = tx(cv(512, 128, (x, w, h) => { x.fillStyle = '#16181c'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, h * 0.2, 0, h * 0.75); g.addColorStop(0, '#7f8b98'); g.addColorStop(0.55, '#4b5148'); g.addColorStop(1, '#23251f'); x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.24, h * 0.72); x.lineTo(w * 0.32, h * 0.24); x.lineTo(w * 0.72, h * 0.24); x.lineTo(w * 0.80, h * 0.72); x.fill(); x.strokeStyle = '#0b0c0e'; x.lineWidth = 9; x.beginPath(); x.moveTo(w * 0.30, h * 0.72); x.lineTo(w * 0.70, h * 0.2); x.stroke(); })); own.push(mt); const mm = mask(new THREE.MeshStandardMaterial({ map: mt, emissive: '#ffffff', emissiveMap: mt, emissiveIntensity: 0.16, roughness: 0.12, metalness: 0.4 })); own.push(mm); const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.218, 0.052), mm); mir.applyMatrix4(M4(-0.02, my + dy, mz, 0.05, -0.26).multiply(M4(0, 0, -0.0117, 0, Math.PI))); G.add(mir);

  // kubełek pilota i pasy; fotel kierowcy jest za plecami
  const sx = -0.35; B.seat.add(rbox(0.36, 0.60, 0.07, 0.03), M4(sx, 0.86, -0.375, -0.24)); for (const q of [1, -1]) { B.seat.add(rbox(0.09, 0.50, 0.17, 0.04), M4(sx + q * 0.225, 0.82, -0.33, -0.24, q * 0.25)); B.seat.add(rbox(0.09, 0.15, 0.46, 0.04), M4(sx + q * 0.225, 0.56, -0.12, 0, 0, q * 0.2)); B.pad.add(rbox(0.08, 0.17, 0.12, 0.035), M4(sx + q * 0.17, 1.175, -0.42, -0.2, q * 0.45)); B.acc.add(rbox(0.048, 0.40, 0.006, 0.002), M4(sx + q * 0.085, 0.865, -0.138, -0.18, 0, q * 0.05)); B.steel.add(rbox(0.056, 0.030, 0.010, 0.003), M4(sx + q * 0.080, 0.82, -0.130, -0.18)); }
  B.acc.add(rbox(0.36, 0.048, 0.010, 0.002), M4(sx, 0.665, -0.105, -0.1)); B.steel.add(new THREE.CylinderGeometry(0.030, 0.030, 0.016, 24), M4(sx, 0.67, -0.094, Math.PI / 2 - 0.1)); B.seat.add(rbox(0.34, 0.28, 0.07, 0.03), M4(sx, 1.14, -0.44, -0.2));
  // hamulec ręczny rajdowy, gaśnica, pedały i podłoga z blachy
  B.steel.add(new THREE.CylinderGeometry(0.009, 0.011, 0.30, 14), M4(-0.055, 0.80, 0.045, 0.12)); B.pad.add(new THREE.CylinderGeometry(0.017, 0.016, 0.12, 18), M4(-0.055, 0.915, 0.059, 0.12)); B.acc.add(new THREE.CylinderGeometry(0.0175, 0.0175, 0.012, 18), M4(-0.055, 0.980, 0.067, 0.12)); B.steel.add(rbox(0.05, 0.05, 0.12, 0.008), M4(-0.055, 0.665, 0.03));
  B.acc.add(new THREE.CylinderGeometry(0.055, 0.055, 0.30, 24), M4(-0.10, 0.47, 0.30, 0, 0, Math.PI / 2)); for (const [x, w] of [[0.24, 0.055], [0.35, 0.065], [0.455, 0.065]]) { B.steel.add(rbox(w, 0.085, 0.010, 0.004), M4(x, 0.48, Z - 0.17, 0.35)); B.blk.add(rbox(0.014, 0.18, 0.012, 0.004), M4(x, 0.59, Z - 0.135, 0.1)); } B.blk.add(rbox(1.30, 0.008, 1.5, 0.002), M4(0, 0.36, -0.10)); for (const x of [0.35, -0.35]) for (let i = 0; i < 9; i++) B.steel.add(rbox(0.30, 0.004, 0.008, 0.0015), M4(x, 0.367, 0.44 - i * 0.03));

  for (const k in B) if (B[k].i.length) { const o = new THREE.Mesh(B[k].geo(dy, k === 'dash' || k === 'card' ? 0.35 : 0.5), mat[k]); o.receiveShadow = true; G.add(o); }
  return { mat, trim: T };
}
