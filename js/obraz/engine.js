// Silnik: świat, pętla o stałym kroku, kamera, efekty. Interfejs i dźwięk podpinają się przez zdarzenia.
import * as THREE from '../../vendor/three.module.js';
import { MAPS } from '../trasa/maps.js';
import { CARS } from '../auto/cars.js';
import { buildSpec, livery, newProject, normalize } from '../auto/parts.js';
import { buildTrack } from '../trasa/track.js';
import { scatter, buildWorld } from '../trasa/scatter.js';
import { makeCar, placeCar, stepCar, STEP } from '../auto/physics.js';
import { makeRace, stepRace, resetCar, total, overboost, thrill, ADR } from '../wyscig/race.js';
import { Show } from '../trasa/show.js';
import { makeBot } from '../wyscig/bot.js';
import { Mirror } from './odbicie.js';
import { packNormals } from './pakuj.js';
import { Occlusion } from './zaslony.js';
import { DAY, LAMP, lookOf, makeSky, makeEnvScene, installFog, loadTextures } from '../trasa/look.js';
import { Doba, now as hour } from '../miasto/doba.js';
import { Shade } from '../miasto/cien.js';
import { roadField, buildTerrain, horizon } from '../trasa/terrain.js';
import { Forest, Grass, Stones } from '../trasa/forest.js';
import { buildProps } from '../trasa/props.js';
import { buildCar, flushCars } from '../auto/carmesh.js';
import { Rivals, pose, dents, scars, slot } from '../wyscig/rivals.js';
import { buildCockpit, EYE } from '../auto/cockpit.js';
import { Dust, Tracks, makeAir, makeRain } from './fx.js';
import { Post } from './post.js';
import { Garage } from '../garaz/garage.js';
import { buildCity } from '../miasto/siec.js';
import { layout } from '../miasto/zabudowa.js';
import { cityField, groundMaterial, buildGround, river } from '../miasto/grunt.js';
import { buildHouses, bakeCity } from '../miasto/domy.js';
import { buildFacades } from '../miasto/fasady.js';
import { buildFurniture } from '../miasto/rekwizyty.js';
import { Roam } from '../miasto/jazda.js';
import { dropLight, loadLight } from '../miasto/swiatlo.js';
import { clamp, lerp, smooth } from '../noise.js';

// skala, próbki MSAA, mapa cieni, promień pełnych drzew, gęstość trawy, SSAO, poświata, maks. gęstość pikseli
// [skala, MSAA, cień, pełne drzewa do m, trawa, okluzja, poświata, największe DPR]
// Najpierw odpadają trawa, cienie i pełne drzewa, a rozdzielczość dopiero na końcu: krawędzie kabiny są tuż przed oczami i widać na nich każdy piksel.
export const STEPS = [[1, 4, 2048, 62, 1, 1, 1, 2], [1, 4, 2048, 50, 0.75, 1, 1, 1.5], [1, 4, 2048, 40, 0.5, 1, 1, 1.25], [1, 4, 1024, 32, 0.35, 0, 1, 1], [0.82, 4, 1024, 26, 0.22, 0, 1, 1], [0.67, 4, 1024, 22, 0.15, 0, 0, 1], [0.58, 0, 1024, 22, 0.12, 0, 0, 1]];
const NOIN = { gas: 0, brake: 0, steer: 0, hand: 1 };

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.autoClear = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.15, 3600);
    this.uniforms = { uT: { value: 0 }, uH: { value: 800 }, uShN: { value: 62 }, uCut: { value: 0.05 }, uCarP: { value: new THREE.Vector3() }, uCarD: { value: new THREE.Vector2(0, 1) } };
    this.mode = 'menu'; this.view = 0; this.stick = false; this.gx = this.gz = this.look = 0; this.time = 0; this.acc = 0; this.shake = 0; this.q = { scale: 1, shadow: 2048, samples: 4, blur: 1, auto: true };
    this.input = () => NOIN; this.on = () => {}; this.ghost = null; this.rec = []; this.slow = this.good = this.top = 0; this.frames = { n: 0, t: 0, ms: 16 };
    this.cp = new THREE.Vector3(); this.ct = new THREE.Vector3(); this.cy = 0; this.lift = 0; this.fov = 62; this.orbit = 0.8;
    this.rivals = new Rivals(this); this.frail = 1; this.duel = false; this.slot = 0; this.pp = [0, 0, 0]; this.pq = [0, 0, 0, 1]; this.garage = new Garage(this);
  }

  async load(mapId, progress = () => {}) {
    const map = MAPS[mapId], tick = () => new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); });
    this.loading = true; this.unload(); progress(0.02); await tick();
    const L = this.L = lookOf(map); this.doba = L.live ? new Doba(L) : null; installFog(L);
    const tex = this.tex = await loadTextures(L, map.season, (p) => progress(0.02 + p * 0.3)); if (map.city) await loadLight(); await tick();
    const run = async (it, a, b) => { let q, t0 = performance.now(); while (!(q = it.next()).done) if (performance.now() - t0 > 24) { progress(a + q.value * b); await tick(); t0 = performance.now(); } return q.value; };
    const T = this.T = map.city ? await run(buildCity(), 0.32, 0.06) : buildTrack(map); progress(map.city ? 0.38 : 0.36); await tick();
    const plan = map.city ? layout(T) : null, lists = this.lists = plan ? plan.lists : scatter(T); this.world = plan ? plan.world : buildWorld(T, lists); this.roam = plan ? new Roam(T, plan.marks) : null; progress(0.42); await tick();
    const S = this.scene = new THREE.Scene(); S.fog = new THREE.Fog(0xffffff, 1, 2);
    this.sky = makeSky(L, tex); this.back = new THREE.Group(); this.back.add(this.sky); S.add(this.back);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1); sun.color.setRGB(...L.sunRGB); sun.castShadow = true; sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); const c = sun.shadow.camera, E = this.box = 52; c.left = -E; c.right = E; c.top = E; c.bottom = -E; this.sunAt = plan ? 330 : 150; c.near = 1; c.far = plan ? 640 : 300; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2; S.add(sun, sun.target);
    const pm = new THREE.PMREMGenerator(this.r), es = makeEnvScene(L, tex, map.season); this.env = pm.fromScene(es, 0.0, 0.1, 10); S.environment = this.env.texture; S.environmentIntensity = 1.15; pm.dispose(); es.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    const field = this.field = plan ? cityField(T) : roadField(T); this.uniforms.uMin = { value: field.userData.min }; this.uniforms.uSize = { value: field.userData.size }; this.uniforms.uWake = { value: 0 }; this.mirror?.dispose(); this.mirror = plan ? null : new Mirror(this.uniforms); if (plan) delete this.uniforms.uRefl; progress(0.5); await tick();
    this.forest = new Forest(this.r, T, L, lists, tex, this.uniforms); this.uniforms.uFarSh = { value: this.forest.bakeShadow(this.r, field, Math.min(4096, this.r.capabilities.maxTextureSize), !!plan) }; if (plan) this.shade = new Shade(this.r, this.forest, bakeCity(this.r, this.forest.rtS, T, plan.shapes, field, L, true), this.uniforms, L); S.add(this.forest.group); progress(0.6); await tick();
    const soil = plan && groundMaterial(L, field, this.uniforms, tex); S.add(this.terrain = await run(plan ? buildGround(T, soil, lists) : buildTerrain(T, L, lists, field, this.uniforms, tex), 0.6, 0.28)); if (T.desert) this.terrain.add(horizon(T, this.terrain.userData.mat));
    this.grass = new Grass(T, L, tex, this.uniforms, field); S.add(this.grass.mesh); this.stones = new Stones(T, L, tex, this.uniforms, field); this.stones.mesh.visible = !T.asphalt; S.add(this.stones.mesh); progress(0.92); await tick();
    this.houses = this.fronts = null; if (plan) { S.add(this.houses = buildHouses(T, plan.shapes, L, tex), river(L, this.uniforms, tex)); await tick(); S.add(this.fronts = buildFacades(T, plan, this.houses.userData.mat)); await tick(); } this.props = plan ? buildFurniture(T, L, plan, soil, this.uniforms, tex) : buildProps(T, L, this.world, this.uniforms, tex); S.add(this.props.group); progress(0.95); await tick();
    this.dust = new Dust(L); this.tracks = new Tracks(T, L); this.air = L.rain ? makeRain(this.uniforms) : makeAir(T.winter && !L.rain, this.uniforms); if (L.night) this.headlights(); S.add(this.dust.mesh, this.tracks.m, this.air);
    this.show = new Show(T, L, this.props.people, this.dust, this.uniforms); S.add(this.show.birds);
    this.dcol = { dust: this.lin(L.dust), spray: this.lin('#9aa4a8'), smoke: this.lin('#cfd2d4'), dirt: this.lin(T.winter ? '#cfd8e8' : T.desert ? '#c79a66' : '#8f7a5a'), clod: this.lin(T.winter ? '#f4f7fd' : T.desert ? '#9a6f45' : '#5a4a34'), water: this.lin('#c8d2d2') };
    if (this.doba) S.traverse((o) => { const u = o.material?.isShaderMaterial && o.material.uniforms; if (u) { u.uDay ||= { value: DAY }; u.uLamp ||= { value: LAMP }; } });
    if (!this.post) this.post = new Post(this.r, L); this.post.look(L); this.post.setMist(T, L); this.post.after = null;
    this.mapId = mapId; this.setCar(this.build || 'w201'); this.quality(this.step0, this.dyn);
    progress(0.98); await tick(); this.occ?.dispose(); this.occ = plan ? new Occlusion(this.r, [...this.houses.children, ...this.fronts.children]) : null; this.packed = packNormals([this.terrain, this.forest.group, this.props.group, this.houses, this.fronts, this.grass.mesh, this.stones.mesh]); this.r.compile(S, this.cam); if (this.occ) this.post.after = (cam, jump, taa) => (jump || !taa ? this.occ.reset() : this.occ.test(cam)); this.loading = false; progress(1);
  }
  // światła auta: jeden reflektor bez cieni, więc kosztuje mało
  headlights() { const l = this.beam = new THREE.SpotLight(0xffe9c8, this.T.winter ? 2600 : 5200, 130, 0.60, 0.8, 1.75), f = this.fill = new THREE.PointLight(0xffe2b8, 9, 14, 2); this.scene.add(l, l.target, f); }
  lin(h) { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }
  unload() {
    if (!this.scene) return; this.occ?.dispose(); this.occ = null; if (this.post) this.post.after = null; dropLight(); this.shade?.dispose(); this.shade = this.doba = null; const seen = new Set(); this.rivals.clear(); this.dropCar(); this.ghostMesh?.dispose(); this.ghostMat?.dispose();
    this.scene.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } if (o.isInstancedMesh) o.dispose(); const m = o.material; if (m && !seen.has(m)) { seen.add(m); for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) m[k]?.dispose(); m.dispose(); } });
    this.field.dispose(); this.env.dispose(); this.sun.dispose(); this.forest.dispose(); { const t = this.tex; for (const k of [t.albedo, t.normal, t.sky, t.leaf, ...Object.values(t.bark).flatMap((b) => [b.c, b.n])]) k.dispose(); } this.beam?.dispose(); this.fill?.dispose(); this.beam = this.fill = null; flushCars(); this.scene = null; this.car = null; this.ghostMesh = null; this.mesh = null;
  }
  // auto to projekt z garażu; sam identyfikator oznacza wersję seryjną
  setCar(p, liv) {
    p = normalize(typeof p === 'string' ? newProject(p) : p); if (liv !== undefined) p.liv = liv; this.build = p; if (!this.scene) return; const spec = buildSpec(p);
    if (this.mesh) { this.mesh.root.removeFromParent(); this.dropCar(); }
    this.paint = livery(p); this.mesh = buildCar(spec, this.paint, this.T.winter, p); this.scene.add(this.mesh.root);
    this.car = makeCar(spec, this.T); this.mesh.lights(this.L.night ? 1 : 0); this.lamps = 0; this.toStart();
  }
  dropCar() { this.pit?.show(false); this.pit?.dispose(); this.pit = null; this.mesh?.dispose(); }
  setGhost(g) {
    if (this.ghostMesh) { this.scene.remove(this.ghostMesh.root); this.ghostMesh.dispose(); this.ghostMesh = null; }
    this.ghost = g; if (!g) return; const gp = normalize(g.car), m = this.ghostMesh = buildCar(buildSpec(gp), livery(gp), this.T.winter, gp);
    const mat = new THREE.MeshBasicMaterial({ color: '#dff4ff', transparent: true, opacity: 0.2, depthWrite: false }); this.ghostMat = mat; m.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.visible = o.material !== m.mats.glow && o.material !== m.mats.glass && o.material !== m.mats.inner && o.material !== m.mats.seats && o.material !== m.mats.suit; o.material = mat; } }); m.root.visible = false; this.scene.add(m.root);
  }
  toStart() {
    { const [s, d] = this.duel ? slot(this.T, this.slot) : [this.T.startS, 0], C = this.car; C.frail = 0; C.dents = []; placeCar(C, s + (this.roam ? (this.berth || 0) * 7 : 0), d); for (let i = 0; i < 90; i++) stepCar(C, NOIN, STEP, null); C.hitNew = 0; C.hit = 0; C.frail = this.frail; }
    this.race = makeRace(this.T); this.race.duel = this.duel; this.rec = []; this.acc = 0; this.save(); this.fly = null; this.leap = 0; this.rank = 0; this.show?.reset(); if (this.props) this.props.reset(); if (this.dust) { this.dust.clear(); this.tracks.clear(); }
    if (this.ghostMesh) this.ghostMesh.root.visible = false; this.camReset = true;
  }
  // stan auta z zapisu; bez niego auto jest sprawne. Nowa siatka tylko wtedy, gdy poprzednia ma wgniecenia
  wear(d) { if (this.mesh.bent || this.car.dents?.length) this.setCar(this.build); scars(this.car, d); this.mesh.bent = this.car.dents.length > 0; }
  // Wszystko, co może pojawić się w kadrze, trafia na kartę przed odliczaniem: shadery, siatki, tekstury i kabina.
  // Bez tego karta przygotowuje je w chwili pierwszego użycia i pojedyncza klatka trwa kilka razy dłużej.
  warm() {
    if (!this.pit) { this.pit = buildCockpit(this.mesh, this.L.ambTop, MAPS[this.mapId].season, this.L.exposure); this.pit.group.visible = false; }
    const S = this.scene, was = []; if (this.hot === this.mesh && this.hotGhost === this.ghostMesh && !this.duel) return; this.hot = this.mesh; this.hotGhost = this.ghostMesh;
    this.r.compile(S, this.cam); S.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    const b = this.post.bloom; this.post.bloom = true; this.post.render(S, this.cam, 0); this.post.warm(); this.post.bloom = b; for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; } this.camReset = true;
  }
  start() { this.toStart(); this.stuck = false; if (!this.manual) this.warm(); if (this.roam) { this.roam.reset(); this.mode = 'race'; this.race.started = true; return; } this.countdown(); }
  countdown() { this.mode = 'count'; this.count = 3.6; this.lastCount = 4; }
  reset() { if (this.mode !== 'race') return; if (this.roam) this.roam.home(this.car); else resetCar(this.race, this.car); this.camReset = true; this.save(); this.on('reset', {}); }
  save() { this.pp = [...this.car.p]; this.pq = [...this.car.q]; }

  // poziom jakości: 0 = wszystko, kolejne wyłączają to, co kosztuje najwięcej w stosunku do efektu
  quality(i = this.step0 || 0, dyn = 1) {
    this.dyn = dyn; this.bad = this.probe = null; this.stuck = false; this.step0 = i = Math.max(0, Math.min(STEPS.length - 1, i)); this.settle = 1; const [scale, samples, shadow, near, grass, ao, bloom, dpr] = STEPS[i], q = this.q; Object.assign(q, { scale, samples, dpr, taa: samples > 0 && !this.noTaa });
    if (this.sun && q.shadow !== shadow) { this.sun.shadow.mapSize.set(shadow, shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } q.shadow = shadow; if (this.post) { this.post.ao = !!ao; this.post.bloom = !!bloom; this.post.blur = q.blur; }
    if (this.tex) for (const t of [this.tex.albedo, this.tex.normal]) this.sharp(t, i ? 4 : 8);
    if (this.forest) { this.forest.near = near; this.uniforms.uShN.value = near; this.forest.last = null; this.uniforms.uCut.value = samples && !q.taa ? 0.05 : 0.5; this.props.far = near; this.grass.density(grass); this.stones.density(grass >= 0.5 ? 1 : 0); } this.resize();
  }
  // Filtr ukośny podłoża. Ustawiany wprost, bo zmiana przez three.js wysyłałaby całą teksturę od nowa.
  sharp(t, n) { if (t.anisotropy === n) return; t.anisotropy = n; const gl = this.r.getContext(), x = gl.getExtension('EXT_texture_filter_anisotropic'), id = this.r.properties.get(t).__webglTexture; if (!x || !id) return; this.r.state.bindTexture(gl.TEXTURE_2D_ARRAY, id); gl.texParameterf(gl.TEXTURE_2D_ARRAY, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n, this.r.capabilities.getMaxAnisotropy())); }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, d0 = Math.min(devicePixelRatio || 1, this.q.dpr || 1.75), k = !this.q.taa || this.dyn >= 0.72 ? 1 : this.dyn >= 0.56 ? 0.8 : 0.7, d = d0 * k; this.W = w; this.H = h; this.later = false; // przy małej gęstości także ekran końcowy ma 80%, a przy najmniejszej 70% rozmiaru: obróbka kosztuje tyle, ile ma pikseli, a złożone klatki i tak mają więcej szczegółów niż jedna
    this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const s0 = Math.max(d0 * this.q.scale, this.step0 || this.q.taa ? 0 : 1.3), s = s0 * (this.dyn || 1); this.full = s0; this.dens = s; // najwyższy poziom na zwykłym ekranie liczy obraz z zapasem 30% w każdą stronę
    this.uniforms.uH.value = h * s; if (this.post) { this.post.size(w * s, h * s, this.q.taa ? 0 : this.q.samples, this.q.taa ? [w * d, h * d] : null); this.post.mat.uniforms.uUp.value = s < d && !this.q.taa ? 1 : 0; }
  }

  frame(dt, now) {
    if (this.loading || !this.scene) return; if (this.later) this.resize(); dt = Math.min(dt, 0.1); this.time += dt; this.uniforms.uT.value = this.time % 3600;
    if (this.mode === 'garage') { this.garage.frame(dt); this.post.blur = 0; this.post.mat.uniforms.uHit.value = 0; this.post.mat.uniforms.uMn.value = 0; this.r.info.reset(); this.shoot(this.garage.scene, this.garage.cam, dt, null); this.pace(dt); return; }
    if (this.mode === 'fabula') { this.story.frame(dt); this.visual(dt); this.draw(dt); return; }
    if (this.mode !== 'pause') this.sim(dt);
    // w pauzie obraz stoi, więc wystarcza kilka klatek na sekundę
    if (this.mode === 'pause') { if ((this.idle = (this.idle || 0) + dt) < 0.2) return; this.idle = 0; }
    this.visual(this.mode === 'pause' ? 0 : dt); this.draw(dt);
  }
  sim(dt) {
    const C = this.car; if (!C) return;
    if (this.mode === 'count') { const a = Math.ceil(this.count - 0.6); this.count -= dt; const b = Math.ceil(this.count - 0.6); if (b !== a && b >= 0) { this.on('count', { n: b }); if (b === 0) { this.mode = 'race'; this.race.started = true; } } }
    this.acc += dt; let k = 0;
    while (this.acc >= STEP && k++ < 14) {
      this.acc -= STEP; this.save(); C.manual = this.stick && this.mode === 'race' && !this.demo;
      let inp = NOIN; if (this.mode === 'race') { inp = this.input(C, STEP); const was = this.race.over; inp.over = overboost(this.race, C, inp.over && inp.gas > 0.1, STEP) ? 1 : 0; if (inp.over && !was) this.on('boost', {}); } else if (this.mode === 'finish') inp = { gas: 0, brake: 0.55, steer: clamp(-C.d * 0.1, -0.4, 0.4), hand: C.speed < 2 ? 1 : 0 }; else if (this.mode === 'count') { inp = { gas: this.input(C, STEP).gas, brake: 0, steer: 0, hand: 1 }; }
      if (this.mode === 'count') { const n = C.rpm; stepCar(C, { ...inp, gas: 0 }, STEP, null); C.rpm = n + (C.spec.idle + inp.gas * 3600 - n) * 0.06; C.v[0] *= 0.9; C.v[2] *= 0.9; } else stepCar(C, inp, STEP, this.world);
      if (this.roam) { const R = this.props.traffic; R.time = this.uniforms.uT.value; R.drive(STEP, C, !!this.roam.run || this.mode !== 'race'); }
      if (this.lab && this.mode === 'race') this.lab.step(C, inp, STEP);
      this.inp = inp; if (this.duel || (this.roam && this.rivals.all.length)) this.rivals.step(this.mode === 'race' || this.mode === 'finish', this.race.t, C, performance.now()); if (this.duel && this.mode === 'finish') this.race.t += STEP;
      if (C.hitNew) { this.shake = Math.max(this.shake, C.hitNew); this.on('hit', { f: C.hitNew, kind: C.hitKind }); this.burst(C); C.hitNew = 0; }
      if (C.refuse) { C.refuse = 0; this.on('refuse', {}); }
      if (C.landing > 2.2 && this.mode !== 'count') { this.shake = Math.max(this.shake, Math.min(0.8, C.landing * 0.09)); this.on('land', { v: C.landing }); this.landFx(C); }
      if (this.mode === 'race') {
        for (const e of this.roam ? this.roam.step(C, this.race, STEP) : stepRace(this.race, C, STEP)) { if (e.type === 'post') { this.props.hitPost(e.gate * 2 + e.post, e.v); this.shake = Math.max(this.shake, 0.25); } if (e.type === 'reset') { this.camReset = true; this.save(); } if (e.type === 'finish') { this.mode = 'finish'; this.finT = 0; this.show.finish(); } this.on(e.type, e); }
        this.jump(C); if (this.duel) this.chase(C);
        if (!this.roam) { const T = this.T, h = T.h[clamp(Math.round(C.s), 0, T.n - 1)], back = C.speed > 4 && C.v[0] * Math.sin(h) + C.v[2] * Math.cos(h) < -2; this.wrong = back ? (this.wrong || 0) + STEP : 0; if (this.wrong > 1.4) { this.wrong = -4; this.on('wrong', {}); } }
        if (!this.roam && !this.T.loop && this.race.t * 20 >= this.rec.length / 7 && this.rec.length < 7 * 20 * 900) this.rec.push(...C.p.map((v) => +v.toFixed(2)), ...C.q.map((v) => +v.toFixed(3)));
      }
    }
    if (k >= 14) this.acc = 0;
  }

  // skok mierzony od wybicia do lądowania; krótkie podskoki na garbach się nie liczą
  jump(C) {
    if (C.air) { this.fly ||= { x: C.p[0], z: C.p[2], t: 0 }; this.fly.t += STEP; } else if (this.fly) { const f = this.fly, m = Math.hypot(C.p[0] - f.x, C.p[2] - f.z); this.fly = null; if (f.t > 0.4 && m > 7 && C.R[4] > 0.5) { this.leap = Math.max(this.leap, m); this.on('jump', { m }); } }
  }
  // jazda w tunelu za rywalem i wyprzedzanie dają adrenalinę
  chase(C) {
    let ahead = 0; for (const r of this.rivals.all) { const gap = r.C.s - C.s; if (gap > 0) ahead++; if (gap > 4 && gap < 16 && Math.abs(r.C.d - C.d) < 1.6 && C.speed > 14) thrill(this.race, ADR.draft * STEP); }
    if (this.race.t > 4 && ahead < this.rank) { thrill(this.race, ADR.pass); this.on('pass', {}); } this.rank = ahead;
  }

  visual(dt) {
    const C = this.car, M = this.mesh, sp = C.spec, a = clamp(this.acc / STEP, 0, 1), p = (this._p ||= new THREE.Vector3()), q = (this._q ||= new THREE.Quaternion()), q2 = (this._q2 ||= new THREE.Quaternion());
    p.set(lerp(this.pp[0], C.p[0], a), lerp(this.pp[1], C.p[1], a), lerp(this.pp[2], C.p[2], a)); q.set(...this.pq).slerp(q2.set(...C.q), a);
    this.T.layer?.(p.y); M.root.position.copy(p); M.root.quaternion.copy(q); { const e = M.root.matrix.makeRotationFromQuaternion(q).elements, l = Math.hypot(e[8], e[10]) || 1; this.uniforms.uCarP.value.set(p.x, p.z, clamp(1.3 - (p.y - sp.h - this.T.heightAt(p.x, p.z)) * 1.3, 0, 1)); this.uniforms.uCarD.value.set(e[8] / l, e[10] / l); }
    pose(M, C); if (C.dents?.length) { M.bent = true; dents(C, M); } if (this.duel || this.roam) this.rivals.draw(a, dt, performance.now());
    if (this.beam) { const f = (this._bf ||= new THREE.Vector3()).set(0, 0, 1).applyQuaternion(q), l = this.beam; l.position.set(p.x + f.x * 1.9, p.y + 0.42, p.z + f.z * 1.9); l.target.position.set(p.x + f.x * 24, p.y - 0.9 + f.y * 20, p.z + f.z * 24); l.target.updateMatrixWorld(); this.fill.position.set(p.x + f.x * 3.4, p.y + 0.9, p.z + f.z * 3.4); }
    const br = this.mode === 'race' && this.inp && (this.inp.brake > 0.1 && C.fwd > 1) ? 1 : this.mode === 'finish' || this.mode === 'count' ? 0.75 : 0; this.br = lerp(this.br || 0, br, Math.min(1, dt * 22)); M.brake(this.br);
    // duch rekordu
    if (this.ghostMesh) { const g = this.ghost.f, t = this.race.t * (this.ghost.hz || 20), i = Math.floor(t), n = g.length / 7; const on = this.mode === 'race' && i < n - 1; this.ghostMesh.root.visible = on; if (on) { const f = t - i, o = i * 7, R = this.ghostMesh.root; R.position.set(lerp(g[o], g[o + 7], f), lerp(g[o + 1], g[o + 8], f), lerp(g[o + 2], g[o + 9], f)); R.quaternion.set(g[o + 3], g[o + 4], g[o + 5], g[o + 6]).normalize().slerp(q2.set(g[o + 10], g[o + 11], g[o + 12], g[o + 13]).normalize(), f); const d = R.position.distanceTo(p); this.ghostMat.opacity = 0.34 * smooth(2.5, 7, d); } }
    if (dt > 0) { this.emit(C, dt); if (this.mode !== 'menu') { this.show.update(dt, C, this.mode === 'race', this.cam); if (C.over > 0.1) this.show.flame(dt, C, C.over); } this.dust.update(dt * (this.story?.crash?.slow ?? 1)); const wk = this.uniforms.uWake; wk.value += (C.wheels.some((w) => w.on && w.surf === 2) ? Math.min(1, C.speed / 9) - wk.value : -wk.value) * Math.min(1, dt * 3); }
    { const inside = this.view === 3 && this.mode !== 'menu' && this.mode !== 'finish'; if (inside && !this.pit) this.pit = buildCockpit(M, this.L.ambTop, MAPS[this.mapId].season, this.L.exposure); if (this.pit) { if (this.pit.group.visible !== inside) { this.pit.show(inside); this.camReset = true; document.body.classList.toggle('kab', inside); } if (inside) { this.pit.update(C, dt, C.manual); this.pit.hands.shade.cast(this.r, this.L.sun); } } if (this.post) this.post.soft = inside ? 0.5 : 1; }
    this.camera(dt, p, q); this.props.update(dt, this.mode === 'menu' ? null : C);
    const cp = this.cam.position; this.back.position.copy(cp); this.air.material.uniforms.uC.value.copy(cp);
    if (this.doba) this.daytime(p, q);
    // słońce i cień podążają za autem, przyciągane do texeli
    const L = this.L.sun, s = this.sun, d = (this._d ||= new THREE.Vector3()); this.cam.getWorldDirection(d); const ox = this.mode === 'menu' ? 0 : 30; const tx = p.x + d.x * ox, tz = p.z + d.z * ox, l = Math.hypot(...L), g = (this.box * 2) / this.q.shadow;
    const sv = (this._sv ||= new THREE.Vector3()).set(L[0] / l, L[1] / l, L[2] / l), r = (this._sr ||= new THREE.Vector3()).set(0, 1, 0).cross(sv).normalize(), u = (this._su ||= new THREE.Vector3()).crossVectors(sv, r), a1 = Math.round((tx * r.x + p.y * r.y + tz * r.z) / g) * g, a2 = Math.round((tx * u.x + p.y * u.y + tz * u.z) / g) * g, a3 = tx * sv.x + p.y * sv.y + tz * sv.z;
    s.target.position.set(r.x * a1 + u.x * a2 + sv.x * a3, r.y * a1 + u.y * a2 + sv.y * a3, r.z * a1 + u.z * a2 + sv.z * a3); s.position.copy(s.target.position).addScaledVector(sv, this.sunAt);
    this.post.nearMist(this.car.p); this.terrain.userData.lod(cp), this.houses?.userData.lod(cp), this.fronts?.userData.lod(cp); this.forest.update(this.cam); this.grass.update(this.cam, d); this.stones.update(this.cam, d);
  }

  // Pora dnia w mieście. Zegar jest wspólny dla wszystkich graczy, a this.hour (0..1) zatrzymuje go na wybranej chwili.
  daytime(p, q) {
    const L = this.L, o = this.doba.set(this.hour ?? hour()), D = this.dust.mat.uniforms; this.sun.color.setRGB(...L.sunRGB); this.post.dawn(L); this.shade.step(); this.doba.car(p, (this._bf ||= new THREE.Vector3()).set(0, 0, 1).applyQuaternion(q));
    D.uSun.value.set(...L.sun); D.uSC.value.set(...L.sunRGB).multiplyScalar(0.2); D.uAm.value.set(...L.ambTop).multiplyScalar(1.25).addScalar(o.lamp * 0.05);
    this.air.material.uniforms.uK.value.set('#fff0c0').multiplyScalar(1 - 0.96 * o.lamp);
    const h = Math.round(o.head * 20) / 20; if (h !== this.lamps) { this.lamps = h; this.mesh.lights(h); for (const r of this.rivals.all) r.M.lights?.(h); }
    if (this.pit && this.pit.dim !== 1 - 0.88 * h) { this.pit.dim = 1 - 0.88 * h; if (this.pit.group.visible) this.pit.show(true); }
  }

  camera(dt, p, q) {
    const c = this.cam, C = this.car, T = this.T, f = (this._f ||= new THREE.Vector3()).set(0, 0, 1).applyQuaternion(q), v = C.v, port = clamp(1.25 - c.aspect, 0, 0.8);
    this.shake *= Math.exp(-dt * 6);
    if (this.mode === 'fabula' && !this.story.drive) { if (c.view?.enabled) c.clearViewOffset(); this.story.camera(c); return; }
    if (this.mode === 'menu') {
      if (!this.hold) this.orbit += dt * 0.16; const a = this.orbit + Math.atan2(f.x, f.z), R = 5.4 + port * 6.6, x = p.x + Math.sin(a) * R, z = p.z + Math.cos(a) * R; c.position.set(x, Math.max(p.y + 0.95, T.heightAt(x, z) + 0.5), z); this.fov = 44 + port * 6;
      this.ct.copy(p); this.ct.y += 0.12; if (this.offset) c.setViewOffset(this.W, this.H, this.offset[0] * this.W, this.offset[1] * this.H, this.W, this.H); c.fov = this.fov; c.lookAt(this.ct); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.camReset = true; return;
    }
    if (c.view && c.view.enabled) c.clearViewOffset();
    const sp = Math.hypot(v[0], v[2]), hy = Math.atan2(f.x, f.z); let want = hy, dv = 0; const first = this.camReset; if (sp > 3 && C.fwd > 0) { dv = Math.atan2(v[0], v[2]) - hy; dv = Math.atan2(Math.sin(dv), Math.cos(dv)); want = hy + clamp(dv, -0.9, 0.9) * 0.55 * smooth(3, 12, sp); }
    if (this.mode === 'finish') { this.finT += dt; want += Math.min(2.6, this.finT * 0.7); }
    let dy = want - this.cy; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (this.camReset) { this.cy = want; this.lift = p.y; this.camReset = false; this.fov = 60; if (this.post) this.post.first = true; } else this.cy += dy * (1 - Math.exp(-dt * 6.8));
    const kmh = sp * 3.6, sh = this.shake, rough = C.on ? (C.offroad * 0.006 + 0.0022) * smooth(20, 130, kmh) : 0, t = this.time, jx = (Math.sin(t * 47) + Math.sin(t * 31.7)) * (rough + sh * 0.05), jy = (Math.sin(t * 53.1) + Math.sin(t * 38.3)) * (rough + sh * 0.07);
    // przeciążenia w układzie auta, wygładzone: kamera cofa się przy gazie, nurkuje przy hamowaniu i kładzie się w zakręt
    if (dt > 0) { const R = C.R, o = (this._v ||= [...v]), k = 1 - Math.exp(-dt * 7), ax = clamp(((v[0] - o[0]) * R[0] + (v[2] - o[2]) * R[6]) / dt, -14, 14), az = clamp(((v[0] - o[0]) * R[2] + (v[2] - o[2]) * R[8]) / dt, -14, 14); this.gx += (ax - this.gx) * k; this.gz += (az - this.gz) * k; for (let i = 0; i < 3; i++) o[i] = v[i]; } if (first) this.gx = this.gz = this.look = 0;
    let fov;
    if (this.view === 3 && this.mode !== 'finish') { // oczami kierowcy: głowa leży na przeciążeniach i patrzy w głąb zakrętu
      const lk = clamp(C.steer * 0.55 - (sp > 5 ? dv * 0.35 : 0), -0.35, 0.35); this.look += (lk - this.look) * (1 - Math.exp(-dt * 5)); const h = (this._h ||= new THREE.Vector3()).set(clamp(-this.gx * 0.0042, -0.05, 0.05) + jx * 0.10, this.mesh.dy + jy * 0.16 - Math.abs(this.gx) * 0.0008, clamp(-this.gz * 0.0042, -0.05, 0.06)); const ch = this.mesh.chassis.position; c.position.set(EYE[0] + h.x + ch.x, EYE[1] + h.y, EYE[2] + h.z + ch.z).applyQuaternion(q).add(p);
      this.ct.set(EYE[0] + h.x * 0.4 - Math.sin(this.look) * 12, EYE[1] + this.mesh.dy - 1.22 + jy * 0.5, EYE[2] + Math.cos(this.look) * 12).applyQuaternion(q).add(p); c.up.set(0, 1, 0).lerp((this._u ||= new THREE.Vector3()).set(0, 1, 0).applyQuaternion(q), 0.85).normalize(); fov = 62 + port * 16 + smooth(40, 170, kmh) * 9;
    } else if (this.view === 2) { // z maski
      const ch = this.mesh.chassis.position; c.position.set(ch.x, 0.78, 0.62 + ch.z).applyQuaternion(q).add(p); this.ct.set(0, 0.42, 12).applyQuaternion(q).add(p); c.up.set(0, 1, 0).lerp((this._u ||= new THREE.Vector3()).set(0, 1, 0).applyQuaternion(q), 0.7).normalize(); fov = 66 + smooth(40, 170, kmh) * 14;
    } else {
      const far = this.view === 1 ? 1 : 0, D = (far ? 7.8 : 6.0) + port * 1.9 + smooth(30, 170, kmh) * 0.35 + clamp(this.gz * 0.055, -0.45, 0.45), H = (far ? 2.75 : 1.86) + port * 0.75; { const r = Math.sin(jx * 0.6) + clamp(this.gx * 0.0034, -0.045, 0.045); c.up.set(Math.cos(this.cy) * r, 1, -Math.sin(this.cy) * r); }
      this.lift += (p.y - this.lift) * (1 - Math.exp(-dt * (C.air ? 5 : 12))); const Q = this.world?.walls ? (this.cd = Math.min(this.clear(p, Math.sin(this.cy), Math.cos(this.cy), D, p.y + 1), (this.cd ?? D) + dt * 6)) : D, x = p.x - Math.sin(this.cy) * Q, z = p.z - Math.cos(this.cy) * Q; let y = this.lift + H - 0.5 + (D - Q) * 0.12; y = Math.max(y, T.heightAt(x, z) + 1.05);
      c.position.set(x + jx * 0.5, y + jy * 0.5, z); this.ct.set(p.x + Math.sin(this.cy) * 5, this.lift + 0.62 + port * 0.3 + clamp(f.y, -0.25, 0.25) * 4, p.z + Math.cos(this.cy) * 5); fov = 56 + port * 12 + smooth(25, 165, kmh) * 21;
    }
    fov += (C.over || 0) * 8; this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 4)); c.fov = this.fov; c.lookAt(this.ct); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }

  // own: kółka i ślady gracza; auta rywali rzucają mniej kurzu i nie zostawiają śladów
  emit(C, dt, rv) {
    if (this.mode === 'menu') return; if (C.heat > 0.6 || C.dmg.rad > 0.55) { C._sm = (C._sm || 0) + dt * (4 + 16 * Math.min(1, C.heat)); while (C._sm > 1) { C._sm -= 1; const R = C.R, f = C.spec.L * 0.42; this.dust.add(C.p[0] + R[2] * f, C.p[1] + 0.35, C.p[2] + R[8] * f, C.v[0] * 0.55 + (Math.random() - 0.5), 1.4, C.v[2] * 0.55 + (Math.random() - 0.5), 0.2, 1.6, 1.1, 0.35, this.dcol.smoke); } }
    const E = rv ? (rv.em ||= [0, 0, 0, 0]) : (this._e ||= [0, 0, 0, 0]), wetR = this.L.rain; if (rv && !rv.drive) for (const w of C.wheels) { const R = C.R; w.on = true; w.gx = C.p[0] + R[0] * w.x + R[2] * w.z; w.gz = C.p[2] + R[6] * w.x + R[8] * w.z; w.gy = C.p[1] - C.spec.h; w.slip = 0.1; w.surf = 0; } const R = C.R, sp = C.speed, D = this.dust, dc = this.dcol, W = this.T.winter, rx = -R[0], rz = -R[6], rl = Math.hypot(rx, rz) || 1;
    C.wheels.forEach((w, i) => {
      if (!w.on) { if (!rv) this.tracks.lift(i); return; } const y = w.gy + 0.08;
      if (rv) { if (w.front) return; } else if (w.surf > 3) { if (!w.front && w.slip > 0.24) this.tracks.put(i, w.gx, w.gz, rx / rl, rz / rl, clamp((w.slip - 0.2) * 1.5, 0, 0.9), 0); else this.tracks.lift(i); } else if (w.surf !== 2 && !w.front) { const ice = w.surf === 1 ? 1 : 0; this.tracks.put(i, w.gx, w.gz, rx / rl, rz / rl, clamp((ice ? 0.1 : 0.34) + w.slip * 0.55, 0, 0.82), ice); } else this.tracks.lift(i);
      if (sp < 1.2 && w.slip < 0.3) return; if (w.surf > 3) { this.rubber(C, w, i, dt, E, y, rv); return; } const e = (w.surf === 1 ? 0.35 : 1) * ((w.front ? 0.12 : 1) * clamp(sp / 26, 0, 1.1) * 0.75 + w.slip * 1.5) * (w.surf === 3 && !W ? 0.6 : 1);
      E[i] += e * dt * (rv ? 13 : 24); const rnd = Math.random; const c = wetR ? dc.spray : w.surf === 3 ? dc.dirt : dc.dust;
      while (E[i] > 1) { E[i] -= 1; const o = rnd() - 0.5; if (w.surf === 2) { D.add(w.gx, y, w.gz, C.v[0] * 0.55 + o * 5 + rx * (w.x > 0 ? -3 : 3), 2.2 + rnd() * sp * 0.13, C.v[2] * 0.55 + (rnd() - 0.5) * 5 + rz * (w.x > 0 ? -3 : 3), 0.32, 1.6, 0.6 + rnd() * 0.35, 0.65, dc.water, 0, 7); continue; }
        const al = clamp(0.19 + w.slip * 0.46, 0, 0.70) * (W ? 0.9 : 0.85); D.add(w.gx + o * 0.3, y, w.gz + (rnd() - 0.5) * 0.3, C.v[0] * 0.28 + o * 1.8, 0.5 + rnd() * 0.9 + w.slip * 0.8, C.v[2] * 0.28 + (rnd() - 0.5) * 1.8, 0.26 + rnd() * 0.18, 1.9 + w.slip * 1.7, 0.85 + rnd() * 1.0, al, c);
        if (w.slip > 0.28 && rnd() < 0.7) D.add(w.gx, y, w.gz, C.v[0] * 0.3 + (rnd() - 0.5) * 6 - R[2] * 3, 2 + rnd() * 3.5, C.v[2] * 0.3 + (rnd() - 0.5) * 6 - R[8] * 3, 0.025 + rnd() * 0.035, 0, 0.8, 1, dc.clod, 1, 9.8); }
    });
  }
  // na asfalcie dymi tylko poślizg, za to gęsto; na bruku słabiej
  rubber(C, w, i, dt, E, y, rv) {
    const k = clamp((w.slip - 0.26) * 1.7, 0, 1) * clamp(C.speed / 9, 0.25, 1) * (w.surf === 5 ? 0.55 : 1) * (w.front ? 0.35 : 1); if (k <= 0) return; E[i] += k * dt * (rv ? 14 : 30); const r = Math.random;
    while (E[i] > 1) { E[i] -= 1; this.dust.add(w.gx + (r() - 0.5) * 0.3, y, w.gz + (r() - 0.5) * 0.3, C.v[0] * 0.22 + (r() - 0.5) * 1.4, 0.35 + r() * 0.7, C.v[2] * 0.22 + (r() - 0.5) * 1.4, 0.3 + r() * 0.15, 2.3 + k * 1.4, 1.1 + r() * 1.1, 0.12 + 0.38 * k, this.dcol.smoke); }
  }
  // Kamera nie wchodzi w budynki: odległość skraca pierwsza ściana między autem a kamerą
  clear(p, sx, sz, D, y) {
    let k = 1; const W = this.world?.walls; if (!W) return D; const dx = -sx * D, dz = -sz * D; W(p.x + dx * 0.5, p.z + dz * 0.5, (o) => { if (y > o.y1 + 0.2 || y < o.y0) return; const a = (p.x - o.ax) * o.nx + (p.z - o.az) * o.nz, b = a + dx * o.nx + dz * o.nz; if (a < 0 || b > 0.45) return; const t = clamp((a - 0.45) / (a - b), 0, 1), u = (p.x + dx * t - o.ax) * o.tx + (p.z + dz * t - o.az) * o.tz; if (u > -0.3 && u < o.len + 0.3) k = Math.min(k, t); }); return Math.max(1.2, D * k);
  }
  landFx(C) { const c = this.dcol.dust; for (let i = 0; i < 26; i++) { const w = C.wheels[i % 4], a = Math.random() * 6.28; this.dust.add(w.gx, w.gy + 0.1, w.gz, C.v[0] * 0.4 + Math.cos(a) * 3, 0.5 + Math.random() * 1.4, C.v[2] * 0.4 + Math.sin(a) * 3, 0.35, 2.4, 0.8 + Math.random() * 0.6, 0.34, c); } }
  burst(C) { if (!C.hitAt || C.hitNew < 0.1) return; const [x, y, z] = C.hitAt; for (let i = 0; i < 10 + C.hitNew * 24; i++) this.dust.add(x, y + Math.random() * 0.4, z, (Math.random() - 0.5) * 9 + C.v[0] * 0.3, 1 + Math.random() * 4, (Math.random() - 0.5) * 9 + C.v[2] * 0.3, 0.03 + Math.random() * 0.05, 0, 0.9, 1, i % 3 ? this.dcol.clod : this.lin(this.paint.body), 1, 9.8); }

  draw(dt) {
    const sp = this.car.speed, u = this.post.mat.uniforms, b = this.beam; if (b) { const e = b.target.position, k = 0.22; u.uLamp.value.set(lerp(b.position.x, e.x, k), lerp(b.position.y, e.y, k), lerp(b.position.z, e.z, k), 0.22); } else if (this.doba) u.uLamp.value.set(DAY[32] + DAY[36] * 7, DAY[33] + 0.3, DAY[34] + DAY[38] * 7, 0.15 * DAY[31]); else u.uLamp.value.w = 0; this.post.blur = this.q.blur * (this.mode === 'menu' ? 0 : 0.42); const L = this.L, air = L.rain ? 0.055 : this.T.winter ? 0.045 : 0.022; u.uBk.value = b ? air : 0; if (b) { u.uBp.value.copy(b.position); u.uBd.value.copy(b.target.position).sub(b.position).normalize(); } u.uHit.value = this.shake > 0.3 ? (this.shake - 0.3) * 0.7 : 0;
    u.uMn.value = this.post.nMist; this.r.info.reset(); this.reflect(); this.shoot(this.scene, this.cam, dt, this.mesh.chassis.matrixWorld); this.tracks.flush(); this.pace(dt);
  }
  // odbicie w lodzie i wodzie: poza menu i tylko na trzech najwyższych poziomach grafiki
  reflect() {
    const M = this.mirror; if (!M) return; if (this.mode === 'menu' || this.step0 > 2 || !this.sun.shadow.map) { this.uniforms.uReflK.value = 0; return; }
    const v = this.r.getDrawingBufferSize((this._ds ||= new THREE.Vector2())); M.render(this.r, this.scene, this.cam, this.T, this.car.s, [this.back, this.forest.group, this.mesh.root, ...this.rivals.all.map((r) => r.M.root)], v.x, v.y);
  }
  // Najpierw spada gęstość obrazu, a trawa, cienie i światło zostają. Reaguje dopiero po dwóch wolnych pomiarach z rzędu, bo pojedyncze
  // przycięcie robi też sama przeglądarka. Skacze od razu do wartości, która powinna wystarczyć, żeby nie zmieniać rozmiaru obrazu co chwilę.
  // Gdy mniejsza gęstość nic nie dała, ogranicza coś innego (procesor albo limit klatek), więc ostrość wraca. Dopiero w trybie automatycznym spada też poziom;
  // poziom i gęstość, z których gra już raz spadła, są w tej sesji zamknięte.
  adapt(ms) {
    if (ms > 17.8) {
      this.good = 0; if (++this.slow < 2 && ms < 40) return; this.slow = 0; const low = this.low(), p = this.probe; this.probe = null;
      if (p && ms > p.ms * 0.95) { this.stuck = true; this.density(p.dyn); }
      else if (!this.stuck && this.dyn > low + 0.01) { this.bad = Math.min(this.bad ?? 9, this.dyn); this.probe = { ms, dyn: this.dyn }; this.density(Math.max(low, this.dyn * clamp(Math.sqrt(15.6 / ms), 0.6, 0.94))); return; }
      if (this.q.auto && ms > 21 && this.step0 < STEPS.length - 1) { this.top = this.step0 + 1; this.quality(this.step0 + (ms > 40 ? 2 : 1)); this.on('quality', this.step0); } return;
    }
    this.slow = 0; this.probe = null; if (++this.good < 18) return; this.good = 0;
    if (this.dyn < 1) { const n = Math.min(1, this.dyn * 1.1); if (n < (this.bad ?? 9) * 0.98) this.density(n); return; }
    if (this.q.auto && this.step0 > this.top) { this.quality(this.step0 - 1); this.on('quality', this.step0); }
  }
  // Zmiana rozmiaru czyści ekran, więc czeka na początek następnej klatki, żeby nie mignął czarny obraz
  density(n) { this.dyn = n; this.settle = 1; this.later = true; this.on('density', { level: this.step0, dyn: n }); }
  low() { return Math.min(1, this.q.taa ? Math.max(0.5, 0.62 / this.full) : Math.max(0.6, 0.7 / this.full)); }
  // Rysuje klatkę i co ósmą mierzy zegarem karty graficznej. Sam licznik klatek nie wystarcza: przy 60 kl./s nie widać, ile zapasu zostało.
  shoot(scene, cam, dt, root) {
    const gl = this.r.getContext(), G = (this.gpu ||= { x: gl.getExtension('EXT_disjoint_timer_query_webgl2'), n: 0, t: 0, k: 0, ms: 0 }), X = G.x; let q = null;
    if (X && G.q && gl.getQueryParameter(G.q, gl.QUERY_RESULT_AVAILABLE)) { const ms = gl.getQueryParameter(G.q, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(X.GPU_DISJOINT_EXT) && ms > 0.2 && ms < 200) { G.t += ms; G.k++; } gl.deleteQuery(G.q); G.q = null; }
    if (X && !G.q && !(++G.n & 7)) gl.beginQuery(X.TIME_ELAPSED_EXT, q = G.q = gl.createQuery());
    this.post.render(scene, cam, dt, root); if (q) gl.endQuery(X.TIME_ELAPSED_EXT);
  }
  // Dobiera gęstość obrazu do czasu karty. Celuje w 12,2 ms, bo klatka przy 60 kl./s trwa 16,7 ms i musi zostać miejsce na resztę strony.
  // W dół reaguje od razu, w górę dopiero po kilku spokojnych pomiarach i nigdy do gęstości, która już raz była za ciężka.
  tune(gpu, ms) {
    const low = this.low(), to = (goal) => this.dyn * Math.sqrt(Math.max(0.3, (goal / gpu - 0.35) / 0.65)); if ((this.age = (this.age || 0) + 1) > 45) { this.age = 0; this.bad = null; }
    if (gpu > 13.8 || (ms > 17.2 && gpu > 11.5)) { if (this.dyn <= low + 0.01) return ms <= 17.8; this.good = 0; this.bad = this.dyn; this.age = 0; this.density(Math.max(low, Math.min(this.dyn * 0.94, to(12.2)))); return true; }
    if (ms > 21) { this.stuck = true; return false; } // karta ma zapas, więc ogranicza procesor: mniejsza gęstość nic by nie dała
    if (gpu >= 10.3 || ms > 17.2) { this.good = 0; return true; } if (this.dyn >= 1) return false;
    if (++this.good < 4) return true; this.good = 0; const n = Math.min(1, this.dyn * 1.15, to(11.5), (this.bad ?? 9) * 0.96); if (n > this.dyn * 1.03) this.density(n); return true;
  }
  // samoczynne dopasowanie rozdzielczości do wydajności
  pace(dt) {
    const f = this.frames; if (dt < 0.09) { f.t += dt; f.n++; } if (f.t > 1.4) { f.ms = (f.t / f.n) * 1000; f.n = f.t = 0; if (!this.loading && (this.mode === 'race' || this.mode === 'finish' || this.mode === 'menu' || this.mode === 'garage') && !document.hidden) { const G = this.gpu, gpu = G?.k ? G.t / G.k : 0; if (G) { G.t = G.k = 0; if (gpu) G.ms = gpu; } if (this.settle) this.settle--; else if (!(gpu && this.q.taa && this.tune(gpu, f.ms))) this.adapt(f.ms); } }
  }
}
export { MAPS, CARS, total, makeBot, THREE };
