// Wnętrze oglądane z fotela: deska, panel środkowy, boczki, fotele, klatka i drobiazgi. Każde auto ma własny przekrój deski,
// a wykończenie wybiera gracz. Bryły o tym samym materiale są złączone, więc całość to kilkanaście wywołań rysowania.
import * as THREE from '../../vendor/three.module.js';
import { Mesh3, rbox, M4, tube, mask } from './carmesh.js';
import { clamp, lerp, rng } from '../noise.js';
import { cabinOf, trimOf, rallied } from './wnetrza.js';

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
// perforowana skóra: regularne dziurki na ziarnie
const perf = () => height('perf', ((g) => (x, y) => { const dx = (x % 16) - 8, dy = ((y + ((x >> 4) & 1) * 8) % 16) - 8; return dx * dx + dy * dy < 10 ? 0.05 : 0.6 + Math.min(1, g(x, y) / 3.2) * 0.35; })(cells(5, 32, 256)));
const BUMPS = { grain, suede, cloth };
export { grain, suede };

// materiał tapicerki każdej epoki: krata, paski, jodełka
const CLOTH = {
  w201: (x, w) => { x.fillStyle = '#2d3036'; x.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(120,128,140,.35)'; x.fillRect(i * w / 4 + 6, 0, 10, w); x.fillRect(0, i * w / 4 + 6, w, 10); x.fillStyle = 'rgba(20,21,24,.6)'; x.fillRect(i * w / 4 + 34, 0, 16, w); x.fillRect(0, i * w / 4 + 34, w, 16); } },
  delta: (x, w) => { x.fillStyle = '#23252a'; x.fillRect(0, 0, w, w); const n = 8, q = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { x.fillStyle = (i + j) % 2 ? '#7d2a26' : '#3b3e45'; x.beginPath(); x.moveTo(i * q, j * q); x.lineTo((i + 0.55) * q, j * q); x.lineTo(i * q, (j + 0.55) * q); x.fill(); } },
  p911: (x, w) => { x.fillStyle = '#c9c2b4'; x.fillRect(0, 0, w, w); const q = w / 16; x.fillStyle = '#1d1c1e'; for (let j = 0; j < 16; j += 2) for (let i = 0; i < 16; i += 2) { x.fillRect(i * q, j * q, q, q); x.beginPath(); x.moveTo(i * q + q, j * q); x.lineTo(i * q + 2 * q, j * q); x.lineTo(i * q + q, j * q + q); x.fill(); x.beginPath(); x.moveTo(i * q, j * q + q); x.lineTo(i * q + q, j * q + q); x.lineTo(i * q, j * q + 2 * q); x.fill(); } },   // pepitka
  quattro: (x, w) => { x.fillStyle = '#33312f'; x.fillRect(0, 0, w, w); for (let i = 0; i < 16; i++) { x.fillStyle = i % 4 === 0 ? '#a08a62' : i % 2 ? '#26241f' : '#4a453d'; x.fillRect(i * w / 16, 0, w / 34, w); } },
};
// drewno: zebrano w równe słoje, orzech czeczotowy w plamy i wiry
const WOOD = {
  zebrano: (x, w, h) => { x.fillStyle = '#7a3f1c'; x.fillRect(0, 0, w, h); const R = rng(4); for (let i = 0; i < 120; i++) { x.strokeStyle = `rgba(${R() > 0.42 ? '28,11,3' : '196,124,62'},${0.18 + R() * 0.42})`; x.lineWidth = 0.6 + R() * 3; const y = R() * h, a = R() * 3, p = R() * 6; x.beginPath(); for (let k = 0; k <= 16; k++) x.lineTo(k * w / 16, y + Math.sin(k * 0.5 + p) * a); x.stroke(); } },
  burl: (x, w, h) => { x.fillStyle = '#4e1f0d'; x.fillRect(0, 0, w, h); const R = rng(11); for (let i = 0; i < 520; i++) { const px = R() * w, py = R() * h, r = 2 + R() * 13; x.strokeStyle = `rgba(${R() > 0.5 ? '18,6,2' : '176,92,38'},${0.2 + R() * 0.4})`; x.lineWidth = 0.8 + R() * 2.4; x.beginPath(); x.ellipse(px, py, r * (1 + R()), r * 0.5, R() * 3.14, 0, 2 + R() * 4); x.stroke(); } },
};
const RALLY = (x, w, h, S) => {
  x.fillStyle = '#121316'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle';
  [['OLEJ °C', 0.55, ['50', '100', '150']], ['CIŚN.', 0.62, ['0', '4', '8']], [S.boost ? 'BAR' : 'VOLT', S.boost ? 0.3 : 0.7, S.boost ? ['0', '1', '2'] : ['10', '13', '16']]].forEach(([t, v, n], i) => {
    const cx = w * (0.2 + i * 0.3), cy = h * 0.27, r = w * 0.125; x.fillStyle = '#0a0b0d'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.lineWidth = 9; x.strokeStyle = '#8d9197'; x.stroke(); x.strokeStyle = '#f3efe4'; for (let k = 0; k <= 10; k++) { const a = 2.36 + k / 10 * 4.71, q = k % 5 ? 0.86 : 0.76; x.lineWidth = k % 5 ? 3 : 6; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93); x.lineTo(cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q); x.stroke(); }
    x.fillStyle = '#f3efe4'; x.font = `600 30px ${FN}`; n.forEach((s, k) => { const a = 2.36 + k / 2 * 4.71; x.fillText(s, cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55); }); x.fillStyle = '#a7abb5'; x.fillText(t, cx, cy + r * 0.78);
    const a = 2.36 + v * 4.71; x.strokeStyle = '#ff5a2a'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); x.stroke(); x.lineCap = 'butt'; x.fillStyle = '#26282c'; x.beginPath(); x.arc(cx, cy, 13, 0, 7); x.fill(); });
  ['ZAPŁON', 'POMPA', 'WENT.', 'LAMPY', 'INTER.'].forEach((t, i) => { const cx = w * (0.12 + i * 0.19); x.fillStyle = '#d7d2c6'; x.font = `600 29px ${FN}`; x.fillText(t, cx, h * 0.555); x.fillStyle = i < 4 ? '#5fd35a' : '#3a2a22'; x.beginPath(); x.arc(cx, h * 0.79, 9, 0, 7); x.fill(); });
  x.strokeStyle = '#3a3d43'; x.lineWidth = 4; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#c2412a'; x.fillRect(w * 0.06, h * 0.88, w * 0.12, 26); x.fillStyle = '#d7d2c6'; x.font = `600 27px ${FN}`; x.textAlign = 'left'; x.fillText('GAŚNICA', w * 0.2, h * 0.905); x.fillText('BEZPIECZNIKI', w * 0.52, h * 0.905); for (const [a, b] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) { x.fillStyle = '#7b7f86'; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); }
};

// konsole seryjne: ramka z drewna, pokrętła, radio; bez żadnych napisów marek
const knob = (x, cx, cy, r) => { x.fillStyle = '#0c0d0f'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.lineWidth = 6; x.strokeStyle = '#3c3f45'; x.stroke(); x.strokeStyle = '#e8e4da'; x.lineWidth = 7; x.beginPath(); x.moveTo(cx, cy - r * 0.25); x.lineTo(cx, cy - r * 0.85); x.stroke(); };
const radio = (x, px, py, w, h, amber) => { x.fillStyle = '#0d0e11'; x.fillRect(px, py, w, h); x.strokeStyle = '#4a4d54'; x.lineWidth = 4; x.strokeRect(px, py, w, h); x.fillStyle = amber ? '#c9741c' : '#6f8f6a'; x.fillRect(px + w * 0.28, py + h * 0.14, w * 0.44, h * 0.28); x.fillStyle = '#1c1d22'; x.fillText('FM 98.8', px + w * 0.5, py + h * 0.29); x.fillStyle = '#2b2d33'; for (let i = 0; i < 6; i++) x.fillRect(px + w * (0.07 + i * 0.148), py + h * 0.56, w * 0.11, h * 0.18); for (const q of [0.11, 0.89]) { x.fillStyle = '#34363d'; x.beginPath(); x.arc(px + w * q, py + h * 0.29, h * 0.14, 0, 7); x.fill(); } x.fillStyle = '#05060a'; x.fillRect(px + w * 0.2, py + h * 0.83, w * 0.6, h * 0.07); };
const keys = (x, px, py, n, w, on) => { for (let i = 0; i < n; i++) { x.fillStyle = '#131417'; x.fillRect(px + i * w, py, w - 8, 56); x.fillStyle = i === on ? '#ff9a2e' : '#54575e'; x.fillRect(px + i * w + 10, py + 10, w - 28, 9); } };
const STACKS = {
  klima: (x, w, h, S, wood) => { x.drawImage(wood, 0, 0, w, h); x.fillStyle = '#121316'; x.fillRect(40, 24, w - 80, 70); keys(x, 70, 31, 8, 115, 1); for (let i = 0; i < 3; i++) knob(x, w * (0.24 + i * 0.26), 270, 92); x.fillStyle = '#f3efe4'; x.font = `600 40px ${FN}`; ['TEMP', 'NAWIEW', 'POWIETRZE'].forEach((t, i) => x.fillText(t, w * (0.24 + i * 0.26), 390)); x.font = `600 44px ${FN}`; radio(x, 130, 440, w - 260, 270, false); x.fillStyle = '#0c0c0e'; x.fillRect(130, 744, w - 260, 100); },
  diff: (x, w, h, S, wood) => { x.fillStyle = '#17181b'; x.fillRect(0, 0, w, h); x.drawImage(wood, 40, 30, w - 80, 150); keys(x, 80, 76, 3, 110, -1); x.fillStyle = '#050506'; x.fillRect(470, 92, 480, 22); x.font = `600 44px ${FN}`; radio(x, 60, 220, w - 120, 250, true); knob(x, 200, 640, 96); x.strokeStyle = '#ff8a1e'; x.lineWidth = 14; x.beginPath(); x.moveTo(512, 540); x.lineTo(512, 750); for (const y of [560, 730]) { x.moveTo(430, y); x.lineTo(594, y); } x.stroke(); x.fillStyle = '#ff8a1e'; for (const [px, py] of [[430, 560], [594, 560], [430, 730], [594, 730]]) x.fillRect(px - 18, py - 34, 36, 68); x.fillStyle = '#d8d2c2'; for (let i = 0; i < 2; i++) { x.fillRect(730 + i * 100, 540, 60, 200); x.fillStyle = '#b8611a'; x.fillRect(730 + i * 100, 640, 60, 24); x.fillStyle = '#d8d2c2'; } keys(x, 80, 790, 5, 175, 0); },
  radio: (x, w, h) => { x.fillStyle = '#101114'; x.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) { const y = 52 + i * 92; x.fillStyle = '#2a2c31'; x.fillRect(40, y, 340, 16); x.fillStyle = i === 0 ? '#c8281e' : i === 1 ? '#2f6fc0' : '#d8d2c2'; x.fillRect(90 + i * 80, y - 20, 26, 56); } x.font = `600 44px ${FN}`; radio(x, 440, 30, 540, 270, true); },
};
export function buildInterior({ car, G, std, own, acc }) {
  const { S, dy, spec } = car, T = trimOf(spec), K = cabinOf(spec), id = spec.base, body = car.mats.paint.color, C = S.cowl, Z = S.cowlZ, bare = T.index === 3, rally = rallied(spec, car.liv), hw = spec.bodyW / 2;
  const B = { dash: new Mesh3(), card: new Mesh3(), seat: new Mesh3(), mid: new Mesh3(), blk: new Mesh3(), steel: new Mesh3(), cage: new Mesh3(), acc: new Mesh3(), pad: new Mesh3(), pillar: new Mesh3(), roof: new Mesh3(), wood: new Mesh3(), sew: new Mesh3(), floor: new Mesh3() };
  const cover = (o, bump, sc, k = 1) => { const b = bump().clone(); b.repeat.set(sc, sc); b.needsUpdate = true; own.push(b); return std({ ...o, bumpMap: b, bumpScale: k }); };
  const soft = BUMPS[T.bump], skin = { roughness: T.rough, envMapIntensity: T.env };
  const mat = {
    dash: cover({ color: T.dash, ...skin, roughness: Math.max(T.rough, 0.5) }, soft, 9, T.depth), card: T.card === 'body' ? std({ color: body.clone().multiplyScalar(0.8), roughness: 0.42, envMapIntensity: 0.8 }) : cover({ color: T.card, ...skin }, soft, 9, T.depth),
    blk: std({ color: '#141518', roughness: 0.55 }), steel: std({ color: '#aeb2b8', roughness: 0.32, metalness: 0.85 }), cage: std({ color: '#8d9095', roughness: 0.42, metalness: 0.65 }),
    pad: cover({ color: '#1a1b1e', roughness: 0.95 }, suede, 4, 1), roof: cover({ color: bare ? '#c9c6bd' : '#3a3b3f', roughness: 0.95 }, bare ? grain : cloth, 7, 0.7), acc, sew: std({ color: T.sew, roughness: 0.75 }),
    floor: bare ? std({ color: T.carpet, roughness: 0.5, metalness: 0.7 }) : cover({ color: T.carpet, roughness: 1, envMapIntensity: 0.1 }, suede, 8, 1.6),
  };
  mat.pillar = bare ? mat.pad : mat.card;
  if (T.seat === 'cloth') { const t = tx(cv(256, 256, CLOTH[id] || CLOTH.w201)); t.repeat.set(5, 5); own.push(t); mat.seat = cover({ color: '#ffffff', map: t, roughness: 0.95, envMapIntensity: 0.2 }, cloth, 10, 0.8); mat.mid = mat.seat; } else { mat.seat = cover({ color: T.seat, ...skin }, soft, 10, T.depth); mat.mid = T.index === 2 ? cover({ color: T.seat, ...skin }, perf, 7, 1.1) : mat.seat; }
  // drewno tylko tam, gdzie auto je miało; goła blacha go nie ma
  const wood = !bare && K.wood ? cv(512, 256, WOOD[K.wood]) : null;
  if (wood) { const t = tx(wood); own.push(t); mat.wood = std({ map: t, roughness: 0.16, envMapIntensity: 0.8 }); } else mat.wood = id === 'delta' ? mat.seat : mat.dash;
  const sew = (x, y, z, n, dx, dyy, dz, rz = 0) => { for (let i = 0; i < n; i++) B.sew.add(new THREE.BoxGeometry(dx ? 0.008 : 0.0022, dyy ? 0.008 : 0.0022, dz ? 0.008 : 0.0022), M4(x + i * dx, y + i * dyy, z + i * dz, 0, 0, rz)); };

  // deska: przekrój przeciągnięty przez szerokość kabiny, przy boczkach lekko zawinięty do kierowcy
  const P = K.dash, W = hw * S.bw - 0.075, len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (a, b, q, nx = 40) => q.grid(nx, b - a, (u, v) => { const x = lerp(-W, W, u), i = a + Math.round(v * (b - a)), e = Math.pow(Math.abs(x) / W, 8) * 0.02; return [x, C + P[i][0] - e * 0.4, Z - P[i][1] - e, x, len[i]]; });
  const strip = K.strip; at(0, strip[0], B.dash); at(strip[0], strip[1], B.wood); at(strip[1], P.length - 1, B.dash);
  // przeszycie wzdłuż krawędzi deski
  const seam = P[4]; for (let i = 0; i < 110; i++) { const x = lerp(-W + 0.03, W - 0.03, i / 109); B.sew.add(new THREE.BoxGeometry(0.007, 0.0014, 0.0014), M4(x, C + seam[0] + 0.0040, Z - seam[1] - 0.001)); }
  // nawiewy
  const vent = (x, y, w, h, z) => { B.blk.add(rbox(w + 0.016, h + 0.016, 0.018, 0.005), M4(x, y, z)); for (let i = 0; i < 5; i++) B.steel.add(rbox(w - 0.004, 0.0022, 0.010, 0.0008), M4(x, y + (i - 2) * h / 5, z - 0.011, 0.5)); B.blk.add(rbox(0.004, h, 0.012, 0.001), M4(x - w * 0.18, y, z - 0.012)); B.blk.add(rbox(0.004, h, 0.012, 0.001), M4(x + w * 0.18, y, z - 0.012)); };
  const vz = Z - 0.404; for (const s of [1, -1]) vent(s * (W - 0.075), C - 0.128, 0.098, 0.046, vz - 0.002);
  // konsola środkowa: tablica z rysunkiem i bryły pokręteł albo przełączników
  const stack = rally && (id === 'delta' || bare) ? 'rally' : K.stack === 'rally' ? 'radio' : K.stack, low = stack === 'radio', cx = low ? -0.055 : -0.045, cy = C - (low ? 0.100 : 0.118), cz = Z - 0.424, size = low ? [0.27, 0.086] : [0.246, 0.2095], tilt = low ? 0.06 : 0.20;
  const pan = new THREE.Group(); pan.position.set(cx, cy + dy, cz); pan.rotation.set(tilt, Math.PI, 0); G.add(pan); B.dash.add(rbox(size[0] + 0.022, size[1] + 0.026, 0.05, 0.016), M4(cx, cy, Z - 0.397, -tilt));
  if (!low) vent(cx - 0.062, C - 0.030, 0.080, 0.032, Z - 0.404), vent(cx + 0.062, C - 0.030, 0.080, 0.032, Z - 0.404);
  const sz = stack === 'rally' ? [1024, 872] : low ? [1024, 326] : [1024, 872];
  const pt = tx(cv(sz[0], sz[1], (x, w, h) => { x.textAlign = 'center'; x.textBaseline = 'middle'; (stack === 'rally' ? RALLY : STACKS[stack])(x, w, h, spec, wood || cv(64, 64, (q) => { q.fillStyle = '#1c1d21'; q.fillRect(0, 0, 64, 64); })); })); own.push(pt); const pm = mask(new THREE.MeshStandardMaterial({ map: pt, emissive: '#ffffff', emissiveMap: pt, emissiveIntensity: 0.14, roughness: 0.55, envMapIntensity: 0.3 })); own.push(pm); const face = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), pm); face.position.z = 0.0005; pan.add(face);
  const loc = (x, y, z, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, Math.PI, 0)), new THREE.Vector3(1, 1, 1)).multiply(M4(x, y, z, rx));
  if (stack === 'rally') for (let i = 0; i < 5; i++) { const x = (0.12 + i * 0.19 - 0.5) * size[0], y = (0.5 - 0.675) * size[1]; B.steel.add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, 6), loc(x, y, 0.003, Math.PI / 2)); B.steel.add(new THREE.CylinderGeometry(0.0022, 0.0032, 0.020, 10), loc(x, y + (i < 4 ? 0.005 : -0.005), 0.012, Math.PI / 2 - (i < 4 ? 0.45 : -0.45))); if (!i) { B.acc.add(rbox(0.004, 0.024, 0.022, 0.0015), loc(x - 0.010, y, 0.012)); B.acc.add(rbox(0.004, 0.024, 0.022, 0.0015), loc(x + 0.010, y, 0.012)); } }
  if (stack === 'klima') for (let i = 0; i < 3; i++) B.blk.add(new THREE.CylinderGeometry(0.017, 0.019, 0.018, 20), loc((0.24 + i * 0.26 - 0.5) * size[0], (0.5 - 270 / 872) * size[1], 0.009, Math.PI / 2));
  if (stack === 'diff') B.blk.add(new THREE.CylinderGeometry(0.019, 0.021, 0.018, 20), loc((200 / 1024 - 0.5) * size[0], (0.5 - 640 / 872) * size[1], 0.009, Math.PI / 2));
  // licznik pilota i uchwyt przed nim: tylko w aucie rajdowym
  if (rally) {
    const trip = tx(cv(512, 192, (x, w, h) => { x.fillStyle = '#0a0b0d'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffb02e'; x.font = `600 128px ${FN}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('0.00', w * 0.32, h * 0.46); x.fillText('12.84', w * 0.74, h * 0.46); x.fillStyle = '#8a8d94'; x.font = `600 30px ${FN}`; x.fillText('ODCINEK', w * 0.32, h * 0.88); x.fillText('RAZEM KM', w * 0.74, h * 0.88); })); own.push(trip); const tm = mask(new THREE.MeshStandardMaterial({ map: trip, emissive: '#ffffff', emissiveMap: trip, emissiveIntensity: 0.55, roughness: 0.4 })); own.push(tm);
    B.blk.add(rbox(0.186, 0.076, 0.06, 0.010), M4(-0.36, C + 0.052, Z - 0.335, 0.30)); const tf = new THREE.Mesh(new THREE.PlaneGeometry(0.164, 0.0615), tm); tf.applyMatrix4(M4(-0.36, C + 0.052 + dy, Z - 0.335, 0.30).multiply(M4(0, 0, -0.0306, 0, Math.PI))); G.add(tf); for (const q of [-0.05, 0, 0.05]) B.acc.add(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 12), M4(-0.36, C + 0.052, Z - 0.335, 0.30).multiply(M4(q, 0.040, 0)));
    B.steel.add(tube([[-0.17, C - 0.075, Z - 0.402], [-0.18, C - 0.072, Z - 0.452], [-0.54, C - 0.072, Z - 0.452], [-0.55, C - 0.075, Z - 0.402]], 0.010, 10, 30)); B.pad.add(tube([[-0.24, C - 0.072, Z - 0.452], [-0.48, C - 0.072, Z - 0.452]], 0.0135, 12, 6));
  } else { B.blk.add(rbox(0.30, 0.004, 0.004, 0.001), M4(-0.40, C - 0.150, Z - 0.408)); B.steel.add(rbox(0.030, 0.012, 0.008, 0.003), M4(-0.40, C - 0.132, Z - 0.406)); } // schowek pasażera z zamkiem

  // boczki: pod linią szyb, z podłokietnikiem, wstawką i pasem do zamykania
  const bx = hw * 0.985 * S.bw - 0.072, z0 = Z - 0.36, z1 = S.doors === 2 ? -0.86 : -0.72, y0 = 0.42, y1 = C - 0.012, prof = (y) => (bare ? 0 : 0.030 * Math.exp(-(((y - 0.70) / 0.045) ** 2)) + 0.012 * clamp((y - 0.80) / 0.1, 0, 1));
  for (const s of [1, -1]) {
    const wall = (q, a, b, off) => q.grid(16, 14, (u, v) => { const z = lerp(z0, z1, s > 0 ? 1 - u : u), y = lerp(a, b, v); return [s * (bx - prof(y) - off), y, z, z, y]; }); wall(B.card, y0, y1, 0.012); if (!bare) { wall(B.mid, 0.755, 0.865, 0.0145); wall(B.floor, 0.44, 0.56, 0.018); sew(s * (bx - 0.031), 0.872, z0 - 0.02, 44, 0, 0, -0.0185); sew(s * (bx - 0.017), 0.748, z0 - 0.02, 44, 0, 0, -0.0185); }
    B.card.grid(6, 6, (u, v) => { const z = lerp(Z + 0.02, z0 - 0.03, s > 0 ? 1 - u : u), y = lerp(0.30, C - 0.10, v); return [s * (bx - 0.014), y, z, z, y]; }); B.card.grid(6, 3, (u, v) => { const z = lerp(z0, z1, s > 0 ? 1 - u : u), y = lerp(0.30, y0 + 0.01, v); return [s * (bx - 0.013), y, z, z, y]; }); // bok wnęki na nogi i próg
    B.pad.add(tube([[s * (bx - 0.022), y1 + 0.004, z0 + 0.02], [s * (bx - 0.022), y1 + 0.006, z1]], 0.021, 10, 8)); // miękka listwa pod szybą
    if (wood && id === 'quattro') B.wood.add(rbox(0.008, 0.030, 0.34, 0.003), M4(s * (bx - 0.020), 0.895, 0.02));
    if (bare) { for (let i = 0; i < 4; i++) B.steel.add(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 6), M4(s * (bx - 0.015), 0.50 + (i % 2) * 0.36, i < 2 ? z0 - 0.06 : z1 + 0.10, 0, 0, Math.PI / 2)); for (const y of [0.56, 0.80]) B.steel.add(rbox(0.012, 0.012, (z0 - z1) * 0.8, 0.003), M4(s * (bx - 0.018), y, (z0 + z1) / 2)); }
    if (rally) B.acc.add(tube([[s * (bx - 0.02), 0.742, 0.02], [s * (bx - 0.062), 0.748, -0.05], [s * (bx - 0.062), 0.748, -0.13], [s * (bx - 0.02), 0.742, -0.20]], 0.0085, 8, 20)); // pas do zamykania
    else B.card.add(tube([[s * (bx - 0.03), 0.755, 0.10], [s * (bx - 0.062), 0.760, 0.02], [s * (bx - 0.062), 0.760, -0.16], [s * (bx - 0.03), 0.755, -0.24]], 0.020, 10, 20)); // podłokietnik z uchwytem
    B.steel.add(rbox(0.012, 0.022, 0.075, 0.004), M4(s * (bx - 0.026), 0.842, 0.14)); B.blk.add(rbox(0.008, 0.045, 0.11, 0.006), M4(s * (bx - 0.020), 0.842, 0.14)); // klamka
    B.steel.add(new THREE.CylinderGeometry(0.017, 0.020, 0.014, 20), M4(s * (bx - 0.045), 0.70, 0.17, 0, 0, Math.PI / 2)); B.steel.add(rbox(0.007, 0.012, 0.095, 0.003), M4(s * (bx - 0.054), 0.678, 0.135, -0.5)); B.blk.add(new THREE.SphereGeometry(0.013, 14, 10), M4(s * (bx - 0.066), 0.655, 0.095)); // korbka szyby
    // słupek: w rajdówce klatka w otulinie spięta opaskami, w seryjnym aucie sama osłona w kolorze boczków
    const rx = hw * S.rw - 0.06, ry = S.roof - 0.055, a = [s * (bx - 0.012), C + 0.03, Z - 0.185], b = [s * (rx + 0.022), ry + 0.012, S.roofF - 0.01], q = (t) => a.map((v, i) => lerp(v, b[i], t));
    if (rally) { B.cage.add(tube([q(-0.05), q(0.98)], 0.0145, 12, 8)); B.pad.add(tube([q(0.34), q(0.92)], 0.0175, 14, 8)); for (const t of [0.36, 0.78]) B.acc.add(tube([q(t), q(t + 0.014)], 0.0184, 14, 2)); B.pad.add(tube([[s * rx, ry, S.roofF - 0.10], [s * rx, ry, S.roofF - 0.60]], 0.033, 12, 8)); B.cage.add(tube([[s * (bx - 0.035), 0.56, z0 - 0.16], [s * (bx - 0.035), 0.93, z1 + 0.06]], 0.017, 10, 4)); }
    else B.pillar.add(tube([q(-0.02), q(1)], 0.020, 14, 10));
    // osłona przeciwsłoneczna
    B.roof.add(rbox(0.36, 0.012, 0.13, 0.005), M4(s * 0.31, S.roof - 0.062, S.roofF - 0.055, 0.32));
  }
  if (rally) { const rx = hw * S.rw - 0.05, ry = S.roof - 0.050; B.cage.add(tube([[-rx, ry - 0.012, S.roofF - 0.02], [0, ry, S.roofF - 0.01], [rx, ry - 0.012, S.roofF - 0.02]], 0.017, 12, 16)); }
  B.roof.grid(12, 12, (u, v) => { const x = lerp(1, -1, u) * (hw * S.rw - 0.03), z = lerp(S.roofF - 0.02, S.roofF - 1.05, v); return [x, S.roof - 0.036 - 0.022 * Math.pow(Math.abs(u - 0.5) * 2, 4), z, x, z]; });
  // lusterko: odbija jasną tylną szybę
  const my = S.roof - 0.105, mz = S.roofF - 0.055; B.blk.add(rbox(0.235, 0.066, 0.022, 0.012), M4(-0.02, my, mz, 0.05, -0.26)); B.blk.add(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 10), M4(-0.02, my + 0.045, mz + 0.022, 0.5));
  const mt = tx(cv(512, 128, (x, w, h) => { x.fillStyle = '#16181c'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, h * 0.2, 0, h * 0.75); g.addColorStop(0, '#7f8b98'); g.addColorStop(0.55, '#4b5148'); g.addColorStop(1, '#23251f'); x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.24, h * 0.72); x.lineTo(w * 0.32, h * 0.24); x.lineTo(w * 0.72, h * 0.24); x.lineTo(w * 0.80, h * 0.72); x.fill(); x.strokeStyle = '#0b0c0e'; x.lineWidth = 9; x.beginPath(); x.moveTo(w * 0.30, h * 0.72); x.lineTo(w * 0.70, h * 0.2); x.stroke(); })); own.push(mt); const mm = mask(new THREE.MeshStandardMaterial({ map: mt, emissive: '#ffffff', emissiveMap: mt, emissiveIntensity: 0.16, roughness: 0.12, metalness: 0.4 })); own.push(mm); const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.218, 0.052), mm); mir.applyMatrix4(M4(-0.02, my + dy, mz, 0.05, -0.26).multiply(M4(0, 0, -0.0117, 0, Math.PI))); G.add(mir);

  // fotele: siedziska z przeszyciami według auta, przed pilotem oparcie i pasy (fotel kierowcy jest za plecami)
  const bucket = K.seats === 'bucket' || (rally && bare), sw = K.seats === 'wide' || K.seats === 'flutes' ? 0.47 : 0.43;
  for (const sx of [0.35, -0.35]) {
    B.seat.add(rbox(sw, 0.075, 0.42, 0.035), M4(sx, 0.485, -0.09, -0.07)); B.mid.add(rbox(sw - 0.17, 0.018, 0.38, 0.008), M4(sx, 0.522, -0.088, -0.07));
    for (const q of [1, -1]) { B.seat.add(rbox(bucket ? 0.085 : 0.075, bucket ? 0.13 : 0.085, 0.44, 0.038), M4(sx + q * (sw / 2 - 0.035), bucket ? 0.545 : 0.522, -0.085, -0.07, 0, q * (bucket ? 0.28 : 0.12))); sew(sx + q * (sw / 2 - 0.085), 0.535, -0.27, 22, 0, 0.00075, 0.0165); }
    if (K.seats === 'flutes' && !bare) for (let i = 0; i < 7; i++) B.mid.add(rbox(0.030, 0.014, 0.37, 0.006), M4(sx + (i - 3) * 0.040, 0.531, -0.088, -0.07));
    else if (!bare) for (const z of [-0.17, -0.01]) sew(sx - (sw - 0.19) / 2, 0.534 + (z + 0.09) * 0.07, z, 20, (sw - 0.19) / 19, 0, 0);
  }
  const sx = -0.35; B.seat.add(rbox(0.36, 0.60, 0.07, 0.03), M4(sx, 0.86, -0.375, -0.24)); B.mid.add(rbox(0.24, 0.46, 0.02, 0.008), M4(sx, 0.87, -0.333, -0.24));
  for (const q of [1, -1]) { B.seat.add(rbox(bucket ? 0.09 : 0.07, 0.50, bucket ? 0.17 : 0.10, 0.04), M4(sx + q * (bucket ? 0.225 : 0.20), 0.82, -0.33, -0.24, q * 0.25)); if (bucket) { B.seat.add(rbox(0.09, 0.15, 0.46, 0.04), M4(sx + q * 0.225, 0.56, -0.12, 0, 0, q * 0.2)); B.pad.add(rbox(0.08, 0.17, 0.12, 0.035), M4(sx + q * 0.17, 1.175, -0.42, -0.2, q * 0.45)); } if (rally) { B.acc.add(rbox(0.048, 0.42, 0.006, 0.002), M4(sx + q * 0.085, 0.875, -0.320, -0.24, 0, q * 0.05)); B.steel.add(rbox(0.056, 0.030, 0.010, 0.003), M4(sx + q * 0.080, 0.82, -0.303, -0.24)); } }
  if (rally) { B.acc.add(rbox(0.36, 0.010, 0.048, 0.002), M4(sx, 0.548, -0.19)); B.steel.add(new THREE.CylinderGeometry(0.030, 0.030, 0.016, 24), M4(sx, 0.556, -0.19)); }
  B.seat.add(rbox(bucket ? 0.34 : 0.22, bucket ? 0.28 : 0.16, 0.07, 0.03), M4(sx, bucket ? 1.14 : 1.20, -0.44, -0.2));
  // tunel: drewno z przełącznikami, blacha z wyprowadzonym cięgnem albo pokrętła
  const ty = 0.712; if (K.tunnel === 'wood' && !bare) { B.wood.add(rbox(0.175, 0.006, 0.30, 0.002), M4(0.0, ty, 0.14)); B.blk.add(rbox(0.095, 0.008, 0.12, 0.003), M4(0.025, ty + 0.002, 0.12)); for (const x of [-0.062, 0.078]) for (let i = 0; i < 3; i++) B.blk.add(rbox(0.024, 0.008, 0.018, 0.002), M4(x, ty + 0.005, 0.20 + i * 0.026)); B.acc.add(rbox(0.018, 0.010, 0.016, 0.002), M4(0.02, ty + 0.006, 0.245)); }
  else if (K.tunnel === 'metal' || bare) { B.steel.add(rbox(0.135, 0.005, 0.19, 0.002), M4(0.02, ty, 0.13)); for (const x of [-0.035, 0.075]) for (const z of [0.05, 0.21]) B.blk.add(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 10), M4(x, ty + 0.004, z)); B.cage.add(tube([[-0.02, ty + 0.012, 0.10], [-0.035, ty + 0.03, 0.30]], 0.006, 8, 4)); }
  else for (let i = 0; i < 4; i++) B.blk.add(new THREE.CylinderGeometry(0.013, 0.015, 0.016, 18), M4(-0.045 + (i % 2) * 0.055, ty + 0.008, 0.21 + (i >> 1) * 0.05));
  // hamulec ręczny, gaśnica, pedały i podłoga
  const tall = rally ? 0.30 : 0.16, top = 0.65 + tall; B.steel.add(new THREE.CylinderGeometry(0.009, 0.011, tall, 14), M4(-0.055, 0.65 + tall / 2, 0.045 - (rally ? 0 : 0.11), rally ? 0.12 : 0.9)); B.pad.add(new THREE.CylinderGeometry(0.017, 0.016, 0.12, 18), M4(-0.055, rally ? top - 0.035 : 0.775, rally ? 0.059 : -0.005, rally ? 0.12 : 0.9)); if (rally) B.acc.add(new THREE.CylinderGeometry(0.0175, 0.0175, 0.012, 18), M4(-0.055, top + 0.030, 0.067, 0.12)); B.steel.add(rbox(0.05, 0.05, 0.12, 0.008), M4(-0.055, 0.665, 0.03));
  if (rally) B.acc.add(new THREE.CylinderGeometry(0.055, 0.055, 0.30, 24), M4(-0.10, 0.47, 0.30, 0, 0, Math.PI / 2));
  for (const [x, w] of [[0.24, 0.055], [0.35, 0.065], [0.455, 0.065]]) { B[rally ? 'steel' : 'blk'].add(rbox(w, 0.085, 0.010, 0.004), M4(x, 0.48, Z - 0.17, 0.35)); B.blk.add(rbox(0.014, 0.18, 0.012, 0.004), M4(x, 0.59, Z - 0.135, 0.1)); } B.floor.add(rbox(1.30, 0.008, 1.5, 0.002), M4(0, 0.36, -0.10)); if (rally) for (const x of [0.35, -0.35]) for (let i = 0; i < 9; i++) B.steel.add(rbox(0.30, 0.004, 0.008, 0.0015), M4(x, 0.367, 0.44 - i * 0.03));

  // odbicie deski w przedniej szybie: słabe w zamszu, mocne przy skórze; dodaje światło, więc nie zasłania drogi
  const gt = tx(cv(256, 128, (x, w, h) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#555'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.55)'; for (const px of [0.08, 0.46, 0.55, 0.9]) x.fillRect(px * w, h * 0.72, w * 0.06, h * 0.28); })); own.push(gt);
  const gm = new THREE.MeshBasicMaterial({ map: gt, color: new THREE.Color().setScalar(0.035 * T.gloss), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); own.push(gm);
  const gw = hw * S.bw - 0.10, gq = new Mesh3().grid(8, 4, (u, v) => { const t = v * 0.42; return [lerp(gw, -gw, u) * (1 - t * 0.18), lerp(C + 0.030, S.roof - 0.06, t), lerp(Z - 0.04, S.roofF + 0.05, t), u, v]; }), glint = new THREE.Mesh(gq.geo(dy, 1), gm); glint.renderOrder = 4; G.add(glint);

  for (const k in B) if (B[k].i.length) { const o = new THREE.Mesh(B[k].geo(dy, k === 'dash' || k === 'card' ? 0.35 : 0.5), mat[k]); o.receiveShadow = true; G.add(o); }
  return { mat, trim: T, rally, glint: gm };
}
