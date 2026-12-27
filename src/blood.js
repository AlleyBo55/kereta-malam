import * as THREE from 'three'; import { url } from './load.js';
/** Blood. One picture (tools: gen.py): r thickness and g wetness on the floor, four strips end to end along the carriage; b thickness on the glass, four panels.
 *  Colour comes from how much light is left after passing through it twice; what is still wet mirrors the tubes and any lamp that goes by. */
export const BD = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }
BD.value.needsUpdate = true
export function loadBlood() {
  stain.value ??= stains()
  BD.value = new THREE.TextureLoader().load(globalThis.__bd || url('blood.webp'), t=>sampleFloor(t.image))
  BD.value.colorSpace = THREE.NoColorSpace
  BD.value.anisotropy = 4
}
// Two-centimetre cells are fine enough for a heel. Read once after both
// atlases arrive, never from the GPU or the canvas during a footstep.
let floorMap
function sampleFloor(image) {
  const c=document.createElement('canvas')
  c.width=1024
  c.height=256
  const g=c.getContext('2d')
  g.drawImage(stain.value.image,0,0,1024,128)
  const spill=g.getImageData(0,0,1024,128).data
  g.drawImage(image,0,0,256,256)
  const pool=g.getImageData(0,0,256,256).data
  floorMap=new Uint8Array(1024*128)
  for(let j=0;j<1024;j++){
    const z=(j+.5)*20/1024-10
    const strip=(z+10.1)*.2, tile=Math.min(3,Math.floor(strip))
    const u=Math.min(255,Math.floor(4+(strip-tile)*248))
    for(let i=0;i<128;i++){
      const x=(.5-(i+.5)/128)*2.9
      const v=Math.floor(64*(tile+.5+x/1.29))
      const edge=1-THREE.MathUtils.smoothstep(Math.abs(x),.60,.64)
      const old=edge>0?pool[4*(v*256+u)]*.91*edge:0
      const k=i*1024+j
      floorMap[k]=Math.max(old,spill[4*k+2]*.76)
    }
  }
}
export function bloodAt(x,z){
  if(!floorMap||Math.abs(x)>=1.45||Math.abs(z)>=10)return 0
  return floorMap[Math.floor((.5-x/2.9)*128)*1024+Math.floor((.5+z/20)*1024)]/255
}
// One carriage-sized atlas, generated once. Red stores both walls, green
// marks the time a rivulet reaches each point. Blue stores the floor. The
// upper and lower walls are independent, so the opposite seats never match.
export const stain = {value:null}
function stains() {
  let seed=92741
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const sheet=()=>{
    const c=document.createElement('canvas')
    c.width=2048
    c.height=512
    const g=c.getContext('2d')
    g.fillStyle='#000'
    g.fillRect(0,0,c.width,c.height)
    return g
  }
  const wall=sheet(), floor=sheet()
  let g=wall
  const ink=(density,time=0)=>{
    const v=Math.floor(255*density)
    return g===wall ? 'rgb('+v+','+Math.floor(v*time)+',0)' : 'rgb(0,0,'+v+')'
  }
  // A broken fluid edge catches in the grooves in the floor and upholstery.
  function pool(z,y,w,h,angle,depth) {
    g.save()
    g.translate(z,y)
    g.rotate(angle)
    g.scale(w,h)
    g.fillStyle=ink(depth)
    g.beginPath()
    let f=1
    for(let i=0;i<66;i++){
      const a=Math.PI*2*i/66
      f=.51*f+.49*(.69+.58*rand())
      const r=f+(rand()<.088?.36*rand():0)
      g.lineTo(Math.cos(a)*r,Math.sin(a)*r)
    }
    g.closePath()
    g.fill()
    g.restore()
  }
  // Droplets get smaller and rounder as the spray fans out.
  function splash(z,y,w,h,a) {
    g.save()
    g.translate(z,y)
    g.rotate(a)
    g.fillStyle=ink(.79)
    g.beginPath()
    for(let i=0;i<137;i++) {
      const d=rand()**.71, t=rand()*6.283
      const x=Math.cos(t)*w*d, v=Math.sin(t)*h*d
      const r=.003+rand()**4*.026*(1.-.68*d)
      g.moveTo(x,v)
      g.ellipse(x,v,r*(1+2*rand()),r,t*.11,0,Math.PI*2)
    }
    g.fill()
    g.restore()
  }
  function run(z,y,len,w) {
    const start=rand()*.42, end=Math.min(.99,start+.12+len*.47)
    const paint=g.createLinearGradient(0,y,0,y-len)
    paint.addColorStop(0,ink(.77,start))
    paint.addColorStop(1,ink(.77,end))
    g.strokeStyle=paint
    g.lineCap='round'
    g.lineWidth=w
    const x=z+(rand()-.5)*.042
    g.beginPath()
    g.moveTo(z,y)
    g.bezierCurveTo(z,y-len*.54,x+.017,y-len*.68,x,y-len)
    g.stroke()
    g.fillStyle=ink(.77,end)
    g.beginPath()
    g.ellipse(x,y-len,w*.85,w*1.28,0,0,7)
    g.fill()
  }
  // A handful of distinct impact sites. Preserve islands of clean metal and
  // the original hand on the right window. Let some runs reach the cushions.
  const left=[-8.6,-6.84,-5.37,-2.5,-.08,1.17,3.34,4.06,5.54,7.55,9.03]
  const right=[-9.23,-7.38,-4.05,-3.52,-1.01,.55,2.4,3.43,4.2,6.26,7.04,8.53]
  for(const [side,sites] of [left,right].entries()){
    g.save()
    g.setTransform(102.4,0,0,-102.4,1024,512-side*256)
    g.beginPath()
    g.rect(-10,0,20,2.5)
    g.clip()
    for(const z of sites){
      const y=.85+rand()*.84, angle=(rand()-.5)*1.64
      const spread=.21+rand()*.44, height=.069+.135*rand()
      splash(z,y,spread*2.65,height*3.85,angle)
      pool(z,y,spread*.82,height*.61,angle,.66)
      for(let j=0;j<17;j++) {
        const t=(rand()-.5)*spread*2.15
        const x=z+t*Math.cos(angle), v=y+t*Math.sin(angle)+(rand()-.5)*height*2.74
        const size=rand()**2
        pool(x,v,.021+size*.25,.01+size*.06,angle+rand()*.26,.54+.45*rand())
        if(j<11) run(x,v,.16+rand()**1.66*1.49,.008+rand()**3*.041)
      }
      if(rand()>.42) {
        const low=.32+rand()*.25
        pool(z,low,.15+rand()*.35,.22,angle,.78)
        splash(z,low,.57,.28,angle)
      }
    }
    // A streak of blood runs from the impact point into the bottom seal.
    for(const bay of [-1,0,1]){
      const sd=2*side-1, z=4.82*bay+sd*.36, y=1.245+bay*.013
      splash(z,y,.79,.47,.38*sd)
      for(let j=0;j<22;j++){
        const offset=rand()-.5, yy=y+.23*rand()
        pool(z+offset,yy,.079+rand()*.12,.019+.023*rand(),.68*offset,.82)
        run(z+offset,yy,.35+rand()*.80,.006+.015*rand())
      }
    }
    g.restore()
  }
  // A dragged weight left a dark, irregular tide mark over the seat edge.
  for(const side of [0,1]){
    g.save()
    g.setTransform(102.4,0,0,-102.4,1024,512-side*256)
    for(const z of (side?[5.78,4.13,.31,-4.0,-8.7]:[8.77,4.6,1.02,-.9,-4.4,-8.83])){
      for(let i=0;i<34;i++) {
        const shift=(rand()-.5)*.51
        const h=.48+.22*Math.cos(shift*8)+.14*(rand()-.5)
        g.strokeStyle=ink(.59+.38*rand())
        g.lineWidth=.009+.018*rand()
        g.beginPath()
        g.moveTo(z+shift,h)
        g.bezierCurveTo(z+shift+.055,h-.18,z+shift-.05,.32,z+shift+.02,.12+rand()*.46)
        g.stroke()
      }
      splash(z,.46,.69,.32,.42)
    }
    g.restore()
  }
  g=floor
  g.setTransform(102.4,0,0,-512/2.9,1024,256)
  // Parallel smears on either side of the new, readable trail of soles.
  for(const sign of [-1,1]){
    for(let i=0;i<86;i++){
      const z=-8+rand()*14, x=sign*(.34+rand()*.29)
      g.strokeStyle=ink(.54+.41*rand())
      g.lineCap='round'
      g.lineWidth=.003+rand()**3*.043
      g.beginPath()
      g.moveTo(z,x)
      g.bezierCurveTo(z+.46,x+.06,z+.75,x-.17,z+.9+rand()*1.4,x+.046)
      g.stroke()
    }
  }
  for(const [sites,sign] of [[left,-1],[right,1]]) {
    for(const z of sites){
      const x=sign*(.3+.62*rand())
      const a=sign*(rand()-.5)*1.35
      const r=.24+.31*rand()
      splash(z,x,r*2.4,.73,a)
      pool(z,x,r,.15+.32*rand(),a,.72)
      for(let j=0;j<12;j++){
        const s=rand()**2
        pool(z+(rand()-.5)*r*1.85,x+(rand()-.5)*.66,.035+s*r*.82,.019+s*.106,a,.48+.52*rand())
      }
    }
  }
  wall.globalCompositeOperation='lighter'
  wall.drawImage(floor.canvas,0,0)
  const tex=new THREE.CanvasTexture(wall.canvas)
  tex.anisotropy=3
  return tex
}

export const BLOOD_F = `uniform sampler2D uBd;
  uniform vec4 uTrail;
  float krlSole(vec2 w) {
    if(uTrail.x<=0.)return 0.;
    float a=(w.y*uTrail.y+9.57)/uTrail.z;
    float i=floor(a+.5);
    if(i<0.||i>uTrail.w||i>uTrail.x)return 0.;
    float side=mod(i,2.)*2.-1.;
    float z=(a-i)*uTrail.z;
    float x=(-w.x*uTrail.y-.046*sin(i*3.21))*side-.137-.087*z;
    vec2 q=vec2(x,z);
    float fore=length((q-vec2(.004,.064))/vec2(.066,.094));
    float heel=length((q-vec2(-.003,-.088))/vec2(.056,.061));
    float grit=textureLod(uNk,w*2.2,0.).r;
    float shape=1.-smoothstep(.87,1.08,min(fore,heel)+.19*(grit-.5));
    // A worn left heel and alternating chevrons distinguish Kai's shoes
    // from the old drag mark beneath them.
    if(side<0.)shape*=smoothstep(-.154,-.109,z-.38*x+.018*grit);
    float groove=abs(fract(z*39.+abs(x)*17.)-.5);
    float relief=1.-.53*(1.-smoothstep(.05,.17,groove));
    return shape*relief*(.79+.25*grit)*smoothstep(.0,.62,uTrail.x-i);
  }
  vec3 krlX(vec3 p){ float b=p.z-uPass.x; return vec3(vLit)+vec3(1.,.58,.26)*uPass.y*exp(-b*b*(uPass.y>.6?.10:.9))*smoothstep(2.3,.6,p.y); }
  uniform sampler2D uStain;
  uniform float uBleed;
  // Project continuously across the steel, window rubbers and glass. The
  // denser leading drop sinks a few centimetres ahead of the thin runoff.
  vec2 krlSpill(vec3 w,vec3 bx,vec3 by) {
    vec2 p=w.zy, gx=bx.zy, gy=by.zy;
    if(abs(w.z)>9.64){
      p.x=sign(w.z)*8.6+w.x;
      gx.x=bx.x;
      gy.x=by.x;
    }
    else {
      vec3 face=abs(cross(bx,by));
      if(face.z>max(face.x,face.y)){
        // The dividers at the ends of each bench face down the aisle.
        p.x+=1.3-abs(w.x);
        gx.x-=sign(w.x)*bx.x;
        gy.x-=sign(w.x)*by.x;
      }
    }
    #if defined(KRM) && KRM==2
    // Follow the slope over the front of the cushion.
    p.y += (abs(w.x)-1.16)*.48;
    gx.y += sign(w.x)*bx.x*.48;
    gy.y += sign(w.x)*by.x*.48;
    #endif
    vec2 scale=vec2(.05,.2);
    vec2 uv=vec2(.5,step(0.,w.x)*.5)+p*scale;
    vec2 fine=textureGrad(uNk,p*.72,gx*.72,gy*.72).rg-.5;
    vec2 m=textureGrad(uStain,uv+fine*scale*.007,gx*scale,gy*scale).rg;
    if(m.r<.012)return vec2(0.);
    float time=uBleed-m.g/m.r;
    float flow=smoothstep(-.012,.013,time);
    float wet=1.-smoothstep(.01,.032,abs(time));
    return vec2(m.r*flow*(.94+.32*fine.g),wet);
  }
  vec3 krlFresh(vec3 w,vec3 original,vec2 stain,float cloth){
    float ink=clamp(stain.x,0.,1.);
    float shade=smoothstep(.18,.93,ink);
    // Part of the light passes through the film, reflects off the
    // underlying finish and is absorbed again on its way out.
    vec3 stainRGB=mix(vec3(.098,.004,.003),vec3(.041,.0011,.0012),shade);
    vec3 X=krlX(w)*(.16+.84*smoothstep(.0,.16,dot(original,vec3(.3,.59,.11))));
    vec3 colour=original*exp(-ink*vec3(1.9-.55*cloth,6.4,7.2))+X*stainRGB;
    // Porous moquette wicks the edge into the fibres. Enamel keeps a
    // narrow wet catchlight at the moving lower edge of the same stain.
    float rim=smoothstep(.06,.3,ink)*(1.-smoothstep(.32,.72,ink));
    colour*=mix(vec3(1.),vec3(.73,.54,.41),rim*(.48+.52*cloth));
    colour+=X*(vec3(.035,.003,.002)+vec3(.055,.047,.038)*rim*(1.-cloth))*stain.y;
    return mix(original,colour*mix(1.,1.18,cloth),vEv.x*smoothstep(.02,.38,ink));
  }
  // the two rows of tubes and the lamp outside, seen in a surface at p along r; w = how blurred
  vec3 krlGl(vec3 p, vec3 r, float w){
    float l=max(length(r.xy),1e-3), s=0.;
    vec2 d=r.xy/l;
    for(int i=0;i<2;i++){
      vec2 a=vec2(i==0?-.57:.57,2.145)-p.xy;
      float t=dot(a,d);
      if(t<=0.)continue;
      float e=a.x*d.y-a.y*d.x, q=.022+max(w,.032)*t/l, z=p.z+r.z*t/l;
      float row=(z-.03)/1.38;
      float bank=(1.-smoothstep(.31,.48,abs(fract(row)-.5)))*(1.-smoothstep(9.28,9.66,abs(z)));
      if(i==1)bank*=1.-.87*(1.-smoothstep(.38,.52,abs(row-2.5)));
      s+=exp(-e*e/(q*q))*.022/q*bank;
    }
    vec3 L=normalize(vec3(sign(r.x)*2.7,2.05,uPass.x)-p);
    float k=.0016+w*w*1.4;
    return vec3(5.1,5.3,5.)*s*vLit+vec3(1.,.58,.26)*uPass.y*(.024/k*exp((dot(L,r)-1.)/k)+.7*exp((dot(L,r)-1.)*26.));
  }
  vec2 krlFl(vec2 q){ float i=clamp(floor((q.y+10.1)*.2),0.,3.); return vec2((16.+((q.y+10.1)*.2-i)*992.)/1024.,1.-(i+.5+clamp(q.x/1.29,-.5,.5))*.25); }
  // which picture is on which pane, 4 more = mirrored, 9 = clean glass
  const float KC[5]=float[5](.86,2.67,3.97,5.68,8.7); const int KP[20]=int[20](0,9,9,7,1, 9,1,9,4,9, 9,0,1,9,2, 3,9,0,2,9);
  float krlPane(vec2 q, float sd, vec2 gx, vec2 gy){ float a=abs(q.x); int j=a<1.72?0:a<3.1?1:a<4.83?2:a<6.8?3:4; int v=KP[j+(q.x>0.?5:0)+(sd>0.?10:0)]; if(v>8) return 0.; float k=float(v&3); vec2 u=vec2((a-KC[j])*(v>3?-1.:1.)/1.02+.5,(q.y-.78)/1.02); if(u.x<.004||u.x>.996||u.y<.004||u.y>.996) return 0.; vec2 o=vec2(mod(k,2.),k<1.5?1.:0.); return textureGrad(uBd,(u+o)*.5,gx/2.04,gy/2.04).b; }
  // light that is left: thin and wet is red, thick is almost black, dry is brown
  vec3 krlTr(float d, float wet){ return exp(-d*mix(vec3(1.25,6.0,6.8),vec3(.95,8.6,9.6),wet)); }
  vec3 krlSc(float wet){ return mix(vec3(.051,.0069,.0037),vec3(.069,.0018,.0016),wet); }`;
/** on the floor and what stands on it, after the carriage light has been applied */
export const BLOOD = `
  #ifdef STANDARD
  { vec3 bX=dFdx(vKrlW), bY=dFdy(vKrlW); if(vEv.x>0.&&vKrlW.y<.03&&abs(vKrlW.x)<1.42){ vec3 w=vKrlW; vec2 gx=vec2(bX.z*.19375,-bX.x*.1938), gy=vec2(bY.z*.19375,-bY.x*.1938); vec2 t=textureGrad(uBd,krlFl(w.xz),gx,gy).rg;
    vec2 scale=vec2(.05,1./2.9), uv=.5+w.zx*scale;
    float splash=textureGrad(uStain,uv,bX.zx*scale,bY.zx*scale).b;
    t*=1.-smoothstep(.60,.64,abs(w.x));
    float printInk=krlSole(w.xz);
    float original=t.r;
    t.r=max(max(t.r*.91,splash*.76),printInk);
    t.g=max(max(t.g,splash*1.07),printInk*1.23);
    if(t.r>.012){ float px=length(vec2(length(gx),length(gy)))*1024., nr=clamp(1.6-px*.45,0.,1.), n=textureLod(uNk,w.xz*1.3,px*.4).r-.5, f=textureLod(uNk,vec2(w.x*2.1,w.z*.05),px*.3).g-.5; float T=t.r*(1.+(n*.5+f*.9)*smoothstep(.45,.22,t.r)*nr), c=smoothstep(.012,.05,T);
      float wet=smoothstep(.22,.62,t.g+n*.10), d=T*2.3+3.6*T*T; d+=(1.-wet)*.5*smoothstep(.28,.36,T)*smoothstep(.62,.42,T); vec3 e=vec3(0.,1.,0.);
      if(nr>0.&&printInk<.01&&original>splash*.75){ vec2 g=vec2(textureGrad(uBd,krlFl(w.xz+vec2(.005,0.)),gx,gy).r,textureGrad(uBd,krlFl(w.xz+vec2(0.,.005)),gx,gy).r)-original; g=g*2.2*(1.-.55*T)+vec2(n,f)*.05*(1.-smoothstep(.3,.5,T)); e=normalize(vec3(-g.x*nr,1.,-g.y*nr)); }
      const vec3 Y=vec3(.3,.59,.11); vec3 X=krlX(vKrlW), E=vec3(dot(reflectedLight.indirectDiffuse,Y)/max(dot(diffuseColor.rgb,Y),.01)), tr=krlTr(d,wet); vec3 V=inverseTransformDirection(normalize(vViewPosition),viewMatrix), r=reflect(-V,e); r.y=abs(r.y); float F=.032+.968*pow(1.-clamp(dot(e,V),0.,1.),5.); F=min(F,.5); float ro=mix(.20,.009,wet*smoothstep(.10,.36,T)), k=mix(.25,1.,wet)*smoothstep(.07,.32,T);
      // Rough, drying margins break up the light reflected in a pool.
      // Retain the floor texture between individual tread blocks.
      float margin=smoothstep(.025,.17,T)*(1.-smoothstep(.17,.37,T));
      ro+=.19*margin*(.7+.6*f);
      tr*=1.-vec3(.26,.42,.47)*margin;
      vec3 s=min(krlGl(w,r,ro),vec3(3.6))*k*(.9+.14*wet);
      #ifdef USE_ENVMAP
      s+=min(getIBLRadiance(normalize(vViewPosition),normalize((viewMatrix*vec4(e,0.)).xyz),mix(.62,.07,wet)),vec3(.45))*mix(X,vec3(vLit),.2)*k;
      #endif
      outgoingLight=mix(outgoingLight,(dot(diffuseColor.rgb,Y)<.012?outgoingLight*tr+krlSc(wet)*(1.-tr)*X:(diffuseColor.rgb*tr+krlSc(wet)*(1.-tr))*E*X)+s*F*step(uWl.x,.004),c*vEv.x);
      // The narrow film at the margin is translucent. Fresher soles pick
      // up more of the light moving down the aisle than the settled pools.
      float rim=1.-smoothstep(.18,.72,T);
      outgoingLight+=vEv.x*X*vec3(.033,.0009,.0012)*c*(.61+.69*rim);
      outgoingLight+=vec3(.26,.005,.003)*printInk*printInk*X*vEv.x;
    }
  }
    if(vEv.x>0. && vKrlW.y>.03 && vKrlW.y<2.05 && (abs(vKrlW.x)>.64 || abs(vKrlW.z)>9.64)){
      vec2 stain=krlSpill(vKrlW,bX,bY);
      #if defined(KRM) && KRM==2
        float fabric=1.;
      #else
        float fabric=0.;
      #endif
      if(stain.x>.012)outgoingLight=krlFresh(vKrlW,outgoingLight,stain,fabric);
    }
    // the seat it came from, soaked, with a hand sliding off its edge; and the frame of the end door, where it held on once more
    if(vEv.x>0.&&(vKrlW.z<-9.70?vKrlW.x>.40&&abs(vKrlW.y-.85)<.6:vKrlW.x>.66&&vKrlW.y<.52&&vKrlW.y>.22&&abs(vKrlW.z-5.1)<.85)){ bool s=vKrlW.z>0.; vec3 w=vKrlW; float v=(w.x-.70)+(.43-w.y)*-1., n=textureLod(uNk,w.zx*vec2(.055,.05)+w.y*.05,0.).r, n2=textureLod(uNk,w.zx*.17+w.y*.11,0.).g; vec2 o=s?vec2(w.z-4.18,v+.50):vec2(w.x+.09,w.y-.40), u=vec2(o.x/1.02,o.y/1.02);
      float T=u.x>.004&&u.x<.996&&u.y>.004&&u.y<.996?textureGrad(uBd,(u+(s?vec2(0.,1.):vec2(1.,0.)))*.5,(s?vec2(bX.z,bX.x+bX.y):bX.xy)/2.04,(s?vec2(bY.z,bY.x+bY.y):bY.xy)/2.04).b:0.; T*=.75+.5*n2; float d=T*2.6+3.*T*T; vec3 A=vec3(1.2,6.2,7.); if(s){ float e=length(vec2((w.z-5.42)*.85,max(v-.12,0.)*1.1+max(.0-v,0.)*.9))-.17-(n-.5)*.24-(n2-.5)*.07; d=max(d*.8,smoothstep(.035,-.06,e)*1.5+smoothstep(.0,-.012,e)*smoothstep(-.05,-.015,e)*.45); A=vec3(1.25,2.6,2.7); }
      vec3 tr=exp(-d*A); outgoingLight=mix(outgoingLight,outgoingLight*tr+vec3(.030,.0022,.0016)*(1.-tr)*krlX(w),vEv.x); } }
  #endif
`;
/** on the panes, after everything else the glass does */
export const BLOOD_G = `if(vEv.z>0.&&vKrlW.y>.78&&vKrlW.y<1.80){ vec2 q=vKrlW.zy, gx=dFdx(q), gy=dFdy(q); float sd=sign(vKrlW.x), pane=krlPane(q,sd,gx,gy);
    vec2 splash=krlSpill(vKrlW,dFdx(vKrlW),dFdy(vKrlW));
    float T=max(pane*1.25,splash.x); if(T>.012){ float n=textureLod(uNk,q*1.7,0.).r-.5, px=max(length(gx),length(gy))*502.; T*=1.+n*.23; float c=smoothstep(.015,.06,T)*vEv.z, d=T*1.8+3.*T*T, wet=smoothstep(.16,.42,T); vec2 g=vec2(0.); if(px<2.5&&pane>splash.x) g=(vec2(krlPane(q+vec2(.003,0.),sd,gx,gy),krlPane(q+vec2(0.,.003),sd,gx,gy))-pane+n*.03)*1.6;
    vec3 e=normalize(vec3(-sd,-g.y,-g.x)), V=normalize(cameraPosition-vKrlW), tr=krlTr(d,.7); if(vRow>.5) V=normalize(vec3(-sd*.3,.1,-sign(vKrlW.z))); vec3 r=reflect(-V,e); r.x=-sd*abs(r.x); float F=.035+.965*pow(1.-clamp(dot(e,V),0.,1.),5.); vec3 X=krlX(vKrlW); float a=c*(1.-exp(-d*4.));
    vec3 col=mix(vec3(.101,.005,.003),vec3(.028,.0012,.001),smoothstep(.2,2.6,d))*X*(.95+.27*n);
    col+=krlGl(vKrlW,r,mix(.10,.035,wet))*F*c+tr*vec3(.9,.05,.02)*(1.-exp(-d*3.))*uPass.y*exp(-(vKrlW.z-uPass.x)*(vKrlW.z-uPass.x)*.35)*.16;
    col+=X*vec3(.033,.003,.002)*splash.y;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,col,a); gl_FragColor.a=mix(gl_FragColor.a,1.,a); }
    if(vRow<.5 && vEv.z>.35 && abs(vKrlW.x)<1.44 && abs(q.x)<6.){
      // The missing polygon is the same ring used for the remaining
      // three-dimensional teeth in wreckage.js. Leave the tunnel visible.
      float bay=floor(q.x/4.82+.5);
      vec2 p=q-vec2(bay*4.82+sd*.36,1.245+.013*bay);
      p.y/=.865;
      float a=atan(p.y,p.x)*3.50140875+11.;
      float id=floor(a), phase=bay*2.1+sd;
      vec2 k=mod(id+vec2(0.,1.),22.);
      vec2 r=.224+.053*sin(2.39*k+phase)+.036*cos(k*4.152-phase);
      float arc=fract(a)*.28559933;
      float edge=r.x*r.y*.28173256/(r.x*sin(arc)+r.y*sin(.28559933-arc));
      float d=length(p)-edge;
      float rim=1.-smoothstep(0.,.006+fwidth(d),d);
      if(d<0.)discard;
      float cracks=textureGrad(uCk,.5+p/1.56,gx/1.56,gy/1.56).r;
      float shine=clamp(rim*.85+cracks*2.8,0.,1.);
      gl_FragColor.rgb+=shine*vec3(.43,.59,.61)*(.04+vLit);
      gl_FragColor.a=mix(gl_FragColor.a,1.,shine);
    }
  }
  `;
