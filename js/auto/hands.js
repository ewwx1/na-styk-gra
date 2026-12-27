// Ręce kierowcy: dłonie z jednej gładkiej powłoki (kości jako kapsuły, przeliczone na siatkę), rękawy kurtki z łokciem z IK,
// przekładanie rąk na kierownicy, sięganie prawą do gałki i drobne drgania od drogi.
// Kierownicę i lewarek opisuje `rig`, więc nowe koło albo drążek to tylko inne liczby.
import * as THREE from '../../vendor/three.module.js';
import { grain, suede, suit } from './interior.js';
import { clamp, lerp, rng } from '../noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- powłoka z kapsuł: odległość ze znakiem i siatka metodą "surface nets" ----------
// kość: [a, b, promień przy a, promień przy b, grupa]; kości tej samej grupy łączą się płynnie, różne grupy też, ale dużo ostrzej
function field(bones) {
  const B = bones.map(([a, b, ra, rb, g]) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return { a, d, l2: d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9, ra, rb, g, c: [a[0] + d[0] / 2, a[1] + d[1] / 2, a[2] + d[2] / 2], R: Math.hypot(...d) / 2 + Math.max(ra, rb) }; });
  const n = Math.max(...B.map((b) => b.g)) + 1, acc = new Float64Array(n);
  const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
  return (x, y, z) => {
    acc.fill(1);
    for (const b of B) {
      const far = Math.hypot(x - b.c[0], y - b.c[1], z - b.c[2]) - b.R; if (far > 0.012 && far > acc[b.g]) continue;
      const px = x - b.a[0], py = y - b.a[1], pz = z - b.a[2], t = clamp((px * b.d[0] + py * b.d[1] + pz * b.d[2]) / b.l2, 0, 1);
      const v = Math.hypot(px - b.d[0] * t, py - b.d[1] * t, pz - b.d[2] * t) - lerp(b.ra, b.rb, t);
      acc[b.g] = acc[b.g] === 1 ? v : smin(acc[b.g], v, 0.005);
    }
    // grupa 0 to śródręcze; palce wyrastają z niego, a między sobą zostają rozdzielone
    let d = 1; for (let i = 1; i < n; i++) d = Math.min(d, smin(acc[0], acc[i], 0.0065)); return n > 1 ? d : acc[0];
  };
}

function surface(f, bones, h) {
  const lo = [1, 1, 1], hi = [-1, -1, -1];
  for (const [a, b, ra, rb] of bones) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k] - ra, b[k] - rb); hi[k] = Math.max(hi[k], a[k] + ra, b[k] + rb); }
  for (let k = 0; k < 3; k++) { lo[k] -= h * 2; hi[k] += h * 2; }
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / h) + 1), val = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1);
  // bloki daleko od powierzchni dostają jedną wartość ze środka, więc pole liczy się tylko przy skórze
  const Q = 4, far = h * Q * 1.3;
  for (let k = 0; k < nz; k += Q) for (let j = 0; j < ny; j += Q) for (let i = 0; i < nx; i += Q) {
    const mid = f(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h), skip = Math.abs(mid) > far;
    for (let c = k; c < Math.min(k + Q, nz); c++) for (let b = j; b < Math.min(j + Q, ny); b++) for (let a = i; a < Math.min(i + Q, nx); a++) val[(c * ny + b) * nx + a] = skip ? mid : f(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h);
  }
  const P = [], N = [], I = [], at = (i, j, k) => (k * ny + j) * nx + i, C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = val[at(i + C[q][0], j + C[q][1], k + C[q][2])]; if (c[q] < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); x += C[a][0] + (C[b][0] - C[a][0]) * t; y += C[a][1] + (C[b][1] - C[a][1]) * t; z += C[a][2] + (C[b][2] - C[a][2]) * t; n++; }
    const p = [lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h], e = 0.0008;
    const g = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)], l = Math.hypot(...g) || 1;
    id[at(i, j, k)] = P.length / 3; P.push(...p); N.push(g[0] / l, g[1] / l, g[2] / l);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = val[at(i, j, k)] < 0;
    if (a !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (a !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (a !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a);
  }
  return { P, N, I };
}

// ---------- układ kości ----------
// Układ chwytu na wieńcu (lewa ręka): x na zewnątrz koła, y w górę po obręczy, z od kierowcy. Rurka wieńca leży wzdłuż y.
function wheelPose(R) {
  const bones = [], digits = [], ring = (deg, y, r = R) => [Math.cos(deg * Math.PI / 180) * r, y, Math.sin(deg * Math.PI / 180) * r];
  const WRIST = [0.040, -0.064, -0.058];
  // palce: wskazujący u góry; knykcie na zewnątrz, opuszki po wewnętrznej stronie wieńca
  [[0.024, 0.0096, 0], [0.0035, 0.0100, 4], [-0.0165, 0.0094, 1], [-0.0355, 0.0083, -9]].forEach(([y, r, turn], i) => {
    const k = [ring(-4 + turn, y, 0.0285), ring(62 + turn, y - 0.001, 0.0262), ring(117 + turn, y - 0.002, 0.0252), ring(160 + turn * 1.6, y - 0.003, 0.0245)];
    digits.push({ j: k, r: [r * 1.14, r * 1.04, r * 0.93, r * 0.84], nail: [k[2], k[3]], out: (p) => V(p[0], 0, p[2]).normalize() });
    for (let s = 0; s < 3; s++) bones.push([k[s], k[s + 1], r * (1.04 - s * 0.1), r * (0.93 - s * 0.09), i + 1]);
    for (let s = 1; s < 3; s++) bones.push([k[s], k[s], r * (1.13 - s * 0.11), r * (1.13 - s * 0.11), i + 1]); // stawy
    bones.push([WRIST.map((v, a) => v + [-0.004, 0.012 - i * 0.008, 0.004][a]), k[0], 0.0125, r * 1.12, 0]); // śródręcze z knykciem
  });
  // kciuk: od nasady przy nadgarstku, położony wzdłuż wieńca od strony kierowcy, opuszka w górę
  const T = [[0.022, -0.040, -0.048], [0.004, 0.000, -0.040], [-0.008, 0.025, -0.0305], [-0.009, 0.047, -0.0255]];
  digits.push({ j: [T[1], T[2], T[3]], r: [0.0122, 0.0108, 0.0092], nail: [T[2], T[3]], out: () => V(-0.35, 0, -1).normalize() });
  bones.push([WRIST, T[0], 0.022, 0.018, 0], [T[0], T[1], 0.0165, 0.0122, 0], [T[1], T[2], 0.0120, 0.0104, 5], [T[2], T[3], 0.0106, 0.0090, 5]);
  // kłąb, kłębik i nadgarstek
  bones.push([[0.030, -0.040, -0.040], [0.026, 0.000, -0.026], 0.0165, 0.0115, 0], [[0.040, -0.042, -0.026], [0.033, -0.030, -0.004], 0.0135, 0.0105, 0], [WRIST, [0.043, -0.074, -0.067], 0.0235, 0.022, 0]);
  return { bones, digits, wrist: WRIST, knuckles: digits.slice(0, 4).map((d) => d.j[0]) };
}
// Dłoń na gałce, w osiach auta (x w lewo, y w górę, z do przodu), środek gałki w zerze. Prawa ręka: kciuk po lewej.
function knobPose() {
  const bones = [], digits = [], WRIST = [0.018, 0.050, -0.084];
  [[0.017, 0.0095, 0], [-0.002, 0.0099, 0.002], [-0.0215, 0.0093, -0.001], [-0.039, 0.0082, -0.008]].forEach(([x, r, z], i) => {
    const s = i === 3 ? 0.9 : 1, k = [[x, 0.037 * s, -0.010 + z], [x - 0.001, 0.031 * s, 0.028 * s + z], [x - 0.001, 0.008, 0.039 * s + z], [x, -0.015, 0.033 * s + z]];
    digits.push({ j: k, r: [r * 1.14, r * 1.04, r * 0.93, r * 0.84], nail: [k[2], k[3]], out: (p) => V(0, p[1], p[2]).normalize() });
    for (let q = 0; q < 3; q++) bones.push([k[q], k[q + 1], r * (1.04 - q * 0.1), r * (0.93 - q * 0.09), i + 1]);
    for (let q = 1; q < 3; q++) bones.push([k[q], k[q], r * (1.13 - q * 0.11), r * (1.13 - q * 0.11), i + 1]);
    bones.push([[WRIST[0] - 0.004 - i * 0.008, WRIST[1] - 0.002, WRIST[2] + 0.008], k[0], 0.0125, r * 1.12, 0]);
  });
  const T = [[0.032, 0.036, -0.058], [0.043, 0.018, -0.030], [0.040, 0.001, -0.008], [0.031, -0.011, 0.012]];
  digits.push({ j: [T[1], T[2], T[3]], r: [0.0122, 0.0108, 0.0092], nail: [T[2], T[3]], out: (p) => V(p[0], p[1], p[2]).normalize() });
  bones.push([WRIST, T[0], 0.022, 0.018, 0], [T[0], T[1], 0.0165, 0.0122, 0], [T[1], T[2], 0.0120, 0.0104, 5], [T[2], T[3], 0.0106, 0.0090, 5]);
  bones.push([[0.022, 0.040, -0.060], [0.006, 0.037, -0.022], 0.0165, 0.0135, 0], [WRIST, [0.021, 0.053, -0.096], 0.0235, 0.022, 0]);
  return { bones, digits, wrist: WRIST, knuckles: digits.slice(0, 4).map((d) => d.j[0]) };
}

// siatka liczy się raz na sesję; kolory zależą od rękawiczek i dochodzą przy każdej kabinie
const cache = {}, shell = (key, make) => (cache[key] ||= (() => { const pose = make(), f = field(pose.bones); return { pose, ...surface(f, pose.bones, 0.0024) }; })());

// ---------- rękawiczki ----------
// part: kolor, chropowatość; holes: otwory na knykciach; perf: perforacja grzbietu; stripe: pasek w kolorze pasów auta
export const GLOVES = [
  { name: 'Gołe dłonie', skin: true, rough: 0.58 },
  { name: 'Czarna skóra', color: '#24211f', rough: 0.46, holes: true, perf: true, thread: '#4a4540' },
  { name: 'Brązowa skóra', color: '#6b3c20', rough: 0.44, holes: true, perf: true, thread: '#c49a6c' },
  { name: 'Rajdowe zamsz', color: '#2b2c30', rough: 0.96, stripe: true, gauntlet: true, thread: '#d8481f' },
];
const SKIN = new THREE.Color('#b9805f'), BLUSH = new THREE.Color('#a85c4a'), NAIL = new THREE.Color('#c89088'), DARK = new THREE.Color('#0d0c0c');

function paint({ pose, P, N, I }, G, acc, mirror) {
  const n = P.length / 3, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), pos = new Float32Array(P), nor = new Float32Array(N), c = new THREE.Color(), perf = new Uint8Array(n), R = rng(17);
  const base = new THREE.Color(G.color || SKIN), thread = new THREE.Color(G.thread || '#000'), stripe = new THREE.Color().copy(acc);
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), W = pose.wrist;
  for (let i = 0; i < n; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], nm = V(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]), dw = near(p, W);
    // najbliższy palec i miejsce wzdłuż niego
    let best = 1, dig = null, seg = 0, t = 0; for (const d of pose.digits) for (let s = 0; s + 1 < d.j.length; s++) { const a = d.j[s], b = d.j[s + 1], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, u = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2, 0, 1), e = Math.hypot(p[0] - a[0] - ab[0] * u, p[1] - a[1] - ab[1] * u, p[2] - a[2] - ab[2] * u) - lerp(d.r[s], d.r[s + 1], u); if (e < best) { best = e; dig = d; seg = s; t = u; } }
    const knu = Math.min(...pose.knuckles.map((k) => near(p, k))), dorsal = dig ? nm.dot(dig.out(p)) : 0;
    if (G.skin) {
      c.copy(SKIN); c.lerp(BLUSH, clamp(1 - knu / 0.017, 0, 1) * 0.5);
      for (const d of pose.digits) for (let s = 1; s + 1 < d.j.length; s++) c.lerp(BLUSH, clamp(1 - near(p, d.j[s]) / 0.015, 0, 1) * 0.35);
      if (dig && seg === dig.j.length - 2 && t > 0.42 && dorsal > 0.72) { c.lerp(NAIL, clamp((dorsal - 0.72) / 0.08, 0, 1)); if (t > 0.92) c.lerp(new THREE.Color('#e0c4b4'), 0.6); }
      c.multiplyScalar(0.94 + R() * 0.12);
    } else {
      c.copy(base).multiplyScalar(0.9 + R() * 0.2);
      // szwy: wzdłuż boków palców
      if (dig && Math.abs(dorsal) < 0.14 && knu > 0.012) c.lerp(thread, 0.75);
      if (G.holes && knu < 0.0085 && dorsal > 0.35) c.copy(SKIN).lerp(BLUSH, 0.3); // otwory na knykciach
      else if (G.holes && knu < 0.0105 && dorsal > 0.35) c.lerp(thread, 0.8);
      if (G.stripe && knu > 0.010 && knu < 0.022 && dorsal > 0.2) c.copy(stripe);
      // ostatnie człony palców rękawiczki samochodowej zostają skórzane, a pasek przy nadgarstku zapina się na zatrzask
      if (dw < 0.046 && dw > 0.034) c.lerp(DARK, 0.55);
      if (G.perf && knu > 0.012 && dw > 0.046 && dorsal >= -0.2) perf[i] = 1;
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    const ax = Math.abs(nm.x), ay = Math.abs(nm.y), az = Math.abs(nm.z), [u, v] = ax > ay && ax > az ? [p[1], p[2]] : ay > az ? [p[0], p[2]] : [p[0], p[1]]; uv[i * 2] = u * 22; uv[i * 2 + 1] = v * 22;
  }
  const plain = [], dots = []; for (let i = 0; i < I.length; i += 3) (perf[I[i]] && perf[I[i + 1]] && perf[I[i + 2]] ? dots : plain).push(I[i], I[i + 1], I[i + 2]);
  const idx = plain.concat(dots); if (mirror) { for (let i = 0; i < n; i++) { pos[i * 3] *= -1; nor[i * 3] *= -1; } for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.addGroup(0, plain.length, 0); if (dots.length) g.addGroup(plain.length, dots.length, 1); return g;
}

// ---------- faktury ----------
const texes = {};
const canvasTex = (key, f) => (texes[key] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 256; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })());
const noise = (x, seed, lo, hi, n, r) => { const R = rng(seed); x.fillStyle = `rgb(${lo},${lo},${lo})`; x.fillRect(0, 0, 256, 256); for (let i = 0; i < n; i++) { const v = lo + R() * (hi - lo) | 0; x.fillStyle = `rgba(${v},${v},${v},.6)`; x.beginPath(); x.arc(R() * 256, R() * 256, r * (0.4 + R()), 0, 7); x.fill(); } };
// pory i drobne zmarszczki skóry dłoni
const poreTex = () => canvasTex('pore', (x) => { noise(x, 3, 150, 230, 2600, 2.4); const R = rng(8); x.strokeStyle = 'rgba(60,60,60,.35)'; x.lineWidth = 1.2; for (let i = 0; i < 160; i++) { const a = R() * 7, l = 6 + R() * 18, px = R() * 256, py = R() * 256; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + 3, py + Math.sin(a) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } });
const perfTex = () => canvasTex('perf', (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#202020'; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(i * 32 + (j % 2) * 16 + 8, j * 32 + 16, 6.5, 0, 7); x.fill(); } });
const roughTex = () => canvasTex('rough', (x) => noise(x, 12, 205, 255, 700, 9));

// ---------- rękaw ----------
// od łokcia (y = 0) do nadgarstka (y = len): luźna kurtka z fałdami, ściągacz i ewentualny mankiet rękawiczki
function sleeve(len, r0, r1, cloth, rib, cuff, end) {
  const rows = 72, seg = 36, P = [], C = [], U = [], I = [], c = new THREE.Color();
  for (let j = 0; j <= rows; j++) { const t = j / rows, y = t * len; for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, fold = Math.sin(t * 40 + Math.sin(a * 2 + t * 9) * 1.6) * 0.0026 * (0.25 + Math.exp(-(((t - 0.10) / 0.16) ** 2)) + Math.exp(-(((t - 0.78) / 0.08) ** 2))) + Math.sin(a * 3 + t * 6) * 0.0012;
    let r = lerp(r0, r1, t) + 0.004 * Math.sin(t * Math.PI) + fold; c.copy(cloth);
    if (end && t > 0.90) { const q = (t - 0.90) / 0.10; r = lerp(r1 + 0.001, end, q) + (cuff ? 0 : Math.sin(a * 30) * 0.0007); c.copy(cuff || rib); if (cuff && t > 0.945 && t < 0.965) c.copy(rib); }
    else if (end && t > 0.875) { r += 0.0022; c.multiplyScalar(0.8); }
    if (Math.abs(a - Math.PI) < 0.09 && t < 0.875) { r += 0.0012; c.multiplyScalar(0.72); } // szew
    P.push(Math.cos(a) * r, y, Math.sin(a) * r); C.push(c.r, c.g, c.b); U.push(i / seg * 5, y * 16);
  } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// łokieć dla barku S i nadgarstka W; pole mówi, w którą stronę ma się zgiąć
export function elbow(S, W, a, b, pole, out = V()) {
  const d = W.clone().sub(S), l = clamp(d.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3); d.normalize();
  const x = (a * a - b * b + l * l) / (2 * l), h = Math.sqrt(Math.max(0, a * a - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return out.copy(S).addScaledVector(d, x).addScaledVector(p, h);
}

// ---------- przekładanie rąk ----------
// Kąt chwytu lewej ręki mierzy się od dziewiątej w górę, prawej lustrzanie; HI to prawie dwunasta, LO prawie siódma.
export const HI = 1.3, LO = -1.1;
// Jeden krok obu rąk. q = [{ s: 1 lewa albo -1 prawa, off: przesunięcie chwytu po wieńcu, move: trwające przełożenie }], wheel = kąt kierownicy
export function regrip(q, wheel, dt) {
  for (const h of q) {
    const rel = h.s * (wheel + h.off); // wysokość chwytu względem spoczynku, dodatnia w górę
    if (h.move) { h.move.t = Math.min(1, h.move.t + dt / 0.15); const e = h.move.t * h.move.t * (3 - 2 * h.move.t); h.off = lerp(h.move.from, h.move.to, e); h.lift = Math.sin(h.move.t * Math.PI); if (h.move.t >= 1) { h.move = null; h.lift = 0; h.off = h.s * clamp(h.s * (wheel + h.off), LO, HI) - wheel; } continue; }
    h.lift = 0; const other = q.find((o) => o !== h), free = !other.move && !other.away, over = rel > HI || rel < LO, home = Math.abs(wheel) < 0.25 && Math.abs(h.off) > 0.35;
    if ((over || home) && free && !h.away) { // po przełożeniu ręka ląduje niedaleko swojej strony koła, więc ręce nie krzyżują się na górze
      const goal = over ? h.s * (rel > HI ? -0.45 : 0.45) - wheel : 0; h.move = { from: h.off, to: goal, t: 0 }; }
    else if (over) h.off = h.s * clamp(rel, LO, HI) - wheel; // druga ręka jest w locie: wieniec przesuwa się w dłoni
  }
}

// ---------- cień rąk ----------
// Mała mapa głębi tylko dla dłoni i rękawów, w układzie kabiny, więc ostrość (ok. 2 mm) nie zależy od słońca trasy.
// Światło idzie od słońca trasy (przycięte tak, żeby zawsze padało z góry), a w garażu od okna kierowcy. Próbkują ją materiały kabiny.
const TO_LIGHT = V(0.55, 0.78, -0.30).normalize(), MID = V(0.22, 0.93, 0.12), SIZE = 512;
function shadows(G, own, dy, parts, local) {
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture: new THREE.DepthTexture(SIZE, SIZE) }), cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.05, 1.45), scene = new THREE.Scene();
  const mid = MID.clone(); mid.y += dy; cam.up.set(0, 0, 1);
  const lightVP = new THREE.Matrix4(), dir = V(), aim = (to) => { cam.position.copy(mid).addScaledVector(to, 0.7); cam.lookAt(mid); cam.updateMatrixWorld(); lightVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); };
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), twins = parts.map((o) => { const m = new THREE.Mesh(o.geometry, depth); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return [o, m]; });
  const inv = new THREE.Matrix4(), u = { uHandMap: { value: rt.depthTexture }, uHandM: { value: new THREE.Matrix4() } };
  const skip = new Set(parts.flatMap((o) => o.material));
  for (const m of own) {
    if (!m.isMeshStandardMaterial || skip.has(m)) continue;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => {
      prev.call(m, s, r); Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uHandM; varying vec4 vHand;').replace('#include <project_vertex>', '#include <project_vertex>\nvHand=uHandM*(modelMatrix*vec4(transformed,1.));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D uHandMap; varying vec4 vHand;').replace('#include <opaque_fragment>', `
        { vec3 h=vHand.xyz*.5+.5; if(all(greaterThan(h,vec3(0.)))&&all(lessThan(h,vec3(1.)))){ float o=0.; for(int i=0;i<8;i++){ float a=float(i)*2.3999, r=(float(i)+.5)/8.; o+=step(texture2D(uHandMap,h.xy+vec2(cos(a),sin(a))*r*.011).x,h.z-.004); } outgoingLight*=1.-.7*o/8.*(1.-smoothstep(.0,.35,h.z-texture2D(uHandMap,h.xy).x)*.5); } }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => key + '-hand'; m.needsUpdate = true;
  }
  const q = new THREE.Quaternion(), p = V();
  return {
    target: rt,
    cast(renderer, sun) {
      G.updateWorldMatrix(true, false);
      if (sun) { G.getWorldQuaternion(q).invert(); dir.fromArray(sun).normalize().applyQuaternion(q); dir.y = Math.max(dir.y, 0.6); aim(dir.normalize()); } else aim(TO_LIGHT);
      u.uHandM.value.multiplyMatrices(lightVP, inv.copy(G.matrixWorld).invert());
      for (const [o, m] of twins) { let n = o, on = true; m.matrix.identity(); for (; n && n !== G; n = n.parent) { n.updateMatrix(); m.matrix.premultiply(n.matrix); on &&= n.visible; } m.visible = on; m.matrixWorldNeedsUpdate = true; }
      const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(was);
    },
    dispose() { rt.depthTexture.dispose(); rt.dispose(); depth.dispose(); },
  };
}

export function buildHands({ car, G, std, own, rig }) {
  const { dy, spec } = car, kind = clamp(spec.gloves | 0, 0, GLOVES.length - 1), Gl = GLOVES[kind], acc = car.mats.accent.color, root = new THREE.Group(); G.add(root);
  const tx = (t, k) => { const c = t.clone(); c.repeat.set(k, k); c.needsUpdate = true; own.push(c); return c; };
  const skin = std({ color: '#ffffff', vertexColors: true, roughness: Gl.rough, roughnessMap: roughTex(), bumpMap: Gl.skin ? tx(poreTex(), 1) : kind === 3 ? tx(suede(), 2) : tx(grain(), 2.2), bumpScale: Gl.skin ? 0.55 : kind === 3 ? 0.9 : 0.7 });
  const holes = std({ color: '#ffffff', vertexColors: true, roughness: Gl.rough, map: perfTex(), bumpMap: perfTex(), bumpScale: 1.4 });
  const cloth = std({ color: '#ffffff', vertexColors: true, roughness: 0.93, bumpMap: tx(suit(), 1), bumpScale: 1.1 }), weave = std({ color: '#ffffff', vertexColors: true, roughness: 0.95, bumpMap: tx(suede(), 1.5), bumpScale: 0.7 });
  const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; p.add(o); return o; };
  const R = rig.tube + 0.0004, left = shell('w' + Math.round(R * 1e4), () => wheelPose(R)), knob = shell('knob', knobPose);
  // kurtka w klimacie lat 80.: oliwkowa, a w Delcie granatowa
  const jacket = new THREE.Color(spec.base === 'delta' ? '#1e2638' : spec.base === 'p911' ? '#33372a' : '#4a4a37'), rib = jacket.clone().multiplyScalar(0.5), cuff = Gl.gauntlet ? new THREE.Color(Gl.color) : null;
  const FORE = 0.265, UPPER = 0.305, fore = sleeve(FORE, 0.041, 0.031, jacket, cuff ? acc : rib, cuff, Gl.gauntlet ? 0.0325 : 0.031), upper = sleeve(UPPER, 0.050, 0.043, jacket, rib, null, 0), joint = new THREE.SphereGeometry(0.042, 24, 16);
  joint.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: joint.attributes.position.count }, () => [jacket.r, jacket.g, jacket.b]).flat(), 3));
  const hands = [1, -1].map((s) => {
    const grip = new THREE.Group(), ang = new THREE.Group(), arm = mesh(fore, cloth, root), up = mesh(upper, cloth, root), el = mesh(joint, weave, root);
    const hand = mesh(paint(left, Gl, acc, s < 0), [skin, holes], grip); rig.wheel.add(ang); ang.add(grip); grip.position.x = s * rig.R;
    return { s, ang, grip, hand, arm, up, el, off: 0, lift: 0, move: null, away: false, S: V(0.35 + s * 0.215, 0.875 + dy, -0.27), pole: V(s * 0.55, -0.83, -0.05).normalize(), W: V(), E: V() };
  });
  const right = hands[1], onKnob = mesh(paint(knob, Gl, acc, false), [skin, holes], root); onKnob.visible = false;
  const q = new THREE.Quaternion(), qw = new THREE.Quaternion(), qk = new THREE.Quaternion(), up = V(0, 1, 0), tmp = V(), pw = V(), pk = V(), kw = V(), tmpW = V(), ew = V().fromArray(left.pose.wrist);
  const local = (o, out, quat) => { let p = o; out.set(0, 0, 0); quat.identity(); for (; p && p !== G; p = p.parent) { p.updateMatrix(); out.applyMatrix4(p.matrix); quat.premultiply(p.quaternion); } return out; }; // położenie i obrót w układzie kabiny
  let T = 0, speed = 0, brake = 0, reach = 0, t = 0, gear = null, bob = 0;
  const limb = (m, a, b, len) => { tmp.copy(b).sub(a); const l = tmp.length(); m.position.copy(a); m.scale.set(1, l / len, 1); m.quaternion.setFromUnitVectors(up, tmp.divideScalar(l)); };
  const shade = shadows(G, own, dy, [...hands.flatMap((h) => [h.hand, h.arm, h.up, h.el]), onKnob]);
  return {
    hands, onKnob, shade,
    // wheel: kąt kierownicy, który właśnie dostał wieniec; zwraca true, gdy drążek może się ruszyć
    update(C, dt, wheel) {
      const k = (r) => 1 - Math.exp(-dt * r), v = Math.abs(C.speed || 0); T += dt;
      if (dt > 0) brake += (clamp((speed - v) / dt / 9, 0, 1) - brake) * k(8); speed = v;
      // szorstkość nawierzchni pod kołami: asfalt prawie gładko, szuter i pobocze mocno
      const surf = C.wheels?.reduce((a, w) => a + (w.surf === 4 ? 0.25 : w.surf === 1 ? 0.45 : w.surf === 3 ? 1.6 : 1), 0) / 4 || 0, amp = clamp(v / 28, 0, 1) * surf * 0.0011 + clamp(v, 0, 1) * 0.00012;
      bob = amp * (Math.sin(T * 61) * 0.55 + Math.sin(T * 37 + 1.3) * 0.45);
      const now = C.fwd < -0.6 ? 'R' : C.gear; if (gear === null) gear = now; if (now !== gear) { gear = now; if (v > 0.5) reach = 0.42; } reach = Math.max(0, reach - dt); t += ((reach > 0 ? 1 : 0) - t) * k(reach > 0 ? 24 : 15); if (t < 0.002) t = 0;
      right.away = t > 0.15;
      regrip(hands, wheel, dt);
      for (const h of hands) {
        h.ang.rotation.z = h.s * rig.grip + h.off; h.grip.position.set(h.s * (rig.R + h.lift * 0.018), h.s * bob * 0.6, -h.lift * 0.035 + bob);
        local(h.grip, pw, qw); h.W.copy(ew); h.W.x *= h.s; h.W.applyQuaternion(qw).add(pw);
        if (h.s < 0) {
          const use = t > 0.5; onKnob.visible = use; h.hand.visible = !use;
          if (t > 0) {
            local(rig.lever, pk, qk); kw.fromArray(rig.knob).applyQuaternion(qk).add(pk); onKnob.position.copy(kw);
            const hover = V().copy(pw).lerp(kw, t); hover.y += Math.sin(t * Math.PI) * 0.035; // łuk nad tunelem
            // nadgarstek na gałce ma patrzeć w stronę łokcia, inaczej przebija rękaw
            const wk = V().fromArray(knob.pose.wrist), dirW = wk.clone().normalize(), guess = elbow(h.S, tmp.copy(kw).addScaledVector(dirW, wk.length()), UPPER, FORE, h.pole);
            onKnob.quaternion.setFromUnitVectors(dirW, guess.sub(kw).normalize()); wk.applyQuaternion(onKnob.quaternion).add(kw);
            h.W.lerp(wk, t); h.W.y += Math.sin(t * Math.PI) * 0.035;
            if (use) onKnob.position.copy(hover); else { local(h.ang, pk, qk); h.grip.position.copy(hover).sub(pk).applyQuaternion(qk.invert()); }
          }
        }
        elbow(h.S, h.W, UPPER, FORE, h.pole, h.E); h.E.y += bob * 1.5 - brake * 0.008; h.W.z += brake * 0.006;
        limb(h.arm, h.E, tmpW.copy(h.W).sub(h.E).multiplyScalar(1.045).add(h.E), FORE); limb(h.up, h.S, h.E, UPPER); h.el.position.copy(h.E);
      }
      return reach > 0 ? t > 0.7 : true; // drążek rusza dopiero, gdy ręka go trzyma
    },
  };
}
