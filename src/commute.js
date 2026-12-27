import { fracture } from './fracture.js'
import { DOORS } from './carriage.js'
import { PITCH } from './train.js'
import { encounter, loadPacket, resetEncounter } from './encounter.js'
import { warmCrowd, crowd } from './crowd.js'
import { prepareWreckage, wreckage } from './wreckage.js'
import { updatePocong } from './pocong.js'
import { prepareSteps } from './footprints.js'
import { footprints } from './trail.js'
import { drain, surge } from './surge.js'
import { shock } from './panic.js'
import { prepare, prepareFinale } from './recordings.js'
import { walkingShadow } from './walking-shadow.js'
import { halfAsleep } from './sleep.js'
import { MathUtils, Vector4 } from 'three'
import { Night, STOPS } from './night.js'
import { nextStation } from './sound.js'
import { makePuzzle } from './puzzles.js'
import { startRankedRun } from './ranked-run.js'
import { advancesCar, scoreFor } from './score.js'

// Timetable time is separate from the time Kai spends inside a carriage.
// The route can hang between two stations, but it never runs backwards.
export const TIMES = STOPS.map(([, minute]) => 60 * (minute - STOPS[0][1]))
export const SHORT = [0, 26, 54, 82, 110]
export const DWELL = 6
export const GATES = [3, 5, 6, 7]
// Let the platform arrive as soon as the preceding story beat is seen.
// Puzzle gates control scoring separately from the physical station stops.
export const RELEASE = [1, 3, 5, 7]
export const COUNT = GATES.at(-1)
export { DOORS }
const { smoothstep } = MathUtils
export const closestDoor = z => DOORS.reduce((a, b) => Math.abs(z - a) <= Math.abs(z - b) ? a : b)
const dwell = i => i === 0 ? 4 : DWELL
export function limitTime(t, cleared) {
  const i = RELEASE.findIndex(goal => cleared < goal)
  return i < 0 ? t : Math.min(t, (SHORT[i] + dwell(i) + SHORT[i + 1]) / 2)
}

export function journey(t) {
  let i = 0
  while (i < 4 && t >= SHORT[i + 1]) i++
  const at = t - SHORT[i], hold = dwell(i)
  if (i === 4 || at < hold) return { i, at, parked:true, progress:i, seconds:TIMES[i] + (i === 4 ? 0 : at), v:0, a:0, platform:i, L:0 }
  const duration = SHORT[i + 1] - SHORT[i] - hold, u = at - hold, left = duration - u
  const ramp = Math.min(20, duration * .4)
  const vmax = 25
  const distance = (duration - ramp) * vmax
  const x = u < ramp ? .5 * u * u / ramp * vmax :
    left < ramp ? distance - .5 * left * left / ramp * vmax : (u - .5 * ramp) * vmax
  const from = x < distance / 2
  return { i, at, parked:false, left, u, duration, platform:from ? i : i + 1,
    L:from ? -x : distance - x, progress:i + x / distance,
    seconds:TIMES[i] + hold + (TIMES[i + 1] - TIMES[i] - hold) * u / duration,
    v:vmax * Math.min(1, u / ramp, left / ramp), a:vmax / ramp * (u < ramp ? 1 : left < ramp ? -1 : 0) }
}

export const SIGNS = {
  quiet: 'Four passengers disappeared.',
  shadow: 'She was waiting by the doors.',
  blood: 'A trail of blood crossed the aisle.',
  rooms: 'Every desk at Pulang was empty.',
  flood: 'Water rose above the seats.',
  glass: 'The windows iced over and split.',
  blackout: 'The aisle stretched under the red lights.',
  crowd: 'Every passenger had the same smile.',
  eyes: 'There were eyes in every window.'
}
// The handoff leads directly into the route puzzle. Sounds, crowd size
// and lamp failures vary independently of the narrative order.
export function deal() {
  return ['quiet','flood','shadow','glass','blood','crowd','rooms']
}
export const PREVIEWS = ['palmerah','kebayoran','pondokranji','jurangmangu','sudimara', ...Object.keys(SIGNS), 'javascript']

export class Commute extends Night {
  constructor(options) {
    super({...options, environmentOnly:true})
    this.ctx.dream ??= {value:new Vector4()}
    this.ctx.tunnel ??= {value:new Vector4()}
    this.snd.auto = false
  }
  get previewStop() { return PREVIEWS.slice(0,5).indexOf(this.preview) }
  async load() {
    await Promise.all([super.load(), this.dr.ready, loadPacket(this.scene).then(m=>this.packet=m), this.previewStop > 0 && this.plat.load(this.previewStop),
      this.preview==='rooms' && this.plat.load(3)])
    prepareWreckage(this)
    warmCrowd(this)
  }
  open() {
    this.swap(true)
    this.entryLight = null
    this.ctx.pass.value.set(99,0)
    this.pre = this.wait = true
    this.rake.empty = false
    this.rake.loop = true
    this.rake.at = { a01:4, c04:4, c03:4, s08:4 }
    this.num = 1
    this.home = this.exitStarted = 0
    this.officeExit=null
    this.off = this.sec = this.t = this.ride.v = this.ride.a = 0
    this.vh = 1
    this.state = journey(0)
    this.stn = { i:0, in:1 }
    this.tm.uniforms.uPl.value = 1
    this.car.doors.set(1, 1)
    this.flags = new Set()
    this.elapsed = this.cleared = this.mistakes = this.round = 0
    this.cards = deal()
    prepareSteps(this)
    this.ranked=null
    this.garpit = {given:false, kept:false, elapsed:0}
    this.gift = {collected:this.preview==='shadow', given:false, kept:false}
    this.entry = -1
    const i = this.previewStop
    if (i >= 0) {
      this.cleared = GATES[i-1] || 0
      this.t = SHORT[i] + 2
      this.hop = -1
      Object.assign(this.me, {x:0,z:7.23,yaw:-Math.PI/2,ty:-Math.PI/2,pit:-.12,tp:-.12})
    } else if (this.preview === 'javascript') {
      this.t = 15
      this.cleared = 5
      this.me.z = 9.5
    } else if (this.preview) {
      this.t = this.preview==='rooms'?SHORT[3]+DWELL+2:15
      this.cleared=Math.max(0,this.cards.indexOf(this.preview))
      this.cards[this.cleared]=this.preview
      this.me.z = this.preview==='rooms'?9.92:6.4
      this.me.pit = this.me.tp = -.15
    }
    this.solved = GATES.slice(0,3).filter(goal => this.cleared >= goal).length
    this.puzzle = this.preview === 'javascript' ? makePuzzle(this.cleared) : null
    if (this.puzzle) this.solved--
    this.first = this.t
    this.beginCar()
    this.update(0,0)
  }
  board() {
    super.board()
    this.ranked ??= startRankedRun(this)
    this.t = this.first
    this.resumeScene()
    if (this.previewStop <= 0 && this.preview!=='rooms') this.plat.load(1)
  }
  resumeScene() {
    prepare(this.snd,this.num)
    if (!this.preview && !this.round) this.snd.message()
    if(this.complete) {
      // A direct Sudimara preview and a late sound unlock both skip the office.
      prepareFinale(this.snd)
      this.snd.sceneChange(this.me.onPlatform?'platform':'threshold')
    } else if(this.started) this.soundEffect()
    if (this.state.parked) this.snd.platform(this.state.i,true)
    if (this.previewStop > 0) this.snd.say(nextStation(STOPS[this.previewStop][0]))
  }
  get clock() { return new Date(new Date().setHours(23, 36, Math.floor(this.state.seconds), 0)) }
  get label() { return 'Car ' + this.num + ' of ' + COUNT }
  get progress() { return this.state.progress }
  get emptyCount() {
    if (!this.crowd?.vanished || this.kind !== 'crowd') return 0
    return this.glassTime < 1.8 ? 1 : 2
  }
  get text() {
    const p = this.state
    if (this.rewind) return ['Now at', 'Sudimara']
    if (this.kind === 'blackout' && this.started) return ['Distance to next car', '20 metres']
    if (p.parked) return ['Now at', STOPS[p.i][0]]
    return ['Next stop', STOPS[p.i+1][0]]
  }
  get led() { return 'KA 1804   TO RANGKASBITUNG   ' + this.text.join('   ').toUpperCase() + '    ' }
  get flick() { return 0 }
  get complete() { return this.cleared >= COUNT }
  // The next car is visible through the gangway before Train.cross swaps
  // the two lighting slots. Let its warmer tubes come into view gradually.
  get floodDoor() {
    const f=this.floodExit
    return !f || f.crossed ? 0 : smoothstep(this.me.z*f.dir,6.58,9.55)*smoothstep(f.progress,.42,.88)
  }
  get seconds() { return this.ranked?.seconds ?? Math.min(86400, Math.max(1, Math.ceil(this.elapsed))) }
  get score() { return scoreFor(this.mistakes, this.seconds, this.cleared, this.solved, this.gift.given, this.garpit?.given) }
  once(id, fn) {
    if (!this.flags.has(id)) { this.flags.add(id); fn() }
  }
  beginCar() {
    const {dr, rake} = this
    this.floodExit = null
    this.ctx.dream.value.set(0,0,0,0)
    this.kind = this.cards[this.cleared] || 'quiet'
    if(this.kind==='flood' && this.gift.collected) this.gift.foundAt=-10
    this.num=Math.min(COUNT,this.cleared+1)
    if(!this.wait || this.preview) prepare(this.snd,this.num)
    if(this.kind==='rooms'){
      // Sudimara must also be present on a direct preview or a fast run.
      this.preparePlatform()
      prepareFinale(this.snd)
      const yaw=this.entry<0?0:Math.PI
      Object.assign(this.me,{x:0,vx:0,vz:0,wy:0,wp:0,ty:yaw,yaw,pit:-.135,tp:-.135})
    }
    this.kindIndex = Object.keys(SIGNS).indexOf(this.kind)
    this.age = 0
    this.glassTime = 0
    this.shock = null
    this.scareAge = 0
    this.inspected = false
    this.entranceBlocked = false
    this.started = false
    this.outageAt = 1.3 + Math.random()*1.25
    this.quietSteps = 0
    this.wasWalking = false
    this.echoed = false
    resetEncounter(this)
    wreckage(this)
    updatePocong(this,0)
    fracture(this,0)
    this.snd.leaveCar?.()
    if(this.puzzle) this.snd.sceneChange('puzzle')
    crowd(this,0)
    walkingShadow(this,0)
    this.person = null
    this.wade = 0
    dr.clear()
    this.ctx.ev.value[0].set(0,0,0,0)
    this.ctx.tunnel.value.set(0,0,0,0)
    dr.me = this.me
    this.snd.water(0,0,false)
    this.snd.hush(false)
    this.snd.hum(1)
    this.snd.stalk(this.mistakes ? Math.min(18,5+this.mistakes*2) : 0, Math.max(1,5-this.mistakes))
    this.wet(0)
    // The same number over every gangway. Neighbour cars are always empty.
    rake.empty = !!(this.round || this.preview)
    this.reseat()
    // The office preview starts at the same instant as solving the clock.
    if (this.preview && this.previewStop < 0 && !this.round && !this.puzzle && this.kind!=='rooms') {
      this.age = 6
      this.startEffect()
      if (this.kind === 'flood') this.me.z = 8.35
    }
  }
  answer(value) {
    const p = this.puzzle
    if (!p || !p.choices.includes(value)) return false
    p.input.push(value)
    if (p.input.length < p.answer.length) return false
    this.ranked?.answer(p)
    if (!p.answer.every((v,i) => v === p.input[i])) {
      p.input.length = 0
      p.errors++
      this.mistakes = Math.min(999, this.mistakes + 1)
      this.snd.play('relay', { g:.18, rate:.63 })
      return false
    }
    this.puzzle = null
    this.solved++
    if(p.id==='clock') this.snd.roomSound('printer',-.26)
    this.snd.clack(0,.24)
    return true
  }
  // Train.cross wraps the physical carriage before calling cross(). Stop
  // at the entrance *before* that wrap so backing up can't reset the scene.
  // Once inspected, both the wrong-door retry and car five's exits are live.
  constrainEntrance() {
    const distance = PITCH / 2 + this.me.z * this.entry
    if (this.inspected || this.complete || this.kind === 'rooms' || distance > .45) {
      this.entranceBlocked = false
    } else if (distance <= 0) {
      this.me.z = -this.entry * (PITCH / 2 - .01)
      this.me.vz = 0
      this.entranceBlocked = true
    }
  }
  cross(direction) {
    if (this.complete || this.wait || this.puzzle) return
    const back = direction !== this.entry
    const leavingFlood = !back && this.inspected && this.kind==='flood' && this.floodExit
    if (this.inspected) {
      this.ranked?.cross(this,back)
      const ok = advancesCar(this.num,back)
      this.verdict = { ok, kind:this.kind, back, id:++this.round }
      if (ok) {
        this.cleared++
        this.puzzle = makePuzzle(this.cleared,this.ranked?.question)
        this.snd.clack(0,.23)
        if (this.complete) this.snd.chime()
      } else {
        this.mistakes = Math.min(999, this.mistakes + 1)
        this.snd.knock(2,-.6)
        // A wrong gangway returns to the same event with the same inventory.
      }
    }
    this.entry = direction
    // Train.cross moves the adjacent carriage into slot 0 before the next
    // update. Carry its light through that frame and any puzzle pause.
    if (!this.complete) {
      this.entryLight = {level:this.lit[1],fade:this.fade,outage:this.ctx.outage?.value.x}
      this.ctx.dim.value = this.lit[0] = this.lit[1]
    }
    this.beginCar()
    if (leavingFlood) {
      this.floodExit = Object.assign(leavingFlood, {
        dir:direction, progress:1, depth:0, surge:0, stepping:1, crossed:true, after:0
      })
    }
  }
  async preparePlatform() {
    this.platformPending=true
    try {
      // Stations.load shares the in-flight request and clears a failed entry.
      if(!await this.plat.load(4)) await this.plat.load(4)
    } finally {
      this.platformPending=false
    }
  }
  stop(p) {
    const { i, at } = p, remain = dwell(i) - at, last = i === 4
    if (i !== this.hop) {
      this.hop = i
      this.stn = { i, in:1, at:this.t }
      this.home = last ? 1 : 0
      // The accelerated office exit can skip the usual release distance.
      if(i>0)this.once('free'+(i-1),()=>this.plat.drop(i-1))
      if (!this.wait) this.snd.platform(i, true)
      if (!last) this.plat.load(i + 1)
      if (last) {
        this.snd.hush(false)
        this.snd.say('Stasiun Sudimara. Hati-hati melangkah.')
      }
    }
    if (this.exitStarted) return
    const opening = i ? smoothstep(at, .24, 1.55) : 1
    this.car.doors.set(1, last ? opening : Math.min(opening, smoothstep(remain, .4, 1.65)))
    if (!last && !this.wait) {
      if (remain < 3.1 && i) this.once('bell' + i, () => this.snd.closeWarning())
      if (remain < 1.65) this.once('door' + i, () => this.snd.platform(i, false))
    }
  }
  startEffect() {
    const { dr, entry } = this
    this.started = true
    if (this.kind === 'glass') {
      dr.fogTo = 1
      dr.hit(1,1,.7,1.33,.78)
      dr.hit(2,1,-entry*5.3,1.45,1)
      dr.hit(0,-1,-entry*4.2,1.48,.88)
    }
    if(!this.wait) this.soundEffect()
  }
  soundEffect() {
    const {snd,kind}=this
    snd.sceneChange(kind==='quiet' && this.round ? 'memory' : kind)
    if(kind==='flood') {
      snd.nail(.68*this.entry,.15)
      snd.focus(2.75)
    } else if(kind==='shadow') {
      snd.drain(1.25,2.4)
      snd.drip(2,-.75)
      snd.play('relay',{g:.13,pan:-.7,rate:.8,must:true})
    } else if(kind==='eyes') {
      snd.hush(true)
      snd.nail(-.77,.15)
    } else if(kind==='glass') {
      snd.drain(1.8,4)
      snd.crack(-.8,.6)
    } else if (this.kind === 'rooms') {
      snd.hush(true)
      snd.drain(1.5,7)
      snd.hum(2.5)
      snd.groan(-.3)
      snd.roomSound('printer',.72,1.3)
    } else if (this.kind === 'blood') {
      snd.drip(8,.8)
      snd.nail(.7,.05)
    } else if (this.kind === 'blackout') {
      snd.hush(true)
      snd.heart(5,.13,72)
    }
  }
  // A single progressive failure leaves the red emergency strips alive.
  // Stop walking: the other pair of feet keeps going for two more steps.
  blackout(dt) {
    const t=this.scareAge-this.outageAt
    const depth=this.calm ? .17 : this.kind==='blood' ? .42 : .72
    for (let j=0; j<this.lit.length; j++) {
      const a=t+j*.19
      const dark=smoothstep(a,0,.86)*(1-smoothstep(a,1.48,3.1))
      this.lit[j]*=1-depth*dark
    }
    this.ctx.dim.value=this.lit[0]
    if(t>=0) this.once('cut'+this.round,()=>{
      this.snd.knock(2,-.6)
      this.snd.drain(.6,2)
    })
    const speed=Math.hypot(this.me.vx||0,this.me.vz||0)
    if(speed>.35) { this.wasWalking=true; this.quietSteps=0 }
    else if(this.wasWalking && !this.echoed && t>.4) {
      this.quietSteps+=dt
      if(this.quietSteps>.24) {
        this.echoed=true
        this.snd.step(2)
        this.snd.presence(.6)
        this.snd.laughter(.95)
      }
    }
  }
  haunt(dt,T) {
    const { kind, dr, ctx, me, entry, age } = this
    // Gangways are safe to turn in. Walk past the first door to register a choice.
    if (kind==='shadow' ? this.revealed : (10.05 + me.z * entry) >= 4.6) this.inspected = true
    const awake = !this.wait && !this.complete && (age > (kind==='rooms' ? .16 : .62) || this.inspected)
    if (awake && !this.started) this.startEffect()
    const strength = !this.started ? 0 : kind==='flood' ? smoothstep(this.scareAge,1.1,4.2)*(1-this.floodDoor) : smoothstep(age,.62,2.1)
    const blood = kind === 'blood' ? strength : 0
    const shadow = kind === 'shadow' ? strength : 0
    const rooms = kind === 'rooms' ? smoothstep(age,.7,3.2) : 0
    ctx.dream.value.set(this.kindIndex, strength, age, entry)
    const eyes = kind === 'eyes' ? smoothstep(age,.65,1.35) :
      kind==='crowd' && this.crowd?.vanished ? smoothstep(this.glassTime,0,.66) : 0
    dr.reflectedEyes?.(eyes,me,age,entry,this.calm ? 0 : this.glassTime)
    ctx.ev.value[0].set(blood, 0, blood, rooms)
    const red = kind === 'blackout' ? strength : 0
    // One slow shift of the window shadow, then the tubes hold steady.
    const phase = entry * (this.calm ? .08 : .38) * smoothstep(age,.62,13)
    ctx.tunnel.value.set(shadow, phase, red, entry)
    if ((red || blood) && !this.wait) this.blackout(dt)
    if (eyes && this.glassTime>2.3) this.once('eye'+this.round,()=>this.snd.presence(-.76))
    fracture(this,dt)
    if (this.fracture?.hit && !this.fracture.heard) {
      this.fracture.heard=true
      this.snd.crack(.8*entry,.62)
    }
    if(this.fracture?.broken && !dr.g.visible) {
      // The first fracture has already grown across the pane. Only this
      // opening admits water, on the frame the glass actually comes away.
      dr.flood(this.gift.collected?1.20:.88,7.2)
      dr.water.front.set(-4.28*entry,-1.55)
      this.snd.crack(.83*entry,1.14)
      this.snd.play('gush',{g:.39,pan:.79*entry,rate:1.13,must:true,car:true})
      this.snd.drip(5,.62*entry)
      shock(this,'flood')
    }
    drain(this,dt)
    dr.update(dt,T)
    encounter(this)
    if(this.revealed) {
      this.inspected=true
      walkingShadow(this,dt)
    }
    crowd(this,dt)
    if (!this.wait && this.started && !this.complete) {
      this.scareAge += dt
      if (!this.shock) {
        if (kind==='blood' && this.scareAge>=.26) shock(this,'blood')
        else if (kind==='glass' && this.scareAge >= 2.55) shock(this,'glass')
        else if (this.wade > .12) shock(this,'flood')
        else if (kind==='rooms') shock(this,'rooms')
      }
    }
    if (dr.g.visible) {
      const depth=dr.water.depth(me.x,me.z,dr.level)
      if (this.floodExit) this.floodExit.depth=depth
      this.wade = Math.min(1,depth/.9)
      this.wet(Math.max(this.wade, this.floodExit ? .52*(1-this.floodDoor) : 0))
      this.snd.water(depth,Math.hypot(me.vx || 0,me.vz || 0),dr.level < dr.goal)
    }
    surge(this,dt)
    footprints(this,dt)
    wreckage(this)
    updatePocong(this,dt)
  }
  update(dt,T) {
    if (!this.on) return
    if (!this.wait && !this.exitStarted) {
      if (!this.complete && this.puzzle?.id !== 'route') this.elapsed += dt
      if (this.puzzle) return
      this.age += dt
      // Preview starts six seconds into the other effects. The blink starts
      // on entering this car, once, and pauses with the rest of the game.
      if ((this.kind === 'eyes' || this.crowd?.vanished) && !this.complete) this.glassTime += dt
      this.t = limitTime(this.t + dt, this.cleared)
    }
    // The seventh car is the last physical car. Resolve its threshold
    // at the last bank of side doors so there is no eighth carriage.
    if (!this.wait && !this.puzzle && !this.fatigue?.down && this.cleared===COUNT-1 && this.inspected && this.me.z*this.entry>=6.65) {
      this.cross(this.entry)
      if(this.office){
        this.officeExit={t:0,open:0,crossed:false,yaw:this.me.yaw,pit:this.me.pit}
        // Match the final brake to the office door opening. The leaderboard
        // clock has already stopped at the last crossing.
        this.t=Math.max(this.t,SHORT[4]-1.45)
        this.flags.add('pa3')
        this.snd.hushVoice()
        this.snd.brake()
      }
    }
    const p = this.state = journey(this.t)
    if (p.parked) this.stop(p)
    else {
      this.stn = null
      this.car.doors.set(1,0)
      if (p.left < 8) this.once('pa'+p.i, () => this.snd.say(nextStation(STOPS[p.i+1][0])))
    }
    this.ride.a = p.a
    this.ride.v = p.v
    this.ride.x += p.v * dt
    const at = Math.abs(p.L)
    this.plat.show(at < 158 ? p.platform : -1, p.L)
    if (p.L < -160) this.once('free' + p.i, () => this.plat.drop(p.i))
    const pl = 1 - smoothstep(at,92,140)
    this.tm.uniforms.uPl.value = pl
    this.tm.uniforms.uX.value = this.ride.x
    this.ctx.gl.value = 2.95 - pl * 1.75
    const dim = this.kind === 'shadow' || this.kind === 'blackout'
    // The last bay fades like a dying tube. It never flashes.
    const fall = this.started ? smoothstep(this.age,1,2.8) : 0
    const dip = fall * (1-smoothstep(this.age,4.4,7.4))
    const gloom = this.kind === 'glass' ? .26*fall + .17*dip :
      this.kind === 'shadow' ? .105*dip : this.kind === 'blood' ? .12*dip :
      this.kind === 'flood' ? .15*smoothstep(this.scareAge,1.4,4.8) : this.kind === 'blackout' ? .125*dip : 0
    const door=this.floodDoor
    const main = (dim ? .36 : .65) + pl * .19 - gloom
    const adjacent=.36 + pl*.19
    for (let k = 0; k < this.lit.length; k++) {
      const light=k===0 ? main : k===1 ? .28+.12*pl : .35/k
      this.lit[k] = MathUtils.lerp(light,adjacent,k<=1 ? door : 0)
    }
    if (this.ctx.outage) this.ctx.outage.value.set(dim ? .91 : MathUtils.lerp(.63-.29*pl,.91,door), this.entry)
    this.fade = .83 + .13 * pl - (dim ? .08 : 0) - .18*gloom
    if (this.entryLight) {
      const from=this.entryLight, blend=smoothstep(this.age,0,1.35)
      this.lit[0]=MathUtils.lerp(from.level,this.lit[0],blend)
      this.fade=MathUtils.lerp(from.fade,this.fade,blend)
      if (this.ctx.outage) this.ctx.outage.value.x=MathUtils.lerp(from.outage,this.ctx.outage.value.x,blend)
      if (blend===1) this.entryLight=null
    }
    this.ctx.dim.value = this.lit[0]
    this.haunt(dt,T)
    halfAsleep(this,dt)
  }
}
