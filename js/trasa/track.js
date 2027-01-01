// Geometria odcinka: oś drogi, profil, przechyły, teren. Czysta logika, bez grafiki.
import { vnoise, fbm, clamp, lerp, smooth } from '../noise.js';

const D2R = Math.PI / 180;
export const DS = 1;               // próbka osi co 1 m
const BLEND = 24;                  // zasięg wpływu drogi na teren
const PAD = 260;                   // margines świata za trasą

function boxBlur(src, r) {
  const n = src.length, out = new Float32Array(n);
  let acc = 0;
  for (let i = -r; i <= r; i++) acc += src[clamp(i, 0, n - 1)];
  for (let i = 0; i < n; i++) {
    out[i] = acc / (2 * r + 1);
    acc += src[clamp(i + r + 1, 0, n - 1)] - src[clamp(i - r, 0, n - 1)];
  }
  return out;
}

// rozmycie po pętli: ostatnia próbka to znów pierwsza
function loopBlur(src, r) {
  const m = src.length - 1, out = new Float32Array(src.length);
  let acc = 0;
  for (let i = -r; i <= r; i++) acc += src[(i + m) % m];
  for (let i = 0; i < m; i++) { out[i] = acc / (2 * r + 1); acc += src[(i + r + 1) % m] - src[(i - r + m) % m]; }
  out[m] = out[0];
  return out;
}

export function buildTrack(map) {
  let total = 0;
  for (const s of map.seg) total += s[0];
  const n = Math.round(total / DS) + 1;
  let k = new Float32Array(n), g = new Float32Array(n), w = new Float32Array(n), bk = new Float32Array(n);
  const surf = new Float32Array(n), jumps = [], bumps = new Float32Array(n);
  let i = 0, acc = 0;
  for (const [len, turn, grade, o = {}] of map.seg) {
    const end = Math.min(n, Math.round((acc + len) / DS));
    if (o.j) jumps.push({ s: acc + len * 0.5, h: o.j });
    for (; i < end; i++) {
      k[i] = (turn * D2R) / len; g[i] = grade / 100; w[i] = (o.w || map.width) / 2;
      bk[i] = Math.tan((o.b || Math.min(3, Math.abs(turn) * 0.03)) * D2R) * Math.sign(turn);
      surf[i] = o.s === 'ice' ? 1 : o.s === 'water' ? 2 : 0;
    }
    acc += len;
  }
  for (; i < n; i++) { k[i] = 0; g[i] = 0; w[i] = map.width / 2; }
  const loop = !!map.loop, blur = loop ? loopBlur : boxBlur;
  k = blur(blur(k, 7), 6); g = blur(blur(g, 16), 14); w = blur(blur(w, 9), 7); bk = blur(blur(bk, 9), 8);

  // hopa: rosnąca rampa i krótszy, stromy zjazd
  for (const j of jumps) {
    const up = 26, dn = 17;
    for (let q = 0; q < n; q++) {
      const t = q * DS - j.s;
      if (t > -up && t <= 0) { const u = (t + up) / up; bumps[q] += j.h * u * u * (1.45 - 0.45 * u); }
      else if (t > 0 && t < dn) bumps[q] += j.h * (1 - smooth(0, dn, t));
    }
  }
  const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), h = new Float32Array(n);
  let hx = 0, px = 0, pz = 0, py = 0;
  for (let q = 0; q < n; q++) {
    x[q] = px; z[q] = pz; y[q] = py; h[q] = hx;
    hx -= k[q] * DS;
    px += Math.sin(hx) * DS; pz += Math.cos(hx) * DS; py += g[q] * DS;
  }
  // pętla domyka się co do punktu: resztę z zaokrągleń rozkłada się po całej długości
  if (loop) { const ex = x[n - 1], ez = z[n - 1]; for (let q = 0; q < n; q++) { x[q] -= (ex * q) / (n - 1); z[q] -= (ez * q) / (n - 1); } y.fill(0); }
  // lekkie falowanie drogi, żeby zawieszenie pracowało
  for (let q = 0; q < n && !loop; q++) {
    const calm = surf[q] === 1 ? 0 : 1;
    y[q] += calm * (0.32 * vnoise(q / 34, 3.3, map.seed) + 0.09 * vnoise(q / 11, 9.1, map.seed));
  }
  const yb = boxBlur(y, 2);
  for (let q = 0; q < n; q++) y[q] = yb[q] + bumps[q];
  // jezioro i bród leżą płasko
  flatten(y, surf, 1, 0); flatten(y, surf, 2, -0.34);

  const nx = new Float32Array(n), nz = new Float32Array(n);
  for (let q = 0; q < n; q++) { nx[q] = -Math.cos(h[q]); nz[q] = Math.sin(h[q]); }  // wektor w prawo

  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let q = 0; q < n; q++) { minX = Math.min(minX, x[q]); maxX = Math.max(maxX, x[q]); minZ = Math.min(minZ, z[q]); maxZ = Math.max(maxZ, z[q]); }
  minX -= PAD; maxX += PAD; minZ -= PAD; maxZ += PAD;

  const T = { map, loop, asphalt: !!map.asphalt, n, length: (n - 1) * DS, x, y, z, h, k, w, bk, surf, nx, nz, jumps, minX, maxX, minZ, maxZ, winter: map.season === 'winter', desert: map.season === 'desert', wet: map.cond === 'rain' };

  // --- siatka najbliższej próbki (4 m) ---
  const IC = 4, iw = Math.ceil((maxX - minX) / IC) + 1, ih = Math.ceil((maxZ - minZ) / IC) + 1;
  const idx = new Int32Array(iw * ih).fill(-1), idd = new Float32Array(iw * ih).fill(1e9);
  const RAD = 90, rc = Math.ceil(RAD / IC);
  for (let q = 0; q < n; q += 3) {
    const cx = Math.round((x[q] - minX) / IC), cz = Math.round((z[q] - minZ) / IC);
    for (let b = -rc; b <= rc; b++) for (let a = -rc; a <= rc; a++) {
      const gx = cx + a, gz = cz + b;
      if (gx < 0 || gz < 0 || gx >= iw || gz >= ih) continue;
      const dx = minX + gx * IC - x[q], dz = minZ + gz * IC - z[q], d = dx * dx + dz * dz, o = gz * iw + gx;
      if (d < idd[o]) { idd[o] = d; idx[o] = q; }
    }
  }
  T.idxAt = (px, pz) => {
    const gx = clamp(Math.round((px - minX) / IC), 0, iw - 1), gz = clamp(Math.round((pz - minZ) / IC), 0, ih - 1);
    return idx[gz * iw + gx];
  };
  // przybliżona odległość od osi (do rozmieszczania obiektów)
  T.roughDist = (px, pz) => {
    const gx = clamp(Math.round((px - minX) / IC), 0, iw - 1), gz = clamp(Math.round((pz - minZ) / IC), 0, ih - 1);
    return Math.sqrt(idd[gz * iw + gx]);
  };

  // --- odstęp od innych fragmentów trasy -> bezpieczny promień mieszania ---
  const sep = new Float32Array(n).fill(999);
  for (let q = 0; q < n; q += 4) {
    let best = 1e9;
    for (let r = 0; r < n; r += 4) {
      if (Math.abs(q - r) < 90 || (loop && n - 1 - Math.abs(q - r) < 90)) continue;
      const dx = x[q] - x[r], dz = z[q] - z[r], d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    for (let e = 0; e < 4 && q + e < n; e++) sep[q + e] = Math.sqrt(best);
  }
  T.sep = sep;
  const blendR = boxBlur(Float32Array.from(sep, (d, q) => Math.max(w[q] + 5, Math.min(w[q] + BLEND, d * 0.48))), 8);

  // --- teren bazowy: rozmyta wysokość trasy + wzgórza (siatka 12 m, próbkowanie B-spline) ---
  const BC = 12, bw = Math.ceil((maxX - minX) / BC) + 4, bh = Math.ceil((maxZ - minZ) / BC) + 4;
  // ukształtowanie z dala od drogi; dd = odległość od osi
  const wild = T.wild = (X, Z, dd) => {
    if (T.desert) return desertLand(map, X, Z, dd);
    let v = fbm(X / 130, Z / 130, 3, map.seed) * map.hills * smooth(6, 95, dd) + vnoise(X / 38, Z / 38, map.seed + 5) * 1.5;
    if (T.winter) v += smooth(60, 230, dd) * (18 + 30 * Math.abs(fbm(X / 170, Z / 170, 3, 91)));
    else v += smooth(80, 240, dd) * (5 + 9 * Math.abs(fbm(X / 150, Z / 150, 2, 91)));
    return v;
  };
  let base = new Float32Array(bw * bh), wsum = new Float32Array(bw * bh);
  for (let q = 0; q < n; q += 8) {
    for (let b = 0; b < bh; b++) for (let a = 0; a < bw; a++) {
      const dx = minX + (a - 1) * BC - x[q], dz = minZ + (b - 1) * BC - z[q], d2 = dx * dx + dz * dz;
      const wt = 1 / (d2 * d2 * 0.0006 + d2 + 60);
      base[b * bw + a] += (y[q]) * wt; wsum[b * bw + a] += wt;
    }
  }
  for (let o = 0; o < base.length; o++) base[o] /= wsum[o];
  for (let b = 0; b < bh; b++) for (let a = 0; a < bw; a++) {
    const X = minX + (a - 1) * BC, Z = minZ + (b - 1) * BC, d = T.roughDist(X, Z);
    const dd = d > 1e4 ? 150 : d;
    let v = wild(X, Z, dd);
    if (!T.winter) { const q0 = T.idxAt(X, Z); if (q0 >= 0 && surf[q0] === 2) { const t = 1 - smooth(8, 30, dd); base[b * bw + a] = lerp(base[b * bw + a], y[q0] - 0.1, t); v *= 1 - t; } }
    // jezioro
    const q = T.idxAt(X, Z);
    if (q >= 0 && surf[q] === 1 && dd < 62) { const t = 1 - smooth(34, 62, dd); base[b * bw + a] = lerp(base[b * bw + a], y[q] - 0.02, t); v *= 1 - t; }
    base[b * bw + a] += v;
  }
  T.baseAt = (px, pz) => {
    const fx = (px - minX) / BC + 1, fz = (pz - minZ) / BC + 1;
    const xi = clamp(Math.round(fx), 1, bw - 2), zi = clamp(Math.round(fz), 1, bh - 2), tx = fx - xi, tz = fz - zi;
    const ax = 0.5 * (0.5 - tx) * (0.5 - tx), bx = 0.75 - tx * tx, cx = 0.5 * (0.5 + tx) * (0.5 + tx);
    const az = 0.5 * (0.5 - tz) * (0.5 - tz), bz = 0.75 - tz * tz, cz = 0.5 * (0.5 + tz) * (0.5 + tz);
    const r = (o) => base[o - 1] * ax + base[o] * bx + base[o + 1] * cx;
    const o = zi * bw + xi;
    return r(o - bw) * az + r(o) * bz + r(o + bw) * cz;
  };

  // --- rzut punktu na oś; q: { i, f, s, d, y, w } ---
  T.project = (px, pz, out, hint = -1) => {
    let c = hint >= 0 ? hint : T.idxAt(px, pz);
    if (c < 0) { out.i = -1; out.d = 999; out.s = 0; out.w = 4; return out; }
    const dist = (q) => { const dx = px - x[q], dz = pz - z[q]; return dx * dx + dz * dz; };
    const m = n - 1; if (loop) c %= m;
    let bd = dist(c);
    for (let step = 8; step >= 1; step >>= 1) {
      let moved = true;
      while (moved) {
        moved = false;
        const up = loop ? (c + step) % m : c + step, dn = loop ? (c - step + m) % m : c - step;
        if (up < n) { const d = dist(up); if (d < bd) { bd = d; c = up; moved = true; continue; } }
        if (dn >= 0) { const d = dist(dn); if (d < bd) { bd = d; c = dn; moved = true; } }
      }
    }
    const tx = Math.sin(h[c]), tz = Math.cos(h[c]);
    const along = (px - x[c]) * tx + (pz - z[c]) * tz;
    let a = c, f = along / DS;
    if (f < 0) { a = c - 1; f += 1; }
    if (a < 0) { if (loop) a = m - 1; else { a = 0; f = clamp(along, -40, 0); } }
    if (a > n - 2) { a = n - 2; f = 1 + Math.max(0, along); }
    const ff = clamp(f, 0, 1), b = a + 1;
    const rx = lerp(nx[a], nx[b], ff), rz = lerp(nz[a], nz[b], ff);
    const cx = lerp(x[a], x[b], ff), cz = lerp(z[a], z[b], ff);
    out.i = a; out.f = ff; out.s = (a + f) * DS;
    out.d = (px - cx) * rx + (pz - cz) * rz;
    out.over = Math.max(0, f > 1 ? f - 1 : f < 0 ? -f : 0);
    out.w = lerp(w[a], w[b], ff); out.y = lerp(y[a], y[b], ff); out.bk = lerp(bk[a], bk[b], ff);
    out.R = lerp(blendR[a], blendR[b], ff); out.surf = T.asphalt ? 4 : surf[c];
    return out;
  };

  const P = {};
  T.heightAt = (px, pz) => {
    const base = T.baseAt(px, pz);
    const p = T.project(px, pz, P);
    if (p.i < 0) return base;
    const ad = Math.abs(p.d);
    const reach = ad + p.over * 0.6;
    if (reach > p.R) return base;
    const cd = clamp(p.d, -p.w - 1.2, p.w + 1.2);
    let road = p.y - cd * p.bk;
    const e = ad - p.w;
    if (T.winter) {
      // banda śnieżna przy krawędzi
      if (p.surf !== 1) road += 0.62 * smooth(0.15, 1.5, e) * (0.85 + 0.3 * vnoise(p.s / 9, p.d > 0 ? 1 : 7, 3));
    } else if (!T.asphalt) {
      // niski rowek i skarpa po zewnętrznej przechyłu
      road -= 0.2 * smooth(0.1, 1.0, e) * (1 - smooth(1.4, 3.2, e));
      road += Math.max(0, p.d * p.bk > 0 ? 0 : Math.abs(p.bk) * 4.2 - 0.12) * smooth(0.2, 2.4, e);
    }
    const rough = T.asphalt ? 0.002 : p.surf === 1 ? 0.004 : 0.016 + 0.045 * smooth(-0.6, 1.8, e);
    road += rough * (vnoise(px * 0.62, pz * 0.62, 5) + 0.5 * vnoise(px * 1.7, pz * 1.7, 8));
    const t = smooth(p.w + 1.6, p.R, reach);
    return lerp(road, base, t);
  };
  T.normalAt = (px, pz, out) => {
    const e = 0.35, a = T.heightAt(px - e, pz), b = T.heightAt(px + e, pz), c = T.heightAt(px, pz - e), d = T.heightAt(px, pz + e);
    const X = a - b, Z = c - d, Y = 2 * e, l = Math.hypot(X, Y, Z);
    out.x = X / l; out.y = Y / l; out.z = Z / l; return out;
  };
  // 0 = szuter/śnieg, 1 = lód, 2 = woda, 3 = pobocze
  T.surfaceAt = (px, pz) => {
    const p = T.project(px, pz, P);
    if (p.i < 0) return 3;
    if (p.surf === 1 && Math.abs(p.d) < 32) return 1;
    if (Math.abs(p.d) > p.w + 0.35) return 3;
    return p.surf;
  };
  T.pointAt = (s, d, out) => {
    if (loop) s = ((s % T.length) + T.length) % T.length;
    const f = clamp(s / DS, 0, n - 1.001), a = f | 0, t = f - a;
    out.x = lerp(x[a], x[a + 1], t) + lerp(nx[a], nx[a + 1], t) * d;
    out.z = lerp(z[a], z[a + 1], t) + lerp(nz[a], nz[a + 1], t) * d;
    out.h = lerp(h[a], h[a + 1], t); out.w = lerp(w[a], w[a + 1], t); out.k = lerp(k[a], k[a + 1], t);
    return out;
  };

  // podwórka z map.yards: [s, d, promień]; teren schodzi do poziomu drogi, a drzewa i trawa omijają koło (T.yard)
  if (map.yards) {
    const raw = T.heightAt, Y = map.yards.map(([s, d, r]) => { const q = T.pointAt(s, 0, {}), c = T.pointAt(s, d, {}); return { x: c.x, z: c.z, r, y: raw(q.x, q.z) - 0.06 }; }), Q = {};
    T.heightAt = (px, pz) => {
      const h = raw(px, pz); for (const o of Y) { const l = Math.hypot(px - o.x, pz - o.z); if (l > o.r * 1.5) continue; T.project(px, pz, Q); return lerp(h, o.y + 0.02 * vnoise(px * 0.9, pz * 0.9, 5), (1 - smooth(o.r * 0.95, o.r * 1.5, l)) * smooth(-0.4, 2.2, Math.abs(Q.d) - Q.w)); } return h;
    };
    T.yard = (px, pz, pad = 0) => Y.some((o) => Math.hypot(px - o.x, pz - o.z) < o.r + pad);
  }

  T.startS = 22;
  T.finishS = loop ? T.length : T.length - 78;
  if (loop) T.gates = []; else buildGates(T);
  buildNotes(T);
  return T;

  function flatten(y, surf, id, off) {
    let a = -1;
    for (let q = 0; q <= n; q++) {
      const on = q < n && surf[q] === id;
      if (on && a < 0) a = q;
      if (!on && a >= 0) {
        let m = 0; for (let r = a; r < q; r++) m += y[r]; m = m / (q - a) + off;
        const R = 34;
        const lo = y[Math.max(0, a - R)], hi = y[Math.min(n - 1, q + R)];
        for (let r = Math.max(0, a - R); r < Math.min(n, q + R); r++) {
          if (r < a) y[r] = lerp(lo, m, smooth(a - R, a, r)) * 1;
          else if (r >= q) y[r] = lerp(m, hi, smooth(q, q + R, r));
          else y[r] = m;
        }
        a = -1;
      }
    }
  }
}

// Pustynia: wydmy o stromym zawietrznym stoku albo płaskowyże z dwoma progami skalnymi
function desertLand(map, X, Z, dd) {
  const S = map.seed;
  if (map.land === 'kanion') {
    const m = 0.5 + 0.5 * fbm(X / 210, Z / 210, 3, S) + 0.10 * vnoise(X / 34, Z / 34, S + 2), H = map.hills * (4 + 1.8 * vnoise(X / 420, Z / 420, S + 9)), far = smooth(150, 420, dd);
    const k = 0.58 * smooth(0.44, 0.50, m + far * 0.05) + 0.42 * smooth(0.60, 0.65, m + far * 0.05);
    return H * k * smooth(15, 44, dd) + vnoise(X / 38, Z / 38, S + 5) * 1.3 + 9 * far * k;
  }
  const c = 0.866, n = 0.5, u = X * c + Z * n, w = -X * n + Z * c, bend = 46 * vnoise(w / 150, u / 260, S), ph = (u + bend) / 118, f = ph - Math.floor(ph), crest = f < 0.7 ? smooth(0, 0.7, f) : 1 - smooth(0.7, 1, f);
  const h = 0.55 + 0.45 * vnoise(u / 230, w / 170, S + 3), big = Math.pow(1 - Math.abs(vnoise(X / 330, Z / 330, S + 7)), 3);
  return crest * h * map.hills * smooth(9, 60, dd) + big * 26 * smooth(70, 260, dd) + vnoise(X / 38, Z / 38, S + 5) * 1.1;
}

// Bramki co ok. 160 m; słupki stoją na drodze, więc przejazd „na styk” kosztuje odwagę.
function buildGates(T) {
  const gates = [], step = 158;
  const cnt = Math.max(6, Math.round((T.finishS - T.startS - 60) / step));
  for (let i = 1; i <= cnt; i++) {
    let s = T.startS + 30 + ((T.finishS - T.startS - 30) * i) / cnt;
    if (i < cnt) {
      // nie stawiaj bramki w locie po hopie ani w brodzie
      for (const j of T.jumps) if (s > j.s - 12 && s < j.s + 48) s = j.s + 58;
      if (T.surf[Math.round(s)] === 2) s += 42;
    } else s = T.finishS;
    const p = T.pointAt(s, 0, {});
    const half = i === cnt ? p.w + 0.9 : Math.max(1.95, p.w - (T.surf[Math.round(s)] === 1 ? 3.2 : 0.55));
    const posts = [-1, 1].map((side) => {
      const q = T.pointAt(s, side * half, {});
      return { x: q.x, z: q.z, y: T.heightAt(q.x, q.z), side, d: side * half };
    });
    gates.push({ i: i - 1, s, half, posts, h: p.h, finish: i === cnt });
  }
  T.gates = gates;
}

// Opis trasy z krzywizny: 1 = najciaśniejszy, 6 = prawie prosta
function buildNotes(T) {
  const notes = [], { k, n } = T;
  let a = -1, sg = 0;
  const flush = (b) => {
    if (a < 0) return;
    let ang = 0, mx = 0;
    for (let q = a; q < b; q++) { ang += k[q]; mx = Math.max(mx, Math.abs(k[q])); }
    ang = Math.abs(ang) / D2R;
    if (ang > 12) {
      const R = 1 / mx;
      const deg = R < 21 && ang > 100 ? 0 : R < 26 ? 1 : R < 36 ? 2 : R < 52 ? 3 : R < 75 ? 4 : R < 110 ? 5 : 6;
      notes.push({ type: 'turn', dir: sg > 0 ? 1 : -1, sev: deg, s: a, e: b, long: b - a > 85, angle: ang });
    }
    a = -1;
  };
  for (let q = 0; q < n; q++) {
    const s = Math.abs(k[q]) > 0.0035 ? Math.sign(k[q]) : 0;
    if (s !== sg) { flush(q); sg = s; if (s) a = q; }
  }
  flush(n);
  for (const j of T.jumps) notes.push({ type: 'jump', s: j.s - 6, e: j.s + 20, big: j.h > 1.5 });
  let ps = 0, pw = T.map.width / 2;
  for (let q = 0; q < n; q++) {
    if (T.surf[q] !== ps) { if (T.surf[q] === 1) notes.push({ type: 'ice', s: q, e: q + 60 }); if (T.surf[q] === 2) notes.push({ type: 'water', s: q, e: q + 36 }); ps = T.surf[q]; }
    if (T.w[q] < 3.25 && pw >= 3.25) notes.push({ type: 'narrow', s: q, e: q + 40 });
    pw = T.w[q];
  }
  // mgła zbiera się nad wodą, w najniższych miejscach drogi i na jeziorze: jeden płat na 1,4 km, najmniej 6, co najmniej 230 m od siebie
  const mist = T.mist = [], MX = T.loop ? 0 : Math.max(6, Math.round(T.length / 1400)), put = (s, r, k, gap = MX > 6 ? 600 : 230) => { if (mist.length < MX && s > T.startS + 150 && s < T.finishS - 60 && mist.every((m) => Math.abs(m.s - s) > gap)) mist.push({ s, x: T.x[s], y: T.y[s], z: T.z[s], r, k }); };
  for (let q = 1; q < n; q++) if (T.surf[q] && !T.surf[q - 1]) { let e = q; while (T.surf[e]) e++; put((q + e) >> 1, T.surf[q] === 1 ? 62 : 46, 1, 230); }
  { const low = []; for (let q = 200; q < n - 100; q += 5) { let up = 0; for (const d of [-90, -60, -30, 30, 60, 90]) up += T.y[clamp(q + d, 0, n - 1)] - T.y[q]; low.push([up / 6 + (T.map.seed * q) % 7 * 0.04, q]); } low.sort((a, b) => b[0] - a[0]); for (const [, q] of low) put(q, 40, 0.85); }
  for (const m of mist) notes.push({ type: 'mist', s: Math.max(1, Math.round(m.s - m.r * 0.8)), e: Math.round(m.s + m.r * 0.6) });
  notes.sort((p, q) => p.s - q.s);
  T.notes = notes;
}
