import { preparePresence, hidePresence } from './shadow-presence.js'
import { walker, WALK, WALK_F } from './walking-shadow.js'
import * as THREE from 'three'; import { mesh, tex, url } from './load.js';
/** Shadows of real people. The outlines were taken from the passengers' own bodies (sil.webp: 10 x 2 cells, distance to the edge, .5 = edge).
 *  Cells 0-3, 4-7, 8-11: a man, a woman in hijab, a woman with long hair, each seen from -60, -20, 20 and 60 degrees, so a shadow turns while a lamp goes by; 12, 13 mid-step.
 *  14-19: the six passengers as they sit, seen from the ceiling tube that throws the shadow: cast back along that light, it folds over backrest, cushion, front edge and floor by itself. */
const v4 = () => new THREE.Vector4(), one = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); one.needsUpdate = true; const NS = 8, SEAT = ['a01', 'c03', 'c04', 's08', 'b04', 'd04'];
/** uSq, one for each uSh: cell (the fraction blends into the next one), slope of the light along the car, distance of the body from the wall, mirrored (-1) or not. uMan: where someone stands in the aisle, how dark, and the lamp. uSt: who sits, or sat: place along the car, side, cell (negative: mirrored), how dark */
export const SIL = { ...walker, uSil: { value: one }, uSq: { value: [v4(), v4(), v4(), v4()] }, uMan: { value: v4() }, uSt: { value: Array.from({ length: NS }, v4) } };
const LX = 3.1, LY = 2.55, D = (LX + 1.4).toFixed(2);   // the tunnel lamps hang here, outside the glass
export const SIL_F = `${WALK_F}
  uniform sampler2D uSil; uniform vec4 uSq[4], uMan, uSt[${NS}];
  float krlCell(float k, vec2 p){ vec2 q=clamp(vec2(p.x/.95+.5,(p.y+.04)/1.9),vec2(.005,.003),vec2(.995,.997)); return (textureLod(uSil,vec2((mod(k,10.)+q.x)*.1,(floor(k*.1+.01)+q.y)*.5),0.).r-.5)*.32+length(p-vec2((q.x-.5)*.95,q.y*1.9-.04)); }
  float krlMan(vec3 w, float s){ vec2 a=uMan.xy-vec2(s*${LX},uMan.w), b=w.xz-uMan.xy; float l=length(a), t=dot(b,a)/l; if(t<-.12) return 0.; float g=max(l/(l+t),.05), d=krlCell(1.,vec2((b.x*a.y-b.y*a.x)/l*g,${LY}*max(t,0.)/(l+t))), k=.012+.075*max(t,0.); return smoothstep(k,-k,d)*smoothstep(4.5,1.2,t); }
  float krlSeat(vec3 w, float z, float k){ float j=k-14., lx=.06-.02*abs(j-2.5), lz=(j-2.5)*.11, f=1.698/(2.148-w.y); vec2 p=vec2(lz*1.4+(z-lz)*f,lx+(abs(w.x)-lx)*f-.30); if(abs(p.x)>.70||p.y>1.75) return 0.; float d=krlCell(k,p*.8636)*1.158, up=clamp((w.y-.44)*1.9,0.,1.), lo=clamp((.40-w.y)*4.,0.,1.), s=.007+.026*up+.026*lo; return smoothstep(s,-s,d)*(.50-.10*up-.12*lo+.20*smoothstep(-.005,-.085,d))+(.10+.09*lo)*smoothstep(.10,-.04,d); }`;
export const SIL_WALL = `if(vKrlW.y<1.45&&abs(vKrlW.x)>.25){ float sd=sign(vKrlW.x), dk=0.;
    if(vRw<.5) for(int i=0;i<${NS};i++){ vec4 q=uSt[i]; if(q.w>0.&&q.y*sd>0.&&abs(vKrlW.z-q.x)<.62) dk=max(dk,q.w*krlSeat(vKrlW,(vKrlW.z-q.x)*(q.z<0.?-1.:1.),abs(q.z))); }
    if(vEv.y>0.){ float c=floor(vKrlW.z/4.82+.5), u=(vKrlW.z-c*4.82)/.92, id=floor(u+.5), h=fract(sin((id+c*3.)*12.9898+sd*4.1)*43758.5); if(abs(c)<1.5&&abs(id)<1.5&&h>.30) dk=max(dk,vEv.y*krlSeat(vKrlW,((u-id)*.92+(h-.65)*.05)*(fract(h*23.7)<.5?-1.:1.),14.+floor(fract(h*7.31)*5.99))); }
    // The silhouette atlas predates the fitted seats. Keep the projection
    // on the bench and backrest, never a second hard print on the floor.
    outgoingLight*=1.-dk*smoothstep(.03,.30,vKrlW.y); }
  if(vRw<.5&&abs(vKrlW.x)>.85) for(int i=0;i<4;i++){ vec4 q=uSh[i], e=uSq[i]; if(q.z>0.&&vKrlW.x*q.y>0.){ float f=max(e.z+abs(vKrlW.x)-1.4,0.), L=${D}-e.z, g=L/(L+f); vec2 p=vec2((vKrlW.z-q.x-e.y*f)*g*max(inversesqrt(1.+e.y*e.y),.62)*q.y*e.w,${LY}-(${LY}-vKrlW.y)*g);
    if(abs(p.x)<.60&&p.y<1.85){ float d=krlCell(floor(e.x),p), m=fract(e.x); if(m>.01) d=mix(d,krlCell(floor(e.x)+1.,p),m); float w=.010+.042*f; outgoingLight*=1.-q.z*(opacity<.5?.55:1.)*smoothstep(w,-w,d); } } }
  if(uMan.z>0.&&vRw<.5&&vKrlW.y<.03) outgoingLight*=(1.-uMan.z*krlMan(vKrlW,1.))*(1.-uMan.z*krlMan(vKrlW,-1.));
  ${WALK}`;
const VS = `varying vec3 vN, vW, vP; varying vec2 vU; uniform vec2 tilt; uniform float breath;
void main(){
  vec3 p=position, n=normal, o=vec3(.015,1.475,.018);
  float w=smoothstep(1.415,1.53,p.y);
  vec2 a=tilt*w, s=sin(a), c=cos(a);
  mat3 M=mat3(1.,0.,0.,0.,c.x,s.x,0.,-s.x,c.x)*mat3(c.y,s.y,0.,-s.y,c.y,0.,0.,0.,1.);
  p=o+M*(p-o); n=M*n;
  float ribs=smoothstep(.90,1.28,position.y);
  p.z+=breath*ribs*(1.-.72*w);
  p.y+=breath*.34*ribs;
  vec4 q=modelMatrix*vec4(p,1.);
  vW=q.xyz; vN=mat3(modelMatrix)*n; vP=position; vU=uv;
  gl_Position=projectionMatrix*viewMatrix*q;
}`;
// The aisle mesh has ambient occlusion and skin coverage in place of colour UVs.
// Face landmarks are in the tilted bind pose, so the shadows move with his head.
const FS = `varying vec3 vN,vW,vP; varying vec2 vU;
uniform vec2 pass; uniform sampler2D nz; uniform float presence;
#ifdef HAIR
uniform sampler2D al;
#endif
float softOval(vec2 p,vec2 radius){ vec2 q=p/radius; return exp(-dot(q,q)); }
void main(){
  vec3 V=normalize(cameraPosition-vW), N=normalize(vN), p=vP;
  float A=1., ao=1., shine=0., skin=0.;
  vec3 base=vec3(.014,.012,.011), glint=vec3(0.);
  #ifdef HAIR
    float h=texture2D(al,vU).r;
    A=clamp((h-.30)/max(fwidth(h)*1.2,.02)+.5,0.,1.)*smoothstep(.06,.24,h);
    if(A<.06) discard;
    shine=.18+.46*fract(sin(floor(vU.x*420.)*12.9898)*43758.5453);
  #elif defined BADGE
    // Woven navy strap, clear plastic card with staff portrait and barcode.
    base=vec3(.011,.025,.060); shine=.14;
    if(vU.x>=0.){
      vec2 uv=vU;
      base=vec3(.79,.78,.69);
      if(uv.y>.82||uv.y<.055) base=vec3(.48,.025,.016);
      if(uv.y>.57&&uv.y<.75&&uv.x<.46&&uv.x>.11) base=vec3(.033,.053,.062);
      if(uv.y>.57&&uv.y<.75&&uv.x>.53&&uv.x<.90&&fract(uv.y*31.)>.56) base*=.18;
      if(uv.y>.31&&uv.y<.41&&abs(uv.x-.5)<.36) base*=.22;
      if(abs(uv.y-.20)<.045&&abs(uv.x-.5)<.33) base*=.18+.78*step(.56,fract(uv.x*28.));
      shine=.84;
    }
  #else
    ao=pow(max(.01,vU.x),1.64); skin=vU.y;
    vec2 woven=vec2(p.x+.46*p.z,p.y-.5*p.z);
    vec3 fibre=texture2D(nz,woven*4.8).rgb-.5;
    N=normalize(N+fibre*mix(.095,.035,skin));
    if(!gl_FrontFacing) N=-N;
    float shirt=smoothstep(.87,.889,p.y);
    base=mix(vec3(.033,.039,.049),vec3(.335,.396,.437),shirt);
    if(p.y<.105) base=vec3(.021,.015,.012);
    if(p.z>.070&&shirt>.5){
      float seam=p.x-.009*sin(p.y*23.);
      base*=1.-.38*(1.-smoothstep(.0006,.002,abs(abs(seam)-.014)));
      base*=1.-.45*softOval(vec2(seam,mod(p.y+.032,.083)-.0415),vec2(.005));
    }
    if(skin>.5){
      base=vec3(.39,.213,.136); shine=.29;
      // A strip of gauze across his left palm, matching the CCTV description.
      float band=p.y+.23*p.z;
      if(p.x>.17&&band>.777&&band<.852) {
        float thread=.5+.5*cos(band*430.+p.x*50.);
        base=vec3(.81,.77,.65)*(.83+.08*thread+.10*fibre.g);
        shine=.025;
      }
      if(p.y>1.476&&p.z>.083){
        vec2 face=vec2(p.x-.020,p.y-1.579+.105*(p.x-.020));
        vec2 eye=vec2(abs(face.x)-.028,face.y);
        float socket=softOval(eye+vec2(0.,.002),vec2(.023,.014));
        float waterline=softOval(eye,vec2(.012,.0026));
        float pupil=softOval(eye,vec2(.0045,.005));
        base*=1.-.74*socket;
        base*=1.-.46*softOval(eye-vec2(0.,.009),vec2(.023,.004));
        base*=1.-.53*softOval(face+vec2(.006,.063),vec2(.026,.004));
        base*=1.-.21*smoothstep(.025,.070,-face.y);
        // A reflection of the overhead tube, visible only when his face catches light.
        vec2 pin=vec2(face.x-.028*sign(face.x)-.0015,face.y-.0008);
        float spec=softOval(pin,vec2(.0019,.0012)+fwidth(pin)*.14);
        glint=vec3(.13,.155,.15)*(waterline*(1.-pupil)*.36+spec*2.1);
      }
    }else shine=p.y<.105?.58:.065;
    base*=1.+fibre.x*.062;
  #endif
  float nv=max(0.,dot(N,V)), rim=pow(1.-nv,3.8);
  float b=vW.z-pass.x, lamp=pass.y*exp(-b*b*.085);
  vec3 key=normalize(vec3(-.42,.85,.28)), edge=normalize(vec3(.6,.51,-.84));
  float diffuse=.12+.65*max(0.,dot(N,key))+.18*max(0.,dot(N,edge));
  float spec=pow(max(0.,dot(N,normalize(key+V))),38.)*shine;
  vec3 ambient=vec3(.82,1.,.96)*(base*diffuse+rim*.039+spec*.31)*ao;
  float front=smoothstep(.02,.09,p.z)*step(1.45,p.y);
  vec3 warm=vec3(0.);
  for(int i=0;i<2;i++){
    vec3 l=normalize(vec3(i==0?3.1:-3.1,2.55,pass.x)-vW);
    float nl=dot(N,l), back=1.-smoothstep(-.55,.45,dot(l,V));
    warm+=ao*(max(nl,0.)*base*.14+rim*smoothstep(-.1,.55,nl)*back*(.32-.19*front*skin+shine*.35));
  }
  vec3 c=ambient*presence+warm*vec3(1.,.63,.36)*lamp;
  c+=glint*min(1.,presence+.44*lamp);
  c*=.46+.54*smoothstep(.0,.082,p.y);
  gl_FragColor=vec4(c+vec3(.00055,.0005,.0004),A);
}`;

// Fit the two ribbons to the actual dress shirt. Cast only once at load.
function credential(body, material) {
  const pos=[], uv=[], ix=[], ray=new THREE.Raycaster(), front=new THREE.Vector3(0,0,-1);
  body.geometry.computeBoundingSphere();
  const vertex=(x,y,z,u,v)=>{pos.push(x,y,z); uv.push(u,v)};
  const strip=(x,y,z,w,u,v)=>{
    const i=pos.length/3;
    vertex(x-w,y,z,u,v); vertex(x+w,y,z,u<0?u:1,v);
    if(v>0) ix.push(i-2,i-1,i,i,i-1,i+1);
  };
  for(const side of [-1,1]){
    for(let j=0;j<=19;j++){
      const f=j/19, y=1.165+.294*f, x=side*(.003+.080*f);
      ray.set(new THREE.Vector3(x,y,.43),front);
      const z=ray.intersectObject(body,false)[0]?.point.z || .096;
      strip(x,y,Math.max(.162-.083*f,z)+.009,.007,-1,f);
    }
  }
  strip(0,1.071,.199,.029,0,0);
  strip(0,1.166,.182,.029,0,1);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(ix); g.computeVertexNormals();
  return new THREE.Mesh(g,material);
}
function footShadow(){
  const g=new THREE.PlaneGeometry(1.06,.92).rotateX(-Math.PI/2).translate(0,.005,.034);
  const m=new THREE.ShaderMaterial({ transparent:true, depthWrite:false,
    vertexShader:`varying vec2 p; void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;void main(){
      vec2 q=vec2(abs(p.x)-.132,p.y-.065);
      q.x-=q.y*.22; vec2 sole=q/vec2(.064,.154);
      float a=.70*exp(-dot(sole,sole))+.38*exp(-dot(p,p)*18.);
      gl_FragColor=vec4(.002,.002,.003,min(.92,a));}` });
  const ground=new THREE.Mesh(g,m); ground.renderOrder=1;return ground;
}
function setView(g,mode){
  g.userData.mode=mode;
  for(const o of g.children){
    o.layers.set(mode==='mirror'?3:0);
    if(mode!=='platform') o.layers.enable(3);
  }
}
// 'mirror' lives in the carriage, facing the right window. Only the reflection
// pass sees him, even when the player turns to look directly at his position.
export function witness(d,x,z,mode,t,me){
  const g=d.man, u=g.userData.u;
  if(mode==='hide'){
    if(g.userData.mode!=='dark')setView(g,'dark');
    g.visible=false; u.presence.value=.015; u.breath.value=0; return;
  }
  const mirror=mode==='mirror', outside=mode==='platform';
  if(g.userData.mode!==mode) setView(g,mode);
  g.visible=true;
  g.position.set(x,outside?-.03:0,z);
  g.rotation.y=mirror?Math.atan2(2.8-me.x-x,me.z-z):Math.atan2(me.x-x,me.z-z);
  u.presence.value=outside?.72:mirror?1.34:.47;
  const phase=t*.61, lift=THREE.MathUtils.smoothstep(Math.sin(phase),.22,.6);
  u.tilt.value.set(-.04-.20*lift,.025+.075*lift+.012*Math.sin(.93*t));
  u.breath.value=.0029*Math.sin(t*1.42+.58*Math.sin(phase));
  g.updateMatrixWorld(true);
}
// Prepare the passenger shadows and both fitted visitor poses at boarding.
export async function passengerShadows(small) {
  const [t]=await Promise.all([tex('sil.webp',{data:1}),preparePresence(small)])
  t.generateMipmaps=false; t.minFilter=THREE.LinearFilter; t.format=THREE.RedFormat
  t.needsUpdate=true; SIL.uSil.value=t
}
/** someone standing in the aisle: a real body, 1.72 m, head a little too low, arms hanging */
export function person(ctx) {
  const g = new THREE.Group(), U = g.userData.u = { pass: ctx.pass, presence: { value: .015 }, breath: { value: 0 }, tilt: { value: new THREE.Vector2() }, nz: { value: ctx.noise }, al: { value: one } }, mt = o => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, side: 2, ...o }); g.visible = false;
  const s = tex('sil.webp', { data: 1 }).then(t => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.format = THREE.RedFormat; t.needsUpdate = true; SIL.uSil.value = t }).catch(e => console.warn('shadow', e));
  g.userData.ready = Promise.all([fetch(url('aisle.bin')).then(r => r.arrayBuffer()), tex('Hair_S_Messy_CardsAtlas_Attribute.webp', { data: 1 }), s]).then(([b, a]) => {
    const n = new DataView(b).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), bin = new Uint8Array(b, 4 + n), v = new THREE.Vector3(); a.format = THREE.RedFormat; a.needsUpdate = true; U.al.value = a;
    for (const k of ['man', 'hair']) { const q = mesh(bin, M[k]), o = q.lods[0], P = o.attributes.position, F = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(q.S).toArray(F, i * 3); o.setAttribute('position', new THREE.BufferAttribute(F, 3)); const m = new THREE.Mesh(o, k === 'man' ? mt() : mt({ defines: { HAIR: 1 }, alphaToCoverage: !!ctx.msaa })); m.frustumCulled = false; g.add(m) }
    g.add(credential(g.children[0], mt({ defines: { BADGE: 1 } })), footShadow());
    setView(g,g.userData.mode || 'dark');
  }).catch(e => console.warn('aisle', e)); return g
}
const fr = x => { x = Math.sin(x * 91.7) * 43758.5; return x - Math.floor(x) };
/** nobody throws a shadow */
export const wipe = () => { hidePresence(); for (const v of [...SIL.uSt.value, SIL.uMan.value, walker.uWalk.value]) v.set(0, 0, 0, 0) };
/** after Dread has decided who throws a shadow: which outline, and how the passing lamp bends it */
export function shades(d) {
  const S = d.ctx.sh.value, Q = SIL.uSq.value, B = SIL.uSt.value, lz = d.ctx.pass.value.x, M = SIL.uMan.value, m = d.man, dark = d.dk > 0, on = dark && d.near && m.visible, slope = (z, D) => THREE.MathUtils.clamp((z - lz) / D, -2.4, 2.4), turn = (b, a, s) => b + THREE.MathUtils.clamp((Math.atan(a * s) * 57.3 + 60) / 40, 0, 2.999); let n = 0; wipe();
  // the passengers' own, then the ones that stayed on the seat after they had gone. Where the baked light already knows someone sits, only a little is added
  for (const p of d.folk?.list || []) { const k = SEAT.indexOf(p.id), s = Math.sign(p.root.position.x); if (p.on && k >= 0 && n < NS) B[n++].set(p.root.position.z, s, (14 + k) * s, (p.extra || p.moved ? 1 : .35) * (dark ? .5 : 1)) }
  if (!dark) for (const c of d.st || []) if (c && n < NS) B[n++].set(c[0], c[1], (14 + Math.floor(fr(c[0]) * 5.99)) * c[1], 1); if (!dark) S.forEach(v => v.z = 0);
  if (on) {
    if (m.userData.mode !== 'dark') setView(m,'dark');
    const uniforms = m.userData.u;
    uniforms.presence.value = .018;
    uniforms.breath.value = .004*Math.sin((d.d0-d.dk)*3.1);
    const k = Math.max(0, d.pace), z = m.position.z; m.rotation.y = d.near > 0 ? Math.PI : 0; m.userData.u.tilt.value.set([.09, -.02, -.21][k], [0, .05, .17][k]); M.set(m.position.x, z, .55, lz); for (const i of [0, 1]) { const s = i ? -1 : 1, f = 1.4 - s * m.position.x, a = slope(z, LX + 1.4 - f); S[i].set(z, s, .72, 1.7); Q[i].set(turn(0, a, s), a, f, 1) } }
  else if (dark) S.forEach((v, i) => { const c = d.cast?.[i]; if (!c) return; const r = fr(c[0]), f = .34 + .22 * r, a = slope(c[0], LX + 1.4 - f), walk = i !== 1 && r > .72; v.x = c[0]; Q[i].set(walk ? 12 : turn([0, 4, 8][Math.floor(fr(c[0] + 3) * 3)], a, c[1]), a, f, fr(c[0] + 7) < .5 && walk ? -1 : 1) })
}
