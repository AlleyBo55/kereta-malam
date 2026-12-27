import * as THREE from 'three';
/** SKIN, EYES, HAIR and the way passengers look back. The picture baked in Blender gives colour and light; this adds what a camera sees on top of it:
 *  grease under the two rows of ceiling tubes, pores, light that spreads under the skin, wet eyes, hair that shines across its strands. */
const V3 = THREE.Vector3, lin = v => (v / 255) ** 2.2, Lm = c => c[0] * .3 + c[1] * .59 + c[2] * .11, cl = THREE.MathUtils.clamp;
/** one tile of skin seen under a loupe: a net of fine creases with pores where they meet (xy slope, z depth, w pore) */
let pore; function pores() {
  if (pore) return pore; const n = 256, c = 26, s = n / c, h = new Float32Array(n * n), po = new Uint8Array(n * n), px = new Float32Array(c * c), py = new Float32Array(c * c), pr = new Float32Array(c * c); let q = 9; const r = () => (q = Math.imul(q, 1103515245) + 12345 | 0, (q >>> 16 & 32767) / 32768);
  for (let i = 0; i < c * c; i++) { px[i] = .15 + r() * .7; py[i] = .15 + r() * .7; pr[i] = r() < .55 ? .16 + r() * .22 : 0 }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / s, Y = y / s, a = Math.floor(X), b = Math.floor(Y); let f1 = 9, f2 = 9, p = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (b + j + c) % c * c + (a + i + c) % c, u = a + i + px[k] - X, v = b + j + py[k] - Y, d = Math.sqrt(u * u + v * v); if (d < f1) { f2 = f1; f1 = d } else if (d < f2) f2 = d; if (pr[k] && d < pr[k]) p = Math.max(p, 1 - d / pr[k]) } h[y * n + x] = Math.min(.35, f2 - f1) * 1.3 - p * p * 1.1; po[y * n + x] = p * 255 }
  const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, g = (a, b) => h[((b + n) % n) * n + (a + n) % n]; d[i * 4] = cl(128 + (g(x - 1, y) - g(x + 1, y)) * 150, 0, 255); d[i * 4 + 1] = cl(128 + (g(x, y - 1) - g(x, y + 1)) * 150, 0, 255); d[i * 4 + 2] = cl(150 + h[i] * 110, 0, 255); d[i * 4 + 3] = po[i] }
  const t = pore = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
/** a thumbnail of the person's picture, taken before the big one leaves memory: it tells bare skin from cloth */
export function tiny(img, flip) { try { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); if (flip) { x.translate(0, 256); x.scale(1, -1) } x.drawImage(img, 0, 0, 256, 256); return x.getImageData(0, 0, 256, 256).data } catch { return null } }
/** marks every vertex: 2 the head, 1 hands and bare arms, 0 cloth. Each patch of the unwrapped picture is one or the other as a whole */
export function skin(b, m, J, pic, ctx, F) {
  const g = b.lods[0], I = g.index.array, n = g.attributes.position.count, par = new Int32Array(n), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i }; for (let i = 0; i < n; i++) par[i] = i; for (let i = 0; i < I.length; i += 3) { const a = f(I[i]); par[f(I[i + 1])] = a; par[f(I[i + 2])] = f(a) }
  const U = g.attributes.uv.array, S = g.attributes.skinIndex.array, C = new Map(), ix = q => m.bones.indexOf(q), arm = new Set(m.bones.flatMap((q, i) => /erarm_/.test(q) ? [i] : [])), hand = new Set(m.bones.flatMap((q, i) => /hand_|_0\d_/.test(q) && !/spine/.test(q) ? [i] : [])), l0 = ix('lid_l'), l1 = ix('lid_r'), A = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const k = f(i), s = S[i * 4]; let o = C.get(k); if (!o) C.set(k, o = { n: 0, c: [0, 0, 0], a: 0, h: 0, l: 0, L: [] }); o.n++; if (arm.has(s)) o.a++; if (hand.has(s)) o.h++; if (s === l0 || s === l1) o.l++; if (pic) { const q = (Math.min(255, U[i * 2 + 1] * 256 | 0) * 256 + Math.min(255, U[i * 2] * 256 | 0)) * 4, e = [lin(pic[q]), lin(pic[q + 1]), lin(pic[q + 2])]; for (let j = 0; j < 3; j++) o.c[j] += e[j]; if (o.l) o.L.push(Lm(e)) } }
  let face; for (const o of C.values()) if (!face || o.l > face.l) face = o; const fc = pic ? face.c.map(v => v / face.n) : [.03, .010, .005], rg = c => Math.log((c[0] + 1e-6) / (c[1] + 1e-6) / (fc[0] / fc[1])), gb = c => Math.log((c[1] + 1e-6) / (c[2] + 1e-6) / (fc[1] / fc[2]));
  for (const o of C.values()) { const a = rg(o.c), d = gb(o.c); o.s = o === face ? 2 : !pic ? +(o.h > o.n * .5) : +(o.h > o.n * .5 ? Math.abs(a) < .52 && d > -.5 && d < .35 : o.a + o.h > o.n * .6 && Math.abs(a) < .32 && d > -.06 && d < .32) } for (let i = 0; i < n; i++) A[i] = C.get(f(i)).s;
  const at = new THREE.BufferAttribute(A, 1); for (const l of b.lods) l.setAttribute('aSk', at);
  // Turning the seated rigs exposes the sawtooth cut at the bottom of
  // the neck above the top button. Tuck the edge of the neck
  // behind the shirt in bind space. The LODs share this position buffer.
  if (!m.stand && /^(sit_cross|sit_lap|sit_phone_one)$/.test(m.pose)) {
    const P=g.attributes.position, v=new V3(), neck=J[ix('neck_01')]
    const scale=b.S.elements[0], smooth=THREE.MathUtils.smoothstep
    const open=m.pose==='sit_cross'
    for(let i=0;i<n;i++) {
      if(A[i]!==2)continue
      v.fromBufferAttribute(P,i).applyMatrix4(b.S)
      const tuck=smooth(neck.y-v.y,open?-.009:.004,.044)*(1.-smooth(Math.abs(v.x),.051,.085))*
                 smooth(v.z-neck.z,.022,.055)
      if(tuck>0){
        P.setX(i,P.getX(i)+tuck*v.x*(open?.22:.105)/scale)
        P.setY(i,P.getY(i)-tuck*(open?.026:.015)/scale)
        P.setZ(i,P.getZ(i)-tuck*.002/scale)
      }
    }
  }
  // face coordinates: middle between the eyes, one unit = the distance between them; x to the side, y up, z out of the face
  const L = J[ix('eye_l')], R = J[ix('eye_r')], ipd = L.distanceTo(R), E = L.clone().add(R).multiplyScalar(.5), fw = new V3(...m.face[0]).normalize(), la = L.clone().sub(R).normalize(), up = fw.clone().cross(la).normalize(), M = new THREE.Matrix4().makeBasis(la, up, fw).setPosition(E).invert(); M.premultiply(new THREE.Matrix4().makeScale(1 / ipd, 1 / ipd, 1 / ipd)).multiply(b.S);
  const s = face.L.sort((a, b) => a - b), lum = s.length ? s[s.length * .7 | 0] : .016;
  const groom = m.hair.find(h => /^Hair/.test(h.atlas))
  return { uHk: ctx.hk, uRootTint: { value: new THREE.Color(...(groom?.color || [0,0,0])) }, uWindowPass: ctx.pass, uPhone: { value: new THREE.Vector4(0, 0, 0, 0) }, uHd: { value: M }, uGz: { value: new THREE.Vector4(0, 0, 0, 0) }, uSc: { value: new THREE.Vector4(fc[0] / Lm(fc), fc[1] / Lm(fc), fc[2] / Lm(fc), Math.max(lum, .004)) }, uPore: { value: pores() }, uEr: { value: new THREE.Vector2(ipd / .0121, m.hair.some(h => /^Hair/.test(h.atlas)) ? 1 : 0) } }
}
export const VP = 'attribute float aSk; varying float vSk; varying vec3 vFc,vOptic; uniform mat4 uHd;\n'
// Express the camera ray in the rotating eyeball frame. Each passenger's
// head has a different pitch in the source rig, even in its neutral pose.
export const VM = `
  vSk=aSk;
  vFc=(uHd*vec4(position,1.)).xyz;
  vOptic=vec3(0.,0.,1.);
  if(skinIndex.x>51.5 && skinIndex.x<53.5){
    vec3 sight=-(modelViewMatrix*vec4(transformed,1.)).xyz;
    vOptic=normalize(mat3(uHd)*transpose(mat3(modelViewMatrix)*mat3(skinMatrix))*sight);
  }
`
/** the two rows of tubes, met where the mirrored line of sight passes closest */
const TUBES = `vec3 krlTb(int i,vec3 p,vec3 r){ vec3 a=vec3((i==0?-.57:.57)-p.x,2.13-p.y,0.); return a+vec3(0.,0.,clamp(dot(r,a)*r.z/max(1.-r.z*r.z,.03),-3.,3.)); }\n`;
export const FP = `varying float vSk; varying vec3 vFc,vOptic; uniform vec4 uGz, uSc, uPhone; uniform vec2 uEr, uWindowPass; uniform vec3 uRootTint; uniform float uHk; uniform sampler2D uPore;\n${TUBES}
float skE(vec2 p,vec2 c,vec2 r){ p=(p-c)/r; return exp(-dot(p,p)); }
vec3 skBump(vec3 N,vec2 d,vec2 st){ vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition); vec2 s=dFdx(st),t=dFdy(st); vec3 bp=cross(b,N),ap=cross(N,a), T=bp*s.x+ap*t.x, B=bp*s.y+ap*t.y; float q=max(dot(T,T),dot(B,B)); return q>0.?normalize(N+(T*d.x+B*d.y)*inversesqrt(q)):N; }
`;
/** The same exterior lamps that sweep over the windows cross the cheek,
 * the knuckles and the front of a coat. The phone stays dimly lit when
 * the fluorescent tubes cut out. Its position comes from the hand rig. */
const LIGHT = `
  {
    vec3 wn=inverseTransformDirection(normal,viewMatrix);
    float rx=abs(skW.x);
    float dz=uWindowPass.x-skW.z;
    float pass=uWindowPass.y*exp(-dz*dz*(uWindowPass.y>.6?.12:.90));
    if(pass>.001) {
      vec3 l=normalize(vec3(sign(skW.x)*2.8-skW.x,1.62-skW.y,dz));
      float nl=max(dot(wn,l),0.), edge=1.-clamp(dot(normal,skV),0.,1.);
      float band=smoothstep(.45,.99,skW.y)*(.08+.74*nl+.32*edge*edge);
      // Warm light scatters just beyond the terminator on bare skin.
      float scatter=skM*(1.-vEye)*max(0.,1.-abs(dot(wn,l)));
      outgoingLight+=pass*band*vec3(1.,.55,.23)*(.006+em*(.62+vec3(.23,.08,.03)*scatter));
    }
    if(uPhone.w>0.) {
      vec3 d=uPhone.xyz-skW;
      float d2=max(.0002,dot(d,d)), nd=max(0.,dot(wn,d)*inversesqrt(d2));
      float glow=uPhone.w*(.16+.84*nd)/(1.+52.*d2);
      vec3 blue=vec3(.48,.72,1.);
      outgoingLight+=blue*glow*(.028+min(em,vec3(.45))*.42);
      if(vEye>.5) outgoingLight+=glow*blue*.18;
      if(d2<.008 && wn.y>.66 && skM<.5 && krlL<.03)
        outgoingLight+=blue*(.042*uPhone.w);
    }
    // Soft hairline beneath the cards. The shaved sides come lower at
    // the temples and turn away before the ears and the nape of the neck.
    if (skH>.5 && uEr.y>.5) {
      vec3 a = vec3(abs(vFc.x),vFc.yz);
      float temple = smoothstep(.67,1.13,a.x);
      float nape = 1.-smoothstep(-1.85,-.40,a.z);
      float edge = mix(1.04-.22*temple,-.21,smoothstep(.94,1.23,a.x));
      edge = mix(edge,-1.08,nape);
      float root = a.y-edge;
      vec2 strand = texture2D(uNoise,vec2(vFc.x*.28+a.y*.061,a.y*.029+a.z*.035)).rg;
      root += .18*(strand.x-.5)+.043*sin(a.x*18.);
      float ear = step(1.12,a.x)*skE(a.yz,vec2(-.30,-1.13),vec2(.60,.65));
      float hair = smoothstep(-.09,.11,root)*(1.-smoothstep(.15,.50,ear));
      float shine = .12+.31*max(0.,wn.y);
      outgoingLight = mix(outgoingLight,uRootTint*(.59+strand.y)*shine*uDim*uHk,hair);
    }
    // Indirect light falls away between the underside of a thigh and
    // the cushion, at the heel and where a coat approaches the backrest.
    float seat=smoothstep(.687,.81,rx)*(1.-smoothstep(.423,.525,skW.y));
    float back=smoothstep(1.086,1.248,rx)*(1.-smoothstep(.79,1.,skW.y));
    outgoingLight*=mix(.49,1.,smoothstep(.002,.049,skW.y))*(1.-.46*seat)*(1.-.31*back);
  }
  #include <opaque_fragment>`;

export function phoneOffset(body, m, J) {
  if (!m.pose.includes('phone')) return null;
  const { position, cloth, skinIndex } = body.lods[0].attributes;
  if (!cloth) return null;
  const left = m.bones.indexOf('hand_l'), right = m.bones.indexOf('hand_r');
  const box = new THREE.Box3(), v = new V3();
  for (let i = 0; i < position.count; i++) {
    const joint = skinIndex.getX(i);
    if (cloth.getZ(i) === 12 && (joint === left || joint === right))
      box.expandByPoint(v.fromBufferAttribute(position, i).applyMatrix4(body.S));
  }
  return box.isEmpty() ? null : box.getCenter(v).sub(J[right]);
}

const screenCentre = new V3();
export function lightPhone(p, a, still) {
  if (!p.phoneOffset) return;
  const v = screenCentre.copy(p.phoneOffset)
    .applyMatrix4(p.B('hand_r').matrixWorld).applyMatrix4(p.root.matrixWorld);
  const scroll = still ? 0 : Math.max(0, Math.sin(a * 1.38)) ** 6;
  p.light.set(v.x, v.y, v.z, .75 + scroll * .19);
}

/** our lines are placed around the shared ones, so whatever is done to the cloth does not touch the skin */
export const skinF = f => f.replace('#include <opaque_fragment>', LIGHT)
  .replace('#include <normal_fragment_maps>', `vec3 skN0=normal; float skM=step(.5,vSk), skH=step(1.5,vSk), skK=clamp(1.55-length(vViewPosition)*.85,0.,1.), skO=0., skR1=.5, skP=0.; vec4 skZ=vec4(0.); vec3 skLo=vec3(.5);
  #include <normal_fragment_maps>
  if(vEye>.5) normal=skN0;
  else if(skM>.5){ vec3 q=vec3(abs(vFc.x),vFc.yz); vec2 su=vEmissiveMapUv; float fr=step(-.75,q.z)*skH;
    // zones of a face: x forehead and nose (grease), y cheeks (open pores), z lips, w under the eyes
    skZ=vec4(max(skE(q.xy,vec2(0.,.80),vec2(.62,.34)),max(skE(q.xy,vec2(0.,-.40),vec2(.20,.42)),skE(q.xy,vec2(0.,-1.62),vec2(.26,.18))*.7)),max(skE(q.xy,vec2(.55,-.62),vec2(.34,.34)),skE(q.xy,vec2(0.,-.45),vec2(.26,.30))),0.,skE(q.xy,vec2(.46,-.30),vec2(.34,.13)))*fr;
    skLo=texture2D(uNoise,su*vec2(.9,1.1)+.37).rgb; vec3 mi=texture2D(uNoise,su*3.1).rgb-.5; vec2 d=mi.xy*.12+(texture2D(uNoise,su*1.3).gb-.5)*.16;
    if(skK>0.){ vec4 a=texture2D(uPore,su*vec2(16.,14.)*(skH>.5?1.:.7)), b=texture2D(uPore,su.yx*vec2(27.,16.)+.3); float ch=.25+.75*skZ.y; d+=((a.xy-.5)*(.22+.55*ch)+(b.xy-.5)*.32)*skK; skP=((a.z-.59)*(.35+.7*ch)+(b.z-.59)*.30)*skK; }
    skO=clamp(.16+skZ.x*.95+skZ.y*.18+(skLo.r-.5)*.8,0.,1.); normal=skBump(skN0,d*mix(1.,.6,skO),su); }`)
  .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  vec3 skV=normalize(vViewPosition), skW=cameraPosition-vViewPosition*mat3(viewMatrix); float skI=0.; const vec3 skY=vec3(.3,.59,.11);
  if(vEye>.5){
    // Globe coordinates in eye radii. The iris sits behind a clear dome,
    // so it moves under the highlight as the passengers follow the viewer.
    float sd=sign(vFc.x);
    vec3 e=vec3(vFc.x-.5*sd,vFc.y,vFc.z)*uEr.x;
    vec3 dome=normalize(vec3(e.xy*1.49,sqrt(max(.15,1.-2.22*dot(e.xy,e.xy)))));
    vec3 path=refract(-normalize(vOptic),dome,1./1.376);
    vec2 iris=e.xy+.172*path.xy;
    float rr=length(iris), cx=e.x*sd+e.z*sin(uGz.x)*sd;
    float hy=e.y*cos(uGz.y)-e.z*sin(uGz.y);
    float li=uSc.w*2.65, an=atan(iris.y,iris.x+.0001);
    vec3 n1=texture2D(uNoise,vec2(an*.47746,rr*.057)+sd*.2).rgb;
    vec3 n2=texture2D(uNoise,vec2(cx*.10+n1.r*.02,hy*.16)+sd*.31).rgb;
    float ves=smoothstep(.62,.80,n2.r*.6+n2.g*.4)*smoothstep(.45,1.,abs(cx)+.15);
    float corner=smoothstep(.50,1.02,abs(cx));
    vec3 scl=li*mix(vec3(.99,.88,.78),vec3(.83,.49,.41),min(.87,.08+corner*.65+ves*.35));
    float ir=.456, pu=mix(.174,.258,uGz.w);
    float aa=clamp(.64*fwidth(rr),.018,.13);
    float halo=smoothstep(pu-aa,pu+aa,rr)*(1.-smoothstep(.342,.438,rr));
    vec3 fib=vec3(.013,.009,.008)+vec3(.144,.067,.027)*halo*(.61+1.41*n1.g)*(1.-.94*iris.y);
    vec3 col=mix(fib*li,scl,smoothstep(ir-aa,ir+aa,rr));
    if(e.z<0.)col=scl*.3;
    // The corners redden below the lashes. Leave a narrow lower tear film.
    float ao=(1.-.77*smoothstep(.03,.41,hy+uGz.z*.4))*
             (.62+.38*smoothstep(-.52,-.26,hy))*(1.-.55*corner);
    float wl=(1.-smoothstep(.01,.065,abs(hy+.405-.20*cx*cx)))*(1.-corner);
    col=col*ao+li*wl*vec3(.37,.27,.23);
    vec2 catchlight=(e.xy-vOptic.xy*.30-vec2(-.11,.126))*vec2(10.,21.);
    col+=vec3(.94,.98,1.)*.135*ao*exp(-dot(catchlight,catchlight));
    totalEmissiveRadiance=emissive*col;
    skI=ao;
    float cor=(1.-smoothstep(.39,.54,rr))*step(0.,e.z);
    normal=normalize(normal+(texture2D(uNoise,e.xy*.35).rgb-.5)*.05*(1.-cor));
    skR1=cor;
  }
  else if(skM>.5){ vec2 su=vEmissiveMapUv; vec3 c=texture2D(emissiveMap,su).rgb, bl=texture2D(emissiveMap,su,skH>.5?3.6:2.2).rgb, q=vec3(abs(vFc.x),vFc.yz);
    // the painted scalp ends in square steps: grow short hairs across that edge instead
    float sc=skH*uEr.y*(1.-smoothstep(1.17,1.27,q.x)*step(-1.75,q.z)*step(abs(q.y+.2),.62))*max(max(smoothstep(.72,1.0,q.x)*step(-1.2,q.y),smoothstep(.95,1.3,q.y)),smoothstep(-1.5,-1.9,q.z)); if(sc>.01){ vec2 o=texture2D(uNoise,vec2(q.z*1.1+q.x*.2,q.y*.10+q.z*.05)).rg-.5+(texture2D(uNoise,vec2(q.z*.37,q.y*.06)+.5).rg-.5)*.8; vec3 g=textureGrad(emissiveMap,su+o*.021*sc,dFdx(su),dFdy(su)).rgb; c=mix(c,g,sc*smoothstep(.62,.30,min(dot(c,skY),dot(g,skY))/uSc.w)); bl=mix(bl,c,sc); }
    float l0=dot(c,skY); vec3 e=mix(c,bl,vec3(.50,.26,.10)*(1.-smoothstep(.25,.7,abs(l0-dot(bl,skY))/max(l0,1e-4))*.8));
    // under white tubes brown skin is olive and yellow, not red: keep half of the baked blush
    float l=max(dot(e,skY),1e-5); vec3 ch=e/l, tg=vec3(1.62,.80,.44); tg/=dot(tg,skY); vec3 bs=mix(uSc.xyz,tg,.59); ch=bs*pow(max(ch/uSc.xyz,.05),vec3(mix(.30,.48,skH))); ch*=1.+vec3(.05,-.01,-.09)*(skLo.g-.5)*2.; ch=mix(ch,vec3(1.12,.98,.86),sc*uEr.y*smoothstep(.45,.15,l/uSc.w)*.8); float re=smoothstep(1.02,1.25,(c.r/max(c.g,1e-5))/(uSc.x/uSc.y));
    skZ.z=skH*step(0.,q.z)*skE(q.xy,vec2(0.,-1.10),vec2(.50,.17))*re; l*=1.+.42*(1.-smoothstep(.10,.55,l)); l*=1.+(skLo.b-.5)*.10;
    // tired: brown-violet under the eyes. Lips lose their paint
    l*=1.-skZ.w*.18; ch=mix(ch,ch*vec3(.96,.93,1.10),skZ.w*.7); ch=mix(ch,ch*vec3(1.05,.93,.98),skZ.z*.6);
    if(skH>.5 && skK>0. && q.z>-.34){
      // Bind-space pigmentation and scattering survive head turns. The
      // hidden side of a cheek has warmer edges in the cold ceiling light.
      float bridge=skE(q.xy,vec2(.0,-.34),vec2(.18,.47));
      float cheek=skE(q.xy,vec2(.62,-.53),vec2(.44,.30));
      float spot=smoothstep(.62,.82,.57*skLo.g+.43*skLo.b)*skK;
      ch*=vec3(1.)+skK*(vec3(.058,-.015,-.043)*cheek+vec3(-.018,.017,.039)*bridge);
      l*=1.-.26*spot*(cheek+.5*bridge);
      float fold=abs(q.y+.238-.19*(q.x-.5)*(q.x-.5));
      l*=1.-.08*(1.-smoothstep(.012,.052,fold))*skZ.w;
    }
    // Blend the photographed light with a directional fill as heads turn.
    // The red channel crosses the outline of the cheek a little farther.
    vec3 up=normalize(mat3(viewMatrix)*normalize(vec3(-skW.x*.45,1.3,.0)));
    float facing=dot(skN0,up), sh=dot(normal,up)-facing;
    l*=clamp((1.+sh*.73+skP*.33)*(.96+.16*facing),.53,1.48);
    ch*=1.+vec3(.075,.008,-.036)*(1.-abs(facing))*skZ.y;
    e=ch/max(dot(ch,skY),1e-4)*l; skI=smoothstep(.12,1.05,dot(bl,skY)/uSc.w);
    // thin rims of the ears let light through; fine down at grazing angles
    float nv=clamp(dot(skN0,skV),0.,1.), ear=skH*smoothstep(1.02,1.20,q.x)*(1.-smoothstep(-.7,-.35,q.z))*(1.-smoothstep(.2,.55,abs(q.y+.15)));
    e*=1.+ear*vec3(.22,.04,.0)*(.4+.6*(1.-nv));
    e+=uSc.w*skI*vec3(.30,.25,.20)*pow(1.-nv,3.5)*.55;
    totalEmissiveRadiance=emissive*e; skR1=mix(.58,.465,skO)+(skLo.b-.5)*.085-skP*.09; skR1=mix(skR1,.30,skZ.z*.8); }`)
  .replace('#include <lights_fragment_end>', `vec3 skRad=radiance;
  #include <lights_fragment_end>
  if(skM>.5||vEye>.5){ vec3 n=inverseTransformDirection(normal,viewMatrix), v=normalize(cameraPosition-skW), o=vec3(0.); float nv=clamp(dot(n,v),.04,1.);
    if(vEye>.5){ // wet: a thin bright line for each row of tubes
      vec3 r=reflect(-v,n); for(int i=0;i<2;i++){ vec3 l=normalize(krlTb(i,skW,r)); float d=1.-clamp(dot(l,r),0.,1.); o+=vec3(1.,.985,.94)*(exp(-d*1500.)*.34+exp(-d*70.)*.028); } o*=mix(.35,1.,skR1)*skI*clamp(uSc.w*50.,.35,1.); o+=skRad*skI*(.020+.35*pow(1.-nv,5.)); }
    else{ float r1=clamp(skR1,.24,.8), a=r1*r1, b=a*.36, up=0.; vec3 r=reflect(-v,n); for(int i=0;i<2;i++){ vec3 L=krlTb(i,skW,r); float iv=inversesqrt(dot(L,L)); vec3 l=L*iv, h=normalize(l+v); float nl=clamp(dot(n,l),0.,1.), nh=clamp(dot(n,h),0.,1.), lh=clamp(dot(l,h),0.,1.), x=nh*nh*(a*a-1.)+1., y=nh*nh*(b*b-1.)+1.; float D=mix(a*a/(x*x)*a,b*b/(y*y)*b*1.5,.18+.42*skO+.35*skZ.z), V=.5/(nl*(nv*(1.-a)+a)+nv*(nl*(1.-a)+a)+1e-3), Fr=.030+.97*exp2(-8.7*lh); o+=vec3(1.,.985,.94)*D*V*Fr*nl*iv/(3.1416*a*a); }
      o*=.031*(.46+.94*skO)*skI;
      // The tubes have width. A small, hard pore highlight is still
      // bounded by the luminous area visible from the passenger's face.
      o/=1.+4.2*o;
      o+=skRad*skI*.45*(.028+.30*pow(1.-nv,5.)*(1.-r1)); }
    reflectedLight.indirectSpecular=o*uDim; }`);

// The mobile simplifier joined two unrelated locks above the bun. Omit
// stretched faces whose edge exceeds the width of the original hair cards.
export function trimGroom(g, ipd) {
  const a = new V3(), b = new V3(), c = new V3()
  const max = (ipd*1.35 / g.S.elements[0]) ** 2
  for (const lod of g.lods) {
    const p = lod.attributes.position, index = lod.index.array
    let count = 0
    for (let i=0; i<index.length; i+=3) {
      a.fromBufferAttribute(p,index[i])
      b.fromBufferAttribute(p,index[i+1])
      c.fromBufferAttribute(p,index[i+2])
      if (Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a)) > max) continue
      index[count++] = index[i]
      index[count++] = index[i+1]
      index[count++] = index[i+2]
    }
    lod.setDrawRange(0,count)
  }
}

/** hair: shine runs across the strands in two bands, a pale one and a wider one in the hair's colour */
export function hairMat(patch, m, h, ctx) {
  const lash = /Lash/.test(h.atlas), brow = /brow|Goatee|Mustache/i.test(h.atlas);
  // Preserve fine alpha where a mip averages several strands into one
  // texel. The card atlas stores mean coverage as low as eight percent.
  const alpha = lash || /brow/i.test(h.atlas) ? 'smoothstep(.12,.31,al)' :
    brow ? 'smoothstep(.036,.14,al)' : 'smoothstep(.007,.081,al)'
  return patch(m, { noDiffuse: 1, uniforms: { uHair: { value: new THREE.Color(...h.color) }, uDim: ctx.dim, uHk: ctx.hk, uNoise: { value: ctx.noise } }, preV: 'attribute vec3 light; varying vec3 vL;', extraV: 'vL=light*light*4.;', preF: `/* ${lash ? 'lash' : brow ? 'brow' : 'hair'} */ varying vec3 vL; uniform vec3 uHair; uniform float uDim, uHk; uniform sampler2D uNoise;\n${TUBES}`,
    extraF: f => f.replace('#include <alphamap_fragment>', `vec2 hu=vAlphaMapUv; float al=texture2D(alphaMap,hu).g; vec4 hn=texture2D(uNoise,vec2(hu.x*1.7,hu.y*.035)), hm=texture2D(uNoise,vec2(hu.x*.45,hu.y*.05)+.4); ${lash ? 'al*=.80*smoothstep(2.5,6.,length(vec2(dFdx(hu.x),dFdy(hu.x)))/max(length(dFdx(vViewPosition))+length(dFdy(vViewPosition)),1e-7)*1.4);' : brow ? '' : 'al*=.92+.40*(hn.r-.35);'} diffuseColor.a*=${alpha}${lash ? '*.8' : ''};`)
      .replace('#include <emissivemap_fragment>', lash || brow ? `totalEmissiveRadiance=(uHair*${lash ? '.5' : '.8'}+.0012)*vL*(.6+.8*hn.g)*uDim*uHk;` : `
        float strand=.49+1.04*hn.r*mix(.74,1.32,hm.g);
        // Pale fibres catch light further down a dark lock. Use the
        // groom's existing atlas and smoothly fade its finest markings.
        float fine=1.-smoothstep(.7,2.4,fwidth(hu.x)*830.);
        float silver=smoothstep(.75,.94,hn.g+.2*(hm.r-.5))*fine;
        vec3 pigment=mix(uHair,uHair*1.63+vec3(.022,.021,.018),silver);
        totalEmissiveRadiance=pigment*vL*2.*strand*(.50+.65*al)*uDim*uHk;`)
      .replace('#include <lights_fragment_end>', lash || brow ? 'radiance*=0.;\n#include <lights_fragment_end>' : `radiance*=0.;
      #include <lights_fragment_end>
      { vec3 a=dFdx(vViewPosition), b=dFdy(vViewPosition); vec2 s=dFdx(hu), t=dFdy(hu); vec3 T=(b*s.x-a*t.x)*(s.x*t.y-s.y*t.x>0.?1.:-1.); float q=dot(T,T); T=q>1e-14?T*inversesqrt(q):vec3(0.,1.,0.); T=inverseTransformDirection(T,viewMatrix); vec3 N=inverseTransformDirection(normal,viewMatrix), W=cameraPosition-vViewPosition*mat3(viewMatrix), v=normalize(cameraPosition-W), o=vec3(0.); if(dot(N,v)<0.) N=-N; vec3 T1=normalize(T+N*(-.10+(hn.g-.5)*.26)), T2=normalize(T+N*(.14+(hn.b-.5)*.34)); vec3 r=reflect(-v,N);
        for(int i=0;i<2;i++){ vec3 l=normalize(krlTb(i,W,r)), h=normalize(l+v); float c1=dot(T1,h), c2=dot(T2,h), k=smoothstep(-.35,.45,dot(N,l)); o+=k*(vec3(1.,.98,.95)*pow(max(1.-c1*c1,0.),90.)*.10*(.12+2.6*hn.r*hm.r)+(uHair*.45+.014)*pow(max(1.-c2*c2,0.),16.)*1.8*strand); }
        float grazing=1.-clamp(dot(N,v),0.,1.);
        vec3 rim=vec3(.048,.054,.062)*max(.0,N.y+.25)*(.6+.4*hm.r);
        reflectedLight.indirectSpecular=(o*(.20+.45*al)*(.85+.58*grazing*grazing)+rim*grazing*grazing)*vL*uDim; }`) })
}

// ---------- behaviour
const step = (a, b, m) => a + cl(b - a, -m, m), rn = p => p.r();
/** every body runs on its own clock. While someone stares, that clock stops where it was: no breath, no sway, no blink. One after another, never together */
export function hold(p, want, t, sw, o) {
  p.t0 ??= t; const dt = cl(t - p.t0, 0, .3); p.t0 = t; p.ck ??= p.ph; if (!want) { p.wt = 0; p.st = 0 } else p.wt = (p.wt || 0) + dt; p.dl ??= .15 + rn(p) * 1.5; const still = want && p.wt > p.dl; if (still) p.st = (p.st || 0) + dt; else if (!want && p.was) p.sigh = 1; p.was = still;
  p.run = step(p.run ?? 1, still ? 0 : 1, dt * (still ? 2.6 : .7)); p.ck += dt * p.spd * p.run; const k = .12 + .88 * p.run; p.sw ||= new V3(); p.sw.set(sw.x * k, sw.y * k, sw.z);
  // people never sit quite still: now and then a sigh, a shift of weight, a roll of the neck
  p.fi = (p.fi ?? 3 + rn(p) * 9) - dt * p.run; if (p.fi < 0) { p.fi = 5 + rn(p) * 13; p.fx = (rn(p) - .5) * .050; p.fy = (rn(p) - .5) * .07; p.fn = (rn(p) - .5) * .10; if (rn(p) < .4) p.sigh = 1 } const e = 1 - Math.exp(-dt * 1.7 * p.run); for (const q of ['x', 'y', 'n']) p['g' + q + '_'] = (p['g' + q + '_'] || 0) + ((p['f' + q] || 0) - (p['g' + q + '_'] || 0)) * e; p.sigh = Math.max(0, (p.sigh || 0) - dt * .28 * p.run); p.br = Math.sin(p.ck * 1.55) + Math.sin(Math.min(1, p.sigh) * Math.PI) * 2.2;
  o.dt = dt; o.still = still; o.a = p.ck; o.br = p.br; o.sw = p.sw; return o
}
/** the head follows late, at one constant slow speed, passes you a little and stays there; the chin sinks */
export function creep(p, yaw, pit, dt) { const w = p.st; if (w < .9) return; const v = dt * (.13 + .05 * (p.spd - .8)) * Math.min(1, (w - .9) * 1.2), over = yaw * 1.0 + Math.sign(yaw || p.side) * .09; p.yy = step(p.yy, cl(over, -1.22, 1.22), v); p.pp = step(p.pp, cl(pit + .07, -.6, .42), v * .45); p.rl = step(p.rl || 0, p.side * .085, v * .16) }
const Q = new THREE.Quaternion(), Zx = new V3(0, 0, 1);
export function tilt(p, h, still, dt) { if (!still && p.rl) p.rl = Math.abs(p.rl) < .002 ? 0 : p.rl * Math.exp(-dt * 2.5); const r = (p.rl || 0) + (p.gn_ || 0) * .5; if (r) h.quaternion.multiply(Q.setFromAxisAngle(Zx, r)) }
/** eyes. Normal: they rest, jump, read along the lines of a phone. Staring: locked on you; you move, and a moment later they are on you again */
export function gaze(p, yaw, pit, still, dt) {
  const u = p.gz; let tx = cl(yaw - p.yy, -.62, .62), ty = cl(pit - p.pp, -.34, .34); p.sj = (p.sj || 0) - dt;
  if (still) { p.ex ??= p.sx || 0; p.ey ??= p.sy || 0; if (Math.hypot(tx - p.ex, ty - p.ey) > (p.st < .5 ? 0 : .030)) { p.lag = (p.lag ?? .22) - dt; if (p.lag < 0) { p.ex = tx; p.ey = ty; p.lag = .16 + rn(p) * .30 } } const e = 1 - Math.exp(-dt * 38); p.sx = (p.sx || 0) + (p.ex - (p.sx || 0)) * e; p.sy = (p.sy || 0) + (p.ey - (p.sy || 0)) * e }
  else { p.ex = p.ey = p.lag = undefined; if (p.sj < 0) { const big = rn(p) < .25; if (p.phone && !p.look) { p.jx = (p.jx ?? 0) + .055; if (p.jx > .09) { p.jx = -.08; p.jy = -(p.jy || 0) } p.sj = .20 + rn(p) * .25 } else { p.jx = (rn(p) - .5) * (big ? .26 : .07); p.jy = (rn(p) - .5) * (big ? .10 : .04); p.sj = .35 + rn(p) * rn(p) * 2.6; if (big && rn(p) < .5) p.next = 0 } } tx = cl(tx + (p.jx || 0), -.55, .55); ty = cl(ty + (p.jy || 0) + (p.phone && !p.look ? .10 : 0), -.3, .3); const e = 1 - Math.exp(-dt * 30); p.sx = (p.sx || 0) + (tx - (p.sx || 0)) * e; p.sy = (p.sy || 0) + (ty - (p.sy || 0)) * e }
  if (u) { u.x = p.sx; u.y = p.sy; u.w = step(u.w, still ? 1 : .15, dt * .16) }
}
/** closing is quicker than opening. While staring the lids are a little further open than they should be */
export function lids(p, c, still, dt) { const w = still ? -.13 : cl(p.sy || 0, -.1, .3) * .55; if (!still && p.bl > 0) { const b = Math.min(1, p.bl); c = Math.max(c, b > .62 ? (1 - b) / .38 : (b / .62) ** 1.6) } p.lc = still ? step(p.lc ?? 0, w, dt * .35) : c + w; if (p.gz) p.gz.z = p.lc; return p.lc }

// Measure each commuter's closed lips from the midpoint of their eyes,
// in interocular distances. Leave the masked passenger entirely alone.
const lipHeight = { a01: 1.28, c03: 1.088, c04: 1.215 }
export function smileRig(mat, id) {
  if (!lipHeight[id]) return
  const smile = new THREE.Vector3(0, lipHeight[id], 0)
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey
  mat.onBeforeCompile = function(shader, renderer) {
    before.call(this, shader, renderer)
    shader.uniforms.uSmile = { value: smile }
    // This material is shared by different seats. Let one corner lift
    // first, with a different delay per sitter, without cloning a material.
    const inputs = `
      uniform vec3 uSmile;
      varying float vDye;
      float smileWeight(float side) {
        float delay=.24*vDye+.08*side*(2.*vDye-1.);
        return smoothstep(max(delay,0.),.96+.04*vDye,uSmile.x);
      }
    `
    shader.vertexShader = inputs + shader.vertexShader
      .replace('#include <skinning_vertex>', smilePose)
    shader.fragmentShader = inputs + shader.fragmentShader
      .replace('#include <opaque_fragment>', smileSkin)
  }
  mat.customProgramCacheKey = () => key.call(mat) + '|smile'
  return smile
}

// Lift the cheeks, draw the corners of the mouth back and open the jaw.
// Do this before skeletal deformation so even a turned head keeps its grin.
const smilePose = `
  vDye = fract(dot(modelMatrix[3].xz,vec2(.733,.317)));
  if (uSmile.x > .001 && aSk > 1.5) {
    vec3 q = (uHd*vec4(position, 1.)).xyz;
    vec2 lip = vec2(abs(q.x), q.y + uSmile.y);
    vec2 corner = (lip-vec2(.47,.05))/vec2(.32,.44);
    float lift = exp(-dot(corner,corner));
    float jaw = (1.-smoothstep(-.4,.0,lip.y)) * (1.-smoothstep(.0,.74,lip.x));
    float cheek = exp(-dot((lip-vec2(.66,.46))/vec2(.39,.42),
                           (lip-vec2(.66,.46))/vec2(.39,.42)));
    float pull = smoothstep(.064,.54,lip.x) * exp(-corner.y*corner.y) *
                 (1.-smoothstep(.52,.91,lip.x));
    float handed=(2.*vDye-1.)*smoothstep(-.3,.3,q.x);
    vec3 delta = vec3(q.x*.18*lift, (.096+.021*handed)*pull-.029*jaw+.050*cheek,
                      -.057*lift+.034*cheek);
    if(uSmile.z<-.5) {
      // His left lip holds the filter. The free corner turns up first.
      float freeCorner=smoothstep(-.34,.29,q.x);
      delta.x*=.58;
      delta.y+=pull*(.044+.066*freeCorner)+.019*jaw;
      delta.z*=.68;
    }
    transformed += inverse(mat3(uHd)) * delta * smoothstep(-.25,.05,q.z) *
                   smileWeight(smoothstep(-.3,.3,q.x)*2.-1.);
  }
  #include <skinning_vertex>`

// The existing bakes have closed lips. Shade the cavity in bind space so
// the lip line follows the deformed vertices, with fine gaps lost at distance.
const smileSkin = `
  // Vary the washed-out fabric between seats without duplicating atlases.
  if (uSmile.z>.5 && skM<.5 && vEye<.5 && skW.y<1.17) {
    float grey = dot(outgoingLight,vec3(.3,.59,.11));
    vec3 dye = vDye<.52 ? vec3(.44,.66,.59) : vec3(.68,.56,.43);
    float tint = 1.-smoothstep(.14,.43,abs(vDye-.50));
    outgoingLight = mix(outgoingLight,grey*dye,tint*.88);
  }
  if (uSmile.x>.001 && vFc.z>-.28 && (skH>.5 || vEye>.5)) {
    vec2 q = vec2(abs(vFc.x),vFc.y);
    float amount = smileWeight(smoothstep(-.3,.3,vFc.x)*2.-1.) * smoothstep(-.28,.02,vFc.z);
    vec2 eye = q-vec2(.5,0.);
    outgoingLight *= 1.-amount*(uSmile.z<-.5?.11:.37)*skE(eye,vec2(0.,-.03),vec2(.41,.27));
    q.y += uSmile.y;
    float crease = q.x+.34*q.y+.60*q.y*q.y-.55;
    outgoingLight *= 1.-amount*.47*skE(vec2(crease,q.y),vec2(0.,.16),vec2(.046,.25));
    if(abs(q.y)<.42 && q.x<.77) {
      float x = q.x / (.445+.028*vDye);
      float y = q.y+.012*x*x+.009+.018*vFc.x-.004*cos(vFc.x*18.);
      if(uSmile.z<-.5)y-=.05*x*x;
      float h = max(0.,1.-x*x);
      float edge = (.092+.018*vDye)*h*amount-abs(y);
      float aa = clamp(fwidth(y)*.58,.008,.057);
      float mouth = smoothstep(-aa,aa,edge) * (1.-smoothstep(.94,1.03,x));
      float ridge = smoothstep(-.087,.0,edge) * (1.-smoothstep(.94,1.18,x));
      float gap = abs(fract(q.x*6.43+1.02*x*x+.11*y+.026*sin(37.*vFc.x))-.5);
      float seam = smoothstep(.31,.5,gap)*(1.-smoothstep(.012,.061,fwidth(q.x)));
      float line = y+.035-.013*seam+.005*cos(vFc.x*21.)+.039*x*x;
      float teeth = smoothstep(-aa,aa,line) * (1.-smoothstep(.55,.89,x));
      float shade = smoothstep(-.006,.084,edge) * (1.-.32*seam);
      vec3 enamel = vec3(.172,.151,.113)*(.11+shade)*(.94-.73*x*x);
      float gloss=skE(vec2(gap,line),vec2(.12,.034),vec2(.085,.028));
      enamel+=.023*gloss*shade;
      vec3 cavity = vec3(.011,.0025,.0024) + enamel*teeth;
      // The wet lower lip catches the tubes. Vertical creases here
      // fade with screen size so the distant row won't shimmer.
      float lip=skE(vec2(edge,y),vec2(-.038,-.121),vec2(.03,.073));
      float ridgeLight=.018+.012*(1.-smoothstep(.003,.016,aa))*cos(vFc.x*174.+skLo.r*4.);
      outgoingLight *= 1.-amount*ridge*vec3(.20,.43,.41);
      outgoingLight += vec3(.94,.55,.50)*uDim*lip*ridgeLight*amount;
      outgoingLight = mix(outgoingLight,cavity*uDim,amount*mouth);
    }
  }
  #include <opaque_fragment>`
