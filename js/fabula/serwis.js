// Nocny serwis przed ostatnim odcinkiem: lampy halogenowe, bus, kobyłki, opony i narzędzia.
import * as THREE from '../../vendor/three.module.js';
import { rbox } from '../auto/carmesh.js';

// Układ współrzędnych serwisu: x w prawo auta, z przed maskę, y nad ziemią.
export function frame(T, pos, quat) {
  const A = pos.clone(), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).setY(0).normalize(), rt = new THREE.Vector3(-fw.z, 0, fw.x), yaw = Math.atan2(fw.x, fw.z);
  return { A, fw, rt, yaw, at(x, y, z, out = new THREE.Vector3()) { out.copy(A).addScaledVector(rt, x).addScaledVector(fw, z); out.y = T.heightAt(out.x, out.z) + y; return out; } };
}

export function buildService(F, R) {
  const group = new THREE.Group(), props = new THREE.Group(), rig = new THREE.Group(), lamps = []; group.add(props);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
  const mesh = (into, geo, m, x, y, z, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); F.at(x, y, z, o.position); o.rotation.set(0, F.yaw + ry, rz, 'YXZ'); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  const steel = std('#2a2c30', { metalness: 0.7, roughness: 0.4 }), black = std('#0e0e10', { roughness: 0.95 });
  const lamp = (x, z, tx, tz, int, h, shadow) => {
    mesh(group, new THREE.CylinderGeometry(0.025, 0.025, h, 8), steel, x, h / 2, z);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; mesh(group, new THREE.CylinderGeometry(0.018, 0.018, 0.8, 6), steel, x + Math.cos(a) * 0.25, 0.32, z + Math.sin(a) * 0.25, -a, 0.7); }
    const P = F.at(x, h + 0.08, z), T = F.at(tx, 0.6, tz), head = new THREE.Group(); head.position.copy(P); head.lookAt(T); group.add(head);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.12), steel));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.18), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 9.5, 4.5) })); glass.position.z = 0.065; head.add(glass);
    const s = new THREE.SpotLight(0xffc887, int, 22, 0.95, 0.85, 1.5); s.position.copy(P).addScaledVector(T.clone().sub(P).normalize(), 0.14); s.target.position.copy(T); rig.add(s, s.target);
    if (shadow) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02; s.shadow.radius = 4; }
    lamps.push(s);
  };
  lamp(4.0, -1.1, 0.7, 0.8, 52, 2.5, true); lamp(-3.6, 1.8, 0, 0.3, 42, 2.4, true); lamp(2.2, 5.4, 0.9, 1.4, 26, 2.2, false);
  // miękkie doświetlenie twarzy; przesuwane za kamerą w zbliżeniach
  const key = new THREE.PointLight(0xffd9b0, 0, 6, 2); rig.add(key);
  // model z rekwizytów; leżącą oponę kładzie się obrotem wokół x
  const put = (id, x, y, z, ry = 0, rx = 0) => { const o = R[id](); F.at(x, y, z, o.position); o.rotation.set(rx, F.yaw + ry, 0, 'YXZ'); props.add(o); return o; };
  const tyre = (x, y, z, flat = true) => put('opona', x, flat ? y - 0.015 : y, z, flat ? x + y * 7 : 1.45, flat ? Math.PI / 2 : -0.12);
  for (const [dz, c] of [[-0.3, '#d6a11f'], [0.35, '#8b8f94']]) { mesh(props, new THREE.CylinderGeometry(0.035, 0.11, 0.3, 14), std(c, { metalness: 0.7, roughness: 0.4 }), 0.55, 0.15, 1.34 + dz); mesh(props, new THREE.BoxGeometry(0.14, 0.04, 0.1), steel, 0.55, 0.31, 1.34 + dz); }
  tyre(1.55, 0.1, 2.15); tyre(1.55, 0.26, 2.15); tyre(-2.6, 0.1, -1.6); tyre(-2.6, 0.26, -1.6); tyre(-2.6, 0.42, -1.6); tyre(-2.45, 0.3, -1.05, false);
  put('skrzynka', 1.75, 0, 0.2, 0.4 - Math.PI / 2); put('oliwiarka', 1.5, 0.12, -0.12, 2.2);
  put('skrzynia', -3.5, 0, -0.1, 1.45); put('kufer', -3.0, 0, 2.7, 1.2); put('skrzynka', -3.0, 0.45, 2.7, 1.9); put('oliwiarka', -3.05, 0.57, 2.25, 0.4); put('wozek', -3.0, 0, 4.6, 2.3);
  const chrome = std('#aeb2b8', { metalness: 0.9, roughness: 0.3 });
  for (let i = 0; i < 6; i++) mesh(props, rbox(0.035, 0.015, 0.22 + i * 0.02, 0.006), chrome, 1.32 + i * 0.07, 0.012, 1.3, 0.3 + i * 0.1);
  for (let i = 0; i < 3; i++) mesh(props, rbox(0.17, 0.46, 0.34, 0.05), std(i ? '#3f5a32' : '#8f241a', { metalness: 0.3, roughness: 0.5 }), -2.3 - i * 0.22, 0.23, 0.6);
  // bus serwisowy
  const vm = std('#c9c4b6', { roughness: 0.4, metalness: 0.2 }), dk = std('#15181e', { roughness: 0.15, metalness: 0.5 }), og = std('#d94c14'), cx = -4.6, cz = 6.6, ry = 0.75, c = Math.cos(ry), n = Math.sin(ry), P = (lx, lz) => [cx + c * lx + n * lz, cz - n * lx + c * lz];
  const box = (w, h, d, r, m, lx, y, lz) => { const [x, z] = P(lx, lz); mesh(group, rbox(w, h, d, r), m, x, y, z, ry); };
  box(1.9, 1.75, 3.0, 0.22, vm, 0, 1.35, -0.55); box(1.86, 1.35, 1.35, 0.35, vm, 0, 1.15, 1.45); box(1.7, 0.55, 0.1, 0.04, dk, 0, 1.52, 2.1);
  for (const sx of [-0.93, 0.93]) { box(0.04, 0.5, 0.8, 0.02, dk, sx, 1.52, 1.45); box(0.04, 0.45, 0.7, 0.02, dk, sx, 1.65, -0.1); }
  box(1.93, 0.14, 3.02, 0.03, og, 0, 1.02, -0.55); box(1.6, 0.05, 2.4, 0.01, std('#33363c', { metalness: 0.8 }), 0, 2.3, -0.55);
  for (let i = 0; i < 3; i++) { const [x, z] = P(0, -1.4 + i * 0.7); mesh(group, new THREE.TorusGeometry(0.24, 0.1, 12, 28), black, x, 2.42, z, ry, Math.PI / 2); }
  for (const lz of [-1.35, 1.3]) for (const sx of [-0.88, 0.88]) { const [x, z] = P(sx, lz); mesh(group, new THREE.CylinderGeometry(0.34, 0.34, 0.24, 28), black, x, 0.34, z, ry, Math.PI / 2); }
  return { group, rig, props, lamps, key };
}
