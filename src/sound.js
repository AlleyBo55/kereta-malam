import { callTake, startBed, stopBed, driveBed, scoreScene, stationVoice, take } from './recordings.js'
/** Optional phone recordings are embedded. Short sounds are computed once into buffers (struck metal, breath, unvoiced speech, glass), the train itself is live.
    layers -> out (goes dead in a power cut) ┐
    close things -> dry (heard in the dark) ─┼-> water filter -> limiter -> ceiling at -6 dBFS -> mute
    room: a short one (carriage) or a long one (empty stages) ┘ */
import { MAKE, R } from './synth.js';
import { PHONE_TAKES } from './phone-takes.js'
const rr = (a, b) => a + Math.random() * (b - a), W = () => Math.random() * 2 - 1, cl = (x, a, b) => Math.max(a, Math.min(b, x)), pk = a => a[Math.floor(Math.random() * a.length)];
/** how a space answers. small: 2.8 x 2.25 x 20 m with padded seats; big: nobody, tiles, a very long way */
const room = (c, big, lite) => { const r = c.sampleRate, len = big ? lite ? 1.5 : 2.8 : .42, b = c.createBuffer(big && lite ? 1 : 2, Math.ceil(len * r), r); for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch), n = d.length, pre = Math.floor((big ? .034 : .004) * r); let l = 0; for (let i = pre; i < n; i++) { const t = i / r, a = big ? .72 / (1 + t * 2.2) : .62 / (1 + t * 9); l += (W() - l) * Math.max(.05, a); d[i] = l * Math.exp(-t * 6.9 / (big ? len * 1.05 : .34)) * Math.min(1, (i - pre) / (r * (big ? .05 : .006))) * Math.min(1, (n - i) / (r * .03)) } if (!big) for (const [m, g] of [[2.6, .5], [4.1, -.42], [5.6, .34], [7.2, -.26], [9.8, .2], [20, .14], [38, .09]]) { const i = Math.floor(m * (ch ? 1.07 : 1) / 343 * r); d[i] += g; d[i + 1] += g * .5 } } return b };
// Keep the PA in Bahasa Indonesia, independent of browser and menu language.
// Separate the two words for speech only. The station signs use Jurangmangu.
export function nextStation(name) {
  return 'Stasiun berikutnya, ' + (name === 'Jurangmangu' ? 'Jurang Mangu' : name) + '.'
}
export function indonesianVoice(voices) {
  const available = voices.filter(v => /^(id|in)([-_]|$)/i.test(v.lang))
  return available.find(v => /damayanti/i.test(v.name)) ??
    available.find(v => v.localService && /^id[-_]ID$/i.test(v.lang)) ?? available[0]
}
export class Sound {
  constructor() {
    this.vo = this.callUntil = 0
    this.samples = Object.create(null)
    this.carEpoch = 0
    this.carSounds = new Map()
    this.mix = {music:80, voice:80}
    try {
      const saved = JSON.parse(localStorage.getItem('krl-mix'))
      for (const k of Object.keys(this.mix)) if (Number.isFinite(saved?.[k])) this.mix[k]=cl(saved[k],0,100)
    } catch {}
    this.on = true; this.auto = true; this.live = 0; this.B = {}; this.dead = 0; this.big = 0; this.lay = { ac: 1, jo: 1, ro: 1, hu: 1, ru: 1 }; this.hk = 0; this.fo = 0; this.wl = 0; this.mv = 0; this.lu = -1 }
  setMix(key,value) {
    if(!Object.hasOwn(this.mix,key) || !Number.isFinite(value)) return
    this.mix[key]=cl(value,0,100)
    this[key]?.gain.setTargetAtTime((this.mix[key]/80)**2,this.now(),.025)
    try { localStorage.setItem('krl-mix',JSON.stringify(this.mix)) } catch {}
  }
  pauseAudio() {
    if(!this.c || this.offline) return
    if(this.pa) try { speechSynthesis.pause() } catch {}
    this.c.suspend()?.catch?.(()=>{})
  }
  // Resume while the trusted event is still on the stack, before allocating
  // buffers. WebKit can also move a live context to "interrupted".
  resume() {
    const c=this.c
    if (!c || this.paused || this.offline || !this.on || globalThis.document?.hidden || c.state==='closed') return
    if (this.pa) try { if(speechSynthesis.paused) speechSynthesis.resume() } catch {}
    if (c.state !== 'running') {
      try { c.resume?.()?.catch?.(() => {}) } catch {}
    }
  }
  testSound() {
    if (!this.ok || globalThis.document?.hidden) return false
    this.resume()
    // Use the dry path so a failed tube or a scripted blackout cannot
    // silence the user's sound check.
    return !!this.play('chime', {g:.36, rev:.13, lp:4800, must:1})
  }
  /** call from a tap or click. A test may hand in an offline context */
  start(ctx) {
    if (this.c) return this.resume()
    const C = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!C && !ctx) return
    // Some browsers reject construction before a user gesture or while
    // another tab holds the audio device. A later tap can try again.
    try { this.c = ctx || new C({ latencyHint: 'interactive' }) }
    catch { return }
    const c = this.c
    this.offline = !!ctx
    this.resume()
    const t = c.currentTime, G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g }, F = (ty, f, q, to) => { const b = c.createBiquadFilter(); b.type = ty; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b };
    this.lite = !!globalThis.matchMedia?.('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700; this.max = this.lite ? 14 : 26;
    const mu = this.mute = G(0, c.destination), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .34 ? a : .34 + .155 * Math.tanh((a - .34) / .155)) } const lid = c.createWaveShaper(); lid.curve = cv; lid.connect(mu); const co = c.createDynamicsCompressor(); co.threshold.value = -10; co.knee.value = 6; co.ratio.value = 14; co.attack.value = .002; co.release.value = .16; co.connect(G(.57, lid)); if (this.on) mu.gain.setTargetAtTime(1, t, .045);
    const wf = this.wf = F('lowpass', 19000, .3, co), ear = this.ear = F('lowpass', 19000, .3, wf); this.lvl = .7; this.railLevel = G(1,ear); this.out = G(.7,this.railLevel); this.dry = G(1, wf); this.rs = G(1); const cs = c.createConvolver(); cs.buffer = room(c, 0); this.rs.connect(cs).connect(G(.55, wf)); this.rl = null; this.F = F; this.G = G; this.hd = c.createPanner(); this.hd.panningModel = 'HRTF'; // kept only so that the table of head responses is in memory before the first breath
    // Music and voice have independent controls. Keep the speaker's
    // filtered slap and the breath in the handset on the voice fader.
    this.duck = G(1,this.dry)
    this.scoreGain = G(1,this.duck)
    this.music = G((this.mix.music/80)**2,this.scoreGain)
    this.exertion = G(1,this.dry)
    this.voice = G((this.mix.voice/80)**2,this.dry)
    this.receiver = F('highpass',190,.64,F('lowpass',4700,.74,this.voice))
    // The family call keeps more of her breath than the ghost's handset.
    this.phone = F('highpass',125,.69,F('lowpass',7400,.72,this.voice))
    this.paLevel = G(1,this.voice)
    this.speaker = F('highpass',355,.78,F('lowpass',3450,.72,this.paLevel))
    const slap = c.createDelay(.15)
    slap.delayTime.value=.061
    this.speaker.connect(slap).connect(G(.19,this.paLevel))
    // the train: one noise, five resonances of the body it goes through
    const s = c.createBufferSource(); s.buffer = this.get('bed'); s.loop = true; const wh = G(1), lf = c.createOscillator(), lg = this.lg = G(0, wh.gain); lf.frequency.value = 1; lf.connect(lg); lf.start(); this.lf = lf; const band = (ty, f, q, from = s) => { const b = F(ty, f, q), g = G(0, this.out); from.connect(b).connect(g); return { F: b, G: g } }; s.connect(wh); this.rum = band('lowpass', 82, .9); this.bod = band('bandpass', 168, 1.3); this.bo2 = band('bandpass', 335, 1.7, wh); this.rol = band('bandpass', 560, .8, wh); this.hiss = band('bandpass', 2300, .5); this.ac = band('bandpass', 430, .5); s.start(0, rr(0, 3));
    const al = c.createOscillator(), ag = this.ag = G(0, this.ac.G.gain); al.frequency.value = 6.3; al.connect(ag); al.start();
    // the inverter: two sidebands around a carrier that changes gear, and the gears themselves
    const mg = this.mg = G(0, F('lowpass', 1700, .5, this.out)); this.mo = c.createOscillator(); this.mo2 = c.createOscillator(); this.gr = c.createOscillator(); this.mo.type = this.mo2.type = 'triangle'; for (const [o, g] of [[this.mo, 1], [this.mo2, .7], [this.gr, .35]]) { o.connect(G(g, mg)); o.start() }
    // Start the stationary carriage bed even before the first 3D frame.
    this.rum.G.gain.setTargetAtTime(.078,t,.08)
    this.bod.G.gain.setTargetAtTime(.069,t,.08)
    this.ac.G.gain.setTargetAtTime(.105,t,.08)
    if (ctx) return
    const wake = () => this.resume()
    for (const event of ['pointerdown','touchend','keydown','click','pageshow']) {
      addEventListener(event,wake,{passive:true,capture:true})
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return wake()
      this.pauseAudio()
    })
    try { speechSynthesis.getVoices() } catch {}
    this.warm()
  }
  /** a buffer of this sound, computed at first use; `warm` does them ahead, in a worker */
  get(n) { const [k, f] = MAKE[n], L = this.B[n] ||= [], i = Math.floor(Math.random() * k); if (L[i]) return L[i]; if (L.length && L.some(Boolean) && !this.eager) return L.find(Boolean); const d = f(), two = Array.isArray(d), b = this.c.createBuffer(two ? 2 : 1, (two ? d[0] : d).length, R); (two ? d : [d]).forEach((x, ch) => b.getChannelData(ch).set(x)); return L[i] = b }
  warm(now) {
    const Q = [], put = (n, i, d) => { const L = this.B[n] ||= []; if (L[i]) return; const b = this.c.createBuffer(1, d.length, R); b.getChannelData(0).set(d); L[i] = b }; for (const n of ['slide', 'shutter', 'vibration', 'canopy', 'clack', 'step', 'relay', 'tick', 'blow', 'ring', 'rattle', 'breath', 'whisper', 'thump', 'palm', 'crack', 'heart', 'groan', 'creak', 'chime', 'worn', 'cloth', 'drip', 'nail', 'sob', 'squeal', 'air', 'bugs', 'murmur', 'slosh', 'gush']) for (let i = 0; i < MAKE[n][0]; i++) Q.push([n, i]);
    const one = () => { const q = Q.shift(); if (q && !this.B[q[0]]?.[q[1]]) put(...q, MAKE[q[0]][1]()); return q }; if (now) { while (one()); return } const slow = () => { if (one()) setTimeout(slow, 120) };
    try { const w = new Worker(new URL('./synth.js', import.meta.url), { type: 'module' }), left = Q.length; let n = 0; w.onmessage = e => { put(...e.data); Q.splice(Q.findIndex(q => q[0] === e.data[0] && q[1] === e.data[1]), 1); if (++n === left) w.terminate() }; w.onerror = () => { w.terminate(); slow() }; for (const q of Q) w.postMessage(q) } catch { slow() }
  }
  variation(key,count) {
    const prev = this.lastSample?.[key]
    const index = prev == null ? Math.floor(Math.random()*count)
      : (prev+1+Math.floor(Math.random()*(count-1)))%count
    this.lastSample ??= {}
    this.lastSample[key]=index
    return this.samples[key+index]
  }
  /** one sound, once. at: [x right, y up, z behind] through a real head, or pan -1..1; rev: how much of the room; lp: how much wall is in between. Everything it needs is thrown away when it ends */
  play(n, { t = 0, g = .3, rate = 1, pan = 0, at, rev = .12, lp, bus = this.dry, off = 0, dur, slip, must, car, track } = {}) {
    const c = this.c; if (!c || !this.on || !must && this.live >= this.max) return; const s = c.createBufferSource(), a = c.createGain(), N = [s, a], w = Math.max(c.currentTime, t || 0); s.buffer = typeof n==='string' ? (n==='step' && this.variation('step',6) || this.get(n)) : n; s.playbackRate.value = rate; if (slip) s.playbackRate.linearRampToValueAtTime(rate * slip, w + 2.5); a.gain.value = g; let x = s; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = .4; N.push(f); x = x.connect(f) } x = x.connect(a); if (rev) { const r = c.createGain(); r.gain.value = rev; N.push(r); a.connect(r).connect(this.big ? this.far() : this.rs) }
    if (at) { const p = c.createPanner(); p.panningModel = 'HRTF'; p.rolloffFactor = 0; if (p.positionX) { p.positionX.value = at[0]; p.positionY.value = at[1]; p.positionZ.value = at[2] } else p.setPosition(...at); N.push(p); x = x.connect(p) } else if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = cl(pan, -1, 1); N.push(p); x = x.connect(p) } x.connect(bus)
    if (car) this.carSounds.set(s, a.gain)
    if (track) track.gain=a
    this.live++
    s.onended = () => {
      if (car) this.carSounds.delete(s)
      this.live--
      for (const q of N) q.disconnect()
    }
    s.start(w, off); if (dur) { a.gain.setValueAtTime(g, w + dur); a.gain.setTargetAtTime(0, w + dur, .02); s.stop(w + dur + .15) } return s
  }
  /** the long room is only built when a stage needs it */
  far() { if (!this.rl) { const c = this.c, v = c.createConvolver(); v.buffer = room(c, 1, this.lite); this.rl = this.G(1); this.rl.connect(v).connect(this.G(.8, this.wf)) } return this.rl }
  now(d = 0) { return this.c.currentTime + d }
  get ok() { return !!this.c && this.on }
  /** true while the power is out */
  get out_() { return this.c && this.c.currentTime < this.dead }
  hold(p, t) { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t) } }
  // ---------- the train
  /** one axle over a joint */
  clack(t, g, pan = 0, lp = 2600) { this.play('clack', { t, g, pan, lp, rate: rr(.94, 1.06), rev: .10, bus: this.out }) }
  hit(t, g, f, l, pan = 0) { this.play(f > 1200 ? 'tick' : 'thump', { t, g: Math.min(.4, g * .4), pan, rate: f > 1200 ? cl(f / 2900, .6, 2) : cl(f / 95, .6, 2.4), dur: l + .1, bus: this.out }) }
  over(t, g, f, l, pan = 0) { this.play(f > 1200 ? 'tick' : 'thump', { t, g: Math.min(.4, g * .4), pan, rate: f > 1200 ? cl(f / 2900, .6, 2) : cl(f / 95, .6, 2.4), dur: l + .1 }) }
  /** a flange biting in a curve, somewhere under the floor */
  squeal(pan = rr(-.5, .5), g = .035) { this.play('squeal', { g, pan, lp: 3400, rate: rr(.92, 1.08), rev: .25, bus: this.out }) }
  rattle(pan = rr(-.8, .8), g = .05) { this.play('rattle', { g, pan, rate: rr(.85, 1.2), rev: .2, bus: this.out }) }
  creak(pan = rr(-.6, .6), g = .04) { this.play('creak', { g, pan, rate: rr(.85, 1.25), rev: .2 }) }
  /** brakes let their air go */
  air(pan = -.3, g = .10) { this.play('air', { g, pan, lp: 5200, rate: rr(.9, 1.05), rev: .25, bus: this.out }) }
  /** the relay of the doors, air, and the leaves meeting. shut 0: only the relay, they try and do not open */
  door(shut = 1, pan = .6) { if (!this.ok) return; const t = this.now(); this.play('relay', { g: .16, pan, rev: .3 }); if (!shut) return this.play('relay', { t: t + .42, g: .12, pan, rate: .9, rev: .3 }); this.play('air', { t: t + .1, g: .10, pan, rev: .3 }); this.play('thump', { t: t + 1.25, g: .26, pan, rate: 1.25, rev: .35 }); this.play('relay', { t: t + 1.27, g: .14, pan, rate: .8, rev: .3 }) }
  // The platform is heard through the opening on the right. The gain and
  // filter close together as the seals meet, even if muted during the stop.
  platform(i, opening) {
    if (!this.c) return
    const c = this.c, t = this.now(), pan = .55 * Math.cos(this.headYaw || 0)
    if (this.canopy) {
      const { source, gain, filter, side } = this.canopy
      this.hold(gain.gain, t)
      gain.gain.linearRampToValueAtTime(0, t + 1.12)
      filter.frequency.exponentialRampToValueAtTime(480, t + 1.07)
      source.onended = () => { for (const node of [source, gain, filter, side]) node?.disconnect() }
      source.stop(t + 1.18)
      this.canopy = null
    }
    this.play('relay', { g: .115, pan, rev: .24, bus: this.out })
    const slide=this.samples.door
    this.play(slide || 'slide', { g: slide?.35:.18, pan, rev:.27,
      rate:slide ? (opening ? 2.78 : 2.95) : (opening ? 1.02 : .94),bus:this.out,must:1 })
    if (slide) this.play('air',{g:.082,pan,rev:.1,rate:opening ? .87 : 1.1,bus:this.out})
    if (i===0 && opening) stationVoice(this,0,.06,true)
    if (opening && i>0 && i<4 && this.approachSkipped===i) stationVoice(this,i,.12,true)
    if (!opening) {
      this.play('relay', { t: t + 1.25, g: .14, pan, rate: .85, rev: .2, bus: this.out })
      return
    }
    const source = c.createBufferSource(), gain = this.G(0, this.out)
    const filter = this.F('lowpass', [4700, 6100, 7800, 7200, 6800][i], .65)
    const side = c.createStereoPanner?.()
    source.buffer = this.samples.platform || this.get('canopy')
    source.playbackRate.value = [.95, 1.07, 1.02, .93, 1][i]
    source.loop = true
    source.connect(filter)
    if (side) { side.pan.value = pan; filter.connect(side).connect(gain) }
    else filter.connect(gain)
    gain.gain.linearRampToValueAtTime([.105, .122, .116, .128, .11][i], t + 1.05)
    if(this.samples.platform) {
      gain.gain.linearRampToValueAtTime([.45,.40,.31,.24,.27][i],t+1.06)
      source.start(t,[0,4.1,9.2,14.2,18.3][i])
    } else source.start(t, rr(0, source.buffer.duration))
    this.canopy = { source, gain, filter, side }
  }
  sceneChange(scene) { scoreScene(this,scene) }
  presence(pan=.72) {
    if(!this.ok || this.now() < (this.nearUntil || 0)) return
    this.nearUntil=this.now(1.6)
    this.focus(2.3)
    this.play(this.samples.breathing || 'whisper',{g:.27,at:[pan,.02,.19],rate:.89,rev:.026,must:true})
    this.play('cloth',{g:.13,at:[-pan,-.1,.2],rate:.66,rev:.03,must:true})
  }
  // Discard pending decodes as well as scheduled and already audible
  // cues. A door crossing must not cancel the phone, station PA or score.
  leaveCar() {
    this.carEpoch++
    if(!this.c) return
    const t=this.now()
    for(const [source, gain] of this.carSounds) {
      this.hold(gain,t)
      gain.setTargetAtTime(0,t,.016)
      source.stop(t+.09)
    }
    this.carSounds.clear()
    for(const bus of [this.paLevel,this.railLevel]) if(bus){
      this.hold(bus.gain,t)
      bus.gain.setTargetAtTime(1,t,.14)
    }
    if(this.echoParts) {
      this.echoParts=null
      if(!this.call) this.callUntil=0
    }
    this.nearUntil=0
  }
  async roomSound(key,pan=0,delay=0) {
    if(!this.ok) return false
    const t=this.now(delay), epoch=this.carEpoch
    const audio=this.samples[key] || await take(this,key)
    if(!audio || !this.ok || epoch!==this.carEpoch || this.now()>t+1.25) return false
    const settings = {
      printer:{g:.55,lp:4150,rev:.35},
      chair:{g:.48,lp:4100,rev:.36},
      alarm:{g:.13,lp:2900,rev:.21,rate:.87},
      chatter:{g:.46,lp:4800,rev:.14,dur:1.44},
      laugh:{g:.45,lp:4350,rev:.25,rate:.93}
    }
    const options=settings[key]
    if(!options) return false
    const source=this.play(audio,{t,pan,...options,must:true,car:true})
    if(key==='laugh') {
      // A second, lower laugh answers from the opposite bench.
      this.play(audio,{t:Math.max(t,this.now())+.21,pan:-pan,g:.19,rate:.82,
        lp:2870,rev:.36,car:true,must:true})
    }
    return !!source
  }
  chatter() { return this.roomSound('chatter') }
  laughter(pan=-.57) {
    this.focus(2.8)
    return this.roomSound('laugh',pan)
  }
  echo() {
    if(!this.ok || !this.mix.voice || this.paBusy || this.call || this.now()<this.callUntil) return false
    const b=this.samples.echo
    if(!b) { take(this,'echo'); return false }
    const first=this.play(b,{g:.80,pan:-.45,lp:3550,bus:this.voice,rev:0,must:true,car:true})
    if(!first) return false
    this.focus(b.duration+.175)
    this.callUntil=this.now(b.duration+.175)
    const tail=this.play(b,{t:this.now(.175),g:.092,pan:.60,lp:1560,bus:this.voice,rev:0,must:true,car:true})
    this.echoParts=[first,tail]
    const release=tail.onended
    tail.onended=()=>{
      release()
      if(this.echoParts?.[1]===tail) this.echoParts=null
    }
    return true
  }
  departure(i) {
    if(!this.ok) return
    if(this.samples.motor) this.play(this.samples.motor,{g:.27,rev:.13,rate:[1,.96,1.06,.93][i],bus:this.out})
  }
  closeWarning() {
    if(this.samples.pa && !this.paBusy && !this.call && !this.out_) stationVoice(this,5)
    else this.chime()
  }
  message() { this.play('vibration', { g: .059, pan: .14, rev: .02, lp: 980, must: 1 }) }
  update(ride, me) {
    const c = this.c; if (!c) return; const t = c.currentTime, v = ride.v, k = v / 23.5, q = this.dark && this.quiet, L = this.lay; if (me) this.feet(me, t);
    // joints: both axles of a bogie 2.3 m apart, the other bogie 13.8 m later. Louder the nearer you stand to it
    const j = Math.floor(ride.x / 12.5); if (j !== this.j) { const was = this.j; this.j = j; if (was !== undefined && v > .6 && !q && L.jo > .3 && !this.out_) { const z = me?.z ?? 0, y = me?.yaw ?? 0; for (const [b, d] of [[-6.9, 0], [6.9, 13.8]]) { const near = 1 / (1 + Math.abs(z - b) * .13), pan = cl(-Math.sin(y) * Math.sign(b - z) * -.45, -.45, .45), g = (.06 + (this.wheels?.source ? .128 : .36) * k) * near * L.jo, w = t + .01 + d / v; if (d / v < 6) for (const a of this.lite ? [0] : [0, 2.3 / v]) this.clack(w + a, g * (a ? rr(.7, .9) : rr(.85, 1)), pan, 1300 + 2200 * near) } if (this.lite) this.clack(t + .01 + 2.3 / v, (.05 + .26 * k) * .7 * L.jo); if (Math.random() < .10 * k && L.jo > .8) this.rattle(undefined, rr(.018, .05)) } }
    if (t - this.lu < .06 && t >= this.lu) return; const dt = this.lu < 0 ? 0 : t - this.lu, a = dt > .01 ? (v - (this.lv ?? v)) / dt : 0; this.lu = t; this.lv = v; this.ac_ = (this.ac_ || 0) + (a - (this.ac_ || 0)) * .25; const S = (p, x, tc = .12) => p.setTargetAtTime(x, t, tc);
    if (this.st && t>=this.st.end) this.st=null
    this.headYaw = me?.yaw || 0
    if (this.canopy?.side) S(this.canopy.side.pan, .55 * Math.cos(this.headYaw), .07)
    // layers can leave one after another, and come back slowly
    const D = this.dn; if (D) { const names = ['ac', 'jo', 'ro', 'hu', 'ru']; names.forEach((n, i) => { const off = D.t + D.d * (i + .35) / 5.4, back = D.t + D.d + D.h; L[n] = t > back ? Math.min(1, (t - back) / 1.6) : t > off ? 0 : 1 }); if (t > D.t + D.d + D.h + 1.7) { this.dn = null; for (const n of names) L[n] = 1 } }
    if(this.dark) driveBed(this,t,v)
    const w1 = .82 + .18 * Math.sin(ride.x * .043) + .10 * Math.sin(ride.x * .171 + 1), w2 = .85 + .22 * Math.sin(ride.x * .067 + 2), n = (this.dark ? (this.wheels?.source ? .61 : .88) : 1) * (this.st || t < this.fo ? .38 : 1), z = q ? 0 : 1, tc = this.st || t < this.fo ? .9 : .2;
    S(this.rum.G.gain, q ? .02 : (.078 + .66 * k ** 1.2 * w1) * L.ru * n, tc); S(this.bod.G.gain, z * (.069 + .39 * k ** 1.3 * w2) * L.ru * n, tc); S(this.bo2.G.gain, z * (.03 + .24 * k ** 1.4) * w1 * L.ro * n, tc); S(this.rol.G.gain, z * .17 * k ** 1.5 * L.ro * n, tc); S(this.rol.F.frequency, 430 + 330 * k, .3); S(this.hiss.G.gain, z * .034 * k * k * L.ro * n, tc); S(this.lf.frequency, Math.max(.2, v / 2.7), .2); S(this.lg.gain, .16 * k); const ac = z * (this.big ? .25 : 1) * L.ac; S(this.ac.G.gain, .105 * ac, .25); S(this.ag.gain, .010 * ac, .25);
    // the pulse pattern of the inverter: up with the speed, then a drop to the next one
    const fe = v * 4.6, N = v < 1.9 ? 0 : fe < 20 ? 27 : fe < 35 ? 15 : fe < 50 ? 9 : fe < 66 ? 5 : fe < 84 ? 3 : 1, f = N ? N * fe : 420, load = cl(Math.abs(this.ac_) * 1.1, 0, 1); S(this.mo.frequency, Math.max(30, f - 2 * fe * (N > 1 ? 1 : 0)), .03); S(this.mo2.frequency, f + 2 * fe, .03); S(this.gr.frequency, 31 * v + 20, .05); S(this.mg.gain, v > .3 && !q ? (.008 + .026 * load) * L.ro : 0, .15);
    this.nt && S(this.nt.gain, (this.hk * L.hu * (this.tube?.source ? .28 : this.track?.source ? .67 : 1)) * (1 + .11*Math.sin(t*.47)), .35); if (this.big && this.hs) S(this.hs.gain, this.hk > 2 ? .10 : 0, .6);
    if (!q && !this.out_) { // now and then
      if (v > 4 && Math.random() < dt * .11 * k) this.creak(); const cu = Math.sin(ride.x * .0031) * Math.sin(ride.x * .00113 + .7); if (cu > .55 && v > 5 && t > (this.sq || 0)) { this.sq = t + rr(9, 22); this.squeal(undefined, rr(.014, .034)) } if (this.dark && t > (this.tk ||= t + 5)) { this.tk = t + (Math.random() < .3 ? rr(.06, .3) : rr(3, 14)); this.play('tick', { g: rr(.012, .035) * L.hu, pan: rr(-.7, .7), rate: rr(.8, 1.1), rev: .35 }) }
    }
    if (this.wasv > .4 && v <= .4) { this.air(); this.halt = t } else if (this.wasv <= .4 && v > .4) { this.air(.3, .06); this.halt = 0 } this.wasv = v; this.place(t, v); this.dark && this.lone(t, v)
  }
  /** a platform at night, heard from inside. In the last train the insects stop too soon */
  place(t, v) { const on = v < 2 && !this.quiet && !this.big && !(this.dark && this.halt && t > this.halt + 5.2); if (on && !this.am) { const c = this.c, s = c.createBufferSource(), g = this.G(0, this.out); s.buffer = this.get('bugs'); s.loop = true; const f = this.F('lowpass', 5200, .4); s.connect(f).connect(g); const r = this.G(.5); g.connect(r).connect(this.far()); s.start(); this.am = { s, g, f, r } } const A = this.am; if (!A) return; A.g.gain.setTargetAtTime(on ? .004 * (1 - v / 2.2) : 0, t, on ? .7 : .012); if (!on) { A.s.onended = () => { for (const n of [A.g, A.f, A.r]) n.disconnect() }; A.s.stop(t + .3); this.am = null } }
  /** your own shoes; and, when `stalk` is on, a second pair behind you that is never quite in step and always takes one more */
  feet(me,t) {
    const n=me.footfall ?? Math.floor((me.step || 0)/Math.PI)
    const speed=this.mv=Math.hypot(me.vx || 0,me.vz || 0)
    if(n===this.fn) return
    const first=this.fn===undefined
    this.fn=n
    if(first || speed<.15) return
    const pan=me.plantedSide ? me.plantedSide*.14 : (n%2 ? .14 : -.14)
    if(me.onPlatform)return this.play('step',{g:.32,rate:rr(.9,1.03),pan,lp:6100,rev:.085,must:true})
    if(this.wl>.06) return this.play('slosh',{
      g:cl(.21+.15*speed,.23,.48),pan,rate:rr(.85,1.15),rev:.22,must:true
    })
    this.play('step',{g:cl(.15+.11*speed,.17,.39),pan,rate:rr(.95,1.08),rev:.16,must:true})
    const s=this.st
    if(!s) return
    if(t>s.end) { this.st=null; return }
    s.d=Math.max(1.1,s.d*.93)
    this.play('step',{t:t+rr(.36,.44),g:.36/(.7+s.d),at:[pan,-.9,s.d],
      rate:rr(.86,.92),lp:4200-s.d*420,rev:.10+s.d*.05,must:true,car:true})
  }
  /** the train steps back for a while, so that something small can be heard */
  focus(sec) { if (this.c) this.fo = Math.max(this.fo,this.now(sec)) }
  /** steps behind you for so many seconds. They stop when you stop, one too late */
  stalk(sec = 18, d = 5) { if (this.c) this.st = sec ? { end: this.now(sec), d } : null }
  // ---------- signals and voices
  chime() { this.play('chime', { g: .18, rev: .35, lp: 4200, bus: this.out, must: 1 }) }
  slow(k) { this.play('worn', { g: .16, rate: k, slip: .93, rev: .8, lp: 2600, must: 1 }) }
  get paBusy() { return this.ok && this.now() < (this.paUntil || 0) }
  async sister(s) {
    if (!this.ok || document.hidden || !s) return
    this.hushVoice()
    const id = this.vo, started = this.now()
    this.callUntil=this.now(4.6)
    const current = () => this.ok && id === this.vo && this.now()-started < 1.4
    if (globalThis.__krlAudio?.sister && await callTake(this,s,current)) return
    if (!current()) return
    if (Object.prototype.hasOwnProperty.call(PHONE_TAKES,s)) {
      try {
        const bytes = Uint8Array.from(atob(PHONE_TAKES[s]), c => c.charCodeAt(0))
        const buffer = await this.c.decodeAudioData(bytes.buffer)
        if (!current()) return
        const source = this.c.createBufferSource()
        source.buffer = buffer
        source.connect(this.voice)
        source.onended = () => {
          source.disconnect()
          if (this.call === source) this.call = null
        }
        source.start()
        this.call = source
        this.focus(buffer.duration)
        return
      } catch { /* Use the same connection cue as a missing take. */ }
    }
    if (!current()) return
    // Keep the dialogue in the caption when the line has no recording.
    // Handset noise is deliberately brief so it never masks a puzzle cue.
    const cue = this.play('connection',{g:.118,pan:.14,rev:0,must:1,bus:this.voice})
    if (cue) {
      this.call = cue
      const release = cue.onended
      cue.onended = () => {
        release()
        if (this.call === cue) this.call = null
      }
    }
  }
  brake() {
    if(this.ok && this.samples.brake) this.play(this.samples.brake,{g:.37,pan:-.17,rev:.14,rate:1.035,bus:this.out})
  }
  say(s, slow) {
    if (!this.ok) return
    const i=['Palmerah','Kebayoran','Pondok Ranji','Jurang Mangu','Sudimara'].findIndex(name=>s.includes(name))
    const approach=s.startsWith('Stasiun berikutnya')
    if(approach) this.brake()
    if(i>=0 && !slow && globalThis.__krlAudio?.pa) {
      if(approach && this.callUntil>this.now(1.5)) { this.approachSkipped=i; return }
      if (approach) this.chime()
      stationVoice(this,i,approach?.95:.24,!approach)
      return
    }
    if (this.call || this.callUntil>this.now() || !this.mix.voice) return
    slow ? this.slow(.62) : this.chime()
    this.hushVoice()
    this.paUntil = this.now(slow ? 7 : 5)
    const id = this.vo
    setTimeout(() => {
      if (this.paused || !this.on || id !== this.vo || this.out_ || document.hidden) return
      try {
        const voice = indonesianVoice(speechSynthesis.getVoices())
        const line = new SpeechSynthesisUtterance(s)
        line.lang = 'id-ID'
        // Some mobile engines expose voices only through language negotiation.
        if (voice) line.voice = voice
        line.rate = slow ? .76 : .925
        line.pitch = 1
        line.volume = (this.mix.voice / 100)**2
        this.focus(4.1)
        this.pa = line
        line.onend = line.onerror = () => { if (this.pa === line) this.pa = null }
        speechSynthesis.speak(line)
      } catch { /* The LCD still shows every stop on browsers without speech. */ }
    }, slow ? 2050 : 840)
  }
  hushVoice() {
    this.vo = (this.vo || 0) + 1
    try { this.call?.stop?.() } catch { }
    for(const source of this.announcements || []) source.stop()
    this.announcements?.clear()
    for(const source of this.echoParts || []) source.stop()
    this.echoParts=null
    this.announcement = this.call = this.pa = null
    this.paUntil = this.callUntil = 0
    if(this.duck) {
      this.hold(this.duck.gain,this.now())
      this.duck.gain.setTargetAtTime(1,this.now(),.21)
    }
    try { speechSynthesis.cancel() } catch { }
  }
  /** an announcement in another carriage. You can hear that it is language, and nothing else */
  murmur(pan = .3, k = 1, g = .045) { this.focus(7); this.play('murmur', { g, pan, rate: k, lp: 1500, rev: .6 }) }
  // ---------- the dark
  /** the power goes: a contactor drops, everything stops, also a voice in the middle of a word, and for a moment there is nothing at all */
  cut(d) { if (!this.ok) return; const t = this.now(), g = this.out.gain, e = Math.max(this.dead, t + d); this.play('relay', { g: .42, rate: .82, rev: .30, must: 1 }); this.play('thump', { t: t + .004, g: .20, rate: .9, rev: .2 }); if (d > .6) this.hushVoice(); this.dead = e; this.hold(g, t); g.setTargetAtTime(0, t + .02, .022); g.setTargetAtTime(this.lvl, e, .03); if (this.dn) this.dn.d = Math.min(this.dn.d, t - this.dn.t), this.dn.h = Math.max(0, e - t); this.play('relay', { t: e, g: .17, rev: .3, must: 1 }); for (const k of [.01, .08, .20]) this.play('tick', { t: e + k, g: rr(.05, .10), pan: rr(-.6, .6), rev: .4 }) }
  /** every layer of the ride leaves, one after another, over d seconds; what is left is only you. hold: how long it stays empty */
  drain(d = 4, hold = 2) { if (this.c) this.dn = { t: this.now(), d, h: hold } }
  /** pressure that builds while the ride falls silent under it, until it is taken away */
  rise(d) { if (!this.ok) return; const c = this.c, t = c.currentTime, G = this.G(0, this.dry), e = t + d; this.drain(d, .5); G.gain.setValueAtTime(.0001, t); G.gain.exponentialRampToValueAtTime(.17, e - .02); G.gain.setTargetAtTime(0, e - .02, .012); const N = [G]; for (const [f, a, ty] of [[41, .5, 'sine'], [43.6, .5, 'sine'], [87, .22, 'triangle'], [131.5, .07, 'triangle']]) { const o = c.createOscillator(), g = this.G(a, G); o.type = ty; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.07, e); o.connect(g); o.start(t); o.stop(e + .1); N.push(o, g); o.onended = () => { o.disconnect(); g.disconnect(); if (f === 41) G.disconnect() } } }
  /** the moment you see it. No music: a blow to the chest, then your ears close and you hear your own blood. If the light is still out it waits for the light */
  sting(g = 1) { if (!this.ok) return; const t = Math.max(this.now(), this.dead) + .05, f = this.ear.frequency; g = Math.min(1.25, g); this.play('blow', { t, g: (this.lite ? .40 : .62) * g, rev: .15, must: 1 }); this.play('thump', { t, g: (this.lite ? .6 : .26) * g, rate: 2.1, rev: .3, must: 1 }); /* the part a phone can play */ this.play('ring', { t: t + .05, g: .030 * g, rev: 0, must: 1 }); this.hold(f, t); f.setTargetAtTime(320, t, .03); f.setTargetAtTime(19000, t + 1.5 + g * .7, .9); for (let i = 0; i < 4; i++) this.play('heart', { t: t + .62 + i * (.56 + i * .05), g: .30 * g * (1 - i * .2), rev: 0 }) }
  heart(n = 4, g = .22, bpm = 104) { if (this.ok) for (let i = 0; i < n; i++) this.play('heart', { t: this.now(i * 60 / bpm), g, rev: 0, must: true, car: true }) }
  /** right behind you, wherever you look */
  breath(n = 5) { if (!this.ok) return; this.focus(n * 3.2); const t = this.now(); for (let i = 0; i < n; i++) this.play('breath', { t: t + i * 3.45 - i * i * .1, g: .10 + i * .022, at: [i % 2 ? -.18 : .22, .02, .5], rate: rr(.93, 1.03), rev: .05, must: 1 }) }
  /** in the dark: cloth, then a breath at your neck */
  neck() { if (!this.ok) return; const t = this.now(); this.play('cloth', { t: t + .15, g: .07, at: [.4, 0, .4], rev: 0 }); this.play('breath', { t: t + .5, g: .30, at: [.35, -.05, .35], rate: 1.05, rev: 0, must: 1 }) }
  /** a voice with no voice in it, at one ear */
  whisper(pan = .9, g = .20) { this.focus(4.5); if (this.ok) this.play('whisper', { t: this.now(.4), g, at: [Math.sign(pan) || 1, 0, .35], rate: rr(.94, 1.04), rev: .03, must: 1 }) }
  cloth(pan = 1, g = .08) { this.play('cloth', { g, at: [Math.sign(pan) || 1, 0, .25], rate: rr(.85, 1.1), rev: 0 }) }
  /** two steps, k 0 far, 1, 2 close */
  step(k) { if (!this.ok) return; const t = this.now(); for (const [i, d] of [0, .52].entries()) this.play('step', { t: t + d, g: [.16, .27, .42][k] * (i ? .85 : 1), at: [i ? .12 : -.12, -.6, -1], rate: rr(.84, .9), lp: [1400, 2800, 7000][k], rev: [.55, .35, .15][k], must: true, car: true }) }
  // ---------- glass, steel, water
  /** a pane giving way: one hard tick, then splinters running */
  crack(pan = .4, g = 1) { this.play('crack', { g: .40 * g, pan, rate: rr(.92, 1.06), rev: .25, must: 1 }) }
  /** a flat palm on the outside of the glass */
  palm(pan) { this.play('palm', { g: .30, pan, rate: rr(.9, 1.08), rev: .25 }) }
  /** a fingernail: three taps, then drawn down the pane */
  nail(pan = .7, g = .09) { this.focus(3.5); this.play('nail', { g, pan, rate: rr(.9, 1.05), rev: .2 }) }
  /** someone, or something loose, in the next carriage */
  knock(n=3,pan=.7) {
    if(!this.ok)return
    const t=this.now()
    this.focus(.62*n+.3)
    for(let i=0;i<n;i++) {
      const tap=this.variation('knock',3)
      this.play(tap || 'thump',{t:t+.62*i,g:tap?.44:.36,pan,lp:tap?4900:900,
        rate:rr(.94,1.03),rev:.26,must:true})
    }
  }
  /** steel complaining somewhere under the floor */
  groan(pan = -.5) { this.play('groan', { t: this.c ? this.now(this.out_ ? .5 : 0) : 0, g: .20, pan, rate: rr(.85, 1.1), lp: 1500, rev: .45 }) }
  thud() { this.play('blow', { g: .42, rate: .8, rev: .9, must: 1 }); this.play('thump', { g: .30, rate: .7, rev: .9 }) }
  /** somebody crying in the next carriage, so quiet that you stop to listen */
  sob(pan = .6, g = .045) { this.focus(7); this.play('sob', { g, pan, lp: 850, rate: rr(.95, 1.03), rev: .7 }) }
  drip(n = 1, pan = 0) { if (this.ok) { let t = this.now(); for (let i = 0; i < n; i++) { this.play('drip', { t, g: rr(.05, .10), pan: cl(pan + rr(-.3, .3), -1, 1), rate: rr(.85, 1.15), rev: .7, car: true }); t += rr(.5, 1.9) } } }
  /** water: a roar where it comes in, then the slosh as you move. The higher it stands, the more it closes your ears */
  water(l, v, on) {
    const c = this.c; if (!c) return; this.wl = l; this.mv = v; const t = c.currentTime; if (!this.wa) { if (l <= 0) return; const k = (n, ty, f, q) => { const s = c.createBufferSource(), F = this.F(ty, f, q), G = this.G(0, this.dry); s.buffer = this.get(n); s.loop = true; s.connect(F).connect(G); s.start(0, rr(0, 2)); return { s, F, G } }; this.wa = { in: k('gush', 'lowpass', 5000, .4), sl: k('bed', 'bandpass', 400, 1) } }
    const w = this.wa; if (l <= 0) { for (const q of [w.in, w.sl]) { q.G.gain.setTargetAtTime(0, t, .1); q.s.onended = () => { q.F.disconnect(); q.G.disconnect() }; q.s.stop(t + .8) } this.wa = null; this.wf.frequency.setTargetAtTime(19000, t, .3); this.wf.Q.setTargetAtTime(.3, t, .3); return } if (t - (this.wt || -1) < .06 && t >= this.wt) return; this.wt = t;
    const p = cl(l / 1.15, 0, 1); w.in.G.gain.setTargetAtTime(on ? .24 - .06 * p : 0, t, .4); w.in.F.frequency.setTargetAtTime(5200 * (1 - p) ** 1.5 + 650, t, .5); w.sl.G.gain.setTargetAtTime(Math.min(.24, .02 + .05 * p + v * .11) * (.6 + .4 * Math.sin(t * 2.3)), t, .15); w.sl.F.frequency.setTargetAtTime(300 + v * 160 + 60 * Math.sin(t * 1.1), t, .2); this.sink || this.wf.frequency.setTargetAtTime(19000 * Math.exp(-p * p * 2.6), t, .4); if (Math.random() < .03 * (1 - p)) this.drip(1, rr(-.8, .8)) }
  /** head under: only pressure, bubbles and your heart */
  under(on = true) { if (!this.c) return; const t = this.now(); this.sink = on; this.wf.frequency.setTargetAtTime(on ? 340 : 19000, t, on ? .06 : .25); this.wf.Q.setTargetAtTime(on ? 1.6 : .3, t, .1); if (on) { this.play('slosh', { g: .3, rate: .6, rev: .3 }); this.heart(6, .34, 88) } }
  // ---------- which kind of night it is
  /** the last train: tubes hum, and two tones at 41 and 43 Hz that never settle against each other */
  night(on) { if (!this.c) return; const c = this.c, t = c.currentTime; this.dark = on; this.quiet = false; this.dn = this.st = null; this.fo = 0; for (const k in this.lay) this.lay[k] = 1; this.lone_ = t + rr(26, 45); this.big = 0; this.hk = on ? 1 : 0;
    if (on) startBed(this)
    else { this.leaveCar(); stopBed(this) }
    if (on && !this.nt) { const G = this.nt = this.G(0, this.dry), im = new Float32Array([0, 0, 1, 0, .55, 0, .34, 0, .16, 0, .20, 0, .11, 0, .13, 0, .05, 0, .07]), o = c.createOscillator(), b = this.G(.029, G); o.setPeriodicWave(c.createPeriodicWave(new Float32Array(im.length), im, { disableNormalization: true })); o.frequency.value = 50; o.connect(b); o.start(); this.hs = this.G(0); G.connect(this.hs); this.lo = this.G(0, this.dry); this.no = [o]; for (const f of [41, 43.3]) { const s = c.createOscillator(); s.frequency.value = f; s.connect(this.lo); s.start(); this.no.push(s) } } if (!on && this.nt) { const { nt, hs, lo } = this; for (const g of [nt, lo]) g.gain.setTargetAtTime(0, t, .3); this.no[0].onended = () => { for (const n of [nt, hs, lo]) n.disconnect() }; for (const o of this.no) o.stop(t + 2); this.nt = this.hs = this.lo = null }
    this.lo?.gain.setTargetAtTime(.031, t, .65); this.nt?.gain.setTargetAtTime(1, t, .14); this.lvl = .7; if (!this.out_) this.out.gain.setTargetAtTime(.7, t, .8) }
  /** tubes humming far too loud, the only sound in the yellow rooms (4); 1 is a normal carriage */
  hum(k) { if (!this.c) return; this.hk = k; this.big = k > 2 ? 1 : 0; if (this.big && this.hs && !this.hs.w) { this.hs.w = 1; this.hs.connect(this.far()) } this.hs && !this.big && this.hs.gain.setTargetAtTime(0, this.now(), .3); this.lo?.gain.setTargetAtTime(k > 2 ? .05 : .031, this.now(), 2) }
  /** the empty carriages: the train makes no sound any more, and every other sound comes back from very far */
  hush(q) { this.quiet = q; this.big = q ? 1 : 0; if (this.c && q) this.far() }
  dim() { this.hushVoice(); if (this.nt) this.night(false); if (this.ok) { this.lvl = .05; if (!this.out_) this.out.gain.setTargetAtTime(.05, this.c.currentTime, .5) } }
  /** small things nobody asked for, at the edge of hearing. auto = false leaves them to the director */
  lone(t, v) { if (!this.auto || this.out_ || t < this.lone_) return; this.lone_ = t + rr(28, 62); const p = pk([-1, 1]) * rr(.5, .9); pk([() => this.stalk(rr(12, 20)), () => this.stalk(rr(12, 20)), () => this.sob(p), () => this.nail(p, .05), () => this.drip(4, p), () => this.murmur(p, rr(.7, .9), .03), () => this.cloth(p, .05), () => this.breath(2), () => this.drain(5, 3)])() }
  toggle() { this.on = !this.on; if (this.c) { const g = this.mute.gain, t = this.c.currentTime; this.hold(g, t); g.setTargetAtTime(this.on ? 1 : 0, t, this.on ? .08 : .006); if (this.on) this.resume() } if (!this.on) this.hushVoice(); return this.on }
}
