import { EYE_HEIGHT, PLATFORM_MARK } from './pov.js'
import { callLength, leadLine, leadJaw, mutter, platformVoice, sceneVoice, visitorLine } from './recordings.js'
import { sceneCues } from './scene-cues.js'
import { carryWater } from './afterwater.js'
import { PuzzlePanel } from './puzzle-panel.js'
import { Thoughts, thoughts, phoneText } from './thoughts.js'
import { url } from './load.js'
import { eyelids } from './sleep.js'
import { OFFICE_LOOK_END } from './reactions.js'
import { canAsk, pastPocong, pocongBearing, CHANGE, RELEASE } from './pocong.js'
import { MathUtils } from 'three'
import { canTake, pickUp } from './encounter.js'
import { closestDoor, COUNT, SIGNS } from './commute.js'
import { showResult } from './rankings.js'

const $ = id => document.getElementById(id)
import { CHAT, sister, platformCall } from './call.js'
export { CHAT }
// Silence after each CHAT take, in seconds. Give the typing, footsteps
// and the moving chair room to register before a reply.
const replyPause = [.18,.34,.26,.36,.30,.21,.44,.29,.56,.28,.38,.50,.24]
// A retry clears transient camera effects but can retain the wake-up flag.
const sinceShock = n => n.age - (n.shock?.start ?? 0)
function set(id,line) {
  const el = $(id)
  if (el.textContent !== line) el.textContent = line
}
function guide(m) {
  const dz = closestDoor(m.z) - m.z, dx = Math.max(0,.04 - m.x)
  const c = Math.cos(m.yaw), s = Math.sin(m.yaw)
  const forward = -s * dx - c * dz, side = c * dx - s * dz
  const dir = Math.abs(side) > Math.abs(forward) ? (side < 0 ? '← Move left' : 'Move right →') : (forward > 0 ? '↑ Walk forward' : '↓ Step back')
  return dir + ' ' + Math.hypot(dx, dz).toFixed(1) + ' m to the door.'
}
export class Story {
  constructor(n,touch=false) {
    this.n = n
    this.touch=touch
    this.time = this.until = this.index = this.round = 0
    this.panel = new PuzzlePanel(n)
    this.seen = new Set()
    this.ask = $('ask')
    this.readout = $('message')
    this.dialogue = new Thoughts(this)
    $('interact').onclick=()=>this.interact()
    $('action').onclick = () => this.use()
    $('turn').onclick = () => this.turn()
    $('again').onclick = () => { if (n.preview) location.search = ''; else location.reload() }
    addEventListener('keydown', e => {
      if (this.paused || n.wait || this.done) return
      if (this.dialogue.active) {
        if (e.target===$('keepPacket')) return
        if (this.dialogue.choosing && e.code==='Space') { e.preventDefault(); return }
        if (['Space','Enter','ArrowRight','KeyF'].includes(e.code)) {
          e.preventDefault?.()
          if (!e.repeat) this.dialogue.advance()
        }
        return
      }
      if (n.puzzle) {
        if (!e.repeat && this.panel.p===n.puzzle) this.panel.key(e)
        return
      }
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target?.closest?.('input,select,button,dialog')) return
      if (e.code === 'KeyF') this.interact()
      if (e.code === 'Space') this.turn()
    })
  }
  turn() {
    const {me,wait,home,calm} = this.n
    if (this.n.puzzle || this.n.fatigue?.down || wait || home || this.done || this.locked) return
    if(this.findPocong && -this.n.entry*Math.cos(me.yaw)>.1) {
      // An explicit turn should put the speaker in view even on a narrow phone.
      const delta=pocongBearing(this.n)-me.yaw
      me.ty=me.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))
      me.tp=-.09
    } else me.ty += Math.PI
    if (calm) { me.yaw = me.ty; me.wy = 0 }
    $('c').focus({preventScroll:true})
  }
  get lookingAround() {
    const n=this.n
    return n.kind==='rooms' && !n.wait && !n.puzzle && n.age<OFFICE_LOOK_END
  }
  get locked() { return !!(this.paused || this.lookingAround || this.n.officeExit || this.out || this.exchange || this.dialogue.active) }
  tell(sender,line,duration = 4.25,indonesian = '',cue) {
    const spoken=sceneVoice(this.n,cue)
    $('callID').hidden = !indonesian
    set('callID',indonesian)
    this.speaker = sender
    set('sender',sender)
    set('line',line)
    this.until = this.time + Math.max(duration,spoken+.08)
    this.readout.hidden = false
  }
  chat(captionsOnly=false) {
    const turn=this.index++
    const [,from,line,spoken]=CHAT[turn]
    const cue=spoken ? null : 'phone'+turn
    const duration=spoken ? callLength(spoken) : sceneCues[cue][2]
    this.tell(from,line,duration+replyPause[turn],spoken || phoneText[turn],captionsOnly ? null : cue)
    if (spoken && !captionsOnly) this.n.snd.sister(spoken)
    if (this.index === 9) {
      this.n.snd.step(2)
      this.n.snd.stalk(4,1)
    }
    if (this.index === 10) this.n.snd.roomSound('alarm',.68,1.7)
  }
  get canLeave() {
    const {me,car,home} = this.n
    return !this.n.puzzle && !this.n.fatigue?.down && home && car.doors.y > .96 && Math.abs(me.z - closestDoor(me.z)) < .55 && me.x > -.12
  }
  use() {
    if (this.locked || this.n.wait || !this.canLeave) return
    const n = this.n
    this.out = { x:n.me.x, z:n.me.z, yaw:n.me.yaw||0, pit:n.me.pit||0, t:0 }
    n.exitStarted = true
    this.ask.hidden = this.readout.hidden = true
    sceneVoice(n,null)
    if(!n.snd.paBusy)n.snd.hushVoice()
  }
  get canOffer() {
    const n=this.n
    return n.kind==='shadow' && n.gift.collected && !n.gift.given && !n.gift.kept &&
      n.revealed && n.walker && sinceShock(n)>.93 &&
      Math.hypot(n.me.x-n.walker.side,n.me.z-n.walker.z)<3.15
  }
  get canAsk() { return canAsk(this.n) }
  get findPocong() {
    const n=this.n
    return n.kind==='blood' && n.inspected && !n.garpit.given && !n.garpit.kept &&
      !n.prints?.sighted && !pastPocong(n)
  }
  interact() {
    const n=this.n
    if (this.locked || n.puzzle || n.fatigue?.down || n.wait || this.done) return
    if (canTake(n)) pickUp(n)
    else if (this.canAsk) {
      n.me.vx=n.me.vz=n.me.wy=n.me.wp=0
      this.seen.add('prints')
      this.seen.add('blood')
      return this.dialogue.show('garpit')
    }
    else if (this.canOffer) {
      // Frame her only in the conversation the player explicitly opens.
      const m=n.me, w=n.walker
      m.ty=m.yaw=Math.atan2(m.x-w.side,m.z-w.z)
      m.pit=m.tp=-.045
      m.vx=m.vz=m.wy=m.wp=0
      return this.dialogue.show()
    }
    else return this.use()
    $('c').focus({preventScroll:true})
  }
  decide(give) {
    const n=this.n
    if(!this.canOffer) return
    this.framedYaw=n.me.ty
    if(!give) {
      n.gift.kept=true
      this.tell('Kai  /  Thought','I hold on tight to the packet.',2.8,'Gue genggam bungkusnya erat-erat.','keep')
      return
    }
    this.exchange={t:0,lids:eyelids(n.calm)}
    this.exchange.lids?.draw(0)
    n.me.vx=n.me.vz=0
    this.readout.hidden=$('interact').hidden=true
    n.snd.cloth(-.17,.23)
    n.snd.heart(4,.48,142)
  }
  decideSmoke(give) {
    if(!this.canAsk) return
    const n=this.n
    // Return from the close-up facing down the aisle past him, even if
    // Kai was looking sideways when the conversation started.
    const m=n.me
    m.ty=m.yaw=n.entry<0 ? Math.PI : 0
    m.tp=m.pit=-.05
    m.wy=m.wp=0
    if(!give) {
      n.garpit.kept=true
      this.tell('Kai  /  Kepada pocong','Sorry, I’m just passing through.',2.95,'Maaf, Bang. Saya numpang lewat.','pass')
      return
    }
    this.exchange={pocong:true,t:0,lids:eyelids(n.calm)}
    this.exchange.lids?.draw(0)
    n.garpit.active=true
    this.readout.hidden=$('routeCue').hidden=$('interact').hidden=true
    n.snd.cloth(-.12,.29)
  }
  smoke(dt) {
    const n=this.n, a=this.exchange, g=n.garpit
    const prev=a.t, t=g.elapsed=a.t+=dt
    const at=beat=>prev<beat && t>=beat
    if(at(1.18)) {
      n.snd.clack(0,.24,-.11,5400)
      n.snd.play('air',{g:.13,rate:1.85,dur:.34,pan:-.11,rev:.04})
    }
    if(at(1.65)) n.snd.play('breath',{g:.23,rate:1.14,rev:.17,must:true})
    if(at(3.31)) n.snd.heart(4,.36,128)
    a.lids?.draw(MathUtils.smoothstep(t,3.62,4.02)*(1-MathUtils.smoothstep(t,4.39,5.03)))
    if(at(CHANGE)) {
      g.given=true
      n.ranked?.mark('garpit')
      n.snd.cloth(.06,.25)
      set('liveScore', n.score.toLocaleString('en-US')+' pts')
    }
    const man='Lelaki bertopi  /  Man in the cap'
    if(at(5.04)) {
      this.tell(man,'Thanks, Kai.',1.82,'Makasih, Kai.')
      leadLine(n,0,1.57)
    }
    if(at(6.86)) this.tell('Kai  /  Gumam','Wait… how do you know my name?',2.19,'Kok tahu nama saya, Bang?','name')
    if(at(9.05)) {
      this.tell(man,'Of course I know your name. I was your tech lead!',3.43,'Lah, gimana gue nggak tahu? Gue kan tech lead lo dulu.')
      leadLine(n,1.94,8.06)
    }
    if(at(12.48)) this.tell(man,'Remember all those late nights at Pulang?',2.77,'Kita sering lembur bareng di Pulang, inget nggak?')
    if(at(15.25)) this.tell(man,'[He laughs.]',1.6,'[Tertawa]')
    g.speaking=t>=5.04 && t<6.45 || t>=9.05 && t<15.25
    g.laughing=t>=15.25 && t<16.91
    g.jaw=g.speaking||g.laughing ? leadJaw(n) : 0
    if(t>=16.91)this.readout.hidden=true
    if(t>=RELEASE) {
      a.lids?.remove()
      g.active=false
      g.line=null
      this.exchange=null
      $('routeCue').hidden=false
      this.directions('',-Math.cos(n.me.yaw)*n.entry)
    }
  }
  transform(dt) {
    const n=this.n,a=this.exchange,t=a.t+=dt
    // One bead runs out of Kai’s wet hair. He squeezes one eye shut,
    // peeks through his lids, then clears it with a slower second blink.
    const ramp=(a,b)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
    n.gift.tear=!n.calm && t<.7 ? ramp(.03,.62) : 0
    const blink=n.calm ? ramp(.38,.71)*(1-ramp(1.04,1.97)) :
      Math.max(ramp(.47,.67)*(1-.49*ramp(.91,1.15)),ramp(1.12,1.29))*(1-ramp(1.45,2.04))
    if(!a.sting && t>=.28){
      a.sting=true
      this.tell('Kai  /  Gumam','Ow… something got in my eye.',1.84,'Aduh, kelilipan…')
      n.snd.play('drip',{g:.15,rate:1.54,pan:-.18,rev:0,must:true})
      mutter(n.snd,'kaiEye')
    }
    if(!a.wiped && t>=1.14){
      a.wiped=true
      n.snd.cloth(-.17,.18)
    }
    a.lids?.draw(blink)
    // Pass the actual packet from Kai toward her hand, beneath the lens.
    const m=n.packet, k=ramp(.025,.51), d=-n.entry
    const palm=n.walker?.palm, camera=n.plat?.cam
    m.visible=!n.gift.given && t<.76
    if(palm && camera){
      // Use the same framed view and the skinned palm, even if Kai started
      // this conversation several metres away or looking back down the car.
      const yaw=camera.rotation.y
      m.position.set(camera.position.x-.34*Math.sin(yaw)+.06*Math.cos(yaw),camera.position.y-.39,
        camera.position.z-.34*Math.cos(yaw)-.06*Math.sin(yaw)).lerp(palm,k)
      m.position.y+=.049*k+.103*Math.sin(k*Math.PI)
      m.rotation.set(-.71-.64*k,yaw-.12,.08-.14*k,'YXZ')
    }else{
      m.position.set((n.me.x-.59*Math.sin(n.me.yaw))*(1-k)-.68*d*k,1.13+.12*Math.sin(k*Math.PI),
        (n.me.z-.59*Math.cos(n.me.yaw))*(1-k)+2.68*d*k)
      m.rotation.set(-1.11,-d*.19,-.14,'YXZ')
    }
    if(t>=.76 && !n.gift.given) {
      n.gift.given=true
      n.ranked?.mark('gift')
      $('packet').hidden=true
      n.snd.cloth(.18,.16)
      n.snd.sceneChange('memory')
    }
    if(t>=2.04) {
      a.lids?.remove()
      this.exchange=null
      this.directions('',-Math.cos(n.me.yaw)*n.entry)
      n.gift.recognized=n.age
      this.replyAt=this.time+4.53
      this.tell('Kai  /  Gumam','I know her… We were friends at the startup. How’d she get here?',4.53,'Itu kan temen gue di startup dulu… Kok dia bisa ada di sini?')
      mutter(n.snd,'kaiRani')
    }
  }
  directions(lead,facing) {
    const n=this.n, gift=n.gift
    const walk=this.touch?'Push the stick up':'Hold W'
    const turn=this.touch?'Tap Turn':'Press Space'
    const go=walk+' to move forward.'
    const faceDoor=facing<-.42 ? turn+' to face the far door.' : facing<=.42 ? 'Look down the aisle toward the far door.' : ''
    const action=$('interact'), badge=$('packet')
    const pickup=canTake(n)
    const talk=this.canOffer, ask=this.canAsk
    action.hidden=!(pickup||talk||ask) || !!n.fatigue?.down
    if(!action.hidden) set('interact',(this.touch?'':'F   ·   ')+(ask?'Ask what he needs  /  Tanya':pickup?'Take Indomie Mi Goreng':'Talk to her  /  Bicara'))
    const encounter=ask?'ask':this.findPocong && facing>.1 && n.me.z*n.entry<1.3 ? 'behind' : ''
    const route=$('routeCue')
    if(route.dataset.encounter!==encounter)route.dataset.encounter=encounter
    const turnButton=$('turn')
    if(turnButton.dataset.encounter!==encounter)turnButton.dataset.encounter=encounter
    if(action.dataset.encounter!==encounter)action.dataset.encounter=encounter
    const found=n.kind==='flood' && n.age-gift.foundAt>=0 && n.age-gift.foundAt<1.7
    badge.hidden=!gift.collected || gift.given || n.cleared>=3 || n.cutAt!=null && !n.revealed
    if(!badge.hidden && !this.packetIcon){
      // The packet's TextureLoader image is decoded before the first pickup.
      // Reuse it for the badge, including the standalone data-URI build.
      const img=n.packet?.material?.map?.image, slot=badge.querySelector('img')
      if(img?.tagName==='IMG'){
        img.alt=''
        slot.replaceWith(img)
      }else slot.src=url('indomie.webp')
      this.packetIcon=true
    }
    const mode=found?'found':''
    if(badge.className!==mode) badge.className=mode
    let target=lead
    let cue=n.complete ? 'Wait for the doors to open at Sudimara.' : faceDoor || go
    if (n.entranceBlocked) {
      target='You’re at the entrance'
      cue=facing<-.42 ? (this.touch?'Tap Turn, then push the stick up.':'Press Space to turn, then hold W.') :
        facing>.42 ? walk+' to walk down the aisle.' : 'Look down the aisle toward the far door.'
    } else if (!n.cleared && !n.preview && n.kind==='quiet') {
      target='Walk to the far door'
      cue=faceDoor || (n.woke?'The seats are empty. Keep going straight.':walk+' to walk. Remember who’s here.')
    } else if (n.kind==='flood') {
      if(!n.fracture?.broken){
        target=n.fracture?.hit?'The window is cracking':'A tap on the glass'
        cue=n.entry<0?'Look at the left window.':'Look at the right window.'
      } else if(!gift.collected){
        target='Something is floating in the aisle'
        cue=faceDoor || 'Swim up to the packet to pick it up.'
      } else {
        target=n.floodExit?'The water is draining':found?'Picked up  ·  Indomie Mi Goreng':'Swim to the far door'
        cue=faceDoor || (n.floodExit?'Step over the sill into car three.':'Keep going straight through the flood.')
      }
    } else if (n.kind==='shadow') {
      if(!n.revealed){
        target=n.cutAt==null?(n.doorTap?'The same sound. By the doors.':n.floodExit?'Water is running under the door':'The next car is quiet'):''
        cue=n.cutAt==null ? faceDoor || go : ''
      } else {
        target=gift.given?'+1,000  ·  You shared your Indomie':talk?'She’s asking for your Indomie':'The route map is in car four'
        cue=talk?'Speak to her or walk past.':faceDoor || 'Go straight through to car four.'
      }
    } else if (n.kind==='blood') {
      if(!n.inspected){
        target='Walk past the first set of doors'
        cue=facing<-.42 ? turn+' to face the aisle.' : 'Follow the arrow down the aisle.'
      } else if(n.garpit.given || n.garpit.kept){
        target=n.garpit.given ? '+1,000 pts  ·  GarPit shared' : 'Keep going to car 6'
        cue=this.touch?'Follow the arrow through the door to car 6.':'Hold W to go through the door marked Car 6.'
      } else if(ask){
        target='He’s asking for help'
        cue='Help him for 1,000 pts or walk past to car 6.'
      } else if(this.findPocong && facing>.1){
        target='Someone’s behind you'
        cue=turn+' to look back, or keep walking.'
      } else if(facing<-.42 && !pastPocong(n)){
        target='By the door you came through'
        cue='Move closer to talk to him, or walk past to car 6.'
      } else {
        target='Go through the marked door to car 6'
        cue=facing>.42 ? turn+' if you want to look behind you.' : 'Both end doors lead to car 6.'
      }
    } else if (n.kind==='crowd') {
      target=this.time<this.fixed ? lead : n.crowd?.vanished?'Walk to car 7':'Walk past the passengers'
      if(n.emptyCount && facing>=-.42) cue=n.emptyCount===1?'Look at the passenger count.':'Keep walking. Don’t look back.'
    } else if (n.kind==='rooms') {
      target=this.time<this.fixed?lead:'Leave the office'
      cue=facing<-.42 ? turn+' to face KELUAR.' : facing>.42 ? walk+' to walk to the KELUAR sign.' : 'Look down the aisle toward KELUAR.'
    } else if (n.kind==='glass' && this.time>=this.fixed) {
      target='The map is back. Head to car five.'
    }
    set('direction',target)
    set('rule',cue)
  }
  // A held shot belongs to the event, independent of the optional gift.
  // Keep small, urgent reactions live during the break and the swimming.
  react() {
    const n=this.n, g=n.gift
    if (n.complete) return false
    if (n.fatigue?.down || !n.started && n.kind!=='quiet') return true
    const moment=(kind,full=true,seconds=2.7)=>{
      if (this.seen.has(kind)) return false
      if (full) {
        if (!this.dialogue.show(kind)) return false
      } else {
        const [id,en]=thoughts[kind][0]
        this.tell('Kai  /  Thought',en,seconds,id,kind+'0')
      }
      this.seen.add(kind)
      return true
    }
    // Either side of the phone call needs to finish before a held thought
    // takes over. The blink itself can still happen while Kai is speaking.
    const speaking=!this.readout.hidden && (this.speaker===sister || this.speaker==='Kai' || !!n.sceneLine)
    if (n.kind==='quiet') {
      if(!n.cleared && n.woke && !speaking && sinceShock(n)>.68 && moment('empty')) return true
    } else if(n.kind==='flood') {
      if(!n.fracture?.broken) {
        if(n.fracture?.hit) moment('crack',false,1.85)
        return true
      }
      // Hold the visible spray after impact, never a black or submerged frame.
      if(n.scareAge<4.72 || moment('flood')) return true
      if(n.surge?.caught && n.dr.level>1.02 && !speaking && moment('swim',false,3.1)) return true
      if(!g.collected || !this.seen.has('swim')) return true
    } else if(n.kind==='shadow') {
      if(!n.revealed || n.cut || sinceShock(n)<.93) return true
      if(!g.kept && !g.given && !speaking && moment('shadow')) return true
      if(!g.kept && !g.given && this.readout.hidden && this.asked!==n.round) {
        this.asked=n.round
        if(g.collected) {
          visitorLine(n,'ghostCall')
          this.tell('Perempuan itu  /  The woman','Kai… can you hear me?',3,'Kai… denger aku, nggak?')
        }
        else this.tell('Kai  /  Thought','She knows my name.',3,'Dia tahu nama gue.','alone')
      }
      return true
    } else {
      if(n.kind==='blood' && n.prints?.sighted && !n.garpit.given && !n.garpit.kept && !this.seen.has('pocong')) {
        this.seen.add('blood')
        this.seen.add('pocong')
        this.tell('Kai  /  Kaget','Oh God… a pocong!',3.6,'Ya Allah… pocong!','pocong')
        return true
      }
      if (n.scareAge<1.78) return true
      if (!speaking && moment(n.kind)) return true
      // Let the call from behind land before resuming the phone dialogue.
      if(n.kind==='blood' && !n.inspected)return true
      if(this.findPocong && !speaking && !this.seen.has('behind')){
        this.seen.add('behind')
        this.tell('Suara di belakang  /  Behind you','Sir… please help me.',2.9,'Mas… tolong, Mas.','behind')
        return true
      }
      if(n.kind==='crowd' && n.crowd?.vanished && n.glassTime>.42 && !speaking && moment('gone',false)) return true
      if(n.kind==='blood' && n.prints?.hit && this.readout.hidden && moment('prints',false)) return true
      if(n.emptyCount===2 && n.glassTime>4.65 && this.readout.hidden && moment('count',false,3.2)) return true
      if(n.kind==='rooms' && this.readout.hidden) {
        // Reserve the first exchange after the office reveal. A backlog
        // from the previous car must not push her question past the exit.
        const progress=n.me.z*n.entry
        if(!this.echoed) {
          this.officeCallAt ??= this.time+2.1
          if(this.time<this.officeCallAt && progress < -5.65) return true
          const muted=!n.snd.ok || !n.snd.mix.voice
          if(!muted && !n.snd.echo() && (n.snd.paBusy || n.snd.call || this.time<this.officeCallAt+.65)) return true
          this.echoed=true
          this.tell('Sister  /  Through the wall','Kai, where are you now? What’s taking so long? Did you stop somewhere?',
            (n.snd.samples?.echo?.duration ?? 4.7)+.18,'Kai, kamu udah sampe mana? Kok lama banget? Emang kamu mampir?')
          return true
        }
        // Only resume the earlier phone exchange if the player lingers
        // or still has time to hear a complete turn before the doors open.
        if(6.65-progress < Math.max(.25,n.me.vz*n.entry)*5) return true
      }
    }
    return !this.readout.hidden
  }
  update(dt) {
    const n = this.n
    if (n.wait || this.done || this.paused || this.dialogue.active) return
    this.time += dt
    carryWater(this)
    if(this.exchange?.pocong) return this.smoke(dt)
    if(this.exchange) return this.transform(dt)
    const gift=n.gift
    if(gift?.given && gift.recognized!=null) {
      const t=n.age-gift.recognized
      const here=n.kind==='shadow' && !n.puzzle
      gift.wink=here && !n.calm ? Math.max(0,Math.min(1,(t-1.01)/.15,(1.48-t)/.23)) : 0
      if(this.replyAt && (!here || this.time>=this.replyAt)) {
        this.replyAt=0
        if(here) {
          const duration=visitorLine(n,'guideHome')
          this.tell('Perempuan itu  /  The woman','Thanks, Kai. The map’s in car four. Get home on time for once, okay?',Math.max(4.6,duration||0),'Makasih, Kai. Petanya di gerbong empat. Sekali ini pulang tepat waktu, ya?')
        }
      }
    }
    if(n.puzzle || n.home) $('packet').hidden=$('interact').hidden=true
    const openingFile=n.puzzle?.id==='javascript' && this.panel.p !== n.puzzle && !n.preview
    // WebKit can leave the audio clock frozen even after the game resumes.
    // Only count active game time. Keep the subtitles in order if the PA
    // or a phone line stalls, without imposing a timeout on healthy speech.
    if (openingFile && n.snd.ok) {
      const now=n.snd.now()
      const wait=this.fileWait ??= {time:this.time, audio:now}
      if (!wait.stalled && this.time-wait.time > now-wait.audio+1.5) {
        wait.stalled=true
        n.snd.hushVoice()
        sceneVoice(n,null)
      }
    }
    const captionsOnly=openingFile && this.fileWait?.stalled
    const calling=!this.out && !this.readout.hidden && (this.speaker===sister || this.speaker==='Kai')
    if (calling && !captionsOnly && n.snd.ok && n.snd.mix.voice) {
      // A late first decode moves the reply with the actual last syllable.
      const line=n.sceneLine
      const end=this.speaker===sister ? n.snd.call && n.snd.callUntil :
        line?.source && line.key.startsWith('phone') && line.start+line.dur
      if(end) this.until=Math.max(this.until,this.time+end-n.snd.now()+replyPause[this.index-1])
    }
    if (this.time >= this.until) this.readout.hidden = true
    if (calling && !this.readout.hidden) {
      const f = Math.floor(this.time)
      set('sender',this.speaker + '  /  On call   ' + String(Math.floor(f/60)).padStart(2,'0')+':'+String(f%60).padStart(2,'0'))
    }
    if(n.officeExit) return this.officeDoor(dt)
    if (n.home) return this.arrival(dt)
    if (openingFile) {
      // Let the request and reply finish in order, including fast runs.
      if(this.index<=6 && this.time>=this.until && (captionsOnly || !n.snd.paBusy)) this.chat(captionsOnly)
      if(this.index<=6 || this.time < this.until) {
        // Confirm the crossing during the call before the puzzle appears.
        $('punch').hidden=$('routeCue').hidden=false
        $('turn').hidden=true
        set('count',n.num+' / '+COUNT)
        set('liveScore',n.score.toLocaleString('en-US')+' pts')
        set('direction','Car 6  ·  Listen to your sister')
        set('rule','A file is opening on the screen by the door.')
        return
      }
    }
    const panel = this.panel.tick(dt)
    $('punch').hidden = $('routeCue').hidden = panel === 'active'
    if (panel === 'active') { sceneVoice(n,null); this.readout.hidden = true; return }
    if (panel === 'solved') {
      this.round = n.round
      this.fixed = this.time + 2.7
      this.until = 0
    }
    $('turn').hidden = n.complete || this.lookingAround
    set('count', n.num + ' / ' + COUNT)
    set('liveScore', n.score.toLocaleString('en-US') + ' pts')
    if (this.lookingAround) {
      $('routeCue').hidden=true
      if(!n.calm) {
        const t=n.age
        const pinch=MathUtils.smoothstep(t,2.15,2.31)*(1-MathUtils.smoothstep(t,2.36,2.66))
        this.officeLids ??= eyelids(false)
        this.officeLids?.draw(1-MathUtils.smoothstep(t,0,.32)+.48*pinch)
      }
      return
    }
    if(this.officeLids) {
      this.officeLids.remove()
      this.officeLids=null
    }
    if (this.round !== n.round) {
      this.round = n.round
      this.fixed = 0
      this.resultUntil = this.time + 3.1
    }
    const v = n.verdict
    const facing = -Math.cos(n.me.yaw)*n.entry
    const side = facing > .42 ? 'Facing the far end' : facing < -.42 ? 'Facing the entrance' : 'Facing the windows'
    const optional=v?.kind==='blood'||v?.kind==='shadow'
    const lead = n.complete ? '7 / 7  ·  Sudimara' :
      this.time < this.fixed ? ['','+1,250  ·  The map is back.','+1,250  ·  The typing stopped.','+1,250  ·  The door opened.'][n.solved] :
      this.time < this.resultUntil ? (v.ok ? (optional?'':'+1,000  ·  ')+ SIGNS[v.kind] : '−250  ·  '+ SIGNS[v.kind]) :
      !n.inspected ? 'Walk past the first set of doors' : side
    this.directions(lead,facing)
    if(this.react()) return
    if (n.preview || this.time < this.until || this.index >= CHAT.length) return
    const [i,from] = CHAT[this.index]
    if (i > n.cleared) return
    if (from === sister && n.snd.paBusy) return
    this.chat()
  }
  // Match the opening in the office to the last pair of KRL doors.
  // A blink masks the 90-degree change of scene and resets the gait before
  // Kai looks down. The usual Sudimara shot owns the step across the gap.
  officeDoor(dt) {
    const n=this.n,m=n.me,a=n.officeExit
    // Normally ready well before KELUAR. On a slow connection keep the blink
    // closed briefly, without blocking input processing or the railway clock.
    let t=a.t+=dt
    if(t>=1.78 && !a.crossed && n.home && n.platformPending && (a.waited||0)<4) {
      a.waited=(a.waited||0)+dt
      t=a.t=1.78
      a.lids?.draw(1)
      return
    }
    const ease=(lo,hi)=>MathUtils.smoothstep(t,lo,hi)
    $('turn').hidden=$('punch').hidden=$('routeCue').hidden=this.readout.hidden=true
    m.vx=m.vz=m.wy=m.wp=0
    if(!a.crossed){
      const angle=(n.entry<0?0:Math.PI)-a.yaw
      m.ty=m.yaw=a.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))*ease(0,.79)
      m.tp=m.pit=a.pit+(-.095-a.pit)*ease(0,.8)
      a.open=ease(1.18,2.54)
    }
    if(t>1.39 && t<2.48 && !a.lids) a.lids=eyelids(n.calm)
    a.lids?.draw(ease(1.39,1.78)*(1-ease(2.03,2.48)))
    if(t>=1.78 && !a.crossed){
      a.crossed=true
      n.snd.sceneChange('threshold')
      Object.assign(m,{x:.51,z:n.entry*7.23,ty:-Math.PI/2,yaw:-Math.PI/2,tp:-.095,pit:-.095})
    }
    if(t<2.48)return
    a.lids?.remove()
    a.lids=null
    if(!this.canLeave)return
    n.officeExit=null
    this.use()
  }
  arrival(dt) {
    const n = this.n, m = n.me
    $('punch').hidden = $('routeCue').hidden = true
    if (this.out) {
      // One continuous view through Kai's eyes. Lead the step with a
      // glance at the sill, then let the trailing shoe clear the gap.
      const a=this.out, t=a.t+=dt
      const smooth=(lo,hi,v=t)=>{
        const u=Math.min(1,Math.max(0,(v-lo)/(hi-lo)))
        return u*u*(3-2*u)
      }
      // Take one more step clear of the tactile band. From this mark
      // the 28 mm gate includes the hood, waist stripe and both jambs.
      const mark=PLATFORM_MARK
      const duration=(mark-a.x)/1.12+.37
      const k=smooth(.68,.68+duration)
      const end=.68+duration
      const elapsed=t-end
      const oldX=m.x,oldZ=m.z
      m.x=a.x+(mark-a.x)*k
      m.z=a.z+(closestDoor(a.z)-a.z)*smooth(.16,.84)
      const dx=m.x-oldX,dz=m.z-oldZ
      const travel=Math.hypot(dx,dz)
      m.step=(m.step||0)+5.2*travel
      m.vx=dx/Math.max(.001,dt)
      m.vz=dz/Math.max(.001,dt)
      m.wy=m.wp=0
      const turn=smooth(.4,2.19,elapsed)
      const face=-Math.PI/2
      const swivel=Math.atan2(Math.sin(face-a.yaw),Math.cos(face-a.yaw))
      m.ty=m.yaw=a.yaw+swivel*smooth(0,.72)+Math.PI*turn
      const look=smooth(.09,1.02)*(1-smooth(.02,1.52,elapsed))
      const pitch=a.pit+(-.074-a.pit)*smooth(0,.66)
      m.tp=m.pit=pitch+(-1.39-pitch)*look
      const crossing=smooth(1.36,1.84,m.x)
      const walking=smooth(0,.52,Math.abs(m.vx))
      m.eye=EYE_HEIGHT-.03*crossing-(n.calm?0:.052*look+.011*walking*Math.cos(2*m.step))
      m.onPlatform=m.x>=1.62
      if(m.onPlatform && !a.steppedOut) {
        a.steppedOut=true
        n.snd.sceneChange('platform')
      }
      if(elapsed>.88 && !a.shut) {a.shut=true;n.snd.platform(4,false)}
      n.car.doors.y=1-smooth(.88,2.26,elapsed)
      if(elapsed>0) {
        n.ctx.gl.value=.56
        for(let j=0;j<n.lit.length;j++){
          const cut=4.56-j*.44
          n.lit[j]*=1-.975*smooth(cut,cut+.44,elapsed)
        }
      }
      if(elapsed>=platformCall[0][0])this.closingCall(elapsed)
      return
    }
    if (n.car.doors.y < .96) return
    const ready = this.canLeave
    this.ask.hidden = false
    set('atStop','Sudimara  ·  23:57')
    set('hint',ready ? 'Mind the gap.' : guide(m))
    $('action').disabled = !ready
    if (m.x > 1.52 && ready) this.use()
  }
  closingCall(t) {
    const a=this.out,s=this.n.snd
    const fade=$('platformFade')
    if(a.callTime==null) {
      a.nextLine=0
      fade.hidden=false
      document.body.classList.add('final-call')
    }
    a.callTime=t
    const cue=platformCall[a.nextLine]
    if(cue && t>=cue[0]) {
      const [at,who,id,en,key]=cue
      const label=a.nextLine===0?'Kai':who==='Kai'?'Kai  /  On the phone':'Kakak  /  Sister'
      this.tell(label,en,5,id)
      this.readout.dataset.voice=who
      if(key)platformVoice(this,key,at)
      a.nextLine++
    }
    // The world falls away while the two voices and the subtitles stay clear.
    fade.style.opacity=MathUtils.smoothstep(t,4.6,13.85).toFixed(3)
    this.readout.style.opacity=(1-MathUtils.smoothstep(t,14.42,15.12)).toFixed(3)
    if(t>=5.16 && !a.hushed) {a.hushed=true;s.hush(true)}
    if(t>=14.96 && !a.hit) {a.hit=true;s.knock(2,-.7)}
    if(t>=16.15)this.finish()
  }
  finish() {
    const n = this.n
    this.done = true
    n.snd.dim()
    n.snd.hush(true)
    this.readout.hidden = true
    document.body.classList.remove('final-call')
    $('platformFade').hidden=true
    set('ending',n.gift.given?'Two forks':'Two knocks')
    set('after', 'As the train pulls out of Sudimara, you notice a missed call from your sister. It’s dated tomorrow at 6 a.m. She’s still on the line.')
    set('last', n.gift.given ? 'Your sister sends a photo of the kitchen. The woman from the train is laying out two forks. She’s still wearing her Pulang ID badge. “Kai, is your friend staying for breakfast?”' : 'The packet is still in your pocket. Then you hear the woman from the train on the same call. “Kai… are you going to eat all that yourself?”')
    showResult({ ranked:n.ranked, gift:n.gift.given, garpit:n.garpit?.given, score:n.score, mistakes:n.mistakes, seconds:n.seconds, preview:!!n.preview })
    $('end').hidden = false
    document.body.classList.add('finished')
    $('again').focus({preventScroll:true})
  }
}
