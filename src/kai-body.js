// First-person geometry lives in carriage metres, alongside the floor, water
// and gangway. The mirror and overhead cameras do not see this cutaway rig.
import {
  BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, DoubleSide, DynamicDrawUsage,
  Float32BufferAttribute, Group, MathUtils, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  PlaneGeometry, ShaderMaterial, SrcAlphaFactor, Vector2, Vector3, Vector4, ZeroFactor
} from 'three'
import { shoe } from './kai-shoes.js'
import { PITCH } from './train.js'
import { shoeContact } from './footprints.js'
import { tex } from './load.js'

const {sin, cos, PI, abs, sqrt, atan2} = Math
const {clamp, smoothstep, lerp} = MathUtils
const tau = PI * 2
const vec = (x,y,z) => new Vector3(x,y,z)
const up = vec(0,1,0)
const delta = (a,b) => atan2(sin(b-a),cos(b-a))
const forward = a => vec(-sin(a),0,-cos(a))
const right = a => vec(cos(a),0,-sin(a))
const floorAt = ({x,z}) => x>=1.62 ? -.028 : .002 + .012*smoothstep(abs(z),9.69,9.76)
const easing = u => u*u*(3-2*u)
const rigs = new WeakMap()

const plain=(...c)=>{const t=new DataTexture(new Uint8Array(c),1,1);t.needsUpdate=true;return t}
function appearance(n){
  // In the office Kai stands in the same traced light as the furniture.
  const uniforms={grain:{value:n.ctx.noise},light:n.ctx.dim,water:{value:0},stains:{value:new Vector4()},
    denim:{value:plain(64,82,108,255)},denimN:{value:plain(128,128,255,255)},inside:{value:0},
    floorA:{value:null},floorB:{value:null},range:{value:new Vector2()},suite:{value:new Matrix4()},lights:{value:1}}
  // A scan of worn jeans: one front leg panel, from outer to inner seam.
  tex('hooded/denim.webp').then(t=>{uniforms.denim.value=t}).catch(()=>{})
  tex('hooded/denim-n.webp',{data:true}).then(t=>{uniforms.denimN.value=t}).catch(()=>{})
  const material=()=>new ShaderMaterial({
    side:DoubleSide,
    uniforms:{...uniforms,flex:{value:0},nearKnee:{value:vec()},nearHip:{value:vec()}},
    vertexShader:`
      attribute vec4 mark;
      attribute vec3 dye;
      uniform float flex;
      uniform vec3 nearKnee,nearHip;
      varying vec3 N,P,ink;
      varying vec4 panel;
      varying float crook,contact;
      void main(){
        vec3 q=position,m=normal;
        crook=0.;
        if(mark.z>.5){
          // The sole folds under the ball of the foot, so the toes stay down
          // while the heel comes up.
          float a=flex*smoothstep(.098,.150,-q.z),s=sin(a),c=cos(a);
          vec2 o=vec2(.010,-.122),d=q.yz-o;
          q.yz=o+vec2(d.x*c-d.y*s,d.x*s+d.y*c);
          m.yz=vec2(m.y*c-m.z*s,m.y*s+m.z*c);
          crook=flex*exp(-pow((-position.z-.124)*42.,2.))*smoothstep(.03,.055,position.y);
          q.y-=.0035*crook;
        }
        N=mat3(modelMatrix)*m;
        P=(modelMatrix*vec4(q,1.)).xyz;
        contact=1.;
        if(mark.z==0. && mark.y>.28){
          // The other thigh intercepts part of the soft overhead light.
          // The contact travels with the knee as the legs pass each other.
          vec3 axis=nearHip-nearKnee;
          float t=clamp(dot(P-nearKnee,axis)/max(.001,dot(axis,axis)),0.,1.);
          vec3 toLeg=nearKnee+t*axis-P;
          float d=max(.001,length(toLeg));
          float gap=d-mix(.064,.10,t);
          // The mirrored leg winds its rings in the opposite direction.
          float inward=max(0.,mark.w*dot(toLeg,N)/d);
          contact-=.46*inward*(1.-smoothstep(.004,.15,gap))*smoothstep(.28,.43,mark.y);
        }
        // The sign selects a shoe. Preserve the local height above each sole
        // so the stain stays attached through heel strike and toe-off.
        panel=vec4(mark.xyz,mark.w*(mark.z<.5 ? 1. : .01+position.y));
        ink=dye;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain,denim,denimN,floorA,floorB;
      uniform float light,water,inside,lights;
      uniform vec2 range;
      uniform mat4 suite;
      uniform vec4 stains;
      varying vec3 N,P,ink;
      varying vec4 panel;
      varying float crook,contact;
      // Tilt a normal by the slope of a pattern laid over the surface.
      vec3 relief(vec3 n,vec2 st,vec2 slope){
        vec3 a=dFdx(P),b=dFdy(P);
        vec2 u=dFdx(st),v=dFdy(st);
        vec3 t=a*v.y-b*u.y,s=b*u.x-a*v.x;
        float k=inversesqrt(max(1e-20,max(dot(t,t),dot(s,s))));
        return normalize(n-(t*slope.x+s*slope.y)*k*sign(u.x*v.y-u.y*v.x));
      }
      float ggx(vec3 n,vec3 v,vec3 l,float r){
        vec3 h=normalize(l+v);
        float a=r*r,nh=clamp(dot(n,h),0.,1.),d=nh*nh*(a*a-1.)+1.;
        float nl=max(0.,dot(n,l)),nv=max(.08,dot(n,v));
        float mask=mix(nv,1.,.5*a)*mix(nl,1.,.5*a);
        return a*a/(3.1416*d*d)*(.04+.96*pow(clamp(1.-dot(v,h),0.,1.),5.))*.25*nl/mask;
      }
      void main(){
        vec3 n=normalize(N);
        vec3 v=normalize(cameraPosition-P);
        if(dot(n,v)<0.) n=-n;
        vec2 q=panel.xy;
        float a=texture2D(grain,q*.48).r-.5;
        float b=texture2D(grain,q*2.7).r-.5;
        float c=texture2D(grain,q*.106).r-.5;
        vec3 color=ink;
        vec2 dirt=panel.w<0. ? stains.xy : stains.zw;
        float wet=dirt.x,blood=dirt.y;
        float rough=.9,hide=1.;
        if(panel.z<-.5){
          // A double row of stitches follows the bottom fold of the jersey.
          float seam=abs(abs(q.y-.015)-.0017);
          float line=1.-smoothstep(.0003,.0012+fwidth(q.y),seam);
          color*=.96+.26*a+.18*b+.19*c;
          color+=vec3(.017)*line*(.6+.4*cos(q.x*1940.));
          // Ribbed cotton stretches in the direction of the waist.
          float rib=q.x*2910.+a*1.6;
          float threads=1.-smoothstep(.86,2.7,fwidth(rib));
          color*=1.+.115*threads*sin(rib);
          n=relief(n,q,vec2(.07*b+.16*threads*cos(rib),.11*a));
          rough=.95;
        }else if(panel.z<.5){
          // Two panels meet at the inner and outer seams. Along the leg the
          // scan runs back and forth, so its whiskers never repeat in step.
          float t=fract(q.x*2.),leg=q.y*.86/.41+.23*step(.5,q.x);
          float run=abs(fract(leg*.5)*2.-1.);
          vec2 st=vec2(.036+.362*t,1.-(.062+.300*run));
          vec2 gx=dFdx(q*vec2(.724,.62)),gy=dFdy(q*vec2(.724,.62));
          vec3 cloth=textureGrad(denim,st,gx,gy).rgb;
          vec3 bumps=textureGrad(denimN,st,gx,gy).rgb*2.-1.;
          float tone=dot(cloth,vec3(.3,.59,.11));
          // Kai's pair is older and greyer than the scan.
          color=mix(vec3(tone),cloth,.62)*vec3(.92,.97,1.05)*1.02;
          vec2 flat_=q*vec2(.40,.86);
          n=relief(n,flat_,vec2(bumps.x,-bumps.y*sign(fract(leg*.5)-.5))*.85);
          // Threads: a steep diagonal rib with pale weft showing through.
          float w=flat_.x*3900.+flat_.y*2500.,show=1.-smoothstep(.7,2.4,fwidth(w));
          float slub=texture2D(grain,flat_*vec2(26.,4.)).r+texture2D(grain,flat_*vec2(4.,31.)).r-1.;
          color*=1.+.22*sin(w)*show+.30*slub*(.35+.65*show);
          n=relief(n,flat_,vec2(.20*cos(w)*show,.08*cos(w)*show));
          // Felled seam with twin rows of copper thread, puckered.
          float rim=min(t,1.-t)*.205,width=min(fwidth(rim),.003);
          float edge=1.-smoothstep(.0012,.0045+width,rim);
          float pucker=sin(q.y*410.);
          float thread=(1.-smoothstep(.0005,.0011+width,abs(rim-.0052)))*step(.5,q.x)*smoothstep(-.35,.1,sin(q.y*1650.));
          color*=1.-.34*edge+.07*pucker*exp(-rim*170.);
          color=mix(color,vec3(.33,.19,.085),thread*.75);
          float hem=1.-smoothstep(.027,.031,q.y);
          float row=(1.-smoothstep(.0006,.0014+width,abs(q.y-.0255)*.86))*smoothstep(-.35,.1,sin(q.x*640.));
          color=mix(color,vec3(.33,.19,.085),row*.7);
          color*=1.+.34*hem*(.6+.4*sin(q.x*260.));
          color*=.72+.28*smoothstep(.0,.05,q.y);
          color*=1.-.22*smoothstep(.71,.94,q.y);
          // Creases polish and bleach the high points around the kneecap.
          float knee=1.-smoothstep(.01,.117,abs(q.y-.515+.012*b));
          float worn=knee*smoothstep(.35,.94,sin(q.x*6.283185))*(.67+.33*slub);
          color+=vec3(.023,.022,.019)*worn;
          color*=contact;
          rough=.875-.08*hem-.055*slub;
          hide=(.72+.28*smoothstep(.0,.12,q.y))*mix(.84,1.,contact);
        } else {
          float toe=smoothstep(.11,.211,q.y);
          float rubber=step(3.5,panel.z);
          float lace=1.-step(.5,abs(panel.z-3.));
          float suede=1.-step(.5,abs(panel.z-2.));
          float canvas=1.-step(1.5,panel.z);
          float grime=clamp(.33-a*.61-c*.71-b*.23,0.,1.);
          float nap=pow(clamp(1.-abs(dot(n,v)),0.,1.),3.);
          vec2 w=q*1500.;
          float show=1.-smoothstep(.7,2.4,max(fwidth(w.x),fwidth(w.y)));
          float weave=sin(w.x)*sin(w.y);
          color*=.93+.22*b+.24*a-(.16+.44*rubber)*mix(.35,1.,toe)*grime;
          color*=1.+canvas*.30*weave*show;
          color+=suede*(.020*nap+.006*toe*grime);
          // Cotton laces pick up grey where fingers and floors reach them.
          color*=1.-lace*(.17+.40*grime);
          vec2 l=vec2(q.x*2300.+q.y*900.,q.y*2300.-q.x*900.);
          float braid=sin(l.x)*sin(l.y),fine=1.-smoothstep(.7,2.4,max(fwidth(l.x),fwidth(l.y)));
          color*=1.+lace*.26*braid*fine;
          float creases=sin(q.y*690.+q.x*38.+a*5.);
          n=relief(n,q,vec2(canvas*.24*cos(w.x)*show+lace*.22*cos(l.x)*fine+suede*(texture2D(grain,q*3.6).b-.5)*.5,
            canvas*.24*cos(w.y)*show+(1.-rubber)*crook*1.1*creases+suede*(texture2D(grain,q*3.6).a-.5)*.5+rubber*.10*b));
          color*=1.-.32*crook*(1.-rubber)*smoothstep(-.2,.9,-creases);
          // Scuffs through to paler rubber along the toe bumper.
          color=mix(color,color*.55+.10,rubber*toe*smoothstep(.62,.75,texture2D(grain,q*vec2(1.4,6.)).r)*.5);
          rough=mix(mix(.86,.93,suede),.67+.20*grime,rubber);
          hide=mix(.57,1.,smoothstep(.006,.030,abs(panel.w)-.01));
        }
        // The suede absorbs water, the rubber shines, and fine droplets
        // sit above the waterline. Work entirely in rest coordinates.
        vec3 glint=vec3(0.);
        if(panel.z>=0. && max(wet,blood)>.001 && (panel.z>.5 || q.y<.48)){
          float cloth=1.-step(.5,panel.z);
          float lace=1.-step(.5,abs(panel.z-3.));
          float rubber=step(3.5,panel.z);
          float height=mix(abs(panel.w)-.01,q.y+.08,cloth);
          vec2 st=mix(q+vec2(.31,.55)*height,q*vec2(.334,.92),cloth);
          st+=sign(panel.w)*vec2(.123,.382);
          vec3 broad=texture2D(grain,st*.098).rgb-.5;
          vec3 fine=texture2D(grain,st*.51).rgb-.5;
          float tide=height+.086*broad.r+.021*fine.r;
          float soak=wet*(1.-smoothstep(.025+.19*wet,.14+.29*wet,tide));
          color*=1.-soak*(.5+.14*cloth+.22*lace-.22*rubber+.25*fine.g);
          rough-=soak*(.38+.20*rubber-.22*cloth);
          vec2 cell=st*vec2(69.,61.);
          vec3 salt=textureLod(grain,(floor(cell)+.5)/256.,0.).rgb;
          vec2 drop=fract(cell)-.5+(salt.xy-.5)*.49;
          float rad=.066+.23*salt.z;
          float bead=1.-smoothstep(rad-.068,rad+.078,length(drop));
          float splash=bead*smoothstep(.22,.89,salt.z);
          // Blood catches on the tread and sprays back over the toe,
          // laces and denim. A partial transfer leaves isolated spots.
          float kick=(1.-cloth)*smoothstep(.058,.208,q.y);
          float smear=.008+.041*blood+.045*kick+.031*lace*max(.0,broad.b);
          float rim=smear-tide+.047*fine.b;
          float stain=smoothstep(-.012,.007,rim);
          float spray=splash*(1.-smoothstep(.17,.39,height-.08*broad.g));
          float wick=lace*smoothstep(.048,.132,q.y+.039*broad.b+.043*fine.r+.41*abs(q.x));
          float cuff=cloth*smoothstep(.11,.39,broad.b+.65*fine.g)
                    *(1.-smoothstep(.16,.41,q.y));
          float red=clamp((stain+wick*.94+cuff*.89+spray)*blood*1.82,0.,1.);
          vec3 dried=vec3(.113,.004,.002);
          vec3 fresh=vec3(.295,.008,.004);
          vec3 pigment=mix(dried,fresh,blood)*(.66+.33*lace+.24*fine.r+.5*broad.g);
          color=mix(color,pigment+color*.019,red);
          rough-=red*(.28+.24*blood);
          float gleam=max(soak,spray*red)*(1.-.77*cloth);
          vec2 d=drop+vec2(.059,.077);
          float beadLight=exp(-dot(d,d)*44.)*splash;
          vec3 bounce=reflect(-v,n);
          float tube=exp(-17.*abs(abs(bounce.x)-.34))*smoothstep(.12,.68,bounce.y);
          float film=smoothstep(.12,.44,broad.b+.43*fine.r)*.12;
          vec3 sheen=mix(vec3(.69,.82,.95),vec3(.48,.27,.205),red);
          glint=sheen*gleam*(beadLight*.69+film+tube*.135);
        }
        rough=clamp(rough,.12,1.);
        // Two tubes run overhead, the floor returns a little of their light.
        vec3 l1=normalize(vec3(-.42,1.,-.14)),l2=normalize(vec3(.38,1.,.22));
        float lit=.62*max(0.,dot(n,l1))+.42*max(0.,dot(n,l2)),above=.5+.5*n.y;
        float edge=pow(clamp(1.-dot(n,v),0.,1.),3.)*smoothstep(.54,.85,rough);
        // A tube subtends a finite angle even on a soaked shoe. Limit
        // the peak so a tiny fleck of water cannot turn solid white.
        float shine=ggx(n,v,l1,rough)+.7*ggx(n,v,l2,rough);
        shine=shine/(1.+3.*shine)*hide;
        color+=(color*.12+vec3(.006,.007,.009))*edge;
        vec3 base;
        if(inside>.5){
          vec3 at=(suite*vec4(P,1.)).xyz;
          vec2 uv=vec2((at.x+6.)/12.,(at.z+7.65)/19.);
          vec3 la=texture2D(floorA,uv).rgb,lb=texture2D(floorB,uv).rgb;
          vec3 E=la*la*range.x*lights+lb*lb*range.y;
          // The ceiling lights grow stronger with height; close to the floor
          // the light is mostly what the carpet lets through.
          E*=1.+.22*clamp(at.y,0.,1.2);
          base=color*E*(.34*above+.17+1.02*lit)*hide*(1.+.28*edge)+E*shine*2.1;
          base+=glint*(.36+.64*lit)*E*1.6;
        } else {
          base=color*(.20+.17*above+.80*lit)*hide*vec3(.89,.94,1.)*(1.+.28*edge)+shine*.62;
          base*=mix(vec3(.23,.09,.063),vec3(.71,.88,.92),smoothstep(0.,.66,light));
          base*=.14+.76*light;
          base+=glint*(.36+.64*lit)*(.11+.56*light);
        }
        float submerged=smoothstep(-.015,.052,water-P.y);
        gl_FragColor=vec4(mix(base,base*vec3(.09,.32,.34),submerged),distance(cameraPosition,P));
      }`
  })
  return {uniforms,material}
}

// Darkens the floor without touching the distance kept in alpha.
const overlay={blending:CustomBlending,blendSrc:SrcAlphaFactor,blendDst:OneMinusSrcAlphaFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor}
// Head and shoulders, thrown away from the nearest ceiling light.
function silhouette(){
  return new Mesh(new PlaneGeometry(1.9,1.9).rotateX(-PI/2),new ShaderMaterial({
    transparent:true,depthWrite:false,...overlay,uniforms:{throw_:{value:new Vector2()}},
    vertexShader:`
      varying vec2 st;
      void main(){st=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform vec2 throw_;
      void main(){
        float far=length(throw_),k=far>.001?clamp(dot(st,throw_)/(far*far),0.,1.):0.;
        float d=length(st-throw_*k),r=.17+.10*k;
        gl_FragColor=vec4(.002,.003,.004,.50*exp(-d*d/(r*r))*(1.-.62*k));
      }`
  }))
}

function shadow(){
  return new Mesh(new PlaneGeometry(.62,.78).rotateX(-PI/2),new ShaderMaterial({
    transparent:true,depthWrite:false,...overlay,
    uniforms:{lift:{value:0}},
    vertexShader:`
      varying vec2 st;
      void main(){st=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform float lift;
      void main(){
        vec2 p=st*vec2(.62,.78);
        float d=length(vec2(p.x,max(abs(p.y)-.085,0.)));
        float broad=exp(-dot(p,p)*21.);
        float contact=1.-smoothstep(.038,.093+lift*.28,d);
        gl_FragColor=vec4(.002,.004,.005,(.45*broad+.5*contact)*exp(-lift*7.));
      }`
  }))
}

const crease=x=>{const q=abs(sin(x*.5));return 1-2*Math.pow(q,.62)}
function trousers(side) {
  // Rings travel along the leg of a straight-cut pair: the turned-in hem, a
  // stitched fold, then nearly the same width to the knee and an easy thigh.
  // A 37 cm hem sits on the tongue, opening to 42 cm at the knee.
  const profile=[
    [.045,.049],[.006,.053],[0,.057],[.004,.0585],[.026,.059],[.030,.0582],[.036,.0586],
    [.06,.059],[.10,.060],[.16,.0615],[.24,.062],[.34,.065],[.424,.065],[.5,.066],
    [.576,.0685],[.65,.072],[.73,.078],[.82,.084],[.91,.09],[1,.096],[1.08,.087],
    [1.155,.065]
  ]
  // Enough rings for the cloth to break over the shoe and behind the knee.
  for(let i=profile.length-1;i>6;i--){
    const [u,r0]=profile[i-1],[v,r1]=profile[i],parts=Math.min(4,Math.ceil((v-u)/.0155))
    for(let j=parts-1;j>0;j--) profile.splice(i,0,[lerp(u,v,j/parts),lerp(r0,r1,j/parts)])
  }
  const cols=40, width=cols+1
  const pos=new BufferAttribute(new Float32Array(profile.length*width*3),3).setUsage(DynamicDrawUsage)
  const marks=[],ink=[],faces=[]
  const shade=new Color(0x545960)
  for(let i=0;i<profile.length;i++)for(let j=0;j<=cols;j++){
    const t=j/cols, u=profile[i][0]
    marks.push(t,u,0,side)
    const fade=i<2?.35:1
    ink.push(shade.r*fade,shade.g*fade,shade.b*fade)
    const k=i*width+j
    if(j&&i) faces.push(k-width-1,k-width,k,k-width-1,k,k-1)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',pos)
  g.setAttribute('mark',new Float32BufferAttribute(marks,4))
  g.setAttribute('dye',new Float32BufferAttribute(ink,3));g.setIndex(faces)
  const q=vec(),f=vec(),r=vec(),tangent=vec(),centre=vec()
  const arcs=Array.from({length:width},(_,j)=>{
    const a=j/cols*tau
    return [cos(a)*side,sin(a),sin(a*5+side),sin(a*3-side),a]
  })
  function bend(hip,knee,ankle,yaw,load){
    const lateral=right(yaw),lower=knee.clone().sub(ankle),upper=hip.clone().sub(knee)
    let k=0
    for(const [u,radius] of profile){
      const w=clamp((u-.424)/.152,0,1)
      const mix=.076*w*w+Math.max(0,u-.576)
      centre.copy(ankle).addScaledVector(lower,2*u-2*mix).addScaledVector(upper,2*mix)
      tangent.copy(lower).lerp(upper,w).normalize()
      // Stop the denim just inside the shirt.
      if(u>1){
        const rise=(u-1)*.9
        centre.copy(hip).addScaledVector(up,rise).addScaledVector(tangent,.03)
        // Carry the waistband inside the shirt as the hips counter-rotate.
        // Without the taper both top corners poke through when looking down.
        centre.addScaledVector(lateral,-side*.014*smoothstep(u,1.,1.12))
        tangent.lerp(up,smoothstep(u,1,1.18)).normalize()
      }
      f.crossVectors(tangent,lateral).normalize()
      r.crossVectors(f,tangent).normalize()
      const kneeFold=Math.exp(-(((u-.49)/.089)**2))
      const calf=Math.exp(-(((u-.34)/.12)**2))
      // One soft break where the hem rests on the laces.
      const stack=Math.exp(-(((u-.105)/.060)**2))*smoothstep(u,.036,.070)
      const cloth=smoothstep(u,.0,.05), hem=1-smoothstep(u,.0,.11)
      centre.addScaledVector(f,-.009*calf+.004*kneeFold)
      const thigh=smoothstep(u,.6,.72)*(1-smoothstep(u,.95,1.1))
      const sag=smoothstep(u,.16,.24)*(1-smoothstep(u,.40,.47))
      for(const [x,z,p,h,a] of arcs){
        // Folds are pinched ridges with soft valleys between them. They stack
        // at the hem, fan out from the back of a bent knee and pull across
        // the thigh.
        const breaks=crease(u*47+.55*sin(a+side*.7)+side*.4)*(.66+.34*z)
          +.55*crease(u*83+1.1*sin(a*2-side)+1.7)
        const fan=crease(u*52*(1+.1*x)+1.5*x*side-(u-.5)*30*abs(x))*Math.max(0,-z+.35)
        const drag=crease(u*21+1.25*a*side+.6)
        const fold=(.0016*p+.0012*h)*cloth+.0062*breaks*stack
          +kneeFold*(.0022+.0082*load)*fan+(.0014+.0030*load)*drag*thigh
          +.0026*crease(u*29-.9*a+side)*sag
        const rad=radius+fold-.0022*stack
        const axial=(.007*h+.005*x)*(stack+kneeFold+.26)+hem*(.032*z+.001)
        const depth=rad+.009*calf+.009*hem*Math.max(0,z)+.010*kneeFold*Math.max(0,z)*(.5+load)+.008*smoothstep(u,.61,.85)
        q.copy(centre).addScaledVector(r,x*rad).addScaledVector(f,z*depth).addScaledVector(tangent,axial)
        pos.setXYZ(k++,q.x,q.y,q.z)
      }
    }
    pos.needsUpdate=true
    g.computeVertexNormals()
  }
  return {geometry:g,bend}
}

// Contact phases are in carriage space. Translate all cached contacts by the
// joint pitch when the train moves the player's origin into the adjacent car.
function gait(){
  const feet=[-1,1].map(side=>({side,position:vec(),yaw:0,tilt:0,lift:0,wet:0,blood:0}))
  let last,bodyYaw,moving,next=-1,load=0,weight=.18,swing=0,carry=0
  // No two steps are quite the same.
  const vary=k=>{const q=sin((k+1)*12.9898)*43758.5453;return (q-Math.floor(q))*2-1}
  function advance(me,dt,departing){
    me.footfall ??= 0
    const at=vec(me.x,0,me.z)
    if(last && abs(me.z-last.z)>PITCH*.8){
      const shift=PITCH*Math.sign(me.z-last.z)
      last.z+=shift
      for(const f of feet)f.position.z+=shift
      if(moving){
        moving.start.z+=shift
        if(moving.target)moving.target.z+=shift
      }
    }
    const travel=last ? at.clone().sub(last) : vec()
    const distance=travel.length()
    const reset=!last || distance>.84 || abs(delta(bodyYaw,me.yaw))>2.45
    last=at
    const turn=reset ? 0 : delta(bodyYaw,me.yaw)
    bodyYaw=reset ? me.yaw : bodyYaw+turn*(1-Math.exp(-dt*8.7))
    const pivot=smoothstep(abs(turn),.28,1.)
    const front=forward(bodyYaw),lateral=right(bodyYaw)
    const dir=travel.normalize()
    const speed=reset ? 0 : distance/Math.max(.001,dt)
    const sideStep=abs(dir.dot(lateral))
    const jog=smoothstep(speed,1.56,2.28)
    const pace=(.41+.31*smoothstep(speed,.15,1.49)+.075*jog)*(1-.55*sideStep)
    const walk=smoothstep(speed,.07,.47)
    const along=dir.dot(front)*walk
    if(reset)load=0
    load+= (walk-load)*(1-Math.exp(-dt*10))
    const align=side=>at.clone().addScaledVector(lateral,side*(.121+(.145*sideStep-.059)*walk))
      .addScaledVector(front,-.087-.046*walk+side*.031*(1-walk))
    for(const foot of feet){
      const desired=align(foot.side)
      foot.goal=desired
      foot.angle=bodyYaw-foot.side*(.15-.045*walk)+.014+(foot.stray||0)*walk
      if(reset){
        foot.position.copy(desired)
        foot.yaw=foot.angle
        foot.lift=foot.tilt=0
        moving=null
        carry=swing=0
      }
    }
    if(!reset&&!moving){
      const error=f=>f.position.distanceTo(f.goal)+.175*abs(delta(f.yaw,f.angle))
      const a=feet[0],b=feet[1]
      if(walk>0 || Math.max(error(a),error(b))>.06){
        const atRest=load<.48 && error(a)<.155 && error(b)<.155
        if(atRest&&sideStep>.8)next=Math.sign(dir.dot(lateral))
        const correction=error(a)>.27 ||error(b)>.27 ||walk<.1
        const foot=correction ? (error(a)>error(b)?a:b) : next===1?b:a
        const odd=vary(me.footfall)
        foot.stray=.028*vary(me.footfall*1.7+4)
        moving={foot,start:foot.position.clone(),yaw:foot.yaw,phase:carry,
          length:pace*(atRest?.52:1+.035*odd*walk),aside:.009*vary(me.footfall*2.3+9)*walk,settle:walk<.1,tilt:foot.tilt}
        carry=0
        next=-foot.side
      }
    }
    if(moving){
      const m=moving,f=m.foot
      m.phase+=Math.max(distance/m.length,dt*((m.settle?4.7:1.86)+13*pivot))
      const a=Math.min(1,m.phase)
      // Double support while the heel settles and the back foot rolls
      // through the forefoot. At a jog this interval almost vanishes.
      const both=.19*(1-.8*jog)
      const u=clamp((a-both)/(1-both),0,1)
      const t=easing(u)
      const projected=f.goal.clone().addScaledVector(dir,walk*(pace*.465+m.length*(1-a)))
      if(!m.target)m.target=projected
      const change=projected.clone().sub(m.target)
      change.clampLength(0,dt*(1.72+2*pivot))
      const goal=m.target.add(change)
      // Step to either side of the supporting shoe even after a reversal.
      const planted=f.side===1?feet[0]:feet[1]
      const gap=goal.clone().sub(planted.position)
      const clearance=.122*(1-smoothstep(abs(gap.dot(front)),.16,.38))
      goal.addScaledVector(lateral,f.side*(m.aside+Math.max(0,clearance-gap.dot(lateral)*f.side)))
      // The departure sill and the platform are separated by open track.
      if(departing && goal.x>1.24 && goal.x<1.73)goal.x=goal.x<1.49?1.24:1.73
      const arc=sin(PI*u)
      f.position.lerpVectors(m.start,goal,t)
      f.position.addScaledVector(lateral,.014*arc*f.side)
      f.yaw=m.yaw+delta(m.yaw,f.angle)*t
      // Low over the ground, a second small rise as the shin swings through.
      f.lift=arc*(.016+(.010+.030*(1-u)*u)*walk+.030*jog)+.010*walk*Math.max(0,sin(PI*2*u-1.9))*arc
      // Push off from the toes, trail the foot, level it as it passes the
      // other leg, then reach out with the heel.
      const push=along*(-.70-.10*jog)*(along<0?.4:1)
      const strike=along*(.31-.14*jog)
      f.tilt=u<=0?lerp(m.tilt,push,easing(clamp(a/Math.max(.02,both),0,1)))
        :lerp(lerp(push,-.10*along,smoothstep(u,.06,.56)),strike,smoothstep(u,.50,.90))
      // The other foot slaps flat, carries the body over, and starts to peel.
      planted.landed ??= planted.tilt
      planted.tilt=planted.landed*(1-smoothstep(a,0,both+.05))+push*.42*Math.pow(smoothstep(a,.60,1),1.4)
      const follow=1-Math.exp(-dt*15)
      weight+=(-f.side*arc-weight)*follow
      swing+=(f.side*along*(t*2-1)-swing)*follow
      if(a===1){
        if(!m.settle){
          me.footfall++
          me.plantedSide=f.side
        }
        f.lift=0
        f.landed=f.tilt
        planted.landed=null
        carry=m.settle?0:Math.min(.36,m.phase-1)
        moving=null
      }
    }else{
      const settle=1-Math.exp(-dt*9)
      for(const f of feet){f.tilt*=1-settle;f.landed=null}
      weight+=(.18-weight)*settle
      swing*=1-settle
      carry=0
    }
    // Drive the existing handheld response from heel contacts. Keep
    // me.step independent for swimming and other distance-based effects.
    me.gaitPhase=PI*(me.footfall+(moving && !moving.settle ? moving.phase : 0))
    return {feet,front,lateral,bodyYaw,walk:load,weight,swing,jog}
  }
  return advance
}

// A hem gives the eye a real waistline at a steep downward angle. The
// jersey hangs over the jeans, turning with the pelvis rather than the camera.
function shirtHem(material) {
  const p=[],ink=[],marks=[],index=[],count=64
  const rows=[[-.014,-.008],[-.009,.001],[0,.003],[.011,.002],[.014,0],
    [.017,0],[.021,.002],[.027,.004],[.036,.007],[.052,.002],[.073,-.002],
    [.094,.001],[.128,-.004],[.19,-.013],[.28,-.014],[.37,-.008]]
  for(const [j,[h,roll]] of rows.entries())for(let i=0;i<=count;i++){
    const a=(i/count-.5)*PI*1.22, u=sin(a)
    const sag=.009*sin(4*a+.65)+.006*sin(7*a+.3)+.002*sin(14*a)
    const fold=.004*cos(11*a-h*8)+.0025*sin(19*a+6*h)+.002*sin(29*a+h*22)
    const r=roll+fold
    const k=p.length/3
    p.push((.206+r)*u,h+sag*(1-smoothstep(h,.04,.21)), -(.12+r)*cos(a))
    marks.push(a*.19,h,-1,1)
    ink.push(.067,.073,.076)
    if(i&&j)index.push(k-count-2,k-count-1,k,k-count-2,k,k-1)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('mark',new Float32BufferAttribute(marks,4))
  g.setAttribute('dye',new Float32BufferAttribute(ink,3))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh=new Mesh(g,material)
  mesh.name='Kai · cotton hem'
  return mesh
}

function rig(n,cam){
  const group=new Group(),skin=appearance(n),advance=gait(),cast=silhouette()
  group.name='Kai · first person'
  n.scene.add(group)
  const legs=[-1,1].map(side=>{
    const cloth=trousers(side)
    const jeans=new Mesh(cloth.geometry,skin.material()),trainer=new Mesh(shoe(side),skin.material()),shade=shadow()
    trainer.name=side===1?'Kai right shoe':'Kai left shoe'
    jeans.frustumCulled=false
    group.add(jeans,trainer,shade)
    return {trainer,shade,bend:cloth.bend,denim:jeans.material.uniforms}
  })
  const shirt=shirtHem(skin.material())
  group.add(cast,shirt)
  group.children.forEach(mesh=>mesh.layers.set(6))
  cam.layers.enable(6)
  return {group,uniforms:skin.uniforms,advance,legs,cast,shirt}
}

export function kaiBody(cam,n,dt){
  const me=n.me
  let body=rigs.get(n)
  if(!body){
    body=rig(n,cam)
    rigs.set(n,body)
  }
  if(n.on===false || n.wait || n.puzzle){
    if(body)body.group.visible=false
    return
  }
  const {group,uniforms,advance,legs,cast,shirt}=body
  const {feet,front,lateral,bodyYaw,walk,weight,swing,jog}=advance(me,dt,n.exitStarted)
  const depth=n.kind==='flood' ? n.dr.water.depth(me.x,me.z,n.dr.level) : 0
  shoeContact(n,feet,dt,depth)
  uniforms.stains.value.set(feet[0].wet,feet[0].blood,feet[1].wet,feet[1].blood)
  uniforms.water.value=depth
  const office=n.office?.lens>0
  uniforms.inside.value=office?1:0
  const swim=smoothstep(depth,.57,.91)
  const drop=n.fatigue?.drop || 0
  cam.rotation.x=Math.max(-1.569,cam.rotation.x)
  const look=smoothstep(-cam.rotation.x,.58,1.56)
  group.visible=-cam.rotation.x+cam.fov*PI/360>1.03&&swim<1&&drop<.53
  // The body slows as a heel lands and is carried forward over the leg.
  const beat=(me.gaitPhase||0)*2
  if(!n.calm&&depth<.2) cam.position.addScaledVector(front,.011*walk*(1+.5*jog)*sin(beat+.5))
  if(!group.visible)return
  cast.visible=office
  if(office){
    for(const k of ['floorA','floorB','range','suite','lights'])uniforms[k].value=n.office.shared[k].value
    const away=n.office.away(me.x,me.z)
    cast.position.set(me.x-.12*front.x,.0035,me.z-.12*front.z)
    cast.material.uniforms.throw_.value.set(away.x,away.y).multiplyScalar(.62)
  }
  // Let the chin dip over the chest. Keep the eye-to-hip offset near 30 cm
  // at full tilt without moving either planted foot or stretching the knee.
  cam.position.addScaledVector(front,.108*look*(1-swim)*(1-smoothstep(drop,.05,.53)))
  const platform=smoothstep(me.x,1.37,1.91)
  // Knees give a little while both feet share the weight.
  const give=.5+.5*cos(beat)
  const hip=vec(me.x,.923-(.010+.020*give)*walk-.16*drop-.03*platform,me.z)
    .addScaledVector(front,-.131-.065*look+.030*walk-.25*swim)
    .addScaledVector(lateral,.023*weight)
  const thigh=.428,shin=.417
  let height=hip.y
  for(let i=0;i<2;i++){
    const foot=feet[i],{trainer,shade}=legs[i]
    const {position,side,yaw,tilt,lift}=foot
    // The carpet is level, even where the train had a raised gangway sill.
    const sole=n.kind==='rooms' ? .002 : floorAt(position),toe=forward(yaw)
    // Pivot on the heel for landing and the end of the toe box for push
    // off. A planted contact remains at exactly the same floor coordinate.
    const down=1-smoothstep(lift,.004,.030)
    const flex=clamp(-tilt,0,.74)*(.25+.75*down)
    legs[i].trainer.material.uniforms.flex.value=flex
    const rocker=tilt<0?.122:-.072
    trainer.position.copy(position).addScaledVector(toe,rocker*(1-cos(tilt)))
    // Clear the floor with the toe cap as the bend relaxes.
    trainer.position.y=sole+lift-rocker*sin(tilt)+.088*Math.max(0,sin(-tilt-flex))
    trainer.rotation.set(tilt,yaw,0,'YXZ')
    shade.position.copy(position).addScaledVector(toe,.069-.18*tilt)
    shade.position.y=sole+.002
    shade.rotation.y=yaw
    shade.material.uniforms.lift.value=lift+.093*abs(tilt)
    const ankle=foot.ankle=trainer.position.clone().addScaledVector(up,.084*cos(tilt)).addScaledVector(toe,-.084*sin(tilt))
    const pelvis=foot.pelvis=hip.clone().addScaledVector(lateral,side*.093)
      .addScaledVector(front,.030*side*swing)
    const horizontal=(pelvis.x-ankle.x)**2+(pelvis.z-ankle.z)**2
    height=Math.min(height,ankle.y+sqrt(Math.max(.51,(thigh+shin-.002)**2-horizontal)))
  }
  shirt.position.copy(hip)
  shirt.position.y=height+.10+.003*walk*cos(beat-.3)
  shirt.rotation.set(.02*walk,bodyYaw+.07*swing,-.034*weight,'YXZ')
  for(let i=0;i<2;i++){
    const {ankle,pelvis,side}=feet[i]
    // The hip on the swinging side drops.
    pelvis.y=height-.013*weight*side
    const axis=pelvis.clone().sub(ankle)
    const length=axis.length()
    const along=(shin*shin-thigh*thigh+length*length)/(2*length)
    axis.normalize()
    const pole=front.clone().addScaledVector(lateral,side*.098)
    pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    const flex=sqrt(Math.max(.00052,shin*shin-along*along))
    const knee=ankle.clone().addScaledVector(axis,along).addScaledVector(pole,flex)
    legs[1-i].denim.nearHip.value.copy(pelvis)
    legs[1-i].denim.nearKnee.value.copy(knee)
    legs[i].bend(pelvis,knee,ankle,bodyYaw,flex/.25)
  }
}
