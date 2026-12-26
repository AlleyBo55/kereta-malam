// Beautiful Young Woman Wearing a Floral Dress, florah (CC BY-NC 4.0).
// Her nightgown and T-shirt are sewn and draped by tools/cast/dress.cpp. The
// denim skirt is from Woman Mini Skirt, lizhiqiang (CC BY 4.0). Light is baked
// into every point and the hair is finished with Gaussian strands.
import {BufferAttribute,BufferGeometry,CanvasTexture,DoubleSide,Mesh,RepeatWrapping,ShaderMaterial,SRGBColorSpace,Vector2} from 'three'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {tex,bytes} from './load.js'
import {ghostUniforms} from './apparition.js'
import {performanceUniforms} from './visitor-motion.js'
import {performance} from './floral-acting.js'
import {BAKE_FRAGMENT,BAKE_VERTEX,PROBE,castLight} from './cast-light.js'
import {strandAsset,strands} from './splats.js'

const surfaceOf=b=>b>>6===1||b>>6===2
async function decode(src){
  await MeshoptDecoder.ready
  const decoder=new TextDecoder()
  if(decoder.decode(src.subarray(0,8))!=='KRLROSE3') throw Error('Unknown actor format')
  const [count,size,vb,ib,meta,hairs,hb]=new Uint32Array(src.buffer,8,7), STRIDE=36
  const clip=new Float32Array(src.buffer,36,61*52*12)
  const start=36+clip.byteLength
  const rig=JSON.parse(decoder.decode(src.subarray(start,start+meta)))
  rig.clip=clip
  const offset=start+meta
  const raw=new Uint8Array(count*STRIDE), packed=new Int16Array(raw.buffer)
  const indices=new Uint32Array(size)
  MeshoptDecoder.decodeVertexBuffer(raw,count,STRIDE,src.subarray(offset,offset+vb))
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer),size,4,src.subarray(offset+vb,offset+vb+ib))
  const fibres=new Uint8Array(hairs*32)
  MeshoptDecoder.decodeVertexBuffer(fibres,hairs,32,src.subarray(offset+vb+ib,offset+vb+ib+hb))
  const geometry=new BufferGeometry()
  const add=(name,width,Type=Float32Array,normalized=false)=>{
    const a=new Type(count*width)
    geometry.setAttribute(name,new BufferAttribute(a,width,normalized))
    return a
  }
  const bind=add('rest',3),position=add('position',3),normal=add('normal',3)
  const surface=add('costume',1,Uint8Array), tag=add('tag',1,Uint8Array)
  const bakeA=add('bakeA',4,Int8Array,true), bakeB=add('bakeB',4,Int8Array,true), bakeC=add('bakeC',1,Int8Array,true)
  const signed=new Int8Array(raw.buffer)
  const uv=add('uv',2), joint=add('joint',4,Uint8Array), weight=add('weight',4,Uint8Array,true)
  for(let i=0;i<count;i++){
    const r=i*STRIDE/2,k=i*3,o=i*STRIDE
    for(let j=0;j<3;j++){
      bind[k+j]=packed[r+j]/30000
      normal[k+j]=packed[r+3+j]/32000
    }
    const cloth=surfaceOf(raw[o+16]) ? 8 : 1 // Sewn pieces use metres.
    uv[i*2]=packed[r+6]/30000*cloth
    uv[i*2+1]=packed[r+7]/30000*cloth
    tag[i]=raw[o+24]
    for(let j=0;j<4;j++){bakeA[i*4+j]=signed[o+25+j];bakeB[i*4+j]=signed[o+29+j]}
    bakeC[i]=signed[o+33]
    // Keep a posed CPU position for culling and the carriage floor contacts.
    for(let j=0;j<4;j++){
      const a=i*4+j
      joint[a]=raw[o+16+j]&63
      if(!j)surface[i]=raw[o+16]>>6
      weight[a]=raw[o+20+j]
      if(weight[a]===0)continue
      for(let l=0;l<3;l++){
        const b=joint[a]*12+l*4
        position[k+l]+=weight[a]/255*(clip[b]*bind[k]+clip[b+1]*bind[k+1]+clip[b+2]*bind[k+2]+clip[b+3])
      }
    }
  }
  geometry.setIndex(new BufferAttribute(indices,1))
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.14
  return {geometry,rig,hair:strandAsset(fibres,hairs,clip)}
}

// What the people at Kai's startup wore. One chest print, screened in two inks.
function print() {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256
  const c=canvas.getContext('2d')
  c.fillStyle='#fff';c.fillRect(0,0,512,256)
  c.strokeStyle='#d8603f';c.lineWidth=13
  for(let i=0;i<3;i++){c.beginPath();c.arc(86,150,60-20*i,Math.PI,0);c.lineTo(146-20*i,176);c.moveTo(26+20*i,150);c.lineTo(26+20*i,176);c.stroke()}
  c.fillStyle='#22302f';c.font='700 104px Avenir Next,Avenir,Helvetica Neue,Arial,sans-serif';c.textBaseline='alphabetic'
  c.fillText('pulang',164,176,330)
  const t=new CanvasTexture(canvas);t.colorSpace=SRGBColorSpace;t.anisotropy=8
  return t
}
export async function loadHooded(small){
  const suffix=small?'-s':''
  const atlas=(name,data=false,tile=false)=>tex('hooded/'+name+'.webp',{data,aniso:small?2:6}).then(t=>{if(tile){t.wrapS=t.wrapT=RepeatWrapping;t.needsUpdate=true}return t})
  const [ghost,guide,albedo,detail,denim,denimN,linen,crease,pores]=await Promise.all([
    bytes('hooded/visitor'+suffix+'.bin').then(decode),
    bytes('hooded/guide'+suffix+'.bin').then(decode),
    atlas('face'+suffix),atlas('face-n',true),
    atlas('denim'),atlas('denim-n',true),atlas('linen',true,true),atlas('crease',true,true),atlas('pores',true,true)
  ])
  return {poses:[ghost.geometry,guide.geometry],hair:[ghost.hair,guide.hair],rig:ghost.rig,
    materials:{albedo:{value:albedo},detail:{value:detail},denim:{value:denim},denimN:{value:denimN},
      linen:{value:linen},crease:{value:crease},pores:{value:pores},logo:{value:print()}}}
}

const shared=`
  uniform vec4 voiceShape,look,gesture,attention;
  uniform float human,wink;
  varying vec2 st;
  varying float part,area;
  varying vec3 p,N,world,at,V;
  float soft(float d,float a,float b){return 1.-smoothstep(a,b,abs(d));}
  float blink(float x){return max(look.w,x>0.?wink:0.);}
  float seam(float x){return .7352+3.1*x*x;}
`
const vertexShader=shared+BAKE_VERTEX+`
  uniform vec2 freed;
  attribute vec4 joint,weight;
  attribute vec3 rest;
  attribute float costume,tag;
  uniform mat4 bones[52];
  void main(){
    st=uv;
    p=rest;
    part=costume;
    area=tag;
    vec3 q=p;
    float front=smoothstep(.028,.06,p.z);
    float x=p.x+.0028,y=p.y-seam(x);
    float lip=soft(x,.013,.042)*soft(y,.005,.023)*front;
    float chin=(1.-smoothstep(-.003,.003,y))*smoothstep(.68,.715,p.y)*soft(x,.016,.063)*front;
    float open=voiceShape.x*(1.-voiceShape.z);
    float corner=smoothstep(.006,.028,abs(x))*lip;
    q.y+=.002*open*lip-.0097*open*chin+corner*(.006*voiceShape.w-.005*voiceShape.y+.005*(1.-human));
    q.x+=x*lip*(.09*voiceShape.w-.32*voiceShape.y+.19*(1.-human));
    q.z+=.005*lip*voiceShape.y-.003*chin*open;
    float eye=abs(p.x+.0013)-.0341,ey=p.y-.802;
    float lids=soft(eye,.01,.021)*soft(ey,.006,.016)*front;
    q.y-=(ey+.003)*lids*blink(p.x)*.81;
    q.x+=.0018*lids*attention.x;
    q.y+=soft(eye,.013,.03)*soft(ey-.022,.006,.018)*front*.004*attention.y;
    float ribs=soft(p.y-.48,.07,.19)*soft(p.x,.115,.155);
    q.z+=.009*gesture.x*ribs*smoothstep(-.015,.07,p.z);
    q.x+=.025*gesture.x*ribs*p.x;
    mat4 skin=bones[int(joint.x)]*weight.x+bones[int(joint.y)]*weight.y+
      bones[int(joint.z)]*weight.z+bones[int(joint.w)]*weight.w;
    N=normalize(mat3(skin)*normal);
    at=(skin*vec4(q,1.)).xyz;
    world=(modelMatrix*vec4(at,1.)).xyz;
    V=transpose(mat3(modelMatrix))*(cameraPosition-world);
    receive(N);
    // A lifted arm takes its baked shadow with it.
    if(costume>.5&&tag<3.5&&at.y<1.33){
      float lifted=dot(freed,vec2(smoothstep(.02,.10,at.x+.02),smoothstep(-.02,-.10,at.x+.02)))*(1.-smoothstep(1.22,1.33,at.y));
      vBake=mix(vBake,vec4(openSky(N)*.72,.8),lifted);
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`

const fragmentShader=shared+BAKE_FRAGMENT+`
  uniform sampler2D albedo,detail,denim,denimN,linen,crease,pores,logo;
  uniform vec3 uApparition;
  float grain(vec2 q) {
    vec3 h=fract(q.xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  float noise2(vec2 q){
    vec2 a=floor(q),b=fract(q);
    b=b*b*(3.-2.*b);
    return mix(mix(grain(a),grain(a+vec2(1.,0.)),b.x),
      mix(grain(a+vec2(0.,1.)),grain(a+1.),b.x),b.y);
  }
  float cloud(vec2 q){return noise2(q)*.55+noise2(q*2.7+7.)*.29+noise2(q*7.1+3.)*.16;}
  vec3 mapped(vec3 n,vec3 map,float k){
    vec3 a=cross(dFdy(at),n),b=cross(n,dFdx(at));
    vec2 s=dFdx(st),t=dFdy(st);
    vec3 x=a*s.x+b*t.x,y=a*s.y+b*t.y;
    map=map*2.-1.;
    float scale=inversesqrt(max(1.e-17,max(dot(x,x),dot(y,y))));
    return normalize(n+(map.x*x+map.y*y)*scale*k);
  }
  // Skin relief wraps the body in rest space, blended over the three sides.
  float skinHeight(float scale){
    vec3 w=abs(normalize(cross(dFdx(p),dFdy(p))+1e-12));w*=w;w/=w.x+w.y+w.z;
    return dot(w,vec3(texture2D(pores,p.zy*scale).r,texture2D(pores,p.xz*scale).r,texture2D(pores,p.xy*scale).r));
  }
  void main(){
    vec3 g=normalize(N)*(gl_FrontFacing?1.:-1.),n=g,eye=normalize(V);
    float near=1.-smoothstep(.0004,.0017,length(fwidth(at)));
    vec3 lit;
    if(part>2.5){
      // Washed denim.
      vec3 c=texture2D(denim,st).rgb;
      n=mapped(g,texture2D(denimN,st).rgb,.85);
      c*=c*.35+.82;
      vec3 e=lightAt(g,n);
      lit=c*e+gloss(n,eye,.78,.035,.5)+(c*.3+.012)*e*pow(1.-max(0.,dot(n,eye)),3.);
    }else if(part>.5){
      bool gown=part<1.5;
      bool front=st.x>1.2&&st.x<2.8,sleeve=st.x>3.5&&st.x<8.,band=st.x>8.;
      vec2 q=st;
      if(front)q.x-=2.;else if(sleeve)q.x-=st.x<6.?5.:7.;
      float thread=texture2D(linen,st*(gown?vec2(10.):vec2(13.,7.8))).r;
      float fold=texture2D(crease,st*(gown?2.1:1.6)+(sleeve?.37:0.)).r;
      float slub=mix(1.,noise2(st*vec2(60.,700.))+noise2(st*vec2(700.,60.)+9.),near);
      float fine=(thread-.5)*near*(gown?.00032:.00020)+(gown?.0021:.0009)*fold;
      vec3 c;
      float rough=.86,wet=0.,sheen=.30;
      if(gown){
        // Unbleached cotton that has been in the ground a long time.
        c=vec3(.66,.625,.535)*(.80+.11*slub)*(.80+.20*thread);
        vec2 worn=vec2(p.x+p.z*.7,p.y);
        float age=cloud(worn*3.1+2.),damp=cloud(worn*vec2(9.,5.)+17.);
        c*=mix(vec3(1.),vec3(.80,.72,.55),smoothstep(.42,.78,age));
        c*=1.-.18*smoothstep(.52,.70,fold);
        // Placket and little covered buttons down the bodice.
        if(front){
          float x=abs(q.x+.002),up=q.y-1.02;
          if(up>0.&&up<.285){
            fine+=.0011*(smoothstep(.0165,.0150,x)-smoothstep(.0025,.0,x)*.5);
            c*=1.-.30*soft(x-.0155,.0004,.0013)-.10*soft(x-.0128,.0002,.0007)*step(.5,fract(q.y*230.));
            vec2 b=vec2(q.x+.002,(fract(up/.047)-.5)*.047);
            float d=length(b);
            fine+=.0032*sqrt(max(0.,1.-d*d/.000036));
            c*=1.-.45*soft(d-.0066,.0006,.0018);
          }
        }
        // Blood ran from the throat, soaked the cuffs and dried brown.
        // It is placed on the worn gown, so it crosses every seam unbroken.
        vec2 b=vec2(p.x+.012,.628-p.y);
        float chest=smoothstep(-.035,.012,p.z)*(sleeve?1.-smoothstep(.10,.16,abs(b.x)):1.);
        float reach=band?mix(.62,.16,smoothstep(-.05,.02,p.z)):mix(9.,length(vec2(b.x*(1.+.25*sin(b.y*31.)),b.y*.66))*7.1,step(.001,chest))+3.*(1.-chest);
        float runs=noise2(vec2(b.x*120.,b.y*3.2))*.6+noise2(vec2(b.x*47.,b.y*2.1)+5.)*.4;
        float drop=max(0.,b.y-.04);
        float field=1.05-reach*.82+1.75*smoothstep(.50,.78,runs)*exp(-drop*3.1)*(1.-smoothstep(.035,.10,abs(b.x)))*smoothstep(.02,.12,b.y)*chest;
        float cuffs=noise2(st*vec2(95.,7.))*.6+noise2(st*41.)*.4;
        if(sleeve)field=max(field,smoothstep(.38,.53,q.y+.10*(cuffs-.5))*.95);
        field+=(cloud((sleeve?st:b)*21.)-.5)*.62+(noise2((sleeve?st:b)*190.)-.5)*.13;
        // Drops that hit and slid: round heads, short tails, sizes all over.
        float spot=0.;
        if(chest>.5)for(int i=0;i<2;i++){
          float s=i<1?31.:74.;vec2 cell=floor(b*s)+float(i)*37.,f=fract(b*s)-.5;
          float a=grain(cell),k=grain(cell+3.7),r=(.05+.22*k*k*k);
          vec2 d=f-vec2(a-.5,grain(cell+9.1)-.5)*(1.-2.*r);
          d.y*=d.y<0.?1.-.62*a:1.;
          spot=max(spot,(1.-smoothstep(r*.8,r,length(d)+.03*noise2(b*900.)))*step(.30+.62*smoothstep(.2,1.5,reach*.62),grain(cell+21.)));
        }
        float soak=max(.012,fwidth(field)*.8);
        float stain=max(smoothstep(.435-soak,.435+soak,field),spot);
        float rim=smoothstep(.40,.45,field)*(1.-smoothstep(.47,.60,field));
        wet=smoothstep(.62,.98,field)*stain;
        vec3 blood=mix(vec3(.130,.021,.012),vec3(.036,.0026,.0024),smoothstep(.46,1.02,field+.35*(cloud(st*13.+31.)-.5)))*mix(1.,.55,rim)*(.72+.5*thread);
        c=mix(c,c*blood*.9+blood*.62,stain*.97);
        // Mud wicks up from the hem.
        float mud=smoothstep(.34,.0,q.y-.15*damp-.05*noise2(worn*vec2(90.,4.)))*(sleeve||band?0.:1.);
        c=mix(c,vec3(.105,.078,.050)*(.6+.6*damp),mud*.86);
        rough=mix(.88,.34,wet);sheen=.22*(1.-stain);
      }else{
        // Heather jersey, softened by the wash.
        float fleck=noise2(vec2(st.x*2600.,st.y*320.));
        c=vec3(.60,.605,.59)*(.86+.14*thread)*(.90+.20*fleck)*(.97+.06*slub);
        if(front){
          vec2 uv=vec2(p.x+.012,p.y-.520)/vec2(.235,.1175)+.5;
          if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){
            vec3 ink=texture2D(logo,uv).rgb;
            float cover=(1.-smoothstep(.75,.98,min(ink.r,min(ink.g,ink.b))))*(.80+.20*smoothstep(.25,.6,thread+.4*fleck));
            c=mix(c,ink*.82,cover);
            fine*=1.-.4*cover;
          }
        }
        float edge=sleeve?.146-q.y:band?9.:q.y;
        if(edge<.028){c*=1.-.22*soft(edge-.021,.0003,.0010)*step(.35,fract(st.x*330.))-.22*soft(edge-.0175,.0003,.0010)*step(.35,fract(st.x*330.+.5));fine-=.0006*soft(edge-.0193,.001,.003);}
      }
      if(band||gown&&sleeve&&q.y>.468&&q.y<.504){
        float rib=sin(st.x*(gown?900.:1700.));
        fine+=rib*(gown?.0005:.00025)*near;c*=.93+.07*rib;
      }
      n=relief(g,at,fine,1.);
      vec3 e=lightAt(g,n);
      float rim=pow(1.-max(0.,dot(n,eye)),2.6);
      // Thin cotton lets some of the light on the far side through.
      vec3 through=around(-g,.6667,.25)*(gown?.16:.10)*c;
      lit=c*(e+through)+c*e*rim*sheen+gloss(n,eye,rough,.035,mix(.35,1.3,wet));
    }else{
      vec3 c=texture2D(albedo,st).rgb;
      float strand=smoothstep(105.,150.,area);
      n=mapped(g,texture2D(detail,st).rgb,.62);
      float l=dot(c,vec3(.25,.6,.15));
      float face=smoothstep(.022,.054,p.z)*soft(p.x,.064,.091)*soft(p.y-.774,.081,.105)*(1.-strand);
      float x=p.x+.0028,y=p.y-seam(x);
      vec2 e2=vec2(abs(p.x+.0014)-.0341,p.y-.8022);
      float lid=blink(p.x),jaw=voiceShape.x*(1.-voiceShape.z);
      float shadow=soft(x,.016,.026-.004*voiceShape.y);
      float oval=1.-smoothstep(.0001,.0021,abs(y)-(.001+.0024*jaw)*max(0.,1.-x*x*2300.));
      float split=oval*shadow*face*smoothstep(.05,.37,jaw);
      float eyeball=soft(e2.x,.0105,.0165)*soft(e2.y+.0006,.0035,.0062)*face*(1.-lid);
      if(strand>.5){
        // The shell under the strands stays dark and matt.
        vec3 root=human<.5?vec3(.0065,.0070,.0080):vec3(.034,.0165,.0105);
        c=root*(.55+1.3*l);
        vec3 e=lightAt(g,n);
        lit=c*e*(human<.5?1.4:2.1)+gloss(n,eye,.60,.018,.14)*(human<.5?.5:.12);
      }else{
        float h=skinHeight(33.),h2=skinHeight(83.),mottle=cloud(p.xy*31.+p.z*19.),fleck=cloud(p.xz*77.+p.y*43.);
        n=relief(n,at,(h*.00017+h2*.00006)*near*(1.-.8*eyeball),1.);
        float rough=.50,oil=face*(soft(p.x,.012,.034)*smoothstep(.76,.80,p.y)+soft(p.x,.010,.021)*soft(p.y-.765,.012,.035));
        float lips=soft(x,.019,.027)*soft(y,.0045,.0105)*face;
        if(human<.5){
          // Drained skin: grey green, blue veins, bruised where blood pooled.
          float v=l*l*.4+l*.6;
          c=vec3(.335,.352,.318)*(.45+.80*smoothstep(.05,.62,v));
          c*=mix(vec3(1.04,1.,.96),vec3(.74,.80,.84),smoothstep(.40,.72,mottle));
          float a=noise2(p.xy*46.+4.*noise2(p.yz*31.)),b=noise2(p.xy*93.+3.*noise2(p.yx*61.)+11.);
          float vein=(1.-smoothstep(.0,.040,abs(a-.5)))*.75+(1.-smoothstep(.0,.05,abs(b-.5)))*.35;
          c*=mix(vec3(1.),vec3(.50,.60,.76),vein*.50*smoothstep(.38,.60,cloud(p.xy*17.+p.z*9.)));
          float hands=smoothstep(.27,.34,abs(p.x))+smoothstep(-.55,-.72,p.y);
          c=mix(c,c*vec3(.50,.40,.42),clamp(hands,0.,1.)*(.35+.55*fleck));
          c*=mix(1.,.62,smoothstep(.60,.74,cloud(p.xy*23.+40.))*.7);
          float socket=length(e2*vec2(37.,46.)-vec2(0.,-.10));
          float ring=(1.-smoothstep(.38,1.75,socket))*face;
          c=mix(c,c*vec3(.30,.19,.22),ring*.88);
          float hollow=(1.-smoothstep(.46,.80,socket))*face;
          c=mix(c,vec3(.0045,.0035,.004),hollow*.94);
          // Old mascara and blood, thin where it ran, pooled where it stopped.
          float wander=.0016*sin(118.*p.y+13.*x)+.0008*sin(301.*p.y),fall=smoothstep(-.066,-.012,e2.y)*step(e2.y,.001)*face;
          float track=soft(e2.x+.0036+wander,.0004,.0021)+.7*soft(e2.x-.0066+wander*.8,.0003,.0014)*smoothstep(-.043,-.02,e2.y)+.5*soft(e2.x+.0098-wander*.6,.0002,.0011)*smoothstep(-.031,-.015,e2.y);
          track=clamp(track*(.55+.75*fleck),0.,1.)*fall;
          c=mix(c,vec3(.028,.010,.010),track*.90);
          c=mix(c,vec3(.090,.052,.056)*(.6+.6*fleck),lips*.86);
          float rictus=soft(y,.0004,.0019+.0017*jaw)*soft(x,.022,.037)*face;
          c=mix(c,vec3(.010,.0015,.002),rictus*.92);
          float gore=soft(x+.004,.006,.020)*smoothstep(-.058,-.008,y)*step(y,.001)*smoothstep(.42,.60,noise2(vec2(p.x*330.,p.y*24.)))*face;
          c=mix(c,vec3(.085,.007,.005),gore*.85);
          rough=mix(.44,.26,max(track,gore));oil*=.6;
        }else{
          c=pow(c,vec3(1.06))*vec3(.93,.86,.80);
          c*=mix(vec3(1.03,1.,.98),vec3(.95,.90,.87),mottle);
          float flush=face*(soft(abs(p.x)-.040,.008,.026)*soft(p.y-.768,.010,.030)+.8*soft(p.x,.006,.016)*soft(p.y-.768,.006,.016));
          float joints=smoothstep(.33,.40,abs(p.x))*.5;
          c*=mix(vec3(1.),vec3(1.05,.83,.78),clamp(flush+joints,0.,1.)*.55);
          c*=1.-.10*smoothstep(.58,.70,fleck)-.07*(1.-h)*near;
          // The upper lid folds down over the eye with a curved lash line.
          float curve=e2.y+.0046-38.*e2.x*e2.x*.16;
          float shut=soft(e2.x,.0135,.0185)*soft(e2.y,.0062,.0115)*face*lid;
          c=mix(c,vec3(.56,.315,.235)*(.9+.2*fleck),shut*.88);
          c=mix(c,vec3(.022,.010,.008),soft(curve,.0003,.0013)*soft(e2.x,.0125,.0170)*face*lid);
          rough=mix(rough,.30,lips);
        }
        float tooth=smoothstep(.33,.81,jaw)*smoothstep(.0001,.0016,y)*soft(x,.011,.018);
        c=mix(c,mix(vec3(.020,.003,.005),vec3(.42,.36,.29),tooth*(.24+.76*human)),split);
        vec3 e=mix(lightInSkin(g,n),lightAt(g,g),eyeball);
        rough=mix(rough,.09,eyeball*(human<.5?.9:1.));
        lit=c*e;
        lit+=gloss(n,eye,rough,.028,.95+.8*oil+1.2*eyeball)*(1.-.85*split);
        lit+=gloss(n,eye,rough*.58,.028,.18+.42*oil);
        // Fine down catches the light along the outline.
        lit+=c*e*pow(1.-max(0.,dot(g,eye)),4.)*.16;
        if(human<.5){
          vec2 pupil=e2-vec2(.0014*attention.x*sign(x),.0004);
          float spark=soft(length(pupil),.0007,.0021);
          lit+=face*(1.-lid)*spark*vec3(.30,.37,.34)*(.30+1.2*uApparition.y);
        }
      }
    }
    if(human<.5){
      // The tube fails as she is revealed. Only her outline survives it.
      float edge=pow(1.-max(0.,abs(dot(g,eye))),3.);
      lit*=1.-.55*uApparition.y;
      lit+=vec3(.007,.012,.013)*edge*(1.+4.*uApparition.y);
    }
    lit*=.46+.54*smoothstep(.0,.085,world.y);
    gl_FragColor=vec4(lit,1.);
  }`

const GAIN=[5.2,5.6]
export function hoodedActor(n,assets,kind){
  const light=castLight(), geometry=assets.poses[kind]
  const uniforms={...assets.materials,...ghostUniforms,...performanceUniforms,...light.uniforms,human:{value:kind},wink:{value:0},freed:{value:new Vector2()}}
  const body=new Mesh(geometry,new ShaderMaterial({vertexShader,fragmentShader,side:DoubleSide,uniforms}))
  body.userData.act=performance(assets.rig,body,!!kind)
  const hair=strands(assets.hair[kind],{...light.uniforms,bones:uniforms.bones},{ghost:!kind})
  body.add(hair)
  // The tubes over her head flicker, and the light on her goes with them.
  const probe=PROBE.shadow
  body.userData.light=()=>{
    const lit=n.calm ? .55 : n.lit?.[0]??.55
    light.update(probe,body.rotation.y+(body.position.z<0?Math.PI:0),GAIN[kind]*(.42+.58*Math.min(1.5,lit/.55)))
  }
  body.userData.light()
  return body
}
