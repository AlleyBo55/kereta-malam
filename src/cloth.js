import * as THREE from 'three';
// ---------- clothes: real thread on top of the baked light picture. attribute `cloth` = metres across and along the thread, and which cloth (tools/blender/cloth.py has the same numbers)
//            tile per m, relief, uneven yarn, fuzz | weave picture (0 plain 1 twill 2 knit 3 crepe), reflection, roughness, pilling
const T = [[0, 0, 0, 0, 0, 1, 1, 0], /* 1 poplin */[1 / .021, .50, .12, .30, 0, .10, .95, .04], /* 2 twill */[1 / .045, .55, .13, .42, 1, .12, .9, .30], /* 3 denim */[1 / .066, .85, .24, .34, 1, .08, .95, .10], /* 4 flannel */[1 / .058, .55, .22, .95, 1, .04, 1, .55], /* 5 knit */[1 / .16, 1.25, .13, 1., 2, .03, 1, .50], /* 6 crepe */[1 / .030, .60, .05, .50, 3, .10, .9, .06], /* 7 nylon */[1 / .019, .26, .05, .16, 0, 1.7, .52, 0], /* 8 canvas */[1 / .052, .85, .20, .28, 0, .16, .85, .14], /* 9 ribbon */[1 / .040, .5, .05, .20, 1, .45, .5, 0], /* 10 mask */[1 / .040, .30, .03, .35, 3, .05, 1, .02], /* 11 rubber, leather */[1 / .045, .22, .04, 0, 3, .75, .46, 0], /* 12 plastic, glass */[1, 0, 0, 0, 0, 1.3, .16, 0]];
let made = null;
/** four weaves in one small tile, as height: they shrink to an even grey with distance, so nothing shimmers */
function weaves() {
  if (made) return made; const n = 512, d = new Uint8Array(n * n * 4), tau = Math.PI * 2; let s = 11; const r = () => (s = Math.imul(s, 1103515245) + 12345 | 0, (s >>> 16 & 32767) / 32768), P = new Float32Array(n), A = Float32Array.from({ length: 64 }, () => .72 + .28 * r()), B = Float32Array.from({ length: 64 }, () => .72 + .28 * r()), S = new Float32Array(n), C = new Float32Array(n);
  for (let i = 0; i < n; i++) { const f = i / 8 % 1; P[i] = Math.sqrt(1 - (f * 2 - 1) ** 2 * .92); S[i] = Math.sin(tau * i / 16); C[i] = .5 + .5 * Math.sin(tau * i / 8 * .5) }
  let a = Float32Array.from({ length: n * n }, r); for (let k = 0; k < 2; k++) { const b = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) b[y * n + x] = (a[y * n + x] + a[y * n + (x + 1 & 511)] + a[(y + 1 & 511) * n + x] + a[(y + 1 & 511) * n + (x + 1 & 511)]) * .25; a = b }
  const L = new Float32Array(n), K1 = new Float32Array(n), F = new Float32Array(n), sin7 = Float32Array.from({ length: 1025 }, (_, i) => Math.sin(Math.PI * i / 1024) ** .7); for (let x = 0; x < n; x++) { const f = F[x] = Math.abs((x / n * 26) % 1 - .5) * 2; K1[x] = Math.min(1, 1.25 - f ** 4) * Math.min(1, Math.max(.35, f * 5)); L[x] = f * .62 }
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const i = x >> 3, j = y >> 3, sg = i + j & 1 ? -1 : 1, wa = P[x] * A[i] * (.62 + .38 * sg * P[y]), we = P[y] * B[j] * (.62 - .38 * sg * P[x]); d[o] = 255 * Math.max(wa, we); const q = a[y * n + x];
    d[o + 1] = 255 * (.16 + .62 * C[x + y & 511] * A[(x + y >> 4) & 31] + .22 * P[x] * (.6 + .8 * (q - .5))); const v = y / n * 34 + L[x]; d[o + 2] = 235 * Math.min(1, sin7[(v % 1) * 1024 | 0] * K1[x] * (.93 + (q - .5) * .5)); d[o + 3] = 255 * Math.min(1, Math.max(0, .5 + (q - .5) * 2.3 + .10 * S[x] * S[y]))
  }
  const t = made = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
const HEAD = `varying vec3 vCl; uniform sampler2D uWeave, uClN; uniform vec4 uClA[13], uClB[13]; vec3 clN0, clN; float clK, clE; vec4 clA, clB;
float clH(vec4 t){ return clB.x<.5?t.r:clB.x<1.5?t.g:clB.x<2.5?t.b:t.a; }
/** thread, uneven yarn, pilling and fuzz: a changed normal and how much brighter or darker the baked light becomes */
void clothShade(vec3 N, vec3 V){
  vec2 g=vCl.xy, u=g*clA.x, dx=dFdx(g), dy=dFdy(g), gx=dx*clA.x, gy=dy*clA.x; vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition), a=cross(q1,N), b=cross(N,q0), T=a*dx.x+b*dy.x, B=a*dx.y+b*dy.y; float dt=max(dot(T,T),dot(B,B)), k=dt==0.?0.:inversesqrt(dt); T*=k; B*=k;
  const float e=1.4/512.; float h=clH(textureGrad(uWeave,u,gx,gy)), hx=clH(textureGrad(uWeave,u+vec2(e,0.),gx,gy)), hy=clH(textureGrad(uWeave,u+vec2(0.,e),gx,gy));
  vec3 w=textureGrad(uClN,vec2(g.x*4.3,g.y*.21),dx*vec2(4.3,.21),dy*vec2(4.3,.21)).rgb, f=textureGrad(uClN,vec2(g.y*3.9,g.x*.27)+.37,vec2(dx.y,dx.x)*vec2(3.9,.27),vec2(dy.y,dy.x)*vec2(3.9,.27)).rgb, m=textureGrad(uClN,g*2.3,dx*2.3,dy*2.3).rgb, m2=texture2D(uClN,g*.115).rgb;
  float pill=smoothstep(.80,.97,m.r)*clB.w*smoothstep(.35,.75,m2.b); float we=clB.x>.5&&clB.x<1.5?.35:1.; f=mix(vec3(.5),f,we); vec2 s=vec2(h-hx,h-hy)*clA.y*1.5+(vec2(w.g,f.g)-.5)*clA.z*.9+(m.gb-.5)*(clB.w*.35+.05);
  clN=normalize(N+T*s.x+B*s.y); vec3 up=normalize((viewMatrix*vec4(.0,1.,.0,0.)).xyz+V*.35);
  // Fade thread contrast into the baked cloth instead of popping at
  // the 4.5 m detail cutoff. Retain the larger folds at every distance.
  float detail=1.-smoothstep(2.8,4.5,vViewPosition.z);
  float yarn=(h-.55)*clA.y*.34+((w.r-.5)+(f.r-.5))*clA.z*(clB.x>2.5?.6:1.);
  clE=1.+detail*(.085+(dot(clN,up)-dot(N,up))*.76+yarn+(m2.r-.5)*.07+pill*.13);
  clN=mix(N,clN,detail);
}`;
/** hang the cloth on a passenger's material: works on top of whatever the material already does, and only where the mesh says cloth */
export function clothe(mat, noise) {
  mat.side = THREE.DoubleSide; const old = mat.onBeforeCompile, key = mat.customProgramCacheKey, U = { uWeave: { value: weaves() }, uClN: { value: noise }, uClA: { value: T.map(t => new THREE.Vector4(...t.slice(0, 4))) }, uClB: { value: T.map(t => new THREE.Vector4(...t.slice(4))) } };
  mat.onBeforeCompile = (s, r) => {
    old.call(mat, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 cloth; varying vec3 vCl;').replace('#include <project_vertex>', 'vCl=cloth;\n#include <project_vertex>');
    const put = (at, code) => { if (!s.fragmentShader.includes(at)) throw new Error('cloth: ' + at); s.fragmentShader = s.fragmentShader.replace(at, code) };
    put('#include <common>', '#include <common>\n' + HEAD);
    put('#include <metalnessmap_fragment>', `clK=floor(vCl.z+.5); if(clK>.5){ clA=uClA[int(clK)]; clB=uClB[int(clK)]; inF=0.; roughnessFactor=clB.z; }\n#include <metalnessmap_fragment>`);
    put('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nclN0=normal; clE=1.;');
    put('#include <clearcoat_normal_fragment_begin>', `if(clK>.5){ normal=clN0; if(clK<11.5&&vViewPosition.z<4.5){ clothShade(clN0,normalize(vViewPosition)); normal=clN; } }\n#include <clearcoat_normal_fragment_begin>`);
    put('#include <lights_physical_fragment>', `if(clK>.5){ vec3 c=emissive*texture2D(emissiveMap,vEmissiveMapUv).rgb*clE; float l=dot(c,vec3(.33)), z=1.-clamp(abs(dot(clN0,normalize(vViewPosition))),0.,1.), rm=z*z*z*clA.w; totalEmissiveRadiance=c+mix(c,vec3(l),.55)*rm*.85+vec3(.030,.031,.032)*rm*clamp(l*9.,.0,1.); } if(!gl_FrontFacing) totalEmissiveRadiance*=.2;   // inside of a sleeve or collar
\n#include <lights_physical_fragment>`);
    put('#include <aomap_fragment>', '#include <aomap_fragment>\nif(clK>.5) reflectedLight.indirectSpecular*=gl_FrontFacing?clB.y:0.;');
  };
  mat.customProgramCacheKey = () => key.call(mat) + '|cloth'; return mat
}
