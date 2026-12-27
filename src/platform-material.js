import * as T from 'three'
import { url } from './load.js'

// Every surface of a platform is three things kept apart: what it is made of
// (tiles drawn by tools/platform/grain.cpp), the light that falls on it
// (traced by tools/platform/bake.py) and what it mirrors, worked out per pixel.
export const FLOOR=-.03

let sheet
/** Close-up detail: nine materials, each a colour tile and a relief tile. */
export function materialSheet(small) {
  return sheet||=(async()=>{
    const size=small?512:1024,layers=18,data=new Uint8Array(size*size*4*layers)
    const c=document.createElement('canvas')
    c.width=c.height=size
    const g=c.getContext('2d',{willReadFrequently:true})
    const pictures=await Promise.all(['colour','relief'].map(n=>fetch(url('pf-'+n+(small?'_s':'')+'.webp')).then(r=>{
      if(!r.ok)throw new Error('pf-'+n+' '+r.status)
      return r.blob()
    }).then(b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'}))))
    pictures.forEach((p,j)=>{
      const s=p.width/3
      for(let i=0;i<9;i++) {
        g.drawImage(p,i%3*s,Math.floor(i/3)*s,s,s,0,0,size,size)
        data.set(g.getImageData(0,0,size,size).data,(i*2+j)*size*size*4)
      }
      p.close()
    })
    const t=new T.DataArrayTexture(data,size,size,layers)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.magFilter=T.LinearFilter
    t.minFilter=T.LinearMipmapLinearFilter
    t.generateMipmaps=true
    t.anisotropy=small?4:8
    t.needsUpdate=true
    return t
  })().catch(e=>{sheet=null;throw e})
}

// Radiance reaching any point in the air, in two stacked slabs: the mean
// colour, and which way it comes from.
export const airGLSL=`
  uniform highp sampler3D air;
  uniform vec4 airBox;
  uniform float airRange,uTravel,uB,uTime;
  uniform vec3 uHaze;
  void airLight(vec3 p,out vec3 mean,out vec3 lean){
    vec3 s=clamp(vec3((p.x-airBox.x)/(airBox.y-airBox.x),-p.z/20.,(p.y-airBox.z)/(airBox.w-airBox.z)),0.,1.);
    s=(s*vec3(53.,32.,15.)+.5)/vec3(54.,33.,16.);
    s.z*=.5;
    vec3 a=texture(air,s).rgb;
    mean=a*a*airRange;
    lean=texture(air,s+vec3(0.,0.,.5)).rgb*2.-1.;
  }
  float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}
  // Each bay has a different output. Keep the supply stable even while
  // a platform lamp is in view for several seconds during departure.
  float mains(float z){
    float far=z+31.;
    return (.94+.06*sin(z*.137)+.035*sin(z*.61+1.))*(1.-.12*exp(-far*far*.022));
  }
  float clear(float d){d=max(0.,d-5.);return exp(-d*(.0125+.00042*d));}`

const vertexShader=`
  attribute vec2 kind;
  uniform vec4 matA[64],matB[64];
  uniform float uTravel,uTime;
  varying vec3 P,W,N;
  varying vec2 L;
  flat varying vec4 A,B;
  #ifdef STEP
  float ramp(float u,float a,float b){return u<a?0.:u<a+b?(u-a)*(u-a)/(2.*b):u-a-b*.5;}
  float climb(float u){return .57735*(ramp(u,.8,1.)-ramp(u,.8+9.26647,1.));}
  #endif
  void main(){
    vec3 p=position;
    #ifdef STEP
      // The stairs keep running. One flight comes down, the other goes up.
      float up=step(64.,kind.y),u=(kind.y-64.*up-2.)*.4+.2;
      float run=fract(uTime*(up>.5?1.08:-1.08))*.4;
      p.z+=run;p.y+=climb(u+run)-climb(u);
    #endif
    int id=int(kind.x+.5);
    A=matA[id];B=matB[id];
    P=p;N=normal;L=uv;
    vec4 w=instanceMatrix*vec4(p,1.);
    W=w.xyz;
    gl_Position=projectionMatrix*viewMatrix*w;
  }`

const fragmentShader=`
  varying vec3 P,W,N;
  varying vec2 L;
  flat varying vec4 A,B;
  uniform sampler2D baked,surround;
  uniform float range,station;
  uniform highp sampler2DArray grains;
  uniform vec4 lampAt[LAMPS];
  uniform vec3 lampTone[LAMPS];
  uniform vec3 uWet;
  ${airGLSL}
  float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
  vec3 around(vec3 r,float lod){
    vec3 q=textureLod(surround,vec2(.5+atan(r.x,-r.z)*.1591549,.5+asin(clamp(r.y,-1.,1.))*.3183099),lod).rgb;
    return q*q*4.;
  }
  vec3 tile(float layer,vec2 u,vec2 a,vec2 b,float k){return textureGrad(grains,vec3(u*k,layer),a*k,b*k).rgb;}
  vec3 ratio(float layer,vec2 u,vec2 a,vec2 b,float k){vec3 q=tile(layer,u,a,b,k);return 2.*q*q;}
  vec2 envTerm(float rough,float nv){
    vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
    float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
    return vec2(-1.04,1.04)*a+r.zw;
  }
  float line(float x,float half_,float w){return 1.-smoothstep(half_,half_+max(.0015,w),abs(x));}
  void main(){
    #ifdef FLIP
      if(P.y<${FLOOR.toFixed(3)}+.012)discard;
    #endif
    vec3 V=cameraPosition-W;
    float D=length(V);
    V/=D;
    vec3 p=vec3(P.xy,W.z+uTravel);
    float power=mains(p.z);
    if(A.a>0.){
      vec3 glow=A.rgb*A.a*uB*(A.a>25.?power:1.);
      glow=min(glow,vec3(13.)*A.rgb);
      gl_FragColor=vec4(mix(uHaze,glow,clear(D)),1.);
      return;
    }
    vec3 n=normalize(N),an=abs(n);
    vec3 Ng=n;
    #ifndef FLIP
      if(dot(n,V)<0.)n=-n;
    #endif
    vec3 mean,lean;
    airLight(P,mean,lean);
    #if defined(BAKED)
      vec3 E=texture2D(baked,L).rgb;
      E*=E*range;
    #else
      vec3 E=mean*max(.06,1.+dot(lean,n));
    #endif
    E*=power;
    int pat=int(B.z+.5);
    vec3 base=A.rgb;
    float rough=B.x,metal=B.y;

    // Lay the material along whichever way the surface faces.
    vec3 px=dFdx(p),py=dFdy(p),Tn,Bn;
    vec2 u,a,b;
    if(an.y>.62){u=p.xz;a=px.xz;b=py.xz;Tn=vec3(1.,0.,0.);Bn=vec3(0.,0.,1.);}
    else if(an.x>an.z){u=p.zy;a=px.zy;b=py.zy;Tn=vec3(0.,0.,1.);Bn=vec3(0.,1.,0.);}
    else {u=p.xy;a=px.xy;b=py.xy;Tn=vec3(1.,0.,0.);Bn=vec3(0.,1.,0.);}
    bool ground=an.y>.62;
    float w=max(length(a),length(b));
    vec3 past=tile(16.,u,a,b,.25),broad=tile(16.,u.yx+3.7,a.yx,b.yx,.05);
    vec2 slope=vec2(0.);
    float puddle=0.,up=p.y-(${FLOOR.toFixed(3)});

    if(pat==3){                      // polished granite, 60 cm tiles
      base*=mix(vec3(1.),ratio(4.,u,a,b,1.65),.85);
      vec2 t=u/.6,f=fract(t)-.5,id=floor(t);
      float h=hash(id),e=max(line(abs(f.x)-.5,.0032,w/.6),line(abs(f.y)-.5,.0032,w/.6));
      e*=1.-smoothstep(.02,.12,w);
      base*=.90+.18*h;
      base=mix(base,vec3(.055,.052,.047),e*.8);
      base*=1.-.17*past.r-.14*broad.r;
      rough=clamp(rough+.35*(tile(5.,u,a,b,1.65).b-.42)+.24*past.r*broad.r*2.+.3*e,.10,.9);
      slope=(vec2(h,hash(id+7.))-.5)*.012+(tile(17.,u,a,b,.25).rg-.5)*.03;
    } else if(pat==1){               // concrete
      vec3 q=tile(1.,u,a,b,.5);
      base*=mix(vec3(1.),ratio(0.,u,a,b,.5),.95);
      base*=1.-.32*past.r-.26*broad.r;
      slope=(q.rg-.5)*.55;
      rough=clamp(rough+.8*(q.b-.5)+.12*past.r,.16,1.);
      if(ground&&up<.05){
        float worn=smoothstep(.42,.75,broad.r+.35*(past.b-.5));
        base=mix(base,base*vec3(.70,.685,.65),worn);rough=mix(rough,.78,worn*.8);
      }
    } else if(pat==13){              // old floor with standing water
      vec3 q=tile(1.,u,a,b,.5);
      base*=ratio(0.,u,a,b,.5);
      base*=1.-.55*past.r-.35*broad.r;
      slope=(q.rg-.5)*.8;
      float low=abs(p.x+2.)-3.62;
      float channel=(low-2.95)/.95;
      float bias=.17*exp(-channel*channel)-.08*(1.-smoothstep(.2,1.1,low));
      // The old concrete was poured in short bays. Keep the joints, stains
      // and water table in platform coordinates through the whole arrival.
      float seam=line(mod(p.z+1.25,2.5)-1.25,.003,w)*(1.-smoothstep(.01,.06,w));
      float curb=1.-smoothstep(.15,.22,low);
      float dirt=.25*curb+.32*seam;
      float m=past.b*.55+broad.b*.55+bias+.068*(q.b-.5)+.09*seam;
      if(station>3.5 && p.x>1.62 && p.z<0. && p.z>-20. && D<12.){
        vec2 g=abs(vec2(p.x-2.91,mod(p.z+2.,5.)-2.5))-vec2(.097,.261);
        float drain=length(max(g,0.));
        float near=1.-smoothstep(9.,12.,D);
        dirt+=near*(.5*(1.-smoothstep(.0,.019,drain))+.2*(1.-smoothstep(.0,.11,drain)));
        m-=near*.16*(1.-smoothstep(.0,.24,drain));
      }
      float damp=smoothstep(.42,.60,m);
      puddle=smoothstep(.56,.67,m);
      base*=(1.-.52*damp)*(1.-dirt);
      rough=mix(clamp(rough+.6*(q.b-.5),.2,1.),.44+.09*(q.b-.5),damp);
      // Damp concrete darkens at the wet perimeter. Smooth pools
      // preserve the spectral colour of each lamp above the platform.
      float rim=4.*puddle*(1.-puddle);
      base*=1.-.22*rim;
      rough=mix(rough,.062+.026*past.g,puddle);
      vec2 rip=tile(17.,u,a,b,.7).rg-.5;
      slope=mix(slope,rip*.043,puddle);
    } else if(pat==2){               // asphalt
      vec3 q=tile(3.,u,a,b,1.);
      base*=ratio(2.,u,a,b,1.);
      base*=1.-.42*past.r+.25*(broad.r-.4);
      slope=(q.rg-.5)*.9;
      rough=clamp(rough+.6*(q.b-.6),.3,1.);
      float d=smoothstep(.62,.80,past.b*.6+broad.b*.55);
      base*=1.-.38*d;rough=mix(rough,.30,d*.8);
    } else if(pat==7){               // tactile paving
      vec3 q=tile(1.,u,a,b,.5);
      base*=mix(vec3(1.),ratio(0.,u,a,b,.5),.8);
      vec2 f=(fract(u/.05)-.5)*.05;
      // The last stop has 380 mm tactile panels. Align the stud grid to
      // their actual edges instead of cutting studs at the slab boundaries.
      bool last=station>3.5 && p.x>1.62;
      vec2 local=vec2(u.x-2.28,u.y);
      if(last)f=(fract(local/(.38/6.))-.5)*(.38/6.);
      float r=length(f),fine=1.-smoothstep(.006,.022,w),ring=smoothstep(.0085,.011,r)*(1.-smoothstep(.0135,.016,r));
      slope=(q.rg-.5)*.5-f/max(r,1e-4)*ring*1.1*fine;
      float top=1.-smoothstep(.010,.0135,r);
      base*=mix(1.,.80+.36*top,fine);
      vec2 g=fract(last?local/.38:u/.3)-.5;
      base*=1.-.62*max(line(abs(g.x)-.5,.006,w/.3),line(abs(g.y)-.5,.006,w/.3))*(1.-smoothstep(.01,.08,w));
      float worn=smoothstep(.40,.95,past.r+.45*broad.r-.25*top*fine);
      base=mix(base,vec3(.155,.145,.12)*(1.+.3*top),worn*.72);
      // Polished tops and dirt in the recessed rings of tactile tiles.
      base*=1.-.23*ring*fine;
      rough=clamp(rough+.5*(q.b-.5)-.20*top*fine,.23,1.);
    } else if(pat==4){               // paint on steel, or painted lines
      vec3 q=tile(7.,u,a,b,1.);
      float amount=ground&&up<.05?.35:1.;
      base*=mix(vec3(1.),ratio(6.,u,a,b,1.),amount*.8);
      slope=(q.rg-.5)*.45;
      rough=clamp(rough+.55*(q.b-.42),.2,1.);
      if(ground&&up<.05){
        vec3 c=ratio(0.,u,a,b,.5);
        float worn=smoothstep(.34,.72,past.r*.8+.5*(1.-c.g*.6)+.25*broad.r-.12);
        base=mix(base*c,vec3(.20,.195,.18)*c,worn*.8);rough=.75;
        slope=(tile(1.,u,a,b,.5).rg-.5)*.6;
      } else {
        base*=1.-.34*past.g*step(an.y,.6)-.16*past.r;
        if(ground)base*=vec3(.60,.585,.55);
        // Rust climbs from the foot, where the floor is mopped.
        float r=smoothstep(.34,.0,up-.40*past.r+.10)*step(0.,up)+smoothstep(.74,.95,past.r+.2*broad.r)*.55;
        base=mix(base,vec3(.155,.066,.026)*ratio(14.,u,a,b,1.),clamp(r,0.,1.)*.85);
        rough=mix(rough,.85,r);
      }
    } else if(pat==5){               // painted render
      vec3 q=tile(9.,u,a,b,.5);
      base*=ratio(8.,u,a,b,.5);
      slope=(q.rg-.5)*.55;
      float drip=past.g*(.35+.65*broad.r);
      base*=1.-.36*drip-.24*past.r*broad.r*1.6;
      float splash=smoothstep(.85,.0,up-.5*past.r+.15)*step(-.02,up);
      base*=mix(vec3(1.),vec3(.56,.51,.43),splash*.75);
      if(up<-.05)base*=vec3(.62,.56,.50)*(1.-.35*past.g);
    } else if(pat==6){               // ballast, brown with brake dust
      vec3 q=tile(11.,u,a,b,.65);
      base*=ratio(10.,u,a,b,.65);
      slope=(q.rg-.5)*2.2;
      float r=min(min(abs(abs(p.x)-.545),abs(abs(p.x+4.)-.545)),abs(abs(p.x+15.41)-.545));
      base*=mix(vec3(.62,.43,.30),vec3(1.),smoothstep(.0,.55,r));
    } else if(pat==8||pat==12){      // stainless steel, and stair treads
      vec3 q=tile(13.,u,a,b,2.);
      base*=mix(vec3(1.),ratio(12.,u,a,b,2.),.7);
      slope=(q.rg-.5)*.16;
      rough=clamp(rough+.45*(q.b-.40)+.22*past.r,.12,.8);
      base*=1.-.25*past.r;
      if(pat==12){
        float x=P.x/.0091,f=abs(fract(x)-.5)*2.,fine=1.-smoothstep(.002,.0075,w);
        base*=mix(.62,.20+1.0*smoothstep(.25,.55,f),fine);
        slope.x+=(fract(x)-.5)*.5*fine*step(.5,an.y);
      }
    } else if(pat==9){               // aluminium cladding
      vec3 q=tile(7.,u,a,b,1.);
      base*=mix(vec3(1.),ratio(6.,u,a,b,.5),.55);
      base*=1.-.20*past.g-.16*past.r;
      float jy=line(abs(fract((p.y+.02)/.98)-.5)-.5,.0045,w/.98);
      float jx=an.y>.6?0.:line(an.x>an.z?abs(fract(p.z/1.25)-.5)-.5:9.,.0035,w/1.25)*step(3.,abs(p.x+2.)-3.62);
      float j=max(jy,jx)*step(an.y,.6);
      base*=1.-.86*j;metal*=1.-j;
      vec2 id=vec2(floor((p.y+.02)/.98),floor(p.z/.9));
      slope=(q.rg-.5)*.05+(vec2(hash(id),hash(id+3.))-.5)*.022+(tile(17.,u,a,b,.25).rg-.5)*.07;
      rough=clamp(rough+.4*(q.b-.42)+.12*past.r,.16,.9);
      base*=mix(vec3(1.),vec3(.62,.58,.51),smoothstep(.45,.0,up-.2*past.r)*.7);
    } else if(pat==10){              // small tiles
      vec2 t=u/.052,f=fract(t)-.5,id=floor(t);
      float h=hash(id),e=max(abs(f.x),abs(f.y)),near=1.-smoothstep(.18,.8,w/.052);
      vec3 c=mix(vec3(.62,.60,.56),vec3(.18,.175,.17),step(.62,h));
      c=mix(c,vec3(.42,.33,.22),step(.88,h))*(.8+.4*fract(h*37.));
      base=mix(base*.92,c*mix(1.,.34,smoothstep(.43,.47,e)),near);
      slope=(vec2(fract(h*91.),fract(h*53.))-.5)*.10*near;
      rough=mix(.5,mix(.13,.8,smoothstep(.43,.47,e)),near);
      base*=1.-.4*past.r;
    } else if(pat==11){              // roof sheet
      vec3 r=ratio(14.,u,a,b,1.),q=tile(15.,u,a,b,1.);
      base*=mix(vec3(1.),ratio(6.,u,a,b,1.),.6);
      float leak=smoothstep(.42,.92,broad.r*.62+past.r*.55),old=station>3.5?1.:station>1.5?.6:.32;
      base*=1.-.45*past.r*old;
      base=mix(base,vec3(.17,.074,.030)*r,leak*old*.85);
      if(station>3.5){
        float channel=(abs(p.x+2.)-6.62)/.62;
        float valley=exp(-channel*channel);
        base=mix(base,vec3(.030,.031,.022)*r,clamp(valley*(.45+past.r+.5*past.g),0.,1.)*.92);
      }
      slope=(q.rg-.5)*.4*leak;
      rough=mix(rough,.85,leak);metal*=1.-leak;
    } else if(pat==16||pat==18){     // rust; mould and moss
      vec3 q=tile(15.,u,a,b,1.);
      base*=ratio(14.,u,a,b,1.);
      if(pat==18)base=mix(base,vec3(.33,.32,.27),smoothstep(.62,.25,past.r+.6*broad.r)*.55)*(1.-.5*past.g);
      slope=(q.rg-.5)*.6;rough=clamp(rough+.3*(q.b-.6),.3,1.);
    } else if(pat==15){              // rubber
      rough=clamp(rough+.35*(tile(7.,u,a,b,2.).b-.42),.2,.8);
      base*=1.+.8*past.r;
    } else {
      base*=mix(vec3(1.),ratio(6.,u,a,b,1.),.5)*(1.-.28*past.r);
    }

    // Wick dampness up porous footings, keeping enamel signs clean.
    if(!ground && (pat==1 || pat==18)){
      float tide=1.-smoothstep(.018,.205,up+.13*(past.b-.45)+.05*(broad.r-.5));
      base*=mix(vec3(1.),vec3(.59,.64,.57),tide);
      rough=mix(rough,.43,tide*.73);
    }
    #ifdef FLIP
      // Seen in the floor: a matte polish loses the upper parts first.
      vec3 c=base*E*(1.-.6*metal)+base*metal*.6*around(vec3(0.,.3,-1.),6.);
      c=mix(c,mean*.32,smoothstep(0.,uWet.z,up)*.86)*uB;
      gl_FragColor=vec4(mix(uHaze,c,clear(D)),1.);
    #else

    // Relief shades by turning the surface in the traced light.
    float level=max(.06,1.+dot(lean,n));
    vec3 nb=normalize(n-Tn*slope.x-Bn*slope.y);
    vec3 F0=mix(vec3(.04),base,metal);
    E*=clamp(max(.03,1.+dot(lean,nb))/level,.25,2.1);
    float nv=clamp(dot(nb,V),.03,1.);
    vec2 ab=envTerm(rough,nv);
    vec3 spec=vec3(0.),R=reflect(-V,nb);
    float open=clamp(lum(E)/max(.004,lum(around(nb,7.))),0.,1.2);
    float sharp=0.;
    #ifdef FLOORS
      float fr=.04+.96*pow(1.-nv,5.);
      sharp=clamp(mix(uWet.x*(1.-smoothstep(.20,.62,rough)),uWet.y,puddle)*fr*mix(6.,1.35,puddle),0.,.86)*(1.-smoothstep(22.,60.,D));
      spec+=around(R,clamp(8.+1.6*log2(max(rough,.03)),0.,8.))*open*(F0*ab.x+ab.y)*(1.-min(1.,sharp*2.));
    #else
      spec+=around(R,clamp(8.+1.6*log2(max(rough,.03)),0.,8.))*open*(F0*ab.x+ab.y);
    #endif
    if(D<46.&&rough<.86){
      float al=max(.014,rough*rough),k=al*.5;
      for(int i=0;i<LAMPS;i++){
        float span=lampAt[i].w;
        if(span<0.)continue;
        vec3 l=lampAt[i].xyz-P;
        l.z-=20.*floor(l.z/20.+.5);
        float d2=dot(l,l);
        if(d2>90.)continue;
        float dl=clamp((R.z*dot(R,l)-l.z)/max(.001,1.-R.z*R.z),-span,span);
        l.z+=dl;
        vec3 q=dot(l,R)*R-l;
        l+=q*clamp(.05/max(1e-4,length(q)),0.,1.);
        float d=max(.005,length(l));l/=d;
        float nl=dot(nb,l);
        if(nl<=0.||dot(Ng*sign(dot(Ng,V)),l)<=0.)continue;
        vec3 h=normalize(l+V);
        float nh=clamp(dot(nb,h),0.,1.),vh=clamp(dot(V,h),0.,1.);
        float wide=min(1.,al+span*.5/d),q2=nh*nh*(al*al-1.)+1.;
        float Dg=al*al/(3.1416*q2*q2)*(al/wide);
        float Gm=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);
        vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
        spec+=F*min(Dg*Gm*nl,26.)*lampTone[i]*power*(1.-smoothstep(30.,90.,d2))/(d*d+.02);
      }
    }
    vec3 c=(base*(1.-metal)*E+spec*mix(1.,.72,rough))*uB;
    float seen=clear(D);
    c=mix(uHaze,c,seen);
    #ifdef GLASS
      float f=.05+.95*pow(1.-nv,5.);
      gl_FragColor=vec4(spec*uB*2.2*seen+vec3(.010,.016,.015)*mean*uB,clamp(.10+f,0.,.8));
    #else
      gl_FragColor=vec4(c,1.-sharp);
    #endif
    #endif
  }`

export function platformMaterial(uniforms,defines,lamps) {
  const m=new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,defines:{...defines,LAMPS:lamps},side:T.DoubleSide,
    transparent:!!(defines.FLOORS||defines.GLASS),forceSinglePass:true
  })
  if(defines.GLASS){m.depthWrite=false;m.premultipliedAlpha=true;m.blending=T.CustomBlending;m.blendSrc=T.OneFactor;m.blendDst=T.OneMinusSrcAlphaFactor}
  return m
}

/** Night over the neighbourhood: sodium haze low down, nothing above it. */
export function nightSky(shared) {
  return new T.ShaderMaterial({
    uniforms:shared,side:T.DoubleSide,
    vertexShader:`varying vec3 W;void main(){vec4 w=modelMatrix*vec4(position,1.);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`
      varying vec3 W;
      uniform float uTravel,uB;
      uniform vec3 uHaze;
      float h(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}
      float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      void main(){
        float z=W.z+uTravel,y=max(0.,W.y);
        float roof=2.6+3.2*soft(vec2(floor(z/6.5),3.))+.7*soft(vec2(floor(z/2.1),9.));
        float cloud=.75+.5*soft(vec2(z*.06,y*.16));
        vec3 glow=vec3(.034,.0205,.0105)*cloud*exp(-y*.17)+vec3(.0042,.0046,.0062);
        // Distant roofs are only a darker edge in the haze.
        glow*=mix(.42,1.,smoothstep(-.05,.05,y-roof));
        glow+=(h(gl_FragCoord.xy)-.5)*.0016;
        gl_FragColor=vec4(glow*1.25,1.);
      }`
  })
}
