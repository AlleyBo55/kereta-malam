import { SPILL, SPILL_F, washUniforms } from './afterwater.js'
import { Vector4 } from 'three'
import { hidePresence, posePresence } from './shadow-presence.js'

// Her mark stays beside the sliding doors as the player passes and returns.
// Body, cast shadow and reflection share one fixed transform throughout.
export const walker={
  ...washUniforms,
  uWalk:{value:new Vector4()},
  uSoles:{value:[new Vector4(),new Vector4()]}
}
const footprints=new WeakMap()
// Fit each footprint to the actual posed toes and heel once, including
// the slight rotation of the forward foot and the offset between feet.
function soles(mesh) {
  if(footprints.has(mesh)) return footprints.get(mesh)
  const {position, surface}=mesh.geometry.attributes
  const contacts=[-1,1].map(side=>{
    let toe=-Infinity, heel=Infinity, sx=0,sz=0,sxz=0,szz=0,count=0
    for(let j=0;j<position.count;j++) {
      const x=position.getX(j)*mesh.scale.x, y=position.getY(j)*mesh.scale.y, z=position.getZ(j)*mesh.scale.z
      if(y>.053 || x*side<=0) continue
      const material=surface?.getX(j) ?? 1
      if(material!==2 && material!==8 && material!==1)continue
      toe=Math.max(z,toe)
      heel=Math.min(z,heel)
      sx+=x; sz+=z; sxz+=x*z; szz+=z*z; count++
    }
    if(!count) return new Vector4(side*.123,.081+side*.043,0,.125)
    const slope=(sxz-sx*sz/count)/Math.max(.00001,szz-sz*sz/count)
    const mid=(heel+toe)/2
    return new Vector4(sx/count+slope*(mid-sz/count),mid,slope,(toe-heel)*.5)
  })
  footprints.set(mesh,contacts)
  return contacts
}

function encounter(n) {
  const dir=-n.entry
  const a={
    round:n.round, age:n.age, dir, z:2.41*dir, side:-.87*dir,
    close:false, guide:false,
  }
  n.snd?.stalk?.(0)
  return a
}

export function walkingShadow(n) {
  const u=walker.uWalk.value
  if(n.kind!=='shadow' || !n.started || n.complete) {
    n.walker=null
    hidePresence()
    u.set(0,0,0,0)
    return
  }
  let a=n.walker
  if(!a || a.round!==n.round || n.age<a.age) a=n.walker=encounter(n)
  a.age=n.age
  const m=n.me
  a.guide=!!n.gift?.given
  const dx=m.x-a.side, dz=m.z-a.z
  const range=Math.hypot(dx,dz)
  const sight=dx*Math.sin(m.yaw)+dz*Math.cos(m.yaw)
  if(!a.close && !n.wait && !a.guide && sight>.5*range && range<1.94) {
    a.close=true
    a.closeAt=n.age
    if(!n.calm) n.snd?.presence?.(-a.dir*.58)
  }
  u.set(a.z,a.dir,a.guide ? 2 : 1,a.side)
  const body=posePresence(n,a)
  if(body) walker.uSoles.value=soles(body)
}

export const WALK_F=SPILL_F+'uniform vec4 uWalk, uSoles[2];'
export const WALK=SPILL+`
  if(uWalk.z>.5 && vRw<.5){
    vec2 floorDelta=vec2(vKrlW.x-uWalk.w,vKrlW.z-uWalk.x)*uWalk.y;
    if(vKrlW.y<.036){
      vec2 local=mat2(.745,.667,-.667,.745)*floorDelta;
      float contact=0.;
      for(int i=0;i<2;i++) {
        vec4 foot=uSoles[i];
        vec2 q=local-foot.xy;
        q.x-=foot.z*q.y;
        q.y/=max(.085,foot.w);
        q.x/=.056+.012*smoothstep(-.1,.58,q.y);
        float d=dot(q,q);
        float sole=1.-smoothstep(.36,1.52,d);
        contact=max(contact,.64*sole+.35*exp(-.28*d));
      }
      float pool=exp(-dot(floorDelta*vec2(.77,.56),floorDelta));
      float along=-floorDelta.y;
      float width=.25+.025*along+.017*sin(floorDelta.x*61.);
      float trail=(1.-smoothstep(width,width+.06+.065*abs(along),abs(floorDelta.x-.087*along)))*
        smoothstep(-.12,.07,along)*(1.-smoothstep(1.02,1.72,along));
      outgoingLight+=vec3(.021,.033,.031)*pool;
      trail*=.49+.51*smoothstep(.0,.13,abs(local.x));
      outgoingLight*=(1.-contact)*(1.-.72*trail);
    } else if(floorDelta.x<-.26 && vKrlW.y<2.03){
      // An oblique silhouette on the seats, steel and glass, loosening
      // around the two calves and darkening where the hair overlaps.
      float h=vKrlW.y;
      float edge=.245-.086*smoothstep(.1,.99,h)+.101*smoothstep(1.03,1.23,h)
        -.148*smoothstep(1.41,1.61,h)-.137*smoothstep(1.7,1.91,h);
      float d=abs(floorDelta.y-.29*floorDelta.x+.18*h);
      float legs=smoothstep(.0,.102,d)+.22;
      outgoingLight*=1.-.69*(1.-smoothstep(edge-.06,edge+.09,d))*
        smoothstep(.26,.51,-floorDelta.x)*mix(min(1.,legs),1.,smoothstep(.51,.72,h));
    }
  }`
