import { cocScale, focusDistance } from './pov.js'
import { applyHorrorGrade } from './horror-grade.js'
import * as THREE from 'three';
import { WATER_LENS, wetLens } from './swim.js';
const E = new THREE.Euler(), FULL = 'varying vec2 u0; void main(){ u0=uv; gl_Position=vec4(position.xy,0.,1.); }', Y = 'const vec3 Y=vec3(.2126,.7152,.0722);';

// Use the corner radius for radial distortion on tall phones as well as wide
// displays. Leave a little sensor overscan so rolling shutter never stretches
// the outermost column of pixels as Kai turns.
const LENS = `
  // Camcorder only. Mix, tracking disturbance, focus miss and tape position.
  uniform vec4 tape;
  float rowNoise, slip;
  float hs(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  ${WATER_LENS}
  float radius2(vec2 q) {
    vec2 ray=(q-.5)*vec2(asp,1.);
    return 4.*dot(ray,ray)/(1.+asp*asp);
  }
  vec2 throughLens(vec2 q) {
    // A second radial term puts the curve into the outer door frames.
    float r=radius2(q);
    float bend=mix(.026+.012*vh,.085*(1.+asp*asp),cc)+.042*tape.x;
    float rim=.016*vh*(1.-cc)+.021*tape.x;
    float scale=(1.+r*(bend+rim*r))/(1.+bend+rim);
    vec2 uv=.5+(q-.5)*(scale*.989)+rs*(q.y-.5);
    // PAL line timing. A loose tape guide bends a small group of lines in
    // one direction, then releases them. Keep the centre of the image stable.
    float row=floor(q.y*min(288.,.5/px.y));
    rowNoise=hs(vec2(row,seed))-.5;
    // Narrow head-switching noise at the lower edge of the recording.
    float head=.19*tape.x*(1.-smoothstep(.002,.012,q.y));
    slip=head+tape.y*(1.-smoothstep(.002,.027,abs(q.y-tape.w)));
    uv.x+=(rowNoise*.00054*tape.x+slip*(.007+.011*rowNoise))/max(.75,asp);
    return skim(uv,q);
  }
  float lensLight(float r2,vec3 color) {
    float old=smoothstep(.05,.80,r2)*mix(.34,.30,cc);
    float r=radius2(u0);
    float edge=r*(.19+.19*r);
    // Leave a little more latitude for dark figures at the edge of the aisle.
    edge*=.65+.35*smoothstep(.018,.24,dot(color,Y));
    return (1.-mix(old,edge,vh*(1.-cc)))*(1.-cc*.20);
  }
  vec3 halation(vec3 glow,vec3 surface) {
    // The faint warm rim lives outside the bright tubes, not in their cores.
    float edge=smoothstep(.011,.12,dot(glow,Y))*(1.-smoothstep(.05,.85,dot(surface,Y)));
    return glow*(1.+(vec3(.115,.046,-.014)*vh*(1.-cc)+vec3(.98,.82,.58)*tape.x)*edge);
  }
  vec3 readNoise(vec2 q) {
    // One low-frequency sample with slowly changing channel weights.
    vec3 n=textureLod(nz,q,0.).rgb-.5;
    return vec3(dot(sw,n),dot(sw,n.gbr),dot(sw,n.brg));
  }
`;

// Night POV is exposed for the passenger and the walls. Leave a trace of the
// fluorescent green while keeping warm skin and the red moquette distinct.
// Compress the three channels together so speculars do not shift hue.
const GRADE = `        gl_FragColor=vec4(a,1.);
        if(vh<1.){
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }
        vec3 o=gl_FragColor.rgb; if(vh>0.){
          vec3 x=a*ex*mix(vec3(1.),vec3(.885,1.01,1.095),dv);
          vec3 v=mix(x*4.5,1.099*pow(max(x,1e-5),vec3(.45))-.099,step(.018,x));
          float hi=max(v.r,max(v.g,v.b)), knee=.76;
          float compressed=knee+.24*(1.-exp(-max(hi-knee,0.)/.24));
          v*=min(1.,compressed/max(hi,.001));
          v=mix(v,vec3(1.),smoothstep(1.17,2.65,hi)*.67);
          o=mix(o,v,vh); }
        float y=dot(o,Y); o=mix(vec3(y),o,mix(.92,.42,cc)); o=mix(o,o*vec3(1.008,1.,.996)+vec3(.009,.009,.012)*(1.-y),dv); o=mix(o,o*vec3(.985,1.01,.95)+vec3(.026,.028,.024),cc); o=mix(o,o*o*(3.-2.*o),mix(.24,.23,vh)); o+=vec3(-.006,.0,.008)*(1.-y);
        o+=(hs(gl_FragCoord.xy+seed)-.5)/255.; o+=(hs(floor(gl_FragCoord.xy/8.)+floor(seed*.1))-.5)*.012*cc;
        if(vh>0.){
          float lum=dot(o,Y), shade=1.-smoothstep(.085,.57,lum);
          o=mix(vec3(lum),o,1.-(.045*dv+.16*shade)*vh);
          // Preserve the toe below the darkest shades. Cool the light falling
          // off the ceiling without dyeing bright details on faces and signs.
          o*=mix(vec3(1.),vec3(.899,1.012,1.017),shade*vh);
          o+=vec3(.007,.008,.010)*shade*vh*(1.-smoothstep(.0,.17,lum));
          // Cool black toe, green midtones and old yellow-white fluorescent
          // tubes. The chroma in brake lights and warning signs survives.
          if(tape.x>0.){
            float warm=smoothstep(.04,.29,o.r-o.g);
            vec3 tubeColor=mix(vec3(.97,1.04,1.008),vec3(1.095,1.05,.905),smoothstep(.09,.67,lum));
            o*=mix(vec3(1.),tubeColor,tape.x*(1.-warm*.81));
            o+=tape.x*shade*(vec3(.018,.017,.021)+vec3(.060)*smoothstep(.016,.22,lum));
            // Chroma is recorded at a lower horizontal resolution than
            // brightness. The blue and red mottling shows up in unlit bays.
            vec3 fuzz=textureLod(nz,u0*vec2(asp*.82,1.47)+s2.xy,0.).rgb-.5;
            o+=tape.x*(.017+.039*shade)*vec3(fuzz.r+fuzz.g,fuzz.g,fuzz.b+fuzz.g);
            // A line loses colour lock before the picture starts to tear.
            o=mix(o,vec3(dot(o,Y)),.72*slip);
            o+=tape.x*rowNoise*(.014+.014*lum);
            if(slip>0.){
              float snow=hs(vec2(floor(gl_FragCoord.x*.38),seed+rowNoise));
              o+=slip*(snow-.24)*.23;
            }
          }
          if(cc>0.){
            o*=1.-.018*step(.5,fract(u0.y*288.));
            float line=step(.99965,hs(vec2(floor(u0.y*288.),seed)));
            o+=line*(1.-step(.05,abs(u0.x-hs(vec2(seed,9.)))))*.16;
          }
        }
        if(swim.w>0.) o=throughWater(o);
        gl_FragColor=vec4(o*step(.0001,gain),1.);`;

// Mobile builds never resolve an MSAA buffer, sample a depth texture or build
// a full-frame mip chain. Quarter-size light spill doubles as an exposure meter.
const LITE_SPILL = `
  varying vec2 u0;
  uniform sampler2D t;
  uniform vec2 px;
  void main(){
    vec2 o=px*vec2(1.,-1.);
    vec3 a=texture2D(t,u0+px).rgb+texture2D(t,u0-px).rgb
          +texture2D(t,u0+o).rgb+texture2D(t,u0-o).rgb;
    gl_FragColor=vec4(min(a*.25,vec3(10.)),1.);
  }`;
const LITE_METER = `
  uniform sampler2D lo,p;
  uniform float dt;
  ${Y}
  void main(){
    vec3 spot=textureLod(lo,vec2(.50,.47),4.).rgb*.46
             +textureLod(lo,vec2(.34,.48),4.).rgb*.27
             +textureLod(lo,vec2(.66,.48),4.).rgb*.27;
    vec3 broad=textureLod(lo,vec2(.5),20.).rgb;
    float ev=log2(max(.0015,dot(mix(broad,min(spot,vec3(1.15)),.56),Y)));
    // Store a normalised EV so an 8-bit render target is sufficient too.
    float target=clamp((ev+10.)/14.,0.,1.);
    float prev=texelFetch(p,ivec2(0),0).r;
    float response=dt>=1.?1.:1.-exp(-dt*(target>prev?7.:2.5));
    gl_FragColor=vec4(mix(prev,target,response),0.,0.,1.);
  }`;
const LITE_IMAGE = `
  varying vec2 u0;
  uniform sampler2D t,lo,ae,nz;
  uniform vec2 px,rs,pan;
  uniform vec4 s2;
  uniform vec3 sw;
  uniform float seed,asp,cc,vh,gain,fl,tm,ex;
  ${Y}
  ${LENS}
  void main(){
    float dv=1.-cc;
    vec2 u=throughLens(u0);
    vec2 cr=(u-.5)*vec2(min(asp,1.6),min(1./asp,1.6));
    float ev=texelFetch(ae,ivec2(0),0).r*14.-10.;
    float exposure=exp2(clamp((log2(mix(.36,.215,vh))-ev)*.45,-.69,mix(.38,1.45,vh))*mix(.8,.74,vh));

    // Ease high contrast stair-steps across the diagonal. The same bilinear
    // samples spread out with a quick turn to approximate the shutter.
    vec2 motion=clamp(pan*.21,-.008,.008);
    vec2 d=px*(.49+tape.z*.74);
    vec3 a=texture2D(t,u).rgb;
    vec3 b=texture2D(t,u+d+motion).rgb, e=texture2D(t,u-d-motion).rgb;
    d.x=-d.x;
    vec3 f=texture2D(t,u+d+motion).rgb, g=texture2D(t,u-d-motion).rgb;
    float lum=dot(a,Y), contrast=max(abs(dot(b-e,Y)),abs(dot(f-g,Y)));
    float edge=smoothstep(.12,.7,contrast/(.06+lum));
    vec3 avg=.25*(b+e+f+g);
    float sweep=smoothstep(.5,3.,length(motion/px));
    // The same four taps recover paint and fabric texture where the small
    // buffer softens them. Clamp by local contrast to avoid bright outlines.
    float detail=clamp((lum-dot(avg,Y))/(lum+.08),-.12,.12);
    a=mix(a*(1.+detail*(1.-edge)*.48),avg,max(tape.z*.66,mix(.31*edge,.64,sweep)));
    // The two existing diagonal pairs also separate red and blue at the rim.
    float fringe=tape.x*smoothstep(.16,.83,radius2(u))*(1.-sweep)*.46;
    a.rb=mix(a.rb,.5*vec2(b.r+g.r,e.b+f.b),fringe);
    vec3 halo=textureLod(lo,u,1.).rgb*.64+textureLod(lo,u,3.).rgb*.36;
    vec3 spill=halo*(.072+.155*smoothstep(.46,2.25,dot(halo,Y)))*(1.+cc*.5);
    a=.938*a+halation(spill,a);
    a*=gain*exposure*lensLight(dot(cr,cr),a);
    a*=1.+fl*smoothstep(-6.2,-4.2,ev)*sin(6.2832*(u0.y*1.66+tm*.42));
    vec2 q=u0*vec2(asp,1.)*(840./256.);
    vec2 grain=texture2D(nz,q+s2.xy).rg;
    float light=max(0.,dot(a,Y));
    vec3 crawl=readNoise(q*.15)*vh*(1.-smoothstep(.015,.14,light));
    a=max(vec3(0.),a+((grain.r+grain.g-1.)*(.0016+.016*sqrt(light))+.0025*crawl)*sqrt(exposure));
    ${GRADE}
  }`;
// The night ride resolves at the scene's native resolution. Retain the
// carriage exposure and water refraction without temporal averaging, focus
// hunting, channel offsets or barrel distortion. A lens adds halation around
// lamps and a fine grain. Opaque train and office surfaces carry focus
// information in the existing colour target.
const CLEAR_IMAGE = `
  varying vec2 u0;
  uniform sampler2D t,nz,lo;
  uniform vec2 px;
  uniform float asp,gain,ex;
  uniform bool economy;
  ${Y}
  // The transfer curve and highlight rolloff are already baked in here.
  // Fit a split tone inside the existing pass, before grain and the wet lens.
  uniform vec3 shadowTint, lampTint;
  uniform vec4 printControls; // strength, desaturation, contrast, grain
  uniform vec3 density;
  vec3 nightPrint(vec3 rgb) {
    float y=clamp(dot(rgb,Y),0.,1.);
    float envelope=4.*y*(1.-y);
    float lamp=smoothstep(.32,.83,y);
    // Protect the red stripe, dark reds and the warm side of faces.
    float warm=smoothstep(.022,.135,rgb.r-rgb.g)*density.z;
    vec3 tint=mix(shadowTint,lampTint,lamp)*(1.-.88*warm);
    float curve=(y-.39)*printControls.z;
    vec3 ink=rgb+(vec3(y)-rgb)*printControls.y*(1.-.8*warm);
    ink+=envelope*(tint+curve);
    // Compress the print range without burying edges in the blacks.
    ink=ink*(1.-density.x-density.y)+density.x;
    return mix(rgb,clamp(ink,0.,1.),printControls.x);
  }
  float hs(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  uniform vec4 lens;
  ${WATER_LENS}
  // The small pipeline already has a quarter-resolution meter feed.
  // Reuse it for local lamp glow. No additional render targets or passes.
  vec3 halo(vec2 u,float top,vec3 neighbours){
    #ifdef COMPACT
      vec3 lamp=textureLod(lo,u,clamp(top-9.,.0,1.6)).rgb;
      return lamp*smoothstep(.34,1.24,dot(lamp,Y))*.046;
    #else
      // A mid-ride downshift can reuse the four edge taps. Do not build a
      // full-size mip pyramid or compile a new shader at a time of stress.
      if(economy) return min(neighbours,vec3(6.))*smoothstep(.34,1.24,dot(neighbours,Y))*.045;
      vec3 s=vec3(0.);
      for(int i=0;i<2;i++){
        float l=top-7.7+float(i)*2.18;
        vec2 a=px*exp2(l)*.5;
        vec3 q=(textureLod(t,u+a,l).rgb+textureLod(t,u-a,l).rgb+
                textureLod(t,u+vec2(a.x,-a.y),l).rgb+textureLod(t,u-vec2(a.x,-a.y),l).rgb)*.25;
        s+=min(q,vec3(6.))*smoothstep(.28,1.62,dot(q,Y))*mix(vec3(.062,.065,.064),vec3(.041,.033,.021),float(i));
      }
      return s;
    #endif
  }
  #ifndef COMPACT
  // The office stores eye distance, the train stores 1 + reciprocal z.
  // The actor layer and overlays with no depth stay tack sharp. Use the
  // existing mip pyramid, never a separate depth copy or blur pass.
  uniform vec2 opticalFocus;
  vec3 focused(vec2 u,vec4 raw,vec3 c) {
    float dioptres=raw.a-1.;
    if(lens.w>.5) {
      vec2 ray=(u-.5)*vec2(asp,1.)*lens.x;
      dioptres=length(vec3(ray,1.))/max(.35,raw.a);
    } else if(dioptres<.0001) return c;
    float radius=min(.0031,abs(dioptres-opticalFocus.x)*opticalFocus.y)/px.y;
    if(radius<.52) return c;
    float influence=smoothstep(.52,1.36,radius);
    float mip=clamp(log2(max(1.,radius))+.14,.0,2.1);
    vec4 soft=textureLod(t,u,mip);
    // Depth discontinuities reduce the permissible blur. This prevents
    // a near handle or the silhouette of Kai's friend bleeding into text.
    float confidence=1.-smoothstep(.06,.37,abs(soft.a-raw.a)/max(.5,raw.a));
    return mix(c,soft.rgb,confidence*influence*.84);
  }
  #endif
  void main(){
    vec2 u=skim(u0,u0);
    vec4 raw=textureLod(t,u,0.);
    vec3 c=raw.rgb;
    vec2 dx=vec2(px.x,0.), dy=vec2(0.,px.y);
    vec3 neighbours=.25*(textureLod(t,u+dx,0.).rgb+textureLod(t,u-dx,0.).rgb+
                         textureLod(t,u+dy,0.).rgb+textureLod(t,u-dy,0.).rgb);
    float detail=clamp(dot(c-neighbours,Y)/(.047+dot(c,Y)),-.16,.16);
    c*=1.+mix(.27,.22,lens.w)*detail;
    #ifndef COMPACT
      if(lens.x>0.) c=focused(u,raw,c);
    #endif
    c+=halo(u,log2(1./px.y),neighbours)*mix(.48,.95,lens.w);
    // The colour of each bay already comes from its fixtures. Use one
    // white balance across the frame, including the edges during a turn.
    c*=gain*ex*lens.y*mix(vec3(.985,1.,1.022),vec3(1.075,1.,.905),lens.w);
    vec3 v=mix(c*4.5,1.099*pow(max(c,1e-5),vec3(.45))-.099,step(.018,c));
    float hi=max(v.r,max(v.g,v.b)), knee=.76;
    float compressed=knee+.24*(1.-exp(-max(hi-knee,0.)/.24));
    v*=min(1.,compressed/max(hi,.001));
    v=mix(v,vec3(1.),smoothstep(1.17,2.65,hi)*.67);
    float lum=dot(v,Y);
    // Retain fabric and painted metal in the shadows. Desaturate only
    // the darkest values, where the colour response falls away first.
    vec3 o=mix(vec3(lum),v,mix(.72+.21*smoothstep(.035,.42,lum),.93,lens.w));
    o=mix(o,o*o*(3.-2.*o),mix(.15,.19,lens.w));
    // Old colour stock: lifted, slightly teal blacks and creamy whites.
    vec3 stock=o*vec3(.955,.93,.865)+vec3(.030,.034,.036)*(1.-o);
    stock=mix(vec3(dot(stock,Y)),stock,1.06);
    o=mix(o+vec3(.014,.016,.019)*(1.-smoothstep(.0,.26,lum)),stock,lens.w);
    o=nightPrint(o);
    // Grain sits in the midtones and is finer than a letter on the screens.
    vec2 g=gl_FragCoord.xy/256.+lens.z*vec2(.7548,.5698);
    vec3 n1=textureLod(nz,g,0.).rgb-.5,n2=textureLod(nz,g*.53+.37,0.).rgb-.5;
    float amount=printControls.w*mix(.012,.019,lens.w)*(.35+1.3*sqrt(max(0.,lum))*(1.-.75*lum));
    o+=amount*(vec3(n1.r+n2.g)*.85+(n1-n1.r)*.22);
    if(swim.w>0.) o=throughWater(o);
    gl_FragColor=vec4(o*step(.0001,gain),1.);
  }`;
/** what is on the front glass: two greasy finger marks and some dust. Nobody sees it until a lamp shines through it. r = grease, g = specks */
const grime = () => {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); let s = 20; const r = () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 1 | 0) >>> 0) / 4294967296; g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'lighter';
  const blob = (x, y, R, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.55, `rgba(${col},${a * .55})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R) };
  for (const [x, y, a, l] of [[200, 52, .7, 38], [44, 40, -.5, 28], [178, 226, .2, 26]]) for (let i = 0; i < 90; i++) { const k = (r() + r() - 1) * l, w = (r() + r() - 1) * l * .42; blob(x + Math.cos(a) * k - Math.sin(a) * w, y + Math.sin(a) * k + Math.cos(a) * w, 3 + r() * 9, '255,0,0', .055) }   // wiped with a thumb: longer than wide
  for (let i = 0; i < 26; i++) blob(r() * n, r() * n, 24 + r() * 40, '255,0,0', .05); for (let i = 0; i < 46; i++) blob(r() * n, r() * n, 1.2 + r() * r() * 4.5, '0,255,0', .25 + r() * .5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t
};
/** Handheld commuter camera, retaining the stronger compression only on CCTV.
 *  scene -> meter (2 x 1 pixels: exposure with lag and overshoot, focus that hunts) -> spill (270 lines: bloom, glare, column smear)
 *  -> memory (540 lines: the noise reduction that smears whatever moves in the dark) -> tape (full size: lens, shutter, colour, sharpening, noise, compression) */
export class Film {
  constructor(R, small, noise) {
    this.R = R; this.small = small; this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches; const V = v => ({ value: v }), half = { type: THREE.HalfFloatType, depthBuffer: false }, tgt = (n, o) => Array.from({ length: n }, () => new THREE.WebGLRenderTarget(4, 4, { ...half, ...o }));
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); const t = V(this.rt.texture), dz = V(this.rt.depthTexture), px = V(new THREE.Vector2(1, 1)), asp = V(1), dt = V(1), ae = V(null), vh = V(0), cc = V(0);
    const mat = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: FULL, fragmentShader, ...o }), near = V(.07);
    // ---- meter. pixel 0: exposure level in stops, its speed, what the chip has noticed so far, a slow copy for the white balance. pixel 1: focus in dioptres, its speed, seconds without light, blur
    this.mt = tgt(2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.mt.forEach(m => m.setSize(2, 1)); this.fm = 0; this.mm = mat({ t, dz, p: V(null), dt, near, calm: V(this.calm ? 1 : 0) }, `uniform sampler2D t,p,dz; uniform float dt,near,calm; ${Y}
      float D(float x,float y){ return min((1.-textureLod(dz,vec2(x,y),0.).r)/near,2.2); }
      void main(){ vec4 a=texelFetch(p,ivec2(0),0);
        if(gl_FragCoord.x<1.){ float m=dot(textureLod(t,vec2(.5),20.).rgb,Y)*.44;
          // Sample the midtones on either side too. A tube or reflection crossing
          // dead centre should not suddenly black out the passenger's face.
          vec3 spot=min(textureLod(t,vec2(.50,.47),6.).rgb,vec3(1.15))*.46
                   +min(textureLod(t,vec2(.34,.48),6.).rgb,vec3(1.15))*.27
                   +min(textureLod(t,vec2(.66,.48),6.).rgb,vec3(1.15))*.27;
          m+=dot(spot,Y)*.56; float q=log2(max(m,.0015)); if(dt>=1.){ gl_FragColor=vec4(q,0.,q,q); return; }
          float z=mix(q,a.z,exp(-dt*15.)), e=z-a.x, w=e>0.?9.8:3.5; a.y+=(w*w*e-2.*mix(.83,1.,calm)*w*a.y)*dt; a.x+=a.y*dt; gl_FragColor=vec4(a.xy,z,mix(z,a.w,exp(-dt*.5))); return; }
        vec4 b=texelFetch(p,ivec2(1,0),0);
        float d=D(.5,.5)*.3+D(.42,.55)*.2+D(.58,.55)*.2+D(.5,.4)*.3; if(dt>=1.){ gl_FragColor=vec4(d,0.,0.,0.); return; }
        float dark=1.-smoothstep(-5.4,-4.4,a.z), h=dark>.5?b.z+dt:b.z*exp(-dt*7.), go=d+(1.-calm)*dark*smoothstep(.3,.8,h)*(.14*sin(h*2.3)+.05*sin(h*6.1)), e=go-b.x, w=10.; b.y+=(w*w*e*smoothstep(.04,.22,abs(e)+abs(b.y)*.1)-2.*mix(.78,1.,calm)*w*b.y)*dt; b.x+=b.y*dt; gl_FragColor=vec4(b.xy,h,max(0.,abs(d-b.x)-.14)*(1.-calm));
      }`);
    // ---- light that lands where it should not: a tight halo, a soft one, the haze over the whole glass, and the sensor's columns
    this.lo = tgt(1)[0]; this.lm = mat({ t, px, asp, vh }, `varying vec2 u0; uniform sampler2D t; uniform vec2 px; uniform float asp,vh; ${Y} vec3 T(vec2 o,float r,float l){ vec3 c=min(textureLod(t,u0+o*r*vec2(1./asp,1.),l).rgb,vec3(14.)); return c*(1.+2.10*smoothstep(.77,3.1,dot(c,Y))); }
      vec3 ring(float r,float l){ return (T(vec2(1.,0.),r,l)+T(vec2(-1.,0.),r,l)+T(vec2(.5,.87),r,l)+T(vec2(-.5,.87),r,l)+T(vec2(.5,-.87),r,l)+T(vec2(-.5,-.87),r,l))/6.; }
      void main(){ float H=log2(1./px.y); vec3 c=(T(vec2(0.),0.,H-7.4)+ring(.0085,H-7.4)*2.)/3.*.054*vec3(.975,1.,1.018); c+=(ring(.020,H-6.2)*.6+ring(.045,H-5.0)*.4)*.028; c+=ring(.13,H-3.6)*.009+textureLod(t,vec2(.5),20.).rgb*.002;
        float q=0.; if(vh>0.) for(int i=0;i<7;i++) q+=min(max(dot(textureLod(t,vec2(u0.x,(float(i)+.5)/7.),H-6.1).rgb,Y)-1.1,0.),2.5); gl_FragColor=vec4(c,q*.003*vh); }`);
    // ---- noise reduction over time: what is dark is averaged with what was there before, so it trails
    this.hi = tgt(2); this.hm = mat({ t, px, h: V(null), dt, ae, ln: V(0) }, `varying vec2 u0; uniform sampler2D t,h,ae; uniform vec2 px; uniform float dt,ln; ${Y} void main(){ vec3 c=min(textureLod(t,u0,ln).rgb,vec3(8.)); if(dt<1.){ vec3 p=textureLod(h,u0,0.).rgb; float a=dot(c,Y), b=dot(p,Y), d=1.-smoothstep(.004,.07,a), k=exp(-dt*mix(80.,12.,d))*(1.-.55*smoothstep(.35,.95,abs(a-b)/(a+b+.002))); c=mix(c,p,k); } gl_FragColor=vec4(c,1.); }`);
    // ---- the tape
    this.m = mat({ t, px, asp, dz, vh, cc, ae, ex: V(1), lo: V(this.lo.texture), h: V(null), gr: V(grime()), nz: V(noise), seed: V(0), sw: V(new THREE.Vector3()), s2: V(new THREE.Vector4()), iP: V(new THREE.Matrix4()), Pm: V(new THREE.Matrix4()), cW: V(new THREE.Matrix4()), cV: V(new THREE.Matrix4()), mv: V(0), gain: V(1), pan: V(new THREE.Vector2()), rs: V(new THREE.Vector2()), fl: V(0), tm: V(0) }, `varying vec2 u0; vec2 u; uniform sampler2D t,h,lo,gr,nz,ae,dz; uniform vec2 px,pan,rs; uniform float seed,asp,mv,cc,vh,gain,fl,tm,ex; uniform vec4 s2; uniform vec3 sw; uniform mat4 iP,Pm,cW,cV; ${Y}
      ${LENS}
      // where a pixel is in the carriage's frame; the ground writes no depth, so it is found by its plane
      vec4 at(vec2 q){ float z=textureLod(dz,q,0.).r; vec4 e=iP*vec4(q*2.-1.,z*2.-1.,1.); e.xyz/=e.w; vec3 o=cW[3].xyz, d=mat3(cW)*e.xyz; if(d.y<0.){ float k=(-1.95-o.y)/d.y; if(k<1.) d*=k; } vec3 p=o+d; return vec4(p,step(1.62,abs(p.x))); }
      float b1(vec3 x){ float l=dot(x,Y); return l/(1.+l); }
      void main(){
        // a real lens bends straight lines outwards; a ceiling camera much more than a phone. rows are read one after another, so a turn leans the picture
        float dv=1.-cc; u=throughLens(u0);
        if(cc>0.){ float ln=floor(u0.y*288.); u.x+=(hs(vec2(ln,seed))-.5)*.0004*vh; u.x+=smoothstep(.014,.002,u0.y)*(hs(vec2(ln,seed+3.))-.4)*.05*vh; }
        vec2 c=u-.5, cr=c*vec2(min(asp,1.6),min(1./asp,1.6)); float r2=dot(cr,cr); vec4 M=texelFetch(ae,ivec2(0),0); vec4 focus=texelFetch(ae,ivec2(1,0),0); float bl=focus.a; vec2 gm=textureLod(gr,u0,0.).rg;
        // sharp in the middle, softer towards the corners, softest where the glass is greasy
        // The blur circle depends on the difference between the focal plane
        // and surface dioptres. Depth behind clear glass stays in focus.
        float invZ=max(0.,iP[2].w*(textureLod(dz,u,0.).r*2.-1.)+iP[3].w);
        float blurCircle=smoothstep(.34,1.95,abs(min(4.,invZ)-max(.0,focus.x)));
        float soft=max(0.,-log2(px.y*mix(1320.,780.,cc)))+smoothstep(.17,.86,r2)*.28+gm.r*.07
          +dv*blurCircle*mix(.42,.6,vh)+tape.z*.92; float l0=max(cc*.9,soft); vec3 a=textureLod(t,u,l0).rgb;
        #ifdef FRINGE
        { vec2 d=c*smoothstep(.06,.7,r2)*(mix(.00072,.0050,cc)+.0022*tape.x+.006*slip); a.r=textureLod(t,u+d,l0).r; a.b=textureLod(t,u-d*1.3,l0).b; }
        #endif
        // scenery rushing past, open shutter (daylight ride only)
        if(mv>.004){ vec4 p=at(u); if(p.w>.5){ vec4 c0=Pm*(cV*vec4(p.xyz,1.)), c1=Pm*(cV*vec4(p.xyz+vec3(0.,0.,mv),1.)); if(c1.w>.05){ vec2 v=(c1.xy/c1.w-c0.xy/c0.w)*.5; float l=length(v/px); if(l>1.2){ v*=min(1.,.16/length(v)); float j=hs(gl_FragCoord.xy+seed*3.)-.5, n=1.; vec3 s=a; for(int i=0;i<TAPS;i++){ vec2 q=u+v*((float(i)+.5+j)/float(TAPS)-.5); if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) continue; if(at(q).w>.5){ s+=min(textureLod(t,q,0.).rgb,vec3(6.)); n+=1.; } } a=s/n; } } } }
        // the hand turned, or the focus let go: one loop for both
        { float lp=length(pan/px), R=min(bl,.8)*.0029*dv/px.y; if(lp>1.5||R>.8){ vec2 v=lp>1.5?pan*min(1.,.024/length(pan)):vec2(0.); float l=max(l0,log2(max(1.,max(lp/10.,R*.46)))), j=hs(gl_FragCoord.xy+seed*5.)-.5; vec3 s=vec3(0.); for(int i=0;i<8;i++){ float f=float(i)+.5, g=f*2.4+j*.8; s+=min(textureLod(t,u+v*((f+j*.7)/8.-.5)+vec2(cos(g),sin(g))*sqrt(f/8.)*R*px,l).rgb,vec3(6.)); } a=mix(a,s*.125,clamp(max(lp*.5-.7,R*1.2-.9),0.,1.)); } }
        // gain from the meter: it lags, and it goes a little too far before it settles
        float lit=smoothstep(-6.2,-4.2,M.x), G=exp2(clamp((log2(mix(.36,.215,vh))-M.x)*.45,-.69,mix(.38,1.45,vh))*max(dv,cc)*mix(.8,.74,vh)), iso=mix(.60,1.35,cc)*G;
        // in the dark the chip believes its own memory more than the sensor, and stores the rest in blocks
        vec3 hc=textureLod(h,u,0.).rgb; float nr=(1.-smoothstep(.012,.15,dot(hc,Y)*G))*mix(.22,.28,vh)*dv*mix(.40,1.,smoothstep(1.1,2.2,G)); { vec2 bs=vec2(asp,1.)*72.; vec3 bm=textureLod(t,(floor(u*bs)+.5)/bs,-log2(px.y*72.)).rgb; a=mix(a,mix(hc,bm,.10*nr*step(.01,vh)),nr); }
        // colour is stored at a quarter of the sharpness, and arrives late: hue bleeds to the right, brightness stays crisp
        { vec3 q=textureLod(t,u-vec2(mix(.0007,.0024,cc)/asp,0.),-log2(px.y*mix(580.,210.,cc))).rgb; float ya=dot(a,Y), yq=dot(q,Y)+1e-4; a=mix(a,max(q*(ya/yq),0.),dv*mix(.18,.20,vh)*(1.-smoothstep(.8,4.,max(ya/yq,yq/(ya+1e-4))))); }
        // edge enhancement: thin light and dark lines beside contours, wider sideways than up
        float e; { vec2 o=vec2(mix(1.2,2.3,cc),mix(1.2,2.2,cc))/mix(1120.,760.,cc)*vec2(1./asp,1.); o=max(o,px); float l=max(soft,mix(.4,1.4,cc)); e=b1(a)-(b1(textureLod(t,u+vec2(o.x,0.),l).rgb)+b1(textureLod(t,u-vec2(o.x,0.),l).rgb)+b1(textureLod(t,u+vec2(0.,o.y),l).rgb)+b1(textureLod(t,u-vec2(0.,o.y),l).rgb))*.25; e*=(1.-nr)*(1.-min(1.,bl*2.)); a*=clamp(1.+e*mix(1.24,2.5,cc),.80,1.2); }
        // spill, glare through grease and dust, and the pale column above and below every lamp
        { vec4 g=textureLod(lo,u,0.); a=a*.926+halation(g.rgb,a)*(1.+cc*.5)*(1.+gm.r*.62+gm.g*.84)+vec3(.92,.97,1.)*g.a; }
        a*=gain*G*lensLight(r2,a);
        // tubes beat a hundred times a second against the shutter; phosphor glows on, so the dark half of the band is warmer
        { float s=fl*lit*sin(6.2832*(u0.y*1.66+tm*.42)); a*=1.+s*vec3(.8,1.,1.35); }
        // white balance: never quite still between green and magenta, and late when the light changes
        { float w=.012*sin(tm*.23)+.007*sin(tm*.71+2.), g=.013*sin(tm*.31+1.)+.008*sin(tm*.83), k=clamp((M.x-M.w)*.018,-.05,.05)*vh; a*=vec3(1.+w-k,1.+g+k*.9,1.-w+k*.3); }
        // light arrives in grains: noise grows with the square root of brightness and with the gain. what noise reduction leaves behind are slow coloured blotches
        { vec2 q=u0*vec2(asp,1.)*mix(1100.,620.,cc)/256.; vec3 n1=textureLod(nz,q*vec2(mix(1.,.68,cc),1.)+s2.xy,0.).rgb; vec3 B=readNoise(q*.115); vec3 n3=textureLod(nz,q*.37+s2.zw,0.).rgb-.5; float by=dot(B,vec3(.3333)); n3-=dot(n3,vec3(.3333));
          float hg=smoothstep(1.4,2.8,G)*vh; a+=vec3(.0016,.0018,.0020)*hg; vec3 sd=sqrt(max(a,0.)*.00060*iso+.0000038*iso*iso); a=max(a+sd*((n1.r+n1.g-1.)*(1.25+.35*hg)*(1.-nr*.40)+n3*mix(.73,.46,hg)+(B-by)*vec3(1.,.7,.9)*(.30+.22*nr)+by*(1.08*nr)),0.); }
        ${GRADE}
      }`, { defines: { ...(small ? { TAPS: 6 } : { FRINGE: 1, TAPS: 12 }) } }); const q = this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(q); this.c = new THREE.Camera(); this.v = new THREE.Vector2(); this.hx = 0; this.sd = 9; this.sf = 0;
    this.m.uniforms.economy = V(false);
    this.m.uniforms.shadowTint = V(new THREE.Vector3());
    this.m.uniforms.lampTint = V(new THREE.Vector3());
    this.m.uniforms.printControls = V(new THREE.Vector4(1,0,0,1));
    this.m.uniforms.density = V(new THREE.Vector3(0,0,1));
    this.m.uniforms.tape = V(new THREE.Vector4());
    this.m.uniforms.swim = V(new THREE.Vector4(0,0,0,0));
    this.m.uniforms.floodLens = V(new THREE.Vector3());
    this.m.uniforms.waterline = V(new THREE.Vector4());
    this.m.uniforms.opticalFocus = V(new THREE.Vector2())
    // Gate height at 1 m, exposure, grain frame, office look.
    this.m.uniforms.lens = V(new THREE.Vector4());
    const ext = R?.extensions;
    this.hdr = !ext?.has || ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
    if (small || !this.hdr) this.setLite();
  }
  // On a desktop night ride swap the sample count on the one scene target.
  // Keep the presentation program and lighting unchanged.
  // Devices that started with compact assets keep their smaller pipeline.
  setLite(enabled = true) {
    if (this.clear && !this.compact) {
      if (!!this.lite === enabled) return;
      this.lite = enabled;
      this.rt.dispose();
      this.rt.samples = enabled ? 0 : 4;
      this.rt.texture.generateMipmaps = !enabled;
      this.rt.texture.minFilter = enabled ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
      this.m.uniforms.economy.value = enabled;
      return;
    }
    if (this.lite || !enabled) return;
    this.compact = this.lite = true;
    this.met = 0;
    const rt = this.rt;
    for (const target of [rt, this.lo, ...this.hi]) target.dispose();
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    rt.samples = 0;
    rt.depthTexture = null;
    rt.texture.type = type;
    rt.texture.generateMipmaps = false;
    rt.texture.minFilter = THREE.LinearFilter;
    this.lo.texture.type = type;
    this.lo.texture.generateMipmaps = true;
    this.lo.texture.minFilter = THREE.LinearMipmapLinearFilter;
    for (const m of this.mt) { m.setSize(1, 1); m.texture.type = type }
    this.hi.length = 0;
    this.mm.uniforms.lo = this.m.uniforms.lo;
    this.mm.uniforms.dz.value = null;
    this.m.uniforms.h.value = null;
    this.hm.uniforms.h.value = null;
    for (const [mat, shader] of [[this.mm,LITE_METER], [this.lm,LITE_SPILL], [this.m,LITE_IMAGE]]) {
      mat.fragmentShader = shader;
      mat.needsUpdate = true;
    }
  }
  pass(m, to) { this.q.material = m; this.R.setRenderTarget(to); this.R.render(this.s, this.c) }
  render(scene, cam, still, v0 = 0, cc = 0, gain = 1, vh = 0, dt = .016, fl = 0, night = null) {
    const { R, v, m } = this, U = m.uniforms, cut = still || !this.met || cc !== this.cc; this.met = 1; this.cc = cc; U.gain.value = gain; U.vh.value = vh; U.cc.value = cc; U.ex.value = R.toneMappingExposure; U.fl.value = still ? 0 : fl; U.tm.value += still ? 0 : dt;
    if(night && !this.clear) {
      this.clear=true
      // The clear POV uses neither the focus nor exposure meter. Keep depth testing, skip the
      // depth copy from the multisampled buffer and its full-size texture.
      if (!this.compact) {
        this.rt.dispose()
        this.rt.resolveDepthBuffer=false
        this.rt.depthTexture=null
        this.mm.uniforms.dz.value=null
      }
      m.fragmentShader=CLEAR_IMAGE
      m.defines=this.compact?{COMPACT:1}:{}
      m.needsUpdate=true
    }
    U.tape.value.set(0,0,0,0)
    if(night) {
      const look=night.office?.lens, l=U.lens.value
      // Meter the supply to the overhead tubes, never the view. A window,
      // sign or dark seat passing the centre cannot change the exposure.
      const exposure=look ? 1.25 : 2.06-.91*THREE.MathUtils.smoothstep(night.ctx.dim.value,.31,.87)
      if(!this.lite) {
        const f=U.opticalFocus.value, target=1/focusDistance(cam,night)
        f.x+= (target-f.x)*(cut||!f.x||still||this.calm?1:1-Math.exp(-dt*6.3))
        f.y=cocScale(cam.getFocalLength(),cam.getFilmHeight(),f.x)
      }
      l.set(this.lite?0:2*Math.tan(cam.fov*Math.PI/360),exposure,still||this.calm?0:Math.floor((this.grain=(this.grain||0)+dt)*24)%64,look?1:0)
      applyHorrorGrade(U,night)
    }
    wetLens(U,night,cam,dt,still,this.calm)
    if (!night) { const e = E.setFromQuaternion(cam.quaternion, 'YXZ'), f = Math.tan(cam.fov * Math.PI / 360) * 2, l = this.e || (this.e = { x: e.x, y: e.y }), dy = Math.atan2(Math.sin(e.y - l.y), Math.cos(e.y - l.y)), w = cut || this.calm || Math.abs(dy) > .6 ? 0 : 1 / Math.max(dt, .004); U.pan.value.set(dy / f / cam.aspect, (l.x - e.x) / f).multiplyScalar(w); U.rs.value.copy(U.pan.value).multiplyScalar(.005).clampLength(0, .009); U.pan.value.multiplyScalar(.0078).clampLength(0, .024); l.x = e.x; l.y = e.y }
    // a camcorder has about a thousand lines at most, so nothing finer is ever drawn: this is what pays for the rest
    R.getDrawingBufferSize(v); { const k = Math.min(1, Math.sqrt((this.lite ? 1.25e6 : vh > 0 ? 2.45e6 : 3.6e6) / (v.x * v.y))); v.set(Math.max(1, Math.round(v.x * k)), Math.max(1, Math.round(v.y * k))) }
    if (this.rt.width !== v.x || this.rt.height !== v.y) {
      this.rt.setSize(v.x, v.y);
      U.px.value.set(1 / v.x, 1 / v.y);
      U.asp.value = v.x / v.y;
      if (!this.lite && !night) {
        const resize = (target, n) => {
          const scale = Math.min(1, n / Math.min(v.x, v.y));
          target.setSize(Math.max(1, Math.round(v.x * scale)), Math.max(1, Math.round(v.y * scale)));
        };
        resize(this.lo, 270);
        for (const h of this.hi) resize(h, 540);
        this.hm.uniforms.ln.value = Math.max(0, Math.log2(v.y / this.hi[0].height));
        this.wipe = 1;
      }
    }
    if (this.compact) {
      // Also handles an in-place downgrade with an unchanged canvas size.
      this.lo.setSize(Math.ceil(v.x / 4), Math.ceil(v.y / 4));
    } else if (!night) {
      U.iP.value.copy(cam.projectionMatrixInverse); U.Pm.value.copy(cam.projectionMatrix); U.cW.value.copy(cam.matrixWorld); U.cV.value.copy(cam.matrixWorldInverse); U.mv.value = v0 / 90;
    }
    // Update the fine grain at 25 Hz. Drift the sensor pattern continuously
    // below it, without jumping between two unrelated noise patches.
    if (!night && (still || this.calm)) {
      U.seed.value = 0; U.s2.value.set(.1, .2, .3, .4); U.sw.value.set(.1, .7, .3)
    } else if (!night) {
      this.sd += dt
      if (this.sd > .036) {
        const r = Math.random
        this.sd = this.sd > .1 ? 0 : this.sd - .04
        U.seed.value = r() * 97; U.s2.value.set(r(), r(), r(), r())
      }
      const t = this.sf += dt
      U.sw.value.set(Math.sin(3.1*t), Math.cos(3.1*t), .66*Math.sin(4.7*t+.7)).normalize()
    }
    R.setRenderTarget(this.rt); R.render(scene, cam); Object.assign(this.info ||= {}, R.info.render);
    if (this.compact) this.pass(this.lm, this.lo);
    if (night) return this.pass(m, null);
    const M = this.mm.uniforms; M.dt.value = cut ? 1 : dt; M.near.value = cam.near; const a = this.mt[this.fm], b = this.mt[this.fm ^= 1]; M.p.value = a.texture;
    this.pass(this.mm, b);
    U.ae.value = b.texture;
    if (this.lite) return this.pass(m, null);
    this.pass(this.lm, this.lo);
    if (this.wipe) M.dt.value = 1; this.wipe = 0; const p = this.hi[this.hx], n = this.hi[this.hx ^= 1]; this.hm.uniforms.h.value = p.texture; this.pass(this.hm, n); U.h.value = n.texture; this.pass(m, null)
  }
}
const vn = (t, s) => { const i = Math.floor(t), f = t - i, h = n => { const q = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return (q - Math.floor(q)) * 2 - 1 }; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f) };
/** The arm that holds it: weight that shifts from foot to foot, small late corrections, breath, a heel meeting the floor.
 *  `fear` 0..1 is free to be set from anywhere (it also climbs by itself in the dark) and fades over half a minute. x is metres to the right, y up; the rest radians. */
export class Hand {
  constructor(calm) { this.k = calm ? 0 : 1; this.fear = 0; this.x = this.y = this.pitch = this.yaw = this.roll = 0; this.a = [0, 0, 0, 0, 0, 0, 0, 0]; this.go = [0, 0, 0]; this.nx = this.nw = 0; this.br = 0; this.st = 0; this.hit = this.hv = 0; this.was = false; this.t = this.fl = 0 }
  move(dt, dark, sp, step, zoom, speed) {
    const k = this.k; this.fear = Math.max(0, Math.min(1, this.fear + (dark ? dt * .30 : -this.fear * dt * .07))); if (!k) return; const t = this.t += dt, f = this.fear, a = this.a, g = this.go, R = Math.random, sp1 = (i, to, w, z) => { a[i + 1] += ((to - a[i]) * w * w - 2 * z * w * a[i + 1]) * dt; a[i] += a[i + 1] * dt; return a[i] };
    if (dark && !this.was && t > this.fl) { this.fl = t + 6; a[3] += (R() - .5) * .16; a[5] -= .05 + R() * .05; this.nx = t + .35 } this.was = dark;   // the lights go: a flinch, once
    if (t > this.nw) { this.nw = t + 4 + R() * 7; g[0] = (R() - .5) * .050 } if (t > this.nx) { this.nx = t + (.45 + R() * 1.3) * (1 - .4 * f); g[1] = (R() + R() - 1) * .0060 * (1 + .5 * f); g[2] = (R() + R() - 1) * .0048 * (1 + .5 * f) }
    const wx = sp1(0, g[0], 1.5, .9), cy = sp1(2, g[1], 6.5, .62), cp = sp1(4, g[2], 6.5, .62); this.br += dt * 6.2832 * (.23 + .36 * f); const b = Math.sin(this.br + .35 * Math.sin(this.br)), am = .55 + .45 * vn(t * .8, 5), tr = (.00024 + .00059 * f) * am + .00013 * speed;
    // A slower lateral weight transfer survives head stabilisation. The
    // heel leaves a different signature on each side, strongest at speed.
    this.gait = (this.gait || 0) + (Math.min(1, sp / 1.25) - (this.gait || 0)) * (1 - Math.exp(-dt * 8));
    const stride = this.gait * Math.sin(step - .22), toe = this.gait * Math.cos(step * 2 + .45);
    const n = Math.floor(step / Math.PI); if (n !== this.st) { this.st = n; this.hv -= .073 * Math.min(sp, 2) } this.hv = (this.hv - this.hit * 676 * dt) * Math.exp(-20 * dt); this.hit += this.hv * dt; const tw = (p, m) => (Math.sin(t * 50.3 + p) * .6 + Math.sin(t * 60.1 + p * 2.3) * .4 + Math.sin(t * 31.7 + p * 1.3) * .5) * tr * m;
    // The neck stabilises the view while the shoulder travels farther.
    // Footfall, rise and roll peak at different moments during each stride.
    this.x = wx + stride * .014;
    this.y = b * (.003 + .004 * f) + this.hit * .68;
    this.yaw = (cy - stride * .0029 + vn(t * .33, 1) * .0050 + vn(t * .9, 2) * .0017 + tw(0, 1)) * zoom;
    this.pitch = (cp + toe * .0026 + vn(t * .29, 3) * .0042 + vn(t * .8, 4) * .0016 + b * (.0015 + .0021 * f) + tw(2, 1)) * zoom + this.hit * .52;
    this.roll = -.0044 * this.gait * Math.sin(step - .69) + vn(t * .21, 6) * .0059 - wx * .18 + tw(4, .6) + this.hit * .2 * (n & 1 ? 1 : -1)
  }
}
