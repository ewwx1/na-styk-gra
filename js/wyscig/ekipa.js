// Ekipa na kod z 4 cyfr albo na link. Przeglądarki poznają się przez publiczne serwery MQTT, a potem łączą się bezpośrednio:
// przez pośrednika idzie tylko imię i zaszyfrowany opis połączenia, sama jazda go omija.
// Sam kod da się zgadnąć, więc kto go wpisuje, czeka na zgodę prowadzącego. Link ma długi sekret i wpuszcza od razu.
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
export const TEAM = '#ekipa=';
const BASE = 'nastyk/e1/', enc = new TextEncoder(), dec = new TextDecoder();
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => (v % 36).toString(36)).join('');
export const teamCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
export const teamLink = (page, code, secret) => `${page.split('#')[0]}${TEAM}${code}.${secret}`;
export const readLink = (hash) => { const m = /^#ekipa=(\d{4})\.([a-z0-9]{16,40})$/.exec(hash); return m ? { code: m[1], secret: m[2] } : null; };
const b64 = (a) => btoa(String.fromCharCode(...new Uint8Array(a))), un = (t) => Uint8Array.from(atob(String(t)), (c) => c.charCodeAt(0));
const later = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- tyle MQTT 3.1.1, ile potrzeba: połączenie, jeden temat, wiadomości bez potwierdzeń ----------
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const packet = (type, body) => { const head = [type]; let n = body.length; do { head.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return new Uint8Array([...head, ...body]); };
class Broker {
  constructor(url, topic, onText) { Object.assign(this, { url, topic, onText, up: false, shut: false, tries: 0 }); this.ready = new Promise((r) => { this.done = r; }); this.open(); }
  open() {
    let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return this.done(false); }
    ws.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('nastyk-' + rand(12))]));
    ws.onmessage = (e) => {
      const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length); all.set(buf); all.set(add, buf.length); buf = all;
      for (;;) {
        let len = 0, mul = 1, i = 1; for (; ; i++, mul *= 128) { if (i >= buf.length || i > 4) { if (i > 4) ws.close(); return; } len += (buf[i] & 127) * mul; if (!(buf[i] & 128)) break; }
        const end = i + 1 + len; if (len > 20000) return ws.close(); if (buf.length < end) return; const type = buf[0] >> 4, body = buf.slice(i + 1, end); buf = buf.slice(end);
        if (type === 2) { if (body[1]) return ws.close(); ws.send(packet(0x82, [0, 1, ...str(this.topic), 0])); }
        else if (type === 9) { this.up = true; this.tries = 0; clearInterval(this.ping); this.ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 30000); this.done(true); }
        else if (type === 3) { const n = (body[0] << 8) | body[1]; this.onText(dec.decode(body.slice(2 + n))); }
      }
    };
    ws.onclose = () => { this.up = false; clearInterval(this.ping); if (!this.shut && this.tries++ < 30) setTimeout(() => !this.shut && this.open(), Math.min(15000, 800 * this.tries)); else this.done(false); };
  }
  publish(topic, text) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, [...str(topic), ...enc.encode(text)])); }
  close() { this.shut = true; clearInterval(this.ping); try { this.ws?.close(); } catch {} this.done(false); }
}
// kilku pośredników naraz: wystarczy, że działa jeden, a powtórki odpadają po numerze wiadomości
class Post {
  constructor(topic, on) {
    this.seen = new Set(); this.B = BROKERS.map((url) => new Broker(url, topic, (text) => { if (text.length > 8000) return; let m; try { m = JSON.parse(text); } catch { return; } if (!m || typeof m.m !== 'string' || this.seen.has(m.m)) return; if (this.seen.size > 500) this.seen.clear(); this.seen.add(m.m); on(m); }));
  }
  async ready() { const ok = await Promise.race([Promise.any(this.B.map((b) => b.ready.then((v) => v || Promise.reject()))).then(() => true, () => false), later(8000).then(() => false)]); if (!ok) { this.close(); throw new Error('broker'); } return this; }
  send(topic, o) { const text = JSON.stringify({ ...o, m: rand(10) }); for (const b of this.B) b.publish(topic, text); }
  close() { for (const b of this.B) b.close(); }
}

// ---------- klucze ----------
const pair = () => crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
const pub = async (k) => b64(await crypto.subtle.exportKey('raw', k.publicKey));
const shared = async (mine, theirs) => crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', un(theirs), { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, mine.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const seal = async (key, text) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), d: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text))) }; };
const unseal = async (key, m) => dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(m.iv) }, key, un(m.d)));
const prove = async (secret, text) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
const clean = (n) => String(n || 'Gracz').slice(0, 14);

// Prowadzący. link: połączenie bezpośrednie z net.js; room(): czy jest wolne miejsce; ask(imię): zgoda na wejście po samym kodzie
export class TeamHost {
  static async open({ link, name, room, ask }) {
    for (let tries = 0; tries < 6; tries++) {
      const H = new TeamHost(); Object.assign(H, { link, name, room, ask, code: teamCode(), secret: rand(24), guests: new Map(), asked: 0, me: rand(10), taken: false, live: false });
      H.base = BASE + H.code; H.post = new Post(H.base + '/h', (m) => H.hear(m).catch(() => {})); await H.post.ready();
      H.post.send(H.base + '/h', { t: 'who', x: H.me }); await later(1200); if (!H.taken) { H.live = true; return H; } H.close();
    }
    throw new Error('busy');
  }
  async hear(m) {
    if (m.t === 'who') { if (this.live && m.x !== this.me) this.post.send(this.base + '/h', { t: 'taken', x: m.x }); return; }
    if (m.t === 'taken') { if (m.x === this.me && !this.live) this.taken = true; return; }
    if (!this.live || typeof m.g !== 'string' || !/^[a-z0-9]{12}$/.test(m.g)) return;
    const to = this.base + '/g/' + m.g; let G = this.guests.get(m.g);
    if (m.t === 'join') {
      if (G) { if (G.reply) this.post.send(to, G.reply); else if (G.waiting) this.post.send(to, { t: 'wait' }); return; }
      if (this.guests.size >= 40) return;
      this.guests.set(m.g, (G = { waiting: true })); const invited = typeof m.p === 'string' && m.p === await prove(this.secret, m.g + m.k);
      if (!invited) { this.post.send(to, { t: 'wait' }); if (this.asked >= 8 || !await this.ask(clean(m.n))) { this.asked++; G.reply = { t: 'no', why: 'refused' }; this.post.send(to, G.reply); return; } }
      if (!this.live) return; const coming = [...this.guests.values()].filter((g) => g.offer && !g.answered && performance.now() - g.at < 20000).length; if (!this.room(coming)) { this.guests.delete(m.g); this.post.send(to, { t: 'no', why: 'full' }); return; }
      const keys = await pair(); G.key = await shared(keys, m.k); G.at = performance.now(); G.offer = await this.link.offer(); G.reply = { t: 'offer', k: await pub(keys), n: clean(this.name()), ...await seal(G.key, G.offer.sdp) }; G.waiting = false; this.post.send(to, G.reply);
    } else if (m.t === 'answer' && G?.offer && !G.answered) { const sdp = await unseal(G.key, m); if (G.answered) return; G.answered = true; await G.offer.accept(sdp); }
  }
  close() { this.live = false; this.post?.close(); }
}

// Gość: pyta o ekipę, dostaje ofertę, odsyła odpowiedź. status(tekst) mówi, na co czekamy; connected() czy kanał już stoi
export async function joinTeam({ link, code, secret, name, status, connected, alive }) {
  const me = rand(12), base = BASE + code, keys = await pair(), k = await pub(keys); let got = null, waiting = false, no = '';
  const post = new Post(`${base}/g/${me}`, (m) => { if (m.t === 'offer') got ||= m; else if (m.t === 'wait') waiting = true; else if (m.t === 'no') no = m.why === 'full' ? 'full' : 'refused'; });
  try {
    await post.ready(); const hello = { t: 'join', g: me, n: clean(name), k, ...(secret ? { p: await prove(secret, me + k) } : {}) };
    for (let t = 0; !got; t++) {
      if (no) throw new Error(no); if (!alive()) throw new Error('left'); if (!waiting && t >= 24) throw new Error('nobody'); if (t >= 180) throw new Error('silent');
      if (t % 4 === 0) post.send(base + '/h', hello); if (waiting && !secret) status('Czekasz, aż prowadzący Cię wpuści'); await later(500);
    }
    status('Łączę z ekipą'); const key = await shared(keys, got.k), reply = { t: 'answer', g: me, ...await seal(key, await link.answer(await unseal(key, got))) };
    for (let t = 0; !connected(); t++) { if (!alive()) throw new Error('left'); if (t >= 50) throw new Error('route'); if (t % 6 === 0) post.send(base + '/h', reply); await later(500); }
  } finally { post.close(); }
}
