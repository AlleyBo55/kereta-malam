import { MathUtils } from 'three'
export { loadPacket } from './packet.js'
import { eyelids } from './sleep.js'
import { shock } from './panic.js'

const {smoothstep}=MathUtils
const PACKET = -1.55

function floatPacket(n) {
  const m=n.packet,t=n.ctx.wl.value.y
  const x=-.32+.044*Math.sin(t*1.23),z=PACKET*n.entry+.045*Math.cos(t*1.31)
  const a=z*1.7+t*2.1,b=x*4+z*.8-t*2.9
  const chop=n.dr.water.U.uAg.value
  const level=n.dr.water.depth(x,z,n.dr.level)
  const height=(Math.sin(a)*.007+Math.sin(b)*.005)*chop*smoothstep(level,0,.08)
    -x*n.ctx.sway.value.x*.35*smoothstep(level,0,.12)
  m.userData.water.value.set(level,t)
  m.visible=true
  m.position.set(x,Math.max(.023,level+height+.009),z)
  m.rotation.set(-Math.PI/2+.056+.047*Math.cos(a),n.entry<0?.29:Math.PI+.29,.043*Math.cos(b),'YXZ')
}

export function canTake(n) {
  return n.kind==='flood' && n.started && n.dr.water.depth(-.32,PACKET*n.entry,n.dr.level)>.045 && !n.wait && !n.asleep && !n.gift.collected &&
    Math.abs(n.entry*n.me.z-PACKET)<1.86
}

export function pickUp(n) {
  if (!canTake(n)) return false
  n.gift.collected=true
  n.ranked?.mark('packet')
  n.gift.foundAt=n.age
  n.packet.visible=false
  n.dr.goal=1.2
  n.dr.rate=.21
  n.snd.play('slosh',{g:.34,rate:.84,pan:-.2,must:true})
  n.snd.cloth(.21,.19)
  return true
}

export function resetEncounter(n) {
  n.packet.visible=false
  n.walker=null
  n.cut?.remove()
  n.cut=null
  n.cutAt=n.doorTap=null
  n.revealed=false
}

export function encounter(n) {
  if(n.wait || !n.started || n.complete) return
  const {gift,age,me,entry}=n
  if(n.kind==='flood' && !gift.collected) {
    floatPacket(n)
    // F takes it early. Swimming into the wrapper also catches it, so
    // sprinting or playing one-handed never silently loses the side story.
    if(me.z*entry>=PACKET-.37) pickUp(n)
  }
  if(n.kind!=='shadow' || n.revealed && !n.cut) return
  if(n.cutAt==null) {
    // The door answers the last tap on the glass. For one beat Kai can
    // see through it. The silhouette appears only inside the outage.
    if(me.z*entry>=-8.05 && !n.doorTap) {
      n.doorTap=age
      n.snd.play('palm',{pan:-.84,g:.35,rate:.72,rev:.22,must:true})
    }
    if(n.doorTap) {
      const u=age-n.doorTap
      const dim=smoothstep(u,0,.33)*(1-smoothstep(u,.34,.93))
      n.lit[0]*=1-dim*(n.calm?.19:.52)
      n.ctx.dim.value=n.lit[0]
    }
    if(me.z*entry < -5.32) return
    n.cutAt=age
    n.cut=eyelids(true)
    n.snd.play('relay',{g:.27,rate:.63,rev:.2,must:true})
    n.snd.hum(.04)
    n.snd.sceneChange('silence')
    n.snd.focus(1)
  }
  const t=age-n.cutAt
  const end=n.calm?.98:.52
  const dark=smoothstep(t,0,n.calm?.4:.084)*(1-smoothstep(t,end,n.calm?1.55:.59))
  n.cut?.draw(dark)
  if(t>=end && !n.revealed) {
    if(!n.shock) {
      n.snd.hum(1)
      n.snd.sceneChange('shadow')
      n.snd.play('relay',{g:.36,rate:1.17,rev:.08,must:true})
      shock(n,'shadow')
    }
    // Commit the apparition under the black frame. The camera and
    // heartbeat start at the cut, never on entry to the empty car.
    n.revealed=true
  }
  if(!dark && n.revealed) {
    n.cut?.remove()
    n.cut=null
  }
}
