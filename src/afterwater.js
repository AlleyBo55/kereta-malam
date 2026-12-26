import { Vector4 } from 'three'

// Keep the puddle at a physical gangway mark across the 20.1 m rake wrap.
// The wet shoes leave a short trail where Kai actually stepped.
const spill=new Vector4()
export const washUniforms={uSpill:{value:spill}}
const clamp=x=>Math.min(1,Math.max(0,x))

export function carryWater(story) {
  const n=story.n, f=n.floodExit
  if(!f || n.complete || n.wait || n.puzzle) {
    spill.set(0,0,0,0)
    return
  }
  const {snd}=n
  const once=(key,action)=>{
    if(f[key]) return
    f[key]=true
    action()
  }
  const say=(id,en,seconds,cue)=>{
    if(story.readout.hidden || story.time>=story.until || story.speaker==='Kai  /  Thought')
      story.tell('Kai  /  Thought',en,seconds,id,cue)
  }
  const play=(name,g,rate,options={})=>snd.play(name,{g,rate,rev:.14,must:true,...options})
  if(!f.crossed) {
    once('valve',()=>{
      play('clack',.32,.71,{pan:.49})
      play('gush',.32,.79,{pan:.28,dur:2.45,lp:2450})
    })
    if(f.progress>.29) once('emerge',()=>{
      play('slosh',.37,.87,{pan:-.17,dur:.84})
      play('breath',.33,1.23,{bus:snd.exertion,rev:0,off:.36,dur:1.43})
      say('Airnya surut… Oke, kaki gue udah napak.','The water’s going down… I can touch the floor again.',2.15,'rise')
    })
    if(f.stepping>.14) once('sill',()=>{
      play('step',.33,1.03)
      play('slosh',.31,1.23,{dur:.37})
    })
  } else {
    once('landed',()=>{
      play('step',.39,.79,{pan:.14})
      play('slosh',.29,1.15,{dur:.46,pan:.16})
      play('cloth',.25,.83,{rev:.04})
      snd.drip(3,-.42)
    })
    if(f.after>.48 && (n.sceneLine?.key!=='rise' || story.time>=story.until)) once('sleeve',()=>{
      play('breath',.22,.96,{bus:snd.exertion,rev:0,dur:1.34})
      say('Gue basah kuyup. HP gue… kok masih nyala?','I’m soaked. My phone… how’s it still on?',2.4,'wet')
    })
  }
  const fill=f.crossed?1:clamp((f.progress-.51)/.42)
  const run=f.crossed?1-Math.exp(-f.after*1.17):0
  spill.set(f.dir,fill,1.55+run*1.87,f.crossed ? f.after : -1)
}

export const SPILL_F=`
  uniform vec4 uSpill;
`

export const SPILL=`
  if(uSpill.y>.002 && vKrlW.y<.036) {
    // Before crossing the puddle is visible through the next doorway.
    float fore=(vKrlW.z+vCarOffset)*uSpill.x;
    float dist=fore+(uSpill.w<0.?-10.05:10.05);
    if(dist>-.27 && dist<9.75){
      vec2 q=vec2(vKrlW.x,vKrlW.z+vCarOffset);
      float a=max(0.,uSpill.w), x=q.x;
      float ripples=sin(17.*dist+2.*sin(8.*x)-a*6.7)*exp(-.87*max(0.,a));
      float uneven=.09*sin(13.7*dist-6.*x)+.046*cos(37.*x+7.*dist)+.021*sin(43.*dist-9.*x);
      float width=.31+.31*smoothstep(.24,1.36,dist)+uneven;
      float run=uSpill.z*uSpill.y-dist+.21*cos(x*11.)+.45*uneven;
      float river=min(width-abs(x),run+.038*ripples);
      float pool=smoothstep(-.018,.021,river);
      float spatter=smoothstep(.68,.86,texture2D(uNk,q*1.33).r)*
        smoothstep(-.28,-.017,river)*(1.-pool);
      float wet=max(pool,.74*spatter);
      vec3 viewSpill=normalize(cameraPosition-vec3(x,vKrlW.y,q.y));
      float line=abs(x-2.17*viewSpill.x/max(.12,abs(viewSpill.y))+.055*ripples);
      float strip=exp(-12.*abs(line-.57));
      float bank=exp(-abs(river)*92.);
      float sheen=pow(1.-abs(viewSpill.y),3.);
      outgoingLight*=1.-wet*.49;
      outgoingLight+=uSpill.y*vec3(.38,.71,.78)*
        ((.023+.038*sheen+.134*strip+.012*ripples)*wet+.042*bank);
    }
  }
`
