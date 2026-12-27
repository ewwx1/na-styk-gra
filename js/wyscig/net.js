// Gra przez sieć. Każdy rozsyła cały swój stan, a odbiorca bierze najnowszy, więc zgubiona wiadomość niczego nie psuje.
// Trzy drogi: pokój strony Claude, bezpośrednie połączenie przeglądarek (kod przez komunikator) i dwie karty jednego komputera.
import { MAX } from './rivals.js';
import { teamCode } from './ekipa.js';

const now = () => performance.now(), rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => (v % 36).toString(36)).join('');
export { teamCode as newCode };
export const cleanCode = (s) => String(s).replace(/\D/g, '').slice(0, 4);
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms, null))]);

// ---------- drogi ----------
class RoomLink {
  constructor(room, net) { this.room = room; this.net = net; }
  static async open(net, code) {
    const lobby = await wait(window.claude?.use ? window.claude.use('room').catch(() => null) : Promise.resolve(null), 9000); if (!lobby) throw new Error('noroom');
    let room; try { room = await lobby.join('gra-' + code.toLowerCase()); } catch (e) { throw new Error(e?.code === 'not_permitted' || e?.code === 'not_granted' ? 'noroom' : 'busy'); }
    const L = new RoomLink(room, net); net.me = null;
    // etykieta tej karty przychodzi z pierwszą listą obecnych
    await wait(new Promise((ok) => { L.off = room.onPeers((c) => { const me = c.peers.find((p) => p.sameTab); if (me && !net.me) { net.me = me.peer; ok(1); } for (const p of c.left) net.gone(p.peer); for (const p of [...c.joined, ...c.updated]) if (!p.sameTab && p.kind === 'viewer') net.hear(p.peer, p.presence); }, () => net.lost()); }), 6000);
    if (!net.me) { await L.close(); throw new Error('busy'); } return L;
  }
  send(patch) { this.room.presence(patch).catch(() => {}); }
  close() { this.off?.(); return this.room.leave().catch(() => {}); }
}
class TabLink {
  constructor(net, code) { this.c = new BroadcastChannel('nastyk-' + code); this.net = net; net.me = rid(); this.c.onmessage = ({ data: { id, d, bye } }) => { if (bye) net.gone(id); else { const fresh = !net.peers.has(id); net.hear(id, d); if (fresh) this.c.postMessage({ id: net.me, d: net.mine }); } }; }
  send(patch) { this.c.postMessage({ id: this.net.me, d: patch }); }
  close() { this.c.postMessage({ id: this.net.me, bye: 1 }); this.c.close(); }
}
const zip = async (o) => { const s = new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw')); const b = new Uint8Array(await new Response(s).arrayBuffer()); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unzip = async (t) => { const b = Uint8Array.from(atob(t.trim().replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); if (b.length > 8000) throw new Error('code'); return JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()); };
// gospodarz łączy się z każdym osobno i przekazuje dalej stan pozostałych
class WireLink {
  constructor(net) { this.net = net; net.me = rid(); this.ch = new Map(); this.pc = new Set(); this.wait = null; }
  peer() { const c = new RTCPeerConnection({ iceServers: ICE }); this.pc.add(c); return c; }
  async ready(c) { if (c.iceGatheringState !== 'complete') await wait(new Promise((r) => c.addEventListener('icegatheringstatechange', () => c.iceGatheringState === 'complete' && r(1))), 3000); return zip({ t: c.localDescription.type, s: c.localDescription.sdp }); }
  wire(ch, c) {
    let id = null; ch.onopen = () => ch.send(JSON.stringify({ id: this.net.me, d: this.net.mine }));
    ch.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (typeof m.id !== 'string' || m.id.length > 12 || m.id === this.net.me) return; if (!id) { id = m.id; this.ch.set(id, ch); for (const [k, p] of this.net.peers) if (k !== id) ch.send(JSON.stringify({ id: k, d: p.d })); this.net.onJoin?.(); } if (m.bye) this.net.gone(m.id); else if (m.d && typeof m.d === 'object') this.net.hear(m.id, m.d); this.relay(id, e.data); if (m.bye && !this.host && m.id === id) end(); };   // pożegnanie prowadzącego: nie czekamy, aż kanał sam padnie
    const end = () => { if (id && this.ch.get(id) === ch) { this.ch.delete(id); this.net.gone(id); this.relay(id, JSON.stringify({ id, bye: 1 })); if (!this.host) this.net.lost(); } }; ch.onclose = end; c.onconnectionstatechange = () => { if (c.connectionState === 'failed') { if (!id) this.net.onFail?.(); end(); } };
  }
  relay(from, raw) { if (this.host) for (const [k, ch] of this.ch) if (k !== from && ch.readyState === 'open' && ch.bufferedAmount < 60000) ch.send(raw); }
  async invite() { this.lead(); if (this.wait?.signalingState === 'have-local-offer' && this.offer) return this.offer; this.wait?.close(); this.offer = ''; const c = this.wait = this.peer(); this.wire(c.createDataChannel('gra'), c); await c.setLocalDescription(await c.createOffer()); return (this.offer = await this.ready(c)); }
  lead() { this.host = true; this.net.set({ j: 1 }); }
  // osobne zaproszenie dla każdego z ekipy, kilku może wchodzić naraz
  async offer() { this.lead(); const c = this.peer(); this.wire(c.createDataChannel('gra'), c); await c.setLocalDescription(await c.createOffer()); return { sdp: await this.ready(c), accept: async (code) => { const o = await unzip(code); if (o.t !== 'answer') throw new Error('code'); await c.setRemoteDescription({ type: 'answer', sdp: String(o.s) }); } }; }
  async accept(code) { const o = await unzip(code); if (o.t !== 'answer' || !this.wait) throw new Error('code'); await this.wait.setRemoteDescription({ type: 'answer', sdp: String(o.s) }); this.wait = null; }
  async answer(code) { const o = await unzip(code); if (o.t !== 'offer') throw new Error('code'); const c = this.peer(); c.ondatachannel = (e) => this.wire(e.channel, c); await c.setRemoteDescription({ type: 'offer', sdp: String(o.s) }); await c.setLocalDescription(await c.createAnswer()); return this.ready(c); }
  send(patch) { const s = JSON.stringify({ id: this.net.me, d: patch }); for (const ch of this.ch.values()) if (ch.readyState === 'open' && ch.bufferedAmount < 60000) ch.send(s); }
  close() { this.team?.close(); this.send({}); for (const ch of this.ch.values()) try { ch.send(JSON.stringify({ id: this.net.me, bye: 1 })); } catch {} setTimeout(() => { for (const c of this.pc) c.close(); }, 200); }
}

// ---------- wspólny stan ----------
export class Net {
  constructor(on) { this.on = on; this.reset(); }
  reset() { this.peers = new Map(); this.mine = {}; this.me = null; this.link = null; this.code = ''; this.kind = ''; }
  get live() { return !!this.link; }
  async open(kind, code, hello) {
    await this.leave(); this.kind = kind; this.code = code; const join = { ...hello, j: Date.now() }; this.mine = join;
    try { this.link = kind === 'room' ? await RoomLink.open(this, code) : kind === 'tab' ? new TabLink(this, code) : new WireLink(this); } catch (e) { this.reset(); throw e; } this.link.send(this.mine); return this.link;
  }
  set(patch) { if (!this.link) return; Object.assign(this.mine, patch); this.link.send(patch); }
  // stan aut leci często, więc nie wchodzi do powitania dla spóźnionych inaczej niż jako ostatnia pozycja
  cars(c, hits) { this.set({ c, x: hits.filter((h) => now() - h.t < 450).slice(-8), t: Math.round(now()) }); }
  hear(id, d) { if (!d || typeof d !== 'object' || (!this.peers.has(id) && this.peers.size > 12)) return; const p = this.peers.get(id) || { d: {} }, fresh = !this.peers.has(id), slow = Object.keys(d).some((k) => k !== 'c' && k !== 'x' && k !== 't'); Object.assign(p.d, d); p.at = now(); this.peers.set(id, p); this.on.state?.(id, p.d); if (fresh || slow) this.on.lobby?.(); }
  gone(id) { if (this.peers.delete(id)) { this.on.left?.(id); this.on.lobby?.(); } }
  lost() { if (!this.link) return; this.on.lost?.(); }
  async leave() { const l = this.link; this.link = null; let end; try { end = l?.close(); } catch {} this.reset(); await end; }
  // gospodarzem jest ten, kto wszedł pierwszy; gdy wyjdzie, prowadzi następny
  players() { const J = (v) => (Number.isFinite(v) ? v : 9e15); return [[this.me, this.mine], ...[...this.peers].map(([k, p]) => [k, p.d])].filter(([, d]) => d.j).sort((a, b) => J(a[1].j) - J(b[1].j) || (a[0] < b[0] ? -1 : 1)).slice(0, MAX).map(([id, d]) => ({ id, d, me: id === this.me })); }
  get host() { return this.players()[0]?.id === this.me; }
  get boss() { return this.players()[0]; }
}
