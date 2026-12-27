import { WAVE } from './surge.js'
import * as THREE from 'three'; import { patch } from './car.js';
/** Flood water: brown, opaque within a hand's depth, everything it shows is a reflection of the ceiling. */
const N = 256, rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
/** one tile of water: slopes in red and green, height in blue, froth (walls between bubbles of all sizes) in alpha */
export function waves() {
  const r = rng(5), M = 72, K = 30, W = 2 * Math.PI / N, C = Float64Array.from({ length: N }, (_, i) => Math.cos(i * W)), S = Float64Array.from({ length: N }, (_, i) => Math.sin(i * W)), w = []; for (let i = 0; i < M; i++) { const k = 2.6 * Math.pow(K / 2.6, (i + r()) / M), a = r() * 6.283; w.push([Math.round(k * Math.cos(a)), Math.round(k * Math.sin(a)), Math.pow(k, -1.12), r() * 6.283]) }
  const H = new Float32Array(N * N), X = new Float32Array(N * N), Y = new Float32Array(N * N), re = new Float64Array(2 * K + 3), im = new Float64Array(2 * K + 3), ry = new Float64Array(2 * K + 3), iy = new Float64Array(2 * K + 3), O = K + 1;
  for (let y = 0; y < N; y++) { re.fill(0); im.fill(0); ry.fill(0); iy.fill(0); for (const [kx, ky, a, p] of w) { const t = ky * y * W + p, c = Math.cos(t) * a, s = Math.sin(t) * a; re[kx + O] += c; im[kx + O] += s; ry[kx + O] -= s * ky; iy[kx + O] += c * ky }
    for (let q = 0; q < re.length; q++) { if (!re[q] && !im[q]) continue; const kx = q - O, a = re[q], b = im[q], c = ry[q], d = iy[q]; for (let x = 0, o = y * N; x < N; x++, o++) { const j = kx * x & 255, u = C[j], v = S[j]; H[o] += a * u - b * v; X[o] -= (a * v + b * u) * kx; Y[o] += c * u - d * v } } }
  const sd = A => { let s = 0; for (const v of A) s += v * v; return Math.sqrt(s / A.length) }, sh = sd(H), sx = Math.sqrt((sd(X) ** 2 + sd(Y) ** 2) / 2), F = new Float32Array(N * N).fill(9), G = new Float32Array(N * N).fill(9), P = [];
  // bubbles: cells whose radius differs, so that big ones push small ones into the gaps
  for (let i = 0; i < 620; i++) P.push([r() * N, r() * N, Math.pow(r(), 3) * 9]); for (const [cx, cy, R] of P) { const m = 12 + R | 0, x0 = Math.floor(cx), y0 = Math.floor(cy), iv = 1 / (8 + R); for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const x = x0 + i, y = y0 + j, d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) * iv, o = (y & 255) * N + (x & 255); if (d < F[o]) { G[o] = F[o]; F[o] = d } else if (d < G[o]) G[o] = d } }
  const D = new Uint8Array(N * N * 4), b = v => Math.max(0, Math.min(255, v * 255 + r())); for (let o = 0; o < N * N; o++) { D[o * 4] = b(.5 + X[o] / sx * .15); D[o * 4 + 1] = b(.5 + Y[o] / sx * .15); D[o * 4 + 2] = b(.5 + H[o] / sh * .15); D[o * 4 + 3] = b(1 - Math.min(1, (G[o] - F[o]) * 1.5)) }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
// A wash centred on the broken pane drains away at both gangway sills.
// Origin zero is the older train-wide flood, which has no dry neighbour.
const washEdge=`float washEdge(vec2 p){
  float d=uWash.y-length((p-vec2(-.30,uWash.x))*vec2(1.38,1.));
  return uWash.x==0. ? d : min(d,9.90-abs(p.y));
}`
const washVertex=`
  uniform vec2 uWash;
  ${washEdge}
  float washAt(vec2 p){
    return smoothstep(-.12,1.55,washEdge(p));
  }`
/** everything the water can reach: silt and darkness below the line, a soaked band above it, light thrown back up by the ripples */
export const WET = `if(uWl.x>.004 && abs(vKrlW.z-uWash.x)<uWash.y+.14 && (uWash.x==0. || abs(vKrlW.z)<10.02)){ vec3 w=vKrlW;
  float edge=uWash.y-length((w.xz-vec2(-.30,uWash.x))*vec2(1.38,1.));
  float q=uWl.x*smoothstep(-.12,1.55,uWash.x==0. ? edge : min(edge,9.90-abs(w.z)))-w.y, cs=0.;
  if(q>-1.6&&q<.35){ vec2 p=mod(vec2(w.z+w.x*.35,w.x*.8+w.y*.7)*2.2,6.2832)-250., i=p; float c=.6, t=uWl.y*.42+23.; for(int n=0;n<3;n++){ float s=t*(1.-3.5/float(n+1)); i=p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x)); c+=1./length(vec2(p.x*.005/sin(i.x+s),p.y*.005/cos(i.y+s))); } cs=min(pow(abs(1.17-pow(c/3.,1.4)),6.),1.4)-.18; }
  if(q>0.){ float ink=uBl.y*smoothstep(.40,.62,textureLod(uNk,w.xz*.10+uWl.y*.004,3.).g+w.y*.1); outgoingLight*=.62*exp(-q*mix(vec3(3.2,3.9,5.6),vec3(5.,20.,24.),ink))*(1.+.8*cs*exp(-q*5.)); }
  else { vec2 k=vec2(w.z*.8+w.x*.4,w.y*.16); vec4 n0=textureLod(uNk,k*.55,3.); float n=textureLod(uNk,k*vec2(1.7,.5),2.).g, h=.045+.10*n0.r+.16*smoothstep(.62,.80,n)*n0.g, sf=.010+.030*n0.b, wet=smoothstep(h+sf,h-sf,-q)*smoothstep(2.05,1.9,w.y); outgoingLight*=1.-.50*wet; outgoingLight*=mix(vec3(1.),vec3(.90,.84,.70),smoothstep(.0,.035,h+q)*smoothstep(.09,.03,h+q)*wet); outgoingLight*=1.+.42*cs*exp(q*1.7)*min(1.,uWl.x*8.); } }`;
/** where the surface meets the carriage: heater box, cushion, backrest, wall */
const EDGE = `float wEdge(float y,float z){ z=abs(z); if(z>9.72) return .5; if(!(z<1.68||(z>3.15&&z<6.5)||z>8.05)) return 1.41; return y<.27?.86-.6*y:y<.415?.70:y<.89?1.23+.17*(y-.415):1.40; }`;
const SURF = `vec3 P=vKrlW, V=P-cameraPosition; float D=length(V), t=uWl.y; V/=max(.0001,D); vec2 q=P.xz; float pz=P.z-20.1*floor(P.z/20.1+.5), nv=max(-V.y,.001), lit=min(vLit,1.3);
  float edgeDistance=washEdge(q);
  if(edgeDistance<-.14) discard;
  float xe=wEdge(uWl.x,pz), ax=abs(P.x), bed=0.; if(uWl.x>.36&&uWl.x<.89&&ax>.70&&wEdge(.3,pz)<1.){ bed=.402; xe=1.235; } float ed=max(xe-ax,0.);
  float pull=smoothstep(.08,.32,uEbb.y)*(1.-smoothstep(.73,1.,uEbb.y));
  vec2 drift=q-vec2(0.,uEbb.x*1.33*smoothstep(.08,.94,uEbb.y));
  const mat2 m1=mat2(.8,.6,-.6,.8), m2=mat2(.28,-.96,.96,.28); vec4 a=texture2D(uWv,drift*.47+t*vec2(.05,.13)), b=texture2D(uWv,m1*drift*1.25+t*vec2(-.24,-.12)), c=texture2D(uWv,m2*drift*.16+t*vec2(.013,-.022));
  vec2 s=((a.rg-.5)*.54+((b.rg-.5)*m1)*.24+((c.rg-.5)*m2)*.60)*uAg; float air=0., boil=0.;
  for(int i=0;i<4;i++){ vec4 L=uLand[i]; if(L.z<=0.) continue; vec2 d=q-L.xy; float r=length(d)+1e-3; if(r>2.4) continue; float w=r+(a.b-.5)*.24+(b.b-.5)*.12, e=exp(-r*1.7)*L.z; s+=d/r*(sin(w*34.-t*18.2)*.20+sin(w*61.-t*24.4+2.)*.11)*e*smoothstep(.02,.16,r); float k=smoothstep(.50,.0,w+(a.b-.5)*.55+(b.g-.5)*.25)*L.z; air=max(air,k); boil+=smoothstep(.34,.0,r)*L.z; }
  { vec2 d=q-uMe.xy; float r=length(d)+1e-3; if(uMe.z>.01&&r<1.9){ float w=r+(a.b-.5)*.08; s+=d/r*(sin(w*40.-t*19.8)*.16+sin(w*23.-t*15.)*.10)*uMe.z*exp(-r*1.5)*smoothstep(.10,.30,r); air=max(air,.34*uMe.z*smoothstep(.55,.2,w+(b.b-.5)*.3)); } }
  float forwardLip=1.-smoothstep(.0,.54,abs(edgeDistance-.36+.18*(b.b-.5)));
  air=max(air,.64*forwardLip);
  if (pull>.001 && q.y*uEbb.x>6.5) {
    // Two wakes spiral into the channels at the sides of the gangway.
    vec2 toDrain=vec2(abs(q.x)-.37,q.y*uEbb.x-9.22);
    float r=length(toDrain);
    float tail=pull*(1.-smoothstep(.15,2.35,r));
    float swirl=sin(29.*r+uEbb.y*76.+7.*b.g);
    vec2 flow=vec2(sign(q.x),uEbb.x)*(toDrain+.48*vec2(-toDrain.y,toDrain.x))/(r+.04);
    s+=flow*tail*(.11+.085*swirl);
    air=max(air,tail*(.62+.32*swirl));
    boil+=tail*(1.-smoothstep(.04,.54,r));
  }
  float breaker=0.;
  if(uSurge.w>0. && abs(q.y-uSurge.x)<5.3){
    float front=krlFront(q);
    vec2 wave=krlWave(front);
    vec2 gradient=vec2(.38*q.x+.336*cos(5.6*q.x),uSurge.y);
    float swirl=front+(a.b-.5)*.46+(b.g-.5)*.23;
    breaker=uSurge.w*(exp(-7.5*swirl*swirl)+.48*exp(-4.*(swirl+1.6)*(swirl+1.6)));
    s+=gradient*wave.y*uSurge.z+(b.rg-.5)*breaker*.92;
    s.y+=sin(swirl*15.+.55*t)*wave.x*uSurge.w*.061;
    air=max(air,breaker);
    boil+=wave.x*uSurge.w*.36;
  }
  s+=(b.gr-.5)*boil*.9; s*=mix(.35,1.,smoothstep(0.,.10,ed));
  // what is too small for a pixel still spreads the reflection
  float fp=D*.0012, sg=.052+.11*uAg*smoothstep(.002,.045,fp/sqrt(nv)); vec3 Nw=normalize(vec3(-s.x,1.,-s.y)); float ndv=clamp(dot(-V,Nw),.03,1.);
  // Keep the fluorescent reflection intact across the flat reaches. The
  // disrupted crests scatter it into a broad, less reflective band.
  float F=.022+.978*pow(1.-ndv,5.)/(1.+sg*(4.+5.*air));
  vec3 r=reflect(V,Nw); r.y=abs(r.y)+.004; r=normalize(r); vec3 p=vec3(clamp(P.x,-1.40,1.40),P.y,clamp(pz,-9.6,9.6)), A=(vec3(1.42,2.25,9.8)-p)/r, B=(vec3(-1.42,0.,-9.8)-p)/r, m=max(A,B); float tb=max(min(min(m.x,m.y),m.z),0.); vec3 hit=p+r*tb;
  vec3 R=min(textureLod(envMap,envMapRotation*normalize(hit-vec3(0.,1.35,3.2)),roughnessToMip(clamp(.05+sg*1.1,0.,.5))).rgb,vec3(1.1)); R=mix(vec3(dot(R,vec3(.33))),R,.6);
  // seats stand in front of the walls, so they are mirrored first
  { float top=uWl.x<.415?.42:.89, ts=(sign(r.x)*xe-P.x)/r.x, y=P.y+r.y*ts; if(xe<1.39&&ts>0.&&ax<xe) R=mix(R,vec3(.075,.062,.045)*(.5+.9*y),smoothstep(.03,-.02,y-top)); }
  // Both rows end at the bulkhead. Fade the last few centimetres so a
  // ripple crossing the end of a lamp cannot switch it on in one frame.
  float tt=(2.145-P.y)/r.y;
  vec2 h=vec2(P.x,pz)+r.xz*tt;
  float wd=.022+tt*sg, lx=abs(abs(h.x)-.57), lz=abs(fract((h.y-.12)/1.38)*1.38-.60);
  float bank=(1.-smoothstep(9.18,9.66,abs(h.y)))*(1.-smoothstep(11.,14.,tt));
  vec3 tubes=vec3(3.8,3.9,3.7)*(.016/wd)*exp(-lx*lx/(wd*wd))*(1.-smoothstep(.60-wd,.60+wd,lz));
  tubes+=vec3(.71,.73,.67)*exp(-lx*lx/(.012+wd*wd))*(.10/(.10+wd))*(1.-smoothstep(.55,.72,lz));
  R=min(R+tubes*bank,vec3(1.28));
  // light inside the water: silt, darker below the seats, and what bleeds into it, spreading in clouds
  float E=lit*mix(1.,.38,smoothstep(.50,.86,ax)*step(uWl.x,.415)*step(xe,1.)); E*=.86+.30*c.b; vec2 u=q*.23+t*vec2(.006,.011), wp=c.rg-.5; float silt=texture2D(uWv,u*1.3+wp*.5).b, ink=0.; vec3 mud=vec3(.058,.042,.0215)*(.66+.68*silt); mud=mix(mud,vec3(.235,.215,.170),air*.62);
  if(uBl.y>.001){ vec2 v=u*.8+wp*.62; float n1=texture2D(uWv,v+7.3).b, n2=texture2D(uWv,v*2.9+(vec2(n1,silt)-.5)*.55-t*vec2(.004,-.007)).b, f=n1*.62+n2*.38+.10*air, k=.86-.52*uBl.y; ink=smoothstep(k-.12,k+.42,f); ink=ink*ink*(1.1+1.6*smoothstep(.45,.75,n2))+.16*uBl.y*uBl.y; mud*=exp(-ink*vec3(.62,3.6,3.9)); mud+=vec3(.046,.0010,.0008)*min(ink,1.); }
  float ry=sqrt(1.-(1.-nv*nv)*.565), dp=max(P.y-bed,0.), path=min(dp/ry,abs(sign(V.x)*xe-P.x)/max(abs(V.x)*.75,.02)), T=exp(-path*(6.5+4.*ink+9.*air)); 
  // Shallow water picks up the ochre floor. Under the turbulence the
  // longer red wavelengths fall away first. Use the existing depth and
  // tile slopes, so the bands follow the surge all the way to the drain.
  float deep=smoothstep(.05,.94,path);
  float scatter=clamp(.45*air+.32*breaker+.18*boil,0.,1.);
  mud*=mix(vec3(1.08,.99,.91),vec3(.49,.92,1.24),deep*(1.-min(1.,ink)));
  mud+=vec3(.027,.056,.06)*scatter*(.55+.67*silt);
  vec3 wc=mud*E*(1.-T)*(1.-F)+F*R*lit; float wa=1.-T*(1.-F);
  // froth: a scum line that clings to every edge, rafts that drift, foam where the jets land
  float f1=texture2D(uWv,q*1.9+s*.10+t*vec2(.012,.02)).a, f2=0.; vec4 fv=texture2D(uWv,m1*q*5.3-s*.2+t*vec2(-.02,.015)); f2=fv.a; float g=f1*.55+f2*.45; float raft=smoothstep(.52,.70,c.b*.42+silt*.58), line=smoothstep(.085,.0,ed+(a.b-.5)*.13+(silt-.5)*.09);
  float den=max(max(line*.50+.42*smoothstep(.045,.0,ed+(a.r-.5)*.05),raft*.27),air*.80); float fo=smoothstep(.98-den,1.42-den,g+.10*air)*smoothstep(.0,.12,den)*(1.-.35*smoothstep(.02,.12,fp))*mix(.55,1.,max(line,air)); fo=max(fo,air*air*.55*smoothstep(.15,.75,g)); float speck=smoothstep(.84,.90,fv.b+.10*raft+.10*line)*.45;
  vec3 fc=mix(vec3(.215,.185,.130),vec3(.40,.385,.345),air)*(.40+.70*g+(b.r+a.g-1.)*.9)*E; fc*=exp(-min(ink,1.2)*vec3(.12,.75,.80)); wc=mix(wc,fc,fo*.85); wa=mix(wa,1.,fo*.85); wc=mix(wc,vec3(.020,.015,.009)*E,speck*.75); wa=mix(wa,1.,speck*.75);
  // Aerated sheet breaking in the direction of travel. High ridges reflect
  // the nearest surviving ceiling light instead of taking the silt colour.
  if(breaker>.001){
    float foam=smoothstep(.45,.93,breaker*.86+.55*g+.29*(b.g-.5));
    float crest=clamp(.61+.58*(a.g-.5)+.52*(c.b-.5),.08,1.);
    float lace=smoothstep(.34,.83,g+breaker*.22);
    // The breaking wave fills the lower field of view twice. Near the
    // swimmer, the crest shades its own foam and scatters the tube image.
    float openWater=smoothstep(.34,1.8,D);
    vec3 bubbles=mix(vec3(.08,.12,.12),vec3(.49,.57,.55),lace)*(.52+.48*crest);
    vec3 churn=mix(mud*E,bubbles*E,.18+.82*openWater);
    wc=mix(wc,churn,foam*.89);
    wa=mix(wa,1.,foam*.86);
  }
  // it climbs the wall a little: a thin dark lip and a glint
  float lip=1.-smoothstep(.0,.031,ed);
  wc*=1.-.53*lip;
  float meniscus=1.-smoothstep(.001,.012,abs(ed-.019-.012*(a.g-.5)));
  wc+=lit*vec3(.12,.18,.19)*meniscus*(.25+.75*g)*(1.-fo);
   float sh=smoothstep(.0,.007,dp); gl_FragColor=vec4(wc,wa)*sh*smoothstep(-.12,.20,edgeDistance+.10*(a.g-.5));`;
const G = 9.8;

// Flush steel channels on either side of each gangway. The slots stay
// fixed to the floor as the last transparent layer runs over them.
function drainCovers() {
  const vertices=[], colors=[]
  function strip(x,z,y,w,h,color) {
    const a=x-w/2, b=x+w/2, c=z-h/2, d=z+h/2
    vertices.push(a,y,c,a,y,d,b,y,d, a,y,c,b,y,d,b,y,c)
    const rgb=new THREE.Color(color).toArray()
    for(let i=0;i<6;i++) colors.push(...rgb)
  }
  for (const x of [-.37,.37]) for (const z of [-9.22,9.22]) {
    strip(x,z,.002,.153,.449,0x111719)
    strip(x,z,.003,.146,.438,0x394443)
    strip(x,z,.004,.122,.384,0x04090d)
    for (let i=-7;i<=7;i++) {
      const at=z+.024*i
      strip(x,at,.005,.124,.012,0x252f31)
      strip(x,at-.004,.006,.122,.003,0x58625e)
    }
    for (const a of [-.052,.052]) for (const b of [-.204,.204]) {
      strip(x+a,z+b,.004,.011,.011,0x111514)
      strip(x+a,z+b,.005,.007,.007,0x68706c)
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  return new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true}))
}

export class Water {
  constructor(group, ctx) {
    this.front = (ctx.wash ??= {value:new THREE.Vector2(0,64)}).value
    this.ebb = new THREE.Vector2()
    this.covers = drainCovers()
    this.covers.visible=false
    group.add(this.covers)
    const t = this.tex = waves(), U = this.U = { uEbb:{ value:this.ebb }, uSurge: { value:new THREE.Vector4() }, uWv: { value: t }, uAg: { value: .66 }, uLand: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uMe: { value: new THREE.Vector4(0, 0, 0, 0) }, uBl: ctx.bl, uSway: ctx.sway }; this.ctx = ctx;
    const m = new THREE.MeshStandardMaterial({ color: 0, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), L = { c: ctx, K: ctx.lit.value.length, lamp: 1 };
    patch(m, { lit: L, uniforms: U, preV: WAVE+washVertex+'uniform vec3 uSway; uniform float uAg;', extraV: 'transformed.y+=(krlLift(transformed.xz)+uWl.x)*washAt(transformed.xz)-transformed.x*uSway.x*.35*smoothstep(0.,.12,uWl.x)+(sin(transformed.z*1.7+uWl.y*2.1)*.007+sin(transformed.x*4.+transformed.z*.8-uWl.y*2.9)*.005)*uAg*smoothstep(0.,.08,uWl.x);', preF: WAVE+washEdge+`uniform vec2 uEbb; uniform sampler2D uWv; uniform float uAg; uniform vec4 uLand[4], uMe, uBl; ${EDGE}`,
      extraF: f => f.replace('#include <lights_physical_fragment>', '').replace('#include <lights_fragment_begin>', '').replace(/#include <lights_fragment_maps>|#include <lights_fragment_end>/g, '').replace('#include <opaque_fragment>', SURF) });
    const w = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.80, 40, 10, ctx.small?120:192).rotateX(-Math.PI / 2), m); w.frustumCulled = false; w.renderOrder = 6; group.add(w); this.spray(group); this.litter(group, L);
    this.p = null; w.onBeforeRender = (R, S, cam) => { const c = cam.position, u = U.uMe.value; if (c.y > 1.9) { u.z = 0; return } const T = ctx.wl.value.y, o = this.p; if (o) { const dt = T - o[2]; if (dt > 0 && dt < .2) { const v = Math.min(1, Math.hypot(c.x - o[0], c.z - o[1]) / dt / .7); u.z += (Math.max(.10, v) - u.z) * Math.min(1, dt * (v > u.z ? 6 : 1.6)) } if (dt <= 0) return } this.p = [c.x, c.z, T]; u.x = c.x; u.y = c.z }
  }
  /** water under pressure: sheets that tear into strings and drops, drops thrown up where they land, a little mist. One draw for all four windows */
  spray(group) {
    const r = rng(11), P = [], J = [], Q = [], I = [], quad = (n, f) => { const o = P.length / 3; for (let a = 0; a <= n; a++) for (const x of [-1, 1]) f(x, a / n); for (let a = 0; a < n; a++) { const k = o + a * 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3) } };
    for (let j = 0; j < 4; j++) { const add = (kind, n, seg) => { for (let i = 0; i < n; i++) { const a = r(), b = [r(), r(), r(), i / n]; quad(seg, (x, y) => { P.push(x, y, i); J.push(j, kind, a); Q.push(...b) }) } }; add(3, 1, 6); add(0, 7, 16); add(1, 110, 1); add(2, 64, 1); add(4, 3, 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('j', new THREE.Float32BufferAttribute(J, 3)); g.setAttribute('r', new THREE.Float32BufferAttribute(Q, 4)); g.setIndex(I);
    const m = this.sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uSurge:this.U.uSurge, uWl: this.ctx.wl, uBl: this.ctx.bl, uD: this.ctx.dim, uWv: this.U.uWv, uHit: this.ctx.hit, uJ: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uLand: this.U.uLand, k: { value: 0 } },
      vertexShader: WAVE+`attribute vec3 j; attribute vec4 r; uniform vec4 uHit[4], uJ[4], uLand[4]; uniform vec2 uWl; varying vec4 q; varying vec3 e; float h1(float n){ return fract(sin(n)*43758.5453); }
      void main(){ int i=int(j.x+.5); vec4 h=uHit[i], v=uJ[i], L=uLand[i]; float kd=j.y; q=vec4(position.x,position.y,0.,j.z); e=vec3(kd,0.,1.);
        // Reuse the unused fourth bank of breakage spray, in the same
        // draw as the window jets. The drops follow ballistic arcs.
        if(i==3 && kd>0.5 && kd<2.5 && uSurge.w>.4 && h.w<=0.){
          float phase=fract(uWl.y*(1.49+j.z)+r.z*22.);
          float t=phase/(1.49+j.z), vy=.77+1.88*r.x;
          float x=(r.w-.5)*2.66;
          float z=uSurge.x-uSurge.y*(.19*x*x+.06*sin(5.6*x)+t*(.92+r.y)+(r.z-.5)*.34);
          float lift=t*(vy-4.9*t);
          if(lift<0.){gl_Position=vec4(2.,2.,2.,1.);return;}
          vec3 p=vec3(x,uWl.x+uSurge.z*.86+lift,z);
          vec3 dir=normalize(vec3((r.y-.5)*1.8,vy-9.8*t,uSurge.y*2.1));
          vec3 side=normalize(cross(dir,p-cameraPosition));
          float sz=.002+.007*r.y*r.y;
          p+=side*position.x*sz+dir*(position.y*2.-1.)*(.014+sz);
          e.z=smoothstep(.4,.83,uSurge.w)*smoothstep(.0,.035,lift)*smoothstep(.33,.76,length(p-cameraPosition));
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);return;
        }
        if(h.w<=0.||v.x<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec3 o=vec3(h.x*1.385,h.z,h.y), p, d; float lod=1.; const float g=9.8;
        if(kd<.5){ // sheet: several thin ones side by side, each with its own speed and direction
          vec3 v0=vec3(-h.x*v.x*(.72+.40*r.x),(r.y-.42)*1.0,(r.z-.5)*(.25+1.1*r.w)); o+=vec3(0.,(r.y-.5)*.13,(r.z-.5)*.16); float yy=max(o.y-uWl.x,.02), tf=(v0.y+sqrt(v0.y*v0.y+2.*g*yy))/g, t=position.y*tf; p=o+v0*t; p.y-=.5*g*t*t; d=v0-vec3(0.,g*t,0.); vec3 sd=normalize(cross(d,p-cameraPosition)); float w=(.007+.075*position.y*sqrt(position.y))*(.55+.9*r.x)*mix(1.5,.7,r.w); p+=sd*position.x*w; q.z=t-uWl.y; e.y=r.w; }
        else if(kd<1.5){ // drops, smeared by an open shutter
          float n=uWl.y*1.9+j.z*7., c=floor(n), a=h1(c+j.z*91.), b=h1(c*1.7+j.z*37.), u=h1(c*2.3+j.z*53.); vec3 v0=vec3(-h.x*v.x*(.35+.85*a),(b-.40)*1.9,(u-.5)*1.9); float yy=max(o.y-uWl.x,.02), tf=(v0.y+sqrt(v0.y*v0.y+2.*g*yy))/g, t=fract(n)/1.9; if(t>tf){ gl_Position=vec4(2.,2.,2.,1.); return; } p=o+v0*t; p.y-=.5*g*t*t; d=v0-vec3(0.,g*t,0.); float sz=.0011+.0034*r.x*r.x*r.x, len=length(d)*.0075+sz; vec3 dn=normalize(d), sd=normalize(cross(dn,p-cameraPosition)); float dist=length(p-cameraPosition), mn=dist*.0011; e.z=min(1.,sz/mn)*clamp(sz*2.2/len+.25,0.,1.); sz=max(sz,mn); p+=sd*position.x*sz+dn*(position.y*2.-1.)*len; }
        else if(kd<2.5){ // thrown up by the impact
          float n=uWl.y*(1.6+j.z)+j.z*11., c=floor(n), a=h1(c+j.z*71.)*6.2832, b=h1(c*1.3+j.z*17.), u=h1(c*2.1+j.z*29.), sp=.18+.95*u; vec3 v0=vec3(cos(a)*sp-h.x*.35,.55+1.75*b*b,sin(a)*sp); float t=fract(n)/(1.6+j.z), tf=2.*v0.y/g; if(t>tf){ gl_Position=vec4(2.,2.,2.,1.); return; } o=vec3(L.x+cos(a*3.)*.10*b,uWl.x,L.y+sin(a*3.)*.10*b); p=o+v0*t; p.y-=.5*g*t*t; d=v0-vec3(0.,g*t,0.); float sz=.0013+.0042*r.x*r.x*r.x, len=length(d)*.0075+sz; vec3 dn=normalize(d), sd=normalize(cross(dn,p-cameraPosition)); float dist=length(p-cameraPosition), mn=dist*.0011; e.z=min(1.,sz/mn)*clamp(sz*2.2/len+.3,0.,1.); sz=max(sz,mn); p+=sd*position.x*sz+dn*(position.y*2.-1.)*len; }
        else if(kd<3.5){ // what misses and runs down the glass
          float y=mix(h.z+.05,.90,position.y); p=vec3(h.x*1.375,y,h.y+position.x*(.05+.17*sqrt(position.y))); q.z=y; e.z=step(uWl.x,.88); }
        else { vec3 rt=normalize(cross(vec3(0.,1.,0.),cameraPosition-vec3(L.x,uWl.x,L.y))); float sz=.20+.14*r.x; p=vec3(L.x+(r.y-.5)*.2,uWl.x+sz*.55*(position.y*2.-.35),L.y+(r.z-.5)*.2)+rt*position.x*sz; }
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec4 q; varying vec3 e; uniform sampler2D uWv; uniform vec2 uWl; uniform vec4 uBl; uniform float uD,k; void main(){ vec3 c; float a; float x=abs(q.x);
        if(e.x<.5){ float s=q.y; vec4 n=texture2D(uWv,vec2(q.x*.10+q.w*9.,q.z*1.15)), m=texture2D(uWv,vec2(q.x*.23+q.w*5.,q.z*2.9+q.w)); float f=n.b*.6+m.b*.4, th=mix(.02,.60,smoothstep(.06,.95,s)+x*x*.35); float in_=smoothstep(th-.10,th+.09,f+.10*(1.-x)); in_*=smoothstep(1.,.72,x+(n.r-.5)*.9); float gl=smoothstep(.60,.74,n.g*.5+m.r*.5+.06), air=smoothstep(.05,.7,s); c=mix(vec3(.10,.105,.10)+vec3(1.05,1.05,1.)*gl,vec3(.36,.37,.355)+vec3(.55)*gl*smoothstep(.35,.7,f),air); a=in_*mix(.62,.52,air)*(.75+.5*(f-.4)); }
        else if(e.x<2.5){ float y=abs(q.y*2.-1.); a=smoothstep(1.,.45,length(vec2(x,y)))*e.z*.85; c=vec3(.42,.43,.41)+vec3(.9)*smoothstep(.5,.0,length(vec2(q.x+.25,(q.y*2.-1.)*.8-.3))); }
        else if(e.x<3.5){ float w=.5+.5*q.x; vec4 n=texture2D(uWv,vec2(q.x*.12+q.w,q.z*.32+uWl.y*.20+q.x*.05)), m=texture2D(uWv,vec2(q.x*.33+q.w,q.z*.9+uWl.y*.46)); float f=n.b*.6+m.b*.4; a=smoothstep(.40+.12*x+.14*q.y,.60,f)*smoothstep(1.,.7,x)*smoothstep(1.,.9,q.y)*e.z; float gl=smoothstep(.57,.70,n.r*.5+m.r*.5); c=vec3(.13,.135,.12)+vec3(.95)*gl; a*=.30+.6*gl; }
        else { vec2 p=vec2(q.x,q.y*2.-1.); float n=texture2D(uWv,vec2(q.x*.21+q.w*3.,q.y*.25-uWl.y*.31)).b; a=smoothstep(1.,.1,length(p*vec2(1.,1.1))+(n-.5)*1.7)*.15; c=vec3(.52,.53,.50); }
        c*=mix(vec3(1.),vec3(.92,.42,.38),uBl.y*.55*step(e.x,2.5)*(e.x>1.5?1.:.25)); a*=k; if(a<.004) discard; gl_FragColor=vec4(c*uD*a,a); }` });
    const o = this.jets = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 7; group.add(o)
  }
  /** what floats: two cups, a sandal, soaked paper, a mask, a bottle, a cigarette pack. One mesh, moved in the shader */
  litter(group, lit) {
    const parts = [], col = new THREE.Color(), put = (g, c, f) => { g = g.index ? g.toNonIndexed() : g; if (f) { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v, i); p.setXYZ(i, v.x, v.y, v.z) } } if (!g.userData.p) g.attributes.uv.array.fill(-1); const n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { typeof c === 'function' ? c(col, new THREE.Vector3().fromBufferAttribute(g.attributes.position, i), g.attributes.uv, i) : col.set(c); col.toArray(C, i * 3) } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); if (f) g.computeVertexNormals(); return g };
    const obj = (...g) => parts.push(g), cup = c => new THREE.LatheGeometry([[0, 0], [.022, .001], [.024, .004], [.0245, .02], [.027, .022], [.031, .078], [.034, .080], [.0335, .082], [.0305, .080], [.0262, .024], [.0235, .006], [0, .004]].map(p => new THREE.Vector2(...p)), 20).rotateZ(Math.PI / 2 - .16).translate(.04, .012, 0);
    const sheet = (w, h, a, f) => put(Object.assign(new THREE.PlaneGeometry(w, h, 14, 18).rotateX(-Math.PI / 2).toNonIndexed(), { userData: { p: 1 } }), f, v => { v.y = .004 + a * (Math.sin(v.x * 31 + v.z * 17) * .5 + Math.sin(v.z * 43 - v.x * 11) * .5) * (Math.abs(v.x / w) + Math.abs(v.z / h)) });
    { const n = 26, L = .245, R = z => (.036 + .012 * Math.cos((z - .62) * 3.6) - .006 * Math.exp(-((z - .42) ** 2) * 40)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(z * 2 - 1), 5))), sh = new THREE.Shape(); for (let i = 0; i <= n; i++) { const z = i / n; sh[i ? 'lineTo' : 'moveTo'](R(z), z * L) } for (let i = n; i >= 0; i--) { const z = i / n; sh.lineTo(-R(z) * .94, z * L) }
      const sole = new THREE.ExtrudeGeometry(sh, { depth: .013, bevelEnabled: true, bevelSize: .0015, bevelThickness: .002, bevelSegments: 1 }).rotateX(-Math.PI / 2).translate(0, 0, L / 2), V3 = THREE.Vector3, tube = (...p) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(p => new V3(...p))), 12, .0048, 6), top = .016;
      obj(put(sole, (c, p) => c.set(p.y > .012 ? 0xc9ccc4 : 0x23508f), v => { v.y += .10 * Math.max(0, -v.z - .04) ** 2 * 12 }), put(tube([.0, top, -.075], [.012, .040, -.045], [.036, .034, .0], [.040, top - .004, .035]), 0x2a5fa8), put(tube([.0, top, -.075], [-.012, .040, -.045], [-.036, .034, .0], [-.038, top - .004, .035]), 0x2a5fa8)) }
    obj(put(cup(), 0x9aa3a2)); obj(put(cup(), 0x8c9693)); const ink = (c, p, uv, i) => { const u = uv.getX(i), v = uv.getY(i); c.set(0x958a70).multiplyScalar(.50 + .50 * Math.sin(u * 5 + v * 3 + 1) ** 2) };
    obj(sheet(.148, .21, .010, ink)); obj(sheet(.21, .297, .012, ink)); obj(sheet(.10, .14, .016, (c, p, uv, i) => c.set(uv.getY(i) > .7 ? 0x8f2c22 : 0xb9a24c)));
    obj(put(new THREE.PlaneGeometry(.172, .092, 14, 9).rotateX(-Math.PI / 2), (c, p, uv, i) => c.set(0x7fa7b8).multiplyScalar(.86 + .14 * Math.sin(uv.getY(i) * 19)), v => { v.y = .012 - v.x * v.x * 1.4 + .004 * Math.sin(v.z * 120) }), ...[-1, 1].map(s => put(new THREE.TorusGeometry(.036, .0012, 4, 18).scale(1, .7, 1).rotateX(Math.PI / 2).translate(s * .098, .004, 0), 0xc8ccc8)));
    obj(put(new THREE.LatheGeometry([[0, 0], [.026, .002], [.030, .010], [.030, .055], [.0285, .060], [.030, .065], [.030, .125], [.026, .148], [.0125, .172], [.0125, .186]].map(p => new THREE.Vector2(...p)), 18).rotateZ(Math.PI / 2 - .05).translate(.09, .006, 0), (c, p) => c.set(p.x < .02 && p.x > -.035 ? 0x2f6f9a : 0xaebdbb)), put(new THREE.CylinderGeometry(.0145, .0145, .014, 14).rotateZ(Math.PI / 2 - .05).translate(-.098, .0155, 0), 0x2b63a8));
    obj(put(new THREE.BoxGeometry(.056, .022, .088, 1, 1, 1), (c, p) => c.set(p.z < -.043 ? 0xd8d2c0 : p.y > .01 ? 0x9c1d1a : 0x7a1512)));
    const n = this.nl = parts.length, A = { position: [], normal: [], color: [], uv: [], id: [] }; parts.forEach((L, i) => L.forEach(g => { for (const k of ['position', 'normal', 'color', 'uv']) A[k].push(...g.attributes[k].array); for (let v = 0; v < g.attributes.position.count; v++) A.id.push(i) })); const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], k === 'id' ? 1 : k === 'uv' ? 2 : 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, side: 2, envMapIntensity: .8 }), F = this.F = { value: Array.from({ length: n }, () => new THREE.Vector4()) }; patch(m, { lit, uniforms: { uSurge:this.U.uSurge, uF: F, uSway: this.ctx.sway, uNoise: { value: this.ctx.noise } }, preF: 'varying vec2 vU; uniform sampler2D uNoise;', extraF: f => f.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.55; if(vU.x>=0.){ vec2 u=vU; float ln=u.y*30., on=step(.34,fract(ln))*step(fract(ln),.74)*step(.09,u.x)*step(u.x,.62+.30*fract(floor(ln)*.618))*step(.07,u.y)*step(u.y,.78), wd=smoothstep(.30,.50,textureLod(uNoise,vec2(u.x*.17,floor(ln)*.137),0.).r); on=max(on*wd,step(.83,u.y)*step(u.y,.91)*step(.09,u.x)*step(u.x,.66)); vec3 st=texture2D(uNoise,u*.035).rgb; diffuseColor.rgb*=(1.-.78*on)*(.62+.55*st.r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.075,.045),smoothstep(.45,.75,st.g)*.7); }'), preV: WAVE+washVertex+`attribute float id; varying vec2 vU; uniform vec4 uF[${n}]; uniform vec3 uSway;`, extraV: 'vU=uv; { vec4 f=uF[int(id+.5)]; float c=cos(f.z), s=sin(f.z); transformed.y+=transformed.x*sin(uWl.y*1.3+id*2.)*.10+transformed.z*sin(uWl.y*1.7+id)*.10; transformed.xz=mat2(c,s,-s,c)*transformed.xz+f.xy; transformed.y+=max(krlLift(transformed.xz)+uWl.x*washAt(f.xy)-f.x*uSway.x*.35+f.w+sin(f.y*1.7+uWl.y*2.1)*.007+sin(f.x*4.+f.y*.8-uWl.y*2.9)*.005,.004); } /*float*/' });
    const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec4 f=uF[int(id+.5)]; float c=cos(f.z), s=sin(f.z); objectNormal.xz=mat2(c,s,-s,c)*objectNormal.xz; }') };
    const o = this.float = new THREE.Mesh(g, m); o.frustumCulled = false; group.add(o); this.bits = Array.from({ length: n }, (_, i) => ({ x: 0, z: 0, a: 0, vx: 0, vz: 0, va: 0, s: [-.006, -.012, -.014, .004, .004, .003, -.002, -.010, -.004][i] || 0 }))
  }
  /** broken panes start to pour; loose things lift off the floor around you */
  flood(z0) {
    this.U.uSurge.value.set(0,0,0,0)
    this.ebb.set(0,0)
    this.front.set(0,64)
    const J = this.sm.uniforms.uJ.value; this.ctx.hit.value.forEach((h, i) => J[i].set(h.w > 0 ? 2.0 + Math.random() * .6 : 0, 0, 0, 0)); const z = z0 ?? this.U.uMe.value.y; this.bits.forEach((b, i) => { const s = i % 2 ? 1 : -1; b.x = s * (.12 + Math.random() * .4); b.z = z + s * (.7 + (i >> 1) * .75 + Math.random() * .5); b.a = Math.random() * 6.28; b.vx = b.vz = b.va = 0 })
  }
  depth(x,z,level) {
    const d=this.front.y-Math.hypot((x+.30)*1.38,z-this.front.x)
    return level*THREE.MathUtils.smoothstep(this.front.x ? Math.min(d,9.90-Math.abs(z)) : d,-.12,1.55)
  }
  update(dt, T, level, goal) {
    // Allow the jet to travel from the sill to the floor before it spreads.
    if(this.front.y<40) this.front.y+=dt*4.85
    this.covers.visible = this.front.x!==0
    const { U, ctx } = this, J = this.sm.uniforms.uJ.value, me = U.uMe.value, rise = level < goal
    const pressure=1-THREE.MathUtils.smoothstep(this.ebb.y,0,.38)
    this.sm.uniforms.k.value = Math.min(1, level * 12)*pressure
    const ag = rise ? .66 : .38
    U.uAg.value += (ag - U.uAg.value) * Math.min(1, dt * .5)
    this.mesh.visible = this.float.visible = level > .001
    this.jets.visible = level > .001 && pressure>0
    ctx.hit.value.forEach((h, i) => { const L = U.uLand.value[i], v = J[i].x; if (h.w <= 0 || !v) { L.z = 0; return } const t = Math.sqrt(2 * Math.max(.02, h.z + .01 - level) / G); L.set(h.x * (1.385 - v * .92 * t), h.y, pressure * Math.min(1, level * 20) * Math.min(1, .35 + (h.z - level) * 1.2), 0) });
    const lim = level < .47 ? .56 : level < .92 ? 1.02 : 1.2; this.bits.forEach((b, i) => { b.vx += (Math.sin(T * .31 + i * 2.4 + b.z) * .05 - b.vx) * dt * .8; b.vz += (Math.cos(T * .23 + i * 1.9 + b.x * 2) * .07 - b.vz) * dt * .8; for (const L of U.uLand.value) if (L.z > 0) { const dx = b.x - L.x, dz = b.z - L.y, d = Math.hypot(dx, dz) + .01; if (d < 1.1) { const f = (1.1 - d) * 1.1 * dt / d; b.vx += dx * f; b.vz += dz * f; b.va += (i % 2 ? .8 : -.8) * f } } { const dx = b.x - me.x, dz = b.z - me.y, d = Math.hypot(dx, dz) + .01; if (d < .42) { const f = (.42 - d) * 6 * dt / d; b.vx += dx * f; b.vz += dz * f } } b.va += (Math.sin(T * .2 + i) * .12 - b.va) * dt * .6;
      b.x += b.vx * dt; b.z += b.vz * dt; b.a += b.va * dt; if (Math.abs(b.x) > lim) { b.x = Math.sign(b.x) * lim; b.vx *= -.3 } b.z = Math.max(-9.2, Math.min(9.2, b.z)); this.F.value[i].set(b.x, b.z, b.a, b.s * Math.min(1, level * 25)) })
  }
}
