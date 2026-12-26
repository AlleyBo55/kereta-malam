import { Vector3 } from 'three'

// The body stays planted beside the door. The main camera and reflected
// camera share the same animated pose, water tracks and broken edges.
export const ghostUniforms = {uApparition:{value:new Vector3()}}
export function ghostTime(n) {
  const age = Math.max(0,n.age-(n.shock?.start??0))
  ghostUniforms.uApparition.value.set(n.calm ? 0 : n.age,
    n.calm ? 0 : Math.exp(-age*2.4),n.calm ? 0 : 1)
}
export const apparitions = `
  uniform vec3 uApparition;
  float fleck(vec3 at) {
    at=fract(at*vec3(.1031,.11369,.13787));
    at+=dot(at,at.yzx+19.19);
    return fract((at.x+at.y)*at.z);
  }
`

export const shadeGhost = `
    if(!guide) {
      float seconds=uApparition.x;
      float reveal=uApparition.y;
      float drift=seconds*.039;
      vec2 vertical=vec2(p.x*5.9+z*4.81+noise.r*.053,y*.82-drift);
      vec3 stain=texture2D(grain,vertical).rgb;
      float streak=texture2D(grain,vertical*vec2(4.1,.73)+vec2(.47,-drift)).r;
      float boundary=.292+.34*(stain.g-.5)+.18*(streak-.5)+.061*sin(42.*p.x-13.*z);
      float fullness=smoothstep(boundary-.19,boundary+.185,y);
      // Frayed cloth vanishes in strips. A stable object-space stipple
      // reveals the real floor and the gangway through the lowest fibres.
      if(cloth && y<.68 && fullness < fleck(floor(p*390.))) discard;
      float dim=dot(c,vec3(.25,.62,.13));
      float edgeLight=pow(1.-light(geometric,V),2.26);
      float breath=.92+.08*cos(seconds*1.73);
      vec3 chill=vec3(.41,.76,.78);
      c=mix(c,vec3(.57,.79,.81)*dim,.73);
      if(cloth) {
        float wisp=smoothstep(.38,.87,stain.g*.62+streak*.38);
        float up=smoothstep(.41,1.12,y);
        float weep=smoothstep(.06,.69,wisp+.26*noise.b)*(.44+.38*(1.-up));
        c*=vec3(.61,.81,.87)*(1.-weep)*(.57+.45*up);
        c+=chill*(.12*edgeLight+.042*(1.-fullness)+.027*wisp)*breath;
        c+=vec3(.074,.119,.123)*pow(1.-fullness,2.);
      } else if(id<2.5) {
        // Pooled shadows under the eyes and water tracking down the arms.
        float front=smoothstep(.061,.107,z);
        float hollow=bell(face-vec2(.033,.002),vec2(.027,.020));
        float runnel=bell(face-vec2(.036,-.033),vec2(.017,.053));
        float drip=smoothstep(.20,.79,streak+.13*sin(721.*p.x));
        float socket=front*min(.996,1.37*hollow+.85*runnel*drip);
        c*=mix(vec3(.54,.72,.72),vec3(.22,.37,.41),1.-smoothstep(.67,1.38,y));
        c*=(1.-socket)*(.66+.43*stain.b);
        c+=chill*edgeLight*.083*(1.-socket);
      } else if(id>11.5 && id<12.5) {
        vec2 uv=aux.xy-vec2(.502-.022*sign(p.x),.492);
        float r=length(uv);
        float pin=1.-smoothstep(.026,.043+.23*fwidth(r),r);
        c=vec3(.0009,.0018,.0024)+vec3(.65,.92,.84)*
          (pin*(.68+.77*reveal)+.14*exp(-r*r*123.))*breath;
      } else if(id>12.5) {
        c=c*vec3(.67,.81,.76)+vec3(.009,.012,.010);
      } else {
        c*=.58;
        c+=chill*(.034*edgeLight+.009*streak)*stain.r;
      }
      // Negative afterglow of the overhead tube at the first reveal.
      c*=1.-.56*reveal;
      c+=chill*(.018+.28*reveal)*edgeLight;
    }
`
