import * as T from 'three'

// Surface types. The second and third numbers are roughness and metalness;
// the last picks a detail pattern in the shader.
const types={
  satin:[.48,0,0], matte:[.82,0,0], rubber:[.68,0,0], gloss:[.16,0,0], ceramic:[.11,0,0],
  wood:[.42,0,1], fabric:[.95,0,2], knit:[1,0,3], brushed:[.33,1,4], chrome:[.13,1,0],
  metal:[.42,.9,0], powder:[.56,0,5], plaster:[.9,0,6], concrete:[.8,0,7], leaf:[.38,0,8],
  paper:[.92,0,9], glass:[.05,0,0], leather:[.52,0,10], net:[.74,0,11], ply:[.55,0,12], soil:[1,0,7], emit:[1,0,0],
  duct:[.43,.91,13]
}
export const MATERIAL=Object.fromEntries(Object.keys(types).map((k,i)=>[k,i]))
const table=Object.values(types).map(([r,m,p])=>`vec3(${r.toFixed(3)},${m.toFixed(2)},${p.toFixed(1)})`)

// Colours used throughout the suite and what they are made of. A builder can
// always say so itself with k.mat('leather').
const known={
  wood:[0xba8154,0x9d805f,0xc5b390,0x705f4d,0x8d5d3a,0x9c6a43,0x7d5437,0x5e4332,0x4a3329,0x8a5b3b,0x6d4a30,0x7d4a2a,0x5a301c,0x6d3a20],
  chrome:[0x99a3a1,0xc2cbcd,0xb4bcbf,0x879094],
  brushed:[0xb7c1c4,0xd1d7d7,0xaab3b4,0x858f94,0xb4b7b0,0x9ba5a1],
  metal:[0x606c71,0x89979c,0xa7b3b8],
  powder:[0x22292b,0x252e32,0x505352],
  rubber:[0x13181b,0x32393b,0x15191b,0x14181a],
  glass:[0x0a0e12],
  leaf:[0x668042,0x477252,0x376443,0x70a355,0x477455,0x5d8c4d,0x86a75c,0x5d8a4a,0x8c974c,0x46502c],
  soil:[0x30261c], paper:[0xd5ceaf,0xddd8c9,0xe5bd60,0xb48a5c,0x9c774d,0xe9e6da,0xf0efe8],
  fabric:[0x4d726e,0x354248,0x25323c,0x404347,0x334542],
  plaster:[0xd6d2c6,0x9aa39d,0x5f7d75]
}
const lookup=new Map(Object.entries(known).flatMap(([k,list])=>list.map(c=>[c,MATERIAL[k]])))
// Emissive colours are stored as a fraction of this radiance.
export const EMIT=64
export const materialOf=c=>c<0?MATERIAL.emit:lookup.get(c)??MATERIAL.satin

// One tiling sheet: broad cloud, fine speckle and the slope of the cloud.
let sheet
function noiseSheet() {
  if(sheet) return sheet
  const n=256, a=new Float32Array(n*n), data=new Uint8Array(n*n*4)
  let s=77
  const rnd=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
  for(let f=4,w=.5;f<=128;f*=2,w*=.56) {
    const g=Float32Array.from({length:f*f},rnd)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
      const u=x*f/n,v=y*f/n,i=Math.floor(u),j=Math.floor(v)
      const q=t=>t*t*(3-2*t),p=q(u-i),r=q(v-j),at=(i,j)=>g[j%f*f+i%f]
      a[y*n+x]+=w*((at(i,j)*(1-p)+at(i+1,j)*p)*(1-r)+(at(i,j+1)*(1-p)+at(i+1,j+1)*p)*r)
    }
  }
  let lo=9,hi=0
  for(const v of a){lo=Math.min(lo,v);hi=Math.max(hi,v)}
  const h=(x,y)=>(a[(y&255)*n+(x&255)]-lo)/(hi-lo)
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++) {
    data[i++]=255*h(x,y)
    data[i++]=255*rnd()
    data[i++]=T.MathUtils.clamp(128+900*(h(x+1,y)-h(x-1,y)),0,255)
    data[i++]=T.MathUtils.clamp(128+900*(h(x,y+1)-h(x,y-1)),0,255)
  }
  sheet=new T.DataTexture(data,n,n)
  sheet.wrapS=sheet.wrapT=T.RepeatWrapping
  sheet.magFilter=T.LinearFilter
  sheet.minFilter=T.LinearMipmapLinearFilter
  sheet.generateMipmaps=true
  sheet.anisotropy=8
  sheet.needsUpdate=true
  return sheet
}

// Even light, for when the traced light does not fit the room.
function flat() {
  const t=new T.DataTexture(new Uint8Array([118,118,118,255]),1,1)
  t.needsUpdate=true
  return t
}
// No detail at all: mean colour, no slope.
function plain() {
  const t=new T.DataArrayTexture(new Uint8Array(32).fill(0).map((_,i)=>[180,180,180,255,128,128,128,255][i%8]),1,1,8)
  t.needsUpdate=true
  return t
}
// Uniforms shared by every surface in the suite.
export function officeUniforms(light={}) {
  const black=new T.CubeTexture()
  return {
    lights:{value:1}, noise:{value:noiseSheet()}, probe0:{value:black}, probe1:{value:black}, probe2:{value:black},
    probed:{value:0}, clip:{value:0}, eye:{value:new T.Vector3()}, range:{value:new T.Vector2(...(light.range||[1.4,.35]))},
    floorA:{value:light.floorA||flat()}, floorB:{value:light.floorB||flat()}, deskA:{value:light.deskA||flat()}, deskB:{value:light.deskB||flat()}, suite:{value:new T.Matrix4()}, grains:{value:light.grain||plain()},
    lampAt:{value:[]}, lampAxis:{value:[]}, lampTone:{value:[]}
  }
}

export const lightingGLSL=(lamps,small)=>`
  #define LAMPS ${small?0:lamps}
  uniform float lights,probed,clip;
  uniform vec2 range;
  uniform vec3 eye;
  uniform sampler2D noise;
  uniform samplerCube probe0,probe1,probe2;
  #if LAMPS>0
  uniform vec4 lampAt[LAMPS],lampAxis[LAMPS];
  uniform vec3 lampTone[LAMPS];
  #endif
  float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
  // Baked light is stored as a square root, for finer steps in the shadows.
  vec3 bakedLight(vec3 a,vec3 b){return a*a*range.x*lights+b*b*range.y;}
  // The plan maps are 64 texels per metre (32 on small screens). Compare
  // light at the contact to the same bake over an 11 cm area. Use the
  // ceiling circuit only, so the glow from a laptop stays intact.
  vec3 planLight(sampler2D ceiling,sampler2D local,vec2 uv){
    vec3 direct=texture2D(ceiling,uv).rgb;
    float around=lum(textureLod(ceiling,uv,${small?'1.8':'2.8'}).rgb);
    float contact=smoothstep(.03,.33,(around-lum(direct))/max(.12,around));
    vec3 spill=texture2D(local,uv).rgb;
    return direct*direct*range.x*lights*(1.-.32*contact)+spill*spill*range.y;
  }
  vec3 boxed(vec3 P,vec3 R,vec3 C){
    vec3 a=(vec3(5.94,3.48,11.33)-P)/R,b=(vec3(-5.98,0.,-7.64)-P)/R,m=max(a,b);
    return P+R*max(.05,min(m.x,min(m.y,m.z)))-C;
  }
  // Three captures along the aisle, blended by distance.
  vec3 room(vec3 P,vec3 R,float lod){
    if(probed==0.)return vec3(0.);
    R+=vec3(1e-5);
    float t=P.z;
    vec3 a=vec3(0.);
    if(t>-3.6 && t<6.4) a=textureLod(probe1,boxed(P,R,vec3(0.,1.45,1.4)),lod).rgb;
    if(t>2.4) a=mix(a,textureLod(probe0,boxed(P,R,vec3(0.,1.45,7.4)),lod).rgb,smoothstep(2.4,6.4,t));
    if(t<.4) a=mix(a,textureLod(probe2,boxed(P,R,vec3(0.,1.45,-4.6)),lod).rgb,1.-smoothstep(-3.6,.4,t));
    return a*mix(.4,1.,lights);
  }
  vec2 envTerm(float rough,float nv){
    vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
    float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
    return vec2(-1.04,1.04)*a+r.zw;
  }
  // Specular light: the captured room, plus each lamp as a globe or a tube.
  vec3 gleam(vec3 P,vec3 N,vec3 V,vec3 F0,float rough,vec3 E){
    float nv=clamp(dot(N,V),.02,1.);
    vec3 R=reflect(-V,N);
    float lod=clamp(1.2+log2(max(rough,.02))*1.15+5.6,0.,7.);
    vec3 env=mix(room(P,R,lod),E,smoothstep(.55,1.,rough));
    float open=clamp(lum(E)/max(.02,lum(room(P,N,7.))),0.,1.);
    open=mix(open,1.,.12*(1.-rough));
    vec2 ab=envTerm(rough,nv);
    vec3 spec=env*open*(F0*ab.x+ab.y);
    #if LAMPS>0
    float a=max(.012,rough*rough);
    for(int i=0;i<LAMPS;i++){
      vec3 L=lampAt[i].xyz-P;
      // Point on the tube nearest to the mirrored ray. Globes have no length.
      vec3 ax=lampAxis[i].xyz;
      float ra=dot(R,ax),span=lampAxis[i].w;
      L+=ax*clamp((dot(R,L)*ra-dot(L,ax))/max(.001,1.-ra*ra),-span,span);
      float d2=dot(L,L);
      if(d2>100.)continue;
      // Nearest point of a round shade to the mirrored ray.
      vec3 toRay=dot(L,R)*R-L;
      L+=toRay*clamp(lampAt[i].w/max(1e-4,length(toRay)),0.,1.);
      float d=length(L);
      L/=d;
      float nl=dot(N,L);
      if(nl<=0.)continue;
      vec3 H=normalize(L+V);
      float nh=clamp(dot(N,H),0.,1.),vh=clamp(dot(V,H),0.,1.);
      // Spread a tube's energy along its projected length. Treating its
      // whole length as a bulb burned white stripes into the oak and metal.
      float wide=min(1.,a+lampAt[i].w*.5/d),q=nh*nh*(a*a-1.)+1.;
      float along=min(1.,wide+span*(1.-ra*ra)*.5/d);
      float D=a*a/(3.1416*q*q)*(a*a/(wide*along));
      float k=a*.5,G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);
      vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
      spec+=F*min(D*G*nl,40.)*lampTone[i]*mix(.35,1.,lights)*open*(1.-smoothstep(25.,100.,d2))/d2;
    }
    #endif
    return spec;
  }`

const surfaceVertex=`
  attribute vec4 tone,bakeA,bakeB;
  attribute vec2 grain;
  centroid varying vec3 P,N;
  centroid varying vec4 C;
  centroid varying vec3 A,B;
  varying vec2 G;
  flat varying float M;
  uniform mat3 turn;
  uniform vec4 place;
  void main(){
    // Suite coordinates. The rolling chair and the doors carry their own.
    P=turn*position+place.xyz; N=turn*normal;
    C=tone; M=floor(tone.a*255.+.5); A=bakeA.rgb; B=bakeB.rgb; G=grain;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`

export const patternGLSL=`
  // Colour as a ratio of the mean, and relief. Layers come in pairs.
  uniform sampler2DArray grains;
  vec3 ratio(vec2 uv,float layer){vec3 q=texture(grains,vec3(uv,layer)).rgb;return 2.*q*q;}
  vec3 relief(vec2 uv,float layer){return texture(grains,vec3(uv,layer+1.)).rgb-vec3(.5,.5,0.);}

  // Slope of a height pattern in the plane of a surface.
  vec3 tilt(vec3 N,vec3 P,vec2 uv,vec2 slope){
    vec3 a=dFdx(P),b=dFdy(P);
    vec2 u=dFdx(uv),v=dFdy(uv);
    vec3 t=a*v.y-b*u.y, s=b*u.x-a*v.x;
    float k=inversesqrt(max(1e-20,max(dot(t,t),dot(s,s))));
    return normalize(N-(t*slope.x+s*slope.y)*k*sign(u.x*v.y-u.y*v.x));
  }`

export function surfaceMaterial(shared,lamps,small,fixed,net) {
  const uniforms={...shared,turn:{value:new T.Matrix3()},place:{value:new T.Vector4()}}
  return new T.ShaderMaterial({
    uniforms, defines:net?{NET:1}:{},
    // Woven chair backs let the room show through. See glassMaterial on alpha.
    ...(net?{transparent:true,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}:{}),
    vertexShader:surfaceVertex,
    fragmentShader:`
      centroid varying vec3 P,N;
      centroid varying vec4 C;
      centroid varying vec3 A,B;
      varying vec2 G;
      flat varying float M;
      uniform sampler2D deskA,deskB;
      ${lightingGLSL(lamps,small)}
      ${patternGLSL}
      const vec3 kinds[${table.length}]=vec3[](${table.join(',')});
      void main(){
        vec3 base=C.rgb*C.rgb;
        int id=int(M+.5);
        if(id==${MATERIAL.emit}){
          vec3 light=base*${EMIT.toFixed(1)}*mix(1.,lights,B.r);
          // The reflections need the true brightness; the camera clips it,
          // which also keeps the edges of the tubes smooth.
          if(clip>0.)light*=min(1.,clip/max(.001,max(light.r,max(light.g,light.b))));
          gl_FragColor=vec4(light,distance(eye,P));
        } else {
        vec3 kind=kinds[id];
        float rough=kind.x, metal=kind.y;
        int pattern=int(kind.z+.5);
        vec3 n=normalize(N), V=normalize(eye-P);
        #ifdef NET
          if(dot(n,V)<0.)n=-n;
        #endif
        vec3 E=bakedLight(A,B);
        // Desktops read a finer light map drawn in plan.
        if(n.y>.9&&P.y>.742&&P.y<.7535){
          vec2 q=vec2((P.x+6.)/12.,(P.z+7.65)/19.);
          E=planLight(deskA,deskB,q);
        }
        float far=smoothstep(2.,7.,distance(eye,P));
        if(pattern==1){
          // Oak boards, oiled: the open pores stay matt.
          vec2 q=vec2(G.y/.6,G.x/2.4);
          vec3 cut=relief(q,0.);
          base*=mix(vec3(1.),ratio(q,0.),.82);
          rough=clamp(.36+.68*(cut.b-.30),.28,.8);
          n=tilt(n,P,G,.45*vec2(.25*cut.g,cut.r));
        } else if(pattern==2||pattern==3){
          float at=pattern==2?6.:2.;
          vec2 q=G/(pattern==2?.12:.14);
          vec3 yarn=relief(q,at);
          base*=ratio(q,at)*(.90+.20*texture2D(noise,G*1.7).r);
          n=tilt(n,P,G,2.2*yarn.rg+.10*(texture2D(noise,G*2.6).ba-.5));
          // Loose fibres catch light at the outline.
          float edge=1.-clamp(dot(n,V),0.,1.);
          E*=1.+.85*edge*edge*edge;
        } else if(pattern==12){
          // Birch plywood on edge: long grain and end grain by turns.
          float y=P.y/.0028+.15*texture2D(noise,G*vec2(1.3,.2)).r,w=fwidth(y),q=fract(y*.5);
          float ply=mix(.5,smoothstep(.0,.06,q)-smoothstep(.5,.56,q),1.-smoothstep(.35,1.2,w));
          base*=(.62+.52*ply)*(.88+.24*texture2D(noise,G*vec2(31.,31.)).g);
        } else if(pattern==13){
          // Rolled galvanised steel. Dust catches beneath the lips of the
          // actual 33 mm collars, which start 7.1 m behind the room origin.
          float joint=abs(fract((P.z+7.0835)/1.1+.5)-.5)*1.1;
          float ring=(1.-smoothstep(.016,.052,joint))*(1.-smoothstep(.03,.15,fwidth(P.z)));
          vec4 zinc=texture2D(noise,G*3.1);
          float age=texture2D(noise,G*vec2(.57,1.62)).r;
          rough+=.17*(age-.5)+.14*(zinc.r-.5)+.17*ring;
          base*=(.89+.11*age+.09*(zinc.g-.5))*(1.-.46*ring);
          n=tilt(n,P,G,.05*(zinc.ba-.5)*(1.-far));
        } else if(pattern==4){
          float hair=texture2D(noise,G*vec2(1.6,190.)).g;
          float smudge=texture2D(noise,G*3.1).r;
          rough+=.12*(hair-.5)*(1.-far)+.16*(smudge-.45);
          base*=.95+.10*hair*(1.-far);
          n=tilt(n,P,G,vec2(0.,.06*(hair-.5)*(1.-far)));
        } else if(pattern==5){
          vec4 q=texture2D(noise,G*21.);
          n=tilt(n,P,G,.20*(q.ba-.5)*(1.-far));
          rough+=.10*(texture2D(noise,G*1.7).r-.5);
        } else if(pattern==6){
          vec4 q=texture2D(noise,G*5.);
          n=tilt(n,P,G,.035*(q.ba-.5));
          base*=.965+.07*texture2D(noise,G*.23).r;
          // Scuffs where bags and chairs meet the paint.
          base*=1.-.14*smoothstep(.55,.8,texture2D(noise,G*vec2(.9,1.7)).r)*(1.-smoothstep(.2,1.,P.y));
        } else if(pattern==7){
          // Cast against plywood: sheet joints, tie holes, fine pores.
          float a=texture2D(noise,G*.31).r,b=texture2D(noise,G*2.3).r,g=texture2D(noise,G*7.).g;
          base*=.80+.22*a+.10*b+.07*(g-.5);
          vec2 sheet=vec2(G.x/2.44,G.y/1.22),q=abs(fract(sheet)-.5);
          float seam=smoothstep(.0035,.0015,min((.5-q.x)*2.,.5-q.y));
          vec2 tie=(fract(sheet*vec2(4.,2.))-.5)*vec2(.61,.61);
          float hole=smoothstep(.017,.013,length(tie));
          base*=(1.-.35*seam)*(1.-.45*hole)*(.94+.12*fract(sin(dot(floor(sheet),vec2(12.99,78.2)))*43758.5));
          base*=1.-.35*smoothstep(.93,.97,texture2D(noise,G*2.9).g)*(1.-far);
          n=tilt(n,P,G,.03*(texture2D(noise,G*2.2).ba-.5));
        } else if(pattern==8){
          float vein=.5+.5*sin(G.x*230.+abs(G.y)*420.);
          base*=.86+.18*vein*(1.-far)+.16*texture2D(noise,G*5.).r;
          E*=1.12;
          rough+=.12*(texture2D(noise,G*9.).r-.5);
        } else if(pattern==9){
          base*=.94+.10*texture2D(noise,G*vec2(4.,7.)).r+.04*(texture2D(noise,G*13.).g-.5);
        } else if(pattern==10){
          vec4 q=texture2D(noise,G*13.);
          n=tilt(n,P,G,.30*(q.ba-.5)*(1.-.7*far));
          base*=.86+.24*texture2D(noise,G*1.2).r;
          rough+=.16*(q.r-.5);
        } else {
          // Fingerprints and dust on moulded parts.
          rough+=.10*(texture2D(noise,G*4.).r-.5)*(1.-far);
        }
        // Where the surface turns within one pixel, spread its highlight.
        vec3 turns=fwidth(n);
        rough=clamp(sqrt(rough*rough+min(.30,.55*dot(turns,turns))),.04,1.);
        // Woven surfaces scatter light too broadly to resolve a lamp or
        // a cubemap. Use the baked irradiance under the fibre sheen.
        vec3 rgb=base*(1.-metal)*E;
        if(pattern==2||pattern==3)rgb+=.012*E;
        else rgb+=gleam(P,n,V,mix(vec3(.04),base,metal),rough,E);
        // Polished edges thinner than a pixel would break into bright dots.
        if(clip>0.)rgb*=min(1.,1.5/max(.001,max(rgb.r,max(rgb.g,rgb.b))));
        gl_FragColor=vec4(rgb,distance(eye,P));
        #ifdef NET
          vec2 cell=G*vec2(300.,420.),wide=fwidth(cell);
          float seen=1.-smoothstep(.35,1.1,max(wide.x,wide.y));
          vec2 hole=abs(fract(cell+vec2(.5*mod(floor(cell.y),2.),0.))-.5);
          float open=smoothstep(.40,.22,length(hole));
          gl_FragColor.a=mix(.70,1.-.92*open,seen)+.25*pow(1.-abs(dot(n,V)),2.);
        #endif
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Pinned paper, whiteboards and labels.
export function printMaterial(shared,map,lamps,small) {
  return new T.ShaderMaterial({
    uniforms:{...shared,map:{value:map}},
    vertexShader:`
      attribute vec4 bakeA,bakeB;
      attribute vec3 facing;
      centroid varying vec3 P,N,A,B;
      varying vec2 U;
      void main(){ P=position; N=facing; U=uv; A=bakeA.rgb; B=bakeB.rgb; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      centroid varying vec3 P,N,A,B;
      varying vec2 U;
      uniform sampler2D map;
      ${lightingGLSL(lamps,small)}
      void main(){
        vec3 base=texture2D(map,U).rgb*.86, E=bakedLight(A,B), n=normalize(N), V=normalize(eye-P);
        // The drinks in the fridge stand in front of their own light panel.
        bool cold=U.x>${(1340/2048).toFixed(4)}&&U.x<${(1717/2048).toFixed(4)}&&U.y<${(1-653/1600).toFixed(4)}&&U.y>${(1-1336/1600).toFixed(4)};
        bool board=U.x<${(1161/2048).toFixed(4)}&&U.y>${(1-651/1600).toFixed(4)};
        if(cold) E+=vec3(1.05,1.2,1.28);
        gl_FragColor=vec4(base*E+gleam(P,n,V,vec3(.04),board?.22:cold?.1:.8,E),distance(eye,P));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Computer displays: their own light through a faintly reflective panel.
export function displayMaterial(shared,map,lamps,small) {
  return new T.ShaderMaterial({
    uniforms:{...shared,map:{value:map}},
    vertexShader:`
      attribute vec3 facing;
      centroid varying vec3 P,N;
      varying vec2 U;
      void main(){ P=position; N=facing; U=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      centroid varying vec3 P,N;
      varying vec2 U;
      uniform sampler2D map;
      ${lightingGLSL(lamps,small)}
      void main(){
        vec3 n=normalize(N),V=normalize(eye-P);
        float face=clamp(dot(n,V),0.,1.);
        // Keep the panel's white point below the overhead fluorescents so
        // text on a light editor stays readable next to the dark monitors.
        vec3 panel=texture2D(map,U).rgb;
        float white=1.05-.26*smoothstep(.34,.98,lum(panel));
        vec3 rgb=panel*vec3(.94,.97,1.)*white*mix(.62,1.,smoothstep(0.,.55,face));
        rgb+=vec3(.0035,.004,.0045)+room(P,reflect(-V,n),2.6)*(.018+.5*pow(1.-face,5.));
        gl_FragColor=vec4(rgb,distance(eye,P));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Clear partitions, and the night windows with raindrops on the outside.
export function glassMaterial(shared,{rain=false,small=false}={}) {
  return new T.ShaderMaterial({
    uniforms:shared, transparent:true, depthWrite:false, side:T.DoubleSide,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    // Alpha carries the distance for the camera's focus. Leave it alone.
    blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor,
    defines:rain?{RAIN:1}:{},
    vertexShader:`
      uniform mat4 suite;
      centroid varying vec3 P,N;
      void main(){
        mat4 local=suite*modelMatrix;
        P=(local*vec4(position,1.)).xyz; N=mat3(local)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      centroid varying vec3 P,N;
      ${lightingGLSL(0,true)}
      void main(){
        vec3 n=normalize(N),V=normalize(eye-P);
        if(dot(n,V)<0.)n=-n;
        // Panes are never perfectly flat; the reflection swims a little.
        vec2 q=abs(n.x)>.5?P.zy:P.xy;
        n=normalize(n+.006*(texture2D(noise,q*.13).b-.5)*vec3(abs(n.z),1.,abs(n.x)));
        float f=.04+.96*pow(1.-clamp(dot(n,V),0.,1.),5.);
        f=2.*f/(1.+f);
        vec3 seen=room(P,reflect(-V,n),.6);
        // Preserve transmitted light head-on. Reflections replace it as
        // the view turns shallow, including on the interior meeting walls.
        float a=.018+.96*f, haze=.004*texture2D(noise,q*.9).r;
        vec3 rgb=seen*f+haze;
        #ifdef RAIN
        // Beads cling in cells of a loose grid, each a tiny upside-down lens.
        for(int i=0;i<2;i++){
          float s=i==0?26.:61.;
          vec2 g=q*s+vec2(0.,float(i)*7.3),id=floor(g),h=texture2D(noise,(id+.5)/256.).rg;
          vec2 d=fract(g)-.5-.5*(h-.5);
          d.x*=1.25;
          float r=.13+.21*h.x, m=smoothstep(r,r*.72,length(d))*step(.46,h.y)*(1.-smoothstep(4.,9.,distance(eye,P)));
          rgb+=m*(vec3(.030,.042,.062)*smoothstep(-r,r,-d.y)+vec3(.20,.17,.13)*smoothstep(.55*r,0.,length(d+vec2(.3,-.45)*r)));
          a=mix(a,max(a,.62),m);
        }
        #endif
        gl_FragColor=vec4(rgb,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// The whole floor is one plane: loop-pile carpet tiles, terrazzo at the pantry
// and the woven rug in the lounge.
export function floorMaterial(shared,lamps,small) {
  return new T.ShaderMaterial({
    uniforms:shared,
    vertexShader:`
      uniform mat4 suite;
      varying vec3 P;
      void main(){ P=(suite*modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 P;
      uniform sampler2D floorA,floorB;
      uniform sampler2DArray grains;
      ${lightingGLSL(lamps,small)}
      float inside(vec2 p,vec2 a,vec2 b){vec2 d=min(p-a,b-p);return min(d.x,d.y);}
      vec2 hash(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
      void main(){
        vec2 p=P.xz,uv=vec2((p.x+6.)/12.,(p.y+7.65)/19.);
        vec3 E=planLight(floorA,floorB,uv);
        vec3 V=normalize(eye-P),n=vec3(0.,1.,0.),base;
        float d=distance(eye,P),rough=1.,F=.02;
        vec2 bump=vec2(0.);
        float pantry=inside(p,vec2(4.42,.22),vec2(5.95,6.06)),rug=inside(p,vec2(1.25,6.9),vec2(4.9,9.6));
        if(pantry>0.){
          // Ground terrazzo: marble chips in grey cement, sealed and mopped.
          vec4 broad=texture2D(noise,p*.31),fine=texture2D(noise,p*3.1);
          base=vec3(.36,.35,.325)*(.86+.26*broad.r);
          for(int i=0;i<2;i++){
            vec2 g=p*(i==0?34.:71.),id=floor(g),h=hash(id+float(i)*17.),q=fract(g)-.5-.42*(h-.5);
            float a=h.x*6.28;
            q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
            float r=max(abs(q.x)*(1.+h.y),abs(q.y)+.3*abs(q.x)),w=fwidth(g.x)+.02;
            float chip=smoothstep(.27+w,.27-w,r)*step(.36,h.y);
            base=mix(base,h.x<.3?vec3(.07,.075,.08):h.x<.55?vec3(.30,.15,.10):h.x<.8?vec3(.17,.23,.22):vec3(.60,.58,.53),chip);
          }
          vec2 joint=abs(fract(p/1.)-.5);
          base*=1.-.55*smoothstep(.4965,.499,max(joint.x,joint.y));
          rough=.17+.18*broad.r+.06*fine.r; F=.045;
          bump=.012*(fine.ba-.5);
        } else if(rug>0.){
          float at=(p.y-6.9)/.225,band=mod(floor(at),4.);
          base=band<.5?vec3(.32,.105,.052):abs(band-2.)<.5?vec3(.060,.115,.108):vec3(.50,.42,.30);
          if(rug<.11)base=vec3(.105,.030,.018);
          vec3 yarn=texture(grains,vec3(p/vec2(.36,.26),6.)).rgb,lift=texture(grains,vec3(p/vec2(.36,.26),7.)).rgb;
          float nap=texture2D(noise,p*vec2(2.6,15.)).r,wool=texture2D(noise,p*9.).r;
          base*=2.*yarn*yarn*(.74+.38*nap+.16*wool);
          base*=1.-.30*smoothstep(.42,.5,abs(fract(at)-.5));
          bump=2.*(lift.rg-.5);
          E*=mix(.72,1.,smoothstep(0.,.02,rug));
        } else {
          // Half-metre tiles, each turned a quarter from its neighbour.
          vec2 g=(p+vec2(6.,7.65))/.5,id=floor(g),c=fract(g)-.5;
          vec2 seed=hash(id);
          float turned=mod(id.x+id.y,2.),pick=seed.x;
          // Small dye-lot differences. Old tiles fade into one another
          // where footsteps have bent the pile across their joints.
          float dust=texture2D(noise,p*.23).r;
          float worn=1.-smoothstep(.14,1.14,abs(p.x)+.48*(dust-.5));
          base=vec3(.090,.095,.099)*(.94+.12*seed.y);
          if(pick>.93)base=vec3(.068,.090,.089); else if(pick>.80)base=vec3(.108,.111,.110); else if(pick<.10)base=vec3(.073,.079,.084);
          base=mix(base,vec3(.087,.090,.090),.52*worn);
          vec2 q=(turned>.5?p:p.yx)/.5+seed,gx=dFdx(p)/.5,gy=dFdy(p)/.5;
          if(turned<.5){gx=gx.yx;gy=gy.yx;}
          vec3 lift=textureGrad(grains,vec3(q,5.),gx,gy).rgb;
          // 2 mm peak relief for the loose loops. Keep the derivatives in
          // room space so the yarn mip stays stable when stepping over seams.
          float nap=1.-.45*worn;
          vec2 view=turned>.5?V.xz:V.zx;
          q+=view*(lift.b-.5)*(.004*nap/max(.4,V.y));
          vec3 yarn=textureGrad(grains,vec3(q,4.),gx,gy).rgb;
          base*=1.10*mix(vec3(1.),2.*yarn*yarn,.60*nap);
          vec4 track=texture2D(noise,p*vec2(.61,.43));
          float lint=texture2D(noise,p*2.3).r;
          base*=(.78+.44*track.r)*(1.+.22*(lint-.5));
          base*=1.-(.11+.19*(1.-dust))*worn;
          // Keep the tile joints from sparkling as the camera moves.
          vec2 pixel=max(abs(gx)+abs(gy),vec2(.007));
          if(turned<.5)pixel=pixel.yx;
          vec2 seam=(1.-smoothstep(vec2(0.),pixel,.5-abs(c)))*(.007/pixel);
          base*=1.-.33*nap*max(seam.x,seam.y);
          bump=2.4*nap*(lift.rg-.5);
          if(turned<.5)bump=bump.yx;
          bump+=.12*(track.ba-.5)-.10*sign(c)*seam;
          if(rug>-.05)E*=.6+.4*smoothstep(0.,.05,-rug);
          if(pantry>-.03){base=vec3(.30);rough=.38;F=.5;}
        }
        n=normalize(vec3(-bump.x,1.,-bump.y));
        vec3 rgb;
        if(rough>.9){
          // Grazing light silvers raised loops. Skip all eight lamp tests
          // and reflection probes over the carpet and lounge rug.
          float edge=1.-clamp(dot(n,V),0.,1.);
          rgb=(base+.014+(.025+.28*base)*edge*edge*edge)*E;
        } else rgb=base*E+gleam(P,n,V,vec3(F),rough,E);
        gl_FragColor=vec4(rgb,d);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Signs and films that were drawn on a canvas. lit: shines by itself.
export function signMaterial(shared,map,{lit=0,cut=false,rough=.6,lamps=0,small=false}={}) {
  return new T.ShaderMaterial({
    uniforms:{...shared,map:{value:map},lit:{value:lit}},
    vertexShader:`
      uniform mat4 suite;
      centroid varying vec3 P,N;
      varying vec2 U;
      void main(){ mat4 m=suite*modelMatrix; P=(m*vec4(position,1.)).xyz; N=mat3(m)*normal; U=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      centroid varying vec3 P,N;
      varying vec2 U;
      uniform sampler2D map;
      uniform float lit;
      ${lightingGLSL(lamps,small)}
      void main(){
        vec4 c=texture2D(map,U);
        ${cut?'if(c.a<.45)discard;':''}
        vec3 n=normalize(N),V=normalize(eye-P);
        vec3 E=room(P,n,7.)+.03;
        vec3 rgb=lit>0.?c.rgb*lit:c.rgb*E*.9+gleam(P,n,V,vec3(.04),${rough.toFixed(2)},E);
        gl_FragColor=vec4(rgb,distance(eye,P));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Sudirman at night, wrapped around the window side. See the credits for the
// photograph. Lit windows are pushed above white so that they bloom.
export function cityMaterial(photo) {
  return new T.ShaderMaterial({
    uniforms:{photo:{value:photo},lights:{value:1}}, side:T.BackSide,
    vertexShader:`varying vec2 U; void main(){ U=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec2 U;
      uniform sampler2D photo;
      void main(){
        vec3 c=texture2D(photo,U).rgb;
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=c*.62+c*smoothstep(.22,1.,l)*1.5+vec3(.0022,.0028,.0042);
        gl_FragColor=vec4(c,60.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
