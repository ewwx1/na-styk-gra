// Bramki, start i meta, kibice, tablice, banery, bele, chaty, tyczki, woda.
import * as THREE from '../../vendor/three.module.js';
import { Geo, mul } from '../obraz/geo.js';
import { hash2, clamp, lerp } from '../noise.js';
import { skyFn, lv, getNoise } from './look.js';

const F = '"Saira Extra Condensed","Arial Narrow",sans-serif';
const SPONS = ['OPONY ŁOŚ', 'OLEJ BORSUK', 'RADIO SZUTER', 'PIEROGI U HALINY', 'SKUP ZŁOMU ZBYCH', 'MLEKO Z KOŃCA WSI'];
const SCOL = [['#f0a818', '#1c1d22'], ['#1f5b8f', '#fbf8f0'], ['#e4452c', '#fbf8f0'], ['#fbf8f0', '#c8202b'], ['#23262e', '#f0c94a'], ['#0f8f86', '#fbf8f0']];

function atlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1280; const x = c.getContext('2d'), H = 128;
  const row = (i, bg, fg, s, w = 1024) => { x.fillStyle = bg; x.fillRect(0, i * H, 1024, H); x.fillStyle = fg; let z = 104; x.font = `800 ${z}px ${F}`; const m = x.measureText(s).width; if (m > w - 60) { z *= (w - 60) / m; x.font = `800 ${z}px ${F}`; } x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 512, i * H + H / 2 + 5); };
  SPONS.forEach((s, i) => row(i, ...SCOL[i], s)); row(6, '#e4452c', '#fbf8f0', 'START'); row(7, '#1c1d22', '#fbf8f0', 'META');
  // szewron zakrętu: biało-czerwony
  x.fillStyle = '#c8202b'; x.fillRect(0, 8 * H, 1024, H); x.fillStyle = '#fbf8f0'; for (let i = -1; i < 9; i++) { const a = i * 128; x.beginPath(); x.moveTo(a, 8 * H); x.lineTo(a + 64, 8 * H); x.lineTo(a + 128, 8.5 * H); x.lineTo(a + 64, 9 * H); x.lineTo(a, 9 * H); x.lineTo(a + 64, 8.5 * H); x.fill(); }
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#1c1d22' : '#fbf8f0'; x.fillRect(i * 32, 9 * H + j * 32, 32, 32); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const ROW = (i) => [1 - (i + 1) / 10, 1 - i / 10];

export function buildProps(T, L, world, uniforms, tex) {
  const grp = new THREE.Group(), win = T.winter, S = 160, cells = new Map();
  const cell = (s) => { const k = Math.floor(s / S); let c = cells.get(k); if (!c) cells.set(k, (c = { g: new Geo(), t: new Geo(), r: new Geo() })); return c; };
  const at = (s, d) => { const p = T.pointAt(s, d, {}); p.y = T.heightAt(p.x, p.z); return p; };
  const panel = (g, a, b, y0, y1, row, k = '#ffffff') => { const [v0, v1] = ROW(row), A = [a[0], a[1] + y0, a[2]], B = [b[0], b[1] + y0, b[2]], C = [b[0], b[1] + y1, b[2]], D = [a[0], a[1] + y1, a[2]]; g.quadUV(A, B, C, D, 0, v0 + 0.002, 1, v1 - 0.002, k); g.quadUV(B, A, D, C, 0, v0 + 0.002, 1, v1 - 0.002, mul(k, 0.8)); };

  const arches = [], q0 = (s) => s;
  // --- łuki startu i mety: dmuchane ---
  // zwykły dzień poza rajdem (map.plain): bez łuków, bramek, tablic, banerów i kibiców
  const plain = !!T.map.plain;
  const archAt = (s, row, k) => {
    if (plain) return;
    const c = cell(s), hw = T.pointAt(s, 0, {}).w + 1.5, L0 = at(s, -hw), R0 = at(s, hw), h = 5.1, yb = Math.min(L0.y, R0.y), n = 9, pts = [];
    pts.push([L0.x, L0.y - 0.3, L0.z]); for (let i = 0; i <= n; i++) { const t = i / n, a = Math.PI * (1 - t), u = 0.5 - Math.cos(a) * -0.5; const X = lerp(L0.x, R0.x, 0.5 + 0.5 * Math.cos(a) * 1), Z = lerp(L0.z, R0.z, 0.5 + 0.5 * Math.cos(a)); const e = Math.pow(Math.sin(a), 0.42); pts.push([X, yb + 1.6 + (h - 1.6) * e, Z]); } pts.push([R0.x, R0.y - 0.3, R0.z]);
    arches.push([pts, k, q0(s)]);
    const q = T.pointAt(s, 0, {}), ox = Math.sin(q.h) * 0.62, oz = Math.cos(q.h) * 0.62, l = 0.17, r = 0.83; for (const f of [-1, 1]) { const A = [lerp(L0.x, R0.x, l) + ox * f, 0, lerp(L0.z, R0.z, l) + oz * f], B = [lerp(L0.x, R0.x, r) + ox * f, 0, lerp(L0.z, R0.z, r) + oz * f]; panel(c.t, f < 0 ? A : B, f < 0 ? B : A, yb + h - 0.62, yb + h + 0.5, row); }
    for (const p of [L0, R0]) { c.g.box(p.x, p.y + 0.25, p.z, 1.5, 0.7, 1.5, mul(k, 0.8), q.h); world.add({ x: p.x, z: p.z, y: p.y, r: 0.75, h: 5, hard: 0.9, kind: 'soft' }); }
  };
  archAt(T.startS + 9, 6, '#e4452c'); if (!T.loop) archAt(T.finishS, 7, '#1c1d22');

  // --- słupki bramek ---
  const flagG = (k) => { const g = new Geo(); g.tube([0, 0, 0], [0, 0.95, 0], 0.09, 0.075, 7, '#1c1d22', k, true); g.tube([0, 0.5, 0], [0, 0.68, 0], 0.096, 0.094, 7, '#fbf8f0'); g.tube([0, 0.9, 0], [0, 3.1, 0], 0.025, 0.012, 4, '#c9ccd2');
    const pr = [[0.95, 0.05], [1.25, 0.46], [2.0, 0.6], [2.6, 0.5], [3.0, 0.22], [3.1, 0.02]]; for (let i = 0; i < pr.length - 1; i++) { const [y0, w0] = pr[i], [y1, w1] = pr[i + 1]; g.quad([0.02, y0, 0], [w0, y0, 0], [w1, y1, 0], [0.02, y1, 0], i === 1 || i === 3 ? '#fbf8f0' : k); } return g.build(); };
  const fm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 });
  fm.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float fw=smoothstep(.02,.6,position.x)*step(.94,position.y); transformed.z+=sin(uT*6.+position.y*3.+modelMatrix[3].x)*.13*fw;'); };
  const gA = flagG('#ff5a1f'), gB = flagG('#1f8fd6'), posts = [];
  if (!plain) T.gates.forEach((g, gi) => g.posts.forEach((p, i) => { const m = new THREE.Mesh(i ? gB : gA, fm); m.position.set(p.x, p.y - 0.02, p.z); m.rotation.y = g.h + (i ? Math.PI : 0) ; m.castShadow = true; grp.add(m); posts.push({ m, home: m.position.clone(), ry: m.rotation.y, down: false, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }); }));

  // --- zakręty: tablice po zewnętrznej, bele, kibice ---
  const people = [], P = {}; let gid = 0;
  const crowd = (s, side, n, spread = 16) => { if (plain) return; gid++;
    for (let i = 0; i < n; i++) { const r = hash2(i, Math.round(s), 5), r2 = hash2(i, Math.round(s), 6), ss = s + (r - 0.5) * spread, q = T.pointAt(ss, 0, {}), d = side * (q.w + 4.6 + r2 * 3.4 + (i % 3) * 0.5), p = at(ss, d); T.project(p.x, p.z, P); if (Math.abs(P.d) < P.w + 3.4) continue; people.push({ x: p.x, y: p.y, z: p.z, h: q.h + side * (-Math.PI / 2) * -1 + (hash2(i, Math.round(s), 8) - 0.5), r, ox: 0, oz: 0, g: gid }); }
    // taśma na palikach
    const c = cell(s); let prev = null; for (let k = 0; k <= 6; k++) { const ss = s - spread / 2 - 2 + (k * (spread + 4)) / 6, q = T.pointAt(ss, 0, {}), p = at(ss, side * (q.w + 3.6)); c.g.tube([p.x, p.y - 0.2, p.z], [p.x, p.y + 1.05, p.z], 0.035, 0.03, 4, '#7a5c40'); if (prev) for (let u = 0; u < 6; u++) { const a = u / 6, b = (u + 1) / 6, sag = (t) => -0.16 * Math.sin(t * Math.PI), Y = (t) => lerp(prev.y, p.y, t) + 0.92 + sag(t), X = (t) => lerp(prev.x, p.x, t), Z = (t) => lerp(prev.z, p.z, t), k2 = u % 2 ? '#e4322a' : '#fbf8f0'; c.g.quad([X(a), Y(a), Z(a)], [X(b), Y(b), Z(b)], [X(b), Y(b) + 0.11, Z(b)], [X(a), Y(a) + 0.11, Z(a)], k2).quad([X(b), Y(b), Z(b)], [X(a), Y(a), Z(a)], [X(a), Y(a) + 0.11, Z(a)], [X(b), Y(b) + 0.11, Z(b)], k2); } prev = p; }
  };
  if (!plain) T.notes.forEach((n, i) => {
    if (n.type === 'turn' && n.sev <= 4) {
      const out = -n.dir, mid = (n.s + n.e) / 2, k = n.sev <= 1 ? 5 : n.sev === 2 ? 4 : 3;
      for (let j = 0; j < k; j++) { const s = lerp(n.s + 8, n.e - 4, (j + 0.5) / k), q = T.pointAt(s, 0, {}); if (T.surf[Math.round(s)]) continue; const d = out * (q.w + 2.5), p = at(s, d), rx = -Math.cos(q.h + 0.0), rz = Math.sin(q.h), look = q.h, w = 0.85;
        // tablica ustawiona przodem do nadjeżdżającego
        const tx = -Math.cos(look + n.dir * -0.5), tz = Math.sin(look + n.dir * -0.5), A = [p.x - tx * w, p.y, p.z - tz * w], B = [p.x + tx * w, p.y, p.z + tz * w], c = cell(s);
        const [v0, v1] = ROW(8), u0 = n.dir > 0 ? 0 : 0.25, u1 = n.dir > 0 ? 0.25 : 0; c.t.quadUV([A[0], A[1] + 0.55, A[2]], [B[0], B[1] + 0.55, B[2]], [B[0], B[1] + 1.05, B[2]], [A[0], A[1] + 1.05, A[2]], u0, v0 + 0.002, u1, v1 - 0.002); c.t.quadUV([B[0], B[1] + 0.55, B[2]], [A[0], A[1] + 0.55, A[2]], [A[0], A[1] + 1.05, A[2]], [B[0], B[1] + 1.05, B[2]], 0, ROW(4)[0] + 0.01, 0.02, ROW(4)[0] + 0.02, '#888');
        for (const e of [0.2, 0.8]) c.g.tube([lerp(A[0], B[0], e), p.y - 0.3, lerp(A[2], B[2], e)], [lerp(A[0], B[0], e), p.y + 1.0, lerp(A[2], B[2], e)], 0.035, 0.035, 4, '#8f8a80'); }
      if (n.sev <= 3) { crowd(mid + 6, out, 13, 22); if (!win) for (let j = 0; j < 4; j++) { const s = n.e + 4 + j * 1.9, q = T.pointAt(s, 0, {}), p = at(s, out * (q.w + 1.9)); if (T.surf[Math.round(s)]) continue; cell(s).g.tube([p.x - Math.cos(q.h) * 0.6, p.y + 0.5, p.z + Math.sin(q.h) * 0.6], [p.x + Math.cos(q.h) * 0.6, p.y + 0.5, p.z - Math.sin(q.h) * 0.6], 0.58, 0.58, 9, '#c9a04a', '#d9b45e', true); world.add({ x: p.x, z: p.z, y: p.y, r: 0.55, h: 1.1, hard: 0.55, kind: 'soft' }); } }
    }
    if (n.type === 'jump') { crowd(n.s + 26, 1, 12, 26); crowd(n.s + 20, -1, 9, 20); }
    if (n.type === 'water') crowd(n.s + 20, 1, 10, 18);
  });
  crowd(T.startS + 14, 1, 18, 30); crowd(T.startS + 12, -1, 14, 26); if (!T.loop) { crowd(T.finishS - 6, 1, 22, 34); crowd(T.finishS - 4, -1, 18, 30); }

  // --- banery sponsorów przy bramkach i mecie ---
  let bi = 0; const banner = (s, side, len = 6) => { if (plain) return; const q = T.pointAt(s, 0, {}); if (T.surf[Math.round(s)] || T.notes.some((n) => n.type === 'turn' && n.sev <= 4 && s > n.s - 6 && s < n.e + 14) || people.some((p) => Math.hypot(p.x - at(s, side * (q.w + 2.7)).x, p.z - at(s, side * (q.w + 2.7)).z) < 7)) return; const a = at(s - len / 2, side * (T.pointAt(s - len / 2, 0, {}).w + 2.7)), b = at(s + len / 2, side * (T.pointAt(s + len / 2, 0, {}).w + 2.7)), c = cell(s); const [l, r] = side > 0 ? [b, a] : [a, b]; const fl = side > 0; panel(c.t, [(fl ? r : l).x, (fl ? r : l).y, (fl ? r : l).z], [(fl ? l : r).x, (fl ? l : r).y, (fl ? l : r).z], 0.12, 0.95, bi++ % 6); for (const p of [a, b]) c.g.tube([p.x, p.y - 0.3, p.z], [p.x, p.y + 1.02, p.z], 0.04, 0.04, 4, '#5b5f66'); };
  T.gates.forEach((g, i) => { if (!g.finish) { banner(g.s + 13, i % 2 ? 1 : -1); if (i % 3 === 0) banner(g.s + 20.5, i % 2 ? 1 : -1); } });
  for (let i = 0; i < 4; i++) { if (!T.loop) { banner(T.finishS - 34 + i * 7, 1); banner(T.finishS - 34 + i * 7, -1); } banner(T.startS + 26 + i * 7, i % 2 ? 1 : -1); }

  // --- budynki i ambona myśliwska ---
  const hut = (s, d, k) => { const p = at(s, d), q = T.pointAt(s, 0, {}), g = cell(s).g, y = p.y - 0.4, ry = q.h + 0.4, c = Math.cos(ry), sn = Math.sin(ry), V = (a, b, e) => [p.x + a * c + e * sn, y + b, p.z - a * sn + e * c]; g.box(p.x, y + 1.6, p.z, 6, 3.2, 4.6, k, ry); const rf = win ? '#f4f7fd' : '#8d3b2c', A = [V(-3.5, 3.0, -2.9), V(3.5, 3.0, -2.9), V(3.5, 5.3, 0), V(-3.5, 5.3, 0), V(-3.5, 3.0, 2.9), V(3.5, 3.0, 2.9)];
    g.quad(A[1], A[0], A[3], A[2], rf).quad(A[4], A[5], A[2], A[3], mul(rf, 0.92)).quad(A[0], A[1], A[2], A[3], mul(rf, 0.5)).quad(A[5], A[4], A[3], A[2], mul(rf, 0.5)); g.tri(V(-3, 3.2, -2.3), V(-3, 3.2, 2.3), V(-3, 5.1, 0), mul(k, 0.9)).tri(V(3, 3.2, 2.3), V(3, 3.2, -2.3), V(3, 5.1, 0), mul(k, 0.9));
    const lit = win ? [1.0, 0.72, 0.38] : '#1a222b'; for (const f of [1, -1]) for (const a of [-1.7, 1.7]) { g.quad(V(a - 0.45 * f, 1.3, 2.32 * f), V(a + 0.45 * f, 1.3, 2.32 * f), V(a + 0.45 * f, 2.3, 2.32 * f), V(a - 0.45 * f, 2.3, 2.32 * f), lit); } g.box(...V(1.6, 5.1, -0.8), 0.6, 1.3, 0.6, '#7b5a4c', ry); world.add({ x: p.x, z: p.z, y, r: 3.4, h: 5, hard: 1, kind: 'rock' }); };
  // dom z gliny: płaski dach z attyką, belki stropu, niebieskie drzwi i mniejsza przybudówka
  const adobe = (s, d, k) => { const p = at(s, d), q = T.pointAt(s, 0, {}), g = cell(s).g, y = p.y - 0.4, ry = q.h + 0.4, c = Math.cos(ry), sn = Math.sin(ry), V = (a, b, e) => [p.x + a * c + e * sn, y + b, p.z - a * sn + e * c]; g.box(p.x, y + 1.75, p.z, 6.4, 3.5, 4.8, k, ry); g.box(...V(4.4, 1.3, 0.5), 3, 2.6, 3.4, mul(k, 0.94), ry);
    for (const [a, e, w, l] of [[0, 2.28, 6.4, 0.26], [0, -2.28, 6.4, 0.26], [3.07, 0, 0.26, 4.8], [-3.07, 0, 0.26, 4.8]]) g.box(...V(a, 3.7, e), w, 0.44, l, mul(k, 1.06), ry);
    for (let i = 0; i < 6; i++) for (const f of [1, -1]) g.tube(V(-2.6 + i * 1.04, 3.05, 2.3 * f), V(-2.6 + i * 1.04, 3.05, 2.85 * f), 0.085, 0.08, 6, '#5d3f29', '#8a6242', true);
    for (const f of [1, -1]) { for (const a of [-1.9, 1.9]) g.quad(V(a - 0.4 * f, 1.5, 2.42 * f), V(a + 0.4 * f, 1.5, 2.42 * f), V(a + 0.4 * f, 2.4, 2.42 * f), V(a - 0.4 * f, 2.4, 2.42 * f), '#1a222b'); g.quad(V(-0.5 * f, 0.4, 2.42 * f), V(0.5 * f, 0.4, 2.42 * f), V(0.5 * f, 2.5, 2.42 * f), V(-0.5 * f, 2.5, 2.42 * f), '#2f6f86'); } world.add({ x: p.x, z: p.z, y, r: 3.6, h: 5, hard: 1, kind: 'rock' }); };
  const free = (s, d) => { const p = at(s, d); T.project(p.x, p.z, P); return Math.abs(P.d) > P.w + 9 && !P.surf; };
  (win ? [[60, 17], [300, -19], [1010, 21], [1090, -24], [1560, 18], [2420, -18], [2560, 20]] : [[70, -18], [470, 19], [1450, -20], [2290, 19], [2700, -19]]).forEach(([s0, d], i) => { for (let s = s0, k = 0; s < T.finishS + 60; s += 2950, k++) if (free(s, d)) (T.desert ? adobe : hut)(s, d, (T.desert ? ['#c08a5c', '#d3a878', '#b57850'] : ['#a57a4e', '#d8c9a8', '#8a5f43'])[(i + k) % 3]); });
  const tower = (s, d) => { if (!free(s, d)) return; const p = at(s, d), g = cell(s).g; for (const a of [-1, 1]) for (const b of [-1, 1]) g.tube([p.x + a * 1.1, p.y - 0.4, p.z + b * 1.1], [p.x + a * 0.75, p.y + 4.6, p.z + b * 0.75], 0.09, 0.08, 4, '#6b4c36'); g.box(p.x, p.y + 5.5, p.z, 2, 1.8, 2, '#8a6547'); g.box(p.x, p.y + 6.6, p.z, 2.6, 0.35, 2.6, win ? '#f4f7fd' : '#4d3a2e', 0, 0.6); g.box(p.x, p.y + 5.7, p.z, 2.04, 0.5, 1.5, '#1c1d22'); };
  if (!T.desert) for (let s = 0; s < T.length; s += 2950) { tower(s + 830, 17); tower(s + 1660, -18); tower(s + 2380, 19); }
  if (win) for (let s = 20; s < T.length - 5; s += 22) { if (T.surf[Math.round(s)] === 1) continue; for (const d of [-1, 1]) { const q = T.pointAt(s, 0, {}), p = at(s, d * (q.w + 1.5)), R = cell(s).r, n0 = R.p.length; R.tube([p.x, p.y - 0.4, p.z], [p.x, p.y + 1.7, p.z], 0.032, 0.026, 4, '#ff5a1f', '#ff7a2f').tube([p.x, p.y + 1.35, p.z], [p.x, p.y + 1.5, p.z], 0.036, 0.036, 4, '#1c1d22'); for (let i = n0; i < R.p.length; i += 3) (R.out ||= []).push(R.p[i] - p.x, 0, R.p[i + 2] - p.z); } }

  // --- scalone siatki ---
  const grain = (m) => { m.onBeforeCompile = (s) => { s.uniforms.uN = { value: getNoise() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPW=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; varying vec3 vPW;').replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 q=vPW; float a=texture2D(uN,vec2(q.x+q.z,q.y*.25)*.9).b, b=texture2D(uN,vec2(q.x-q.z,q.y)*.23).g; diffuseColor.rgb*=.66+.38*a+.30*b; }'); }; return m; };
  const mat = grain(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 })), tm = grain(new THREE.MeshStandardMaterial({ map: atlas(), vertexColors: true, side: THREE.FrontSide, roughness: 0.6 }));
  // Tyczka z daleka jest cieńsza niż piksel i migałaby, więc jej grubość nie spada poniżej jednego piksela (do 10 cm)
  const rod = mat.clone(), bc = mat.onBeforeCompile; rod.customProgramCacheKey = () => 'rod'; rod.onBeforeCompile = (s) => { bc(s); s.uniforms.uH = uniforms.uH; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uH; attribute vec3 aOut;').replace('#include <project_vertex>', ' transformed+=normalize(aOut)*max(0.,min(.1,1.15*length((modelViewMatrix*vec4(transformed,1.)).xyz)/(projectionMatrix[1][1]*uH))-.03);\n#include <project_vertex>'); };
  for (const c of cells.values()) { if (c.r.p.length) { const g = c.r.build(), m = new THREE.Mesh(g, rod); g.setAttribute('aOut', new THREE.Float32BufferAttribute(c.r.out, 3)); m.castShadow = m.receiveShadow = true; grp.add(m); } if (c.g.p.length) { const m = new THREE.Mesh(c.g.build(), mat); m.castShadow = m.receiveShadow = true; grp.add(m); } if (c.t.p.length) { const m = new THREE.Mesh(c.t.build(), tm); m.castShadow = true; m.receiveShadow = true; grp.add(m); } }

  // --- dmuchane łuki: gładki tunel z materiału ze szwami ---
  for (const [pts, k] of arches) {
    const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35), g = new THREE.TubeGeometry(cv, 90, 0.56, 22, false), p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal, col = new Float32Array(p.count * 3), A = new THREE.Color(k), B = new THREE.Color('#ece7da');
    for (let i = 0; i < p.count; i++) { const t = u.getX(i) * 13, f = t - Math.floor(t), seam = Math.pow(Math.abs(f - 0.5) * 2, 10), c = Math.floor(t) % 2 ? A : B; p.setXYZ(i, p.getX(i) - n.getX(i) * seam * 0.05, p.getY(i) - n.getY(i) * seam * 0.05, p.getZ(i) - n.getZ(i) * seam * 0.05); const d = 1 - seam * 0.35; col.set([c.r * d, c.g * d, c.b * d], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })); m.castShadow = m.receiveShadow = true; grp.add(m);
  }

  // --- kibice: gładkie sylwetki w trzech pozach ---
  const person = (pose) => {
    const P = [], N = [], I = [], M = [], put = (g, m, id) => { const b = P.length / 3; g.applyMatrix4(m); const q = g.attributes.position, w = g.attributes.normal; for (let i = 0; i < q.count; i++) { P.push(q.getX(i), q.getY(i), q.getZ(i)); N.push(w.getX(i), w.getY(i), w.getZ(i)); M.push(id); } for (const k of g.index.array) I.push(b + k); };
    const T4 = (x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)), limb = (a, b, r0, r1, id) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), g = new THREE.CapsuleGeometry(1, 1, 2, 7), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), t = Math.max(0, Math.min(1, y + 0.5)), r = r0 + (r1 - r0) * t; q.setXYZ(i, q.getX(i) * r, y > 0.5 ? L + (y - 0.5) * r1 : y < -0.5 ? (y + 0.5) * r0 : t * L, q.getZ(i) * r); } g.computeVertexNormals(); put(g, new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()), new THREE.Vector3(1, 1, 1)), id); };
    for (const s of [-1, 1]) { limb([s * 0.10, 0.09, 0], [s * 0.095, 0.50, 0.02], 0.052, 0.066, 2); limb([s * 0.095, 0.50, 0.02], [s * 0.085, 0.90, 0], 0.068, 0.092, 2); put(new THREE.SphereGeometry(1, 7, 5), T4(s * 0.10, 0.05, 0.045, 0.05, 0.05, 0.125), 4); }
    const torso = new THREE.LatheGeometry([[0, 0.80], [0.135, 0.82], [0.165, 0.90], [0.155, 1.02], [0.175, 1.20], [0.185, 1.33], [0.155, 1.42], [0.075, 1.475], [0.055, 1.50]].map((p) => new THREE.Vector2(...p)), 12); put(torso, T4(0, 0, 0, 1.12, 1, 0.70), 1);
    limb([0, 1.46, 0], [0, 1.55, 0.01], 0.05, 0.05, 0); put(new THREE.SphereGeometry(1, 11, 8), T4(0, 1.645, 0.012, 0.079, 0.108, 0.094), 0); put(new THREE.SphereGeometry(1, 11, 5, 0, Math.PI * 2, 0, 1.75), T4(0, 1.665, -0.006, 0.088, 0.108, 0.100), 3);
    for (const s of [-1, 1]) { const sh = [s * 0.195, 1.38, 0]; let e, h; if (pose === 0) { e = [s * 0.36, 1.58, 0.06]; h = [s * 0.30, 1.86, 0.10]; } else if (pose === 1) { e = [s * 0.27, 1.16, 0.16]; h = [s * 0.06, 1.50, 0.34]; } else { e = [s * 0.30, 1.12, -0.04]; h = [s * 0.17, 0.93, 0.11]; } limb(sh, e, 0.062, 0.05, 1); limb(e, h, 0.05, 0.036, 1); put(new THREE.SphereGeometry(1, 6, 5), T4(...h, 0.042, 0.055, 0.042), 0); }
    if (pose === 1) put(new THREE.BoxGeometry(0.15, 0.075, 0.012), T4(0, 1.55, 0.37), 5);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 1)); g.setIndex(I); return g;
  };
  const pm = new THREE.MeshStandardMaterial({ roughness: 0.88 }); pm.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute float aM; attribute vec3 aCol,aTr,aHr; varying vec3 vPC; varying vec3 vPP;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vPC=aM<.5?vec3(.52,.32,.22):aM<1.5?aCol:aM<2.5?aTr:aM<3.5?aHr:aM<4.5?vec3(.05,.045,.04):vec3(.015); vPP=position; float ph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7; float j=pow(max(0.,sin(uT*6.5+ph)),2.)*step(.55,fract(ph*.37)); transformed.y+=j*.16; float up=smoothstep(.9,1.7,position.y); transformed.x+=sin(uT*1.7+ph)*.022*up; if(position.y>1.5&&abs(position.x)>.2) transformed.xz+=vec2(sin(uT*8.+ph),cos(uT*7.+ph))*.07*(position.y-1.5)*3.;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPC; varying vec3 vPP;').replace('#include <color_fragment>', 'diffuseColor.rgb*=vPC*(.80+.20*smoothstep(.0,1.1,vPP.y))*(.90+.10*sin(vPP.y*46.+sin(vPP.x*30.)*1.5));'); };
  const PG = [person(0), person(1), person(2)], jk = ['#b3301f', '#c98a1b', '#1f5f93', '#2b2f36', '#55606b', '#0f6d68', '#8e1c26', '#4a5a37', '#d8d4c8', '#1c2a4a', '#c4622a'], tr = ['#27324a', '#1d1f24', '#4c4a40', '#3a4152', '#5a5142'], hr = ['#2a1d14', '#120e0c', '#5a3f22', '#8a6a3c', '#7d7d7d', '#7a1f1a', '#1d3557'], groups = new Map(), o = new THREE.Object3D(), k = new THREE.Color();
  people.forEach((p, i) => { const q = Math.floor(p.r * 97) % 3, key = p.g + '_' + q; let l = groups.get(key); if (!l) groups.set(key, (l = { q, l: [] })); p.im = l; p.ix = l.l.length; l.l.push(p); });
  const setP = (p) => { o.position.set(p.x + p.ox, p.y, p.z + p.oz); o.rotation.y = p.h; const s = 0.93 + p.r * 0.15; o.scale.set(s * (0.95 + ((p.r * 53) % 1) * 0.16), s, s); o.updateMatrix(); p.im.m.setMatrixAt(p.ix, o.matrix); p.im.m.instanceMatrix.needsUpdate = true; };
  for (const G of groups.values()) { const g = PG[G.q].clone(), n = G.l.length, C = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3)]; G.l.forEach((p, i) => { [jk, tr, hr].forEach((L2, j) => { k.set(L2[Math.floor(p.r * 7919 * (j + 1)) % L2.length]); C[j].set([k.r, k.g, k.b], i * 3); }); }); ['aCol', 'aTr', 'aHr'].forEach((nm, j) => g.setAttribute(nm, new THREE.InstancedBufferAttribute(C[j], 3))); const m = G.m = new THREE.InstancedMesh(g, pm, n); m.castShadow = m.receiveShadow = true; G.l.forEach(setP); m.computeBoundingSphere(); m.boundingSphere.radius += 4; grp.add(m); }

  // --- bród: tafla wody ---
  const waters = []; { let a = -1; for (let q = 0; q <= T.n; q++) { const on = q < T.n && T.surf[q] === 2; if (on && a < 0) a = q; if (!on && a >= 0) { const m = (a + q) >> 1, y = T.y[m] + 0.15, g = new THREE.PlaneGeometry(52, q - a + 40, 70, 70); g.rotateX(-Math.PI / 2); const h = T.h[m], cs = Math.cos(h), sn = Math.sin(h), gp = g.attributes.position, dp = new Float32Array(gp.count);
      for (let i = 0; i < gp.count; i++) { const lx = gp.getX(i), lz = gp.getZ(i), X = T.x[m] + lx * cs + lz * sn, Z = T.z[m] - lx * sn + lz * cs; T.project(X, Z, P); const far = 1 - clamp((Math.hypot(lx / 25, lz / ((q - a) / 2 + 15)) - 0.8) / 0.2, 0, 1); dp[i] = Math.min(y - T.heightAt(X, Z), far * 0.6); } g.setAttribute('aD', new THREE.BufferAttribute(dp, 1));
      const w = new THREE.Mesh(g, waterMat(L, uniforms, tex)); w.position.set(T.x[m], y, T.z[m]); w.rotation.y = h; w.renderOrder = 1; grp.add(w); waters.push({ x: T.x[m], z: T.z[m], y }); a = -1; } } }

  const tv = new THREE.Vector3(); let last = [];
  return {
    group: grp, posts, waters, people, far: 62,
    // tryb fabularny ma własnych ludzi, więc proste sylwetki kibiców schodzą z planu
    crowd(on) { this.nobody = !on; for (const G of groups.values()) G.m.visible = on; },
    hitPost(i, v) { const p = posts[i]; p.down = true; p.t = 0; p.v.set(v[0] * 0.85 + (Math.random() - 0.5) * 3, 3.2 + Math.random() * 2, v[2] * 0.85 + (Math.random() - 0.5) * 3); p.w.set(Math.random() * 10 - 5, Math.random() * 12 - 6, Math.random() * 10 - 5); },
    reset() { for (const p of posts) { p.down = false; p.m.position.copy(p.home); p.m.rotation.set(0, p.ry, 0); } },
    update(dt, car) {
      for (const p of posts) if (p.down && p.t < 4) { p.t += dt; p.v.y -= 9.8 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.w.x * dt; p.m.rotation.y += p.w.y * dt; p.m.rotation.z += p.w.z * dt; const g = T.heightAt(p.m.position.x, p.m.position.z) + 0.08; if (p.m.position.y < g) { p.m.position.y = g; p.v.y *= -0.3; p.v.x *= 0.6; p.v.z *= 0.6; p.w.multiplyScalar(0.5); if (p.t > 1) p.m.rotation.z += (Math.PI / 2 - p.m.rotation.z) * Math.min(1, dt * 6); } }
      // co jest dalej niż 800 m, ma na ekranie kilka pikseli, więc nie jest rysowane
      if (car && !(this.fr = ((this.fr | 0) + 1) % 20)) for (const m of grp.children) { const b = m.boundingSphere || m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere), c = b.center, w = m.matrixWorld.elements; m.visible = Math.hypot(c.x + w[12] - car.p[0], c.z + w[14] - car.p[2]) < 800 + b.radius; } if (this.nobody) for (const G of groups.values()) G.m.visible = false;
      // kibice odskakują przed autem
      if (car) { for (const G of groups.values()) { const c = G.m.boundingSphere.center; G.m.castShadow = Math.hypot(c.x - car.p[0], c.z - car.p[2]) < this.far + 10; }
        for (let i = 0; i < people.length; i++) { const p = people[i], dx = p.x + p.ox - car.p[0], dz = p.z + p.oz - car.p[2], d = Math.hypot(dx, dz); if (d < 6.5) { const f = (6.5 - d) * Math.min(1, dt * 14); p.ox += (dx / (d + 0.01)) * f; p.oz += (dz / (d + 0.01)) * f; setP(p); } else if (d > 30 && (p.ox || p.oz)) { p.ox = p.oz = 0; setP(p); } } }
    },
  };
}

// Woda: przejrzysta tafla, a pod nią siatka światła (caustics) rzucona na dno wzdłuż załamanego promienia.
// Wynik jest z góry pomnożony przez krycie, dzięki czemu światło dna dodaje się do gruntu, zamiast go zasłaniać.
export function waterMat(L, uniforms, tex) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: uniforms.uT, uSky: { value: tex.sky }, uCarP: uniforms.uCarP, uCarD: uniforms.uCarD, uFarSh: uniforms.uFarSh, uMin: uniforms.uMin, uSize: uniforms.uSize, uWake: uniforms.uWake, ...(uniforms.uRefl && { uRefl: uniforms.uRefl, uReflM: uniforms.uReflM, uReflK: uniforms.uReflK }) },
    vertexShader: 'attribute float aD; varying float d; varying vec3 w; varying vec3 vFogP; void main(){ d=aD; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; vec4 m=viewMatrix*p; vFogP=m.xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: `#define USE_FOG
      ${uniforms.uRefl ? 'uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflK;' : ''}
      uniform float uT,uWake; uniform vec3 uCarP; uniform vec2 uCarD,uMin,uSize; uniform sampler2D uFarSh; varying vec3 w; varying float d; ${skyFn(L)}
${THREE.ShaderChunk.fog_pars_fragment}
      vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      // jasne linie leżą tam, gdzie dwa najbliższe ruchome punkty są równie daleko
      float net(vec2 p,float t){ vec2 i=floor(p),f=fract(p); float a=8.,b=8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=.5+.42*sin(t+6.2831*h2(i+g)); float e=length(g+o-f); if(e<a){ b=a; a=e; } else b=min(b,e); } return exp(-(b-a)*9.); }
      void main(){ if(d<=0.) discard; vec2 p=w.xz; vec2 g=vec2(0.); float a=1.,f=1.3; for(int i=0;i<5;i++){ float an=float(i)*2.4; vec2 q=vec2(cos(an),sin(an)); float ph=dot(p,q)*f+uT*(1.1+float(i)*.35); g+=q*cos(ph)*a; a*=.72; f*=1.75; }
        // kręgi i ślad za autem
        { vec2 r=p-uCarP.xy; float l=length(r)+.01,back=max(0.,-dot(r,uCarD)); float k=uWake*exp(-max(0.,l-1.6)*.17)*smoothstep(.9,2.2,l); g+=r/l*cos(l*4.6-uT*9.)*k*3.2; float side=abs(dot(r,vec2(uCarD.y,-uCarD.x))); g+=r/l*sin(side*7.-back*2.)*uWake*exp(-abs(side-.45-back*.32)*2.2)*step(.01,back)*exp(-back*.14)*2.6; }
        float dist=length(vFogP); vec3 n=normalize(vec3(g.x*.035,1.,g.y*.035)); vec3 v=normalize(cameraPosition-w); float F=.02+.98*pow(1.-max(0.,dot(n,v)),5.); vec3 r=reflect(-v,n); r.y=abs(r.y); vec3 S=${lv(L, 'sun')}; float tree=smoothstep(.62,.18,r.y+g.x*.01); vec3 sk=skyRad(r); sk/=1.+dot(sk,vec3(.333))*.45; vec3 rf=mix(sk,vec3(.045,.065,.03)*${L.live ? 'uDay[7].rgb' : L.night ? '.12' : L.rain ? '.6' : '1.'},tree*.88); rf+=${lv(L, 'sunRGB')}*pow(max(0.,dot(r,S)),900.)*14.;
        ${uniforms.uRefl ? '{ vec4 q=uReflM*vec4(w,1.); if(uReflK>0.&&q.w>0.) rf=mix(rf,texture2D(uRefl,q.xy/q.w+n.xz*.5).rgb+rf*.12,uReflK); }' : ''}
        vec3 rr=refract(-v,n,.75); vec2 bed=p+rr.xz/max(.25,-rr.y)*d; float deep=clamp(d*2.2,0.,1.); vec2 wb=bed+g*.045; float t=uT*1.25;
        float c1=net(wb*1.15,t),c2=net(wb*1.9+4.7,-t*.8+1.),ca=c1*.75+c1*c2*1.5+c2*.25; ca*=smoothstep(.02,.12,d)*mix(1.,.45,deep)*smoothstep(75.,30.,dist);
        float lit=mix(.22,1.,texture2D(uFarSh,(p-uMin)/uSize).r); vec3 light=(${lv(L, 'sunRGB')}*.15+${lv(L, 'ambTop')}*${L.rain ? '.55' : '.2'})*lit; ${L.night ? '{ vec2 q=p-uCarP.xy; float fw=dot(q,uCarD); light+=vec3(1.5,1.2,.8)*smoothstep(.5,4.,fw)*exp(-fw*.07)*smoothstep(1.,.35,abs(dot(q,vec2(uCarD.y,-uCarD.x)))/(1.+fw*.55)); }' : ''}
        float k=1.-exp(-d*2.4); vec3 tint=vec3(.030,.070,.060)*(${lv(L, 'sunRGB')}*.10+${lv(L, 'ambTop')}); vec3 bedc=vec3(.40,.38,.24)*light*ca*(1.-F)*exp(-d*vec3(1.6,.7,.9));
        float al=mix(k*.8,1.,F)*smoothstep(0.,.05,d); vec3 c=mix(tint*k*.8,rf,F)*smoothstep(0.,.05,d); float rim=smoothstep(.05,.015,d)*smoothstep(0.,.012,d)*(.5+.5*sin(uT*1.7+p.x*2.+p.y*1.4)); c+=light*rim*.05; al=max(al,rim*.05);
        vec3 fg=airLight(vec3(0.),vFogP),tr=airLight(vec3(1.),vFogP)-fg; gl_FragColor=vec4((c+bedc)*tr+fg*al,al); }` });
}
