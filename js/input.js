// Klawiatura, pad i dotyk -> { gas, brake, steer, hand }
import { clamp } from './noise.js';
import { ramp } from './auto/assist.js';

const K = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand' };
export class Input {
  constructor(act) {
    this.k = {}; this.st = 0; this.act = act; this.pb = {}; this.pad = false;
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const a = K[e.code]; if (a) { if (act('driving') || e.code.startsWith('Arrow') || e.code === 'Space') { if (act('driving')) e.preventDefault(); } this.k[a] = 1; return; }
      if (e.code === 'KeyE' || e.code === 'Enter') this.k.over = 1; if (e.repeat) return; const m = { KeyR: 'reset', KeyT: 'cockpit', KeyK: 'cam', KeyC: 'down', KeyV: 'up', KeyG: 'auto', KeyE: 'use', KeyH: 'hood', KeyP: 'pause', Escape: 'pause', KeyM: 'map', KeyF: 'fps', KeyN: 'mute', Backspace: 'restart' }[e.code]; if (m) { if (m === 'restart') e.preventDefault(); act(m); }
    });
    addEventListener('keyup', (e) => { const a = K[e.code]; if (a) this.k[a] = 0; if (e.code === 'KeyE' || e.code === 'Enter') this.k.over = 0; });
    addEventListener('blur', () => { this.k = {}; });
    for (const [id, a] of [['tl', 'left'], ['tr', 'right'], ['tg', 'gas'], ['tb', 'brake'], ['th', 'hand'], ['to', 'over']]) {
      const b = document.getElementById(id), set = (v) => (e) => { e.preventDefault(); this.k[a] = v; b.classList.toggle('on', !!v); if (v) try { b.setPointerCapture(e.pointerId); } catch {} };
      b.addEventListener('pointerdown', set(1)); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, set(0)); b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }
  // spacer po garażu: kierunek marszu z klawiatury albo gałki
  walk() { const k = this.k, p = this.gp, d = (v) => (Math.abs(v || 0) < 0.15 ? 0 : v); return [clamp((k.right || 0) - (k.left || 0) + d(p?.axes[0]), -1, 1), clamp((k.gas || 0) - (k.brake || 0) - d(p?.axes[1]), -1, 1), d(p?.axes[2]), d(p?.axes[3])]; }
  read(C, dt) {
    const k = this.k; let want = (k.right || 0) - (k.left || 0), gas = k.gas || 0, brake = k.brake || 0, hand = k.hand || 0, over = k.over || 0, ana = false;
    const p = this.gp; if (p) { const x = p.axes[0] || 0, dz = Math.abs(x) < 0.09 ? 0 : (x - Math.sign(x) * 0.09) / 0.91; if (dz) { want = Math.sign(dz) * Math.pow(Math.abs(dz), 1.35); ana = true; } gas = Math.max(gas, p.buttons[7]?.value || 0); brake = Math.max(brake, p.buttons[6]?.value || 0); hand = Math.max(hand, p.buttons[0]?.pressed ? 1 : 0); if (p.buttons[1]?.pressed) over = 1; }
    // klawisze narastają, żeby krótkie stuknięcie było korektą, a nie pełnym skrętem
    this.st = ana ? this.st + clamp(want - this.st, -14 * dt, 14 * dt) : ramp(this.st, want, dt, C.speed);
    return { gas, brake, steer: this.st, hand, over };
  }
  poll() {
    let g = null; try { g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected && p.mapping === 'standard'); } catch {} this.gp = g; if (!g) return;
    for (const [i, a] of [[9, 'pause'], [3, 'views'], [4, 'down'], [5, 'up'], [2, 'reset'], [8, 'restart']]) { const d = g.buttons[i]?.pressed; if (d && !this.pb[i]) this.act(a); this.pb[i] = d; }
    const d = g.buttons[0]?.pressed; if (d && !this.pb.a) this.act('ok'); this.pb.a = d;
  }
}
