import { Vector4, MathUtils } from 'three'
import { shock } from './panic.js'
import { seesPocong } from './pocong.js'

// A frozen line, in carriage coordinates. When Kai looks back, wet soles
// appear in sequence, travelling from the threshold towards his last step.
export const bleed={value:0}
export const trail={value:new Vector4()}
export function footprints(n,dt) {
  if (n.kind!=='blood' || n.wait || !n.started || n.complete) {
    bleed.value=0
    trail.value.set(0,0,0,0)
    n.prints=null
    return
  }
  // Reduced motion shows the full stain from the outset.
  bleed.value=n.calm ? 1.1 : Math.min(1.1,.18+n.scareAge*.064)
  const m=n.me, lookingBack=Math.cos(m.yaw)*n.entry>.22
  let h=n.prints
  if (!h || h.round!==n.round) {
    h=n.prints={round:n.round,t:0,heel:-1,seen:false}
  }
  if (!n.inspected && !n.preview) return
  if(!h.heard) {
    h.heard=true
    n.snd.play('slosh',{at:[.2,-1,2.8],g:.26,lp:1600,rev:.45,dur:.29,must:true})
  }
  if(!h.seen) {
    if(!lookingBack && m.vz*n.entry>=-.25) return
    h.seen=true
    h.distance=MathUtils.clamp(10.05 + m.z*n.entry, 4.4, 19.8)
    h.count=Math.max(5, Math.floor((h.distance-1.1)/.59))
    h.period=Math.min(.32,1.92/h.count)
  }
  // Backpedalling can start the trail. The figure itself has to enter
  // Kai's view before he can recognise it, react or address it.
  if(!h.sighted && seesPocong(n)){
    h.sighted=true
    shock(n,'pocong')
  }
  h.t+=dt
  const beat=h.t/h.period
  const i=Math.min(h.count,Math.floor(beat))
  const spacing=(h.distance-.94)/h.count
  trail.value.set(Math.min(beat,h.count+1),n.entry,spacing,h.count)
  if(i!==h.heel) {
    h.heel=i
    const g=.13+.31*i/h.count
    n.snd.play('step',{g,rate:1.14-.23*i/h.count,pan:i%2?-.27:.27,rev:.26,lp:2550,must:true})
    n.snd.play('slosh',{g:g*.5,dur:.13,lp:2900,rate:1.18,rev:.08})
    if(i===h.count) {
      h.hit=true
      n.snd.play('palm',{g:.46,pan:-.79,rev:.17,must:true})
    }
  }
  if(!n.calm) n.ctx.pass.value.set(n.entry*(.48+i*spacing-10.05), .55*(1-MathUtils.smoothstep(beat,h.count,h.count+2)))
}
