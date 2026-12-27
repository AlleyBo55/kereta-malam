import * as THREE from 'three'; import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'; import { tex, url } from './load.js'; import { Dread } from './dread.js'; import { Stations } from './station.js';
/** KA 1804, the last direct service to Rangkasbitung (KAI Commuter timetable, December 2026): Tanah Abang 23.30, and from Palmerah on these minutes. */
export const STOPS = [['Palmerah', 36], ['Kebayoran', 42], ['Pondok Ranji', 50], ['Jurangmangu', 53], ['Sudimara', 57]]; const DUE = [0, 44, 106, 164, 224], FLOOD = 262, END = 302;
const pick = a => a[Math.floor(Math.random() * a.length)], mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }, rnd = (a, b) => a + Math.random() * (b - a), HOME = 4;
/** what the dark does, and for how long */
const DARKS = { eyes: 1.9, many: 2.4, shadow: 2.2, near: 3.62, neck: 3.4, giant: 3.5, whisper: 3 };
/** what is there when the light comes back */
const LIGHTS = ['seat', 'facing', 'blood', 'gone', 'follow', 'crack', 'smear', 'closer', 'sitters', 'wrong'];
/** what can be waiting in a carriage nobody has entered yet */
const CARS = ['blood', 'sitters', 'rooms', 'smear', 'out', 'flick', 'crack', 'fog', 'quiet', 'feed'];
export const STAGES = 7, HOLD = [24, 28, 28, 28, 34, 30, 26];
export class Night {
  constructor(o) { Object.assign(this, o); this.on = false; this.n = 0; this.t = 0; this.fade = 1; this.lit = this.ctx.lit.value; this.vh = 0; this.sec = 0; this.seen = false; this.after = false; this.got = []; this.sets = []; this.got[+this.dark] = { ...this.car.lights, env: this.scene.environment }; this.sets[+this.dark] = Promise.resolve(this.got[+this.dark]); this.dr = new Dread(this.scene, this.ctx, this.environmentOnly); this.plat = new Stations(this.scene, this.R, this.folk.small); this.dr.folk = this.folk; this.dr.onStep = k => this.snd.step(k); for (const p of this.folk.list) p.m0 = { pos: p.m.pos.slice(), rot: p.m.rot }; this.evs = {}; this.kept = {}; this.beats = []; this.bi = 0; this.fine = { floor: this.car.T.floor.roughness, fi: this.car.T.floor.envMapIntensity } }
  /** carriage light, reflections and people for one half of the ride (1 night, 0 day); the other half is fetched while you ride */
  set(k) {
    return this.sets[k] ||= (async () => {
      const [f, e] = k ? ['_p', '_n'] : ['', '_e'], [a, b, c, d, env] = await Promise.all([...[f, e].flatMap(x => [`lm_big${x}.webp`, `lm_rest${x}.webp`]).map(n => tex(n, { ch: 1 })), new HDRLoader().loadAsync(url(k ? 'env_n.hdr' : 'env.hdr')), this.folk.load(!!k)]); for (const t of [a, b, c, d]) this.R.initTexture(t);
      env.mapping = THREE.EquirectangularReflectionMapping; const g = new THREE.PMREMGenerator(this.R), o = this.got[k] = { full: { big: a, rest: b }, bare: { big: c, rest: d }, env: g.fromEquirectangular(env).texture }; g.dispose(); env.dispose(); return o
    })().catch(e => { this.sets[k] = null; throw e })
  }
  load() {
    return this.p ||= (async () => {
      await Promise.all([this.set(1), this.plat.load(0)]);
      const m = this.tm = new THREE.ShaderMaterial({ side: 2, uniforms: { uX: { value: 0 }, uPl: { value: 0 } }, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }', fragmentShader: `varying vec3 p; uniform float uX, uPl; float h(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5); } float ns(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          // Soft variations in the embankment pass outside the glass.
          // A repeated bright stripe here used to fire every 1.2 s at speed.
          float z=p.z-uX;
          float ground=.5+.5*ns(vec2(z*.03,p.y*2.6));
          ground*=.7+.3*ns(vec2(z*.012,p.y*9.));
          float horizon=1.-smoothstep(.1,3.5,abs(p.y-1.6));
          vec3 k=mix(vec3(.0022,.0024,.0026),vec3(.014,.011,.008),horizon)*ground;
          if(uPl>.01){
            vec3 d=normalize(p-cameraPosition);
            vec2 cell=d.zy/max(.01,abs(d.x))*vec2(26.,30.);
            float w=h(floor(cell));
            vec3 q=vec3(.0062,.0040,.0024)*(1.-smoothstep(-.05,.55,d.y))+vec3(.0016,.0017,.0022);
            vec2 edge=abs(fract(cell)-.5);
            float windowLight=(1.-smoothstep(.12,.48,max(edge.x,edge.y)))*
              smoothstep(-.02,.01,d.y)*(1.-smoothstep(.13,.16,d.y));
            if(w>.988) q+=mix(vec3(.30,.16,.05),vec3(.16,.18,.20),fract(w*917.))*.08*windowLight;
            k=mix(k,q,uPl);
          }
          gl_FragColor=vec4(k,1.);
        }` }); this.wall = new THREE.Group(); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(260, 9).rotateY(Math.PI / 2).translate(s * 3.1, 1.6, 0), m); w.frustumCulled = false; this.wall.add(w) } this.wall.visible = false; this.scene.add(this.wall);
      this.feed = new THREE.WebGLRenderTarget(512, 138, { type: THREE.HalfFloatType }); this.eye = new THREE.PerspectiveCamera(44, 512 / 138, .1, 60); this.eye.position.set(.2, 2.08, 9.3); this.eye.rotation.set(-.24, .03, 0)
    })().catch(e => (console.warn('night', e), this.p = null, Promise.reject(e)))
  }
  async begin() { if (this.on || this.busy) return; this.busy = true; this.say = 'in'; this.bt = 0; try { await this.load(); await this.folk.load(true); this.ready = true; this.dawn = true } catch { this.busy = false; this.fade = 1; this.ready = false } }
  swap(on) {
    this.on = on; const { car, scene, rake, view, snd, me } = this; const G = this.got[+on]; for (const [k, m] of Object.entries(car.T)) if (m.lightMap) m.lightMap = G.bare[car.part[k]];
    for (const k of ['big', 'rest']) car.full[k].value = G.full[k]; this.folk.setNight(on); this.folk.stare = false; for (const p of this.folk.list) { p.turn = 0; p.echo = false; p.moved = false; p.m.pos = p.m0.pos.slice(); p.m.rot = p.m0.rot } rake.gone = new Set(); rake.at = {}; this.dr.clear(); this.evs = {}; this.kept = {}; this.hop = 0; this.stn = null; this.tm.uniforms.uPl.value = 0; this.plat.show(-1, 0); this.feedOn = false; this.lie = 0; this.ctx.ev.value.forEach(v => v.set(0, 0, 0, 0)); this.wade = 0; snd.water(0, 0, false); this.pre = false; this.dk = 0; this.ctx.dim.value = 1; scene.environment = G.env; this.ctx.gl.value = on ? 3.4 : .75; view.g.visible = !on; if (view.sky) view.sky.visible = !on; scene.background = on ? new THREE.Color(0) : null; this.wall.visible = on; rake.empty = rake.loop = on; rake.plans = {}; rake.k = 4; rake.move(); rake.seat(); rake.key = ''; this.wet(0); this.n = 0; this.t = 0; this.lit.fill(1); snd.night(on); document.body.classList.toggle('night', on); car.T.screen.map = this.ctx.screen; this.ctx.sync.value = 0; if (!on) { this.after = true; this.vh = 0; me.ty = me.yaw; this.ride.jump(this.ride.st.findIndex(s => s[0] === 'Sudimara'), 900) }
  }
  wet(k) { const f = this.car.T.floor, d = this.fine; f.roughness = d.floor * (1 - k * .72); f.envMapIntensity = d.fi * (1 + k * .5) }
  /** the ride opens here. Who sits where, what waits in which carriage and the order of everything is dealt again every night */
  open() {
    this.home = 0; this.swap(true); const R = this.rake, ids = mix(this.folk.list.filter(p => !p.extra).map(p => p.id)); this.sec = 0; this.off = 0; this.deep = 0; R.empty = false; this.pre = true; this.wait = true; this.fed = 0; this.back = 9; this.bi = 0; this.leaveAt = 0; this.crackAt = 0; this.enter = null; this.ride.v = 0; this.stn = { i: 0, x: this.ride.x, w: 3.2, in: 1 }; this.plat.load(0); this.tm.uniforms.uPl.value = 1;
    ids.forEach((id, i) => { R.at[id] = HOME + [0, 0, -1, pick([1, -2])][i] }); this.bag = []; this.evs[HOME] = 'quiet'; this.deal(); this.reseat()
  }
  /** a carriage keeps what it was dealt */
  /** the other place grows out of the walls while you stand in it; looking away does not send it back */
  creep(c, i) { const m = this.damp ||= {}; if (this.evs !== this.dampOf) { this.dampOf = this.evs; for (const k in m) delete m[k] } m[c] ??= .30; if (c === this.rake.k || !this.pre) m[c] = Math.min(1, m[c] + (this.dk > 0 ? .02 : .0011)); return m[c] }
  ev(c) { if (!this.pre) return this.n < 3 ? 'rooms' : 'quiet'; if (!this.evs[c]) { if (!this.bag.length) this.bag = mix(CARS); const near = [this.evs[c - 1], this.evs[c + 1]], i = Math.max(0, this.bag.findIndex(e => !near.includes(e))); let e = this.bag.splice(i, 1)[0]; if (Object.values(this.rake.at).includes(c) && (e === 'rooms' || e === 'out')) { this.bag.push(e); e = 'sitters' } this.evs[c] = e } return this.evs[c] }
  /** quiet, a false alarm, quiet again, then the real one: two halves, the dark and what the light shows */
  deal() {
    const B = this.beats = [], D = mix(['eyes', 'shadow', 'near', 'neck', 'whisper', 'many']), L = mix(LIGHTS), big = 2 + Math.floor(Math.random() * 3); D.splice(big, 0, 'giant'); let t = 6.5, n = 0; B.push({ t, d: 'eyes', len: .7, l: 'facing' }); t = 12;
    while (true) { const long = n % 3 === 2, gap = long ? rnd(26, 32) : rnd(15, 22); if (Math.random() < .6 || long) B.push({ t: t + gap * rnd(.35, .5), f: pick(['flick', 'knock', 'groan', 'rise', 'palm', 'lie']) }); t += gap; if (t > 219) break; const d = D[n % D.length]; B.push({ t, d, len: DARKS[d], l: L[n % L.length] }); t += DARKS[d]; n++ }
    B.push({ t: FLOOD - 8, d: 'near', len: DARKS.near, l: 'all' }, { t: FLOOD, l: 'flood' }, { t: END, d: 'many', len: 3, l: 'end' }); B.sort((a, b) => a.t - b.t)
  }
  /** the doors have closed behind you */
  board() { this.wait = false; this.t = 0; this.snd.night(true) }
  reseat() { const r = this.rake; r.plans = {}; r.seat(); r.key = '' }
  get here() { return this.folk.list.filter(p => p.on) }
  /** they are gone, but the black window has not noticed */
  lose(L) { const d = this.dr, k = this.rake.k; for (const p of L) { p.echo = k; this.rake.gone.add(p.id); d.st ||= []; if (d.st.length < 4) d.stain(d.st.length, p.root.position.z, Math.sign(p.root.position.x)) } this.reseat() }
  bring(L, near = 2.1) { const R = this.rake; for (const p of L) { R.gone.delete(p.id); p.echo = false; R.at[p.id] = R.k } this.place(L, near) }
  does(w) {
    const f = this.folk, s = this.snd, R = this.rake, d = this.dr, k = R.k, on = this.here, away = f.list.filter(p => !p.on), sit = away.filter(p => p.extra);
    if (w === 'gone' && !on.length) w = 'seat'; if (w === 'closer' && !on.length) w = 'follow'; if (w === 'facing' && !on.length) w = 'sitters'; if (w === 'seat' && !sit.length) w = 'follow'; if (w === 'follow' && !away.length) w = 'closer'; if (this.ev(k) === 'rooms' && (w === 'blood' || w === 'sitters')) w = 'follow'; this.saw = w;
    if (w === 'facing') { f.stare = true; s.sting(.8) }
    else if (w === 'seat') { this.bring([pick(sit)], 1.25); f.stare = true; s.sting(1); this.leaveAt = this.t + rnd(6, 9) }
    else if (w === 'follow') { this.bring([pick(away)], 1.7); f.stare = true; s.sting(.9) }
    else if (w === 'closer') { this.place(on, 1.3); f.stare = true; s.sting(1) }
    else if (w === 'gone') { this.lose(on); f.stare = false; s.groan() }
    else if (w === 'blood' || w === 'sitters' || w === 'smear') { this.evs[k] = w === 'blood' && this.evs[k] === 'smear' ? 'both' : w; f.stare = w !== 'sitters'; s.sting(w === 'blood' ? 1 : .7) }
    else if (w === 'crack') { this.strike(1); this.strike(1); setTimeout(() => this.pre && this.strike(1), 260) }
    else if (w === 'wrong') { this.lie = 1; this.lieAt = this.t + 12; f.stare = false }   // nothing has changed. only the count is one too high
    else if (w === 'all') { const n = f.list.slice(); this.bring(n, 1.6); this.evs[k] = 'both'; f.stare = true; s.sting(1.2) }
    else if (w === 'flood') { for (let i = 0; i < 2; i++) this.strike(1); d.fogTo = .25; d.flood(1.12, 34) }
    else if (w === 'end') { this.pre = false; R.empty = true; this.n = 0; this.t = 3; this.feedOn = false; this.car.T.screen.map = this.ctx.screen; d.clear(); this.kept = {}; this.plat.show(-1, 0); this.stn = null; s.hum(4); this.wade = 0; s.water(0, 0, false); for (const p of f.list) p.echo = false; this.tm.uniforms.uPl.value = 0; this.reseat() }
  }
  /** it was nothing */
  fake(w) { const s = this.snd; if (w === 'flick') this.back = .05; else if (w === 'knock') s.knock(2, pick([-.8, .8])); else if (w === 'groan') s.groan(pick([-.6, .6])); else if (w === 'palm') { s.palm(pick([-.9, .9])); this.dr.fogTo = Math.max(this.dr.fogTo || 0, .8); this.dr.palm = Math.max(this.dr.palm || 0, .25) } else if (w === 'lie') { this.lie = 1; this.lieAt = this.t + 9 } else s.rise(2.4) }
  /** seats near you, in view, that nobody else is using */
  place(P, near = 2.3) {
    const { me } = this, stay = this.here.filter(p => !P.includes(p)), c = []; for (const [a, b] of [[-6.2, -3.4], [-1.4, 1.4], [3.4, 6.2]]) for (let z = a; z <= b; z += .46) for (const s of [-1, 1]) { if (stay.some(p => Math.sign(p.m.pos[0]) === s && Math.abs(-p.m.pos[1] - z) < .75)) continue; const dx = s * 1.13 - me.x, dz = z - me.z, d = Math.hypot(dx, dz), f = (-Math.sin(me.yaw) * dx - Math.cos(me.yaw) * dz) / d; if (d < .95) continue; c.push([Math.abs(d - near) + (f < .55 ? 5 * (1 - f) : 0), s, z]) }
    c.sort((a, b) => a[0] - b[0]); const T = []; for (const p of P) { const q = c.find(q => !T.some(o => o[1] === q[1] && Math.abs(q[2] - o[2]) < .75)); if (!q) break; T.push(q); p.m.pos = [q[1] * 1.13, -q[2]]; p.m.rot = q[1] > 0 ? -90 : 90; p.moved = true } this.reseat()
  }
  /** the window nearest to where you are looking takes a blow; a second one spreads it */
  strike(all) {
    const { me, dr: d } = this; const c = []; for (const z of [-5.6, -4, -.85, .85, 4, 5.6]) for (const s of [-1, 1]) { if (s < 0 && z > 3.6 && z < 6) continue; const dx = s * 1.4 - me.x, dz = z - me.z, l = Math.hypot(dx, dz), f = (-Math.sin(me.yaw) * dx - Math.cos(me.yaw) * dz) / l; c.push([Math.abs(l - 2) + (f < .4 ? 5 * (1 - f) : 0) + (all ? d.hits.filter(h => h.w > 0 && h.x === s).length * 3 : 0), s, z]) } c.sort((a, b) => a[0] - b[0]);
    const i = d.hits.findIndex(h => h.w <= 0), q = c.find(q => !d.hits.some(h => h.w > 0 && h.x === q[1] && Math.abs(h.y - q[2]) < .9)); d.want ||= [0, 0, 0, 0]; for (let j = 0; j < 4; j++) if (d.hits[j].w > 0) d.want[j] = 1; if (i >= 0 && q) { d.hits[i].set(q[1], q[2] + (Math.random() - .5) * .3, 1.28 + Math.random() * .2, .001); d.want[i] = all ? 1 : .55; const rx = Math.cos(me.yaw) * (q[1] * 1.4 - me.x) - Math.sin(me.yaw) * (q[2] - me.z); this.snd.crack(THREE.MathUtils.clamp(rx * .6, -1, 1)) }
  }
  /** everyone the system counts in this carriage, you included. Sometimes it counts someone you cannot see */
  get count() { return this.here.length + 1 + (this.lie || 0) }
  /** walking on: whatever this carriage is, it begins now */
  cross(e) {
    if (!this.on) return; if (!this.pre) { if (this.t > 3) this.next(); return } const d = this.dr, k = this.rake.k, was = k - e; if (d.goal) return; this.kept[was] = d.save(); d.put(this.kept[k]); const w = this.ev(k), first = !this.kept[k]; this.lie = 0; this.folk.stare = false; this.feedOn = w === 'feed'; if (!this.feedOn) this.car.T.screen.map = this.ctx.screen; this.snd.hum(w === 'rooms' ? 4 : 1); this.enter = { w, e, t: this.t, z: this.me.z };
    if (w === 'out') d.wait(e); if (w === 'fog' || w === 'smear') { d.fogTo = 1; d.palm = Math.max(d.palm || 0, .05); this.pt = 2 } if (first && w === 'crack') this.crackAt = this.t + rnd(3, 6); if (first && Math.random() < .35) this.snd.knock(2, 0)
  }
  next() { if (this.n + 1 >= STAGES) return; this.n++; this.t = 0; const s = this.snd; if (this.n === 3) s.hum(1); if (this.n === 5) this.plat.load(4); if (this.n === 1) s.slow(.62); if (this.n === 4) s.slow(.44); if (this.n === 3) s.hush(true); if (this.n === 6) s.thud() }
  /** what the tubes are doing in the car drawn as row i (0 is yours); e = which side it hangs on */
  tubes(i, z, T) {
    const n = this.n, t = this.t, j = (a, b) => { const q = Math.sin(Math.floor(T * a) * 12.9898 + i * 7.1 + b) * 43758.5; return q - Math.floor(q) }; let l = 1;
    if (this.pre) {
      if (this.dk > 0) return .003; const c = i < this.rake.n ? this.rake.car[i] : this.rake.k, w = this.ev(c), dim = (1 - this.deep * .30) * (w === 'out' ? .035 : w === 'rooms' ? 1.12 : i && this.deep > .5 ? .7 : 1), buzz = l => l * (1 - .025 * Math.sin(T * 314 + i)), a = t - .9 - (this.lit.length - 1 - i) * .55, b = this.back;
      if (this.calm) return this.wait ? .9 : Math.max(.003, Math.min(1, a / 1.2, b / .8)) * dim; if (this.wait) return buzz(j(.9, 2) > .80 && j(19, 4) > .5 ? .25 : .92);
      if (a < 0) return .003; if (a < .9) return j(17, 1) > .5 ? .9 : .03; if (b < .35) return j(26, i) > .45 ? 1.05 : .12; const B = this.beats[this.bi], dread = B?.d ? Math.max(0, 1 - (B.t - t) / 2.2) : 0;
      return buzz(dim * (w === 'flick' && j(9, c) < .34 ? .10 : 1) * (dread > 0 && j(21, 5) < dread * .45 ? .45 : 1))
    }
    if (n === 0) { const a = t - .8 - i * .5; l = a < 0 ? .012 : a < 1.5 ? (j(17, 1) > .55 ? .85 : .03) : 1 } else if (n === 1) l = i ? 1 : j(1.1, 3) > .86 && j(23, 4) > .5 ? .35 : 1; else if (n === 2) l = i === 0 ? 1 : i === 1 ? (j(14, 5) > .3 ? .7 : .1) : 1; else if (n === 4) l = i ? .55 : .8; else if (n === 5) l = i === 0 ? (t < 9 ? 1 : t < 10.4 ? (j(19, 6) > .5 ? .7 : .04) : t < 20 ? .30 : .30) : t > 1.5 + i * 2 ? .010 : 1; else if (n === 6) l = t < 19 ? .010 : 2.2;
    return l * (1 - .025 * Math.sin(T * 314 + i))
  }
  update(dt, T) {
    if (this.busy) { this.bt += dt; this.fade = Math.max(0, 1 - this.bt / 1.1 + (Math.sin(this.bt * 61) > .55 ? .3 : 0) * (this.bt < 1.1)); if (this.bt > .9) this.snd.dim?.(1); if (this.bt > 3.4 && this.ready) { this.busy = false; this.fade = 1; this.open(); this.board() } return }
    if (!this.on) return; { const E = this.ctx.ev.value, r = this.rake; for (let i = 0; i < E.length; i++) { const w = i < r.n ? this.ev(r.car[i]) : ''; E[i].set(w === 'blood' || w === 'both' ? 1 : 0, w === 'sitters' ? 1 : 0, w === 'smear' || w === 'both' ? 1 : 0, w === 'rooms' ? this.creep(r.car[i], i) : 0) } }
    if (this.pre) {
      if (!this.wait) {
        this.t += dt; this.sec += dt; this.back += dt; const t = this.t; if (this.dk > 0) { this.dk -= dt; if (this.dk <= 0) this.back = 0 }
        if (this.dk <= 0) {
          const b = this.beats[this.bi]; if (b && !b.up && b.d && t > b.t - 3) { b.up = 1; if (Math.random() < .55) this.snd.rise(b.t - t) }
          if (b && t > b.t) { this.bi++; if (b.f) this.fake(b.f); else { if (b.d) { const s = this.snd, d = b.d; this.dk = b.len; this.deep = Math.min(1, this.deep + .09); s.cut(b.len); this.dr.dark(b.len, d === 'eyes' ? 5 : d === 'many' ? 16 : 0, this.me, d === 'giant', d === 'near'); if (d === 'neck') s.neck(); if (d === 'whisper') s.whisper(pick([-.9, .9])); this.off = Math.max(this.off, this.due() - this.sec) } this.does(b.l) } }
          else if (this.leaveAt && t > this.leaveAt) { this.leaveAt = 0; const g = this.here.filter(p => p.extra); if (g.length) { this.dk = .32; this.snd.cut(.32); this.dr.dark(.32, 0, this.me); for (const p of g) { p.echo = this.rake.k; delete this.rake.at[p.id] } this.reseat() } }
        }
        if (this.lie && t > this.lieAt) this.lie = 0; if (this.crackAt && t > this.crackAt) { this.crackAt = 0; this.strike(1); this.strike(1) } const d = this.dr, en = this.enter; if (en) { if (d.lurk && this.me.z * en.e > 0) { d.lurk = 0; d.eyes.visible = false; this.snd.neck() } if (this.here.length && t > en.t + 5 && !this.folk.stare) { this.folk.stare = true; this.enter = null } }
      }
      if (this.pre) { const { ctx, ride } = this; this.line(dt); ride.x += ride.v * dt; this.tm.uniforms.uX.value = ride.x % 3000; this.vh = 1; for (let i = 0; i < this.lit.length; i++) this.lit[i] = this.tubes(i, 0, T); ctx.dim.value = this.lit[0]; const d = this.dr; if (this.dk > 0) ctx.pass.value.set(this.me.z + (((d.d0 - d.dk) / 1.2 % 1) - .5) * 26, .95); else ctx.pass.value.set((ride.x % 30) - 15, .05); ctx.sync.value = 0; d.update(dt, T); this.wade = d.level / .9; this.snd.water(d.level, Math.hypot(this.me.vx, this.me.vz), d.level < d.goal);
        if (d.palm > 0 && d.palm < .85 && this.dk <= 0 && !this.wait) { this.pt = (this.pt ?? 1) - dt; if (this.pt < 0) { d.palm += .1; this.pt = d.palm < .3 ? 1.6 : .5 + Math.random() * .7; this.snd.palm(Math.random() * 2 - 1) } } return }
    }
    if (this.home) return this.arrive(dt, T); this.t += dt; const { ctx, ride, rake } = this, n = this.n, t = this.t; ride.v = 21; ride.a = 0; ride.x += ride.v * dt; this.tm.uniforms.uX.value = ride.x % 3000; this.vh = 1;
    for (let i = 0; i < this.lit.length; i++) this.lit[i] = this.tubes(i, 0, T); const L = (ride.x % 30) - 15; ctx.pass.value.set(L, n >= 5 ? (n === 6 ? .5 : .22) : .05);
    ctx.sync.value += ((n === 2 ? 1 : n >= 3 ? 2 : 0) - ctx.sync.value) * Math.min(1, dt * .8); this.wet(THREE.MathUtils.clamp(n >= 2 ? (n - 2 + Math.min(1, t / 6)) / 2 : 0, 0, 1));
    if (n === 6 && t > 21.5) { this.fade = 0; if (t > 24.5) { this.home = 1; this.t = 0; this.fade = 1; this.wet(0); this.back = 0; this.stn = { i: 4, x: ride.x + 96 }; ride.v = 12.5; this.plat.load(4); this.snd.hush(false); this.snd.hum(1) } } else if (t > HOLD[n]) this.next()
  }
  /** it does stop, in the end: Sudimara, three minutes to midnight, every lamp lit and nobody there. Then the lamps in the train go out, one car after another, and you are back at Palmerah */
  arrive(dt, T) {
    const { ride, snd, ctx } = this, q = this.stn, L = q.x - ride.x, t = this.t += dt; if (this.home === 1 && t > 1) { this.home = 2; snd.say('Sesaat lagi kereta akan tiba di Stasiun Sudimara.') }
    const vt = L > .05 ? Math.min(14, Math.max(.35, Math.sqrt(1.9 * L))) : 0; ride.a = THREE.MathUtils.clamp((vt - ride.v) / Math.max(dt, .001), -1.05, .75); ride.v += THREE.MathUtils.clamp(vt - ride.v, -3 * dt, .85 * dt); if (!vt) { ride.v = 0; if (!q.at) { q.at = t; snd.say('Anda telah tiba di Stasiun Sudimara. Periksa kembali barang bawaan Anda.') } }
    ride.x += ride.v * dt; this.tm.uniforms.uX.value = ride.x % 3000; this.tm.uniforms.uPl.value = Math.min(1, this.tm.uniforms.uPl.value + dt); this.plat.show(4, L); ctx.gl.value = 3.4 - 1.9 * this.tm.uniforms.uPl.value; this.vh = 1; ctx.pass.value.set(99, 0); ctx.sync.value = 0;
    const s = q.at ? t - q.at : 0, N = this.lit.length; for (let i = 0; i < N; i++) { const off = 11 + (N - 1 - i) * .9; this.lit[i] = s > off ? .003 : (.94 + (s > off - .5 && !this.calm ? .5 * Math.sin(T * 60 + i) : 0)) * (1 - .025 * Math.sin(T * 314 + i)) } if (s > 11 && !q.cut) { q.cut = 1; snd.thud() }
    if (s > 11 + N * .9 + 2.4) { this.fade = 0; if (s > 11 + N * .9 + 5) { this.home = 0; this.fade = 1; this.open(); this.board() } }
  }
  /** minutes and seconds past eleven by the timetable, at this point of the ride */
  due() { const t = this.t; let i = 0; while (i < 3 && t > DUE[i + 1] + 27) i++; const a = i ? DUE[i] + 27 : 0, b = DUE[i + 1] + 27; return 60 * (STOPS[i][1] - 36 + (STOPS[i + 1][1] - STOPS[i][1]) * THREE.MathUtils.clamp((t - a) / (b - a), 0, 1)) }
  /** the real stops. It halts at each of them and the doors stay shut. At yours it does not even slow down */
  line(dt) {
    const { ride, snd, plat } = this, U = this.tm.uniforms, i = this.hop + 1, t = this.t; if (!this.stn && i < STOPS.length && t > DUE[i]) { this.stn = { i, x: ride.x + 330, w: 9 }; snd.say(`Sesaat lagi kereta akan tiba di Stasiun ${STOPS[i][0]}.`) } const q = this.stn; let vt = 21; ride.a = 0;
    if (q) {
      const L = q.x - ride.x; plat.show(q.i, L); this.ctx.gl.value = 3.4 - 1.9 * U.uPl.value; U.uPl.value += ((L < 190 && L > -150 ? 1 : 0) - U.uPl.value) * Math.min(1, dt * 2);
      if (q.i < 4 && !q.go) { vt = Math.min(21, Math.max(.35, Math.sqrt(Math.max(0, 1.9 * L)))); if (L < .3) { vt = 0; if (!q.in) { q.in = 1; this.hop = q.i; this.off = (STOPS[q.i][1] - 36) * 60 - this.sec; if (q.i === 2) snd.say('Pintu tidak dibuka.', 1) } if (!this.wait) q.w -= dt; if (q.w < 0) { q.go = 1; snd.chime() } } }
      else if (q.i === 4 && L < 0 && !q.in) { q.in = 1; this.hop = 4; this.off = 21 * 60 - this.sec; snd.say('Kereta tidak berhenti di Stasiun Sudimara.', 1) }
      if (L < -185) { plat.show(-1, 0); plat.drop(q.i); plat.load(q.i + 1); this.stn = null; U.uPl.value = 0; this.ctx.gl.value = 3.4 }
    }
    ride.v += THREE.MathUtils.clamp(vt - ride.v, -3 * dt, .85 * dt); if (!vt && ride.v < .35) ride.v = 0
  }
  /** from the fourth car on, the information screen shows this carriage, live, from behind you. You are not in it. */
  cctv(fr) { const s = this.car.T.screen; if (!this.on || (this.pre ? !this.feedOn : this.n < 4)) return; if (fr % 7 === 0 || !this.fed) { this.fed = 1; const o = this.car.screen, v = o.visible, M = this.R.toneMapping; o.visible = false; const hid = []; for (const p of this.folk.list) for (const g of [p.root, p.mir, ...p.ghost]) if (g.visible) { g.visible = false; hid.push(g) } this.R.setRenderTarget(this.feed); this.R.render(this.scene, this.eye); this.R.setRenderTarget(null); o.visible = v; for (const g of hid) g.visible = true } if (s.map !== this.feed.texture) s.map = this.feed.texture }
  /** bands crawling through the picture while the tubes struggle */
  get flick() { return this.pre && !this.wait && (this.back < .35 || this.t < 4) ? .10 : .016 }
  /** runs like any clock while there are people. Afterwards it no longer moves */
  get clock() { return new Date(new Date().setHours(23, 36, Math.floor(Math.min(this.sec + this.off, 21 * 60)))) }
  get to() { return STOPS[Math.min(this.hop + 1, 4)] }
  /** words on the screens */
  get text() { if (this.home) return [this.stn?.at ? 'Tiba di' : 'Stasiun berikutnya', 'Sudimara']; const n = this.n; if (this.pre) return this.stn?.in && this.stn.i < 4 && !this.stn.go ? ['Tiba di', STOPS[this.hop][0]] : this.lie || this.t > 14 && Math.floor(this.t / 7) % 3 === 2 ? ['Penumpang di kereta ini', `${this.count} orang`] : ['Stasiun berikutnya', this.hop > 3 ? '. . .' : this.to[0]]; return n < 2 ? ['Stasiun berikutnya', 'Level 0'] : n === 2 || n === 3 ? ['Anda berada di', 'Kereta 5'] : ['Tiba di', 'Kereta 5'] }
  get led() { if (this.home) return 'STASIUN SUDIMARA   KAKI KANAN DAHULU   '; if (this.pre) return this.hop > 3 ? 'TIDAK BERHENTI   TIDAK BERHENTI   ' : `KA 1804 TUJUAN RANGKASBITUNG   BERIKUTNYA ${this.to[0].toUpperCase()}   `; return ['TIDAK MENERIMA PENUMPANG   ', 'TUJUAN TUJUAN TUJUAN TUJUAN   ', 'KERETA 5   KERETA 5   KERETA 5   ', 'MOHON TETAP DI DALAM KERETA   ', 'ANDA PENUMPANG TERAKHIR   ', 'JANGAN TERTIDUR   ', '23.57   23.57   23.57   23.57   '][this.n] }
}
