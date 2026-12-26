import { MathUtils } from 'three'

const {smoothstep,clamp}=MathUtils

// A single travelling bore. Positive distance is beyond the steep face.
// Return relative height and its derivative so reflections follow the mesh.
// The side walls retard the crest and the spent water rolls back behind it.
export const WAVE = `
  uniform vec4 uSurge;
  float krlFront(vec2 p){
    return (p.y-uSurge.x)*uSurge.y+.19*p.x*p.x+.06*sin(5.6*p.x);
  }
  vec2 krlWave(float d){
    float k=d>0.?4.8:1.65;
    float face=exp(-k*d*d);
    float tail=.32*exp(-2.6*(d+1.55)*(d+1.55));
    float roll=.13*exp(-2.*(d+2.95)*(d+2.95));
    return vec2(face+tail+roll,-2.*k*d*face-5.2*(d+1.55)*tail-4.*(d+2.95)*roll);
  }
  float krlLift(vec2 p){
    if(uSurge.z<=0.) return 0.;
    return krlWave(krlFront(p)).x*uSurge.z;
  }`

export function surge(n,dt) {
  let a=n.surge
  if (a && (a.round!==n.round || n.age<a.age || n.kind!=='flood' || !n.started || n.complete)) {
    a.u.set(0,0,0,0)
    for(const sound of a.sounds) sound?.stop?.()
    a=n.surge=null
  }
  if (n.kind!=='flood' || !n.started || !n.inspected || n.complete || n.wait) return
  if (n.floodExit) return
  if (!a) {
    if (!n.gift.collected || !n.dr.g.visible || n.dr.level<.045) return
    const u=n.dr.water.U.uSurge.value
    const dir=n.entry
    a=n.surge={active:true,triggered:true,caught:false,age:n.age,round:n.round,
      u,dir,z:clamp(n.me.z-2.55*dir,-9.3,9.3),t:0,sounds:[]}
    a.sounds.push(n.snd.play('gush',{g:n.calm?.23:.53,at:[-.24,-.68,2.2],rev:.33,
      rate:.78,lp:2700,dur:1.68,must:1}))
  }
  a.age=n.age
  if (!a.active) return
  a.t+=dt
  const speed=n.calm?3.1:4.35
  a.z+=a.dir*speed*dt
  const ahead=(a.z-n.me.z)*a.dir
  const end=a.z*a.dir
  // The wave always runs in carriage space. It passes a stationary player,
  // runs ahead of a sprint, and breaks against the far gangway.
  const power=smoothstep(a.t,0,.36)*(1-smoothstep(end,9.6,12.7))
  if (!a.caught && ahead>-.68) {
    a.caught=true
    a.sounds.push(n.snd.play('slosh',{g:n.calm?.2:.47,rate:.84,rev:.28,pan:.24,must:1}))
  }
  if (end>=12.7) {
    a.active=false
    a.u.set(0,0,0,0)
    return
  }
  const down=n.fatigue?.down, low=n.calm || down
  // Keep the crest below the lens after the gift raises the waterline.
  const eye=(n.me.eye ?? 1.52)-(n.calm && down ? .30 : 0)
  const lift=clamp(eye-n.dr.level-.11,0,low?.115:.37)
  a.u.set(a.z,a.dir,lift*power,(low?.39:1)*power)
  if (!n.calm && power>0) {
    // One broad sweep on the steel. No flashing, camera shake or movement.
    n.ctx.pass.value.set(a.z,.48*power)
  }
  for(const b of n.dr.water.bits) {
    const d=(b.z-a.z)*a.dir+.19*b.x*b.x
    if (Math.abs(d)>1.28) continue
    const impulse=dt*power*Math.exp(-3.2*d*d)*(low?.88:3.35)
    b.vz+=impulse*a.dir
    b.va+=impulse*b.x
  }
}

// The first breaker hits the end wall and rolls back. Once the drains
// open, walking backwards cannot refill the car. A sprint can outrun the
// timer but never the retreating edge at the gangway.
export function drain(n,dt) {
  let f=n.floodExit
  if (f?.crossed) {
    f.after+=dt
    return
  }
  const {dr,me,entry}=n
  if (n.kind!=='flood' || !dr.g.visible || !n.started || n.wait) return
  const signed=me.z*entry
  if (!f) {
    const returning=signed<=-5.25 && me.vz*entry<-.05
    if (!n.inspected || !n.gift.collected || signed<5.25 && !returning) return
    f=n.floodExit={
      dir:returning ? -entry : entry, t:0, progress:0, depth:dr.level, initial:dr.level,
      surge:0, stepping:0, crossed:false, after:0, pitch:me.tp ?? me.pit
    }
    if (n.surge) n.surge.active=false
  }
  const distance=me.z*f.dir
  f.t+=dt
  f.progress=clamp(Math.max(f.progress, f.t/3.2, (distance-5.25)/4.56),0,1)
  const p=f.progress
  f.stepping=smoothstep(distance,9.09,9.94)
  f.surge=smoothstep(p,0,.14)*(1-smoothstep(p,.31,.65))

  // Leave a shallow running sheet at the sill. The body of water keeps
  // falling even when Kai stops to look back at the broken window.
  dr.goal=MathUtils.lerp(f.initial,Math.min(f.initial,.016),smoothstep(p,.085,.96))
  dr.rate=0
  const water=dr.water
  water.ebb.set(f.dir,p)
  const crest=f.dir*(9.47-7.8*smoothstep(p,0,.76))
  const low=n.calm || n.fatigue?.down
  const eye=(me.eye ?? 1.52)-(n.calm && n.fatigue?.down ? .30 : 0)
  const height=clamp(eye-dr.goal-.14,0,low?.043:.145)
  water.U.uSurge.value.set(crest,-f.dir,height*f.surge,(low?.31:.81)*f.surge)
  // Keep drift continuous while the jets lose pressure and the water
  // pulls toward the slots beneath the last doors.
  const flow=smoothstep(p,.09,.31)*(1-smoothstep(p,.71,.95))
  for (const b of water.bits) {
    b.vz+=(f.dir*.94-b.vz)*flow*Math.min(1,dt*2.4)
    b.vx-=b.x*dt*flow*.26
  }
}
