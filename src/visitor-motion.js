// One performance is shared by the aisle and its reflections. The new
// passenger uses bones. The alternate cast below uses vertex deformation.
import { MathUtils, Vector4 } from 'three'
const {clamp, smoothstep, damp} = MathUtils
const {sin,cos} = Math

export const performanceUniforms = {
  voiceShape:{value:new Vector4()}, // jaw, round, lip seal, cheek
  look:{value:new Vector4()},       // yaw, pitch, roll, blink
  gesture:{value:new Vector4()},    // breath, weight shift, forearm, wrist
  attention:{value:new Vector4()}   // eye lead, brow, hair drag, lean
}

export const visitorRig = `
  uniform vec4 voiceShape,look,gesture,attention;
  mat2 turnJoint(float angle){
    float c=cos(angle),s=sin(angle);
    return mat2(c,s,-s,c);
  }
  void perform(inout vec3 q, inout vec3 normalDir, vec3 rest, float part, bool hood, bool guide, vec2 chart) {
    float jaw=voiceShape.x, roundLip=voiceShape.y, seal=voiceShape.z;
    float x=abs(rest.x);
    float lipY=hood?1.4756:(guide?1.550:1.581);
    float front=smoothstep(hood?.028:.048,hood?.070:.089,rest.z);
    if(part==1. && front>0.){
      // Keep the nose still. The lower lip follows the jaw, the upper lip
      // lifts independently, and both come forward on rounded vowels.
      float y=rest.y-lipY;
      float mouth=front*(1.-smoothstep(.012,.042,x))*(1.-smoothstep(.004,.023,abs(y)));
      // The lip loops overlap in Y. Separate them along the face UV seam
      // (and its duplicate on the inside of the mouth), not a horizontal cut.
      float split=hood?(abs(chart.x-.5)<.08?.77037:.748):.414;
      float lower=1.-smoothstep(-.0012,.0012,y);
      float rim=(1.-smoothstep(.014,.021,x))*(1.-smoothstep(.006,.015,abs(y)));
      if(hood || chart.y<.75) lower=mix(lower,1.-step(split,chart.y),rim);
      float chin=front*lower*smoothstep(-.078,-.034,y)*(1.-smoothstep(.030,.074,x));
      float corner=mouth*smoothstep(.006,.026,x);
      float tilt=hood?(guide?.072:-.137):(guide?.044:-.092);
      float open=jaw*(guide?.0076:.009);
      float dy=-open*chin+.0017*jaw*mouth*(1.-lower)+(hood?.0017:.0034)*seal*mouth*(lower*2.-1.);
      dy+=corner*(.0027*voiceShape.w-.004*roundLip-.0025*jaw);
      q.xy+=vec2(-tilt*dy-rest.x*mouth*(.32*roundLip+.09*jaw),dy);
      q.z+=.0045*mouth*roundLip-.0028*jaw*chin+.0018*seal*mouth;
      float brow=(1.-smoothstep(.008,.024,abs(y-.082)))*(1.-smoothstep(.010,.034,abs(x-.032)));
      q.y+=front*brow*attention.y*.003;
    } else if(part>=13.) {
      float lower=part==14.?.72:1.-step(hood?.75:.76,chart.y);
      q.y-=jaw*(guide?.008:.009)*lower;
      q.z-=.0028*jaw*lower;
    }
    if(part==12.) q.x+=.002*attention.x;

    // Elbow and wrist pivots move jacket, hand and cuff together. The
    // guide opens her palm down the aisle. The visitor reaches for the gift.
    if(guide){
      float arm=smoothstep(.18,.30,q.x)*smoothstep(.78,1.,q.y)*(1.-smoothstep(1.26,1.42,q.y));
      float hand=smoothstep(.435,.548,q.x)*arm;
      mat2 wrist=turnJoint(gesture.w*hand),elbow=turnJoint(gesture.z*arm);
      vec2 joint=vec2(.29,1.075);
      q.xy=vec2(.515,1.154)+wrist*(q.xy-vec2(.515,1.154));
      q.xy=joint+elbow*(q.xy-joint);
      normalDir.xy=elbow*wrist*normalDir.xy;
    } else {
      float arm=smoothstep(.139,.207,q.x)*(1.-smoothstep(.91,1.17,q.y))*smoothstep(.57,.69,q.y);
      mat2 reach=turnJoint(-gesture.z*arm);
      q.yz=vec2(1.04,.012)+reach*(q.yz-vec2(1.04,.012));
      normalDir.yz=reach*normalDir.yz;
    }

    // Follow the neck up into the skull. Rotate normals with the mesh and
    // let the loose ends of the hair lag behind the turn.
    float neck=hood?1.437:1.474;
    vec3 pivot=vec3(hood && guide?-.011:0.,neck,.012);
    float head=smoothstep(neck-.076,neck+.021,position.y);
    if(part==3.||part==4.||part==9. && !hood){
      q.x+=attention.z*(1.-smoothstep(neck-.055,neck+.12,q.y));
    }
    if(head>0.){
      mat2 yaw=turnJoint(look.x*head),pitch=turnJoint(look.y*head),roll=turnJoint(look.z*head);
      q-=pivot;
      q.yz=pitch*q.yz; q.zx=yaw*q.zx; q.xy=roll*q.xy;
      normalDir.yz=pitch*normalDir.yz; normalDir.zx=yaw*normalDir.zx; normalDir.xy=roll*normalDir.xy;
      q+=pivot;
    }
    float torso=smoothstep(.81,1.36,position.y);
    float rib=torso*(1.-smoothstep(1.28,1.49,position.y))*(1.-smoothstep(.12,.23,abs(position.x)));
    q.y+=.006*gesture.x*torso;
    q.z+=.006*gesture.x*rib+attention.w*torso;
    q.x+=gesture.y*smoothstep(.12,.92,position.y)*(1.-.35*torso);
  }
`

const beat=(t,start,peak,end)=>smoothstep(t,start,peak)*(1-smoothstep(t,peak,end))

// A conversation holds the journey clock, but the actor and audio keep
// their own time. Pause freezes both, including the middle of a syllable.
export function performVisitor(story,cam,dt) {
  const n=story.n, w=n.walker
  if(!w || !n.revealed || n.kind!=='shadow') return
  const guide=w.guide, speaking=w.line
  const t=w.playTime=(w.playTime||0)+dt
  const s=n.snd, u=performanceUniforms
  const at=speaking ? (speaking.source && s.c.state==='running' ? s.now()-speaking.start : t-speaking.at) : -1
  const active=!!speaking && at>=0 && at<speaking.duration
  let jaw=0, round=0, seal=0
  if(active) {
    const shape=speaking.shape
    const f=clamp(at*30,0,shape.length/3-1), i=Math.floor(f)*3, j=Math.min(i+3,shape.length-3)
    jaw=MathUtils.lerp(shape[i],shape[j],f%1)
    round=MathUtils.lerp(shape[i+1],shape[j+1],f%1)
    seal=MathUtils.lerp(shape[i+2],shape[j+2],f%1)
  }
  const line=active?speaking.key:''
  const asking=story.dialogue.live && story.dialogue.kind==='offer'
  const replying=line==='guideHome'
  const change=story.exchange && !story.exchange.pocong ? story.exchange.t : 0
  const close=asking || change>0 || (guide && story.framedYaw!=null && (story.replyAt || replying))
  const amount=n.calm?.3:1
  const dx=cam.position.x-w.side, dz=cam.position.z-w.z
  const dist=Math.hypot(dx,dz)
  const angle=Math.atan2(dx*w.dir,dz*w.dir)
  const portrait=cam.aspect<.8
  const difference=clamp(angle-.73,-.71,.71)
  // Keep her face and hands clear of the hanging grips.
  const viewTurn=w.act ? (guide?(portrait?-.47:-.18):.125) : guide ? (portrait ? -.22 : clamp(difference,-.19,.19)) : clamp(difference,-.3,.3)
  // On opting in, hold a chest-up composition clear of the subtitle strip.
  // Forward movement and mouse look immediately return control to Kai.
  w.focus=close?1:Math.max(0,(w.focus||0)-dt*(n.calm?100:story.framedYaw==null?5:1.45))
  if(w.focus>0) {
    const f=smoothstep(w.focus,0,1)
    const aim=.73+viewTurn
    const height=w.act ? (portrait?clamp(.67/cam.aspect,1.29,1.68):1.05) : portrait ? (guide?clamp(.74/cam.aspect,1.31,1.64):1.08) : guide ? .92 : .80
    const radius=height/(2*Math.tan(cam.fov*Math.PI/360))
    const side=w.act ? (portrait?(guide?.094:.07):.04) : guide ? (portrait?.126:.052) : 0
    const targetY=w.act ? (portrait?1.42:1.355) : guide ? (portrait?1.283:1.417) : 1.563-height*(portrait?.23:.205)
    const eye=w.act ? 1.518 : portrait && guide ? 1.487 : 1.599
    const x=w.side+w.dir*radius*sin(aim), z=w.z+w.dir*radius*cos(aim)
    const yaw=Math.atan2(x-w.side-w.dir*side,z-w.z)
    const delta=yaw-cam.rotation.y
    cam.rotation.y+=Math.atan2(sin(delta),cos(delta))*f
    cam.rotation.x+=(Math.atan2(targetY-eye,radius)-cam.rotation.x)*f
    cam.rotation.z*=1-f
    cam.position.x+=(x-cam.position.x)*f
    cam.position.y+=(eye-cam.position.y)*f
    cam.position.z+=(z-cam.position.z)*f
  }

  const blink=t%(guide?10.9:13.6)
  const lids=guide ? Math.max(beat(blink,2.41,2.49,2.62),beat(blink,6.78,6.86,7.01),beat(blink,7.13,7.20,7.32)) :
    beat(blink,8.48,8.63,8.97)
  const breathe=sin(t*(guide?1.75:1.19)+.24*sin(.87*t))
  const shift=sin(.92*t)+.36*sin(2.13*t+.7)
  const point=replying ? smoothstep(at,1.03,1.88)*(1-smoothstep(at,2.96,3.74)) : 0
  const nod=replying ? beat(at,.05,.42,.87)+.62*beat(at,5.1,5.65,6.14) :
    line==='ghostMemory' ? beat(at,1.82,2.49,3.32) : 0
  const offer=line==='ghostAsk'?beat(at,.7,2.11,3.33):0
  const follow=close ? viewTurn : difference*(1-smoothstep(dist,3,6))
  const target=follow*.79+point*.46
  const look=u.look.value
  const prior=w.turn??0
  w.turn=damp(prior,target,guide?6:3.6,dt)
  const tilt=guide?.037*shift-.065*nod:.049*sin(t*.71)+.088*offer
  const down=.034*breathe+.104*nod+.13*offer+.028*jaw+(guide?0:.22*change)
  look.set(w.turn+.023*amount*sin(t*1.82),down*amount,tilt*amount,lids)
  const hand=guide ? -.39+.47*point+.042*shift : .045+.14*offer+.7*smoothstep(change,0,.62)
  w.hand=damp(w.hand??hand,hand,9,dt)
  u.gesture.value.set(amount*breathe,amount*(guide?.017:.009)*shift,w.hand,amount*(.19*point+.052*sin(t*1.98)))
  u.attention.value.set(clamp((target-w.turn)*3+.34*sin(t*1.12),-1,1),
    nod+.73*offer+.15*shift,amount*(.0017*shift-.072*(w.turn-prior)),amount*(.005*breathe+.032*offer+.043*change))
  u.voiceShape.value.set(damp(u.voiceShape.value.x,jaw,48,dt),round,seal,
    (guide?.49:.25)+.3*nod+.17*breathe)
  w.act?.({t,dt,w,change,asking,point,offer,nod,amount,dist,line,kept:n.gift.kept,
    look,breath:amount*breathe,shift,wink:n.gift.wink||0})
}
