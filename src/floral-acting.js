// The FBX's own locomotion-free idle. Layer the interaction on its moving
// pivots so the elbows keep their length and the feet stay on the floor.
import {Euler,Matrix4,Quaternion,Vector3,MathUtils} from 'three'
const {sin}=Math
const {damp,smoothstep}=MathUtils
export function performance(rig,body,guide) {
  const {clip,pivots,frames}=rig
  const rest=pivots.map(p=>new Vector3(...p)), bones=rest.map(()=>new Matrix4())
  const stride=12*bones.length
  function idle(seconds){
    const frame=(seconds*10)%(frames-1), lo=Math.floor(frame), f=frame-lo
    for(let i=0;i<bones.length;i++){
      const out=bones[i].elements, start=lo*stride+12*i
      for(let j=0;j<12;j++){
        const a=start+j
        out[(j%4)*4+(j>>2)]=clip[a]+(clip[a+stride]-clip[a])*f
      }
    }
  }
  idle(0)
  body.material.uniforms.bones={value:bones}
  const anchor=new Vector3(),move=new Vector3(),delta=new Matrix4(),angles=new Euler()
  const rotation=new Quaternion(),aim=new Quaternion(),u=new Vector3(),v=new Vector3()
  function joint(out,i){return out.copy(rest[i]).applyMatrix4(bones[i])}
  function apply(i,end){for(;i<=end;i++)bones[i].premultiply(delta)}
  function rotate(i,end,q){
    joint(anchor,i)
    delta.makeRotationFromQuaternion(q)
    move.copy(anchor).applyMatrix4(delta)
    delta.setPosition(anchor.sub(move))
    apply(i,end)
  }
  function bend(i,end,x,y,z){
    rotate(i,end,rotation.setFromEuler(angles.set(x,y,z,'YXZ')))
  }
  function direct(i,next,end,x,y,z,k){
    if(k<.001)return
    joint(u,next).sub(joint(v,i)).normalize()
    aim.setFromUnitVectors(u,v.set(x,y,z).normalize())
    rotate(i,end,rotation.identity().slerp(aim,k))
  }
  const palm=new Vector3(),across=new Vector3(),up=new Vector3(0,1,0),axis=new Vector3()
  return ({t,dt,w,change,asking,point,offer,nod,amount,dist,line,kept,look,breath,shift,wink})=>{
    idle(t*(guide?1:.64))
    body.material.uniforms.wink.value=wink
    // Let her notice the player before the arm moves. Hold out the hand
    // between lines, then close the fingers when the packet reaches it.
    const receive=smoothstep(change,0,.55)
    const want=kept?0:asking?.86+.14*offer:change?1:
      .46*(1-smoothstep(dist,1.4,4))+.34*(line==='ghostCall'?1:0)
    w.reach=damp(w.reach||0,want,change?11:4,dt)
    const reach=w.reach
    const lift=guide?.0095:.012
    delta.makeTranslation(shift*.011*amount,lift*breath,.006*breath)
    apply(2,43)
    delta.makeTranslation(0,.004*breath,.003*breath)
    apply(6,43)
    const lean=guide?.025+.058*nod:.085+.105*reach+.024*sin(t*1.6)*amount
    bend(2,43,lean,.22*look.x+point*.26,amount*.023*shift-(guide?0:.046*reach))
    // A ghost that lifts her gaze late, with the head still slightly askew.
    w.declined=damp(w.declined||0,kept?1:0,2.6,dt)
    const liftChin=guide?0:.36*(1-smoothstep(t,.54,1.77))-.045+.31*w.declined
    const roll=guide?look.z:look.z-.15-.14*reach+.09*sin(.85*t)*amount
    bend(4,5,look.y-lean+liftChin+(guide?0:.15*receive),look.x*.77,roll)
    body.material.uniforms.freed?.value.set(guide?point:reach,guide?w.gratitude||0:0)
    if(!guide){
      direct(7,8,24,.52,-.74,.59+.57*reach,reach)
      direct(8,9,24,-.45,.95+.36*offer,1,reach)
      direct(9,16,24,-.36,.27-.31*receive,1,reach)
      // Turn the actual palm plane upward and relax her fingers where the
      // packet rests. The direction changes with the underlying idle pose.
      joint(across,13).sub(joint(v,22))
      joint(axis,16).sub(joint(v,9)).normalize()
      u.crossVectors(axis,across).normalize()
      v.copy(up).addScaledVector(axis,-axis.y).normalize()
      const twist=Math.atan2(across.crossVectors(u,v).dot(axis),u.dot(v))
      rotate(9,24,rotation.setFromAxisAngle(axis,twist*reach))
      const grip=smoothstep(change,.54,.74)
      for(let i=13;i<25;i+=3)bend(i,i+2,-(.16*reach*(1.-receive)+.38*grip),0,0)
      joint(palm,9).lerp(joint(u,16),.76)
      palm.applyQuaternion(body.quaternion).add(body.position)
      w.palm=palm
    }else{
      // Recognition, a hand over the heart, then an open palm down the aisle.
      w.palm=null
      const gratitude=w.gratitude=damp(w.gratitude??0,line==='guideHome'?1-point:change?.92:line?.96:0,3.7,dt)
      // The hand travels out in front first, never through her clothes.
      const out=smoothstep(gratitude,0,.45), up=smoothstep(gratitude,.25,.95)
      direct(26,27,43,-.39,-.95,.36,gratitude)
      direct(27,28,43,-.30,-.42,1,out)
      direct(27,28,43,.66,.90,.36,up)
      direct(28,35,43,.92,.34,-.17,up)
      direct(7,8,24,1,-.41,.19,point)
      direct(8,9,24,1,.34,-.49,point)
      direct(9,16,24,1,.21,-.39,point)
      bend(9,24,0,.09*point,.58*point)
    }
  }
}
