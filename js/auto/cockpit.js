// Kabina widziana oczami kierowcy: kierownica, zegary, ręce i lewarek. Powstaje dopiero przy pierwszym wejściu do tego widoku.
import * as THREE from '../../vendor/three.module.js';
import { Mesh3, rbox, M4, mask, cabin } from './carmesh.js';
import { buildInterior, grain, suede } from './interior.js';
import { buildHands } from './hands.js';
import { cabinOf } from './wnetrza.js';
import { drawDials, sizeOf, A0, A1 } from './zegary.js';
import { clamp, lerp } from '../noise.js';

const KNOB = 0.29; // wysokość gałki nad przegubem: długi rajdowy drążek, żeby zmianę biegu było widać zza kierownicy
export const EYE = [0.35, 1.165, -0.17]; // oczy kierowcy; x dodatni to lewa strona auta
const FN = '"Saira Extra Condensed","Arial Narrow",sans-serif';
const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); f(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return [t, x]; };

export function buildCockpit(car, amb = [0.5, 0.5, 0.5], season = '', exposure = 0.5) {
  const { S, dy, spec } = car, K = cabinOf(spec), CL = K.cluster, G = new THREE.Group(), own = [], cab = car.mats.inner.userData.cab, std = (o) => { const m = mask(new THREE.MeshStandardMaterial({ envMapIntensity: o.metalness ? 1 : 0.4, ...o }), cabin(cab), 'cab'); own.push(m); return m; };
  const dark = std({ color: '#1b1d21', roughness: 0.7, bumpMap: grain(), bumpScale: 0.5 }), steel = std({ color: '#a3a7ad', roughness: 0.35, metalness: 0.8 }), acc = car.mats.accent, red = Math.round(spec.redline), top = Math.max(200, Math.ceil(spec.vg.at(-1) * 3.6 / 40) * 40);
  const add = (g, m, p, mt) => { const o = new THREE.Mesh(g, m); if (mt) o.applyMatrix4(mt); o.receiveShadow = true; p.add(o); return o; };
  // kierownica: wieniec, trzy ramiona, znacznik na godzinie dwunastej
  const col = new THREE.Group(), sw = new THREE.Group(); col.position.set(0.35, 0.918 + dy, 0.268); col.rotation.x = 0.42; col.add(sw); G.add(col); add(new THREE.CylinderGeometry(0.028, 0.034, 0.30, 16), dark, col, M4(0, 0, 0.15, Math.PI / 2));
  steering(spec.swh | 0, K.wheel, { sw, add, std, own, steel, acc, dark });
  // zegary: jedna tarcza z rysunkiem, dwie wskazówki, wyświetlacz biegu i lampki zmiany biegu
  const bin = new THREE.Group(); const bz = Math.min(0.385, S.cowlZ - 0.42); bin.position.set(0.35, EYE[1] - 0.358 * (bz - EYE[2]) + dy, bz); bin.rotation.set(0.28, Math.PI, 0); bin.scale.setScalar(0.86); // tak, żeby cała skala mieściła się między wieńcem a piastą
  G.add(bin); add(rbox(CL.w + 0.03, CL.h + 0.024, 0.11, 0.03), dark, bin, M4(0, -0.002, -0.062)); const hk = (CL.w + 0.064) / 0.364, hy = CL.h / 0.123; const hoodG = new Mesh3(); hoodG.grid(28, 6, (u, v) => { const x = lerp(-0.182, 0.182, u), e = Math.pow(Math.abs(x) / 0.182, 5); return [x * hk, (0.083 - e * 0.050 - v * 0.004) * hy, lerp(-0.12, 0.034 - e * 0.012, v)]; }).grid(28, 6, (u, v) => { const x = lerp(0.176, -0.176, u), e = Math.pow(Math.abs(x) / 0.176, 5); return [x * hk, (0.074 - e * 0.050) * hy, lerp(-0.12, 0.034 - e * 0.012, v)]; }).grid(28, 2, (u, v) => { const x = lerp(-0.182, 0.182, u), e = Math.pow(Math.abs(x) / 0.182, 5); return [x * hk * (1 - v * 0.03), (0.079 - e * 0.050 - v * 0.005) * hy, 0.034 - e * 0.012 + Math.sin(v * Math.PI) * 0.003]; }); add(hoodG.geo(0, 0.3), dark, bin); for (const s of [1, -1]) add(rbox(0.014, CL.h - 0.008, 0.12, 0.006), dark, bin, M4(s * (CL.w / 2 + 0.021), -0.020, -0.045)); // daszek z zaokrąglonymi bokami
  // tarcze świecą własnym światłem, więc czyta się je tak samo w słońcu, w śniegu i w nocy; jasność jest wyliczona pod ekspozycję mapy
  const lum = 0.62 / exposure, [td] = tex(...sizeOf(CL), (x) => drawDials(x, CL, { red, top, spec })), dm = mask(new THREE.MeshBasicMaterial({ map: td, color: new THREE.Color().setScalar(lum), alphaTest: 0.5 })); own.push(dm); add(new THREE.PlaneGeometry(CL.w, CL.h), dm, bin, M4(0, 0, -0.005));
  const nm = mask(new THREE.MeshBasicMaterial({ color: new THREE.Color(CL.needle).multiplyScalar(lum * 2.4) })); own.push(nm); const ndl = [CL.tach, CL.speed].map((d) => { const q = new THREE.Group(); q.position.set(d.x, d.y, 0.001); add(new THREE.PlaneGeometry(0.0034, d.r).translate(0, d.r * 0.39, 0), nm, q); add(new THREE.CircleGeometry(d.r * 0.14, 20), dark, q, M4(0, 0, 0.0006)); bin.add(q); return q; });
  const [ti, ix] = tex(128, 192, () => {}); const im = mask(new THREE.MeshBasicMaterial({ map: ti, color: new THREE.Color().setScalar(lum) })); own.push(im); add(new THREE.PlaneGeometry(0.026, 0.038), im, bin, M4(CL.info.x, CL.info.y, 0.0018)); let shown = ''; const info = (g, n, hot) => { const k = g + '/' + n + hot; if (k === shown) return; shown = k; ix.fillStyle = '#0b0c0e'; ix.fillRect(0, 0, 128, 192); for (let i = 0; i < 5; i++) { ix.fillStyle = i < n ? (hot ? '#ff3b1a' : i < 3 ? '#5fd35a' : '#ffb02e') : '#25282e'; ix.beginPath(); ix.arc(16 + i * 24, 20, 9, 0, 7); ix.fill(); } ix.fillStyle = hot ? '#ff5a2a' : '#ffd9a0'; ix.font = `800 158px ${FN}`; ix.textAlign = 'center'; ix.textBaseline = 'middle'; ix.fillText(g, 64, 118); ti.needsUpdate = true; };
  // tunel z lewarkiem, pokrętła i siatka schowka
  add(rbox(0.20, 0.16, 0.52, 0.04), dark, G, M4(0, 0.63 + dy, 0.10)); const lev = new THREE.Group(); lev.position.set(0.03, 0.72 + dy, 0.17); G.add(lev); add(new THREE.CylinderGeometry(0.008, 0.010, KNOB - 0.005, 12), K.knob === 'rally' ? steel : dark, lev, M4(0, KNOB / 2 - 0.005, 0)); add(new THREE.SphereGeometry(0.026, 20, 14), dark, lev, M4(0, KNOB, 0)); add(new THREE.TorusGeometry(0.018, 0.0018, 8, 24), K.knob === 'rally' ? acc : steel, lev, M4(0, KNOB + 0.017, 0, Math.PI / 2)); add(lathe0(), dark, lev);
  const inside = buildInterior({ car, G, std, own, acc });
  // z fotela lakier maski i błotników odbija mniej i szerzej, żeby słońce i śnieg nie wypalały kadru
  const shiny = [car.mats.body, car.mats.paint, car.mats.accent], was = shiny.map((m) => [m.envMapIntensity, m.clearcoatRoughness]), calm = (on) => shiny.forEach((m, i) => { m.envMapIntensity = was[i][0] * (on ? 0.6 : 1); m.clearcoatRoughness = on ? 0.3 : was[i][1]; });
  // lusterka boczne: niebo, linia drzew, droga i własny bok; obraz stały, bo drugi przebieg sceny kosztowałby klatki
  const [ta, tb, ra, rb, rd] = { winter: ['#46545c', '#7d8a92', '#cfd6da', '#b9c2c8', '#dde2e4'], desert: ['#8f6a4b', '#a98560', '#c9a273', '#ab855c', '#d8b68a'] }[season] || ['#3d4a36', '#4d553f', '#8a8172', '#6b6458', '#a89d8b'], lm = (amb[0] + amb[1] + amb[2]) / 3; for (const [x, y, z, s] of S.mir) { const [t] = tex(256, 160, (c) => { const g = c.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#dfe7ee'); g.addColorStop(0.42, '#b9c4c9'); g.addColorStop(0.43, ta); g.addColorStop(0.58, tb); g.addColorStop(0.59, ra); g.addColorStop(1, rb); c.fillStyle = g; c.fillRect(0, 0, 256, 160); c.fillStyle = ta; for (let i = 0; i < 40; i++) { c.beginPath(); c.ellipse(i * 6.6, 68, 8, 7 + (i * 37 % 13), 0, 0, 7); c.fill(); } c.fillStyle = rd; c.beginPath(); c.moveTo(120, 94); c.lineTo(136, 94); c.lineTo(200, 160); c.lineTo(40, 160); c.fill(); c.fillStyle = '#' + car.mats.paint.color.getHexString(); const e = s > 0 ? 256 : 0, q = -s; c.beginPath(); c.moveTo(e, 40); c.lineTo(e + q * 46, 78); c.lineTo(e + q * 62, 160); c.lineTo(e, 160); c.fill(); c.fillStyle = 'rgba(10,12,16,.75)'; c.beginPath(); c.moveTo(e, 40); c.lineTo(e + q * 40, 74); c.lineTo(e, 84); c.fill(); }); const m = mask(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color().setScalar(lm < 0.1 ? 0.025 : Math.min(1.6, lm * 1.5)) })); own.push(m); add(new THREE.CircleGeometry(1, 40), m, G, M4(x, y + dy, z - 0.0615, 0, Math.PI + s * 0.12, 0, [0.077, 0.047, 1])); }
  // ręce: chwyt na wieńcu, przekładanie i sięganie do gałki (hands.js)
  const hands = buildHands({ car, G, std, own, rig: { wheel: sw, R: 0.168, tube: (spec.swh | 0) || K.wheel === 'rally' ? 0.0162 : 0.0148, grip: 0.20, lever: lev, knob: [0, KNOB, 0] } });
  car.chassis.add(G); G.visible = false; let st = 0, rpm = 0, lx = 0, lz = 0, free = true;
  return {
    group: G, hands, dim: 1, show(on) { G.visible = on; car.seat(on); calm(on); if (on) cab.value.setRGB(...amb.map((v, i) => v * 0.68 + [0.70, 0.62, 0.52][i] * this.dim)); else cab.value.setRGB(0, 0, 0); },
    update(C, dt) {
      const k = (r) => 1 - Math.exp(-dt * r); st += (C.steer * 4.4 - st) * k(22); sw.rotation.z = st; rpm += (C.rpm - rpm) * k(24); // +x to lewa strona, więc obrót w prawo jest dodatni
      ndl[0].rotation.z = lerp(A0, A1, clamp(rpm / ((Math.ceil(red / 1000) + 1) * 1000), 0, 1)); ndl[1].rotation.z = lerp(A0, A1, clamp(C.speed * 3.6 / top, 0, 1)); const u = rpm / red; info(C.fwd < -0.6 ? 'R' : String(C.gear), clamp(Math.ceil((u - 0.70) / 0.05), 0, 5), u > 0.94);
      // drążek staje w polu aktualnego biegu, też przy automacie; wsteczny ma własne pole po lewej z przodu
      if (free) { const rev = C.fwd < -0.6, [gx, row] = rev ? [0.2, 1] : [(C.gear <= 2 ? 1 : C.gear <= 4 ? 0 : -1) * 0.10, C.gear % 2 ? 1 : -1]; lx += (gx - lx) * k(16); lz += (row * 0.14 - lz) * k(16); lev.rotation.set(lz, 0, -lx); }
      free = hands.update(C, dt, st);
    },
    dispose() { hands.shade.dispose(); G.traverse((o) => o.geometry?.dispose()); G.removeFromParent(); for (const m of own) { m.map?.dispose(); m.dispose(); } },
  };
}
const lathe0 = () => new THREE.LatheGeometry([[0.055, 0], [0.040, 0.030], [0.022, 0.055], [0.011, 0.075]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
// kierownice: seryjna z szeroką poduszką, sportowa z głęboką misą, płaska rajdowa z przyciskami
function steering(swh, stock, { sw, add, std, own, steel, acc, dark }) {
  const factory = !swh, kind = swh || (stock === 'rally' ? 1 : 0), yellow = stock === 'rally' ? std({ color: '#e8b918', roughness: 0.8 }) : acc;
  const tone = '#1a1b1e', b = (kind ? suede : grain)().clone(); b.repeat.set(24, 3); b.needsUpdate = true; own.push(b); const rim = std({ color: tone, roughness: kind ? 0.98 : 0.55, bumpMap: b, bumpScale: 1.4 }), sew = std({ color: kind ? '#d8481f' : '#4a4c51', roughness: 0.8 }), R = 0.168, stitch = new Mesh3();
  const D = (a) => { const x = Math.cos(a) * R, y = Math.sin(a) * R; return [x, kind === 2 ? Math.max(y, -0.122 - 0.012 * Math.cos(x / R * 1.5)) : y]; }, P = Array.from({ length: 96 }, (_, i) => { const [x, y] = D(i / 96 * Math.PI * 2); return new THREE.Vector3(x, y, 0); }), curve = new THREE.CatmullRomCurve3(P, true);
  add(new THREE.TubeGeometry(curve, 128, kind ? 0.0162 : 0.0148, 16, true), rim, sw); for (let i = 0; i < 108; i++) { const a = i / 108 * Math.PI * 2, [x, y] = D(a), n = Math.hypot(x, y), k = (n - (kind ? 0.0158 : 0.0144)) / n; stitch.add(rbox(0.0052, 0.0016, 0.0016, 0.0006), M4(x * k, y * k, -0.0036, 0, 0, a + Math.PI / 2 + (i % 2 ? 0.45 : -0.45))); } add(stitch.geo(0, 0.4), sew, sw);
  if (!kind) { // fabryczne: bez znaków marki, każde auto ma swój układ ramion i poduszkę
    const pad = (pts, depth, z) => { const p = new THREE.Shape(); p.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 2) p.quadraticCurveTo(...pts[i], ...pts[i + 1]); add(new THREE.ExtrudeGeometry(p, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 4, curveSegments: 16 }), dark, sw, M4(0, 0, z)); };
    const spoke = (x0, y0, a, w, l) => add(rbox(l, w, 0.013, 0.006), dark, sw, M4(x0 + Math.cos(a) * l * 0.42, y0 + Math.sin(a) * l * 0.42, -0.004, 0, 0, a));
    if (stock === 'p911') { // okrągła piasta i trzy szerokie ramiona
      add(new THREE.CylinderGeometry(0.052, 0.058, 0.026, 40), dark, sw, M4(0, -0.006, -0.018, Math.PI / 2)); add(new THREE.CylinderGeometry(0.043, 0.045, 0.008, 40), dark, sw, M4(0, -0.006, -0.034, Math.PI / 2));
      for (const s of [1, -1]) spoke(s * 0.040, -0.006, s > 0 ? -0.04 : Math.PI + 0.04, 0.046, 0.128); spoke(0, -0.046, -Math.PI / 2, 0.050, 0.122); return;
    }
    if (stock === 'quattro') { // szeroka prostokątna poduszka, cztery ramiona
      pad([[-0.096, 0.020], [0, 0.030], [0.096, 0.020], [0.104, -0.014], [0.090, -0.046], [0, -0.052], [-0.090, -0.046], [-0.104, -0.014], [-0.096, 0.020]], 0.020, -0.028);
      for (const [x0, y0, a, w] of [[0.090, 0.006, 0.02, 0.034], [-0.090, 0.006, Math.PI - 0.02, 0.034], [0.052, -0.048, -1.02, 0.026], [-0.052, -0.048, Math.PI + 1.02, 0.026]]) spoke(x0, y0, a, w, 0.100); return;
    }
    pad([[-0.076, 0.028], [0, 0.044], [0.076, 0.028], [0.090, -0.010], [0.064, -0.052], [0, -0.066], [-0.064, -0.052], [-0.090, -0.010], [-0.076, 0.028]], 0.020, -0.026);
    for (const [x0, y0, a] of [[0.07, 0.012, 0.10], [-0.07, 0.012, Math.PI - 0.10], [0.055, -0.045, -0.90], [-0.055, -0.045, Math.PI + 0.90]]) spoke(x0, y0, a, 0.030, 0.105); add(new THREE.CylinderGeometry(0.019, 0.021, 0.004, 32), dark, sw, M4(0, -0.008, -0.0350, -Math.PI / 2)); add(new THREE.TorusGeometry(0.0195, 0.0013, 8, 40), steel, sw, M4(0, -0.008, -0.0368)); return; }
  // blacha z otworami
  const arm = new THREE.Shape(); arm.moveTo(0.030, 0.017); arm.lineTo(0.158, 0.0125); arm.lineTo(0.158, -0.0125); arm.lineTo(0.030, -0.017); arm.closePath(); for (let i = 0; i < 3; i++) { const h = new THREE.Path(); h.absarc(0.068 + i * 0.030, 0, 0.0078 - i * 0.0009, 0, Math.PI * 2, true); arm.holes.push(h); } const sg = new THREE.ExtrudeGeometry(arm, { depth: 0.004, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 2, curveSegments: 14 }), blk = std({ color: kind === 2 || factory ? '#2b2d31' : '#a3a7ad', roughness: 0.34, metalness: 0.8 });
  for (const a of [0.06, Math.PI - 0.06, -Math.PI / 2]) { const m = M4(0, 0, 0, 0, 0, a); if (kind === 2 && a < 0) m.multiply(M4(0, 0, 0, 0, 0, 0, [0.80, 1, 1])); add(sg.clone(), blk, sw, m); } sg.dispose(); const ring = new THREE.LatheGeometry([[0.044, 0], [0.044, 0.010], [0.040, 0.014], [0.034, 0.012], [0.032, 0.004], [0.0, 0.004]].map(([r, y]) => new THREE.Vector2(r, y)), 40); add(ring, blk, sw, M4(0, 0, 0, -Math.PI / 2)); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; add(new THREE.CylinderGeometry(0.0030, 0.0030, 0.003, 6), steel, sw, M4(Math.cos(a) * 0.0385, Math.sin(a) * 0.0385, -0.0165, Math.PI / 2)); }
  add(new THREE.SphereGeometry(0.052, 28, 10, 0, Math.PI * 2, 0, 0.66), factory ? dark : acc, sw, M4(0, 0, 0.032, -Math.PI / 2)); add(new THREE.TorusGeometry(R, 0.0168, 14, 8, 0.12), yellow, sw, M4(0, 0, 0, 0, 0, Math.PI / 2 - 0.06));
  if (kind === 2) for (const s of [1, -1]) for (let i = 0; i < 2; i++) { add(new THREE.CylinderGeometry(0.0085, 0.0095, 0.008, 18), i ? steel : acc, sw, M4(s * (0.108 - i * 0.0), 0.030 - i * 0.052, -0.005, Math.PI / 2)); }
}
